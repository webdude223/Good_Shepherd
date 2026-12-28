"""Profile policies for simulation only. Never contacts a resolver or device."""
import json
from datetime import datetime, timezone, timedelta


class Conflict(Exception):
    pass


def initialize(db):
    db.execute("""CREATE TABLE IF NOT EXISTS boundary_rules (
        profile TEXT NOT NULL, category TEXT NOT NULL, settings TEXT NOT NULL,
        revision TEXT NOT NULL, unlock_at TEXT, PRIMARY KEY(profile,category))""")
    db.execute("ALTER TABLE boundary_rules ADD COLUMN IF NOT EXISTS proposal TEXT")
    db.execute("""CREATE TABLE IF NOT EXISTS boundary_events (
        id BIGSERIAL PRIMARY KEY, happened TEXT NOT NULL, profile TEXT NOT NULL,
        category TEXT NOT NULL, action TEXT NOT NULL)""")


def read(db):
    rows = db.execute("SELECT * FROM boundary_rules ORDER BY profile,category").fetchall()
    return {"rules": [{**dict(row), "proposal": json.loads(row["proposal"]) if row["proposal"] else None, "settings": json.loads(row["settings"])} for row in rows],
            "events": db.execute("SELECT happened,profile,category,action FROM boundary_events ORDER BY id DESC LIMIT 20").fetchall(),
            "now": datetime.now(timezone.utc).isoformat()}


def transition(current, action, settings, now):
    if current and current["settings"]["cooldown"]:
        deadline = current.get("unlock_at")
        if action == "request" and not deadline:
            return current["settings"], (now + timedelta(minutes=current["settings"]["cooldown"])).isoformat()
        if action == "cancel" and deadline:
            return current["settings"], None
        if not deadline or now < datetime.fromisoformat(deadline):
            raise Conflict("Request a change and wait for the cooldown first.")
    if action == "save" and settings:
        return settings, None
    if action == "remove" and current:
        return None, None
    raise Conflict("This action is unavailable. Refresh the rules.")


def change(db, body):
    # Serialize the read/check/write sequence, including concurrent first saves.
    db.execute("LOCK TABLE boundary_rules IN SHARE ROW EXCLUSIVE MODE")
    key = (body.profile, body.category)
    where = " WHERE profile=%s AND category=%s"
    row = db.execute("SELECT * FROM boundary_rules" + where, key).fetchone()
    if (row["revision"] if row else None) != body.revision:
        raise Conflict("This rule changed. Refresh before editing.")
    if row:
        row["settings"] = json.loads(row["settings"])
    now = datetime.now(timezone.utc)
    proposed = body.settings.model_dump() if body.settings else None
    if row and row["proposal"] and body.action in ("save", "remove"):
        if json.loads(row["proposal"]) != {"action": body.action, "settings": proposed}:
            raise Conflict("Confirm the original request or cancel it before changing the rule.")
    settings, deadline = transition(row, body.action, proposed, now)
    proposal = json.dumps({"action":"save" if proposed else "remove", "settings":proposed}) if deadline and (proposed or body.removal) else None
    if settings is None:
        db.execute("DELETE FROM boundary_rules" + where, key)
    else:
        db.execute("""INSERT INTO boundary_rules (profile,category,settings,revision,unlock_at,proposal)
            VALUES (%s,%s,%s,%s,%s,%s) ON CONFLICT (profile,category) DO UPDATE SET
            settings=excluded.settings,revision=excluded.revision,unlock_at=excluded.unlock_at,proposal=excluded.proposal""",
            (*key, json.dumps(settings), now.isoformat(), deadline, proposal))
    db.execute("INSERT INTO boundary_events (happened,profile,category,action) VALUES (%s,%s,%s,%s)",
               (now.isoformat(), *key, body.action))
    db.execute("DELETE FROM boundary_events WHERE id IN (SELECT id FROM boundary_events ORDER BY id DESC OFFSET 20)")
    return read(db)
