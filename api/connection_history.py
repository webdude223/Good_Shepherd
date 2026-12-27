"""Private speed readings and connectivity checks, without browsing data."""
import socket
from datetime import datetime, timedelta, timezone


def initialize(db):
    db.execute("""ALTER TABLE household ADD COLUMN IF NOT EXISTS daily boolean DEFAULT false,
                  ADD COLUMN IF NOT EXISTS watch boolean DEFAULT false,
                  ADD COLUMN IF NOT EXISTS attempted timestamptz,
                  ADD COLUMN IF NOT EXISTS checked timestamptz""")
    db.execute("""CREATE TABLE IF NOT EXISTS speed_history (
        measured timestamptz PRIMARY KEY, down double precision, up double precision)""")
    db.execute("""CREATE TABLE IF NOT EXISTS connection_gaps (
        started timestamptz, source text, ended timestamptz, PRIMARY KEY (source,started))""")
    db.execute("""CREATE UNIQUE INDEX IF NOT EXISTS current_gap
                  ON connection_gaps(source) WHERE ended IS NULL""")


def save(db, result):
    db.execute("""INSERT INTO speed_history VALUES (%s,%s,%s) ON CONFLICT DO NOTHING""",
               (result["measured"], result["down"], result["up"]))


def reachable():
    for host in ("1.1.1.1", "8.8.8.8"):
        try:
            with socket.create_connection((host,443),timeout=3):
                return True
        except OSError:
            continue
    return False


def observe(db, now, watching, online, retention):
    previous = db.execute("SELECT last_check,interval_seconds FROM service_monitor").fetchone()
    if previous and now-previous["last_check"] > timedelta(seconds=previous["interval_seconds"]*2+30):
        db.execute("""INSERT INTO connection_gaps VALUES (%s,'Monitoring gap',%s)
                      ON CONFLICT DO NOTHING""",(previous["last_check"],now))
    if watching and db.execute("SELECT watch FROM household FOR UPDATE").fetchone()["watch"]:
        db.execute("UPDATE household SET checked=%s",(now,))
        if online:
            db.execute("UPDATE connection_gaps SET ended=%s WHERE ended IS NULL",(now,))
        else:
            db.execute("""INSERT INTO connection_gaps VALUES (%s,'Internet unreachable',NULL)
                          ON CONFLICT DO NOTHING""",(now,))
    db.execute("DELETE FROM connection_gaps WHERE ended < %s",(now-timedelta(days=retention),))


def history(db,days,retention):
    since = datetime.now(timezone.utc)-timedelta(days=days) if days else datetime.min.replace(tzinfo=timezone.utc)
    config = db.execute("SELECT daily,watch,checked FROM household").fetchone()
    readings = db.execute("""SELECT * FROM speed_history WHERE measured >= %s ORDER BY measured""",(since,)).fetchall()
    gaps = db.execute("""SELECT source,started,ended FROM connection_gaps WHERE ended IS NULL OR ended >= %s
        UNION ALL SELECT service,detected_at,recovered_at FROM service_incidents
        WHERE service IN ('api','redis','postgres','vpn_lab') AND (recovered_at IS NULL OR recovered_at >= %s)
        ORDER BY started DESC LIMIT 51""",(since,since)).fetchall()
    return dict(config, readings=readings, gaps=gaps[:50], truncated=len(gaps)>50, retention=retention)


def schedule(db,cache):
    if not cache.exists("lab:state"):
        return
    due = db.execute("""SELECT daily AND (attempted IS NULL OR attempted <= now()-interval '24 hours')
        AND NOT EXISTS (SELECT 1 FROM speed_history WHERE measured > now()-interval '24 hours') AS due
        FROM household FOR UPDATE""").fetchone()
    if not due["due"]:
        return
    with cache.lock("lab:submit",timeout=5,blocking_timeout=2):
        if cache.exists("lab:action","lab:busy"):
            return
        with cache.pipeline() as pipeline:
            pipeline.set("lab:busy","internet",ex=60)
            pipeline.set("lab:action","internet",ex=8)
            pipeline.execute()
        db.execute("UPDATE household SET attempted=now()")
