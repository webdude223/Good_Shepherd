import sqlite3
import unittest
from types import SimpleNamespace
from api import inventory


class Store:
    def __init__(self):
        self.db = sqlite3.connect(':memory:')
        self.db.row_factory = sqlite3.Row

    def execute(self, sql, args=()):
        return self.db.execute(sql.replace('%s', '?'), args)


class InventoryTest(unittest.TestCase):
    def setUp(self):
        self.store = Store()
        inventory.initialize(self.store)
        self.device = SimpleNamespace(id=None, name='  Kitchen  speaker ', address='192.0.2.10',
                                      profile='IoT', internet=True, lan=False)

    def test_lifecycle(self):
        row = inventory.inventory(self.store, 'save', self.device)
        self.assertEqual(row['name'], 'Kitchen speaker')
        self.device.id, self.device.revision = row['id'], row['revision']
        self.device.name = "Ben's speaker"
        self.device.internet = False
        updated = inventory.inventory(self.store, 'save', self.device)
        self.assertEqual(updated['revision'], 2)
        with self.assertRaises(inventory.Conflict):
            inventory.inventory(self.store, 'remove', self.device)
        inventory.initialize(self.store)
        saved = inventory.inventory(self.store, 'list')[0]
        self.assertEqual(saved['name'], self.device.name)
        self.assertFalse(saved['internet'])
        self.device.revision = 2
        inventory.inventory(self.store, 'remove', self.device)
        self.assertEqual(inventory.inventory(self.store, 'list'), [])

    def test_duplicate(self):
        self.device.address = '2001:db8::1'
        inventory.inventory(self.store, 'save', self.device)
        self.device.address = '2001:0db8:0:0::1'
        with self.assertRaises(sqlite3.IntegrityError):
            inventory.inventory(self.store, 'save', self.device)

    def test_validation(self):
        for address in ('127.0.0.1', '::', 'foo', '192.0.2.1/24', '224.0.0.1', 'fe80::1%eth0'):
            with self.assertRaises(ValueError):
                inventory.normalize('Phone', address)
        with self.assertRaises(ValueError):
            inventory.normalize('  ', '192.0.2.4')
