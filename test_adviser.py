import unittest
from unittest.mock import Mock, patch
from adviser.providers import Local, PrivateModel
from api import gateway


class AdviserTests(unittest.TestCase):
    def test_direct_diagnostics(self):
        for question, target in [("Server health", "all"), ("Investigate Redis", "redis"),
                                 ("Diagnose local AI", "inference"), ("Check database", "postgres"),
                                 ("Investigate Kitchen TV", None), ("Restart Redis", None),
                                 ("Investigate Redis and change settings", None)]:
            self.assertEqual(gateway.diagnostic_target(question), target)
        checks = Mock(return_value={"adviser": "unavailable", "inference": "unknown"})
        self.assertEqual(gateway.diagnose("inference", checks, set())["decision"], "Denied")
        checks.assert_not_called()
        result = gateway.diagnose("inference", checks, gateway.DS_READS)
        self.assertIn("Check the adviser first", result["answer"])
        self.assertEqual(result["readings"]["inference"], "unknown")
        self.assertNotIn("token", result)

    def test_service_failure_guidance(self):
        message = gateway.server_summary({"postgres": "unavailable", "redis": "ready",
                                          "inference": "disabled", "vpn_lab": "stale"})
        self.assertIn("Check the postgres container", message)
        self.assertNotIn("Check the redis container", message)
        self.assertIn("classification only", message)
        self.assertIn("fresh matching reply", message)

    def test_prompts(self):
        model = Local()
        for topic, text in [
            ('server', 'Server health'), ('server', 'Is the local AI running?'),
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

    def test_ds_read_scope(self):
        readers = {name: Mock(return_value=name) for name in ("server", "vpn", "dns", "traffic")}
        for topic in ("dns", "traffic", "change"):
            result = gateway.run({"topic": topic, "model": "Local"}, readers, gateway.DS_READS)
            self.assertEqual(result["decision"], "Denied")
        result = gateway.run({"topic": "overview", "model": "Local"}, readers, gateway.DS_READS)
        self.assertEqual(result["sources"], ["server", "vpn"])
        readers["dns"].assert_not_called()
        readers["traffic"].assert_not_called()

    @patch("api.gateway.HTTPConnection")
    def test_adviser_health(self, connection):
        response = connection.return_value.getresponse.return_value
        response.status = 200
        response.read.return_value = b'{"inference":"ready"}'
        self.assertEqual(gateway.adviser_health(), {"adviser":"ready", "inference":"ready"})
        response.read.return_value = b'{"inference":"invalid"}'
        self.assertEqual(gateway.adviser_health()["inference"], "unknown")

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
