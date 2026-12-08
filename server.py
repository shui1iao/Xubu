"""Standard-library HTTP service for the renewal desk."""

import hashlib
import hmac
import ipaddress
import json
import math
import os
import re
import secrets
import socket
import sqlite3
import ssl
import threading
import time
from decimal import Decimal
from http.cookies import CookieError, SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from backup_service import BACKUP_NAME, BackupService
from core import DEFAULT_DB_PATH, Store, StoreError, today_beijing, _EXTRA_ICONS, _NETWORK_FACES, _BANK_FACES
from config import PASSKEY_ORIGIN, PUBLIC
from passkeys import CEREMONY_TTL, LOGIN_COOKIE, PasskeyError, Passkeys
from telegram_settings import Settings
from exchange_rates import ExchangeRates


_STATIC_DIR = Path(__file__).resolve().parent / "static"
_STATIC = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/index.html": ("index.html", "text/html; charset=utf-8"),
    "/app.js": ("app.js", "text/javascript; charset=utf-8"),
    "/passkeys.js": ("passkeys.js", "text/javascript; charset=utf-8"),
    "/backup-settings.js": ("backup-settings.js", "text/javascript; charset=utf-8"),
    "/style.css": ("style.css", "text/css; charset=utf-8"),
    "/logo.svg": ("logo.svg", "image/svg+xml"),
    "/logo-dark.svg": ("logo-dark.svg", "image/svg+xml"),
    "/logo-small-dark.svg": ("logo-small-dark.svg", "image/svg+xml"),
    "/logo-small.svg": ("logo-small.svg", "image/svg+xml"),
    "/favicon.svg": ("favicon.svg", "image/svg+xml"),
    "/favicon-dark.svg": ("favicon-dark.svg", "image/svg+xml"),
    "/logo.png": ("logo.png", "image/png"),
    "/favicon.ico": ("favicon.ico", "image/x-icon"),
    "/subscription-cards.css": ("subscription-cards.css", "text/css; charset=utf-8"),
}
_PACKAGED_ROUTE = re.compile(r'/assets/(icons|faces|banks)/([a-z0-9][a-z0-9-]{0,110}\.(?:svg|webp)|catalog\.json|NOTICES\.txt)\Z')
_ITEM_ROUTE = re.compile(r"/api/subscriptions/([0-9]{1,19})(/renew|/icon|/history/([0-9]{1,19}))?\Z")
_IMPORT_BODY = 1024 * 1024
_RESTORE_BODY = 48 * 1024 * 1024
_CARD_ROUTE = re.compile(r"/api/cards/([0-9]{1,19})(/image)?\Z")
_CARD_BODY = 1536 * 1024
_SUB_BODY = 256 * 1024  # 128 KiB image + base64 and JSON fields
_AUTHORITY = re.compile(r"(?:\[[0-9A-Fa-f:.]+\]|[A-Za-z0-9._-]+)(?::[0-9]{1,5})?")
_COOKIE = "renewal_session"
_PASSKEY_ITEM = re.compile(r"/api/passkeys/([1-9][0-9]{0,15})\Z")
_PASSKEY_POST = {f"/api/passkeys/{flow}/{step}" for flow in ("login", "register") for step in ("options", "verify")}
_SESSION_TTL = 30 * 24 * 60 * 60
_LOGIN_WINDOW = 5 * 60
_LOGIN_LIMIT = 5
_MAX_BODY = 64 * 1024


class RequestError(Exception):
    def __init__(self, status, message, headers=()):
        super().__init__(message)
        self.status = status
        self.headers = headers


class Sessions:
    def __init__(self, password, path=None):
        self._password_hash = hashlib.sha256(password.encode("utf-8")).digest()
        self._lock = threading.Lock()
        self._sessions = {}
        self._failures = {}
        self._path = Path(path) if path is not None else None
        self._generation = None
        if self._path is not None:
            # Separate from business exports; only token hashes are stored.
            self._path.parent.mkdir(parents=True, exist_ok=True)
            try:
                os.close(os.open(self._path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600))
            except FileExistsError:
                pass
            os.chmod(self._path, 0o600)
            db = sqlite3.connect(self._path, timeout=10)
            try:
                with db:
                    db.execute('CREATE TABLE IF NOT EXISTS session_meta(id INTEGER PRIMARY KEY CHECK(id=1), salt BLOB NOT NULL, verifier BLOB NOT NULL, generation TEXT NOT NULL)')
                    db.execute('CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY, expires REAL NOT NULL)')
                    db.execute('BEGIN IMMEDIATE')
                    row = db.execute('SELECT salt, verifier, generation FROM session_meta WHERE id=1').fetchone()
                    salt = row[0] if row else secrets.token_bytes(32)
                    verifier = hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), salt, 200000)
                    if row is None or not hmac.compare_digest(row[1], verifier):
                        self._generation = secrets.token_hex(16)
                        db.execute('DELETE FROM sessions')
                        db.execute('INSERT OR REPLACE INTO session_meta VALUES (1, ?, ?, ?)', (salt, verifier, self._generation))
                    else:
                        self._generation = row[2]
                    db.execute('DELETE FROM sessions WHERE expires <= ?', (time.time(),))
            finally:
                db.close()

    def _persistent(self, action, token=None, old_token=None):
        db = sqlite3.connect(self._path, timeout=10)
        digest = lambda value: hashlib.sha256(value.encode('ascii')).hexdigest()
        valid = lambda value: isinstance(value, str) and re.fullmatch(r'[A-Za-z0-9_-]{43}', value)
        try:
            with db:
                # A changed administrator password invalidates even an older live process.
                if action in ('issue', 'logout'):
                    db.execute('BEGIN IMMEDIATE')
                row = db.execute('SELECT generation FROM session_meta WHERE id=1').fetchone()
                if not row or row[0] != self._generation:
                    if action == 'issue':
                        raise RequestError(401, '登录设置已变化，请刷新后重新登录')
                    return False
                now = time.time()
                if action == 'check':
                    if not valid(token):
                        return False
                    row = db.execute('SELECT expires FROM sessions WHERE token_hash=?', (digest(token),)).fetchone()
                    return bool(row and row[0] > now)
                if action == 'logout':
                    if valid(token):
                        db.execute('DELETE FROM sessions WHERE token_hash=?', (digest(token),))
                    return None
                db.execute('DELETE FROM sessions WHERE expires<=?', (now,))
                if valid(old_token):
                    db.execute('DELETE FROM sessions WHERE token_hash=?', (digest(old_token),))
                # Keep the original 256-session bound, removing oldest expiry first.
                count = db.execute('SELECT count(*) FROM sessions').fetchone()[0]
                if count >= 256:
                    db.execute('DELETE FROM sessions WHERE token_hash IN (SELECT token_hash FROM sessions ORDER BY expires LIMIT ?)', (count-255,))
                token = secrets.token_urlsafe(32)
                db.execute('INSERT INTO sessions VALUES (?, ?)', (digest(token), now+_SESSION_TTL))
                return token
        finally:
            db.close()

    def login(self, address, password, old_token):
        try:
            supplied = hashlib.sha256(password.encode("utf-8")).digest()
        except UnicodeEncodeError:
            raise RequestError(400, "密码含有无效字符") from None
        with self._lock:
            now = time.monotonic()
            for ip, (_, deadline) in list(self._failures.items()):
                if now >= deadline:
                    del self._failures[ip]
            count, deadline = self._failures.get(address, (0, now + _LOGIN_WINDOW))
            if count >= _LOGIN_LIMIT or (not count and len(self._failures) >= 4096):
                raise RequestError(429, "登录尝试过多，请稍后重试", (("Retry-After", str(math.ceil(deadline - now))),))
            if not hmac.compare_digest(supplied, self._password_hash):
                self._failures[address] = (count + 1, deadline)
                raise RequestError(401, "密码错误")
            self._failures.pop(address, None)
            return self._issue(old_token, now)

    def login_verified_passkey(self, old_token):
        # Called only after a verified WebAuthn assertion and committed counter update.
        with self._lock:
            return self._issue(old_token, time.monotonic())

    def _issue(self, old_token, now):
        if self._path is not None:
            return self._persistent('issue', old_token=old_token)
        self._sessions.pop(old_token, None)
        for token, expires in list(self._sessions.items()):
            if expires <= now:
                del self._sessions[token]
        if len(self._sessions) >= 256:
            del self._sessions[next(iter(self._sessions))]
        token = secrets.token_urlsafe(32)
        self._sessions[token] = now + _SESSION_TTL
        return token

    def authenticated(self, token):
        with self._lock:
            if self._path is not None:
                return self._persistent('check', token)
            if self._sessions.get(token, 0) > time.monotonic():
                return True
            self._sessions.pop(token, None)
            return False

    def logout(self, token):
        with self._lock:
            if self._path is not None:
                return self._persistent('logout', token)
            self._sessions.pop(token, None)


def _authority(value, default_port):
    if not _AUTHORITY.fullmatch(value):
        return None
    try:
        target = urlsplit("//" + value)
        port = target.port
        if not target.hostname:
            return None
        return target.hostname, default_port if port is None else port
    except ValueError:
        return None


def _is_loopback(hostname):
    if hostname == "localhost":
        return True
    try:
        return ipaddress.ip_address(hostname).is_loopback
    except ValueError:
        return False


def _bad_constant(_):
    raise ValueError("non-finite JSON number")


class WebServer(ThreadingHTTPServer):
    def __init__(self, address, store, password, settings):
        self.store = store
        self.sessions = Sessions(password, store.path.with_name(store.path.name + ".sessions.sqlite3"))
        self.passkeys = Passkeys(store.path)
        self.settings = settings
        self.exchange_rates = ExchangeRates(store.path.parent)
        self.backups = BackupService(store)
        if ":" in address[0]:
            self.address_family = socket.AF_INET6
        super().__init__(address, Handler)
        self.loopback_only = _is_loopback(self.server_address[0])


class Handler(BaseHTTPRequestHandler):
    def setup(self):
        self.request.settimeout(15)
        super().setup()

    def version_string(self):
        return "RenewalDesk"

    def log_message(self, *_):
        # The default access log includes the raw request target.
        pass

    def _send(self, status, data, media_type, headers=()):
        self.send_response(status)
        self.send_header("Content-Type", media_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; img-src 'self' blob: data: https:; connect-src 'self' https:; object-src 'none'; frame-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'")
        for name, value in headers:
            self.send_header(name, value)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(data)

    def _json(self, status, value, headers=()):
        body = json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        self._send(status, body, "application/json; charset=utf-8", headers)

    def _read_object(self, limit=_MAX_BODY):
        types = self.headers.get_all("Content-Type", [])
        if len(types) != 1 or self.headers.get_content_type() != "application/json":
            raise RequestError(415, "请求体必须使用 application/json")
        lengths = self.headers.get_all("Content-Length", [])
        if self.headers.get_all("Transfer-Encoding") or len(lengths) != 1 or not re.fullmatch(r"[0-9]+", lengths[0]):
            raise RequestError(400, "请求体长度无效")
        raw_size = lengths[0].lstrip("0") or "0"
        if len(raw_size) > len(str(limit)) or int(raw_size) > limit:
            raise RequestError(413, "请求体过大")
        size = int(raw_size)
        try:
            body = self.rfile.read(size)
        except TimeoutError:
            raise RequestError(408, "读取请求超时") from None
        if len(body) != size:
            raise RequestError(400, "请求体不完整")
        try:
            value = json.loads(body.decode("utf-8"), parse_float=Decimal, parse_constant=_bad_constant)
        except (ValueError, ArithmeticError, RecursionError):
            raise RequestError(400, "请求体不是有效的 JSON") from None
        if not isinstance(value, dict):
            raise RequestError(400, "请求体必须是 JSON 对象")
        return value

    def _secure(self):
        # Production: this loopback-published backend has one HTTPS Caddy origin.
        return isinstance(self.connection, ssl.SSLSocket) or self.headers.get_all('X-Forwarded-Proto', []) == ['https']

    def _host(self):
        hosts = self.headers.get_all("Host", [])
        secure = self._secure()
        authority = _authority(hosts[0], 443 if secure else 80) if len(hosts) == 1 else None
        if authority is None:
            raise RequestError(400, "请求主机无效")
        if PUBLIC:
            # Only the configured public address (scheme, host and port) is served.
            if (PUBLIC["scheme"] == "https") != secure or authority != (PUBLIC["host"], PUBLIC["port"]):
                raise RequestError(400, "请求主机无效；请使用 PUBLIC_URL 配置的地址访问")
        elif not _is_loopback(authority[0]):
            raise RequestError(400, "请求主机无效；通过域名或局域网地址访问时，请在 .env 设置 PUBLIC_URL")
        return authority

    def _require_same_origin(self, host):
        origins = self.headers.get_all("Origin", [])
        prefix = "https://" if self._secure() else "http://"
        sites = self.headers.get_all("Sec-Fetch-Site", [])
        if (len(origins) != 1 or not origins[0].startswith(prefix)
                or _authority(origins[0][len(prefix):], 443 if self._secure() else 80) != host
                or (sites and sites != ["same-origin"])):
            raise RequestError(403, "只接受同源写操作")

    def _token(self, name=_COOKIE):
        jar = SimpleCookie()
        try:
            jar.load("; ".join(self.headers.get_all("Cookie", [])))
        except CookieError:
            return None
        token = jar.get(name)
        if token and re.fullmatch(r"[A-Za-z0-9_-]{43}", token.value):
            return token.value
        return None

    def _cookie(self, token, ttl, name=_COOKIE):
        secure = "; Secure" if self._secure() else ""
        return f"{name}={token}; Path=/; Max-Age={ttl}; HttpOnly; SameSite=Strict{secure}"

    def _route_passkeys(self, path, method, token, item):
        if PASSKEY_ORIGIN is None:
            raise RequestError(404, "未启用通行密钥：需要在 .env 设置 https 开头的 PUBLIC_URL")
        if method != "GET" and self.headers.get_all("Origin", []) != [PASSKEY_ORIGIN]:
            raise RequestError(403, "通行密钥只接受本站 HTTPS 来源")
        passkeys = self.server.passkeys
        sessions = self.server.sessions
        if path == "/api/passkeys/login/options":
            passkeys.rate_login(self.client_address[0], "options")
            self._read_object()
            browser = secrets.token_urlsafe(32)
            self._json(200, passkeys.login_options(browser, token),
                       (("Set-Cookie", self._cookie(browser, CEREMONY_TTL, LOGIN_COOKIE)),))
            return
        if path == "/api/passkeys/login/verify":
            passkeys.rate_login(self.client_address[0], "verify")
            passkeys.verify_login(self._read_object(), self._token(LOGIN_COOKIE), token)
            new_token = sessions.login_verified_passkey(token)
            self._json(200, {"authenticated": True}, (("Set-Cookie", self._cookie(new_token, _SESSION_TTL)),
                                                   ("Set-Cookie", self._cookie("", 0, LOGIN_COOKIE))))
            return
        if not sessions.authenticated(token):
            raise RequestError(401, "请先登录")
        if path == "/api/passkeys":
            self._json(200, {"items": passkeys.list()})
        elif path == "/api/passkeys/register/options":
            self._json(200, passkeys.registration_options(self._read_object(), token))
        elif path == "/api/passkeys/register/verify":
            self._json(201, {"item": passkeys.verify_registration(self._read_object(), token, sessions.authenticated)})
        elif method == "PUT":
            self._json(200, {"item": passkeys.rename(int(item[1]), self._read_object())})
        else:
            passkeys.revoke(int(item[1]), self._read_object())
            self._json(200, {"ok": True})

    def _route(self):
        host = self._host()
        path = self.path.partition("?")[0]
        pack = _PACKAGED_ROUTE.fullmatch(path)
        item = _ITEM_ROUTE.fullmatch(path)
        card = _CARD_ROUTE.fullmatch(path)
        passkey_item = _PASSKEY_ITEM.fullmatch(path)
        backup = BACKUP_NAME.fullmatch(path.removeprefix("/api/backups/")) if path.startswith("/api/backups/") else None
        method = "GET" if self.command == "HEAD" else self.command
        if path in _STATIC or pack:
            allowed = "GET, HEAD"
        elif path in ("/api/session", "/api/passkeys"):
            allowed = "GET, HEAD"
        elif path in _PASSKEY_POST:
            allowed = "POST"
        elif passkey_item:
            allowed = "PUT, DELETE"
        elif item and item[2] == '/icon':
            allowed = 'GET, HEAD'
        elif path in ("/api/login", "/api/logout", "/api/subscriptions/import", "/api/subscriptions/batch", "/api/restore") or (item and item[2] == '/renew'):
            allowed = "POST"
        elif path in ("/api/budgets", "/api/backups"):
            allowed = "GET, HEAD, PUT"
        elif path in ("/api/export", "/api/exchange-rates") or backup:
            allowed = "GET, HEAD"
        elif item and item[3]:
            allowed = "PUT"
        elif path in ("/api/subscriptions", "/api/cards"):
            allowed = "GET, HEAD, POST"
        elif path == '/api/telegram':
            allowed = 'GET, HEAD, PUT, DELETE'
        elif card and card[2]:
            allowed = 'GET, HEAD'
        elif item or card:
            allowed = "PUT, DELETE"
        else:
            raise RequestError(404, "资源不存在")
        if self.command not in allowed.split(", "):
            raise RequestError(405, "不支持此请求方法", (("Allow", allowed),))
        if method != "GET":
            self._require_same_origin(host)

        if pack:
            folder, name = pack.groups()
            if name.endswith('.webp') and (folder != 'banks' or name[:-5] not in _BANK_FACES):
                raise RequestError(404, '资源不存在')
            if folder == 'banks' and name.endswith('.svg'):
                raise RequestError(404, '资源不存在')
            if name.endswith('.svg') and not (('lib-'+name[:-4]) in _EXTRA_ICONS if folder=='icons' else ('net-'+name[:-4]) in _NETWORK_FACES):
                raise RequestError(404, '资源不存在')
            location = _STATIC_DIR/'assets'/folder/name
            gzip_rep = name == 'catalog.json' and 'gzip' in self.headers.get('Accept-Encoding','').lower() and location.with_suffix('.json.gz').is_file()
            if gzip_rep: location = location.with_suffix('.json.gz')
            try: asset = location.read_bytes()
            except FileNotFoundError: raise RequestError(404, '资源不存在') from None
            media = 'image/webp' if name.endswith('.webp') else 'image/svg+xml' if name.endswith('.svg') else ('application/json; charset=utf-8' if name.endswith('.json') else 'text/plain; charset=utf-8')
            self.send_response(200); self.send_header('Content-Type',media);self.send_header('Content-Length',str(len(asset)))
            self.send_header('Cache-Control','public, max-age='+('86400' if name.endswith(('.svg','.webp')) else '300'))
            self.send_header('X-Content-Type-Options','nosniff');self.send_header('Referrer-Policy','no-referrer')
            self.send_header('Content-Security-Policy',"sandbox; default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'")
            if name=='catalog.json': self.send_header('Vary','Accept-Encoding')
            if gzip_rep:self.send_header('Content-Encoding','gzip')
            self.end_headers()
            if self.command!='HEAD':self.wfile.write(asset)
            return
        if path in _STATIC:
            filename, media_type = _STATIC[path]
            try:
                body = (_STATIC_DIR / filename).read_bytes()
            except FileNotFoundError:
                raise RequestError(404, "资源不存在") from None
            self._send(200, body, media_type)
            return

        token = self._token()
        sessions = self.server.sessions
        if path == "/api/passkeys" or path in _PASSKEY_POST or passkey_item:
            self._route_passkeys(path, method, token, passkey_item)
        elif path == "/api/session":
            self._json(200, {"authenticated": sessions.authenticated(token)})
        elif path == "/api/login":
            password = self._read_object().get("password")
            if not isinstance(password, str):
                raise RequestError(400, "密码必须是文本")
            new_token = sessions.login(self.client_address[0], password, token)
            self._json(200, {"authenticated": True}, (("Set-Cookie", self._cookie(new_token, _SESSION_TTL)),))
        elif path == "/api/logout":
            sessions.logout(token)
            self._json(200, {"authenticated": False}, (("Set-Cookie", self._cookie("", 0)),))
        else:
            if not sessions.authenticated(token):
                raise RequestError(401, "请先登录")
            store = self.server.store
            if path == '/api/telegram':
                settings = self.server.settings
                value = settings.public() if method == 'GET' else (settings.clear() if method == 'DELETE' else settings.update(self._read_object()))
                self._json(200, value)
                return
            if path == '/api/exchange-rates':
                self._json(200, self.server.exchange_rates.get())
                return
            if path == '/api/backups':
                service = self.server.backups
                self._json(200, service.public() if method == 'GET' else service.update(self._read_object()))
                return
            if backup:
                name = backup[0]
                self._send(200, self.server.backups.download(name), "application/json; charset=utf-8",
                           (("Content-Disposition", f'attachment; filename="{name}"'),))
                return
            if path == '/api/budgets':
                self._json(200, {'items': store.budgets() if method == 'GET' else store.set_budgets(self._read_object())})
                return
            if path == '/api/export':
                self._json(200, store.export(), (("Content-Disposition", 'attachment; filename="renewal-desk-backup.json"'),))
                return
            if path == '/api/subscriptions/import':
                self._json(201, {'items': store.import_items(self._read_object(_IMPORT_BODY))})
                return
            if path == '/api/subscriptions/batch':
                self._json(200, {'items': store.batch_update(self._read_object())})
                return
            if path == '/api/restore':
                self._json(200, store.restore(self._read_object(_RESTORE_BODY)))
                return
            if path == '/api/cards':
                if method == 'GET':
                    self._json(200, {'items': store.cards()})
                else:
                    self._json(201, {'item': store.create_card(self._read_object(_CARD_BODY))})
                return
            if card:
                card_id = int(card[1])
                if card[2]:
                    mime, data = store.card_image(card_id)
                    self._send(200, data, mime)
                elif method == 'PUT':
                    self._json(200, {'item': store.update_card(card_id, self._read_object(_CARD_BODY))})
                else:
                    store.delete_card(card_id)
                    self._json(200, {'ok': True})
                return
            if not item and method == "GET":
                self._json(200, {"items": store.list(), "today": today_beijing(),
                                 "telegram_configured": self.server.settings.public()['configured']})
            elif not item:
                self._json(201, {"item": store.create(self._read_object(_SUB_BODY))})
            elif item[2] == '/icon':
                mime, data = store.subscription_icon(int(item[1]))
                self._send(200, data, mime)
            elif item[2] == '/renew':
                body = self._read_object()
                self._json(200, {"item": store.renew(int(item[1]), body.get("expected_due"),
                                                     body.get("paid_amount"), body.get("paid_currency"))})
            elif item[3]:
                self._json(200, {"item": store.update_history(int(item[1]), int(item[3]), self._read_object())})
            elif method == "PUT":
                self._json(200, {"item": store.update(int(item[1]), self._read_object(_SUB_BODY))})
            else:
                store.delete(int(item[1]))
                self._json(200, {"ok": True})

    def _dispatch(self):
        try:
            self._route()
        except (RequestError, PasskeyError) as exc:
            self._json(exc.status, {"error": str(exc)}, exc.headers)
        except StoreError as exc:
            self._json(exc.status, {"error": str(exc)})
        except sqlite3.OperationalError:
            self._json(503, {"error": "数据库暂时不可用，请稍后重试"})
        except sqlite3.Error:
            self._json(500, {"error": "数据库操作失败"})
        except (ConnectionError, TimeoutError):
            pass
        except OSError:
            self._json(500, {"error": "无法读取资源"})

    do_GET = do_HEAD = do_POST = do_PUT = do_DELETE = do_PATCH = do_OPTIONS = _dispatch


def main():
    password = os.environ.get("ADMIN_PASSWORD", "")
    if not password.strip():
        raise SystemExit("未设置 ADMIN_PASSWORD，拒绝启动。")
    try:
        port = int(os.environ.get("PORT", "8080"))
        if not 1 <= port <= 65535:
            raise ValueError
    except ValueError:
        raise SystemExit("PORT 必须是 1 到 65535 之间的整数。") from None
    host = os.environ.get("HOST", "127.0.0.1")
    try:
        store = Store(os.environ.get("DB_PATH") or DEFAULT_DB_PATH)
        server = WebServer((host, port), store, password, Settings(store.path))
    except (OSError, sqlite3.Error):
        raise SystemExit("无法启动服务，请检查数据库路径、监听地址和端口。") from None
    with server:
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
