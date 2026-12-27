import unittest
from datetime import datetime, timedelta, timezone
from api.boundaries import transition, Conflict


class Boundaries(unittest.TestCase):
    def setUp(self):
        self.now = datetime.now(timezone.utc)
        self.rule = {'settings': {'cooldown': 15}, 'unlock_at': None}

    def test_cannot_skip_wait(self):
        for action in ('save','remove'):
            with self.assertRaises(Conflict):
                transition(self.rule, action, {'cooldown':0}, self.now)

    def test_deadline(self):
        settings, deadline = transition(self.rule, 'request', None, self.now)
        self.rule['unlock_at'] = deadline
        with self.assertRaises(Conflict):
            transition(self.rule,'remove',None,self.now+timedelta(seconds=899))
        self.assertEqual(transition(self.rule,'remove',None,self.now+timedelta(minutes=15)), (None,None))
        self.assertEqual(transition(self.rule,'save',settings,self.now+timedelta(minutes=15)), (settings,None))

    def test_cancel(self):
        self.rule['unlock_at'] = transition(self.rule,'request',None,self.now)[1]
        self.assertEqual(transition(self.rule,'cancel',None,self.now), (self.rule['settings'],None))
