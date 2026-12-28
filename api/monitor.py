"""Compute a short-lived DNS summary. Never persist query records."""
from datetime import datetime, timezone
from ipaddress import ip_address

LIMIT = 500
BLOCKS = {"FilteredBlackList", "FilteredSafeBrowsing", "FilteredParental",
          "FilteredBlockedService", "FilteredInvalid"}


def address(value):
    try:
        return str(ip_address(str(value)))
    except ValueError:
        return None


def summarize(rows, devices, now=None):
    now = now or datetime.now(timezone.utc)
    names = {address(d["address"]): d["name"] for d in devices}
    clients = {}
    buckets = [0] * 15
    blocked = [0] * 15
    skipped = 0
    for row in rows[:LIMIT]:
        try:
            stamp = datetime.fromisoformat(row["time"].replace("Z", "+00:00"))
            age = (now - stamp).total_seconds()
        except (KeyError, ValueError, TypeError, AttributeError):
            skipped += 1
            continue
        if age < 0 or age >= 900:
            continue
        ip = address(row.get("client"))
        client = clients.setdefault(ip, dict(address=ip, name=names.get(ip) if ip else None,
            minutes=[0]*15, denied=[0]*15, queries=0, blocked=0, threats=0, last_minute=0, last_seen=0))
        slot = 14 - int(age // 60)
        reason = row.get("reason")
        hit = reason in BLOCKS
        client["minutes"][slot] += 1
        client["denied"][slot] += hit
        buckets[slot] += 1
        blocked[slot] += hit
        client["queries"] += 1
        client["blocked"] += hit
        client["threats"] += reason == "FilteredSafeBrowsing"
        client["last_minute"] += age < 60
        client["last_seen"] = max(client["last_seen"], int(stamp.timestamp()))
    return dict(limit=LIMIT, sampled=now.isoformat(), queries=buckets, blocked=blocked, capped=len(rows) >= LIMIT, skipped=skipped,
                clients=sorted(clients.values(), key=lambda c: -c["queries"]))


def collect(call, devices):
    rows = call("querylog?limit=500").get("data") or []
    return summarize(rows, devices)
