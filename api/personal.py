"""Private household preferences. Test contacts are separate from notification delivery."""
from pydantic import BaseModel, Field
from typing import Literal
from psycopg.types.json import Jsonb
import guard

GROUPS = {
    "Social media": ["tiktok.com","facebook.com","instagram.com","x.com","reddit.com","snapchat.com"],
    "YouTube": ["youtube.com","youtu.be","youtube-nocookie.com","googlevideo.com"],
    "Streaming": ["netflix.com","hulu.com","disneyplus.com","primevideo.com","max.com","peacocktv.com"],
    "Messaging": ["web.whatsapp.com","discord.com","messenger.com","web.telegram.org","slack.com"],
}


class Profile(BaseModel):
    name: str = Field(min_length=1,max_length=60,pattern=r"^\S.*")
    first: str = Field(default="", max_length=30)
    last: str = Field(default="", max_length=30)
    email: str = Field(default="",max_length=254)
    phone: str = Field(default="",max_length=32)
    address: str = Field(default="",max_length=250)
    network: str = Field(default="",max_length=64)
    lat: float | None = Field(default=None,ge=-90,le=90)
    lon: float | None = Field(default=None,ge=-180,le=180)
    avatar: int = Field(default=0,ge=0,le=16)
    photo: str = Field(default="",max_length=40000,pattern=r"^(data:image/jpeg;base64,[A-Za-z0-9+/]+=*)?$")
    plan: int = Field(default=0,ge=0,le=100000)


class Switches(BaseModel):
    revision: int
    override: Literal["normal","block","allow"]
    groups: list[str] = Field(max_length=4)
    custom: list[str] | None = Field(default=None,max_length=100)
    selected: dict[str,list[str]] | None = None


def initialize(db):
    db.execute("""CREATE TABLE IF NOT EXISTS household (
        singleton boolean PRIMARY KEY CHECK(singleton), profile jsonb, demo jsonb,
        active boolean NOT NULL DEFAULT TRUE, override text NOT NULL DEFAULT 'normal',
        groups jsonb NOT NULL DEFAULT '[]',revision int NOT NULL DEFAULT 1)""")
    db.execute("""ALTER TABLE household ADD COLUMN IF NOT EXISTS custom jsonb NOT NULL DEFAULT '[]', ADD COLUMN IF NOT EXISTS selected jsonb NOT NULL DEFAULT '{}'""")
    db.execute("""INSERT INTO household(singleton,profile,demo) VALUES(true,%s,'[]')
                  ON CONFLICT DO NOTHING""",(Jsonb(Profile(name="Owner").model_dump()),))


def settings(db):
    row = db.execute("SELECT * FROM household").fetchone()
    row["catalog"] = catalog(row["custom"])
    row["sites"] = db.execute("SELECT count(*) AS n FROM site_schedules").fetchone()["n"]
    return row


def set_protection(db,call,enabled):
    # Use the same serialization point as the parental toggle.
    db.execute("SELECT singleton FROM protection FOR UPDATE")
    with guard.writes:
        if not enabled and call("parental/status").get("enabled") is not False:
            raise guard.Error(409,"Turn off the adult filter through its own safeguards first.")
        if call("status").get("protection_enabled") is not enabled:
            call("protection",{"enabled":enabled,"duration":0})
        if call("status").get("protection_enabled") is not enabled:
            raise guard.Error(502,"AdGuard could not verify this change.")


def catalog(custom):
    return {**GROUPS,"Social media":GROUPS["Social media"]+custom}


def save_switches(db,body):
    custom=body.custom
    if custom is None:
        custom=db.execute("SELECT custom FROM household").fetchone()["custom"]
    if len(set(custom))!=len(custom) or any(not guard.domain_pattern.fullmatch(d) or d in GROUPS["Social media"] for d in custom):
        raise guard.Error(400,"Use a unique domain like example.org.")
    available=catalog(custom)
    if not set(body.groups).issubset(GROUPS):
        raise guard.Error(400,"Unknown group.")
    for group, sites in (body.selected or {}).items():
        if group not in GROUPS or len(sites) != len(set(sites)) or not set(sites).issubset(available[group]):
            raise guard.Error(400,"Choose sites from the listed group.")
    updated = db.execute("""UPDATE household SET override=%s, groups=%s,
                            selected=coalesce(%s, selected),custom=%s,revision=revision+1
                            WHERE revision=%s RETURNING revision""",
                         (body.override,Jsonb(body.groups),Jsonb(body.selected) if body.selected is not None else None,Jsonb(custom),body.revision)).fetchone()
    if not updated:
        raise guard.Error(409,"Settings changed. Refresh before editing.")


def traffic(db):
    return db.execute("""SELECT date_trunc('minute',a.happened) AS stamp, d.profile,
        sum((a.details->>'queries')::int) AS requests
        FROM activity a JOIN devices d ON d.id::text=a.details->>'device'
        WHERE a.category='device' AND a.happened > now()-interval '24 hours'
        GROUP BY 1,2 ORDER BY 1 DESC LIMIT 240""").fetchall()
