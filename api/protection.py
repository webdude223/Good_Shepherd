"""Owner controls for AdGuard parental filtering and delivery of verified changes."""
import os
import re
import ssl
import smtplib
import secrets
from datetime import datetime, timezone
from email.message import EmailMessage
from zoneinfo import ZoneInfo
from base64 import b64encode
from urllib.parse import urlencode
from http.client import HTTPSConnection
from pydantic import BaseModel, Field, model_validator
from psycopg.types.json import Jsonb
import guard
import activity

ZONE = ZoneInfo(os.getenv("DS_TIMEZONE", "America/Chicago"))


class Contact(BaseModel):
    name: str = Field(default="", max_length=80)
    email: str = Field(default="", max_length=254)
    phone: str = Field(default="", max_length=16)
    photo: str = Field(default="", max_length=40000, pattern=r"^(data:image/jpeg;base64,[A-Za-z0-9+/]+=*)?$")

    @model_validator(mode="after")
    def check(self):
        if not self.phone and not self.email:
            raise ValueError("Enter an email address or mobile number.")
        if self.email and not re.fullmatch(r"[A-Za-z0-9._+%-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", self.email):
            raise ValueError("Invalid email.")
        if self.phone and not re.fullmatch(r"\+[1-9][0-9]{7,14}", self.phone):
            raise ValueError("Use international phone format.")
        return self


class Settings(BaseModel):
    revision: int
    start: int = Field(ge=0,le=1439)
    end: int = Field(ge=0,le=1439)
    people: list[Contact] = Field(max_length=12)


def initialize(db):
    db.execute("""CREATE TABLE IF NOT EXISTS protection (
        singleton BOOLEAN PRIMARY KEY CHECK(singleton), revision INT DEFAULT 1,
        start_min INT DEFAULT 600, end_min INT DEFAULT 1140, people JSONB DEFAULT '[]',
        challenge TEXT, stage INT, expiry TIMESTAMPTZ)""")
    db.execute("INSERT INTO protection(singleton) VALUES(TRUE) ON CONFLICT DO NOTHING")
    db.execute("""CREATE TABLE IF NOT EXISTS deliveries (
        id BIGSERIAL PRIMARY KEY, channel TEXT, recipient TEXT, enabled BOOLEAN,
        created TIMESTAMPTZ DEFAULT now(), due TIMESTAMPTZ DEFAULT now(), attempts INT DEFAULT 0)""")


def channels():
    return {"email":all(os.getenv("DS_SMTP_"+key) for key in ("HOST","USER","PASSWORD","FROM")),
            "phone":all(os.getenv("DS_SMS_"+key) for key in ("SID","TOKEN","FROM"))}


def within(start, end, now):
    minute = now.hour * 60 + now.minute
    return start <= minute < end if start < end else minute >= start or minute < end


def current(db, call):
    row = db.execute("SELECT * FROM protection FOR UPDATE").fetchone()
    status = call("status")
    enabled = call("parental/status").get("enabled")
    if type(enabled) is not bool:
        raise guard.Error(502,"AdGuard could not verify the filter.")
    now = datetime.now(ZONE)
    return row, dict(enabled=enabled, protection=status.get("protection_enabled"),
                     revision=row["revision"], start=row["start_min"], end=row["end_min"],
                     people=row["people"], zone=ZONE.key, channels=channels(),
                     waiting=db.execute("SELECT count(*) AS n FROM deliveries").fetchone()["n"],
                     allowed=within(row["start_min"],row["end_min"],now))


def configure(db, call, body):
    row, state = current(db,call)
    if row["revision"] != body.revision:
        raise guard.Error(409,"Settings changed. Refresh first.")
    if body.start == body.end:
        raise guard.Error(400,"Choose different start and end times.")
    people = [person.model_dump() for person in body.people]
    if state["enabled"] and (body.start != state["start"] or body.end != state["end"]
                             or people[:len(state["people"])] != state["people"]):
        raise guard.Error(409,"Time settings and existing contacts are locked while filtering is on.")
    for key in ("email","phone"):
        values = [p[key].casefold() for p in people if p[key]]
        if len(values) != len(set(values)):
            raise guard.Error(400,"This contact is already listed.")
    db.execute("""UPDATE protection SET start_min=%s,end_min=%s,people=%s,
                  revision=revision+1,challenge=NULL""",(body.start,body.end,Jsonb(people)))
    activity.log(db,"admin","Updated adult filter settings")


def change(db, call, body):
    row, state = current(db,call)
    if body.revision != row["revision"] or state["enabled"] == body.enabled:
        raise guard.Error(409,"Filter state changed. Refresh first.")
    if not body.enabled and not state["allowed"]:
        raise guard.Error(403,"The unlock window is closed.")
    if body.step:
        if (not row["challenge"] or row["stage"] != (body.step if body.enabled else -body.step) or
                row["expiry"] <= datetime.now(timezone.utc) or
                not secrets.compare_digest(row["challenge"],body.challenge)):
            raise guard.Error(409,"Confirmation expired. Start again.")
    if body.step < (1 if body.enabled else 2):
        challenge = secrets.token_urlsafe(32)
        db.execute("""UPDATE protection SET challenge=%s,stage=%s,
                      expiry=now()+interval '2 minutes'""",(challenge,(body.step+1) if body.enabled else -(body.step+1)))
        return {"challenge":challenge}
    guard.change(call,"adult","",body.enabled)
    db.execute("UPDATE protection SET challenge=NULL,revision=revision+1")
    for person in state["people"]:
        for key in ("email","phone"):
            if person[key]:
                db.execute("INSERT INTO deliveries(channel,recipient,enabled) VALUES (%s,%s,%s)",
                           (key,person[key],body.enabled))
    activity.log(db,"admin","Adult content filter turned " + ("on" if body.enabled else "off"))
    return {"verified":True}


def send(row):
    text = "Digital Sovereignty: Adult content filtering was turned " + ("on." if row["enabled"] else "off.")
    if row["channel"] == "email":
        message = EmailMessage()
        message["Subject"] = "Digital Sovereignty · Filter update"
        message["From"] = os.environ["DS_SMTP_FROM"]
        message["To"] = row["recipient"]
        message.set_content(text)
        with smtplib.SMTP_SSL(os.environ["DS_SMTP_HOST"],465,timeout=10,context=ssl.create_default_context()) as smtp:
            smtp.login(os.environ["DS_SMTP_USER"],os.environ["DS_SMTP_PASSWORD"])
            smtp.send_message(message)
    else:
        sid = os.environ["DS_SMS_SID"]
        auth = b64encode((sid+":"+os.environ["DS_SMS_TOKEN"]).encode()).decode()
        conn = HTTPSConnection("api.twilio.com",timeout=10)
        try:
            payload = urlencode({"To":row["recipient"],"From":os.environ["DS_SMS_FROM"],"Body":text})
            conn.request("POST",f"/2010-04-01/Accounts/{sid}/Messages.json",payload,
                         {"Authorization":"Basic "+auth,"Content-Type":"application/x-www-form-urlencoded"})
            if conn.getresponse().status != 201:
                raise ValueError("SMS rejected")
        finally:
            conn.close()


def deliver(database):
    available = [key for key,ready in channels().items() if ready]
    with database() as db:
        db.execute("DELETE FROM deliveries WHERE created < now()-interval '24 hours'")
        if not available:
            return False
        row = db.execute("""SELECT * FROM deliveries WHERE channel=ANY(%s) AND due<=now()
                            ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED""",(available,)).fetchone()
        if not row:
            return False
        try:
            send(row)
        except Exception:
            db.execute("""UPDATE deliveries SET attempts=attempts+1,due=now()+interval '5 minutes'
                          WHERE id=%s""",(row["id"],))
            if not row["attempts"]:
                activity.log(db,"alert","Accountability delivery failed · retrying",alert="delivery")
        else:
            db.execute("DELETE FROM deliveries WHERE id=%s",(row["id"],))
            activity.log(db,"admin","Accountability notification accepted by "+row["channel"]+" provider")
        return True
