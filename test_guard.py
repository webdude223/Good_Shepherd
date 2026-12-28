import unittest
from unittest.mock import patch
from api import guard


class GuardTests(unittest.TestCase):
    def setUp(self):
        self.config = {"enabled": True, "user_rules": ["! keep", "||example.org^"],
                       "filters": [{"id": 42, "name": "Test", "enabled": True,
                                    "url": "https://example.org/test"}]}
        self.flags = {"parental": False, "safebrowsing": True}

    def call(self, path, data=None):
        if path == "filtering/status":
            return self.config
        if path == "filtering/set_rules":
            self.config["user_rules"] = data["rules"]
        elif path == "filtering/set_url":
            self.assertEqual(data["url"], self.config["filters"][0]["url"])
            self.config["filters"][0].update(data["data"])
        elif path == "status":
            return {"protection_enabled": True}
        elif path == "stats":
            return {"num_dns_queries": 8, "top_clients": ["private"]}
        elif path.startswith("querylog?"):
            return {"data": [{"client":"private","question":{"name":"example.org"},
                              "reason":"FilteredBlackList"}]*30}
        else:
            key, action = path.split("/")
            if action == "status":
                return {"enabled":self.flags[key]}
            self.flags[key] = action == "enable"

    def test_managed_blocks(self):
        before = self.config["user_rules"].copy()
        domains = ["example.com", "example.com"]
        self.assertFalse(guard.sync_blocks(self.call, domains)["matches"])
        self.assertEqual(self.config["user_rules"], before)
        for _ in range(2):
            result = guard.sync_blocks(self.call, domains, True)
            self.assertEqual(result["count"], 1)
            self.assertEqual(result["active"], ["example.com"])
            self.assertEqual(self.config["user_rules"], before + [
                guard.BEGIN, "||example.com^", guard.END])
        self.config["user_rules"].append("! after")
        guard.sync_blocks(self.call, [], True)
        self.assertEqual(self.config["user_rules"], before + ["! after"])

    def test_managed_blocks_refuse_unsafe_changes(self):
        self.config["enabled"] = False
        with self.assertRaises(guard.Error):
            guard.sync_blocks(self.call, ["example.com"], True)
        self.config["enabled"] = True
        for lines in ([guard.BEGIN], [guard.BEGIN, "! keep", guard.END],
                      [guard.END, guard.BEGIN]):
            self.config["user_rules"] = lines.copy()
            with self.assertRaises(guard.Error):
                guard.sync_blocks(self.call, [], True)
            self.assertEqual(self.config["user_rules"], lines)

    def test_stats(self):
        data = guard.summary(self.call)
        self.assertEqual(data["stats"]["num_dns_queries"],8)
        self.assertNotIn("private", str(data))
        self.assertEqual(data["entries"],[{"domain":"example.org","action":"block"}])

    def test_log(self):
        data = guard.activity(self.call)
        self.assertEqual(len(data),25)
        self.assertNotIn("private",str(data))

    def test_rules(self):
        for kind in ("allow","block"):
            for enabled in (True,True,False):
                guard.change(self.call,kind,"example.com",enabled)
                self.assertEqual(len(self.config["user_rules"]),2+enabled)
            self.assertEqual(self.config["user_rules"],["! keep","||example.org^"])

    def test_reject(self):
        for kind, target in [("allow","example.org"),("block","a.com\n!"),("block","https://a.com"),("list","99"),("other","")]:
            with self.assertRaises(guard.Error):
                guard.change(self.call,kind,target,True)

    def test_switches(self):
        guard.change(self.call,"adult","",True)
        guard.change(self.call,"threats","",False)
        guard.change(self.call,"list","42",False)
        self.assertTrue(self.flags["parental"])
        self.assertFalse(self.flags["safebrowsing"])
        self.assertFalse(self.config["filters"][0]["enabled"])

    def test_changed_rules(self):
        snapshots=iter([{"user_rules":[]},{"user_rules":["! other"]}])
        with self.assertRaises(guard.Error):
            guard.change(lambda path:next(snapshots),"block","example.com",True)

    @patch("api.guard.HTTPConnection")
    def test_auth(self, conn):
        response=conn.return_value.getresponse.return_value
        for code in (302,401,403):
            response.status=code
            with self.assertRaises(guard.Error) as ctx:
                guard.client({})("status")
            self.assertEqual(ctx.exception.status,401)
