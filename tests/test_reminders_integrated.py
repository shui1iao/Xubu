"""Local tests only: use temporary business data and a fake Telegram transport."""

import http.client
import json
import os
import sqlite3
import stat
import tempfile
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from datetime import datetime, timedelta
from pathlib import Path
from unittest.mock import patch

import backup_service
from backup_service import BackupService
from core import Store
from server import WebServer
from telegram_settings import Settings
from worker import BEIJING, Telegram, Worker


ROOT = Path(__file__).resolve().parents[1]
MORNING = datetime(2026, 12, 5, 9, 0, tzinfo=BEIJING)


def buttons(message):
    return [button for row in message["reply_markup"]["inline_keyboard"] for button in row]


def callback(data, user=42, chat=42, chat_type="private"):
    return {"callback_query": {"id": "test-callback", "data": data, "from": {"id": user},
                               "message": {"chat": {"id": chat, "type": chat_type}}}}


class TemporaryStore(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(dir=ROOT)
        self.addCleanup(tmp.cleanup)
        self.directory = Path(tmp.name)
        self.store = Store(self.directory / "renewals.sqlite")
        self.settings = Settings(self.store.path)

    def sub(self, **fields):
        return self.store.create(dict({"name": "手动样例", "amount": "12.50", "currency": "CNY",
                                       "period": "month", "interval": 1, "mode": "manual",
                                       "due": "2026-12-12"}, **fields))

    def item(self, item):
        return next(data for data in self.store.list() if data["id"] == item["id"])


class WorkerTests(TemporaryStore):
    def setUp(self):
        super().setUp()
        self.settings.update({"enabled": True, "owner_id": "42", "token": "123:test-only"})
        self.calls = []
        self.updates = []
        fake = patch.object(Telegram, "call", autospec=True, side_effect=self.fake_call)
        fake.start()
        self.addCleanup(fake.stop)
        self.db = None
        self.addCleanup(lambda: self.db.close())
        self.restart()

    def fake_call(self, _telegram, method, payload):
        self.calls.append((method, payload))
        return self.updates if method == "getUpdates" else True

    def restart(self):
        if self.db:
            self.db.close()
        self.db = sqlite3.connect(self.store.path)
        self.worker = Worker(Store(self.store.path), self.db, self.settings)
        with self.settings.worker_config() as config:
            self.worker.refresh(config)

    def job(self, data, now=MORNING, **who):
        return list(self.worker.update_jobs(callback(data, **who), now))

    def review(self, item, now=MORNING):
        jobs = self.job(f'r:{item["id"]}:{item["due"]}', now)
        self.assertEqual([method for method, _, _ in jobs], ["sendMessage", "answerCallbackQuery"])
        self.assertIn("计划金额", jobs[0][1]["text"])
        return [button["callback_data"] for button in buttons(jobs[0][1])]

    def sent(self, now=MORNING):
        self.worker.send(now)
        method, payload = self.calls[-1]
        self.assertEqual(method, "sendMessage")
        self.assertEqual(payload["chat_id"], 42)
        return payload

    def test_renew_two_steps_only_owner_and_replay(self):
        item = self.sub()
        renew = f'r:{item["id"]}:{item["due"]}'
        self.assertEqual(self.job(renew, user=7), [])
        self.assertEqual(self.job(renew, chat=7), [])
        self.assertEqual(self.job(renew, chat_type="group"), [])
        yes, _ = self.review(item)
        self.assertEqual(self.item(item)["due"], item["due"])
        self.assertEqual(self.item(item)["history"], [])
        self.assertEqual(self.job(yes, user=7), [])
        self.restart()
        # Simulate duplicate Telegram delivery at the poll layer, then a second click.
        self.updates = [dict(callback(yes), update_id=10), dict(callback(yes), update_id=11)]
        with patch("worker.datetime", wraps=datetime) as clock:
            clock.now.return_value = MORNING
            self.worker.poll()
            self.worker.poll()
        latest = self.item(item)
        self.assertEqual(latest["due"], "2027-01-12")
        self.assertEqual(len(latest["history"]), 1)
        self.assertIsNone(latest["history"][0]["paid_amount"])
        self.store.update(item["id"], {"due": item["due"]})
        self.assertIn("失效", self.job(yes)[0][1]["text"])
        self.assertEqual(len(self.item(item)["history"]), 1)

    def test_stale_due_changed_review_terms_expiry_and_cancel(self):
        item = self.sub()
        yes, _ = self.review(item)
        changed = self.store.update(item["id"], {"due": "2026-12-13"})
        self.assertIn("失效", self.job(yes)[0][1]["text"])
        self.assertEqual(len(self.job(f'r:{item["id"]}:{item["due"]}')), 1)
        yes, _ = self.review(changed)
        self.store.update(item["id"], {"amount": "19"})
        self.assertIn("失效", self.job(yes)[0][1]["text"])
        yes, _ = self.review(changed)
        self.assertIn("失效", self.job(yes, MORNING + timedelta(minutes=10))[0][1]["text"])
        yes, no = self.review(changed)
        self.assertIn("取消", self.job(no)[0][1]["text"])
        self.assertIn("失效", self.job(yes)[0][1]["text"])
        self.assertEqual(self.item(item)["history"], [])

    def test_auto_can_view_but_cannot_record_payment(self):
        item = self.sub(mode="auto", due="2026-12-05")
        self.worker.schedule(MORNING)
        reminder = self.sent()
        self.assertIn(f'https://xubu.example.test/#sub-{item["id"]}', [b.get("url") for b in buttons(reminder)])
        self.assertFalse(any(b.get("callback_data", "").startswith("r:") for b in buttons(reminder)))
        self.assertIn("自动计划", self.job(f'r:{item["id"]}:2026-12-05')[0][1]["text"])
        latest = self.item(item)
        self.assertEqual(latest["due"], "2027-01-05")
        self.assertEqual(latest["history"], [])

    def snooze_buttons(self, **item_fields):
        item = self.sub(**item_fields)
        self.worker.schedule(MORNING)
        original = self.sent()
        return item, [b["callback_data"] for b in buttons(original) if b.get("callback_data", "").startswith("s:")]

    def test_snooze_first_choice_is_durable_and_delivered_once(self):
        item, (hour, tomorrow) = self.snooze_buttons()
        self.assertEqual(self.job(hour, user=7), [])
        self.assertIn("12-05 10:00", self.job(hour)[0][1]["text"])
        self.assertIn("12-05 10:00", self.job(tomorrow, MORNING + timedelta(minutes=15))[0][1]["text"])
        self.restart()
        self.worker.send(MORNING + timedelta(minutes=59))
        self.assertEqual(len(self.calls), 1)
        snoozed = self.sent(MORNING + timedelta(hours=1))
        self.assertIn("稍后提醒", snoozed["text"])
        self.assertIn(f'#sub-{item["id"]}', buttons(snoozed)[0]["url"])
        self.assertFalse(any(b.get("callback_data", "").startswith("s:") for b in buttons(snoozed)))
        self.restart()
        self.assertIn("已处理", self.job(tomorrow, MORNING + timedelta(hours=2))[0][1]["text"])
        self.worker.send(MORNING + timedelta(days=1))
        self.assertEqual(len(self.calls), 2)

    def test_snooze_tomorrow_drops_on_due_change_or_disabled_reminder(self):
        for idx, changed in enumerate(({"due": "2026-12-15"}, {"reminders": []}, {"status": "paused"})):
            with self.subTest(changed=changed):
                item, (_, tomorrow) = self.snooze_buttons(name=f"待处理 {idx}")
                self.assertIn("12-06 09:00", self.job(tomorrow)[0][1]["text"])
                self.store.update(item["id"], changed)
                self.restart()
                before = len(self.calls)
                self.worker.send(MORNING + timedelta(days=1))
                self.assertEqual(len(self.calls), before)
                self.assertIn("变化", self.job(tomorrow)[0][1]["text"])
        self.assertEqual(self.db.execute("SELECT count(*) FROM renewal_worker_outbox WHERE method = ? AND state = ?",
                                         ("snoozedReminder", "skipped")).fetchone()[0], 3)

    def test_cancel_snooze_is_dropped_if_cancelled_plan_is_turned_off(self):
        item, (hour, _) = self.snooze_buttons(reminders=[], cancel_planned=True, cancel_by="2026-12-05")
        self.assertTrue(hour.startswith("s:h:c:"))
        self.assertIn("12-05 10:00", self.job(hour)[0][1]["text"])
        self.store.update(item["id"], {"cancel_planned": False})
        self.worker.send(MORNING + timedelta(hours=1))
        self.assertEqual(len(self.calls), 1)

    def test_snooze_stays_private_across_pause_and_owner_rotation(self):
        _, (hour, _) = self.snooze_buttons()
        self.job(hour)
        self.settings.update({"enabled": False, "owner_id": "42"})
        self.worker.send_retry.success()
        self.worker._run_telegram(self.worker.send_retry, lambda: self.worker.send(MORNING + timedelta(hours=1)))
        self.assertEqual(len(self.calls), 1)
        self.assertEqual(self.job(hour), [])
        self.settings.update({"enabled": True, "owner_id": "43"})
        self.restart()
        self.worker.send(MORNING + timedelta(hours=2))
        self.assertEqual(len(self.calls), 1)
        self.assertEqual(self.db.execute("SELECT state FROM renewal_worker_outbox WHERE method = 'snoozedReminder'").fetchone()[0], "skipped")

    def test_card_thresholds_singular_private_and_active_links(self):
        card = self.store.create_card({"name": "测试卡", "preset": "ink"})
        # Simulate a legacy name; new card validation intentionally rejects full PAN.
        card["name"] = "测试卡 4111 1111 1111 1111"
        linked = self.sub(name="有效订阅样例", card_id=card["id"], reminders=[])
        paused = self.sub(name="暂停订阅样例", card_id=card["id"], reminders=[])
        self.store.update(paused["id"], {"status": "paused"})
        # Fixture for the card module's fields, not a dependence on a locally merged core.py.
        cards = [dict(card, expiry="2028-02", last4="0012", currency="JPY", note="仅本地备注"),
                 dict(card, expiry="2028-00"), dict(card, expiry="0000-02"), card]
        expiry = datetime(2028, 2, 29, 9, tzinfo=BEIJING)
        with patch.object(self.worker.store, "cards", return_value=cards):
            self.worker.schedule(expiry - timedelta(days=31))
            self.worker.send(expiry - timedelta(days=31))
            self.assertEqual(self.calls, [])
            for lead in (30, 7, 0):
                now = expiry - timedelta(days=lead)
                self.worker.schedule(now)
                text = self.sent(now)["text"]
                for expected in ("0012", "JPY", "2028-02-29", "有效订阅样例", f'#sub-{linked["id"]}'):
                    self.assertIn(expected, text)
                for forbidden in ("4111", "仅本地备注", "暂停订阅样例"):
                    self.assertNotIn(forbidden, text)
                before = len(self.calls)
                self.worker.schedule(now)
                self.worker.send(now)
                self.assertEqual(len(self.calls), before)
        self.assertEqual(len(self.calls), 3)

    def test_card_expiry_removed_after_scheduling_is_not_sent(self):
        card = self.store.create_card({"name": "Card edited before delivery", "preset": "ink"})
        now = datetime(2028, 2, 29, 9, tzinfo=BEIJING)
        with patch.object(self.worker.store, "cards", return_value=[dict(card, expiry="2028-02")]):
            self.worker.schedule(now)
        self.worker.send(now)
        self.assertEqual(self.calls, [])

    def test_disabled_telegram_does_not_queue_or_send_card_reminders(self):
        card = self.store.create_card({"name": "Offline card", "preset": "ink"})
        now = datetime(2028, 2, 29, 9, tzinfo=BEIJING)
        with patch.object(self.worker.store, "cards", return_value=[dict(card, expiry="2028-02")]) as cards:
            self.worker.schedule(now)
            cards.reset_mock()
            self.settings.update({"enabled": False, "owner_id": "42"})
            self.worker._run_telegram(self.worker.send_retry, lambda: self.worker.send(now))
            self.worker.schedule(now)
            cards.assert_not_called()
        self.assertEqual(self.calls, [])


class BackupTests(TemporaryStore):
    def setUp(self):
        super().setUp()
        self.service = BackupService(self.store)
        self.at = MORNING.replace(hour=3)

    def test_defaults_schedule_retention_capacity_and_pause(self):
        self.assertEqual(self.service.public()["retention"], 14)
        self.assertTrue(self.service.public()["enabled"])
        self.assertFalse(self.service.run(self.at - timedelta(seconds=1)))
        self.assertFalse(self.service.directory.exists())
        self.assertTrue(self.service.run(self.at))
        first = self.service.public()["files"][0]
        self.assertEqual(stat.S_IMODE(self.service.directory.stat().st_mode), 0o700)
        self.assertEqual(stat.S_IMODE((self.service.directory / first["name"]).stat().st_mode), 0o600)
        self.assertEqual((self.service.directory / first["name"]).stat().st_uid, os.geteuid())
        self.assertFalse(BackupService(self.store).run(MORNING))
        self.service.update({"enabled": True, "retention": 2})
        keep = self.service.directory / 'unmanaged.json'
        keep.touch()
        for days in (1, 2, 3):
            self.assertTrue(self.service.run(self.at + timedelta(days=days)))
        self.assertEqual([f["date"] for f in self.service.public()["files"]], ["2026-12-08", "2026-12-07"])
        self.service.update({"enabled": False, "retention": 2})
        with patch.object(backup_service, "MAX_TOTAL_BYTES", first["size"] + 16):
            self.assertFalse(self.service.run(self.at + timedelta(days=4)))
        self.assertEqual([f["date"] for f in self.service.public()["files"]], ["2026-12-08"])
        self.assertTrue(keep.exists())

    def test_concurrent_backup_checks_publish_only_one_file(self):
        another = BackupService(self.store)
        with ThreadPoolExecutor(2) as pool:
            attempts = [pool.submit(service.run, self.at) for service in (self.service, another)]
            self.assertEqual(sorted(job.result(timeout=5) for job in attempts), [False, True])
        self.assertEqual(len(self.service.public()["files"]), 1)

    def test_failure_preserves_last_export_then_recovers(self):
        self.sub()
        self.assertTrue(self.service.run(self.at))
        first = self.service.public()["files"][0]["name"]
        raw = self.service.download(first)
        next_day = self.at + timedelta(days=1)
        with patch.object(backup_service, "MAX_FILE_BYTES", 20), self.assertLogs("backup_service", "WARNING"):
            self.assertFalse(self.service.run(next_day))
        state = BackupService(self.store).public()
        self.assertEqual(state["last_success"], self.at.isoformat())
        self.assertIn("40 MiB", state["last_error"]["message"])
        self.assertEqual(list(self.service.directory.iterdir()), [self.service.directory / first])
        self.assertEqual(self.service.download(first), raw)
        self.assertFalse(self.service.run(next_day + timedelta(minutes=14)))
        self.assertTrue(self.service.run(next_day + timedelta(minutes=15)))
        self.assertIsNone(self.service.public()["last_error"])
        self.assertEqual(len(self.service.public()["files"]), 2)

    def test_unavailable_directory_and_orphan_recovery(self):
        self.service.directory.mkdir(mode=0o755)
        with self.assertLogs("backup_service", "WARNING"):
            self.assertFalse(self.service.run(self.at))
        self.assertFalse(self.service.public()["storage_available"])
        self.assertIsNotNone(self.service.public()["last_error"])
        self.service.directory.chmod(0o700)
        tmp = self.service.directory / '.renewal-desk-ssaaaaaa.tmp'
        tmp.touch(mode=0o600)
        self.assertTrue(self.service.run(self.at + timedelta(minutes=15)))
        self.assertFalse(tmp.exists())
        today = self.service.directory / 'renewal-desk-2026-12-05.json'
        os.utime(today, (self.at.timestamp(), self.at.timestamp()))
        with self.service._db() as db:
            db.execute("UPDATE renewal_backup_state SET last_success = NULL")
        # Simulate worker restart after rename, before updating the database.
        with patch.object(self.service, "_write", side_effect=AssertionError("backup rewritten")):
            self.assertTrue(self.service.run(self.at + timedelta(minutes=16)))
        self.assertEqual(self.service.public()["last_success"], self.at.isoformat())

    def test_json_restore_legacy_and_card_metadata_no_secrets(self):
        card = self.store.create_card({"name": "Business", "preset": "ink"})
        sub = self.sub(card_id=card["id"])
        self.store.renew(sub["id"], sub["due"])
        self.store.set_budgets({"items": [{"currency": "CNY", "amount": "42"}]})
        older = self.store.export()
        metadata = {"last4": "0042", "expiry": "2028-02", "currency": "JPY", "note": "测试备注"}
        for key in metadata:
            older["cards"][0].pop(key, None)
        self.settings.update({"enabled": True, "owner_id": "42", "token": "123:test-only-secret"})
        native_metadata = "last4" in self.store.cards()[0]
        if native_metadata:
            self.store.update_card(card["id"], metadata)
        with self.store._connect(write=True) as db:
            if not db.execute("PRAGMA table_info(card_extras)").fetchone():
                db.execute("CREATE TABLE card_extras(card_id INTEGER PRIMARY KEY, last4 TEXT, currency TEXT, expiry TEXT, note TEXT, unrelated TEXT)")
                db.execute("INSERT INTO card_extras VALUES (?, '0042', 'JPY', '2028-02', '测试备注', 'not-business-data')", (card["id"],))
            db.execute("CREATE TABLE test_passkeys(credential TEXT)")
            db.execute("INSERT INTO test_passkeys VALUES ('private-passkey-marker')")
        self.assertTrue(self.service.run(self.at))
        raw = self.service.download(self.service.public()["files"][0]["name"])
        for forbidden in (b"test-only-secret", b"private-passkey-marker", b"not-business-data"):
            self.assertNotIn(forbidden, raw)
        data = json.loads(raw)
        for key, value in metadata.items():
            self.assertEqual(data["cards"][0][key], value)
        restored = Store(self.directory / "restore-only.sqlite")
        for snapshot in (data, older):
            self.assertEqual(restored.restore({"data": snapshot}), {"subscriptions": 1, "cards": 1, "budgets": 1})
            item, = restored.list()
            self.assertEqual(item["card_id"], restored.cards()[0]["id"])
            self.assertEqual(len(item["history"]), 1)
            if snapshot is data and native_metadata:
                for key, value in metadata.items():
                    self.assertEqual(restored.cards()[0][key], value)

    def test_worker_backups_without_telegram(self):
        fake = patch.object(Telegram, "call", side_effect=AssertionError("No Telegram calls permitted"))
        with closing(sqlite3.connect(self.store.path)) as db, fake, patch("worker.datetime", wraps=datetime) as clock:
            clock.now.return_value = self.at
            worker = Worker(self.store, db, self.settings, self.service)
            self.assertFalse(self.settings.public()["configured"])
            worker.step()
            self.assertEqual(len(self.service.public()["files"]), 1)

    def test_download_requires_session_and_settings_write_requires_same_origin(self):
        self.assertTrue(self.service.run(self.at))
        file = self.service.public()["files"][0]["name"]
        with WebServer(("127.0.0.1", 0), self.store, "test-password", self.settings) as server:
            runner = threading.Thread(target=server.serve_forever, daemon=True)
            runner.start()
            def request(method, path, data=None, **headers):
                conn = http.client.HTTPConnection(*server.server_address, timeout=3)
                try:
                    common = {"Host": "xubu.example.test", "X-Forwarded-Proto": "https", "Content-Type": "application/json"}
                    conn.request(method, path, json.dumps(data) if data else None, {**common, **headers})
                    response = conn.getresponse()
                    return response.status, dict(response.headers), response.read()
                finally:
                    conn.close()
            try:
                file_path = f"/api/backups/{file}"
                self.assertEqual(request("GET", file_path)[0], 401)
                self.assertEqual(request("GET", "/api/backups")[0], 401)
                status, headers, _ = request("POST", "/api/login", {"password": "test-password"}, Origin="https://xubu.example.test")
                self.assertEqual(status, 200)
                cookie = headers["Set-Cookie"].split(";")[0]
                body = {"enabled": False, "retention": 2}
                self.assertEqual(request("PUT", "/api/backups", body, Cookie=cookie)[0], 403)
                self.assertEqual(request("PUT", "/api/backups", body, Cookie=cookie, Origin="https://xubu.example.test")[0], 200)
                status, headers, body = request("GET", file_path, Cookie=cookie)
                self.assertEqual(status, 200)
                self.assertEqual(headers["Cache-Control"], "no-store")
                self.assertIn(file, headers["Content-Disposition"])
                self.assertEqual(json.loads(body)["version"], 1)
                self.assertEqual(request("HEAD", file_path, Cookie=cookie)[2], b"")
                self.assertEqual(request("GET", "/backup-settings.js")[0], 200)
            finally:
                server.shutdown()
                runner.join(3)


if __name__ == "__main__":
    unittest.main()
