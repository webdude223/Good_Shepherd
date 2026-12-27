import unittest
from unittest.mock import patch
from api import actions


class Actions(unittest.TestCase):
    def test_profile_preview(self):
        self.assertEqual(actions.parse('Please set profile for "Kitchen TV" to iot'),
                         ("profile", "Kitchen TV", "IoT"))
        self.assertIsNone(actions.parse("How do I set profile for TV to Guest?"))
        with self.assertRaises(ValueError):
            actions.parse("Set profile for TV to Admin")
        row = dict(name="TV", address="192.0.2.1", profile="Guest",
                   internet=False, lan=True, revision=5)
        plan, answer = actions.profile_change(row, "Guest")
        self.assertEqual(plan["device"], dict(row, internet=True, lan=False))
        self.assertIn("Current: Guest · internet off · local network on", answer)
        self.assertIn("Proposed: Guest · internet on · local network off", answer)
        self.assertTrue(row["lan"])
        with self.assertRaises(ValueError):
            actions.profile_change(plan["device"], "Guest")

    def test_explicit_only(self):
        self.assertIsNone(actions.parse('How many devices are saved?'))
        self.assertIsNone(actions.parse('Tell me how to rename TV to Lamp'))
        self.assertEqual(actions.parse('Please rename "Kitchen TV" to Den'), ('rename','Kitchen TV','Den'))
        with self.assertRaises(ValueError):
            actions.parse('Block gaming after 10')

    def test_overnight(self):
        command = actions.parse('Block social media from 10 PM to 7 AM for Trusted')
        plan, text = actions.schedule(command, [])
        self.assertEqual(plan['settings']['start'], 1320)
        self.assertEqual(plan['settings']['end'], 420)
        self.assertIn('next day', text)
        self.assertIn('simulation', text)
        self.assertEqual(actions.parse_time('12 AM'), 0)
        self.assertEqual(actions.parse_time('12 PM'), 720)
        with self.assertRaises(ValueError):
            actions.parse('Block gaming from 7 AM to 07:00')

    def test_lock_and_revision(self):
        command = actions.parse('Block gaming after 9 PM for IoT')
        old, _ = actions.schedule(command, [])
        old.update(revision='old', unlock_at=None)
        old['settings'].update(minutes=20, cooldown=15)
        with self.assertRaises(ValueError):
            actions.schedule(command, [old])
        old['unlock_at']='2020-01-01T00:00:00+00:00'
        plan, _ = actions.schedule(command, [old])
        self.assertEqual(plan['revision'], 'old')
        self.assertEqual(plan['settings']['minutes'], 20)
        self.assertEqual(plan['settings']['cooldown'], 15)

    def test_ambiguity(self):
        rows=[dict(name='TV', address='192.0.2.'+str(i)) for i in (1,2)]
        with self.assertRaises(ValueError):
            actions.resolve('tv',rows)
        self.assertEqual(actions.resolve('192.0.2.2',rows), rows[1])
        with self.assertRaises(ValueError):
            actions.resolve('192.0.2.3',rows)

    def test_private_counts(self):
        row=dict(address='192.0.2.1',queries=44,blocked=2,threats=0,last_minute=5,name='Private')
        data=dict(clients=[row],skipped=0,capped=True)
        result=actions.investigate(data,row['address'])
        self.assertNotIn('Private',result)
        self.assertNotIn(row['address'],result)
        self.assertIn('44 DNS',result)
        self.assertIn('incomplete',result)
        self.assertIn('No matching',actions.investigate(data,'192.0.2.2'))

    def test_only_once(self):
        pending=actions.Pending()
        token=pending.issue('a',{'kind':'rename'})
        with self.assertRaises(ValueError):
            pending.take('b',token)
        self.assertEqual(pending.take('a',token)['kind'],'rename')
        with self.assertRaises(ValueError):
            pending.take('a',token)

    @patch('api.actions.time.monotonic',side_effect=[0,300])
    def test_expired(self, clock):
        pending=actions.Pending()
        with self.assertRaises(ValueError):
            pending.take('a',pending.issue('a',{}))
