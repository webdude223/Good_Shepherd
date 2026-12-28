"""Local, bounded history. Never store DNS names, raw queries or client addresses."""
from datetime import datetime, timedelta, timezone
from psycopg.types.json import Jsonb


def initialize(db):
    db.execute("""CREATE TABLE IF NOT EXISTS device_seen(
        device UUID PRIMARY KEY REFERENCES devices(id) ON DELETE CASCADE,
        last_seen TIMESTAMPTZ NOT NULL)""")
    db.execute("""CREATE TABLE IF NOT EXISTS shepherd_settings (
        singleton BOOLEAN PRIMARY KEY CHECK(singleton), burst INT DEFAULT 60,
        blocks INT DEFAULT 10, unknown BOOLEAN DEFAULT TRUE)""")
    db.execute("""ALTER TABLE shepherd_settings ADD COLUMN IF NOT EXISTS volume BOOLEAN NOT NULL DEFAULT TRUE,
        ADD COLUMN IF NOT EXISTS repeated BOOLEAN NOT NULL DEFAULT TRUE""")
    db.execute("INSERT INTO shepherd_settings(singleton) VALUES(TRUE) ON CONFLICT DO NOTHING")
    db.execute("""CREATE TABLE IF NOT EXISTS site_schedules(
        host TEXT PRIMARY KEY, start INT NOT NULL, finish INT NOT NULL)""")
    db.execute("ALTER TABLE site_schedules ADD COLUMN IF NOT EXISTS allowance INT CHECK(allowance BETWEEN 1 AND 1440)")
    db.execute("""CREATE TABLE IF NOT EXISTS activity (
        id BIGSERIAL PRIMARY KEY, happened TIMESTAMPTZ DEFAULT now() NOT NULL,
        category TEXT NOT NULL, message TEXT NOT NULL, details JSONB NOT NULL,
        alert_key TEXT, acknowledged TIMESTAMPTZ, resolved TIMESTAMPTZ)""")
    db.execute("CREATE INDEX IF NOT EXISTS activity_time ON activity(happened DESC)")
    db.execute("""CREATE UNIQUE INDEX IF NOT EXISTS active_alert ON activity(alert_key)
                  WHERE alert_key IS NOT NULL AND resolved IS NULL""")
    db.execute("""ALTER TABLE service_incidents ADD COLUMN IF NOT EXISTS acknowledged TIMESTAMPTZ,
                  ADD COLUMN IF NOT EXISTS resolved TIMESTAMPTZ""")


def log(db, category, message, details=None, alert=None):
    db.execute("""INSERT INTO activity(category,message,details,alert_key)
                  VALUES (%s,%s,%s,%s) ON CONFLICT DO NOTHING""",
               (category, message, Jsonb(details or {}), alert))


def network(db, sample, devices, protection):
    # Serialize overlapping refreshes. Counts describe a window, so never sum them.
    db.execute("SELECT pg_advisory_xact_lock(81327)")
    if db.execute("""SELECT 1 FROM activity WHERE category='network'
                     AND happened > now() - interval '1 minute' LIMIT 1""").fetchone():
        return
    clients = sample["clients"]
    counts = dict(queries=sum(sample["queries"]), blocked=sum(sample["blocked"]),
                  clients=len(clients), partial=bool(sample["skipped"] or sample["capped"]),
                  protection=protection)
    log(db, "network", f"{counts['queries']} DNS requests, {counts['blocked']} blocked in 15 minutes", counts)
    saved = {d["address"]: str(d["id"]) for d in devices}
    for client in clients:
        device = saved.get(client["address"])
        if device:
            db.execute("""INSERT INTO device_seen VALUES (%s,to_timestamp(%s))
                          ON CONFLICT(device) DO UPDATE SET last_seen=greatest(device_seen.last_seen,excluded.last_seen)""",
                       (device,client["last_seen"]))
            log(db, "device", f"Saved device {device[:8]} · {client['queries']} DNS requests",
                dict(device=device, queries=client["queries"], blocked=client["blocked"]))
    limits = db.execute("SELECT * FROM shepherd_settings").fetchone()
    for kind, title, test in (
        ("threat", "Safe Browsing flags", lambda c: c["threats"] > 0),
        ("burst", "High DNS activity", lambda c: limits["volume"] and c["last_minute"] >= limits["burst"]),
        ("blocks", "Repeated DNS blocks", lambda c: limits["repeated"] and c["blocked"] >= limits["blocks"]),
        ("unknown", "Address outside inventory", lambda c: limits["unknown"] and c["address"] and not c["name"]),
    ):
        total = sum(1 for c in clients if test(c))
        if total:
            log(db, "alert", f"{title} · {total} client(s)", {"clients": total}, kind)


def latest_network(db):
    return db.execute("""SELECT happened,details FROM activity WHERE category='network'
                         ORDER BY id DESC LIMIT 1""").fetchone()


def alerts(db):
    return db.execute("""SELECT 'network' AS kind,id,message,happened,acknowledged
        FROM activity WHERE alert_key IS NOT NULL AND resolved IS NULL
        UNION ALL SELECT 'service',id,service || ' · ' || reason,detected_at,acknowledged
        FROM service_incidents WHERE recovered_at IS NULL AND resolved IS NULL
        ORDER BY happened DESC""").fetchall()


def review(db, kind, identifier, decision):
    table = "service_incidents" if kind == "service" else "activity"
    condition = "recovered_at IS NULL" if kind == "service" else "alert_key IS NOT NULL"
    field = "acknowledged" if decision == "acknowledge" else "resolved"
    row = db.execute(f"""UPDATE {table} SET {field}=now() WHERE id=%s AND {condition}
                        AND resolved IS NULL AND {field} IS NULL RETURNING id""", (identifier,)).fetchone()
    if row:
        log(db, "admin", f"{kind} alert {identifier} · {decision}")
    return bool(row)


def report(db, day, search="", offset=0):
    start = datetime.combine(day, datetime.min.time(), timezone.utc)
    end = start + timedelta(days=1)
    data = db.execute("""WITH events AS (
        SELECT happened,category,message FROM activity WHERE happened >= %s AND happened < %s
        UNION ALL SELECT detected_at,'server',service || ' · ' || reason FROM service_incidents
            WHERE detected_at >= %s AND detected_at < %s
        UNION ALL SELECT recovered_at,'server',service || ' recovered' FROM service_incidents
            WHERE recovered_at >= %s AND recovered_at < %s),
        filtered AS (SELECT * FROM events WHERE strpos(lower(category || ' ' || message),lower(%s)) > 0),
        totals AS (SELECT category,count(*) AS n FROM filtered GROUP BY category),
        page AS (SELECT * FROM filtered ORDER BY happened DESC, category, message LIMIT 50 OFFSET %s)
        SELECT (SELECT jsonb_object_agg(category,n) FROM totals) AS counts,
               (SELECT jsonb_agg(page ORDER BY happened DESC,category,message) FROM page) AS events""",
        (start,end,start,end,start,end,search,offset)).fetchone()
    counts = data["counts"] or {}
    total = sum(counts.values())
    names = {"server":"service events","alert":"network alerts","device":"device samples",
             "network":"DNS samples","admin":"administrative events"}
    summary = [f"{day} UTC · {total} matching events"]
    summary.extend(f"{counts[key]} {name}" for key,name in names.items() if key in counts)
    return {"date":day, "events":data["events"] or [], "more":total > offset + 50,
            "total":total, "counts":counts, "summary":" · ".join(summary)}


def prune(db, days):
    db.execute("""DELETE FROM activity WHERE COALESCE(resolved,happened) < now() - %s
                  AND (alert_key IS NULL OR resolved IS NOT NULL)""", (timedelta(days=days),))
