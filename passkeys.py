"""WebAuthn ceremonies for the single renewal-desk administrator."""

import json
import math
import os
import re
import secrets
import sqlite3
import threading
import time
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime, timezone

from cryptography.exceptions import UnsupportedAlgorithm as CryptoUnsupportedAlgorithm
from webauthn import (generate_authentication_options, generate_registration_options,
                      options_to_json, verify_authentication_response, verify_registration_response)
from webauthn.helpers import (decode_credential_public_key, decoded_public_key_to_cryptography,
                              parse_authentication_credential_json, parse_client_data_json,
                              parse_registration_credential_json)
from webauthn.helpers.exceptions import WebAuthnException
from webauthn.helpers.structs import (AttestationConveyancePreference, AuthenticatorSelectionCriteria,
                                    PublicKeyCredentialDescriptor, ResidentKeyRequirement,
                                    UserVerificationRequirement)

from config import PASSKEY_ORIGIN as ORIGIN, PASSKEY_RP_ID as RP_ID

LOGIN_COOKIE = "__Host-renewal_passkey"
CEREMONY_TTL = 180
_BROWSER_TIMEOUT = 120_000
_MAX_PENDING = 2048
_MAX_KEYS = 32
_RATE_WINDOW = 300
_RATE_LIMIT = {"options": 20, "verify": 10}
_TOKEN = re.compile(r"[A-Za-z0-9_-]{43}")
_LOGIN_FAILURE = "通行密钥登录未通过，请重试或使用密码登录。"
_REGISTRATION_FAILURE = "未能验证新通行密钥，请重新添加。"
_VERIFY_ERRORS = (WebAuthnException, CryptoUnsupportedAlgorithm, ValueError, TypeError, KeyError,
                  OverflowError, RecursionError)
_REQUIRED_UV = UserVerificationRequirement.REQUIRED


class PasskeyError(Exception):
    def __init__(self, status, message, headers=()):
        super().__init__(message)
        self.status = status
        self.headers = headers


@dataclass(frozen=True)
class Ceremony:
    flow: str
    binding: str | tuple
    challenge: bytes
    expires: float
    name: str | None


def _name(value):
    value = value.strip() if isinstance(value, str) else ""
    if not 1 <= len(value) <= 64 or re.search(r"[\x00-\x1f\x7f-\x9f\ud800-\udfff]", value):
        raise PasskeyError(400, "通行密钥名称须为 1–64 个有效字符。")
    return value


def _metadata(row):
    return {key: row[key] for key in ("id", "name", "created_at", "last_used_at")}


def _now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _validate_client_context(credential):
    if not 1 <= len(credential.raw_id) <= 1023:
        raise ValueError("Invalid credential ID length")
    # The library validates the signed origin and RP hash, but does not reject
    # cross-origin ceremonies itself. This app never runs in an embedded frame.
    if parse_client_data_json(credential.response.client_data_json).cross_origin:
        raise ValueError("Cross-origin ceremony")


class Passkeys:
    def __init__(self, business_db_path):
        self.path = business_db_path.with_name(business_db_path.name + ".passkeys.sqlite3")
        self._db_lock = threading.Lock()
        self._db_ready = False
        self._lock = threading.Lock()
        self._ceremonies = {}
        self._login_rates = {phase: {} for phase in _RATE_LIMIT}

    @contextmanager
    def _connection(self):
        conn = sqlite3.connect(self.path, timeout=5)
        conn.row_factory = sqlite3.Row
        try:
            with conn:
                yield conn
        finally:
            conn.close()

    def _init_db(self):
        with self._db_lock:
            if self._db_ready:
                return
            # Initialize lazily so an unavailable passkey store cannot stop password login.
            try:
                os.close(os.open(self.path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600))
            except FileExistsError:
                pass
            with self._connection() as conn:
                conn.execute("BEGIN IMMEDIATE")
                conn.execute("""CREATE TABLE IF NOT EXISTS passkey_account (
                    id INTEGER PRIMARY KEY CHECK (id = 1), user_handle BLOB NOT NULL
                )""")
                conn.execute("INSERT OR IGNORE INTO passkey_account VALUES (1, ?)", (secrets.token_bytes(32),))
                conn.execute("""CREATE TABLE IF NOT EXISTS passkey_credentials (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    credential_id BLOB NOT NULL UNIQUE, public_key BLOB NOT NULL,
                    sign_count INTEGER NOT NULL, name TEXT NOT NULL,
                    created_at TEXT NOT NULL, last_used_at TEXT
                )""")
            self._db_ready = True

    @contextmanager
    def _db(self, write=False):
        self._init_db()
        with self._connection() as conn:
            if write:
                conn.execute("BEGIN IMMEDIATE")
            yield conn

    def _begin(self, flow, binding, challenge, options, name=None):
        with self._lock:
            now = time.monotonic()
            for key, ceremony in list(self._ceremonies.items()):
                if ceremony.expires <= now:
                    del self._ceremonies[key]
            if len(self._ceremonies) >= _MAX_PENDING:
                raise PasskeyError(429, "通行密钥请求过多，请稍后再试。")
            key = secrets.token_urlsafe(32)
            self._ceremonies[key] = Ceremony(flow, binding, challenge, now + CEREMONY_TTL, name)
        return {"ceremony": key, "publicKey": json.loads(options_to_json(options))}

    def _take(self, body, flow, binding):
        key = body.get("ceremony")
        if isinstance(key, str) and _TOKEN.fullmatch(key):
            with self._lock:
                ceremony = self._ceremonies.get(key)
                if ceremony and ceremony.expires <= time.monotonic():
                    del self._ceremonies[key]
                elif ceremony and ceremony.flow == flow and ceremony.binding == binding:
                    # Consume atomically before parsing or verifying even an invalid response.
                    return self._ceremonies.pop(key)
        raise PasskeyError(400, _LOGIN_FAILURE if flow == "login" else _REGISTRATION_FAILURE)

    def rate_login(self, address, phase):
        # Direct peer only; never trust a caller-supplied IP header. With the
        # existing local reverse proxy this is a shared per-proxy budget.
        with self._lock:
            now = time.monotonic()
            rates = self._login_rates[phase]
            for ip, (_, end) in list(rates.items()):
                if end <= now:
                    del rates[ip]
            count, end = rates.get(address, (0, now + _RATE_WINDOW))
            if count >= _RATE_LIMIT[phase] or (not count and len(rates) >= 4096):
                raise PasskeyError(429, "通行密钥登录请求过多，可使用密码登录或稍后重试。",
                                   (("Retry-After", str(math.ceil(end - now))),))
            rates[address] = (count + 1, end)

    def login_options(self, browser, session):
        # Always the same RP/UV/empty allow-list; no account selector, database
        # access, enrollment status, or credential IDs on the public endpoint.
        challenge = secrets.token_bytes(32)
        options = generate_authentication_options(rp_id=RP_ID, challenge=challenge, timeout=_BROWSER_TIMEOUT,
                                                  user_verification=_REQUIRED_UV)
        return self._begin("login", (browser, session), challenge, options)

    def verify_login(self, body, browser, session):
        failure = PasskeyError(400, _LOGIN_FAILURE)
        if browser is None:
            raise failure
        ceremony = self._take(body, "login", (browser, session))
        try:
            credential = parse_authentication_credential_json(body.get("credential"))
            _validate_client_context(credential)
            if not credential.response.user_handle or len(credential.response.user_handle) != 32:
                raise ValueError("Missing discoverable user handle")
        except _VERIFY_ERRORS:
            raise failure from None
        with self._db() as conn:
            row = conn.execute("""SELECT c.*, a.user_handle FROM passkey_credentials c
                CROSS JOIN passkey_account a WHERE c.credential_id = ? AND a.id = 1""",
                               (credential.raw_id,)).fetchone()
        if row is None or not secrets.compare_digest(credential.response.user_handle, row["user_handle"]):
            raise failure
        try:
            verified = verify_authentication_response(credential=credential, expected_challenge=ceremony.challenge,
                expected_rp_id=RP_ID, expected_origin=ORIGIN, require_user_verification=True,
                credential_public_key=row["public_key"], credential_current_sign_count=row["sign_count"])
        except _VERIFY_ERRORS:
            raise failure from None
        # The library accepts 0->0 (synced clients) and otherwise requires a
        # strict increase. CAS after verification prevents a concurrent rollback
        # or use of a row already revoked, without a lock during crypto checks.
        with self._db(write=True) as conn:
            updated = conn.execute("""UPDATE passkey_credentials SET sign_count = ?, last_used_at = ?
                WHERE id = ? AND sign_count = ?""", (verified.new_sign_count, _now(), row["id"], row["sign_count"]))
            if updated.rowcount != 1:
                raise failure

    def registration_options(self, body, session):
        name = _name(body.get("name"))
        with self._db() as conn:
            user_handle = conn.execute("SELECT user_handle FROM passkey_account WHERE id = 1").fetchone()[0]
            existing = conn.execute("SELECT credential_id FROM passkey_credentials").fetchall()
        if len(existing) >= _MAX_KEYS:
            raise PasskeyError(409, "通行密钥数量已达上限，请先撤销不用的密钥。")
        challenge = secrets.token_bytes(32)
        options = generate_registration_options(rp_id=RP_ID, rp_name="续簿", user_name="续簿管理员",
            user_id=user_handle, user_display_name="续簿管理员", challenge=challenge, timeout=_BROWSER_TIMEOUT,
            attestation=AttestationConveyancePreference.NONE,
            authenticator_selection=AuthenticatorSelectionCriteria(resident_key=ResidentKeyRequirement.REQUIRED,
                require_resident_key=True, user_verification=_REQUIRED_UV),
            exclude_credentials=[PublicKeyCredentialDescriptor(id=row[0]) for row in existing])
        return self._begin("register", session, challenge, options, name)

    def verify_registration(self, body, session, is_active):
        ceremony = self._take(body, "register", session)
        try:
            credential = parse_registration_credential_json(body.get("credential"))
            _validate_client_context(credential)
            verified = verify_registration_response(credential=credential, expected_challenge=ceremony.challenge,
                expected_rp_id=RP_ID, expected_origin=ORIGIN, require_user_presence=True, require_user_verification=True)
            if verified.credential_id != credential.raw_id:
                raise ValueError("Attested ID mismatch")
            decoded_public_key_to_cryptography(decode_credential_public_key(verified.credential_public_key))
        except _VERIFY_ERRORS:
            raise PasskeyError(400, _REGISTRATION_FAILURE) from None
        with self._db(write=True) as conn:
            if not is_active(session):
                raise PasskeyError(401, "请先登录")
            if conn.execute("SELECT count(*) FROM passkey_credentials").fetchone()[0] >= _MAX_KEYS:
                raise PasskeyError(409, "通行密钥数量已达上限，请先撤销不用的密钥。")
            try:
                row = conn.execute("""INSERT INTO passkey_credentials
                    (credential_id, public_key, sign_count, name, created_at) VALUES (?, ?, ?, ?, ?)
                    RETURNING id, name, created_at, last_used_at""",
                    (verified.credential_id, verified.credential_public_key, verified.sign_count,
                     ceremony.name, _now())).fetchone()
            except sqlite3.IntegrityError:
                raise PasskeyError(409, "此通行密钥已添加。") from None
        return _metadata(row)

    def list(self):
        with self._db() as conn:
            return [_metadata(row) for row in conn.execute(
                "SELECT id, name, created_at, last_used_at FROM passkey_credentials ORDER BY id DESC")]

    def rename(self, ident, body):
        name = _name(body.get("name"))
        with self._db() as conn:
            row = conn.execute("""UPDATE passkey_credentials SET name = ? WHERE id = ?
                RETURNING id, name, created_at, last_used_at""", (name, ident)).fetchone()
            if row is None:
                raise PasskeyError(404, "通行密钥不存在。")
            return _metadata(row)

    def revoke(self, ident, body):
        if body.get("confirm") is not True:
            raise PasskeyError(400, "请明确确认撤销通行密钥。")
        with self._db() as conn:
            if conn.execute("DELETE FROM passkey_credentials WHERE id = ?", (ident,)).rowcount != 1:
                raise PasskeyError(404, "通行密钥不存在。")
