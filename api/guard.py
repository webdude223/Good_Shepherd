"""Narrow interface to the local AdGuard container."""
import json
import re
from http.client import HTTPConnection, HTTPException
from threading import Lock

writes = Lock()
controls = {"adult": "parental", "threats": "safebrowsing"}
domain_pattern = re.compile(r"(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}")


class Error(Exception):
    def __init__(self, status, message):
        self.status = status
        super().__init__(message)


def client(headers):
    def call(path, data=None):
        conn = HTTPConnection("adguard", 80, timeout=6)
        try:
            conn.request("GET" if data is None else "POST", "/control/" + path,
                         None if data is None else json.dumps(data),
                         {**headers, "Content-Type": "application/json"})
            result = conn.getresponse()
            if result.status in (301, 302, 303, 307, 308, 401, 403):
                raise Error(401, "Sign in to AdGuard to continue.")
            if result.status != 200:
                raise Error(502, "AdGuard rejected the request. Refresh to check its current settings.")
            raw = result.read()
            if data is None:
                obj = json.loads(raw)
                if not isinstance(obj, dict):
                    raise ValueError()
                return obj
        except (OSError, HTTPException, ValueError):
            raise Error(502, "Cannot verify AdGuard’s response. Check Docker and refresh.") from None
        finally:
            conn.close()
    return call


def rules(config):
    if "user_rules" in config and config["user_rules"] is None:
        return []
    items = config.get("user_rules")
    if not isinstance(items, list) or not all(isinstance(x, str) for x in items):
        raise Error(502, "Could not read the existing rules safely.")
    return items


def summary(call):
    status = call("status")
    config = call("filtering/status")
    stats = call("stats")
    entries = []
    for rule in config.get("user_rules") or []:
        match = re.fullmatch(r"(@@)?\|\|([^\s]+)\^", rule)
        if match and domain_pattern.fullmatch(match[2]):
            entries.append({"domain": match[2], "action": "allow" if match[1] else "block"})
    return {
        "protection": status.get("protection_enabled"),
        "filtering": config.get("enabled"),
        "controls": {key: call(path + "/status").get("enabled") for key, path in controls.items()},
        "stats": {key: stats.get(key) for key in (
            "num_dns_queries", "num_blocked_filtering", "num_replaced_parental",
            "num_replaced_safebrowsing", "dns_queries", "blocked_filtering", "time_units")},
        "lists": [{"id": str(item["id"]), "name": item["name"], "enabled": item["enabled"],
                   "count": item.get("rules_count")} for item in config.get("filters") or []],
        "entries": entries,
    }


def activity(call):
    rows = call("querylog?limit=25").get("data") or []
    return [{"time": row.get("time"), "domain": (row.get("question") or {}).get("name"),
             "reason": row.get("reason")} for row in rows[:25]]


def change(call, kind, target, enabled):
    with writes:
        if kind in controls:
            path = controls[kind]
            if call(path + "/status").get("enabled") != enabled:
                call(path + ("/enable" if enabled else "/disable"), {})
            if call(path + "/status").get("enabled") == enabled:
                return
        elif kind == "list":
            def lookup():
                for item in call("filtering/status").get("filters") or []:
                    if str(item["id"]) == target:
                        return item
                raise Error(409, "Blocklist changed. Refresh and try again.")
            item = lookup()
            if item["enabled"] != enabled:
                call("filtering/set_url", {"url": item["url"], "whitelist": False,
                     "data": {"name": item["name"], "url": item["url"], "enabled": enabled}})
            if lookup()["enabled"] == enabled:
                return
        elif kind in ("allow", "block") and domain_pattern.fullmatch(target):
            before = rules(call("filtering/status"))
            block = "||" + target + "^"
            allow = "@@" + block
            rule = allow if kind == "allow" else block
            if enabled and (block if kind == "allow" else allow) in before:
                raise Error(409, "Remove the opposite rule for this domain first.")
            if (rule in before) == enabled:
                return
            after = before + [rule] if enabled else [x for x in before if x != rule]
            if rules(call("filtering/status")) != before:
                raise Error(409, "Rules changed. Refresh before editing.")
            call("filtering/set_rules", {"rules": after})
            if (rule in rules(call("filtering/status"))) == enabled:
                return
        else:
            raise Error(400, "Enter a domain such as example.org without a URL or path.")
        raise Error(502, "Change could not be verified. Refresh before retrying.")
