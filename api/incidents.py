"""Store one interval per observed service outage, without request or device data."""
from datetime import datetime, timedelta, timezone


def initialize(db):
    db.execute("""CREATE TABLE IF NOT EXISTS service_incidents (
        id BIGSERIAL PRIMARY KEY,
        service TEXT NOT NULL,
        reason TEXT NOT NULL,
        detected_at TIMESTAMPTZ NOT NULL,
        recovered_at TIMESTAMPTZ,
        CHECK (recovered_at IS NULL OR recovered_at >= detected_at))""")
    db.execute("""CREATE UNIQUE INDEX IF NOT EXISTS service_open_incident
                  ON service_incidents(service) WHERE recovered_at IS NULL""")
    # Retire open incidents for removed services while retaining their history.
    db.execute("""UPDATE service_incidents SET recovered_at=greatest(now(), detected_at)
                  WHERE recovered_at IS NULL AND service IN ('inference','adviser')""")
    db.execute("""CREATE TABLE IF NOT EXISTS service_monitor (
        singleton BOOLEAN PRIMARY KEY CHECK (singleton),
        first_check TIMESTAMPTZ NOT NULL,
        last_check TIMESTAMPTZ NOT NULL)""")
    db.execute("""ALTER TABLE service_monitor ADD COLUMN IF NOT EXISTS
                  interval_seconds INTEGER NOT NULL DEFAULT 90 CHECK (interval_seconds IN (60,90,120)),
                  ADD COLUMN IF NOT EXISTS revision BIGINT NOT NULL DEFAULT 1""")


def record(db, readings, observed, retention_days):
    # Serialize samples and reject older observations after a retry or overlapping poll.
    accepted = db.execute("""INSERT INTO service_monitor(singleton,first_check,last_check) VALUES (TRUE, %s, %s)
        ON CONFLICT (singleton) DO UPDATE SET last_check = excluded.last_check
        WHERE service_monitor.last_check < excluded.last_check RETURNING last_check""",
        (observed, observed)).fetchone()
    if not accepted:
        return
    for service, state in readings.items():
        if state in ("unknown", "disabled"):
            continue
        if state in ("ready", "connected"):
            db.execute("""UPDATE service_incidents SET recovered_at = %s
                          WHERE service = %s AND recovered_at IS NULL""", (observed, service))
        else:
            db.execute("""INSERT INTO service_incidents (service, reason, detected_at)
                          VALUES (%s, %s, %s) ON CONFLICT DO NOTHING""",
                       (service, state, observed))
    db.execute("DELETE FROM service_incidents WHERE recovered_at < %s",
               (observed - timedelta(days=retention_days),))


def report(db, start):
    coverage = db.execute("SELECT first_check, last_check FROM service_monitor").fetchone()
    rows = db.execute("""SELECT id, service, reason, detected_at, recovered_at
                         FROM service_incidents
                         WHERE recovered_at IS NULL OR recovered_at >= %s
                         ORDER BY recovered_at IS NULL DESC, detected_at DESC, id DESC
                         LIMIT 101""", (start,)).fetchall()
    return {"since": start, "monitor": coverage, "incidents": rows[:100],
            "truncated": len(rows) > 100}


def summary(data, services):
    def stamp(value):
        return value.astimezone(timezone.utc).strftime("%b %d %H:%M UTC")

    coverage = data["monitor"]
    if not coverage:
        return "Waiting for the first service check."
    start = max(data["since"], coverage["first_check"])
    lines = [f"Service checks since {stamp(start)}. Last sample {stamp(coverage['last_check'])}."]
    if datetime.now(timezone.utc) - coverage["last_check"] > timedelta(minutes=4):
        lines.append("Monitoring data is stale. Check current server health.")
    if not data["incidents"]:
        lines.append("No outages recorded in this period.")
    for item in data["incidents"][:10]:
        label = services.get(item["service"], (item["service"],))[0]
        end = item["recovered_at"]
        outcome = "recovered " + stamp(end) if end else "no recovery recorded"
        lines.append(f"{label} — {item['reason']} at {stamp(item['detected_at'])}, {outcome}.")
    if len(data["incidents"]) > 10:
        lines.append("Showing 10 incidents, open ones first.")
    return "\n".join(lines)
