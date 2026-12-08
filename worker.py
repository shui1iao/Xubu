"""Standalone reminder worker. Importing this module does not start it."""

import calendar
import http.client
import json
import logging
import os
import re
import secrets
import sqlite3
import time
from contextlib import contextmanager
from datetime import date, datetime, time as day_time, timedelta, timezone
from pathlib import Path

from backup_service import BackupService
from core import Store, StoreError
from telegram_settings import Settings, SettingsStorageError


BEIJING = timezone(timedelta(hours=8), "Asia/Shanghai")
LOG = logging.getLogger(__name__)
ISO_DAY = r"[0-9]{4}-[0-9]{2}-[0-9]{2}"
RENEW = re.compile(rf"r:([0-9]{{1,19}}):({ISO_DAY})")
REVIEW = re.compile(r"([yx]):([A-Za-z0-9_-]{22})")
SNOOZE = re.compile(rf"s:([ht]):([nc]):([0-9]{{1,19}}):({ISO_DAY}):([0-9]{{1,7}})(?::({ISO_DAY}))?")
from config import PUBLIC_ORIGIN

# Telegram buttons need a public address; without PUBLIC_URL messages carry no links.
SUB_URL = PUBLIC_ORIGIN + "/#sub-{}" if PUBLIC_ORIGIN else None
REVIEW_TTL = 600
SNOOZE_TTL = 7 * 86400
CARD_LEADS = (30, 7, 0)
DEFAULT_REMINDERS = (7, 1, 0)
PERIOD_UNIT = {"day": "天", "week": "周", "month": "月", "year": "年"}
NON_RENEWABLE = {
    "trial": "试用不能续费，请在网页转为正常订阅。",
    "once": "一次性项目不能续费。",
    "lifetime": "永久项目无需续费。",
}
# Telegram retains updates for at most 24h and can pick a new ID sequence after a week idle.
OFFSET_MAX_AGE = 5 * 24 * 60 * 60


def day_end(now):
    return datetime.combine(now.date() + timedelta(days=1), day_time(), BEIJING).timestamp()


def short(value, length):
    text = " ".join(str(value).split())
    return text if len(text) <= length else text[:length - 1] + "…"


def kind_of(item):
    return item.get("kind", "recurring")


def can_renew(item):
    return active(item) and kind_of(item) == "recurring" and item["mode"] == "manual" and item["due"] is not None


def item_line(item):
    kind = kind_of(item)
    deadline = cancel_deadline(item)
    if deadline:
        return f"最晚 {deadline} 取消｜{short(item['name'], 80)}｜{item['due']} 续费 {item['amount']} {item['currency']}"
    detail = f'{short(item["name"], 80)}｜{item["amount"]} {item["currency"]}'
    if kind == "lifetime":
        return f"永久｜无到期日｜{detail}"
    due = item["due"]
    if kind == "trial":
        return f"试用截止 {due}｜{detail}"
    if kind == "once":
        return f"一次性项目截止 {due}｜{detail}"
    mode = "手动续费" if item["mode"] == "manual" else "自动计划（不代表实付）"
    period = f'每 {item["interval"]} {PERIOD_UNIT[item["period"]]}'
    return f"{due}｜{detail}｜{period}｜{mode}"


def reminder(item, lead):
    title, event = {
        "recurring": ("续费提醒", "到期"),
        "trial": ("试用提醒", "试用结束"),
        "once": ("一次性到期提醒", "到期"),
    }[kind_of(item)]
    when = f"今天{event}" if lead == 0 else f"还有 {lead} 天{event}"
    return message(f"{title}｜{when}\n{item_line(item)}", (item,),
                   snooze=f'n:{item["id"]}:{item["due"]}:{lead}')


CANCEL_LEADS = (3, 1, 0)


def active(item):
    return item.get("status", "active") == "active"


def cancel_deadline(item):
    """The last day to cancel: explicit date, else the day before the next charge."""
    if not item.get("cancel_planned") or kind_of(item) == "lifetime" or item["due"] is None:
        return None
    if item.get("cancel_by"):
        return item["cancel_by"]
    return (date.fromisoformat(item["due"]) - timedelta(days=1)).isoformat()


def cancel_reminder(item, deadline, lead):
    when = "今天是最后一天" if lead == 0 else f"还有 {lead} 天截止"
    text = (f"取消提醒｜{when}\n{short(item['name'], 80)}｜最晚 {deadline} 前取消，否则 {item['due']} 将续费"
            f"｜{item['amount']} {item['currency']}")
    if item.get("manage_url"):
        text += f"\n管理页：{item['manage_url']}"
    return message(text, (item,), snooze=f'c:{item["id"]}:{item["due"]}:{lead}:{deadline}')


def message(text, items=(), *, snooze=None):
    payload = {"text": text, "link_preview_options": {"is_disabled": True}}
    rows = []
    for item in items:
        name = short(item["name"], 24) if len(items) > 1 else "订阅"
        row = [{"text": f"查看 {name}", "url": SUB_URL.format(item["id"])}] if SUB_URL else []
        if can_renew(item):
            row.append({"text": "标记已续费…", "callback_data": f'r:{item["id"]}:{item["due"]}'})
        rows.append(row)
    if snooze:
        rows.append([{"text": "1 小时后提醒", "callback_data": f"s:h:{snooze}"},
                     {"text": "明天 09:00 提醒", "callback_data": f"s:t:{snooze}"}])
    rows = [row for row in rows if row]
    if rows:
        payload["reply_markup"] = {"inline_keyboard": rows}
    return payload


def review_snapshot(item):
    return json.dumps([item[key] for key in ("name", "amount", "currency", "period", "interval", "anchor_day")])


def review_message(item, token):
    period = f'每 {item["interval"]} {PERIOD_UNIT[item["period"]]}'
    payload = message(f'请核对续费｜{short(item["name"], 80)}\n当前到期：{item["due"]}\n'
                      f'计划金额：{item["amount"]} {item["currency"]}｜{period}\n'
                      '确认后将顺延一个周期并记为已续费，不会填写实付金额。按钮 10 分钟内有效。')
    payload["reply_markup"] = {"inline_keyboard": [[
        {"text": "确认已续费", "callback_data": f"y:{token}"},
        {"text": "取消", "callback_data": f"x:{token}"},
    ]]}
    return payload


def card_expiry(card):
    expiry = card.get("expiry")
    if not isinstance(expiry, str) or not re.fullmatch(r"[0-9]{4}-(?:0[1-9]|1[0-2])", expiry):
        return None
    year, month = map(int, expiry.split("-"))
    return date(year, month, calendar.monthrange(year, month)[1]) if year else None


def card_label(value):
    # Display labels, not free-form card notes or card images. Also mask
    # PAN-like digit sequences someone may have pasted into a label.
    return short(re.sub(r"(?:\d[\s.\-]*){12,}\d", "〔已隐藏号码〕", str(value)), 80)


def card_reminder(card, expiry, lead, linked):
    last4, currency = card.get("last4"), card.get("currency")
    tail = f" · 尾号 {last4}" if isinstance(last4, str) and re.fullmatch(r"[0-9]{4}", last4) else ""
    ccy = f" · {currency}" if isinstance(currency, str) and re.fullmatch(r"[A-Z]{3}", currency) else ""
    when = f"还有 {lead} 天到期" if lead else "今天到期"
    lines = [f"银行卡到期提醒｜{when}", f"{card_label(card['name'])}{tail}{ccy}｜{expiry}"]
    if linked:
        lines.append(f"关联的有效订阅（{len(linked)} 项）：")
        lines.extend(f"· {card_label(item['name'])}" + (f"｜{SUB_URL.format(item['id'])}" if SUB_URL else "") for item in linked[:16])
        if len(linked) > 16:
            lines.append(f"另有 {len(linked) - 16} 项，请在续簿卡包查看。")
    else:
        lines.append("暂无关联的有效订阅。")
    return message("\n".join(lines))


class TelegramError(Exception):
    def __init__(self, code=None, retry_after=30):
        super().__init__(code)
        self.code = code
        self.retry_after = retry_after


class Telegram:
    def __init__(self, token, bot_id, owner):
        self.token, self.bot_id, self.owner = token, bot_id, owner

    def call(self, method, payload):
        # Fixed host, HTTPS with normal certificate validation; no proxies or redirects.
        conn = http.client.HTTPSConnection("api.telegram.org", timeout=8)
        try:
            conn.request("POST", f"/bot{self.token}/{method}",
                         json.dumps(payload).encode("utf-8"),
                         {"Content-Type": "application/json"})
            response = conn.getresponse()
            status = response.status
            retry_header = response.getheader("Retry-After", "")
            body = response.read()
        except (OSError, http.client.HTTPException):
            raise TelegramError() from None
        finally:
            conn.close()
        try:
            parsed = json.loads(body)
        except ValueError:
            parsed = None
        if not isinstance(parsed, dict):
            parsed = {}
        if 200 <= status < 300 and parsed.get("ok") is True:
            return parsed.get("result")
        code = parsed.get("error_code")
        if type(code) is not int:
            code = status if not 200 <= status < 300 else None
        params = parsed.get("parameters")
        retry = params.get("retry_after") if isinstance(params, dict) else None
        if type(retry) is not int or retry < 1:
            retry = int(retry_header) if re.fullmatch(r"[0-9]{1,10}", retry_header) else 30
        retry = max(1, retry)
        raise TelegramError(code, retry)


class Queue:
    def __init__(self, db):
        self.db = db
        self.bot = self.owner = self.generation = None
        self.db.executescript("""
            CREATE TABLE IF NOT EXISTS renewal_worker_outbox (
                id INTEGER PRIMARY KEY,
                reminder_key TEXT UNIQUE,
                bot TEXT,
                owner INTEGER,
                generation TEXT,
                method TEXT NOT NULL,
                payload TEXT,
                expires REAL NOT NULL,
                not_before REAL NOT NULL DEFAULT 0,
                state TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS renewal_worker_pending
                ON renewal_worker_outbox(bot, owner, id) WHERE state = 'pending';
            CREATE TABLE IF NOT EXISTS renewal_worker_review (
                token TEXT PRIMARY KEY,
                generation TEXT NOT NULL,
                sub_id INTEGER NOT NULL,
                due TEXT NOT NULL,
                snapshot TEXT NOT NULL,
                expires REAL NOT NULL
            );
            CREATE TABLE IF NOT EXISTS renewal_worker_poll (
                bot TEXT PRIMARY KEY,
                next_offset INTEGER NOT NULL DEFAULT 0,
                offset_at REAL NOT NULL DEFAULT 0,
                blocked_until REAL NOT NULL DEFAULT 0
            );
        """)
        with self.db:
            self.db.execute("BEGIN IMMEDIATE")
            columns = {row[1] for row in self.db.execute("PRAGMA table_info(renewal_worker_outbox)")}
            if "generation" not in columns:
                self.db.execute("ALTER TABLE renewal_worker_outbox ADD COLUMN generation TEXT")
            if "not_before" not in columns:
                self.db.execute("ALTER TABLE renewal_worker_outbox ADD COLUMN not_before REAL NOT NULL DEFAULT 0")

    def bind(self, config):
        bot = config.bot_id
        owner = int(config.owner_id) if bot is not None else None
        generation = config.generation
        with self.db:
            # No queued delivery is transferable, even after A -> B -> A or a
            # token rotation within the same bot. Keep legacy idempotency keys.
            self.db.execute("""
                UPDATE renewal_worker_outbox SET state = 'skipped', payload = NULL
                WHERE state = 'pending' AND (generation IS NULL OR generation IS NOT ?
                    OR bot IS NOT ? OR owner IS NOT ?)
            """, (generation, bot, owner))
            self.db.execute("DELETE FROM renewal_worker_review WHERE generation != ?", (generation,))
            if bot is not None:
                self.db.execute("INSERT OR IGNORE INTO renewal_worker_poll(bot) VALUES (?)", (bot,))
        self.bot, self.owner, self.generation = bot, owner, generation

    def add_reminders(self, reminders, expires, now, deliver):
        # This transaction commits before the caller lets core move any due dates.
        state = "pending" if deliver else "skipped"
        with self.db:
            self.db.execute("DELETE FROM renewal_worker_review WHERE expires <= ?", (now,))
            self.db.execute("""
                UPDATE renewal_worker_outbox SET state = 'expired', payload = NULL
                WHERE state = 'pending' AND expires <= ?
            """, (now,))
            self.db.execute("""
                UPDATE renewal_worker_outbox SET payload = NULL
                WHERE state = 'skipped' AND expires <= ? AND payload IS NOT NULL
            """, (now,))
            self.db.executemany("""
                INSERT INTO renewal_worker_outbox
                    (reminder_key, bot, owner, generation, method, payload, expires, state)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(reminder_key) DO NOTHING
            """, ((key, self.bot, self.owner, self.generation, method,
                   json.dumps(payload) if deliver else None, expires, state)
                  for key, method, payload in reminders))

    def open_review(self, item, now):
        token = secrets.token_urlsafe(16)
        with self.db:
            self.db.execute("DELETE FROM renewal_worker_review WHERE generation = ? AND sub_id = ?",
                            (self.generation, item["id"]))
            self.db.execute("INSERT INTO renewal_worker_review VALUES (?, ?, ?, ?, ?, ?)",
                            (token, self.generation, item["id"], item["due"], review_snapshot(item), now + REVIEW_TTL))
        return token

    def consume_review(self, db, token, now):
        # Caller commits this together with the guarded subscription change.
        return db.execute("""
            DELETE FROM renewal_worker_review WHERE token = ? AND generation = ? AND expires > ?
            RETURNING sub_id, due, snapshot
        """, (token, self.generation, now)).fetchone()

    def add_snooze(self, source_key, callback, target):
        key = f"s:{self.generation}:{source_key}"
        # Use the existing outbox and bind the new job to the original
        # reminder and ownership generation. The first accepted choice wins.
        with self.db:
            self.db.execute("""
                INSERT INTO renewal_worker_outbox
                    (reminder_key, bot, owner, generation, method, payload, expires, not_before, state)
                SELECT ?, bot, owner, generation, 'snoozedReminder', ?, ?, ?, 'pending'
                FROM renewal_worker_outbox WHERE reminder_key = ? AND bot = ? AND owner = ?
                    AND generation = ? AND state = 'sent'
                ON CONFLICT(reminder_key) DO NOTHING
            """, (key, json.dumps(callback), target + SNOOZE_TTL, target,
                  source_key, self.bot, self.owner, self.generation))
            return self.db.execute("SELECT not_before, state FROM renewal_worker_outbox WHERE reminder_key = ?",
                                   (key,)).fetchone()

    def cursor(self):
        return self.db.execute("""
            SELECT next_offset, offset_at, blocked_until FROM renewal_worker_poll WHERE bot = ?
        """, (self.bot,)).fetchone()

    def forget_old_cursor(self):
        with self.db:
            self.db.execute("""
                UPDATE renewal_worker_poll SET next_offset = 0, offset_at = 0 WHERE bot = ?
            """, (self.bot,))

    def blocked_until(self, deadline):
        with self.db:
            self.db.execute("""
                UPDATE renewal_worker_poll SET blocked_until = ? WHERE bot = ?
            """, (deadline, self.bot))

    def accept_update(self, next_offset, jobs):
        with self.db:
            self.db.executemany("""
                INSERT INTO renewal_worker_outbox (bot, owner, generation, method, payload, expires, state)
                VALUES (?, ?, ?, ?, ?, ?, 'pending')
            """, ((self.bot, self.owner, self.generation, method, json.dumps(payload), expires)
                  for method, payload, expires in jobs))
            self.db.execute("""
                UPDATE renewal_worker_poll SET next_offset = ?, offset_at = ? WHERE bot = ?
            """, (next_offset, time.time(), self.bot))

    def next_job(self, now):
        return self.db.execute("""
            SELECT id, method, payload FROM renewal_worker_outbox
            WHERE state = 'pending' AND bot = ? AND owner = ? AND generation = ? AND expires > ?
                AND not_before <= ? AND (? OR reminder_key IS NULL OR method = 'snoozedReminder')
            ORDER BY (method = 'answerCallbackQuery') DESC, id LIMIT 1
        """, (self.bot, self.owner, self.generation, now.timestamp(), now.timestamp(), now.hour >= 9)).fetchone()

    def finish(self, job, state):
        with self.db:
            self.db.execute("""
                UPDATE renewal_worker_outbox SET state = ?, payload = NULL WHERE id = ?
            """, (state, job))


class Retry:
    def __init__(self):
        self.next = 0
        self.delay = 1

    def ready(self):
        return time.monotonic() >= self.next

    def success(self, wait=0):
        self.next = time.monotonic() + wait
        self.delay = 1

    def fail(self):
        self.next = time.monotonic() + self.delay
        self.delay = min(120, self.delay * 2)


class _ReviewStore(Store):
    """Run the existing Store.renew on the transaction that consumes the review."""

    def __init__(self, store, db):
        self.path, self.db = store.path, db

    @contextmanager
    def _connect(self, write=False):
        yield self.db


class Worker:
    def __init__(self, store, db, settings, backups=None):
        self.store, self.settings, self.backups = store, settings, backups
        self.telegram = self.config_key = None
        self.queue = Queue(db)
        self.blocked = 0
        self.poll_retry, self.send_retry = Retry(), Retry()
        self.next_schedule = 0
        self.next_backup_check = 0
        self.receipt = None

    def refresh(self, config):
        key = (config.generation, config.enabled)
        if key == self.config_key:
            return
        self.queue.bind(config)
        self.blocked = self.queue.cursor()[2] if config.enabled else 0
        self.telegram = (Telegram(config.token, config.bot_id, int(config.owner_id))
                         if config.enabled else None)
        self.poll_retry.success()
        self.send_retry.success()
        self.next_schedule = 0
        self.config_key = key

    def schedule(self, now):
        reminders = []
        today = now.date()
        observed = {}
        if now.hour >= 9:
            items = self.store.list()
            if self.telegram:
                for card in self.store.cards():
                    expires = card_expiry(card)
                    if expires is not None and (card_lead := (expires - today).days) in CARD_LEADS:
                        reminders.append((f'card:{card["id"]}:{expires}:{card_lead}', 'cardExpiryReminder',
                                          {"card_id": card["id"], "expiry": expires.isoformat(), "lead": card_lead}))
            for item in items:
                kind, due = kind_of(item), item["due"]
                if kind == "lifetime" or due is None or not active(item):
                    continue
                deadline = cancel_deadline(item)
                if deadline and self.telegram:
                    cancel_lead = (date.fromisoformat(deadline) - today).days
                    if cancel_lead in CANCEL_LEADS:
                        reminders.append((f'c:{item["id"]}:{deadline}:{cancel_lead}', 'sendMessage',
                                          cancel_reminder(item, deadline, cancel_lead)))
                lead = (date.fromisoformat(due) - today).days
                auto = kind == "recurring" and item["mode"] == "auto"
                if auto and lead <= 0:
                    observed[item['id']] = item
                # Without Telegram keep only non-deliverable same-day auto records.
                if (lead >= 0 and lead in item.get("reminders", DEFAULT_REMINDERS)
                        and (self.telegram or (auto and lead == 0))):
                    reminders.append((f'{item["id"]}:{due}:{lead}', 'sendMessage',
                                      reminder(item, lead) if self.telegram else None))
        self.queue.add_reminders(reminders, day_end(now), now.timestamp(), self.telegram is not None)
        if observed:
            self.store.advance_auto(today.isoformat(), observed=observed)

    def upcoming(self, today):
        start_date, end_date = today.isoformat(), (today + timedelta(days=7)).isoformat()
        items = sorted((i for i in self.store.list() if active(i)), key=lambda item: (item["due"] or "", item["id"]))
        dated = [i for i in items if kind_of(i) != "lifetime" and i["due"] is not None]
        overdue = [i for i in dated if i["due"] < start_date]
        groups = [
            ("逾期续费待办（手动）", [i for i in overdue if can_renew(i)]),
            (f"即将到期（含今天至第7天：{start_date} ～ {end_date}）",
             [i for i in dated if start_date <= i["due"] <= end_date]),
            ("试用已结束", [i for i in overdue if kind_of(i) == "trial"]),
            ("一次性项目已到期", [i for i in overdue if kind_of(i) == "once"]),
            ("永久项目", [i for i in items if kind_of(i) == "lifetime"]),
        ]
        cancels = [i for i in dated if cancel_deadline(i) and cancel_deadline(i) <= end_date]
        if cancels:
            groups.insert(0, ("准备取消（7 天内截止）", cancels))
        for index, (title, group) in enumerate(groups):
            if not group and title.startswith(("逾期续费", "即将到期")):
                yield message(f"{title}\n无")
            for start in range(0, len(group), 8):
                part = group[start:start + 8]
                yield message(title + "\n" + "\n".join(item_line(item) for item in part), part)

    def is_owner(self, user):
        return (self.telegram is not None and isinstance(user, dict)
                and type(user.get("id")) is int and user["id"] == self.telegram.owner)

    def is_owner_chat(self, msg):
        chat = msg.get("chat") if isinstance(msg, dict) else None
        return self.is_owner(chat) and chat.get("type") == "private"

    def subscription(self, item_id):
        try:
            with self.store._connect() as db:
                db.execute("BEGIN")
                return self.store._get_payload(db, item_id)
        except StoreError:
            return None

    def snooze_item(self, match):
        if match is None:
            return None
        _, kind, item_id, expected_due, lead, deadline = match.groups()
        item = self.subscription(int(item_id))
        if item is None or not active(item) or item["due"] != expected_due:
            return None
        if kind == "c":
            return item if deadline and int(lead) in CANCEL_LEADS and cancel_deadline(item) == deadline else None
        return item if not deadline and int(lead) in item.get("reminders", DEFAULT_REMINDERS) else None

    def snooze(self, match, data, now):
        if self.snooze_item(match) is None:
            return "订阅到期日或提醒设置已变化，无法稍后提醒。"
        choice, kind, item_id, due, lead, deadline = match.groups()
        source = f"c:{item_id}:{deadline}:{lead}" if kind == "c" else f"{item_id}:{due}:{lead}"
        wake_at = (now + timedelta(hours=1) if choice == "h" else
                   datetime.combine(now.date() + timedelta(days=1), day_time(9), BEIJING))
        saved = self.queue.add_snooze(source, data, wake_at.timestamp())
        if saved is None:
            return "此提醒已失效。"
        if saved[1] != "pending" or saved[0] + SNOOZE_TTL <= now.timestamp():
            return "此提醒已处理，无需再次设置。"
        when = datetime.fromtimestamp(saved[0], BEIJING).strftime("%m-%d %H:%M")
        return f"已安排在 {when}（北京时间）提醒。"

    def resolve_review(self, action, token, timestamp, stale):
        try:
            with self.store._connect(write=True) as db:
                saved = self.queue.consume_review(db, token, timestamp)
                if saved is None:
                    return stale
                if action == "x":
                    return "已取消，订阅未修改。"
                item_id, expected_due, snapshot = saved
                item = self.store._get_payload(db, item_id)
                if (not can_renew(item) or item["due"] != expected_due
                        or review_snapshot(item) != snapshot):
                    return stale
                renewed = _ReviewStore(self.store, db).renew(item_id, expected_due)
                return f'已标记续费，下次到期：{renewed["due"]}'
        except StoreError:
            return stale

    def update_jobs(self, update, now):
        msg = update.get("message")
        if self.is_owner_chat(msg) and self.is_owner(msg.get("from")):
            text = msg.get("text")
            command = text.strip().split(maxsplit=1) if isinstance(text, str) else []
            if command and command[0] in ("/start", "/upcoming"):
                for payload in self.upcoming(now.date()):
                    yield "sendMessage", payload, now.timestamp() + 900
        query = update.get("callback_query")
        if not (isinstance(query, dict) and self.is_owner(query.get("from"))
                and self.is_owner_chat(query.get("message")) and isinstance(query.get("id"), str)):
            return
        data = query.get("data")
        if not isinstance(data, str):
            return
        timestamp = now.timestamp()
        reply = "此按钮已失效，请用 /upcoming 刷新。"
        if match := RENEW.fullmatch(data):
            item = self.subscription(int(match[1]))
            if item is not None:
                if kind_of(item) in NON_RENEWABLE:
                    reply = NON_RENEWABLE[kind_of(item)]
                elif item["mode"] == "auto":
                    reply = "自动计划不能手动续费。"
                elif can_renew(item) and item["due"] == match[2]:
                    token = self.queue.open_review(item, timestamp)
                    yield "sendMessage", review_message(item, token), timestamp + REVIEW_TTL
                    reply = "请核对并确认，暂未修改订阅。"
        elif match := REVIEW.fullmatch(data):
            reply = self.resolve_review(*match.groups(), timestamp, reply)
        elif match := SNOOZE.fullmatch(data):
            reply = self.snooze(match, data, now)
        yield "answerCallbackQuery", {"callback_query_id": query["id"], "text": reply}, timestamp + 30

    def handle_api_error(self, exc, retry, method):
        if exc.code == 429:
            self.blocked = time.time() + exc.retry_after
            self.queue.blocked_until(self.blocked)
            LOG.warning("Telegram rate limit: waiting %s seconds", exc.retry_after)
        else:
            retry.fail()
            LOG.warning("Telegram %s unavailable (%s); retrying", method, exc.code or "network/response")

    def poll(self):
        offset, saved_at, _ = self.queue.cursor()
        if offset and time.time() - saved_at >= OFFSET_MAX_AGE:
            self.queue.forget_old_cursor()
            offset = 0
        try:
            updates = self.telegram.call("getUpdates", {"offset": offset, "limit": 25, "timeout": 2,
                                                        "allowed_updates": ["message", "callback_query"]})
            if not isinstance(updates, list) or any(
                not isinstance(u, dict) or type(u.get("update_id")) is not int for u in updates
            ):
                raise TelegramError()
        except TelegramError as exc:
            self.handle_api_error(exc, self.poll_retry, "getUpdates")
            return
        for update in sorted(updates, key=lambda u: u["update_id"]):
            uid = update["update_id"]
            if uid >= offset:
                jobs = list(self.update_jobs(update, datetime.now(BEIJING)))
                offset = uid + 1
                self.queue.accept_update(offset, jobs)
        self.poll_retry.success(1)

    def save_receipt(self):
        if self.receipt is not None:
            self.queue.finish(*self.receipt)
            self.receipt = None

    def send(self, now=None):
        if not self.telegram:
            return
        job = self.queue.next_job(now or datetime.now(BEIJING))
        if job is None:
            return
        job_id, method, raw = job
        payload = json.loads(raw)
        if method == "snoozedReminder":
            match = SNOOZE.fullmatch(payload)
            item = self.snooze_item(match)
            if item is None:
                self.queue.finish(job_id, "skipped")
                return
            text = f"稍后提醒｜{item_line(item)}"
            if match[2] == "c":
                text = f"稍后提醒｜取消截止 {match[6]}\n{item_line(item)}"
                if item.get("manage_url"):
                    text += f'\n管理页：{item["manage_url"]}'
            method, payload = "sendMessage", message(text, (item,))
        elif method == "cardExpiryReminder":
            card_id = payload["card_id"]
            card = next((card for card in self.store.cards() if card["id"] == card_id), None)
            expires = card_expiry(card) if card else None
            if expires is None or expires.isoformat() != payload["expiry"]:
                self.queue.finish(job_id, "skipped")
                return
            linked = [item for item in self.store.list() if active(item) and item.get("card_id") == card_id]
            method, payload = "sendMessage", card_reminder(card, expires, payload["lead"], linked)
        if method == "sendMessage":
            payload["chat_id"] = self.telegram.owner
        try:
            self.telegram.call(method, payload)
        except TelegramError as exc:
            if exc.code in (400, 403):
                # Invalid/expired request or bot blocked by the private chat.
                self.receipt = (job_id, "failed")
                self.send_retry.success(1)
                LOG.warning("Telegram rejected %s (%s); dropped that delivery", method, exc.code)
                self.save_receipt()
            else:
                self.handle_api_error(exc, self.send_retry, method)
        else:
            self.receipt = (job_id, "sent")
            self.send_retry.success(1)
            self.save_receipt()

    def _run_telegram(self, retry, operation):
        if not self.telegram or not retry.ready() or time.time() < self.blocked:
            return
        # Refresh again immediately before each network operation. A successful
        # settings write cannot race ahead of a request still using the old owner.
        with self.settings.worker_config() as config:
            self.refresh(config)
            if self.telegram and retry.ready() and time.time() >= self.blocked:
                operation()

    def step(self):
        if self.backups and time.monotonic() >= self.next_backup_check:
            self.next_backup_check = time.monotonic() + 60
            try:
                self.backups.run(datetime.now(BEIJING))
            except (StoreError, sqlite3.Error):
                LOG.warning("无法读取或保存自动备份状态，稍后重试")
        self.save_receipt()
        with self.settings.worker_config() as config:
            self.refresh(config)
            if time.monotonic() >= self.next_schedule:
                self.schedule(datetime.now(BEIJING))
                self.next_schedule = time.monotonic() + 15
        self._run_telegram(self.poll_retry, self.poll)
        self._run_telegram(self.send_retry, self.send)


def main():
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    path = os.environ.get("DB_PATH") or "data/renewals.sqlite"
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    store = Store(path)
    db = sqlite3.connect(path, timeout=5)
    try:
        worker = Worker(store, db, Settings(path), BackupService(store))
        settings_unavailable = False
        while True:
            try:
                worker.step()
            except SettingsStorageError:
                if not settings_unavailable:
                    LOG.warning("Telegram 设置暂不可读，本轮不发送，稍后重试")
                settings_unavailable = True
            except sqlite3.OperationalError as exc:
                code = getattr(exc, "sqlite_errorcode", None)
                busy = ((code & 255) in (5, 6) if code is not None else  # SQLITE_BUSY / SQLITE_LOCKED
                        str(exc).startswith(("database is locked", "database table is locked",
                                             "database schema is locked")))
                if not busy:
                    raise
                LOG.warning("SQLite busy; retrying")
            else:
                settings_unavailable = False
            time.sleep(1 if worker.telegram and not settings_unavailable else 5)
    except KeyboardInterrupt:
        pass
    finally:
        db.close()


if __name__ == "__main__":
    main()
