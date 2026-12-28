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
    entries = editable_rules(split_managed(rules(config))[0])
    return {
        "protection": status.get("protection_enabled"),
        "filtering": config.get("enabled"),
        "controls": {key: call(path + "/status").get("enabled") for key, path in controls.items()},
        "stats": {key: stats.get(key) for key in (
            "num_dns_queries", "num_blocked_filtering", "num_replaced_parental",
            "num_replaced_safebrowsing", "dns_queries", "blocked_filtering", "time_units",
            "replaced_parental", "replaced_safebrowsing", "top_queried_domains", "top_blocked_domains")},
        "lists": [{"id": str(item["id"]), "name": item["name"], "enabled": item["enabled"],
                   "count": item.get("rules_count")} for item in config.get("filters") or []],
        "entries": list(entries),
    }


def activity(call):
    rows = call("querylog?limit=25").get("data") or []
    return [{"time": row.get("time"), "domain": (row.get("question") or {}).get("name"),
             "reason": row.get("reason")} for row in rows[:25]]


def editable_rules(items):
    for line in items:
        match = re.fullmatch(r"(@@)?\|\|([^\s]+)\^", line)
        if match and domain_pattern.fullmatch(match[2]):
            yield {"domain": match[2], "action": "allow" if match[1] else "block"}


def overlaps(a, b):
    return a == b or a.endswith("." + b) or b.endswith("." + a)


def rule_change(call, kind, target, enabled, protected, preview):
    target = target.strip().lower()
    if target.endswith("."):
        target = target[:-1]
    if not domain_pattern.fullmatch(target):
        raise Error(400, "Enter a domain such as example.org without a URL or path.")
    config = call("filtering/status")
    before = rules(config)
    ordinary, managed = split_managed(before)
    rule = ("@@" if kind == "allow" else "") + "||" + target + "^"
    if enabled:
        if kind == "allow":
            locked = "This site stays blocked. An exception could override the adult filter."
            if not isinstance(protected, (list, tuple)) or any(
                    not isinstance(d, str) or not domain_pattern.fullmatch(d) or overlaps(target, d)
                    for d in protected):
                raise Error(409, locked)
            for line in before:
                match = re.fullmatch(r"\|\|(.+)\^\$important", line.strip().lower())
                if match and overlaps(target, match[1]):
                    raise Error(409, locked)
            # AdGuard resolves allow rules before dynamic parental checks. A
            # single hostname check cannot guarantee the safety of every subdomain.
            if call("parental/status").get("enabled") is not False:
                raise Error(409, locked)
        for entry in editable_rules(before):
            if overlaps(entry["domain"], target):
                if kind != entry["action"]:
                    raise Error(409, "An opposite rule covers " + entry["domain"] + ". Review it first.")
                if entry["domain"] != target or preview or rule in managed:
                    raise Error(409, "A rule already covers part or all of this address: " + entry["domain"])
                return
    elif rule not in ordinary:
        if rule in managed:
            raise Error(409, "Manage this website in Internet Boundaries.")
        return
    if preview:
        return {"domain": target, "action": kind, "subdomains": True,
                "active": config.get("enabled") is True and call("status").get("protection_enabled") is True}
    after = before + [rule] if enabled else before.copy()
    if not enabled:
        # Remove only the ordinary rule, even if a boundary has the same text.
        idx = next(i for i, item in enumerate(before) if item == rule and
                   (not managed or not before.index(BEGIN) < i < before.index(END)))
        after.pop(idx)
    if rules(call("filtering/status")) != before:
        raise Error(409, "Rules changed. Refresh before editing.")
    call("filtering/set_rules", {"rules": after})
    if rules(call("filtering/status")) != after:
        raise Error(502, "Change could not be verified. Refresh before retrying.")


def change(call, kind, target, enabled, protected=(), preview=False):
    with writes:
        if kind in ("allow", "block"):
            return rule_change(call, kind, target, enabled, protected, preview)
        if preview:
            raise Error(400, "Only website rules can be previewed.")
        if kind == "adult" and enabled:
            config = call("filtering/status")
            if (any(line.strip().startswith("@@") for line in rules(config)) or
                    any(item.get("enabled") for item in config.get("whitelist_filters") or [])):
                raise Error(409, "Remove Always allow rules and turn off AdGuard allowlists before enabling the adult filter.")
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
        else:
            raise Error(400, "Enter a domain such as example.org without a URL or path.")
        raise Error(502, "Change could not be verified. Refresh before retrying.")


BEGIN = "! Good Shepherd managed blocks begin"
END = "! Good Shepherd managed blocks end"


def split_managed(items):
    if BEGIN not in items and END not in items:
        return items, []
    if items.count(BEGIN) != 1 or items.count(END) != 1 or items.index(END) < items.index(BEGIN):
        raise Error(409, "Check the Good Shepherd section in AdGuard’s custom rules.")
    start, end = items.index(BEGIN), items.index(END)
    managed = items[start+1:end]
    if any(not (line.startswith("||") and line.endswith("^") and domain_pattern.fullmatch(line[2:-1]))
           for line in managed):
        raise Error(409, "Move custom rules outside the Good Shepherd section first.")
    return items[:start]+items[end+1:], managed


def sync_blocks(call, domains, apply=False):
    with writes:
        status = call("status")
        config = call("filtering/status")
        original = rules(config)
        other, managed = split_managed(original)
        desired = ["||"+domain+"^" for domain in sorted(set(domains))]
        if any(not domain_pattern.fullmatch(domain) for domain in domains):
            raise Error(400, "Invalid website in boundary list.")
        available = status.get("protection_enabled") is True and config.get("enabled") is True
        if apply and desired and not available:
            raise Error(409, "Enable AdGuard protection and rule filtering before applying blocks.")
        if apply and desired != managed:
            if rules(call("filtering/status")) != original:
                raise Error(409,"Rules changed. Refresh before applying.")
            after = other + ([BEGIN,*desired,END] if desired else [])
            call("filtering/set_rules",{"rules":after})
            if rules(call("filtering/status")) != after:
                raise Error(502,"Check the saved rules in AdGuard before trying again.")
            managed = desired
        return {"active":[rule[2:-1] for rule in managed],"count":len(managed),"planned":len(desired),"matches":managed==desired,"available":available}
