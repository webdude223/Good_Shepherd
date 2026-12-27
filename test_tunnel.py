import json
import time
import unittest
from unittest.mock import Mock
from api.tunnel import status


class TestTunnel(unittest.TestCase):
    def test_no_report(self):
        path = Mock()
        path.read_text.side_effect = FileNotFoundError
        self.assertEqual(status(path)['state'], 'unavailable')

    def test_freshness(self):
        path = Mock()
        for age, ok, state in [(0,True,'connected'),(3,False,'no reply'),(30,True,'stale'),(-90,True,'stale')]:
            path.read_text.return_value = json.dumps(dict(time=time.time()-age,ok=ok,
                successes=1,attempts=2,ms=0.5,private='excluded'))
            result = status(path)
            self.assertEqual(result['state'],state)
            self.assertNotIn('private', result)
            if state != 'connected':
                self.assertIsNone(result.get('ms'))
