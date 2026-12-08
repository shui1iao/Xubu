from contextlib import closing
from http.client import HTTPConnection
import json
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
from threading import Thread
import unittest

from core import Store, StoreError
from server import WebServer
from telegram_settings import Settings


ROOT = Path(__file__).resolve().parents[1]


def selected(*rows):
    return [{"id": row["id"], "revision": row["batch_revision"]} for row in rows]


class BatchTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory(prefix=".bulk-test-", dir=ROOT)
        self.addCleanup(folder.cleanup)
        self.store = Store(Path(folder.name) / "test.sqlite")
        self.card = self.store.create_card({"name": "新卡", "preset": "ink"})["id"]
        self.a = self.make("甲")
        self.b = self.make("乙")
        self.other = self.make("未选", mode="auto")

    def make(self, name, **kwargs):
        return self.store.create(dict({"name": name, "amount": "19.99", "currency": "USD",
                                      "mode": "manual", "period": "month", "interval": 1,
                                      "due": "2026-12-31", "category": "原分类", "reminders": [9, 2, 0],
                                      "icon": {"type": "builtin", "key": "brand-netflix"},
                                      "manage_url": "https://netflix.com/account", "cancel_planned": True,
                                      "cancel_by": "2026-12-29", "end_date": "2027-12-31"}, **kwargs))

    def batch(self, items, **patch):
        return self.store.batch_update({"items": items, "patch": patch})

    def reject_unchanged(self, items, patch, status):
        before = self.store.list()
        with self.assertRaises(StoreError) as caught:
            self.batch(items, **patch)
        self.assertEqual(caught.exception.status, status)
        self.assertEqual(self.store.list(), before)

    def test_only_selected_fields_and_rows_change(self):
        a = self.store.renew(self.a["id"], self.a["due"], "19.47", "USD")
        a = self.store.update(a["id"], {"amount": "22.04", "price_effective": "2027-01-01"})
        self.assertEqual(len(a["history"]), 1)
        self.assertEqual(len(a["price_history"]), 1)
        b = self.store.update(self.b["id"], {"mode": "auto"})
        updated = self.batch(selected(a, b), category="  新分类 ", card_id=self.card, status="paused")
        self.assertEqual([x["id"] for x in updated], [a["id"], b["id"]])
        for previous, item in zip((a, b), updated):
            self.assertEqual(item["category"], "新分类")
            self.assertEqual(item["card_id"], self.card)
            self.assertEqual(item["status"], "paused")
            self.assertNotEqual(item["batch_revision"], previous["batch_revision"])
            self.assertEqual({k: v for k, v in item.items() if k not in {"category", "card_id", "status", "batch_revision"}},
                             {k: v for k, v in previous.items() if k not in {"category", "card_id", "status", "batch_revision"}})
        self.assertEqual(next(x for x in self.store.list() if x["id"] == self.other["id"]), self.other)
        self.assertEqual([s["id"] for s in self.store.advance_auto("2027-01-01")], [self.other["id"]])
        archived = self.batch(selected(*updated), card_id=None, category="", status="archived")
        self.assertTrue(all(x["status"] == "archived" and x["category"] == "" and x["card_id"] is None for x in archived))
        self.assertEqual(archived[0]["history"], a["history"])
        self.assertEqual(archived[0]["reminders"], a["reminders"])
        self.assertNotIn("batch_revision", self.store.export()["subscriptions"][0])

    def test_missing_subscription_card_and_stale_revision_abort_all(self):
        original = selected(self.a, self.b)
        self.store.delete(self.b["id"])
        self.reject_unchanged(original, {"category": "失败"}, 404)
        self.store.delete_card(self.card)
        self.reject_unchanged(selected(self.a, self.other), {"category": "失败", "card_id": self.card}, 409)
        self.store.update(self.other["id"], {"note": "另一窗口修改"})
        self.reject_unchanged(selected(self.a, self.other), {"category": "失败"}, 409)
        self.store.renew(self.a["id"], self.a["due"])
        current_other = next(x for x in self.store.list() if x["id"] == self.other["id"])
        self.reject_unchanged(selected(current_other, self.a), {"status": "archived"}, 409)

    def test_validation_and_immutable_whitelist(self):
        both = selected(self.a, self.b)
        invalid = ({}, {"status": "active"}, {"status": ["paused"]}, {"card_id": True}, {"card_id": "1"},
                   {"category": "甲" * 25}, {"category": 5}, {"category": "\ud800"})
        for patch in invalid:
            with self.subTest(patch=repr(patch)):
                self.reject_unchanged(both, patch, 400)
        for key in ("name", "id", "amount", "currency", "due", "history", "reminders", "note", "manage_url",
                    "cancel_planned", "icon", "batch_revision", "payment_method"):
            with self.subTest(field=key):
                self.reject_unchanged(both, {"category": "新分类", key: "坏字段"}, 400)
        for items in ([], both * 101, selected(self.a, self.a), [{"id": True, "revision": "a" * 64}],
                      [{"id": self.a["id"]}], [{"id": self.a["id"], "revision": "a" * 65}]):
            self.reject_unchanged(items, {"category": "新分类"}, 400)
        b = self.store.update(self.b["id"], {"status": "archived"})
        self.reject_unchanged(selected(self.a, b), {"status": "paused"}, 409)

    def test_sql_write_failure_rolls_back_earlier_writes(self):
        with self.store._connect(write=True) as db:
            db.execute(f"""CREATE TRIGGER reject_second BEFORE UPDATE OF card_id ON subscriptions
                           WHEN NEW.id={self.b['id']} BEGIN SELECT RAISE(ABORT, 'test'); END""")
        before = self.store.list()
        with self.assertRaises(sqlite3.IntegrityError):
            self.batch(selected(self.a, self.b), category="失败", card_id=self.card)
        self.assertEqual(self.store.list(), before)

    def test_legacy_row_without_extras(self):
        with self.store._connect(write=True) as db:
            db.execute("DELETE FROM subscription_extras WHERE subscription_id=?", (self.a["id"],))
        a = next(x for x in self.store.list() if x["id"] == self.a["id"])
        item, = self.batch(selected(a), category="新增分类")
        self.assertEqual((item["status"], item["category"], item["manage_url"]), ("active", "新增分类", None))
        self.assertEqual(item["reminders"], a["reminders"])

    def test_http_route_requires_method_origin_and_auth(self):
        with WebServer(("127.0.0.1", 0), self.store, "test-bulk-only", Settings(self.store.path)) as web:
            thread = Thread(target=web.serve_forever, daemon=True)
            thread.start()
            try:
                base = {"Host": "xubu.example.test", "X-Forwarded-Proto": "https",
                        "Origin": "https://xubu.example.test", "Content-Type": "application/json"}

                def request(method, path, body=None, **overrides):
                    with closing(HTTPConnection(*web.server_address, timeout=5)) as conn:
                        conn.request(method, "/api/" + path, json.dumps(body) if body is not None else None,
                                     dict(base, **overrides))
                        response = conn.getresponse()
                        return response.status, response.headers, json.load(response)

                data = {"items": selected(self.a, self.b), "patch": {"category": "HTTP"}}
                self.assertEqual(request("GET", "subscriptions/batch")[0], 405)
                self.assertEqual(request("POST", "subscriptions/batch", data, Origin="https://example.org")[0], 403)
                self.assertEqual(request("POST", "subscriptions/batch", data)[0], 401)
                status, headers, _ = request("POST", "login", {"password": "test-bulk-only"})
                self.assertEqual(status, 200)
                cookie = headers["Set-Cookie"].split(";", 1)[0]
                status, _, result = request("POST", "subscriptions/batch", data, Cookie=cookie)
                self.assertEqual(status, 200)
                self.assertEqual([s["category"] for s in result["items"]], ["HTTP", "HTTP"])
                self.assertEqual(request("POST", "subscriptions/batch", data, Cookie=cookie)[0], 409)
            finally:
                web.shutdown()
                thread.join()


if __name__ == "__main__":
    unittest.main()
