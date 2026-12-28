"""Application-side authorization. Treat every model response as untrusted."""
import json
import re
from http.client import HTTPConnection, HTTPException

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
    "adviser": ("Adviser", "Check the adviser container and its connection to the API."),
    "inference": ("Local AI", "Check the inference container and model startup. Local classification can still work."),
    "vpn_lab": ("WireGuard lab", "Check the VPN client and gateway containers for a fresh matching reply."),
}
ALIASES = {
    "server": "all", "services": "all", "server health": "all", "server status": "all",
    "database": "postgres", "postgresql": "postgres", "cache": "redis",
    "local ai": "inference", "ai": "inference", "qwen": "inference",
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


def adviser_health():
    conn = HTTPConnection("adviser", 8070, timeout=3)
    try:
        conn.request("GET", "/health")
        response = conn.getresponse()
        if response.status == 200:
            data = json.loads(response.read(1024))
            state = data.get("inference") if isinstance(data, dict) else None
            if state in ("ready", "disabled", "unavailable", "unreachable", "error"):
                return {"adviser": "ready", "inference": state}
    except (OSError, HTTPException, ValueError):
        pass
    finally:
        conn.close()
    return {"adviser": "unavailable", "inference": "unknown"}


def server_summary(checks):
    lines = []
    for service, state in checks.items():
        label, advice = SERVICES[service]
        if state in ("ready", "connected"):
            advice = ""
        elif service == "inference" and state == "unknown":
            advice = "The adviser could not verify model health. Check the adviser first."
        elif service == "inference" and state == "disabled":
            advice = "The configured provider uses local classification only."
        lines.append(f"{label} — {state}. {advice}".rstrip())
    return "\n".join(lines)


def adviser_request(path, payload, timeout):
    conn = HTTPConnection("adviser", 8070, timeout=timeout)
    try:
        conn.request("POST", path, json.dumps(payload), {"Content-Type":"application/json"})
        result = conn.getresponse()
        if result.status != 200:
            raise ValueError()
        return json.loads(result.read(24576))
    except (OSError, HTTPException, ValueError):
        return None
    finally:
        conn.close()


def run(proposal, readers, allowed=None):
    denied = {"decision":"Denied", "sources":[], "answer":
              "That action is unavailable. I made no changes."}
    if not isinstance(proposal, dict) or set(proposal) != {"topic","model"}:
        return denied
    topic = proposal["topic"]
    if not isinstance(topic,str) or topic not in READS:
        if topic == "unknown":
            return {"decision":"No tools used", "sources":[], "answer":
                    "I can check your home network or explain an alert. Try “Is everything working?” or “Any alerts?”"}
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

def plan(question):
    return adviser_request("/plan", {"question":question}, 10)


def explain(proposal, result, question):
    result["provider"] = "Local classifier"
    if result["decision"] == "Denied" or proposal.get("model") != "PrivateModel":
        return result
    facts = result["answer"] if result["decision"] == "Read only" else "No system readings available."
    response = adviser_request("/explain", {"question":question, "facts":facts}, 60)
    if isinstance(response, dict) and isinstance(response.get("text"), str) and response["text"].strip():
        result["explanation"] = response["text"][:1600]
        result["provider"] = "Qwen 2.5 · 1.5B · Local"
    else:
        result["provider"] = "Local classifier · AI unavailable"
    return result
