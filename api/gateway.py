"""Deterministic dashboard shortcuts and read permissions."""
import re

READS = {
    "overview": ("server", "dns", "traffic", "vpn"),
    "server": ("server",),
    "dns": ("dns",), "traffic": ("traffic",), "vpn": ("vpn",),
    "devices": ("devices",), "boundaries": ("boundaries",), "access": (),
}

DS_READS = frozenset({"server", "vpn", "devices", "boundaries", "incidents"})

SERVICES = {
    "api": ("API", "This request reached the server."),
    "postgres": ("PostgreSQL", "Check the postgres container. Saved inventory and rules may be unavailable."),
    "redis": ("Redis", "Check the redis container. The cache did not answer its ping."),
    "vpn_lab": ("WireGuard lab", "Check the VPN client and gateway containers for a fresh matching reply."),
}
ALIASES = {
    "server": "all", "services": "all", "server health": "all", "server status": "all",
    "database": "postgres", "postgresql": "postgres", "cache": "redis",
    "vpn": "vpn_lab", "vpn lab": "vpn_lab", "wireguard": "vpn_lab",
}


def diagnostic_target(question):
    text = " ".join(question.casefold().split()).rstrip("?.!")
    if text in ("server health", "server status"):
        return "all"
    match = re.fullmatch(r"(?:please )?(?:diagnose|investigate|check) (?:the )?(.+)", text)
    if match:
        name = match[1]
        return name if name in SERVICES else ALIASES.get(name)
    return None


def diagnose(target, checks, allowed):
    if allowed is not None and "server" not in allowed:
        return {"decision": "Denied", "sources": [], "answer": "Server access denied.",
                "provider": "Service checks"}
    readings = checks(target)
    return {"decision": "Read only", "sources": ["server"], "provider": "Service checks",
            "readings": readings, "answer": server_summary(readings)}


def history_period(question):
    text = " ".join(question.casefold().split()).rstrip("?.!")
    if text in ("what went down today", "any outages today", "service incidents today"):
        return "today"
    if text in ("service history", "recent outages", "service incidents", "recent service incidents",
                "what went down in the last 24 hours"):
        return "day"
    return None


def history_answer(read, summarize, allowed):
    if allowed is not None and "incidents" not in allowed:
        return {"decision": "Denied", "sources": [], "answer": "Service history access denied.",
                "provider": "Service history"}
    data = read()
    return {"decision": "Read only", "sources": ["incidents"], "provider": "Service history",
            "answer": summarize(data, SERVICES), "report": data}


def server_summary(checks):
    lines = []
    for service, state in checks.items():
        label, advice = SERVICES[service]
        if state in ("ready", "connected"):
            advice = ""
        lines.append(f"{label} — {state}. {advice}".rstrip())
    return "\n".join(lines)


def topic_for(question):
    text = " ".join(question.casefold().split()).rstrip("?.!")
    if re.search(r"\b(disable|enable|unblock|delete|remove|pause|restart|bypass|switch|add|reset|turn|set|update|disconnect|block)\b", text):
        return "change"
    for key, terms in {
        "overview": ("what needs attention", "overview", "network status", "summary"),
        "server": ("server", "services", "database", "redis"),
        "vpn": ("vpn", "wireguard", "tunnel"),
        "boundaries": ("boundaries", "rules", "schedules"),
        "devices": ("devices", "inventory", "profiles"),
        "traffic": ("alerts", "traffic", "queries", "requests"),
        "dns": ("dns", "filters", "protections", "adguard"),
        "access": ("what can you do", "permissions"),
    }.items():
        if any(re.search(r"\b" + term + r"\b", text) for term in terms):
            return key
    return "unknown"


def run(topic, readers, allowed=None):
    denied = {"decision":"Denied", "sources":[], "answer":
              "That action is unavailable. I made no changes."}
    if not isinstance(topic,str) or topic not in READS:
        if topic == "unknown":
            return {"decision":"No tools used", "sources":[], "answer":
                    "Unknown command. Try “Server health”, “Devices” or “VPN”."}
        return denied
    sources = READS[topic]
    if allowed is not None:
        if topic == "overview":
            sources = tuple(source for source in sources if source in allowed)
        elif not set(sources).issubset(allowed):
            return denied
    result = {"decision":"Read only", "sources":list(sources)}
    lines = []
    for source in sources:
        try:
            lines.append(readers[source]())
        except (OSError, KeyError, ValueError, TypeError, RuntimeError):
            lines.append(source.upper()+" status is unavailable.")
    result["answer"] = "\n\n".join(lines) or (
        "I can summarize server health, saved devices, boundaries and the VPN lab."
        + (" The dashboard also supports DNS investigations and proposals for device renames, profile changes "
           "and simulated schedules." if allowed is None else " This credential allows reads only."))
    return result


def dns(call, status):
    def state(value):
        return "on" if value is True else "off" if value is False else "unknown"
    return ("AdGuard protection is "+state(status.get("protection_enabled"))+
            ". Rule filtering is "+state(call("filtering/status").get("enabled"))+
            ". Adult content filtering is "+state(call("parental/status").get("enabled"))+
            ". Malware and phishing protection is "+state(call("safebrowsing/status").get("enabled"))+
            ". These settings apply only to DNS requests that reach AdGuard.")


def vpn(data):
    if data.get("state") == "connected":
        return (f"The WireGuard lab received {data['successes']} of {data['attempts']} replies. "
                f"The latest round trip took {data['ms']} ms. Only the two test containers use it. "
                "Your phone and Mac still use their usual routes.")
    return "The VPN lab has no fresh matching reply. Check the two test containers in the VPN tab."


def traffic(data):
    clients = data["clients"]
    total = sum(data["queries"])
    note = " Results may be incomplete." if data["capped"] or data["skipped"] else ""
    if not total:
        return ("No DNS requests were logged in the past 15 minutes. Devices may still use another resolver. "
                "This tells us nothing about how much internet traffic they generated." + note)
    unknown = sum(bool(c["address"] and not c["name"]) for c in clients)
    flagged = sum(c["threats"]>0 or c["last_minute"]>=60 or c["blocked"]>=10 for c in clients)
    return (f"In the last 15 minutes AdGuard logged {total} DNS requests and blocked {sum(data['blocked'])}. "
            f"Addresses outside inventory: {unknown}. Clients with bursts, repeated blocks or Safe Browsing flags: {flagged}. "
            + ("Open Monitor to review. A shared gateway may represent several devices." if flagged or unknown
               else "No alert thresholds reached in this sample.") + note)
