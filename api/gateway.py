"""Application-side authorization. Treat every model response as untrusted."""
import json
from http.client import HTTPConnection, HTTPException

READS = {
    "overview": ("dns", "traffic", "vpn"),
    "dns": ("dns",), "traffic": ("traffic",), "vpn": ("vpn",),
    "devices": ("devices",), "boundaries": ("boundaries",), "access": (),
}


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


def run(proposal, readers):
    denied = {"decision":"Denied", "sources":[], "answer":
              "That action is unavailable. I made no changes."}
    if not isinstance(proposal, dict) or set(proposal) != {"topic","model"}:
        return denied
    topic = proposal["topic"]
    if not isinstance(topic,str) or topic not in READS:
        if topic == "unknown":
            return {"decision":"No tools used", "sources":[], "answer":
                    "Try asking about DNS, devices, alerts, boundaries or the VPN test."}
        return denied
    result = {"decision":"Read only", "sources":list(READS[topic])}
    lines = []
    for source in READS[topic]:
        try:
            lines.append(readers[source]())
        except (OSError, KeyError, ValueError, TypeError, RuntimeError):
            lines.append(source.upper()+" status is unavailable.")
    result["answer"] = "\n\n".join(lines) or (
        "I can summarize DNS protection, recent activity, saved devices, boundaries and the VPN lab. "
        "You can review device renames and simulated schedules before saving.")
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
