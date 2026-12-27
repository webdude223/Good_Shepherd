import unittest
from unittest.mock import patch, MagicMock
import mac_dns_trial as m

LOCAL='resolver #1\n nameserver[0] : 127.0.0.1\n port : 1053\n'
NORMAL='resolver #1\n nameserver[0] : 192.0.2.1\n'


class MacTrial(unittest.TestCase):
    def test_only_default(self):
        self.assertTrue(m.default_local(LOCAL))
        self.assertFalse(m.default_local(NORMAL+LOCAL.replace('#1','#2')))
        self.assertFalse(m.default_local(LOCAL+' domain : example.org\n'))
        self.assertFalse(m.default_local(LOCAL.replace('1053','53')))
        with self.assertRaises(RuntimeError):
            m.default_local('Permission denied')

    def test_temporary_only(self):
        self.assertTrue(m.REQUEST.endswith('add '+m.KEY+' temporary\n'))
        self.assertNotRegex(m.REQUEST,r'(?m)^(set|remove) ')

    def simulate(self,ready=True,seconds=0):
        proc=MagicMock()
        proc.__enter__.return_value=proc
        proc.poll.return_value=None
        with patch.object(m,'FLAG') as flag, patch.object(m,'sp') as runner, \
             patch.object(m,'check_guard'),patch.object(m,'registered',return_value=False), \
             patch.object(m,'output',return_value=NORMAL), patch('builtins.print'), \
             patch.object(m,'wait_ready',side_effect=[ready,True]) as wait, \
             patch.object(m.select,'select',return_value=([1],[],[])):
            runner.Popen.return_value=proc
            try:
                m.trial(seconds)
            finally:
                proc.stdin.write.assert_called_once_with(m.REQUEST)
                proc.__exit__.assert_called_once()
                flag.unlink.assert_called_once()
                wait.assert_called_with(False)

    def test_timeout(self):
        self.simulate()

    def test_return(self):
        self.simulate(seconds=120)

    def test_unverified(self):
        with self.assertRaisesRegex(RuntimeError,'did not select'):
            self.simulate(False)

    def test_existing(self):
        with patch.object(m,'registered',return_value=True),patch.object(m,'sp') as runner:
            with self.assertRaises(RuntimeError):
                m.trial()
            runner.Popen.assert_not_called()
