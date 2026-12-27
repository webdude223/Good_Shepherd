import unittest
from ad_trial import reject

HEADER = bytes.fromhex('012301000001000000000001')
NAME = b'\x015\x03stg\x09html-load\x03com\x00'
A = b'\x00\x01\x00\x01'


class AdTrialTest(unittest.TestCase):
    def test_scoped(self):
        for name in (NAME, NAME[6:], NAME.upper()):
            for q in (A,b'\x00\x1c\x00\x01'):
                reply, labels = reject(HEADER+name+q+bytes(11))
                self.assertEqual(labels[-2:],[b'html-load',b'com'])
                self.assertEqual(reply,bytes.fromhex('012381830001000000000000')+name+q)

    def test_ignore_other_domains(self):
        for name in (b'\x0anhtml-load\x03com\0',NAME[:-1]+b'\x03net\0',b'\xc0\x0c'):
            self.assertIsNone(reject(HEADER+name+A))
        for n in range(len(NAME+A)):
            self.assertIsNone(reject(HEADER+(NAME+A)[:n]))
