import unittest
from datetime import datetime, timezone, timedelta
from api.monitor import summarize, collect


class MonitorTests(unittest.TestCase):
    now = datetime.now(timezone.utc)

    def event(self, age, reason="NotFilteredNotFound", client="192.0.2.1"):
        return dict(time=(self.now-timedelta(seconds=age)).isoformat(),
                    client=client, reason=reason, question={"name":"private.example"})

    def test_window(self):
        result = summarize([self.event(t) for t in (-1,0,59,60,899,900)], [], self.now)
        self.assertEqual(sum(result["queries"]),4)
        self.assertEqual(result["queries"][0],1)
        self.assertEqual(result["queries"][-1],2)
        self.assertEqual(result["clients"][0]["last_minute"],2)

    def test_identity_and_privacy(self):
        result = summarize([self.event(1,"FilteredSafeBrowsing","2001:0db8::1"),
                            self.event(2,"FilteredBlackList"),self.event(3,"NotFilteredWhiteList")],
                           [{"address":"2001:db8::1","name":"Laptop"}],self.now)
        self.assertEqual(sum(result["blocked"]),2)
        self.assertNotIn('private.example',str(result))
        self.assertEqual(result["clients"][1]["name"],"Laptop")
        self.assertEqual(result["clients"][1]["threats"],1)
        self.assertIsNone(result["clients"][0]["name"])

    def test_cap_and_empty(self):
        self.assertEqual(collect(lambda path:{"data":None},[])["clients"],[])
        result = summarize([{}]+[self.event(3)]*510,[],self.now)
        self.assertEqual(result["skipped"],1)
        self.assertTrue(result["capped"])
        self.assertEqual(sum(result["queries"]),499)
