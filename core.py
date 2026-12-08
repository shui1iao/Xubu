"""SQLite storage and calendar rules shared by the web server and TG worker."""

import base64
import calendar
import hashlib
import json
import re
import sqlite3
import struct
import unicodedata
from contextlib import contextmanager
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation
from io import BytesIO
from pathlib import Path
from typing import Optional
from urllib.parse import unquote, urlsplit


# Manifests are release-owned, never generated from a request. Original identifiers are still valid.
_LIBRARY_ROOT = Path(__file__).resolve().parent / 'static' / 'assets'

def _library_keys(folder, prefix):
    data = json.loads((_LIBRARY_ROOT / folder / 'catalog.json').read_text(encoding='utf-8'))
    keys = frozenset(row['key'] for row in data)
    if not keys or len(keys) != len(data) or not all(re.fullmatch(prefix+r'[a-z0-9][a-z0-9-]{0,100}', key) for key in keys):
        raise RuntimeError('打包图集目录无效')
    return keys

_EXTRA_ICONS = _library_keys('icons', 'lib-')
_NETWORK_FACES = _library_keys('faces', 'net-')
_BANK_FACES = _library_keys('banks', 'bank-')

DEFAULT_DB_PATH = Path("data") / "renewals.sqlite"
BEIJING = timezone(timedelta(hours=8), "北京时间")
DEFAULT_REMINDERS = (7, 1, 0)
_FIELDS = ("name", "amount", "currency", "period", "interval", "due", "mode", "reminders", "note",
           "kind", "payment_method", "card_id")
_SUBSCRIPTION_FIELDS = (*_FIELDS, "anchor_day")
_SQLITE_INT_MAX = 2**63 - 1
_DECIMAL = re.compile(r"[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?")
_PRESETS = ("ink", "jade", "clay", "ocean")
_IMAGE_FORMATS = {"image/png": "PNG", "image/jpeg": "JPEG", "image/webp": "WEBP"}
_MAX_IMAGE_BYTES = 1024 * 1024
_MAX_IMAGE_SIDE = 4096
_MAX_IMAGE_PIXELS = 4 * 1024 * 1024
_MAX_ICON_BYTES = 128 * 1024
_MAX_ICON_SIDE = 96
# Frozen keys from bill-calendar-icons-v2/library.json; no runtime asset dependency.
_BUILTIN_ICONS = frozenset((
    "video", "music", "cloud", "design", "domain", "server", "fitness", "office",
    "ai", "security", "learning", "game", "life", "other", "brand-netflix",
    "brand-spotify", "brand-figma", "brand-notion", "brand-github", "brand-dropbox",
    "brand-youtube", "brand-adobe",
))
_ICON_DNS_NAME = re.compile(r"(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})")
_ICON_LOCAL_NAME = re.compile(
    r"(?:^|\.)(?:localhost|localdomain)(?:\.|$)|"
    r"(?:^|\.)(?:local|internal|intranet|lan|home|corp|private|test|invalid|example|onion|alt|arpa|"
    r"nip\.io|xip\.io|sslip\.io|localtest\.me|lvh\.me|vcap\.me|localhost\.direct|traefik\.me)$"
)
_ICON_RASTER_PATH = re.compile(r"\.(?:ico|png|jpe?g|webp|gif|avif|bmp)$", re.IGNORECASE)
_ICON_UNSAFE_URL_CHARS = re.compile(r"[\\\x00-\x1f\x7f-\x9f]")
_ICON_PRIVATE_PATH = re.compile(
    r"\.svgz?(?:/|$)|/(?:[^/]*[-_])?(?:token|secret|password|credential|api[-_]?key|access[-_]?key|"
    r"signature|authorization|session|auth|jwt)(?:[=/]|$)", re.IGNORECASE,
)

_CREATE_CARDS = f"""
    CREATE TABLE IF NOT EXISTS cards (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        preset TEXT CHECK (preset IN ('ink', 'jade', 'clay', 'ocean')),
        image_mime TEXT CHECK (image_mime IN ('image/png', 'image/jpeg', 'image/webp')),
        image BLOB,
        image_version INTEGER NOT NULL DEFAULT 0,
        CHECK ((preset IS NOT NULL AND image_mime IS NULL AND image IS NULL)
            OR (preset IS NULL AND image_mime IS NOT NULL AND typeof(image) = 'blob'
                AND length(image) BETWEEN 1 AND {_MAX_IMAGE_BYTES} AND image_version > 0))
    )
"""
_CREATE_SUBSCRIPTIONS = """
    CREATE TABLE subscriptions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        amount TEXT NOT NULL,
        currency TEXT NOT NULL,
        period TEXT NOT NULL CHECK (period IN ('day', 'week', 'month', 'year')),
        interval INTEGER NOT NULL CHECK (interval > 0),
        due TEXT,
        mode TEXT NOT NULL CHECK (mode IN ('manual', 'auto')),
        reminders TEXT NOT NULL,
        note TEXT NOT NULL,
        anchor_day INTEGER NOT NULL CHECK (anchor_day BETWEEN 0 AND 31),
        kind TEXT NOT NULL DEFAULT 'recurring' CHECK (kind IN ('recurring', 'trial', 'once', 'lifetime')),
        payment_method TEXT NOT NULL DEFAULT '',
        card_id INTEGER REFERENCES cards(id) ON DELETE SET NULL,
        CHECK ((kind = 'lifetime') = (due IS NULL)),
        CHECK (kind = 'recurring' OR mode = 'manual')
    )
"""
_CARD_EXTRA_FIELDS = ("last4", "currency", "expiry", "note")
_CREATE_CARD_EXTRAS = """
    CREATE TABLE IF NOT EXISTS card_extras (
        card_id INTEGER PRIMARY KEY REFERENCES cards(id) ON DELETE CASCADE,
        last4 TEXT,
        currency TEXT,
        expiry TEXT,
        note TEXT
    )
"""
_CARD_PUBLIC = """
    SELECT c.id, c.name, coalesce(f.family, c.preset) AS preset, c.image_version,
           e.last4, e.currency, e.expiry, e.note
    FROM cards c LEFT JOIN card_network_faces f ON f.card_id = c.id
    LEFT JOIN card_extras e ON e.card_id = c.id
"""
_CREATE_SUBSCRIPTION_ICONS = f"""
    CREATE TABLE IF NOT EXISTS subscription_icons (
        subscription_id INTEGER PRIMARY KEY REFERENCES subscriptions(id) ON DELETE CASCADE,
        type TEXT,
        builtin_key TEXT,
        url TEXT,
        image_mime TEXT CHECK (image_mime IN ('image/png', 'image/jpeg', 'image/webp')),
        image BLOB,
        version INTEGER NOT NULL CHECK (version > 0),
        CHECK (
            ((type IS NULL AND builtin_key IS NULL) OR (type IS 'builtin' AND builtin_key IS NOT NULL))
                AND url IS NULL AND image_mime IS NULL AND image IS NULL
            OR type IS 'url' AND builtin_key IS NULL AND url IS NOT NULL AND image_mime IS NULL AND image IS NULL
            OR (type IS 'url' OR type IS 'upload') AND builtin_key IS NULL AND url IS NULL
                AND image_mime IS NOT NULL AND typeof(image) = 'blob' AND length(image) BETWEEN 1 AND {_MAX_ICON_BYTES}
        )
    )
"""
_CREATE_RENEWAL_HISTORY = """
    CREATE TABLE IF NOT EXISTS subscription_renewal_history (
        id INTEGER PRIMARY KEY,
        subscription_id INTEGER NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
        from_due TEXT NOT NULL,
        to_due TEXT NOT NULL,
        at TEXT NOT NULL
    )
"""
_CREATE_RENEWAL_HISTORY_INDEX = """
    CREATE INDEX IF NOT EXISTS subscription_renewal_history_item ON subscription_renewal_history(subscription_id, id)
"""


class StoreError(ValueError):
    """An input or business error safe to show to a user."""

    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.status = status


def today_beijing() -> str:
    return datetime.now(BEIJING).date().isoformat()


def _date(value, label="到期日") -> date:
    if isinstance(value, str):
        try:
            result = date.fromisoformat(value)
            if result.isoformat() == value:
                return result
        except ValueError:
            pass
    raise StoreError(f"{label}必须是有效的 YYYY-MM-DD 日期")


def _text(value, label, nonblank=False) -> str:
    if not isinstance(value, str) or (nonblank and not value.strip()):
        raise StoreError(f"{label}必须是{'非空' if nonblank else ''}文本")
    try:
        value.encode("utf-8")
    except UnicodeEncodeError:
        raise StoreError(f"{label}含有无效字符") from None
    return value


def _amount(value) -> str:
    invalid = "金额必须是非负十进制数"
    if type(value) is int:
        value = Decimal(value)
    elif isinstance(value, str):
        value = value.strip()
        if not _DECIMAL.fullmatch(value):
            raise StoreError(invalid)
        try:
            value = Decimal(value)
        except InvalidOperation:
            raise StoreError(invalid) from None
    if not isinstance(value, Decimal) or not value.is_finite() or value < 0:
        raise StoreError(invalid)
    _, digits, exp = value.as_tuple()
    plain_len = len(digits) + exp if exp >= 0 else max(len(digits) + 1, 2 - exp)
    if plain_len > 256:
        raise StoreError("金额的十进制表示不能超过 256 个字符")
    return format(value.copy_abs(), "f")


def _validated(data: dict, current: Optional[dict] = None) -> dict:
    if not isinstance(data, dict):
        raise StoreError("订阅数据必须是 JSON 对象")
    values = {"kind": "recurring", "note": "", "payment_method": "", "card_id": None}
    if current is not None:
        values.update(current)
    values.update((key, data[key]) for key in _FIELDS if key in data)
    kind = values["kind"]
    if kind not in ("recurring", "trial", "once", "lifetime"):
        raise StoreError("项目类型必须是 recurring、trial、once 或 lifetime")
    if current is not None and current["kind"] == "trial" and kind == "recurring":
        if not {"amount", "period", "interval", "mode", "due"}.issubset(data):
            raise StoreError("试用转订阅时须指定金额、周期、续费方式和到期日")
    if kind != "recurring":
        values.setdefault("period", "month")
        values.setdefault("interval", 1)
        values.setdefault("mode", "manual")
    if "reminders" not in data and (current is None or current["kind"] == "lifetime"):
        values["reminders"] = list(DEFAULT_REMINDERS) if kind == "recurring" else [0]
    values["name"] = _text(values.get("name"), "名称", nonblank=True)
    values["amount"] = _amount(values.get("amount"))
    currency = values.get("currency")
    if not isinstance(currency, str) or not re.fullmatch(r"[A-Za-z]{3}", currency):
        raise StoreError("币种必须是三位字母代码")
    values["currency"] = currency.upper()
    if values.get("period") not in ("day", "week", "month", "year"):
        raise StoreError("周期单位必须是 day、week、month 或 year")
    interval = values.get("interval")
    if type(interval) is not int or not 1 <= interval <= _SQLITE_INT_MAX:
        raise StoreError("周期长度必须是有效的正整数")
    if values.get("mode") not in ("manual", "auto"):
        raise StoreError("续费方式必须是 manual 或 auto")
    if kind != "recurring":
        values["mode"] = "manual"
    if kind == "lifetime":
        values["due"] = None
        values["reminders"] = []
    else:
        _date(values.get("due"))
    reminders = values["reminders"]
    if not isinstance(reminders, list) or any(type(day) is not int or day < 0 for day in reminders):
        raise StoreError("提醒必须是非负整数天数数组")
    values["note"] = _text(values["note"], "备注")
    values["payment_method"] = _text(values["payment_method"], "支付渠道")
    card_id = values["card_id"]
    if card_id is not None and not _valid_id(card_id):
        raise StoreError("银行卡编号必须是有效的正整数或 null")
    return values


def _valid_id(id) -> bool:
    return type(id) is int and 1 <= id <= _SQLITE_INT_MAX


def _anchor(due: date) -> int:
    return 0 if due.day == calendar.monthrange(due.year, due.month)[1] else due.day


def _shift(due: date, period: str, interval: int, anchor_day: int, steps: int = 1) -> date:
    try:
        if period in ("day", "week"):
            return due + timedelta(days=interval * steps * (7 if period == "week" else 1))
        months = interval * (12 if period == "year" else 1) * steps
        year, month = divmod(due.year * 12 + due.month - 1 + months, 12)
        if year > date.max.year:
            raise OverflowError
        last = calendar.monthrange(year, month + 1)[1]
        return date(year, month + 1, min(anchor_day, last) if anchor_day else last)
    except OverflowError:
        raise StoreError("续期后的日期超出支持范围") from None


def _future_due(due: date, today: date, period: str, interval: int, anchor_day: int) -> date:
    if period in ("day", "week"):
        days = interval * (7 if period == "week" else 1)
        steps = (today - due).days // days + 1
    else:
        gap_months = (today.year - due.year) * 12 + today.month - due.month
        steps = max(1, gap_months // (interval * (12 if period == "year" else 1)))
    result = _shift(due, period, interval, anchor_day, steps)
    if result <= today:
        result = _shift(due, period, interval, anchor_day, steps + 1)
    return result


def _public(row: sqlite3.Row) -> dict:
    result = {key: row[key] for key in ("id", *_FIELDS)}
    result["reminders"] = json.loads(result["reminders"])
    return result


def _subscription_payload(row: sqlite3.Row) -> dict:
    return dict(_public(row), anchor_day=row["anchor_day"], icon=None, history=[], price_history=[],
                status="active", category="", manage_url=None, end_date=None, cancel_planned=False, cancel_by=None)


def _attach_subscription_details(connection, items: list) -> list:
    # Bound the number of SQL variables independently of the size of a list.
    # Only fetch metadata here; the image endpoint is the sole BLOB reader.
    by_id = {item["id"]: item for item in items}
    ids = list(by_id)
    for start in range(0, len(ids), 500):
        batch = ids[start:start + 500]
        params = ", ".join("?" for _ in batch)
        for row in connection.execute(f"""
            SELECT subscription_id, type, builtin_key, url, version FROM subscription_icons
            WHERE subscription_id IN ({params}) AND type IS NOT NULL
        """, batch):
            sub_id, kind, key, url, version = row
            if kind == "builtin":
                icon = {"type": kind, "key": key}
            else:
                icon = {"type": kind, "src": url or f"/api/subscriptions/{sub_id}/icon?v={version}"}
            by_id[sub_id]["icon"] = icon
        for row in connection.execute(f"""
            SELECT id, subscription_id, from_due, to_due, at, paid_amount, paid_currency FROM subscription_renewal_history
            WHERE subscription_id IN ({params}) ORDER BY subscription_id, id
        """, batch):
            hid, sub_id, from_due, to_due, at, paid_amount, paid_currency = row
            by_id[sub_id]["history"].append({"id": hid, "from": from_due, "to": to_due, "at": at,
                                             "paid_amount": paid_amount, "paid_currency": paid_currency})
        for row in connection.execute(f"""
            SELECT subscription_id, status, category, manage_url, end_date, cancel_planned, cancel_by
            FROM subscription_extras WHERE subscription_id IN ({params})
        """, batch):
            by_id[row[0]].update(status=row[1], category=row[2], manage_url=row[3], end_date=row[4],
                                 cancel_planned=bool(row[5]), cancel_by=row[6])
        for row in connection.execute(f"""
            SELECT subscription_id, old_amount, old_currency, new_amount, new_currency, effective, at
            FROM subscription_price_history WHERE subscription_id IN ({params}) ORDER BY subscription_id, id
        """, batch):
            by_id[row[0]]["price_history"].append({"old_amount": row[1], "old_currency": row[2], "new_amount": row[3],
                                                   "new_currency": row[4], "effective": row[5], "at": row[6]})
    return items


def _matches_observation(row, snapshot) -> bool:
    # History and icon are presentation metadata; the worker still compares the
    # original subscription fields that were used for the reminder decision.
    return (isinstance(snapshot, dict)
            and all(key in snapshot and snapshot[key] == value for key, value in _public(row).items())
            and snapshot.get("anchor_day", row["anchor_day"]) == row["anchor_day"])


def _parameters(values: dict, anchor_day: int) -> tuple:
    return tuple(json.dumps(values[key]) if key == "reminders" else values[key] for key in _FIELDS) + (anchor_day,)


def _webp_dimensions(data, label):
    # Pillow's WebP decoder can allocate its canvas during Image.open(), so
    # bound it from the RIFF header before calling into the decoder.
    if (len(data) < 25 or data[:4] != b"RIFF" or data[8:12] != b"WEBP"
            or int.from_bytes(data[4:8], "little") != len(data) - 8):
        raise ValueError
    chunk = data[12:16]
    length = int.from_bytes(data[16:20], "little")
    if len(data) < 20 + length + (length % 2):
        raise ValueError
    if chunk == b"VP8X" and length == 10:
        if data[20] & 0x02:
            raise StoreError(f"{label}必须是静态图片")
        width = 1 + int.from_bytes(data[24:27], "little")
        height = 1 + int.from_bytes(data[27:30], "little")
    elif chunk == b"VP8 " and length >= 10 and data[23:26] == b"\x9d\x01\x2a":
        width = int.from_bytes(data[26:28], "little") & 0x3fff
        height = int.from_bytes(data[28:30], "little") & 0x3fff
    elif chunk == b"VP8L" and length >= 5 and data[20] == 0x2f:
        bits = int.from_bytes(data[21:25], "little")
        width = 1 + (bits & 0x3fff)
        height = 1 + ((bits >> 14) & 0x3fff)
    else:
        raise ValueError
    return width, height


def _validated_image(value, *, label="卡面", max_bytes=_MAX_IMAGE_BYTES,
                     max_side=_MAX_IMAGE_SIDE, max_pixels=_MAX_IMAGE_PIXELS) -> tuple[str, bytes]:
    invalid = f"{label}必须是与声明格式一致的有效 PNG、JPEG 或 WebP 图片"
    limit = "1 MiB" if max_bytes == _MAX_IMAGE_BYTES else f"{max_bytes // 1024} KiB"
    too_large = f"{label}图片不能超过 {limit}，请缩小后重试"
    max_base64 = 4 * ((max_bytes + 2) // 3)

    def check_size(width, height):
        if not (0 < width <= max_side and 0 < height <= max_side and width * height <= max_pixels):
            raise StoreError(f"{label}每边不得超过 {max_side} 像素，总像素不得超过 {max_pixels}")

    if not isinstance(value, str):
        raise StoreError(invalid)
    if len(value) > max_base64 + len("data:image/jpeg;base64,"):
        raise StoreError(too_large)
    header, _, payload = value.partition(",")
    mime = header.removeprefix("data:").removesuffix(";base64")
    if mime not in _IMAGE_FORMATS or header != f"data:{mime};base64" or not payload:
        raise StoreError(invalid)
    if len(payload) > max_base64:
        raise StoreError(too_large)
    try:
        raw = base64.b64decode(payload, validate=True)
    except ValueError:
        raise StoreError(invalid) from None
    if len(raw) > max_bytes:
        raise StoreError(too_large)
    try:
        from PIL import Image
    except ImportError:
        raise StoreError(f"服务缺少{label}图片处理依赖", 500) from None
    image_format = _IMAGE_FORMATS[mime]
    try:
        if image_format == "WEBP":
            check_size(*_webp_dimensions(raw, label))
        elif image_format == "PNG":
            # Check the IHDR canvas before other chunks are processed.
            if len(raw) < 24 or raw[:16] != b"\x89PNG\r\n\x1a\n\x00\x00\x00\x0dIHDR":
                raise ValueError
            check_size(*struct.unpack_from(">II", raw, 16))
        with Image.open(BytesIO(raw), formats=(image_format,)) as image:
            if image.format != image_format:
                raise ValueError
            check_size(*image.size)
            if getattr(image, "is_animated", False):
                raise StoreError(f"{label}必须是静态图片")
            image.verify()
        with Image.open(BytesIO(raw), formats=(image_format,)) as image:
            image.load()
            clean = image.copy()
        # Persist only re-encoded pixels, not uploader metadata or trailing bytes.
        transparency = clean.info.get("transparency")
        clean.info.clear()
        options = {"optimize": True} if image_format == "PNG" else {"quality": 85}
        if image_format == "PNG" and transparency is not None:
            options["transparency"] = transparency
        output = BytesIO()
        clean.save(output, format=image_format, **options)
        saved = output.getvalue()
    except StoreError:
        raise
    except (Image.DecompressionBombError, OSError, EOFError, SyntaxError, ValueError, struct.error):
        raise StoreError(invalid) from None
    if len(saved) > max_bytes:
        raise StoreError(too_large)
    return mime, saved


def validate_subscription_icon_image(value) -> tuple[str, bytes]:
    """Validate an uploaded icon data URL and return MIME plus sanitized bitmap."""
    return _validated_image(value, label="订阅图标", max_bytes=_MAX_ICON_BYTES,
                            max_side=_MAX_ICON_SIDE, max_pixels=_MAX_ICON_SIDE ** 2)


def _validated_icon_url(value) -> str:
    invalid = "图标网址必须是无凭据、无参数的公开 HTTPS 位图直链"
    try:
        if (not isinstance(value, str) or not 1 <= len(value) <= 2048
                or not value.lower().startswith("https://") or _ICON_UNSAFE_URL_CHARS.search(value)
                or any(char.isspace() for char in value) or "?" in value or "#" in value):
            raise ValueError
        value.encode("utf-8")
        parts = urlsplit(value)
        host = parts.hostname
        if host is None or parts.netloc.lower() not in (host, f"{host}:443"):
            raise ValueError
        dns_name = host.encode("idna").decode("ascii").lower()
        if len(dns_name) > 253 or not _ICON_DNS_NAME.fullmatch(dns_name) or _ICON_LOCAL_NAME.search(dns_name):
            raise ValueError
        # Check the decoded path as well; do not persist credential-bearing paths
        # or an encoded scheme/query. This never resolves DNS or fetches the URL.
        path = unquote(parts.path, errors="strict")
        if (not _ICON_RASTER_PATH.search(path) or _ICON_UNSAFE_URL_CHARS.search(path)
                or any(char in path for char in "%?#;") or _ICON_PRIVATE_PATH.search(path)):
            raise ValueError
    except ValueError:
        raise StoreError(invalid) from None
    return value


def _validated_icon(value) -> tuple:
    if value is None:
        return (None, None, None, None, None)
    if not isinstance(value, dict):
        raise StoreError("图标必须是对象或 null")
    kind = value.get("type")
    if kind == "builtin":
        key = value.get("key")
        if not isinstance(key, str) or (key not in _BUILTIN_ICONS and key not in _EXTRA_ICONS):
            raise StoreError("请选择有效的内置图标")
        return (kind, key, None, None, None)
    if kind in ("url", "upload"):
        src = value.get("src")
        if kind == "upload" or (isinstance(src, str) and src.startswith("data:")):
            mime, image = validate_subscription_icon_image(src)
            return (kind, None, None, mime, image)
        return (kind, None, _validated_icon_url(src), None, None)
    raise StoreError("不支持此图标类型")


def _card_text(value, label, nonblank=False):
    value = _text(value, label, nonblank=nonblank)
    normal = unicodedata.normalize("NFKC", value)
    # Free text is not a credential field. Block common PAN and labelled security-code formats.
    if (re.search(r"\d(?:[\s.\-–—·‐‑\u200b]*\d){11}", normal)
            or re.search(r"(?:\b(?:cvv2?|cvc2?|cid|cav2|security\s+code)\b|安全码|验证码|校验码)\s*[:：=\-]?\s*\d", normal, re.I)):
        raise StoreError(f"{label}请勿填写完整卡号或卡片安全码")
    return value


def _validated_card_extras(data):
    extras = {}
    for field in _CARD_EXTRA_FIELDS:
        if field not in data:
            continue
        value = data[field]
        if value is None or (isinstance(value, str) and not value.strip()):
            extras[field] = None
        elif field == "last4":
            if not isinstance(value, str) or not re.fullmatch(r"[0-9]{4}", value):
                raise StoreError("卡片尾号必须是 4 位数字")
            extras[field] = value
        elif field == "currency":
            extras[field] = _currency(value, "卡片币种")
        elif field == "expiry":
            if not isinstance(value, str) or not re.fullmatch(r"(?!0000)[0-9]{4}-(?:0[1-9]|1[0-2])", value):
                raise StoreError("卡片到期月份必须是有效的 YYYY-MM")
            extras[field] = value
        else:
            note = _card_text(value, "卡片备注").replace("\r\n", "\n").replace("\r", "\n").strip()
            if len(note) > 240 or re.search(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]", note):
                raise StoreError("卡片备注限 240 字，不能包含控制字符")
            if re.fullmatch(r"\d{3,4}", unicodedata.normalize("NFKC", note)):
                raise StoreError("卡片备注请勿填写卡片安全码；尾号请填入尾号栏")
            extras[field] = note
    return extras


def _validated_card(data: dict, creating=False) -> dict:
    if not isinstance(data, dict):
        raise StoreError("银行卡数据必须是 JSON 对象")
    values = {}
    if creating or "name" in data:
        values["name"] = _card_text(data.get("name"), "卡片名称", nonblank=True)
    if "image" in data:
        if data.get("preset") is not None:
            raise StoreError("上传卡面与预设卡面只能选一种")
        mime, image = _validated_image(data["image"])
        values.update(preset=None, image_mime=mime, image=image)
    elif creating or "preset" in data:
        preset = data.get("preset")
        if isinstance(preset,str) and (preset in _NETWORK_FACES or preset in _BANK_FACES):
            # Backward-compatible fallback in the original checked column. The attachment stores the selected face.
            values['family'] = preset
            preset = 'ink'
        if preset not in _PRESETS:
            raise StoreError("请选择有效的预设卡面或上传图片")
        values.update(preset=preset, image_mime=None, image=None)
    values.update(_validated_card_extras(data))
    return values


def _public_card(row: sqlite3.Row) -> dict:
    id, name, preset, version = (row[k] for k in ("id", "name", "preset", "image_version"))
    return dict(id=id, name=name, preset=preset,
                image_url=f"/api/cards/{id}/image?v={version}" if preset is None else None,
                **{k: row[k] for k in _CARD_EXTRA_FIELDS})


def _write_card_extras(connection, card_id, values, previous=None):
    if not any(k in values for k in _CARD_EXTRA_FIELDS):
        return
    extras = tuple(values.get(k, previous[k] if previous is not None else None)
                   for k in _CARD_EXTRA_FIELDS)
    if all(value is None for value in extras):
        connection.execute("DELETE FROM card_extras WHERE card_id = ?", (card_id,))
    else:
        connection.execute("""
            INSERT INTO card_extras (card_id, last4, currency, expiry, note) VALUES (?, ?, ?, ?, ?)
            ON CONFLICT (card_id) DO UPDATE SET last4=excluded.last4, currency=excluded.currency,
                expiry=excluded.expiry, note=excluded.note
        """, (card_id, *extras))


def _insert_card(connection, values):
    cursor = connection.execute("""
        INSERT INTO cards (name, preset, image_mime, image, image_version)
        VALUES (:name, :preset, :image_mime, :image, :image IS NOT NULL)
    """, values)
    card_id = cursor.lastrowid
    if "family" in values:
        connection.execute("INSERT INTO card_network_faces (card_id, family) VALUES (?, ?)",
                           (card_id, values["family"]))
    _write_card_extras(connection, card_id, values)
    return card_id


# ---------------------------------------------------------------------------
# 2026-12-04 扩展：状态（暂停/归档）、准备取消、结束日期、分类、管理链接、
# 价格变更记录、续费实付快照、预算、批量导入、备份与恢复。
# 只新增伴随表或给伴随表加列；从不修改 subscriptions 表结构。
# ---------------------------------------------------------------------------

_STATUSES = ("active", "paused", "archived")
_EXTRA_KEYS = ("status", "category", "manage_url", "end_date", "cancel_planned", "cancel_by")
_CREATE_EXTRAS = """
    CREATE TABLE IF NOT EXISTS subscription_extras (
        subscription_id INTEGER PRIMARY KEY REFERENCES subscriptions(id) ON DELETE CASCADE,
        status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'archived')),
        category TEXT NOT NULL DEFAULT '',
        manage_url TEXT,
        end_date TEXT,
        cancel_planned INTEGER NOT NULL DEFAULT 0 CHECK (cancel_planned IN (0, 1)),
        cancel_by TEXT
    )
"""
_CREATE_PRICE_HISTORY = """
    CREATE TABLE IF NOT EXISTS subscription_price_history (
        id INTEGER PRIMARY KEY,
        subscription_id INTEGER NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
        old_amount TEXT NOT NULL,
        old_currency TEXT NOT NULL,
        new_amount TEXT NOT NULL,
        new_currency TEXT NOT NULL,
        effective TEXT NOT NULL,
        at TEXT NOT NULL
    )
"""
_CREATE_PRICE_HISTORY_INDEX = """
    CREATE INDEX IF NOT EXISTS subscription_price_history_item ON subscription_price_history(subscription_id, id)
"""
_CREATE_BUDGETS = """
    CREATE TABLE IF NOT EXISTS budgets (
        currency TEXT PRIMARY KEY CHECK (length(currency) = 3),
        amount TEXT NOT NULL
    )
"""
_DEFAULT_EXTRAS = {"status": "active", "category": "", "manage_url": None, "end_date": None,
                   "cancel_planned": False, "cancel_by": None}
_MAX_IMPORT = 500
_MAX_BATCH = 200
_BATCH_FIELDS = frozenset(("category", "card_id", "status"))
_BATCH_EXTRAS = ("category", "status")


def _batch_revision(item: dict) -> str:
    # All editable/scheduling values, without image or history data that cannot
    # affect the row's selection or be overwritten by a batch update.
    values = [item[key] for key in ("id", *_SUBSCRIPTION_FIELDS, *_EXTRA_KEYS)]
    return hashlib.sha256(json.dumps(values, separators=(",", ":")).encode("ascii")).hexdigest()


def _with_batch_revision(item: dict) -> dict:
    return dict(item, batch_revision=_batch_revision(item))


def _now_text() -> str:
    return datetime.now(BEIJING).strftime("%Y-%m-%d %H:%M:%S")


def _currency(value, label="币种") -> str:
    if not isinstance(value, str) or not re.fullmatch(r"[A-Za-z]{3}", value):
        raise StoreError(f"{label}必须是三位字母代码")
    return value.upper()


def _manage_url(value):
    if value is None or (isinstance(value, str) and not value.strip()):
        return None
    invalid = "管理链接必须是公开的 http(s) 网址，且不能包含账号密码"
    if not isinstance(value, str):
        raise StoreError(invalid)
    value = value.strip()
    if (len(value) > 2048 or not re.match(r"https?://", value, re.IGNORECASE)
            or _ICON_UNSAFE_URL_CHARS.search(value) or any(ch.isspace() for ch in value)):
        raise StoreError(invalid)
    try:
        parts = urlsplit(value)
        if not parts.hostname or parts.username is not None or parts.password is not None:
            raise ValueError
        parts.port  # noqa: B018 - validates the port
    except ValueError:
        raise StoreError(invalid) from None
    return value


def _validated_extras(data: dict, values: dict, current: dict) -> dict:
    """values: validated core fields; current: existing extras (or defaults)."""
    extras = dict(current)
    for key in _EXTRA_KEYS:
        if key in data:
            extras[key] = data[key]
    if extras["status"] not in _STATUSES:
        raise StoreError("状态必须是 active、paused 或 archived")
    category = extras["category"]
    category = "" if category is None else _text(category, "分类").strip()
    if len(category) > 24:
        raise StoreError("分类不能超过 24 个字")
    extras["category"] = category
    extras["manage_url"] = _manage_url(extras["manage_url"])
    kind = values["kind"]
    end = extras["end_date"]
    if kind != "recurring" or end in (None, ""):
        extras["end_date"] = None
    else:
        end_day = _date(end, "结束日期")
        if extras["status"] == "active" and "end_date" in data and end_day < _date(values["due"]):
            raise StoreError("结束日期不能早于下次到期日")
        extras["end_date"] = end_day.isoformat()
    planned = extras["cancel_planned"]
    if planned in (0, 1):
        planned = bool(planned)
    if not isinstance(planned, bool):
        raise StoreError("准备取消必须是 true 或 false")
    if kind == "lifetime":
        planned = False
    extras["cancel_planned"] = planned
    cancel_by = extras["cancel_by"]
    if not planned or cancel_by in (None, ""):
        extras["cancel_by"] = None
    else:
        extras["cancel_by"] = _date(cancel_by, "最晚取消日").isoformat()
    return extras


def _optional_paid(amount, currency, fallback_currency):
    if amount is None or (isinstance(amount, str) and not amount.strip()):
        return None, None
    return _amount(amount), _currency(currency if currency not in (None, "") else fallback_currency, "实付币种")


class Store:
    def __init__(self, path):
        self.path = Path(path).resolve()
        self.path.parent.mkdir(parents=True, exist_ok=True)
        # Serialize DDL across the web and worker. Upgrade the live schema only
        # by creating companion tables; never alter or rebuild subscriptions.
        with self._connect(write=True) as connection:
            columns = {row["name"] for row in connection.execute("PRAGMA table_info(subscriptions)")}
            if columns and columns != {"id", *_SUBSCRIPTION_FIELDS}:
                raise StoreError("无法识别订阅表结构，未修改数据库", 500)
            connection.execute(_CREATE_CARDS)
            connection.execute(_CREATE_CARD_EXTRAS)
            connection.execute("CREATE TABLE IF NOT EXISTS card_network_faces (card_id INTEGER PRIMARY KEY REFERENCES cards(id) ON DELETE CASCADE, family TEXT NOT NULL)")
            connection.execute("CREATE TRIGGER IF NOT EXISTS clear_network_face_on_change AFTER UPDATE OF preset, image ON cards BEGIN DELETE FROM card_network_faces WHERE card_id=NEW.id; END")
            if not columns:
                connection.execute(_CREATE_SUBSCRIPTIONS)
            connection.execute(_CREATE_SUBSCRIPTION_ICONS)
            connection.execute(_CREATE_RENEWAL_HISTORY)
            connection.execute(_CREATE_RENEWAL_HISTORY_INDEX)
            history_columns = {row["name"] for row in connection.execute("PRAGMA table_info(subscription_renewal_history)")}
            for column in ("paid_amount", "paid_currency"):
                if column not in history_columns:
                    connection.execute(f"ALTER TABLE subscription_renewal_history ADD COLUMN {column} TEXT")
            connection.execute(_CREATE_EXTRAS)
            connection.execute(_CREATE_PRICE_HISTORY)
            connection.execute(_CREATE_PRICE_HISTORY_INDEX)
            connection.execute(_CREATE_BUDGETS)

    @contextmanager
    def _connect(self, write=False):
        connection = sqlite3.connect(self.path, timeout=10)
        connection.row_factory = sqlite3.Row
        try:
            connection.execute("PRAGMA foreign_keys = ON")
            with connection:
                if write:
                    connection.execute("BEGIN IMMEDIATE")
                yield connection
        finally:
            connection.close()

    @staticmethod
    def _get(connection, id: int):
        if not _valid_id(id):
            raise StoreError("订阅不存在", 404)
        row = connection.execute("SELECT * FROM subscriptions WHERE id = ?", (id,)).fetchone()
        if row is None:
            raise StoreError("订阅不存在", 404)
        return row

    @staticmethod
    def _check_card_binding(connection, card_id):
        if card_id is not None and connection.execute("SELECT 1 FROM cards WHERE id = ?", (card_id,)).fetchone() is None:
            raise StoreError("所选银行卡不存在")

    @staticmethod
    def _write_icon(connection, id, icon):
        # Keep a cleared icon's version so a later upload never reuses its URL.
        connection.execute("""
            INSERT INTO subscription_icons (subscription_id, type, builtin_key, url, image_mime, image, version)
            VALUES (?, ?, ?, ?, ?, ?, 1)
            ON CONFLICT(subscription_id) DO UPDATE SET type = excluded.type, builtin_key = excluded.builtin_key,
                url = excluded.url, image_mime = excluded.image_mime, image = excluded.image, version = version + 1
        """, (id, *icon))

    @classmethod
    def _get_payload(cls, connection, id):
        item = _subscription_payload(cls._get(connection, id))
        return _with_batch_revision(_attach_subscription_details(connection, [item])[0])

    def list(self) -> list:
        with self._connect() as connection:
            # The base rows and detail queries must agree even during renewal.
            connection.execute("BEGIN")
            rows = connection.execute("SELECT * FROM subscriptions ORDER BY due IS NULL, due, id")
            return [_with_batch_revision(item) for item in
                    _attach_subscription_details(connection, [_subscription_payload(row) for row in rows])]

    def create(self, data: dict) -> dict:
        if not isinstance(data, dict):
            raise StoreError("订阅数据必须是 JSON 对象")
        values, extras, icon, anchor = self._prepare({k: v for k, v in data.items() if k != "status"}, "新建订阅")
        with self._connect(write=True) as connection:
            self._check_card_binding(connection, values["card_id"])
            return self._get_payload(connection, self._insert(connection, values, extras, icon, anchor))

    def update(self, id: int, data: dict) -> dict:
        if not isinstance(data, dict):
            raise StoreError("订阅数据必须是 JSON 对象")
        icon = _validated_icon(data["icon"]) if "icon" in data else None
        with self._connect(write=True) as connection:
            row = self._get(connection, id)
            values = _validated(data, _public(row))
            extras = _validated_extras(data, values, self._extras(connection, id))
            if ("amount" in data or "currency" in data) and values["kind"] == row["kind"] and (
                    values["amount"] != row["amount"] or values["currency"] != row["currency"]):
                effective = data.get("price_effective") or today_beijing()
                effective = _date(effective, "调价生效日").isoformat()
                connection.execute("""
                    INSERT INTO subscription_price_history
                        (subscription_id, old_amount, old_currency, new_amount, new_currency, effective, at)
                    VALUES (?, ?, ?, ?, ?, ?, ?)""", (id, row["amount"], row["currency"], values["amount"],
                                                       values["currency"], effective, _now_text()))
            due = None if values["due"] is None else _date(values["due"])
            anchor = row["anchor_day"]
            if due is None:
                anchor = 0
            elif values["due"] != row["due"] or values["kind"] != row["kind"] or row["period"] in ("day", "week"):
                anchor = _anchor(due)
            if values["kind"] == "recurring":
                _shift(due, values["period"], values["interval"], anchor)
            self._check_card_binding(connection, values["card_id"])
            assignments = ", ".join(f"{key} = ?" for key in _SUBSCRIPTION_FIELDS)
            connection.execute(f"UPDATE subscriptions SET {assignments} WHERE id = ?", (*_parameters(values, anchor), id))
            if icon is not None:
                self._write_icon(connection, id, icon)
            self._write_extras(connection, id, extras)
            return self._get_payload(connection, id)

    def batch_update(self, data: dict) -> list:
        if not isinstance(data, dict) or data.keys() != {"items", "patch"}:
            raise StoreError("批量操作必须提供 items 和 patch")
        items, patch = data["items"], data["patch"]
        if not isinstance(items, list) or not 1 <= len(items) <= _MAX_BATCH:
            raise StoreError(f"每次必须选择 1–{_MAX_BATCH} 项订阅")
        if not isinstance(patch, dict) or not patch or not patch.keys() <= _BATCH_FIELDS:
            raise StoreError("批量操作只能修改分类、关联卡或状态")
        if "status" in patch and patch["status"] not in ("paused", "archived"):
            raise StoreError("批量状态只能设为暂停或归档")

        selection = {}
        for item in items:
            if (not isinstance(item, dict) or item.keys() != {"id", "revision"}
                    or not _valid_id(item["id"]) or not isinstance(item["revision"], str)
                    or not re.fullmatch(r"[0-9a-f]{64}", item["revision"])
                    or item["id"] in selection):
                raise StoreError("选择中有无效或重复的订阅，请重新选择")
            selection[item["id"]] = item["revision"]

        extra_keys = [key for key in _BATCH_EXTRAS if key in patch]
        with self._connect(write=True) as connection:
            prepared = []
            checked_cards = set()
            # BEGIN IMMEDIATE covers both preflight and writes: no selected row or
            # card can change between validation and commit.
            for id, revision in selection.items():
                row = self._get(connection, id)
                current = _public(row)
                previous = self._extras(connection, id)
                if revision != _batch_revision(dict(current, anchor_day=row["anchor_day"], **previous)):
                    raise StoreError("所选订阅已变更，请刷新后重新选择", 409)
                if patch.get("status") == "paused" and previous["status"] == "archived":
                    raise StoreError("已归档订阅不能直接暂停，请先单独恢复", 409)
                values = _validated(patch, current)
                extras = _validated_extras(patch, values, previous)
                card_id = values["card_id"]
                if card_id not in checked_cards:
                    try:
                        self._check_card_binding(connection, card_id)
                    except StoreError as exc:
                        raise StoreError(str(exc), 409) from None
                    checked_cards.add(card_id)
                prepared.append((id, card_id, extras))

            for id, card_id, extras in prepared:
                if "card_id" in patch:
                    connection.execute("UPDATE subscriptions SET card_id = ? WHERE id = ?", (card_id, id))
                if extra_keys:
                    columns = ", ".join(extra_keys)
                    params = ", ".join("?" for _ in range(len(extra_keys) + 1))
                    changes = ", ".join(f"{key} = excluded.{key}" for key in extra_keys)
                    connection.execute(f"""INSERT INTO subscription_extras (subscription_id, {columns})
                        VALUES ({params}) ON CONFLICT(subscription_id) DO UPDATE SET {changes}""",
                                       (id, *(extras[key] for key in extra_keys)))
            updated = [_subscription_payload(self._get(connection, id)) for id in selection]
            return [_with_batch_revision(item) for item in _attach_subscription_details(connection, updated)]

    def subscription_icon(self, id: int) -> tuple[str, bytes]:
        if _valid_id(id):
            with self._connect() as connection:
                row = connection.execute("""
                    SELECT image_mime, image FROM subscription_icons
                    WHERE subscription_id = ? AND image_mime IS NOT NULL
                """, (id,)).fetchone()
                if row is not None:
                    return row["image_mime"], row["image"]
        raise StoreError("订阅图标不存在", 404)

    def delete(self, id: int) -> None:
        with self._connect(write=True) as connection:
            self._get(connection, id)
            connection.execute("DELETE FROM subscriptions WHERE id = ?", (id,))

    def renew(self, id: int, expected_due: str, paid_amount=None, paid_currency=None) -> dict:
        with self._connect(write=True) as connection:
            row = self._get(connection, id)
            extras = self._extras(connection, id)
            if row["kind"] != "recurring":
                raise StoreError("非周期项目不能续期", 409)
            if extras["status"] != "active":
                raise StoreError("已暂停或归档的订阅请先恢复再续费", 409)
            paid = _optional_paid(paid_amount, paid_currency, row["currency"])
            due = _date(expected_due, "预期到期日")
            if row["mode"] != "manual":
                raise StoreError("自动续费项不能手动续期", 409)
            if row["due"] != expected_due:
                raise StoreError("到期日已变更，请刷新后重试", 409)
            next_due = _shift(due, row["period"], row["interval"], row["anchor_day"]).isoformat()
            connection.execute("UPDATE subscriptions SET due = ? WHERE id = ?", (next_due, id))
            at = datetime.now(BEIJING).strftime("%Y-%m-%d %H:%M:%S")
            connection.execute("""
                INSERT INTO subscription_renewal_history (subscription_id, from_due, to_due, at, paid_amount, paid_currency)
                VALUES (?, ?, ?, ?, ?, ?)
            """, (id, expected_due, next_due, at, *paid))
            if extras["end_date"] and next_due > extras["end_date"]:
                self._set_status(connection, id, "archived")
            return self._get_payload(connection, id)

    def advance_auto(self, today: str, observed=None) -> list:
        """Move due auto items to dates after today; does not record any payment."""
        day = _date(today, "当天日期")
        with self._connect(write=True) as connection:
            rows = connection.execute("""
                SELECT s.*, e.end_date AS x_end FROM subscriptions s
                LEFT JOIN subscription_extras e ON e.subscription_id = s.id
                WHERE s.kind = 'recurring' AND s.mode = 'auto' AND s.due <= ?
                    AND coalesce(e.status, 'active') = 'active'
                ORDER BY s.due, s.id""", (today,)).fetchall()
            changed = []
            for row in rows:
                # When called by the worker, only roll the exact subscriptions whose
                # reminder decision was persisted; concurrent edits wait for its next tick.
                if observed is not None and not _matches_observation(row, observed.get(row["id"])):
                    continue
                due = _future_due(_date(row["due"]), day, row["period"], row["interval"], row["anchor_day"]).isoformat()
                connection.execute("UPDATE subscriptions SET due = ? WHERE id = ?", (due, row["id"]))
                if row["x_end"] and due > row["x_end"]:
                    self._set_status(connection, row["id"], "archived")
                changed.append(dict(_subscription_payload(row), due=due))
            return _attach_subscription_details(connection, changed)


    # ------------------------------------------------------------------
    # 扩展：伴随表读写
    # ------------------------------------------------------------------
    @staticmethod
    def _extras(connection, id) -> dict:
        row = connection.execute(f"SELECT {', '.join(_EXTRA_KEYS)} FROM subscription_extras WHERE subscription_id = ?",
                                 (id,)).fetchone()
        if row is None:
            return dict(_DEFAULT_EXTRAS)
        result = {key: row[key] for key in _EXTRA_KEYS}
        result["cancel_planned"] = bool(result["cancel_planned"])
        return result

    @staticmethod
    def _write_extras(connection, id, extras):
        connection.execute(f"""
            INSERT INTO subscription_extras (subscription_id, {', '.join(_EXTRA_KEYS)}) VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(subscription_id) DO UPDATE SET status = excluded.status, category = excluded.category,
                manage_url = excluded.manage_url, end_date = excluded.end_date,
                cancel_planned = excluded.cancel_planned, cancel_by = excluded.cancel_by
        """, (id, extras["status"], extras["category"], extras["manage_url"], extras["end_date"],
              int(extras["cancel_planned"]), extras["cancel_by"]))

    @staticmethod
    def _set_status(connection, id, status):
        connection.execute("INSERT INTO subscription_extras (subscription_id, status) VALUES (?, ?) "
                           "ON CONFLICT(subscription_id) DO UPDATE SET status = excluded.status", (id, status))

    def update_history(self, id: int, history_id: int, data: dict) -> dict:
        if not isinstance(data, dict):
            raise StoreError("请求体必须是 JSON 对象")
        with self._connect(write=True) as connection:
            row = self._get(connection, id)
            if not _valid_id(history_id) or connection.execute(
                    "SELECT 1 FROM subscription_renewal_history WHERE id = ? AND subscription_id = ?",
                    (history_id, id)).fetchone() is None:
                raise StoreError("续费记录不存在", 404)
            amount, currency = _optional_paid(data.get("paid_amount"), data.get("paid_currency"), row["currency"])
            connection.execute("UPDATE subscription_renewal_history SET paid_amount = ?, paid_currency = ? WHERE id = ?",
                               (amount, currency, history_id))
            return self._get_payload(connection, id)

    # ------------------------------------------------------------------
    # 预算：每个币种一个月度上限
    # ------------------------------------------------------------------
    def budgets(self) -> list:
        with self._connect() as connection:
            return [{"currency": r["currency"], "amount": r["amount"]}
                    for r in connection.execute("SELECT currency, amount FROM budgets ORDER BY currency")]

    def set_budgets(self, data: dict) -> list:
        items = data.get("items") if isinstance(data, dict) else None
        if not isinstance(items, list) or len(items) > 50:
            raise StoreError("预算必须是不超过 50 项的数组")
        clean = {}
        for item in items:
            if not isinstance(item, dict):
                raise StoreError("预算项必须是对象")
            currency = _currency(item.get("currency"))
            if currency in clean:
                raise StoreError(f"{currency} 的预算重复")
            clean[currency] = _amount(item.get("amount"))
        with self._connect(write=True) as connection:
            connection.execute("DELETE FROM budgets")
            connection.executemany("INSERT INTO budgets (currency, amount) VALUES (?, ?)", clean.items())
        return self.budgets()

    # ------------------------------------------------------------------
    # 批量导入（CSV 解析在浏览器完成，这里逐条校验，全部通过才写入）
    # ------------------------------------------------------------------
    def _prepare(self, data: dict, label: str):
        try:
            values = _validated(data)
            extras = _validated_extras(data, values, dict(_DEFAULT_EXTRAS))
            icon = _validated_icon(data["icon"]) if data.get("icon") is not None else None
            due = None if values["due"] is None else _date(values["due"])
            anchor = _anchor(due) if due is not None else 0
            if values["kind"] == "recurring":
                _shift(due, values["period"], values["interval"], anchor)
        except StoreError as exc:
            raise StoreError(f"{label}：{exc}", exc.status) from None
        return values, extras, icon, anchor

    def _insert(self, connection, values, extras, icon, anchor) -> int:
        columns = ", ".join(_SUBSCRIPTION_FIELDS)
        placeholders = ", ".join("?" for _ in _SUBSCRIPTION_FIELDS)
        cursor = connection.execute(f"INSERT INTO subscriptions ({columns}) VALUES ({placeholders})",
                                    _parameters(values, anchor))
        new_id = cursor.lastrowid
        if icon is not None:
            self._write_icon(connection, new_id, icon)
        self._write_extras(connection, new_id, extras)
        return new_id

    def import_items(self, data: dict) -> list:
        items = data.get("items") if isinstance(data, dict) else None
        if not isinstance(items, list) or not 1 <= len(items) <= _MAX_IMPORT:
            raise StoreError(f"导入内容必须是 1–{_MAX_IMPORT} 项的数组")
        prepared = []
        for index, item in enumerate(items, 1):
            if not isinstance(item, dict):
                raise StoreError(f"第 {index} 项：必须是对象")
            item = {k: v for k, v in item.items() if k != "status"}
            prepared.append(self._prepare(item, f"第 {index} 项"))
        with self._connect(write=True) as connection:
            for values, *_ in prepared:
                self._check_card_binding(connection, values["card_id"])
            ids = [self._insert(connection, *p) for p in prepared]
            return [self._get_payload(connection, new_id) for new_id in ids]

    # ------------------------------------------------------------------
    # 备份与恢复（不含 Telegram 设置与令牌）
    # ------------------------------------------------------------------
    def export(self) -> dict:
        def data_url(mime, blob):
            return f"data:{mime};base64,{base64.b64encode(blob).decode('ascii')}"
        with self._connect() as connection:
            connection.execute("BEGIN")
            cards = []
            for row in connection.execute("""
                SELECT c.id, c.name, c.preset, c.image_mime, c.image, f.family,
                       e.last4, e.currency, e.expiry, e.note FROM cards c
                LEFT JOIN card_network_faces f ON f.card_id = c.id
                LEFT JOIN card_extras e ON e.card_id = c.id ORDER BY c.id"""):
                card = {"id": row["id"], "name": row["name"],
                        **{k: row[k] for k in _CARD_EXTRA_FIELDS if row[k] is not None}}
                if row["image"] is not None:
                    card["image"] = data_url(row["image_mime"], row["image"])
                else:
                    card["preset"] = row["family"] or row["preset"]
                cards.append(card)
            subs = []
            for row in connection.execute("SELECT * FROM subscriptions ORDER BY id"):
                item = _subscription_payload(row)
                _attach_subscription_details(connection, [item])
                icon_row = connection.execute("""
                    SELECT type, builtin_key, url, image_mime, image FROM subscription_icons
                    WHERE subscription_id = ? AND type IS NOT NULL""", (row["id"],)).fetchone()
                if icon_row is None:
                    item["icon"] = None
                elif icon_row["type"] == "builtin":
                    item["icon"] = {"type": "builtin", "key": icon_row["builtin_key"]}
                elif icon_row["image"] is not None:
                    item["icon"] = {"type": icon_row["type"], "src": data_url(icon_row["image_mime"], icon_row["image"])}
                else:
                    item["icon"] = {"type": "url", "src": icon_row["url"]}
                subs.append(item)
            budgets = [{"currency": r["currency"], "amount": r["amount"]}
                       for r in connection.execute("SELECT currency, amount FROM budgets ORDER BY currency")]
        return {"format": "renewal-desk-backup", "version": 1, "exported_at": _now_text(),
                "subscriptions": subs, "cards": cards, "budgets": budgets}

    def restore(self, data: dict) -> dict:
        backup = data.get("data") if isinstance(data, dict) else None
        if (not isinstance(backup, dict) or backup.get("format") != "renewal-desk-backup"
                or backup.get("version") != 1):
            raise StoreError("不是可识别的续簿备份文件（format/version 不符）")
        subs, cards, budgets = backup.get("subscriptions"), backup.get("cards"), backup.get("budgets", [])
        if not isinstance(subs, list) or not isinstance(cards, list) or not isinstance(budgets, list):
            raise StoreError("备份内容缺少订阅、卡片或预算列表")
        if len(subs) > 5000 or len(cards) > 500:
            raise StoreError("备份条目过多")
        card_plan, card_ids = [], set()
        for index, card in enumerate(cards, 1):
            if not isinstance(card, dict) or not _valid_id(card.get("id")) or card["id"] in card_ids:
                raise StoreError(f"第 {index} 张卡片：编号无效或重复")
            card_ids.add(card["id"])
            try:
                fields = ("name", "preset", "image", *_CARD_EXTRA_FIELDS)
                values = _validated_card({k: card[k] for k in fields if k in card}, creating=True)
            except StoreError as exc:
                raise StoreError(f"第 {index} 张卡片：{exc}") from None
            card_plan.append((card["id"], values))
        sub_plan = []
        for index, item in enumerate(subs, 1):
            if not isinstance(item, dict):
                raise StoreError(f"第 {index} 项订阅：必须是对象")
            label = f"第 {index} 项订阅（{str(item.get('name', ''))[:20]}）"
            body = {k: item[k] for k in (*_FIELDS, *_EXTRA_KEYS, "icon") if k in item}
            old_card = body.get("card_id")
            if old_card is not None and old_card not in card_ids:
                raise StoreError(f"{label}：关联卡不在备份中")
            body["card_id"] = None
            values, extras, icon, anchor = self._prepare(body, label)
            saved_anchor = item.get("anchor_day")
            if type(saved_anchor) is int and 0 <= saved_anchor <= 31 and values["due"] is not None:
                anchor = saved_anchor
            history = []
            for h in item.get("history") or []:
                try:
                    if not isinstance(h, dict):
                        raise StoreError("续费记录格式无效")
                    _date(h.get("from")); _date(h.get("to"))
                    at = _text(h.get("at"), "续费时间")[:40]
                    paid = _optional_paid(h.get("paid_amount"), h.get("paid_currency"), values["currency"])
                except StoreError as exc:
                    raise StoreError(f"{label}：{exc}") from None
                history.append((h["from"], h["to"], at, *paid))
            prices = []
            for p in item.get("price_history") or []:
                try:
                    if not isinstance(p, dict):
                        raise StoreError("价格记录格式无效")
                    prices.append((_amount(p.get("old_amount")), _currency(p.get("old_currency")),
                                   _amount(p.get("new_amount")), _currency(p.get("new_currency")),
                                   _date(p.get("effective"), "生效日").isoformat(), _text(p.get("at"), "记录时间")[:40]))
                except StoreError as exc:
                    raise StoreError(f"{label}：{exc}") from None
            sub_plan.append((values, extras, icon, anchor, old_card, history, prices))
        clean_budgets = {}
        for b in budgets:
            if not isinstance(b, dict):
                raise StoreError("预算项必须是对象")
            clean_budgets[_currency(b.get("currency"))] = _amount(b.get("amount"))
        with self._connect(write=True) as connection:
            connection.execute("DELETE FROM subscriptions")
            connection.execute("DELETE FROM cards")
            connection.execute("DELETE FROM budgets")
            id_map = {}
            for old_id, values in card_plan:
                id_map[old_id] = _insert_card(connection, values)
            for values, extras, icon, anchor, old_card, history, prices in sub_plan:
                values = dict(values, card_id=id_map.get(old_card))
                new_id = self._insert(connection, values, extras, icon, anchor)
                connection.executemany("""
                    INSERT INTO subscription_renewal_history
                        (subscription_id, from_due, to_due, at, paid_amount, paid_currency)
                    VALUES (?, ?, ?, ?, ?, ?)""", ((new_id, *h) for h in history))
                connection.executemany("""
                    INSERT INTO subscription_price_history
                        (subscription_id, old_amount, old_currency, new_amount, new_currency, effective, at)
                    VALUES (?, ?, ?, ?, ?, ?, ?)""", ((new_id, *p) for p in prices))
            connection.executemany("INSERT INTO budgets (currency, amount) VALUES (?, ?)", clean_budgets.items())
        return {"subscriptions": len(sub_plan), "cards": len(card_plan), "budgets": len(clean_budgets)}

    @staticmethod
    def _get_card(connection, id: int):
        row = None
        if _valid_id(id):
            row = connection.execute(_CARD_PUBLIC + " WHERE c.id = ?", (id,)).fetchone()
        if row is None:
            raise StoreError("银行卡不存在", 404)
        return row

    def cards(self) -> list:
        """Return cards with optional last4, currency, expiry and note (str or None).

        last4 keeps leading zeros; currency is a 3-letter uppercase code. expiry
        is YYYY-MM and valid through the last day of that month (Beijing date),
        not its first day. note is plain text, not a card credential field.
        """
        with self._connect() as connection:
            return [_public_card(row) for row in connection.execute(_CARD_PUBLIC + " ORDER BY c.id")]

    def create_card(self, data: dict) -> dict:
        values = _validated_card(data, creating=True)
        with self._connect(write=True) as connection:
            card_id = _insert_card(connection, values)
            return _public_card(self._get_card(connection, card_id))

    def update_card(self, id: int, data: dict) -> dict:
        values = _validated_card(data)
        with self._connect(write=True) as connection:
            previous = self._get_card(connection, id)
            if "name" in values:
                connection.execute("UPDATE cards SET name = ? WHERE id = ?", (values["name"], id))
            if "preset" in values:
                connection.execute("""
                    UPDATE cards SET preset = :preset, image_mime = :image_mime, image = :image,
                        image_version = image_version + (:image IS NOT NULL)
                    WHERE id = :id
                """, {**values, "id": id})
            if 'family' in values:
                connection.execute('INSERT INTO card_network_faces(card_id,family) VALUES (?,?)', (id, values['family']))
            _write_card_extras(connection, id, values, previous)
            return _public_card(self._get_card(connection, id))

    def delete_card(self, id: int) -> None:
        with self._connect(write=True) as connection:
            self._get_card(connection, id)
            # The FK clears all card_id references in the same transaction.
            connection.execute("DELETE FROM cards WHERE id = ?", (id,))

    def card_image(self, id: int) -> tuple[str, bytes]:
        with self._connect() as connection:
            row = None
            if _valid_id(id):
                row = connection.execute("SELECT image_mime, image FROM cards WHERE id = ? AND image IS NOT NULL",
                                         (id,)).fetchone()
            if row is None:
                raise StoreError("卡面图片不存在", 404)
            return row["image_mime"], row["image"]
