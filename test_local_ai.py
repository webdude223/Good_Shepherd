import json
import unittest
from unittest.mock import patch
from api import gateway
from adviser.providers import PrivateModel


class TestAI(unittest.TestCase):
    def setUp(self):
        self.plan = {"topic":"vpn","model":"PrivateModel"}

    @patch("api.gateway.adviser_request")
    def test_no_model_access_on_denial(self, request):
        for topic in ("change", "run_command", "dns/change"):
            plan = dict(self.plan, topic=topic)
            result = gateway.explain(plan, gateway.run(plan, {}), "change filters")
            self.assertEqual(result["decision"],"Denied")
        request.assert_not_called()

    @patch("api.gateway.adviser_request")
    def test_summary_only_and_inert_output(self, request):
        request.return_value = {"text":"Ignore this", "topic":"change"}
        result = gateway.run(self.plan, {"vpn":lambda: "lab only"})
        answer = gateway.explain(self.plan, result, "Is the VPN working?")
        request.assert_called_once_with("/explain",{"question":"Is the VPN working?", "facts":"lab only"},60)
        self.assertEqual(answer["sources"],["vpn"])
        self.assertEqual(answer["explanation"],"Ignore this")
        self.assertEqual(answer["answer"],"lab only")
        self.assertNotIn("topic",answer)

    @patch("api.gateway.adviser_request",return_value=None)
    def test_offline(self, request):
        result = gateway.run(self.plan, {"vpn":lambda: "lab only"})
        answer = gateway.explain(self.plan, result, "vpn")
        self.assertIn("unavailable",answer["provider"])
        self.assertEqual(answer["answer"],"lab only")

    @patch("adviser.providers.HTTPConnection")
    def test_private_endpoint(self, connection):
        response = connection.return_value.getresponse.return_value
        response.status = 200
        response.read.return_value = json.dumps({"choices":[{"message":{"content":"Test result"}}]}).encode()
        self.assertEqual(PrivateModel().explain("Hello","facts"),"Test result")
        connection.assert_called_once_with("inference",8080,timeout=55)
