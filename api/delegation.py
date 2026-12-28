"""Durable owner approvals shared by the server console and the Val bridge."""
import hashlib
import os
import re
import secrets
from datetime import timedelta
from fastapi.encoders import jsonable_encoder
from psycopg.types.json import Jsonb
import activity
import guard
import dashboard_sessions


def authorize(request, role, *, key_only=False):
    if role == "owner" and not key_only and dashboard_sessions.valid(request):
        return
    key = os.getenv("DS_" + role.upper() + "_TOKEN", "")
    other = os.getenv("DS_VAL_TOKEN" if role == "owner" else "DS_OWNER_TOKEN", "")
    if (not re.fullmatch("[a-f0-9]{64}", key) or key in (other, os.getenv("DS_READ_TOKEN"))
            or not secrets.compare_digest(request.headers.get("authorization", "").encode(),
                                          ("Bearer " + key).encode())):
        raise guard.Error(401, "Valid " + role + " credential required.")


def initialize(db):
    db.execute("""CREATE TABLE IF NOT EXISTS delegations (
        id UUID PRIMARY KEY, actor TEXT NOT NULL, fingerprint TEXT NOT NULL,
        created TIMESTAMPTZ NOT NULL DEFAULT now(),
        expires TIMESTAMPTZ NOT NULL DEFAULT now() + interval '5 minutes',
        status TEXT NOT NULL, result JSONB NOT NULL, plan JSONB)""")


def prune(db, days):
    db.execute("""UPDATE delegations SET status='expired',plan=NULL,result='{}'
                  WHERE status='pending' AND expires<=now()""")
    db.execute("DELETE FROM delegations WHERE created < now() - %s", (timedelta(days=days),))


def receipt(row):
    if row["status"] == "pending" and row["expired"]:
        return {"id":row["id"], "status":"expired", "result":{}}
    return {key:row[key] for key in ("id","status","result","expires")}


def lookup(db, identifier, actor=None, lock=False):
    query = "SELECT *, expires<=clock_timestamp() AS expired FROM delegations WHERE id=%s"
    row = db.execute(query + (" FOR UPDATE" if lock else ""), (identifier,)).fetchone()
    if not row or (actor and actor != row["actor"]):
        raise guard.Error(404, "Request not found.")
    return row


def submit(db, actor, identifier, instruction, prepare):
    fingerprint = hashlib.sha256(instruction.encode()).hexdigest()
    # Reserve the ID before running any tools. Concurrent retries wait for the receipt.
    inserted = db.execute("""INSERT INTO delegations(id,actor,fingerprint,status,result)
        VALUES (%s,%s,%s,'processing','{}') ON CONFLICT DO NOTHING RETURNING id""",
        (identifier,actor,fingerprint)).fetchone()
    if not inserted:
        row = lookup(db,identifier,actor)
        if row["fingerprint"] != fingerprint:
            raise guard.Error(409, "Request ID already used for another instruction.")
        return receipt(row)
    result, plan = prepare()
    status = "pending" if plan else "denied" if result["decision"] == "Denied" else "completed"
    db.execute("""UPDATE delegations SET status=%s,result=%s,plan=%s,
                  expires=clock_timestamp()+interval '5 minutes' WHERE id=%s""",
               (status,Jsonb(jsonable_encoder(result)),Jsonb(jsonable_encoder(plan)) if plan else None,identifier))
    kind = plan["kind"] if plan else "investigation"
    activity.log(db,"admin",f"{actor} · {kind} · {status}", {"id":str(identifier)})
    return receipt(lookup(db,identifier))


def queue(db):
    return db.execute("""SELECT id,actor,created,expires,result->>'answer' AS preview
                         FROM delegations WHERE status='pending' AND expires>now()
                         ORDER BY created""").fetchall()


def decide(db, identifier, decision, execute):
    row = lookup(db, identifier, lock=True)
    if row["status"] != "pending" or row["expired"] or not row["plan"]:
        raise guard.Error(409, "Request expired or already reviewed.")
    status, answer = "cancelled", "Cancelled by owner."
    if decision == "approve":
        answer = execute(db, row["plan"])
        status = "executed"
    db.execute("""UPDATE delegations SET status=%s, result=%s, plan=NULL WHERE id=%s""",
               (status,Jsonb({"answer":answer}),identifier))
    activity.log(db,"admin",f"Owner · {row['actor']} {row['plan']['kind']} · {status}",
                 {"id":str(identifier)})
    return receipt(lookup(db,identifier))
