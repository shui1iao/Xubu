"""Card-only regression suite. Never reads or opens the live database."""
import base64
import copy
import gzip
import hashlib
import json
import sqlite3
import tempfile
import unittest
from contextlib import closing
from io import BytesIO
from pathlib import Path

from PIL import Image

from core import Store, StoreError

ROOT = Path(__file__).resolve().parent.parent
BANKS = ROOT / 'static/assets/banks'
OLD_FACE = 'bank-citic-40'
NEW_FACE = 'bank-ccb-long-global'
EXTRAS = {'last4': '0042', 'currency': 'HKD', 'expiry': '2027-02', 'note': '工作卡\n备用'}
EMPTY = dict.fromkeys(EXTRAS)


def extras(row):
    return {key: row[key] for key in EXTRAS}


def image_body():
    output = BytesIO()
    with Image.open(BANKS / (NEW_FACE + '.webp')) as image:
        image.convert('RGB').save(output, format='PNG', optimize=True)
    return 'data:image/png;base64,' + base64.b64encode(output.getvalue()).decode()


def sub_body(card_id):
    return {'name': '关联续费项', 'kind': 'recurring', 'amount': '19.99', 'currency': 'USD',
            'period': 'month', 'interval': 1, 'due': '2027-01-31', 'mode': 'auto', 'card_id': card_id}


class Cards(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(dir=ROOT, prefix='.test-cards-')
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / 'test.sqlite'
        self.store = Store(self.path)

    def test_old_schema_is_upgraded_without_replacing_cards(self):
        old = self.store.create_card({'name': '已有卡', 'preset': OLD_FACE})
        sub = self.store.create(sub_body(old['id']))
        with closing(sqlite3.connect(self.path)) as conn, conn:
            conn.execute('DROP TABLE card_extras')
            before = conn.execute("SELECT sql FROM sqlite_master WHERE name='cards'").fetchone()[0]
        current = Store(self.path)
        self.assertEqual(current.cards(), [old])
        self.assertEqual(current.list()[0]['id'], sub['id'])
        self.assertEqual(current.list()[0]['card_id'], old['id'])
        self.assertEqual(extras(old), EMPTY)
        with closing(sqlite3.connect(self.path)) as conn, conn:
            self.assertEqual(conn.execute("SELECT sql FROM sqlite_master WHERE name='cards'").fetchone()[0], before)

    def test_create_patch_clear_and_preset_preservation(self):
        card = self.store.create_card({'name': '日常卡', 'preset': NEW_FACE,
                                       **EXTRAS, 'currency': 'hkd', 'note': '  工作卡\r\n备用  '})
        self.assertEqual(extras(card), EXTRAS)
        self.assertEqual(card['preset'], NEW_FACE)
        self.assertIsNone(card['image_url'])
        renamed = self.store.update_card(card['id'], {'name': '新名称'})
        self.assertEqual(renamed, {**card, 'name': '新名称'})
        changed = self.store.update_card(card['id'], {'expiry': '2028-02', 'last4': None})
        self.assertEqual(changed, {**renamed, 'expiry': '2028-02', 'last4': None})
        switched = self.store.update_card(card['id'], {'preset': 'net-visa'})
        self.assertEqual(switched, {**changed, 'preset': 'net-visa'})
        cleared = self.store.update_card(card['id'], {**EMPTY, 'currency': ' ', 'note': ''})
        self.assertEqual(extras(cleared), EMPTY)
        with closing(sqlite3.connect(self.path)) as conn, conn:
            self.assertEqual(conn.execute('SELECT count(*) FROM card_extras').fetchone()[0], 0)

    def test_uploaded_image_roundtrip_and_name_only_patch(self):
        card = self.store.create_card({'name': '有自定义封面', 'image': image_body(), **EXTRAS})
        art = self.store.card_image(card['id'])
        updated = self.store.update_card(card['id'], {'name': '自定义封面复制'})
        self.assertEqual(updated, {**card, 'name': '自定义封面复制'})
        updated = self.store.update_card(card['id'], {'note': '更新备注'})
        self.assertEqual(updated['image_url'], card['image_url'])
        self.assertEqual(self.store.card_image(card['id']), art)
        backup = self.store.export()
        self.assertEqual(backup['cards'][0]['image'], f'data:{art[0]};base64,' + base64.b64encode(art[1]).decode())
        self.assertEqual(backup['cards'][0]['note'], '更新备注')
        self.store.restore({'data': backup})
        restored, = self.store.cards()
        self.assertEqual(self.store.card_image(restored['id']), art)
        self.assertEqual(extras(restored), extras(updated))

    def test_export_restore_and_old_version_one_backup(self):
        card = self.store.create_card({'name': '原卡', 'preset': OLD_FACE, **EXTRAS})
        self.store.create(sub_body(card['id']))
        backup = self.store.export()
        self.assertEqual(backup['version'], 1)
        self.assertEqual(backup['cards'], [{'id': card['id'], 'name': '原卡', 'preset': OLD_FACE, **EXTRAS}])
        self.store.restore({'data': backup})
        restored, = self.store.cards()
        self.assertNotEqual(restored['id'], card['id'])
        self.assertEqual(restored, {**card, 'id': restored['id']})
        self.assertEqual(self.store.list()[0]['card_id'], restored['id'])
        for key in EXTRAS:
            del backup['cards'][0][key]
        self.store.restore({'data': backup})
        restored, = self.store.cards()
        self.assertEqual(extras(restored), EMPTY)
        self.assertEqual(restored['preset'], OLD_FACE)
        self.assertEqual(self.store.list()[0]['card_id'], restored['id'])
        self.assertFalse(set(EXTRAS) & self.store.export()['cards'][0].keys())

    def test_invalid_values_never_change_existing_state(self):
        card = self.store.create_card({'name': '现存卡', 'preset': OLD_FACE, **EXTRAS})
        self.store.create(sub_body(card['id']))
        backup = self.store.export()
        invalid = [('last4', 42), ('last4', '４２５１'), ('last4', '1111000000000000'),
                   ('currency', 'us12'), ('currency', ['HKD']), ('expiry', '2027-2'),
                   ('expiry', '2027-00'), ('expiry', '2027-13'), ('expiry', '0000-06'),
                   ('expiry', '2027-02-28'), ('expiry', {'month': 2}),
                   ('note', '日' * 241), ('note', 'x\x00y'), ('note', 'x\ud800y'),
                   ('note', '0000 0000 0000 0000'), ('note', 'ＣＶＶ：１２３'),
                   ('note', '安全码 123'), ('note', '123'), ('note', 5),
                   ('name', '0000-0000-0000-0000'), ('name', 'CVV:123')]
        for key, value in invalid:
            with self.subTest(key=key, value=value):
                with self.assertRaises(StoreError):
                    self.store.create_card({'name': '无效新卡', 'preset': 'ink', key: value})
                with self.assertRaises(StoreError):
                    self.store.update_card(card['id'], {'name': '无效修改', 'preset': 'ink', key: value})
                bad = copy.deepcopy(backup)
                bad['cards'][0][key] = value
                with self.assertRaises(StoreError):
                    self.store.restore({'data': bad})
                self.assertEqual(self.store.cards(), [card])
                self.assertEqual(self.store.list()[0]['card_id'], card['id'])

    def test_transactional_failure_and_cascade(self):
        card = self.store.create_card({'name': '原卡', 'preset': OLD_FACE, **EXTRAS})
        self.store.create(sub_body(card['id']))
        backup = self.store.export()
        with closing(sqlite3.connect(self.path)) as conn, conn:
            conn.execute("""CREATE TRIGGER fail_extra BEFORE INSERT ON card_extras
                         BEGIN SELECT RAISE(ABORT,'test failure'); END""")
        with self.assertRaises(sqlite3.IntegrityError):
            self.store.create_card({'name': '失败新卡', 'preset': NEW_FACE, **EXTRAS})
        with self.assertRaises(sqlite3.IntegrityError):
            self.store.update_card(card['id'], {'name': '失败改名', 'preset': NEW_FACE, 'last4': '0987'})
        with self.assertRaises(sqlite3.IntegrityError):
            self.store.restore({'data': backup})
        self.assertEqual(self.store.cards(), [card])
        self.assertEqual(self.store.list()[0]['card_id'], card['id'])
        self.store.delete_card(card['id'])
        self.assertIsNone(self.store.list()[0]['card_id'])
        with closing(sqlite3.connect(self.path)) as conn, conn:
            self.assertEqual(conn.execute('SELECT count(*) FROM card_extras').fetchone()[0], 0)

    def test_bank_catalog_and_gzip_match_shipped_images(self):
        manifest = (BANKS / 'catalog.json').read_bytes()
        self.assertEqual(gzip.decompress((BANKS / 'catalog.json.gz').read_bytes()), manifest)
        rows = json.loads(manifest)
        self.assertIn(OLD_FACE, {row['key'] for row in rows})
        self.assertIn(NEW_FACE, {row['key'] for row in rows})
        for row in rows:
            with self.subTest(key=row['key']):
                self.assertTrue(row['source'].startswith('https://'))
                self.assertEqual(hashlib.sha256((BANKS / (row['key'] + '.webp')).read_bytes()).hexdigest(), row['sha256'])


if __name__ == '__main__':
    unittest.main()
