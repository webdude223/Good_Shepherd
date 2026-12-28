"""Owner controls for AdGuard parental filtering and delivery of verified changes."""
import os
import hashlib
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
from typing import Literal
from pydantic import BaseModel, Field, field_validator, model_validator
from psycopg.types.json import Jsonb
import guard
import activity

ZONE = ZoneInfo(os.getenv("DS_TIMEZONE", "America/Chicago"))


class Contact(BaseModel):
    name: str = Field(default="", max_length=80)
    email: str = Field(default="", max_length=254)
    phone: str = Field(default="", max_length=16)
    photo: str = Field(default="", max_length=40000, pattern=r"^(data:image/jpeg;base64,[A-Za-z0-9+/]+=*)?$")

    @field_validator("phone", mode="before")
    @classmethod
    def normalize_phone(cls, value):
        if not isinstance(value, str):
            return value
        number = re.sub(r"[\s().-]", "", value)
        if re.fullmatch(r"\d{10}", number, re.ASCII):
            return "+1" + number
        if re.fullmatch(r"1\d{10}", number, re.ASCII):
            return "+" + number
        return number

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
    # Accept existing larger lists for removal or updates to other preferences.
    people: list[Contact] = Field(max_length=12)
    selection: dict[Literal["timed","geo","hasPartner","notifyPartners"],bool] | None = None
    days: list[int] | None = Field(default=None,min_length=1,max_length=7)
    location: str | None = Field(default=None,max_length=250)
    lat: float | None = Field(default=None,ge=-90,le=90)
    lon: float | None = Field(default=None,ge=-180,le=180)
    password: str | None = Field(default=None,min_length=1,max_length=128,repr=False)


class Safeguards(BaseModel):
    timed: bool
    start: int = Field(ge=0,le=1439)
    end: int = Field(ge=0,le=1439)
    days: list[int] = Field(min_length=1,max_length=7)
    notify: bool
    location: str = Field(default="",max_length=250)
    lat: float | None = Field(default=None,ge=-90,le=90)
    lon: float | None = Field(default=None,ge=-180,le=180)
    partner: bool


def derive(password,salt):
    return hashlib.scrypt(password.encode(),salt=salt,n=2**17,r=8,p=1,maxmem=256*1024**2).hex()


def password_hash(password):
    salt=secrets.token_bytes(16)
    return salt.hex()+":"+derive(password,salt)


def initialize(db):
    db.execute("""CREATE TABLE IF NOT EXISTS protection (
        singleton BOOLEAN PRIMARY KEY CHECK(singleton), revision INT DEFAULT 1,
        start_min INT DEFAULT 600, end_min INT DEFAULT 1140, people JSONB DEFAULT '[]',
        challenge TEXT, stage INT, expiry TIMESTAMPTZ)""")
    db.execute("""ALTER TABLE protection ADD COLUMN IF NOT EXISTS options jsonb DEFAULT '{}',
                  ADD COLUMN IF NOT EXISTS partner_hash text,
                  ADD COLUMN IF NOT EXISTS pending_hash text,
                  ADD COLUMN IF NOT EXISTS preferences jsonb NOT NULL DEFAULT '{}',
                  ADD COLUMN IF NOT EXISTS domains jsonb NOT NULL DEFAULT '[]'""")
    db.execute("INSERT INTO protection(singleton) VALUES(TRUE) ON CONFLICT DO NOTHING")
    db.execute("""CREATE TABLE IF NOT EXISTS deliveries (
        id BIGSERIAL PRIMARY KEY, channel TEXT, recipient TEXT, enabled BOOLEAN,
        created TIMESTAMPTZ DEFAULT now(), due TIMESTAMPTZ DEFAULT now(), attempts INT DEFAULT 0)""")
    db.execute("ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS message TEXT")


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
    options = row["options"] or {}
    start,end=row["start_min"],row["end_min"]
    # An overnight window belongs to the day it starts.
    weekday=(now.weekday()-int(start>end and now.hour*60+now.minute<end))%7
    allowed=not options.get("timed",True) or (
        weekday in options.get("days",range(7)) and within(start,end,now))
    preferences=row["preferences"] or {k:options[k] for k in ("days","location","lat","lon") if k in options}
    return row, dict(preferences=preferences,password_ready=bool(row["pending_hash"]),options=options,partner=bool(row["partner_hash"]),domains=row["domains"],enabled=enabled, protection=status.get("protection_enabled"),
                     revision=row["revision"], start=row["start_min"], end=row["end_min"],
                     people=row["people"], zone=ZONE.key, channels=channels(),
                     waiting=db.execute("SELECT count(*) AS n FROM deliveries").fetchone()["n"],
                     allowed=allowed)


def configure(db, call, body):
    row, state = current(db,call)
    if row["revision"] != body.revision:
        raise guard.Error(409,"Settings changed. Refresh first.")
    if body.start == body.end:
        raise guard.Error(400,"Choose different start and end times.")
    people = [person.model_dump() for person in body.people]
    if len(people) > 5:
        remaining = state["people"].copy()
        for person in people:
            if person not in remaining:
                raise guard.Error(400,"Choose up to five accountability contacts.")
            remaining.remove(person)
    if state["enabled"] and (body.start != state["start"] or body.end != state["end"]
                             or people[:len(state["people"])] != state["people"]):
        raise guard.Error(409,"Time settings and existing contacts are locked while filtering is on.")
    for key in ("email","phone"):
        values = [p[key].casefold() for p in people if p[key]]
        if len(values) != len(set(values)):
            raise guard.Error(400,"This contact is already listed.")
    if any(x is not None for x in (body.days,body.location,body.password,body.selection)) and state["enabled"]:
        raise guard.Error(409,"Safeguards are locked while filtering is on.")
    preferences=dict(state["preferences"])
    if body.selection:
        preferences.update(body.selection)
    if body.days is not None:
        if not set(body.days).issubset(range(7)):
            raise guard.Error(400,"Choose valid weekdays.")
        preferences["days"]=sorted(set(body.days))
    if body.location is not None:
        if (body.lat is None)!=(body.lon is None):
            raise guard.Error(400,"Choose a complete location.")
        preferences.update(geo=bool(body.location.strip()),location=body.location.strip(),lat=body.lat,lon=body.lon)
    if body.password:
        if not body.password.strip():
            raise guard.Error(400,"Enter a word for your partner password.")
        preferences["hasPartner"]=True
        db.execute("UPDATE protection SET pending_hash=%s",(password_hash(body.password),))
    db.execute("UPDATE protection SET preferences=%s",(Jsonb(preferences),))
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
    options = row["options"] or {}
    if body.enabled:
        if state["protection"] is False:
            raise guard.Error(409,"Enable AdGuard protection first.")
        settings=body.safeguards
        if settings:
            if settings.start==settings.end or not set(settings.days).issubset(range(7)):
                raise guard.Error(400,"Choose a valid unlock window and weekdays.")
            if settings.notify and not state["people"]:
                raise guard.Error(400,"Add a partner first or turn off notifications.")
            options=settings.model_dump()
            secret=None
            if settings.partner:
                secret=row["pending_hash"]
                if not secret and body.password.strip():
                    secret=password_hash(body.password)
                if not secret:
                    raise guard.Error(400,"Set a partner password on the dashboard first.")
                db.execute("UPDATE protection SET pending_hash=NULL")
            db.execute("""UPDATE protection SET options=%s,start_min=%s,end_min=%s,partner_hash=%s""",
                       (Jsonb(options),settings.start,settings.end,secret))
        elif row["partner_hash"]:
            raise guard.Error(409,"Set up the partner password again before enabling.")
    elif row["partner_hash"]:
        salt,expected=row["partner_hash"].split(":")
        if not secrets.compare_digest(derive(body.password,bytes.fromhex(salt)),expected):
            raise guard.Error(403,"That partner password does not match.")
        db.execute("UPDATE protection SET partner_hash=NULL")
    guard.change(call,"adult","",body.enabled)
    db.execute("UPDATE protection SET challenge=NULL,revision=revision+1")
    if state["people"] and options.get("notify", True):
        # Snapshot names at confirmation time. Retries must not use a later profile.
        profile = db.execute("SELECT profile->>'name' AS name FROM household").fetchone()
        for person in state["people"]:
            text = notification_text(person.get("name"), profile["name"] if profile else None, body.enabled)
            for key in ("email", "phone"):
                if person[key]:
                    db.execute("INSERT INTO deliveries(channel,recipient,enabled,message) VALUES (%s,%s,%s,%s)",
                               (key, person[key], body.enabled, text))
    activity.log(db,"admin","Adult content filter turned " + ("on" if body.enabled else "off"))
    return {"verified":True}


def edit_domain(db,call,domain,remove):
    if not guard.domain_pattern.fullmatch(domain):
        raise guard.Error(400,"Enter a website address such as example.org.")
    row,state=current(db,call)
    if remove and state["enabled"]:
        raise guard.Error(409,"Turn off adult filtering before removing a site.")
    domains=set(row["domains"])
    if remove and domain not in domains:
        raise guard.Error(404,"This site is not on your list.")
    # Manage a separate rule type so a boundary sync or existing manual rule
    # can never accidentally remove or adopt this entry.
    rule="||"+domain+"^$important"
    with guard.writes:
        config=call("filtering/status")
        original=guard.rules(config)
        if not remove and (not config.get("enabled") or not state["protection"]):
            raise guard.Error(409,"Enable AdGuard protection and filtering before adding a site.")
        if domain not in domains and rule in original:
            raise guard.Error(409,"AdGuard already manages this exact rule.")
        if remove:
            domains.remove(domain)
            updated=[r for r in original if r!=rule]
        else:
            domains.add(domain)
            updated=original if rule in original else original+[rule]
        if updated!=original:
            if guard.rules(call("filtering/status"))!=original:
                raise guard.Error(409,"Rules changed. Refresh and retry.")
            call("filtering/set_rules",{"rules":updated})
            if guard.rules(call("filtering/status"))!=updated:
                raise guard.Error(502,"Review the rule in AdGuard before trying again.")
        db.execute("UPDATE protection SET domains=%s,revision=revision+1,challenge=NULL",(Jsonb(sorted(domains)),))
        activity.log(db,"admin","Updated the adult filter blocklist")


def notification_text(name, owner, enabled):
    name = " ".join((name or "").split())
    owner = " ".join((owner or "").split())
    greeting = f"Hi {name}" if name else "Hi"
    partner = f" {owner}" if owner and owner != "Owner" else ""
    action = "on" if enabled else "off"
    return (f"{greeting}, this is Good Shepherd. This is a notification that your accountability "
            f"partner{partner} has turned {action} their adult content filter.")


def send(row):
    text = row.get("message") or notification_text(None, None, row["enabled"])
    if row["channel"] == "email":
        message = EmailMessage()
        message["Subject"] = "Good Shepherd · Filter update"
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
