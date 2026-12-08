"""PUBLIC_URL parsing and host checks, each in a fresh server process."""

import http.client
import os
import socket
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

import config

ROOT = Path(__file__).resolve().parents[1]


class Parsing(unittest.TestCase):
    def parse(self, value):
        with patch.dict(os.environ, {"PUBLIC_URL": value}):
            return config._public_url()

    def test_valid(self):
        self.assertIsNone(self.parse(""))
        self.assertEqual(self.parse("https://Bill.Example.com/")["origin"], "https://bill.example.com")
        self.assertEqual(self.parse("https://bill.example.com:443")["origin"], "https://bill.example.com")
        lan = self.parse("http://192.168.1.5:8080")
        self.assertEqual((lan["scheme"], lan["host"], lan["port"], lan["origin"]),
                         ("http", "192.168.1.5", 8080, "http://192.168.1.5:8080"))

    def test_invalid(self):
        for value in ("bill.example.com", "ftp://x.test", "https://x.test/app", "https://u:p@x.test",
                      "https://x.test?a=1", "https://x.test:99999"):
            with self.assertRaises(SystemExit, msg=value):
                self.parse(value)


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class Hosts(unittest.TestCase):
    def serve(self, public_url):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        port = free_port()
        env = {k: v for k, v in os.environ.items() if k != "PUBLIC_URL"}
        env.update(ADMIN_PASSWORD="test-password", HOST="127.0.0.1", PORT=str(port),
                   DB_PATH=str(Path(tmp.name) / "renewals.sqlite"), PYTHONDONTWRITEBYTECODE="1")
        if public_url:
            env["PUBLIC_URL"] = public_url
        proc = subprocess.Popen([sys.executable, "server.py"], cwd=ROOT, env=env,
                                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        self.addCleanup(proc.wait)
        self.addCleanup(proc.terminate)
        for _ in range(100):
            try:
                socket.create_connection(("127.0.0.1", port), timeout=0.2).close()
                break
            except OSError:
                time.sleep(0.05)
        return port

    def status(self, port, host, path="/api/session", **headers):
        conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
        try:
            conn.putrequest("GET", path, skip_host=True)
            conn.putheader("Host", host)
            for name, value in headers.items():
                conn.putheader(name.replace("_", "-"), value)
            conn.endheaders()
            return conn.getresponse().status
        finally:
            conn.close()

    def test_loopback_without_public_url(self):
        port = self.serve(None)
        self.assertEqual(self.status(port, f"127.0.0.1:{port}"), 200)
        self.assertEqual(self.status(port, f"localhost:{port}"), 200)
        self.assertEqual(self.status(port, f"127.0.0.1:{port}", "/"), 200)
        self.assertEqual(self.status(port, "bill.example.com"), 400)
        self.assertEqual(self.status(port, f"192.168.1.5:{port}"), 400)
        self.assertEqual(self.status(port, f"127.0.0.1:{port}", "/api/passkeys"), 404)

    def test_public_url_http(self):
        port = self.serve("http://192.168.1.5:8080")
        self.assertEqual(self.status(port, "192.168.1.5:8080"), 200)
        self.assertEqual(self.status(port, f"127.0.0.1:{port}"), 400)
        self.assertEqual(self.status(port, "192.168.1.5:8080", X_Forwarded_Proto="https"), 400)

    def test_public_url_https(self):
        port = self.serve("https://bill.example.com")
        self.assertEqual(self.status(port, "bill.example.com", X_Forwarded_Proto="https"), 200)
        self.assertEqual(self.status(port, "bill.example.com"), 400)
        self.assertEqual(self.status(port, "other.example.com", X_Forwarded_Proto="https"), 400)


if __name__ == "__main__":
    unittest.main()
