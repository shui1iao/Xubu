"""Loopback HTTP integration tests, using only ephemeral DBs and synthetic keys."""

import copy
import hashlib
import http.client
import json
import secrets
import tempfile
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from dataclasses import replace
from http.cookies import SimpleCookie
from pathlib import Path

import cbor2
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec
from webauthn.helpers import base64url_to_bytes, bytes_to_base64url as b64

from core import Store
from passkeys import LOGIN_COOKIE, ORIGIN, RP_ID
from server import WebServer
from telegram_settings import Settings

PASSWORD = "isolated-passkeys-test"
BASE = "/api/passkeys"


class Browser:
    def __init__(self, port):
        self.port = port
        self.cookies = {}

    def request(self, method, path, data=None, **overrides):
        headers = {"Host": RP_ID, "X-Forwarded-Proto": "https", "Sec-Fetch-Site": "same-origin"}
        if method not in ("GET", "HEAD"):
            headers["Origin"] = ORIGIN
        if data is not None:
            headers["Content-Type"] = "application/json"
        if self.cookies:
            headers["Cookie"] = "; ".join(f"{name}={value}" for name, value in self.cookies.items())
        for name, value in overrides.items():
            if value is None:
                headers.pop(name, None)
            else:
                headers[name] = value
        with closing(http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)) as conn:
            conn.request(method, path, None if data is None else json.dumps(data), headers)
            response = conn.getresponse()
            body = response.read()
            answer_headers = response.getheaders()
            for name, value in answer_headers:
                if name.lower() == "set-cookie":
                    for key, morsel in SimpleCookie(value).items():
                        if morsel["max-age"] == "0":
                            self.cookies.pop(key, None)
                        else:
                            self.cookies[key] = morsel.value
            return response.status, json.loads(body) if body else {}, answer_headers

    def post(self, path, data):
        return self.request("POST", path, data)


class SoftwareKey:
    """Constructs ordinary ES256 WebAuthn fixtures, never used by the app."""
    def __init__(self):
        self.private = ec.generate_private_key(ec.SECP256R1())
        self.ident = secrets.token_bytes(32)
        self.handle = None

    def response(self, options, *, create=False, rp=RP_ID, origin=ORIGIN, flags=5,
                 count=0, challenge=None, cross_origin=False, valid_signature=True):
        public = options["publicKey"]
        client = json.dumps({"type": "webauthn.create" if create else "webauthn.get",
            "challenge": challenge or public["challenge"], "origin": origin, "crossOrigin": cross_origin}).encode()
        data = hashlib.sha256(rp.encode()).digest() + bytes([flags | (0x40 if create else 0)]) + count.to_bytes(4, "big")
        reply = {"clientDataJSON": b64(client)}
        if create:
            self.handle = base64url_to_bytes(public["user"]["id"])
            point = self.private.public_key().public_numbers()
            key = {1: 2, 3: -7, -1: 1, -2: point.x.to_bytes(32, "big"), -3: point.y.to_bytes(32, "big")}
            data += bytes(16) + len(self.ident).to_bytes(2, "big") + self.ident + cbor2.dumps(key)
            reply["attestationObject"] = b64(cbor2.dumps({"fmt": "none", "attStmt": {}, "authData": data}))
        else:
            signer = self.private if valid_signature else ec.generate_private_key(ec.SECP256R1())
            signature = signer.sign(data + hashlib.sha256(client).digest(), ec.ECDSA(hashes.SHA256()))
            reply.update(authenticatorData=b64(data), signature=b64(signature), userHandle=b64(self.handle))
        return {"ceremony": options["ceremony"], "credential": {"id": b64(self.ident), "rawId": b64(self.ident),
                "type": "public-key", "response": reply}}


class PasskeyTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.db = Path(self.directory.name) / "business.sqlite3"
        self.start_server()

    def tearDown(self):
        self.stop_server()
        self.directory.cleanup()

    def start_server(self):
        self.server = WebServer(("127.0.0.1", 0), Store(self.db), PASSWORD, Settings(self.db))
        self.thread = threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval": .02}, daemon=True)
        self.thread.start()

    def stop_server(self):
        self.server.shutdown()
        self.thread.join()
        self.server.server_close()

    def browser(self, login=False):
        browser = Browser(self.server.server_port)
        if login:
            _, headers = self.assert_status(200, browser.post("/api/login", {"password": PASSWORD}))
            self.assertTrue(any(name == "Set-Cookie" and "Secure" in value for name, value in headers))
        return browser

    def assert_status(self, expected, response):
        status, body, headers = response
        self.assertEqual(status, expected, body)
        return body, headers

    def logged_in(self, browser):
        return self.assert_status(200, browser.request("GET", "/api/session"))[0]["authenticated"]

    def reg_options(self, browser, name="测试平台密钥"):
        body, _ = self.assert_status(200, browser.post(BASE + "/register/options", {"name": name}))
        opt = body["publicKey"]
        self.assertEqual(opt["rp"]["id"], RP_ID)
        self.assertEqual(opt["authenticatorSelection"]["residentKey"], "required")
        self.assertEqual(opt["authenticatorSelection"]["userVerification"], "required")
        return body

    def login_options(self, browser):
        body, headers = self.assert_status(200, browser.post(BASE + "/login/options", {}))
        self.assertEqual(set(body), {"ceremony", "publicKey"})
        self.assertEqual(set(body["publicKey"]), {"rpId", "challenge", "timeout", "allowCredentials", "userVerification"})
        self.assertEqual(body["publicKey"]["allowCredentials"], [])
        self.assertEqual(body["publicKey"]["rpId"], RP_ID)
        self.assertEqual(body["publicKey"]["userVerification"], "required")
        cookie = next(v for k, v in headers if k == "Set-Cookie")
        self.assertTrue(cookie.startswith(LOGIN_COOKIE + "="))
        for attr in ("Path=/", "Max-Age=180", "HttpOnly", "Secure", "SameSite=Strict"):
            self.assertIn(attr, cookie)
        self.assertNotIn("Domain=", cookie)
        self.assertNotIn(browser.cookies[LOGIN_COOKIE], json.dumps(body))
        return body

    def register(self, browser):
        key = SoftwareKey()
        data = key.response(self.reg_options(browser), create=True)
        body, _ = self.assert_status(201, browser.post(BASE + "/register/verify", data))
        return key, body["item"]

    def login(self, browser, key, count=0):
        data = key.response(self.login_options(browser), count=count)
        self.assert_status(200, browser.post(BASE + "/login/verify", data))
        self.assertTrue(self.logged_in(browser))
        return data

    def test_host_https_and_origin_stay_enforced(self):
        b = self.browser()
        for header in ({"Host": "localhost"}, {"X-Forwarded-Proto": None}):
            with self.subTest(header=header):
                self.assert_status(400, b.request("POST", BASE + "/login/options", {}, **header))
        for header in ({"Origin": None}, {"Origin": "https://evil.test"}, {"Origin": ORIGIN + ":443"},
                       {"Sec-Fetch-Site": "same-site"}):
            with self.subTest(header=header):
                self.assert_status(403, b.request("POST", BASE + "/login/options", {}, **header))
        self.assert_status(405, b.request("GET", BASE + "/login/options"))
        self.assert_status(400, b.request("GET", "/api/session", **{"X-Forwarded-Proto": "http"}))

    def test_management_requires_authentication_and_confirmation(self):
        anonymous = self.browser()
        for method, path in (("GET", ""), ("POST", "/register/options"), ("POST", "/register/verify"),
                             ("PUT", "/1"), ("DELETE", "/1")):
            self.assert_status(401, anonymous.request(method, BASE + path, None if method == "GET" else {}))
        admin = self.browser(login=True)
        key, item = self.register(admin)
        path = f"{BASE}/{item['id']}"
        self.assertEqual(set(item), {"id", "name", "created_at", "last_used_at"})
        self.assertIsNone(item["last_used_at"])
        self.assert_status(403, admin.request("DELETE", path, {"confirm": True}, Origin="https://other.test"))
        self.assert_status(400, admin.request("DELETE", path, {"confirm": "true"}))
        self.assert_status(400, admin.request("PUT", path, {"name": " "}))
        renamed = self.assert_status(200, admin.request("PUT", path, {"name": " 新名称 "}))[0]["item"]
        self.assertEqual(renamed["name"], "新名称")
        self.assertEqual(self.assert_status(200, admin.request("GET", BASE))[0]["items"], [renamed])
        # A discoverable request includes no credential IDs even after enrollment.
        pending = key.response(self.login_options(anonymous))
        self.assert_status(200, admin.request("DELETE", path, {"confirm": True}))
        revoked, _ = self.assert_status(400, anonymous.post(BASE + "/login/verify", pending))
        unknown = SoftwareKey()
        unknown.handle = key.handle
        other = unknown.response(self.login_options(anonymous))
        self.assertEqual(self.assert_status(400, anonymous.post(BASE + "/login/verify", other))[0], revoked)
        self.assertFalse(self.logged_in(anonymous))
        self.assertTrue(self.logged_in(self.browser(login=True)))

    def test_challenge_bound_to_flow_browser_and_session_and_cannot_replay(self):
        admin = self.browser(login=True)
        other_session = self.browser(login=True)
        b = self.browser()
        key = SoftwareKey()
        reg_options = self.reg_options(admin)
        reg = key.response(reg_options, create=True)
        self.assert_status(400, other_session.post(BASE + "/register/verify", reg))
        self.assert_status(201, admin.post(BASE + "/register/verify", reg))
        self.assert_status(400, admin.post(BASE + "/register/verify", reg))
        login_options = self.login_options(b)
        self.assertNotEqual(reg_options["publicKey"]["challenge"], login_options["publicKey"]["challenge"])
        login = key.response(login_options)
        self.assert_status(400, admin.post(BASE + "/register/verify", login))
        self.assert_status(400, self.browser().post(BASE + "/login/verify", login))
        other_session.cookies[LOGIN_COOKIE] = b.cookies[LOGIN_COOKIE]
        self.assert_status(400, other_session.post(BASE + "/login/verify", login))
        twin = self.browser()
        twin.cookies = b.cookies.copy()
        self.assert_status(200, b.post(BASE + "/login/verify", login))
        self.assertNotIn(LOGIN_COOKIE, b.cookies)
        self.assert_status(400, twin.post(BASE + "/login/verify", login))
        self.assertTrue(self.logged_in(b))
        self.assertFalse(self.logged_in(twin))

    def test_expired_and_bad_challenge_are_rejected_and_consumed(self):
        admin = self.browser(login=True)
        key, _ = self.register(admin)
        b = self.browser()
        opts = self.login_options(b)
        with self.server.passkeys._lock:
            pending = self.server.passkeys._ceremonies
            pending[opts["ceremony"]] = replace(pending[opts["ceremony"]], expires=0)
        self.assert_status(400, b.post(BASE + "/login/verify", key.response(opts)))
        opts = self.login_options(b)
        self.assert_status(400, b.post(BASE + "/login/verify", key.response(opts, challenge=b64(secrets.token_bytes(32)))))
        self.assert_status(400, b.post(BASE + "/login/verify", key.response(opts)))
        self.assertFalse(self.logged_in(b))
        self.login(b, key)

    def test_registration_requires_matching_origin_rp_id_up_uv_and_active_session(self):
        admin = self.browser(login=True)
        key = SoftwareKey()
        for kwargs in ({"origin": "https://other.test"}, {"rp": "example.test"}, {"flags": 1}, {"flags": 4},
                       {"cross_origin": True}):
            with self.subTest(kwargs=kwargs):
                opts = self.reg_options(admin)
                self.assert_status(400, admin.post(BASE + "/register/verify", key.response(opts, create=True, **kwargs)))
        opts = self.reg_options(admin)
        wrong_id = key.response(opts, create=True)
        wrong_id["credential"]["id"] = wrong_id["credential"]["rawId"] = b64(secrets.token_bytes(32))
        self.assert_status(400, admin.post(BASE + "/register/verify", wrong_id))
        opts = self.reg_options(admin)
        old_cookie = admin.cookies["renewal_session"]
        self.assert_status(200, admin.post("/api/logout", {}))
        admin.cookies["renewal_session"] = old_cookie
        self.assert_status(401, admin.post(BASE + "/register/verify", key.response(opts, create=True)))
        self.assertEqual(self.assert_status(200, self.browser(login=True).request("GET", BASE))[0]["items"], [])

    def test_assertion_requires_matching_origin_rp_up_uv_handle_and_signature(self):
        key, _ = self.register(self.browser(login=True))
        b = self.browser()
        for kwargs in ({"origin": ORIGIN + ":443"}, {"rp": "example.test"}, {"flags": 1}, {"flags": 4},
                       {"valid_signature": False}, {"cross_origin": True}):
            with self.subTest(kwargs=kwargs):
                self.assert_status(400, b.post(BASE + "/login/verify", key.response(self.login_options(b), **kwargs)))
        opts = self.login_options(b)
        wrong_handle = copy.deepcopy(key.response(opts))
        wrong_handle["credential"]["response"]["userHandle"] = b64(secrets.token_bytes(32))
        self.assert_status(400, b.post(BASE + "/login/verify", wrong_handle))
        self.assertFalse(self.logged_in(b))
        self.login(b, key)

    def test_counter_zero_works_but_positive_counter_must_increase(self):
        admin = self.browser(login=True)
        key, _ = self.register(admin)
        self.login(self.browser(), key, count=0)
        self.login(self.browser(), key, count=0)
        self.login(self.browser(), key, count=4)
        for invalid in (0, 2, 4):
            b = self.browser()
            self.assert_status(400, b.post(BASE + "/login/verify", key.response(self.login_options(b), count=invalid)))
        self.login(self.browser(), key, count=5)
        items, _ = self.assert_status(200, admin.request("GET", BASE))
        self.assertIsNotNone(items["items"][0]["last_used_at"])

    def test_simultaneous_replay_only_gets_one_session(self):
        key, _ = self.register(self.browser(login=True))
        b, twin = self.browser(), self.browser()
        data = key.response(self.login_options(b))
        twin.cookies = b.cookies.copy()
        barrier = threading.Barrier(2)
        def verify(browser):
            barrier.wait(timeout=5)
            return browser.post(BASE + "/login/verify", data)[0]
        with ThreadPoolExecutor(2) as pool:
            self.assertEqual(sorted(pool.map(verify, (b, twin))), [200, 400])

    def test_persists_without_entering_business_backup_and_rotates_session(self):
        admin = self.browser(login=True)
        key, item = self.register(admin)
        self.assertTrue(self.server.passkeys.path.is_file())
        self.assertEqual(self.server.passkeys.path.stat().st_mode & 0o777, 0o600)
        backup, _ = self.assert_status(200, admin.request("GET", "/api/export"))
        self.assertEqual(set(backup), {"format", "version", "exported_at", "subscriptions", "cards", "budgets"})
        self.assert_status(200, admin.post("/api/restore", {"data": backup, "confirm": True}))
        old_token = admin.cookies["renewal_session"]
        self.login(admin, key)
        self.assertNotEqual(admin.cookies["renewal_session"], old_token)
        twin = self.browser()
        twin.cookies["renewal_session"] = old_token
        self.assertFalse(self.logged_in(twin))
        self.stop_server()
        self.start_server()
        after = self.browser()
        self.login(after, key, count=1)
        result, _ = self.assert_status(200, after.request("GET", BASE))
        self.assertEqual(result["items"][0]["id"], item["id"])

    def test_public_options_are_opaque_and_endpoints_rate_limited_without_breaking_password(self):
        b = self.browser()
        initial = self.login_options(b)
        self.assertFalse(self.server.passkeys.path.exists())
        for _ in range(19):
            self.login_options(b)
        _, headers = self.assert_status(429, b.post(BASE + "/login/options", {}))
        self.assertIn("Retry-After", {name for name, _ in headers})
        for _ in range(10):
            self.assert_status(400, b.post(BASE + "/login/verify", {"ceremony": initial["ceremony"]}))
        self.assert_status(429, b.post(BASE + "/login/verify", {}))
        self.assertTrue(self.logged_in(self.browser(login=True)))


if __name__ == "__main__":
    unittest.main(verbosity=2)
