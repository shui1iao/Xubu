"""Scheduled business-data exports shared by the web server and the worker."""

import fcntl
import json
import logging
import os
import re
import sqlite3
import stat
import tempfile
from contextlib import closing, contextmanager
from datetime import datetime, timedelta

from core import BEIJING, StoreError


LOG = logging.getLogger(__name__)
BACKUP_NAME = re.compile(r"renewal-desk-([0-9]{4}-[0-9]{2}-[0-9]{2})\.json")
_TEMP_NAME = re.compile(r"\.renewal-desk-[a-z0-9_]{8}\.tmp")
_SAFE_OPEN = os.O_NOFOLLOW | os.O_NONBLOCK
MAX_FILE_BYTES = 40 * 1024 * 1024  # Also accepted by the existing restore picker.
MAX_TOTAL_BYTES = 256 * 1024 * 1024
MAX_RETENTION = 90
BACKUP_HOUR = 3
RETRY_DELAY = timedelta(minutes=15)
_CARD_FIELDS = ("last4", "currency", "expiry", "note")


class BackupStorageError(StoreError):
    def __init__(self, message="无法访问自动备份存储，请稍后重试"):
        super().__init__(message, 503)


def _private_file(info):
    return stat.S_ISREG(info.st_mode) and stat.S_IMODE(info.st_mode) == 0o600 and info.st_uid == os.geteuid()


class BackupService:
    def __init__(self, store):
        self.store = store
        self.directory = store.path.parent / "backups"
        self.lock_path = store.path.with_name(store.path.name + ".backups.lock")
        with self._db() as db:
            db.execute("""CREATE TABLE IF NOT EXISTS renewal_backup_state (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                enabled INTEGER NOT NULL DEFAULT 1,
                retention INTEGER NOT NULL DEFAULT 14,
                last_success TEXT,
                last_error_at TEXT,
                last_error TEXT
            )""")
            db.execute("INSERT OR IGNORE INTO renewal_backup_state (id) VALUES (1)")

    @contextmanager
    def _db(self):
        with closing(sqlite3.connect(self.store.path, timeout=10)) as db, db:
            db.row_factory = sqlite3.Row
            yield db

    @contextmanager
    def _locked(self, exclusive=False):
        fd = None
        try:
            try:
                fd = os.open(self.lock_path, os.O_CREAT | os.O_RDWR | _SAFE_OPEN, 0o600)
                if not _private_file(os.fstat(fd)):
                    raise BackupStorageError()
                fcntl.flock(fd, fcntl.LOCK_EX if exclusive else fcntl.LOCK_SH)
            except OSError:
                raise BackupStorageError() from None
            yield
        finally:
            if fd is not None:
                os.close(fd)

    def _state(self):
        with self._db() as db:
            return db.execute("SELECT * FROM renewal_backup_state WHERE id = 1").fetchone()

    def _record(self, success, error_at, error):
        with self._db() as db:
            db.execute("""UPDATE renewal_backup_state
                SET last_success = coalesce(?, last_success), last_error_at = ?, last_error = ? WHERE id = 1""",
                       (success, error_at, error))

    def _check_directory(self, create=False):
        if create:
            self.directory.mkdir(mode=0o700, exist_ok=True)
        try:
            info = self.directory.lstat()
        except FileNotFoundError:
            return False
        if (not stat.S_ISDIR(info.st_mode) or stat.S_IMODE(info.st_mode) != 0o700
                or info.st_uid != os.geteuid()):
            raise BackupStorageError()
        return True

    def _files(self, clean_temporary=False):
        if not self._check_directory():
            return []
        files = []
        with os.scandir(self.directory) as entries:
            for entry in entries:
                match = BACKUP_NAME.fullmatch(entry.name)
                temporary = clean_temporary and _TEMP_NAME.fullmatch(entry.name)
                if not (match or temporary):
                    continue
                info = entry.stat(follow_symlinks=False)
                if not _private_file(info):
                    continue
                if temporary:
                    os.unlink(entry.path)
                else:
                    files.append({"name": entry.name, "date": match[1], "size": info.st_size})
        return sorted(files, key=lambda item: item["name"], reverse=True)

    def _public(self, state):
        try:
            files = self._files()
            available = True
        except (OSError, BackupStorageError):
            files, available = [], False
        return {"enabled": bool(state["enabled"]), "retention": state["retention"],
                "schedule": f"{BACKUP_HOUR:02d}:00", "timezone": "Asia/Shanghai",
                "max_total_bytes": MAX_TOTAL_BYTES, "storage_available": available,
                "last_success": state["last_success"], "files": files,
                "last_error": ({"at": state["last_error_at"], "message": state["last_error"]}
                               if state["last_error"] else None)}

    def public(self):
        with self._locked():
            return self._public(self._state())

    def update(self, data):
        enabled, retention = data.get("enabled"), data.get("retention")
        if type(enabled) is not bool:
            raise StoreError("自动备份启用状态必须是布尔值")
        if type(retention) is not int or not 1 <= retention <= MAX_RETENTION:
            raise StoreError(f"备份保留份数须为 1–{MAX_RETENTION} 的整数")
        with self._locked(exclusive=True):
            with self._db() as db:
                db.execute("UPDATE renewal_backup_state SET enabled = ?, retention = ? WHERE id = 1",
                           (enabled, retention))
            return self._public(self._state())

    def _export(self):
        # A reserved SQLite lock keeps the Store.export() snapshot and fallback
        # card metadata consistent even when the web process edits a card.
        with self._db() as db:
            db.execute("BEGIN IMMEDIATE")
            data = self.store.export()
            columns = {row["name"] for row in db.execute("PRAGMA table_info(card_extras)")}
            cards = {card["id"]: card for card in data["cards"]}
            fields = [field for field in _CARD_FIELDS if field in columns]
            if "card_id" in columns and fields:
                # Only these explicitly recognized bank fields can enter the backup.
                for row in db.execute(f"SELECT card_id, {', '.join(fields)} FROM card_extras"):
                    if (card := cards.get(row["card_id"])) is not None:
                        for field in fields:
                            card.setdefault(field, row[field])
        return {key: data[key] for key in ("format", "version", "exported_at", "subscriptions", "cards", "budgets")}

    def _sync_directory(self):
        fd = os.open(self.directory, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
        try:
            os.fsync(fd)
        finally:
            os.close(fd)

    def _write(self, name, data):
        temporary = None
        try:
            fd, temporary = tempfile.mkstemp(prefix=".renewal-desk-", suffix=".tmp", dir=self.directory)
            with os.fdopen(fd, "wb") as handle:
                os.fchmod(handle.fileno(), 0o600)
                written = 0
                encoder = json.JSONEncoder(ensure_ascii=False, allow_nan=False, separators=(",", ":"))
                for chunk in encoder.iterencode(data):
                    raw = chunk.encode("utf-8")
                    written += len(raw)
                    if written > MAX_FILE_BYTES:
                        raise BackupStorageError("业务备份超过 40 MiB，未生成新文件")
                    handle.write(raw)
                handle.flush()
                os.fsync(handle.fileno())
            os.replace(temporary, self.directory / name)
            temporary = None
            self._sync_directory()
        finally:
            if temporary is not None:
                os.unlink(temporary)

    def _prune(self, files, retention):
        size = sum(file["size"] for file in files)
        changed = False
        while len(files) > retention or size > MAX_TOTAL_BYTES:
            oldest = files.pop()
            (self.directory / oldest["name"]).unlink()
            size -= oldest["size"]
            changed = True
        if changed:
            self._sync_directory()

    def run(self, now):
        """Take at most one daily snapshot, catch up after 03:00, and retry failures."""
        now = now.astimezone(BEIJING)
        stamp, today = now.isoformat(timespec="seconds"), now.date().isoformat()
        with self._locked(exclusive=True):
            state = self._state()
            if state["last_error_at"] and now - datetime.fromisoformat(state["last_error_at"]) < RETRY_DELAY:
                return False
            success, error = None, None
            name = f"renewal-desk-{today}.json"
            try:
                files = self._files(clean_temporary=True)
                if state["enabled"] and now.hour >= BACKUP_HOUR:
                    today_file = next((file for file in files if file["name"] == name), None)
                    if today_file is None:
                        self._check_directory(create=True)
                        # An unrecognized file (including symlinks) must not be replaced.
                        if os.path.lexists(self.directory / name):
                            raise BackupStorageError()
                        self._write(name, self._export())
                        success = stamp
                        files = self._files()
                    elif not (state["last_success"] or "").startswith(today):
                        # Recover a file committed immediately before the worker stopped.
                        if not 0 < today_file["size"] <= MAX_FILE_BYTES:
                            raise BackupStorageError()
                        self._sync_directory()
                        saved_at = (self.directory / name).stat().st_mtime
                        success = datetime.fromtimestamp(saved_at, BEIJING).isoformat(timespec="seconds")
                self._prune(files, state["retention"])
            except BackupStorageError as exc:
                error = str(exc)
            except (OSError, sqlite3.Error, ValueError, TypeError):
                error = "自动备份未完成，请检查磁盘空间、文件权限及数据库状态"
            if error:
                LOG.warning("%s", error)
            if success or error or (state["last_error"] and state["enabled"] and now.hour >= BACKUP_HOUR):
                self._record(success, stamp if error else None, error)
            return success is not None and error is None

    def download(self, name):
        if not BACKUP_NAME.fullmatch(name):
            raise StoreError("备份文件不存在", 404)
        with self._locked():
            try:
                if not self._check_directory():
                    raise FileNotFoundError
                fd = os.open(self.directory / name, os.O_RDONLY | _SAFE_OPEN)
                with os.fdopen(fd, "rb") as handle:
                    info = os.fstat(handle.fileno())
                    if not _private_file(info) or not 0 < info.st_size <= MAX_FILE_BYTES:
                        raise FileNotFoundError
                    return handle.read(MAX_FILE_BYTES + 1)
            except FileNotFoundError:
                raise StoreError("备份文件不存在", 404) from None
            except OSError:
                raise BackupStorageError() from None
