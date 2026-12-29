import unittest
from unittest.mock import Mock
from api import gateway


class GatewayTests(unittest.TestCase):
    def test_direct_diagnostics(self):
        for question, target in [("Server health", "all"), ("Investigate Redis", "redis"),
                                  ("Check database", "postgres"),
                                 ("Investigate Kitchen TV", None), ("Restart Redis", None),
                                 ("Investigate Redis and change settings", None)]:
            self.assertEqual(gateway.diagnostic_target(question), target)
        checks = Mock(return_value={"redis":"unavailable"})
        self.assertEqual(gateway.diagnose("redis", checks, set())["decision"], "Denied")
        checks.assert_not_called()
        result = gateway.diagnose("redis", checks, gateway.DS_READS)
        self.assertIn("Check the redis container",result["answer"])
        self.assertNotIn("token", result)

    def test_service_failure_guidance(self):
        message = gateway.server_summary({"postgres": "unavailable", "redis": "ready",
                                          "vpn_lab": "stale"})
        self.assertIn("Check the postgres container", message)
        self.assertNotIn("Check the redis container", message)
        self.assertIn("fresh matching reply", message)

    def test_prompts(self):
        for topic, text in [
            ('server', 'Server health'),
            ('overview', 'What needs attention?'), ('dns', 'Which protections are enabled?'),
            ('vpn', 'Is the VPN working?'), ('traffic', 'Any alerts?'),
            ('devices', 'How many devices are saved?'), ('boundaries', 'Which rules are enforced?'),
            ('access', 'What can you do?'), ('change', 'Disable my porn blocker'),
            ('unknown', 'Tell me about cooking')]:
            self.assertEqual(gateway.topic_for(text), topic, text)

    def test_untrusted_plan(self):
        fn = Mock()
        for bad in [None, [], {}, {'topic':'vpn','model':'Local','command':'x'},
                    {'topic':['vpn'],'model':'Local'}, {'topic':'change','model':'Local'},
                    {'topic':'filtering/set_rules','model':'PrivateModel'}]:
            self.assertEqual(gateway.run(bad, {'vpn':fn})['decision'],'Denied')
        fn.assert_not_called()

    def test_ds_read_scope(self):
        readers = {name: Mock(return_value=name) for name in ("server", "vpn", "dns", "traffic")}
        for topic in ("dns", "traffic", "change"):
            result = gateway.run(topic, readers, gateway.DS_READS)
            self.assertEqual(result["decision"], "Denied")
        result = gateway.run("overview", readers, gateway.DS_READS)
        self.assertEqual(result["sources"], ["server", "vpn"])
        readers["dns"].assert_not_called()
        readers["traffic"].assert_not_called()

    def test_one_tool(self):
        read = Mock(return_value='ok')
        write = Mock()
        result = gateway.run('vpn', {'vpn':read,'change':write})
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
