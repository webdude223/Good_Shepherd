"""Local topic selection and optional explanations of authorized summaries."""
import json
import math
import re
from collections import Counter
from http.client import HTTPConnection, HTTPException
from os import getenv

EXAMPLES = {
    "server": ["server health", "server status", "services", "containers", "database",
               "postgres", "redis", "inference", "adviser", "is the local AI running",
               "diagnose service problems", "what is running", "is the server healthy"],
    "overview": ["network status", "what needs attention", "how is everything", "give me a briefing", "summary health report", "are we protected"],
    "dns": ["dns", "adguard protection", "filters", "adult content porn blocker", "ads", "malware phishing", "are filters on", "which protections are enabled", "what is blocked"],
    "vpn": ["vpn", "wireguard", "is the tunnel working", "encrypted connection", "round trip latency", "does my phone use the vpn"],
    "traffic": ["traffic", "how many requests", "queries", "activity", "suspicious spikes", "any alerts", "unusual activity", "unknown clients", "recent blocks", "why no dns traffic"],
    "devices": ["inventory", "devices", "profiles", "who is connected", "what is on my wifi", "how many devices are saved", "how many guests"],
    "boundaries": ["boundaries", "schedules", "cooldowns", "restrictions", "time limits", "social media rules", "saved rules", "which rules are enforced"],
    "access": ["what can you do", "permissions", "action gateway", "what can you change", "access", "privacy"],
}
STOP = set("a an the is are it my our do does me you can please of and in on i to for any how what about tell much many give which have has we there this".split())


def tokens(text):
    return set(re.findall(r"[a-z0-9]+", text.lower())) - STOP


class Local:
    # Nearest-example classification with inverse document frequency weights.
    def __init__(self):
        self.samples = [(topic, tokens(s)) for topic, phrases in EXAMPLES.items() for s in phrases]
        counts = Counter(word for _, words in self.samples for word in words)
        self.weights = {word: math.log(1 + len(self.samples)/n)**2 for word,n in counts.items()}

    def predict(self, question):
        if re.search(r"\b(disable|enable|unblock|delete|remove|pause|restart|bypass|switch|add|reset|turn|set|update|disconnect|block)\b", question, re.I):
            return "change"
        if re.fullmatch(r"what can you do[?.! ]*", question.strip(), re.I):
            return "access"
        words = tokens(question)
        def weight(items):
            return sum(self.weights.get(t, 5) for t in items) or 0
        def similarity(example):
            return weight(words & example) / math.sqrt(weight(words)*weight(example) or 1)
        score, topic = max((similarity(sample), topic) for topic, sample in self.samples)
        return topic if score >= 0.43 else "unknown"

    def health(self):
        return {"inference": "disabled"}


class PrivateModel(Local):
    """Route locally first. Model output is display-only and never an action."""
    def health(self):
        conn = HTTPConnection("inference", 8080, timeout=2)
        try:
            conn.request("GET", "/health")
            status = conn.getresponse().status
            state = {200: "ready", 503: "unavailable"}.get(status, "error")
        except (OSError, HTTPException):
            state = "unreachable"
        finally:
            conn.close()
        return {"inference": state}

    def explain(self, question, facts):
        instruction = (
            "You are a read-only personal server adviser. Answer in 1-3 short plain English sentences. "
            "Use only the supplied observations for claims about this system. Never claim to act. "
            "If data is missing, say so. No commands or invented numbers. "
            "The VPN is a test between two containers only. Scheduled boundaries are simulations. "
            "For general questions explain server and networking concepts.")
        body = {"model": getenv("MODEL_NAME"), "temperature": 0, "max_tokens": 112,
                "messages": [{"role": "system", "content": instruction},
                             {"role": "user", "content": "Observations: " + facts + "\nQuestion: " + question}]}
        conn = HTTPConnection("inference", 8080, timeout=55)
        try:
            conn.request("POST", "/v1/chat/completions", json.dumps(body), {"Content-Type":"application/json"})
            result = conn.getresponse()
            if result.status != 200:
                raise ValueError()
            answer = json.loads(result.read(16384))["choices"][0]["message"]["content"].strip()
            if not answer:
                raise ValueError()
            return answer[:1600]
        finally:
            conn.close()


def configured():
    name = getenv("ADVISER_PROVIDER", "local")
    if name == "local":
        return Local()
    if name == "private" and getenv("MODEL_NAME"):
        return PrivateModel()
    raise ValueError("Unknown or incomplete local model configuration")
