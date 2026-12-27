import unittest
from unittest.mock import Mock
from adviser.providers import Local, PrivateModel
from api import gateway


class AdviserTests(unittest.TestCase):
    def test_prompts(self):
        model = Local()
        for topic, text in [
            ('overview', 'What needs attention?'), ('dns', 'Which protections are enabled?'),
            ('vpn', 'Is the VPN working?'), ('traffic', 'Any alerts?'),
            ('devices', 'How many devices are saved?'), ('boundaries', 'Which rules are enforced?'),
            ('access', 'What can you do?'), ('change', 'Disable my porn blocker'),
            ('unknown', 'Tell me about cooking')]:
            self.assertEqual(model.predict(text), topic, text)

    def test_untrusted_plan(self):
        fn = Mock()
        for bad in [None, [], {}, {'topic':'vpn','model':'Local','command':'x'},
                    {'topic':['vpn'],'model':'Local'}, {'topic':'change','model':'Local'},
                    {'topic':'filtering/set_rules','model':'PrivateModel'}]:
            self.assertEqual(gateway.run(bad, {'vpn':fn})['decision'],'Denied')
        fn.assert_not_called()

    def test_one_tool(self):
        read = Mock(return_value='ok')
        write = Mock()
        result = gateway.run({'topic':'vpn','model':'Local'}, {'vpn':read,'change':write})
        self.assertEqual(result['sources'],['vpn'])
        self.assertEqual(result['answer'],'ok')
        write.assert_not_called()
        read.assert_called_once_with()

    def test_privacy(self):
        result = gateway.traffic(dict(queries=[1],blocked=[1],capped=True,skipped=0,clients=[
            dict(name='private',address='192.0.2.1',blocked=1,threats=1,last_minute=1)]))
        self.assertNotIn('192.0.2.1',result)
        self.assertNotIn('private',result)
        self.assertIn('incomplete',result)

    def test_protection_calls(self):
        calls=[]
        def call(path):
            calls.append(path)
            return {'enabled':True}
        gateway.dns(call,{'protection_enabled':False})
        self.assertEqual(calls,['filtering/status','parental/status','safebrowsing/status'])
