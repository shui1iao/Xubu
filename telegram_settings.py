"""Private Telegram configuration shared by the web server and the worker."""

import fcntl
import json
import os
import re
import stat
import tempfile
import uuid
from contextlib import contextmanager
from dataclasses import asdict, dataclass, field
from pathlib import Path

from core import StoreError


_TOKEN = re.compile(r"[1-9][0-9]{0,18}:[A-Za-z0-9_-]{1,256}")
_OWNER = re.compile(r"[0-9]{1,19}")
_GENERATION = re.compile(r"[a-f0-9]{32}")
_PRIVATE_OPEN = os.O_NOFOLLOW | os.O_NONBLOCK
_MAX_BYTES = 4096


class SettingsStorageError(StoreError):
    def __init__(self):
        super().__init__("无法访问 Telegram 设置，请稍后重试", 500)


def _valid_owner(value):
    return _OWNER.fullmatch(value) and 0 < int(value) < 2**63


@dataclass(frozen=True)
class _Config:
    enabled: bool = False
    owner_id: str = ""
    token: str = field(default="", repr=False)
    generation: str = ""

    @property
    def bot_id(self):
        return self.token.split(":", 1)[0] if self.token and self.owner_id else None

    def public(self):
        return {"configured": self.bot_id is not None, "enabled": self.enabled,
                "owner_id": self.owner_id, "has_token": bool(self.token)}


def _check_private(fd):
    info = os.fstat(fd)
    if (not stat.S_ISREG(info.st_mode) or stat.S_IMODE(info.st_mode) != 0o600
            or info.st_uid != os.geteuid()):
        raise SettingsStorageError()


class Settings:
    def __init__(self, path):
        db = Path(path).resolve()
        self.path = db.with_name(db.name + ".telegram.json")
        self._lock_path = db.with_name(db.name + ".telegram.lock")

    @contextmanager
    def _locked(self, exclusive=False):
        # Lock a stable sibling, not the config inode replaced by rename.
        fd = None
        try:
            try:
                self.path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
                fd = os.open(self._lock_path, os.O_CREAT | os.O_RDWR | _PRIVATE_OPEN, 0o600)
                _check_private(fd)
                fcntl.flock(fd, fcntl.LOCK_EX if exclusive else fcntl.LOCK_SH)
            except OSError:
                raise SettingsStorageError() from None
            yield
        finally:
            if fd is not None:
                os.close(fd)

    def _read(self):
        try:
            fd = os.open(self.path, os.O_RDONLY | _PRIVATE_OPEN)
        except FileNotFoundError:
            return _Config()
        except OSError:
            raise SettingsStorageError() from None
        try:
            with os.fdopen(fd, "rb") as handle:
                _check_private(handle.fileno())
                raw = handle.read(_MAX_BYTES + 1)
            if len(raw) > _MAX_BYTES:
                raise SettingsStorageError()
            config = _Config(**json.loads(raw))
        except (OSError, ValueError, TypeError, RecursionError):
            raise SettingsStorageError() from None
        if (type(config.enabled) is not bool
                or not isinstance(config.owner_id, str)
                or (config.owner_id and not _valid_owner(config.owner_id))
                or not isinstance(config.token, str)
                or (config.token and not _TOKEN.fullmatch(config.token))
                or not isinstance(config.generation, str)
                or (bool(config.token or config.owner_id) != bool(config.generation))
                or (config.generation and not _GENERATION.fullmatch(config.generation))
                or (config.enabled and config.bot_id is None)):
            raise SettingsStorageError()
        return config

    def _replace(self, config):
        temporary = None
        try:
            fd, temporary = tempfile.mkstemp(prefix=".telegram-", dir=self.path.parent)
            with os.fdopen(fd, "w", encoding="utf-8") as handle:
                os.fchmod(handle.fileno(), 0o600)
                json.dump(asdict(config), handle, separators=(",", ":"))
                handle.flush()
                os.fsync(handle.fileno())
            os.replace(temporary, self.path)
            temporary = None
            parent = os.open(self.path.parent, os.O_RDONLY | os.O_DIRECTORY)
            try:
                os.fsync(parent)
            finally:
                os.close(parent)
        except OSError:
            raise SettingsStorageError() from None
        finally:
            if temporary is not None:
                try:
                    os.unlink(temporary)
                except OSError:
                    pass

    def public(self):
        with self._locked():
            return self._read().public()

    def update(self, data):
        if not isinstance(data, dict):
            raise StoreError("Telegram 设置必须是 JSON 对象")
        enabled, owner, token = data.get("enabled"), data.get("owner_id"), data.get("token", "")
        if type(enabled) is not bool:
            raise StoreError("启用状态必须是布尔值")
        if not isinstance(owner, str):
            raise StoreError("机主 ID 必须是文本")
        owner = owner.strip()
        if owner:
            if not _valid_owner(owner):
                raise StoreError("机主 ID 必须是有效的正整数私聊 ID")
            owner = str(int(owner))
        if not isinstance(token, str):
            raise StoreError("Bot Token 必须是文本")
        token = token.strip()
        if token and not _TOKEN.fullmatch(token):
            raise StoreError("Bot Token 格式无效")
        with self._locked(exclusive=True):
            current = self._read()
            token = token or current.token
            if enabled and not (token and owner):
                raise StoreError("启用 Telegram 前请填写 Bot Token 和机主 ID")
            # A pause preserves its queue; an identity change retires it even
            # if the former owner and token are restored before the next tick.
            generation = current.generation
            if (token, owner) != (current.token, current.owner_id):
                generation = uuid.uuid4().hex if token or owner else ""
            updated = _Config(enabled, owner, token, generation)
            if updated != current:
                self._replace(updated)
            return updated.public()

    def clear(self):
        with self._locked(exclusive=True):
            cleared = _Config()
            self._replace(cleared)
            return cleared.public()

    @contextmanager
    def worker_config(self):
        """Private snapshot; guard an in-flight worker operation against config changes."""
        with self._locked():
            yield self._read()
