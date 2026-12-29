import asyncio
import logging
import os
from collections import deque
from datetime import date, datetime, timedelta, timezone
import re
import secrets
import gateway
import cradle
import cradle_host
import agent_summon
import incidents
import activity
import delegation
import dashboard_sessions
import resources
import protection
import personal
import connection_history as history
import json
from psycopg.types.json import Jsonb
import tunnel
from pathlib import Path
from fastapi import FastAPI, Query, Request, Response
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, StrictBool, Field
from starlette.middleware.trustedhost import TrustedHostMiddleware
import guard
import inventory
import boundaries
import monitor
import actions

pending = actions.Pending()
from psycopg.rows import dict_row
from typing import Literal, Optional
from uuid import UUID
from contextlib import asynccontextmanager

import psycopg
import redis

RETENTION_DAYS = int(os.getenv("DS_RETENTION_DAYS", "30"))
if not 1 <= RETENTION_DAYS <= 3650:
    raise ValueError("DS_RETENTION_DAYS must be between 1 and 3650.")

def database():
    return psycopg.connect(host="postgres", dbname="sovereignty", user="postgres",
                           connect_timeout=3, row_factory=dict_row)


@asynccontextmanager
async def lifespan(app):
    with database() as db:
        agent_summon.initialize(db)
        inventory.initialize(db)
        boundaries.initialize(db)
        incidents.initialize(db)
        activity.initialize(db)
        delegation.initialize(db)
        protection.initialize(db)
        personal.initialize(db)
        history.initialize(db)
        try:
            cached = cache.get("lab:internet")
            if cached:
                history.save(db,json.loads(cached))
        except redis.RedisError:
            logging.warning("No cached speed reading available")
    notifier = asyncio.create_task(delivery_loop())
    worker = asyncio.create_task(monitor_services())
    try:
        async with cradle.mcp.session_manager.run(), cradle.proof.session_manager.run():
            yield
    finally:
        notifier.cancel()
        await asyncio.gather(notifier, return_exceptions=True)
        worker.cancel()
        try:
            await worker
        except asyncio.CancelledError:
            pass


app = FastAPI(title="Digital Sovereignty", lifespan=lifespan)
cache = redis.Redis(host="redis", socket_connect_timeout=2, socket_timeout=2)


def postgres_ready():
    try:
        with psycopg.connect(host="postgres", dbname="sovereignty", user="postgres",
                             connect_timeout=2) as db:
            return db.execute("SELECT 1").fetchone() == (1,)
    except psycopg.Error:
        return False


def redis_ready():
    try:
        return cache.ping()
    except redis.RedisError:
        return False


@app.get("/health")
def health(response: Response):
    database_ok = postgres_ready()
    redis_ok = redis_ready()
    if not (database_ok and redis_ok):
        response.status_code = 503
    return {"postgres": database_ok, "redis": redis_ok}


app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "api"])


@app.exception_handler(guard.Error)
async def guard_error(request, exc):
    return JSONResponse({"detail": str(exc)}, status_code=exc.status)


@app.middleware("http")
async def local_only(request: Request, call_next):
    if request.scope["path"] == "/mcp" and request.headers.get("authorization","").startswith("Bearer gs-pair-"):
        request.scope["path"] = "/paired-mcp"
    # Keep the private tunnel URL stable. Cradle validates its own opaque keys.
    # Legacy byoa- visits stay on the original, separately scoped transport.
    if request.scope["path"] == "/mcp" and re.fullmatch(
            r"Bearer [A-Za-z0-9_-]{43}", request.headers.get("authorization", "")):
        request.scope["path"] = "/cradle/mcp"
    if (request.url.path.startswith(("/guard/", "/owner/")) or
            (request.url.path.startswith("/cradle/") and request.url.path != "/cradle/mcp")):
        if (request.headers.get("x-ds") != "dashboard" or
                request.headers.get("origin", "http://127.0.0.1:8100") != "http://127.0.0.1:8100" or
                request.headers.get("sec-fetch-site", "same-origin") != "same-origin"):
            return Response(status_code=403)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    if request.url.path not in ("/docs", "/docs/oauth2-redirect", "/redoc"):
        ancestors = "'self'" if request.url.path == "/" else "'none'"
        frames = "'self' http://127.0.0.1:3080 https://www.openstreetmap.org/export/embed.html" if request.url.path == "/server" else "'none'"
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; "
            f"frame-src {frames}; frame-ancestors {ancestors}")
    response.headers["Referrer-Policy"] = "no-referrer"
    return response


def connection(request):
    return guard.client(credentials(request))


def credentials(request):
    auth = request.headers.get("authorization", "")
    if re.fullmatch(r"Basic [a-zA-Z0-9+/=]{1,4096}", auth):
        return {"Authorization": auth}
    session = request.cookies.get("agh_session", "")
    if re.fullmatch(r"[a-zA-Z0-9_.=-]{16,512}", session):
        return {"Cookie": "agh_session=" + session}
    raise guard.Error(401, "Sign in to connect to AdGuard.")


@app.get("/guard/status")
def overview(request: Request):
    return guard.summary(connection(request))


@app.get("/guard/activity")
def recent(request: Request):
    return guard.activity(connection(request))


class Change(BaseModel):
    preview: StrictBool = False
    kind: str = Field(max_length=12)
    target: str = Field(default="", max_length=253)
    enabled: StrictBool


@app.post("/guard/change")
def update(body: Change, request: Request):
    if body.kind == "adult":
        raise guard.Error(403,"Use Adult filter in the server console.")
    call = connection(request)
    call("status")
    if not body.preview:
        with database() as db:
            activity.log(db, "admin", f"DNS {body.kind} change requested")
    with database() as db:
        protected = ()
        if body.kind in ("allow", "block"):
            protected = db.execute("SELECT domains FROM protection FOR UPDATE").fetchone()["domains"]
        review = guard.change(call, body.kind, body.target, body.enabled, protected, body.preview)
        if body.preview:
            return review
    with database() as db:
        activity.log(db, "admin", f"DNS {body.kind} change verified")
    return {"verified": True}


@app.get("/", include_in_schema=False)
def dashboard():
    return FileResponse(Path(__file__).with_name("index.html"))


@app.get("/dashboard.js", include_in_schema=False)
def javascript():
    return FileResponse(Path(__file__).with_name("dashboard.js"))


@app.get("/dashboard.css", include_in_schema=False)
def stylesheet():
    return FileResponse(Path(__file__).with_name("dashboard.css"))


class Device(BaseModel):
    id: Optional[UUID] = None
    revision: int = Field(default=0, ge=0, le=2147483647)
    name: str = Field(min_length=1, max_length=64)
    address: str = Field(max_length=64)
    profile: Literal["Trusted", "Guest", "IoT", "Restricted"]
    internet: StrictBool
    lan: StrictBool


class Removal(BaseModel):
    id: UUID
    revision: int = Field(ge=1, le=2147483647)


def devices(request, action, body=None):
    connection(request)("status")
    try:
        with database() as db:
            result = inventory.inventory(db, action, body)
            if action != "list":
                activity.log(db, "admin", f"Inventory · {action}", {"id": str(result["id"])})
            return result
    except ValueError as exc:
        raise guard.Error(400, str(exc)) from None
    except inventory.Conflict as exc:
        raise guard.Error(409, str(exc)) from None
    except psycopg.errors.UniqueViolation:
        raise guard.Error(409, "This address already belongs to a saved device.") from None
    except psycopg.Error:
        raise guard.Error(503, "Device database unavailable. Refresh to verify changes.") from None


@app.get("/guard/devices")
def list_devices(request: Request):
    return devices(request, "list")


@app.post("/guard/devices")
def save_device(body: Device, request: Request):
    return devices(request, "save", body)


@app.post("/guard/devices/remove")
def remove_device(body: Removal, request: Request):
    return devices(request, "remove", body)


@app.get("/devices.js", include_in_schema=False)
def devices_script():
    return FileResponse(Path(__file__).with_name("devices.js"))


class Policy(BaseModel):
    mode: Literal["always", "scheduled", "budget"]
    days: list[Literal[0, 1, 2, 3, 4, 5, 6]] = Field(min_length=1, max_length=7)
    start: int = Field(ge=0, le=1439)
    end: int = Field(ge=0, le=1439)
    minutes: int = Field(ge=0, le=1440)
    cooldown: Literal[0, 1, 15, 60, 1440]
    domains: list[str] = Field(default_factory=list, max_length=100)


class BoundaryChange(BaseModel):
    removal: StrictBool = False
    action: Literal["save", "request", "cancel", "remove"]
    profile: Literal["Trusted", "Guest", "IoT", "Restricted", "All"]
    category: str = Field(pattern=r"^(Social media|Adult content|Gambling|Gaming|Streaming|Messaging|YouTube|Shopping|News|Entertainment|Custom: [A-Za-z0-9 _-]{1,48})$")
    revision: Optional[str] = Field(default=None, max_length=64)
    settings: Optional[Policy] = None


@app.get("/guard/boundaries")
def get_boundaries(request: Request):
    connection(request)("status")
    with database() as db:
        return boundaries.read(db)


@app.post("/guard/boundaries")
def update_boundary(body: BoundaryChange, request: Request):
    connection(request)("status")
    policy = body.settings
    if policy and (any(not guard.domain_pattern.fullmatch(d) for d in policy.domains)
                   or (body.category.startswith("Custom: ") and not policy.domains)):
        raise guard.Error(400, "Include valid websites for this group.")
    if (body.action == "save" or (body.action == "request" and policy)) and (
        not policy or (policy.mode == "scheduled" and policy.start == policy.end)
        or (policy.mode == "budget" and not policy.minutes)
    ):
        raise guard.Error(400, "Choose distinct schedule times or a positive daily limit.")
    try:
        with database() as db:
            result = boundaries.change(db, body)
            activity.log(db, "admin", f"Simulated boundary · {body.profile} · {body.category} · {body.action}")
            return result
    except boundaries.Conflict as exc:
        raise guard.Error(409, str(exc)) from None


@app.get("/boundaries.js", include_in_schema=False)
def boundaries_script():
    return FileResponse(Path(__file__).with_name("boundaries.js"))


@app.get("/guard/recent")
def recent_sample(request: Request):
    call = connection(request)
    with database() as db:
        if not db.execute("SELECT active FROM household").fetchone()["active"]:
            raise guard.Error(409, "Monitoring is paused.")
        devices = inventory.inventory(db, "list")
    return monitor.collect(call, devices)


@app.get("/guard/monitor")
def monitor_dns(request: Request):
    call = connection(request)
    status = call("status")
    with database() as db:
        devices = inventory.inventory(db, "list")
    sample = monitor.collect(call, devices)
    with database() as db:
        if db.execute("SELECT active FROM household").fetchone()["active"]:
            activity.network(db, sample, devices, status.get("protection_enabled"))
    return sample


@app.get("/monitor.js", include_in_schema=False)
def monitor_script():
    return FileResponse(Path(__file__).with_name("monitor.js"))


@app.get("/guard/vpn")
def vpn_status(request: Request):
    connection(request)("status")
    return tunnel.status()


class Question(BaseModel):
    question: str = Field(min_length=1, max_length=400)


def server_status(target="all"):
    checks = {}
    if target in ("all", "api"):
        checks["api"] = "ready"
    for name, probe in (("postgres", postgres_ready), ("redis", redis_ready)):
        if target in ("all", name):
            checks[name] = "ready" if probe() else "unavailable"
    if target in ("all", "vpn_lab"):
        try:
            stopped = cache.get("lab:state") == b"stopped"
        except redis.RedisError:
            stopped = False
        checks["vpn_lab"] = "disabled" if stopped else tunnel.status()["state"]
    return checks


def sample_services(backlog):
    readings = server_status()
    with database() as db:
        watch = db.execute("SELECT watch FROM household").fetchone()["watch"]
        try:
            history.schedule(db,cache)
        except redis.RedisError:
            logging.warning("Daily test scheduler unavailable")
    online = watch and history.reachable()
    backlog.append((datetime.now(timezone.utc), readings))
    with database() as db:
        history.observe(db,backlog[-1][0],watch,online,RETENTION_DAYS)
        for observed, sample in backlog:
            incidents.record(db, sample, observed, RETENTION_DAYS)
        activity.prune(db, RETENTION_DAYS)
        delegation.prune(db, RETENTION_DAYS)
        interval = db.execute("SELECT interval_seconds FROM service_monitor").fetchone()["interval_seconds"]
    backlog.clear()
    return interval


async def monitor_services():
    # Bound memory even during prolonged database outages.
    backlog = deque(maxlen=960)
    interval = 90
    while True:
        try:
            interval = await asyncio.to_thread(sample_services, backlog)
        except psycopg.Error:
            logging.warning("Service history write failed. Retrying on the next check.")
        await asyncio.sleep(interval)


def service_history(start):
    try:
        with database() as db:
            db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
            return incidents.report(db, start)
    except psycopg.Error:
        raise guard.Error(503, "Service history unavailable. Check PostgreSQL.") from None


def direct_answer(question, allowed=None):
    target = gateway.diagnostic_target(question)
    if target:
        return gateway.diagnose(target, server_status, allowed)
    period = gateway.history_period(question)
    if period:
        now = datetime.now(timezone.utc)
        start = (now.replace(hour=0, minute=0, second=0, microsecond=0)
                 if period == "today" else now - timedelta(hours=24))
        return gateway.history_answer(lambda: service_history(start), incidents.summary, allowed)


def require_ds_read(request: Request):
    token = os.getenv("DS_READ_TOKEN", "")
    supplied = request.headers.get("authorization", "")
    if not re.fullmatch(r"[a-f0-9]{64}", token) or not secrets.compare_digest(
            supplied.encode(), ("Bearer " + token).encode()):
        raise guard.Error(401, "Valid DS read credential required.")


@app.get("/ds/status")
def ds_status(request: Request):
    require_ds_read(request)
    return server_status()


@app.get("/ds/incidents")
def ds_incidents(request: Request, days: int = Query(default=1, ge=1, le=RETENTION_DAYS)):
    require_ds_read(request)
    return service_history(datetime.now(timezone.utc) - timedelta(days=days))


@app.post("/ds/ask")
def ds_ask(body: Question, request: Request):
    require_ds_read(request)
    answer = direct_answer(body.question, gateway.DS_READS)
    if answer:
        return answer
    return investigate(body.question, allowed=gateway.DS_READS)


@app.post("/guard/ask")
def ask(body: Question, request: Request):
    call = connection(request)
    status = call("status")
    answer = direct_answer(body.question)
    if answer:
        return answer
    try:
        command = actions.parse(body.question)
        if command:
            return preview(command, request, call)
    except ValueError as exc:
        raise guard.Error(400, str(exc)) from None
    except psycopg.Error:
        raise guard.Error(503, "Cannot load saved settings.") from None
    return investigate(body.question, call, status)


def investigate(question, call=None, status=None, allowed=None):
    question = question.strip()
    if not question:
        raise guard.Error(400, "Enter a question.")
    topic = gateway.topic_for(question)

    def saved(query):
        with database() as db:
            db.execute("SET TRANSACTION READ ONLY")
            return db.execute(query).fetchall()

    def devices_summary():
        rows = saved("SELECT profile, count(*) AS n FROM devices GROUP BY profile")
        counts = {r["profile"]: r["n"] for r in rows}
        return ("Saved devices by profile — " + ", ".join(
            f"{p} {counts.get(p,0)}" for p in ("Trusted","Guest","IoT","Restricted")) +
            ". Inventory is manual. It cannot tell us who is online.")

    def boundary_summary():
        row = saved("SELECT count(*) AS n, count(unlock_at) AS requests FROM boundary_rules")[0]
        return (f"Saved boundaries: {row['n']}. Change requests: {row['requests']}. "
                "Schedules and daily budgets are previews. They do not block real traffic.")

    def activity_summary():
        devices = saved("SELECT address, true AS name FROM devices")
        return gateway.traffic(monitor.collect(call, devices))

    readers = {
        "server": lambda: gateway.server_summary(server_status()),
        "devices": devices_summary,
        "boundaries": boundary_summary,
        "vpn": lambda: gateway.vpn(tunnel.status()),
    }
    if call is not None:
        readers.update(dns=lambda: gateway.dns(call, status), traffic=activity_summary)
    try:
        result = gateway.run(topic, readers, allowed)
    except psycopg.Error:
        raise guard.Error(503, "Inventory or boundary database unavailable.") from None
    return result


def prepare_command(command, call=None):
    with database() as db:
        db.execute("SET TRANSACTION READ ONLY")
        if command[0] == "schedule":
            plan, answer = actions.schedule(command, boundaries.read(db)["rules"])
            source = "boundaries"
        else:
            row = actions.resolve(command[1], inventory.inventory(db, "list"), command[0] == "inspect")
            source = "devices"
    if command[0] == "inspect":
        facts = actions.investigate(monitor.collect(call, []), row["address"])
        result = dict(answer=facts, decision="Read only", sources=["devices", "traffic"])
        return result, None
    if command[0] == "profile":
        plan, answer = actions.profile_change(row, command[2])
    if command[0] == "rename":
        plan = dict(kind="rename", device={**row, "name": command[2]})
        answer = (f"Inventory only · {row['address']}\nCurrent name: {row['name']}\n"
                  f"Proposed name: {command[2]}\nThe device itself will keep its name.")
    return dict(answer=answer, decision="Approval required", provider="Local command",
                sources=[source]), plan


def preview(command, request, call):
    result, plan = prepare_command(command, call)
    if plan:
        result["token"] = pending.issue(str(credentials(request)), plan)
    return result



class Review(BaseModel):
    model_config = {"extra": "forbid"}
    token: str = Field(min_length=43, max_length=43)
    decision: Literal["approve", "cancel"]


@app.post("/guard/review")
def review(body: Review, request: Request):
    connection(request)("status")
    try:
        plan = pending.take(str(credentials(request)), body.token)
        if body.decision == "cancel":
            return {"answer": "Cancelled. Nothing changed."}
        kind = plan.pop("kind")
        if kind in ("rename", "profile"):
            devices(request, "save", Device(**plan["device"]))
            if kind == "profile":
                return {"answer": "Inventory profile saved. Refresh Devices to view simulated permissions."}
            return {"answer": "Saved. Refresh Inventory to see the new name."}
        if kind == "schedule":
            update_boundary(BoundaryChange(action="save", **plan), request)
            return {"answer": "Simulation saved. Refresh Boundaries to see it. Live filtering is unchanged."}
        raise ValueError("Unsupported change.")
    except ValueError as exc:
        raise guard.Error(400, str(exc)) from None
    except psycopg.Error:
        raise guard.Error(503, "Database unavailable. Refresh to verify changes.") from None


@app.exception_handler(psycopg.Error)
async def database_error(request, exc):
    return JSONResponse({"detail":"Database unavailable. Check server health."}, status_code=503)


@app.get("/server", include_in_schema=False)
def console():
    path = Path(__file__).with_name("console.html")
    if os.getenv("DS_LOCAL_PREVIEW") == "1":
        html = path.read_text().replace('<body class="sanctuary">', '<body class="sanctuary" data-local-preview>')
        return Response(html, media_type="text/html")
    return FileResponse(path)


app.mount("/sanctuary", StaticFiles(directory=Path(__file__).with_name("sanctuary")), name="sanctuary")


@app.get("/server/{asset}", include_in_schema=False)
def console_asset(asset: Literal["console.js","console.css","home.js","land.json","map.js","family.js","visuals.js","interactions.js","controls.js","brands.js"]):
    return FileResponse(Path(__file__).with_name(asset))


class SessionPreferences(BaseModel):
    idle: Literal[1, 5, 15, 30, 60]


class SessionUpdate(BaseModel):
    idle: Literal[1, 5, 15, 30, 60] | None = None
    pin: str | None = Field(default=None, pattern=r"^([0-9]{6})?$", repr=False)


class LockTicket(BaseModel):
    ticket: str = Field(min_length=43, max_length=43, repr=False)


class UnlockTicket(LockTicket):
    pin: str = Field(pattern=r"^[0-9]{6}$", repr=False)


@app.post("/owner/session/preview")
def preview_session(request: Request):
    # Only enabled on a development Mac with the API published to loopback.
    if (os.getenv("DS_LOCAL_PREVIEW") != "1"
            or request.headers.get("host") != "127.0.0.1:8100"
            or request.headers.get("origin") != "http://127.0.0.1:8100"
            or request.headers.get("sec-fetch-site") != "same-origin"):
        raise guard.Error(403, "Local preview is unavailable.")
    return dashboard_sessions.create(60)


@app.post("/owner/session/start")
def start_session(body: SessionPreferences, request: Request):
    delegation.authorize(request, "owner", key_only=True)
    return dashboard_sessions.create(body.idle)


@app.post("/owner/session/update")
def update_session(body: SessionUpdate, request: Request):
    return dashboard_sessions.update(request, body.idle, body.pin)


@app.post("/owner/session/{action}")
def end_session(action: Literal["lock", "logout"], body: LockTicket):
    return dashboard_sessions.end(body.ticket, action == "logout")


@app.post("/owner/unlock")
def unlock_session(body: UnlockTicket):
    return dashboard_sessions.unlock(body.ticket, body.pin)


class Instruction(BaseModel):
    model_config = {"extra":"forbid"}
    id: UUID
    instruction: str = Field(min_length=1, max_length=400)


class DashboardInstruction(Instruction):
    page: Literal["overview","adguard","vpn","adult","assistant","boundaries","shepherd","apps",
                  "speed","help","account","activity","log","approvals","notifications","advanced","adguardApp"] | None = None


class Decision(BaseModel):
    model_config = {"extra":"forbid"}
    decision: Literal["approve","cancel"]


class AlertDecision(BaseModel):
    model_config = {"extra":"forbid"}
    decision: Literal["acknowledge","resolve"]


PAGE_HELP = {
    "speed":"Run a test from the server Mac to compare download and upload with your plan. The local VPN test is separate. Sample results are fictional.",
    "help":"Search definitions or explore how filtering, VPNs and website pauses work.",
    "account":"Save your name, profile picture and contact information here. Set the map pin while at your network location. Plan speed lives in server settings.",
    "overview":"Overview summarizes your network. Choose widgets changes what appears here. Refresh updates readings without signing you out.",
    "adguard":"AdGuard checks address lookups. A website can ask your browser to fetch ads after it loads. Blocked by rules counts stopped lookups, including repeated attempts. The power switch affects devices that use AdGuard.",
    "adguardApp":"This is AdGuard Home. Its controls change DNS filtering directly. Use Back to Good Shepherd to return.",
    "advanced":"Advanced tools include custom rules, device profiles and detailed DNS monitoring. Use Back to Good Shepherd to return.",
    "vpn":"World locations are examples. Start and Stop only affect the test between two programs on the server Mac. The local test does not route your browsing through a VPN. Speed test measures the server’s internet connection.",
    "adult":"Protection blocks known adult sites. Saved partners are notified after a confirmed change. The unlock window limits when you can turn it off. Practice sends nothing.",
    "boundaries":"Choose a group, select websites and turn its switch on. Save settings asks you to confirm before applying the manual pause through AdGuard. Follow schedule uses individual switches. Automatic hours and internet blackout are previews.",
    "assistant":"Invite your own agent here. Review pending proposals in Approvals.",
    "log":"The request log shows previous answers and decisions.",
    "approvals":"Review proposed changes here. Approve only the changes you want.",
    "inbox":"Review alerts and proposed changes.",
    "notifications":"Acknowledge an alert to mark it seen. Resolve it when the issue is fixed.",
    "shepherd":"Here you can review saved devices and unusual lookup activity. Sample devices show simulated traffic.",
    "apps":"Settings controls your plan speed and how often services are checked.",
    "activity":"Activity shows recorded events by date. Use Search to narrow the list."
}


def prepare_request(text, page=None):
    topic = text.strip().casefold().rstrip("?.!")
    if page in PAGE_HELP and (topic in ("help","what am i looking at","what is this","what does this mean",
        "explain this","explain this page","how does this work","what page am i on","what can i do here")
        or (page == "vpn" and any(word in topic for word in ("houston","miami","route preview","speed test")))):
        return dict(decision="Read only", sources=[page], provider="Good Shepherd",answer=PAGE_HELP[page]), None

    answer = direct_answer(text, gateway.DS_READS)
    if answer:
        return answer, None
    topic = text.strip().casefold().rstrip("?.!")
    if re.search(r"\b(what can you do|what can you help|give me an example|how can you help|what do you do)\b",topic) or topic in ("hello","hi","help","hey"):
        return dict(decision="Read only",sources=[],provider="Good Shepherd",
                    answer="Hi! I can check for trouble, explain what got blocked, or help you change a setting. "
                           "Try “Is everything working?” or “Any alerts?” To try a change, ask “Rename Kitchen TV to Den” using a saved device. You’ll see a preview before anything changes."), None
    if topic in ("is everything working","is my network working","is everything okay"):
        states = server_status()
        failed = [gateway.SERVICES[k][0] for k,v in states.items() if v not in ("ready","connected","disabled")]
        message = ("I couldn’t reach " + ", ".join(failed) + ". Open Settings to check again." if failed else
                   "Good Shepherd’s local tools are responding. Open AdGuard to check whether your devices are sending requests through protection.")
        return dict(decision="Read only",sources=["server"],provider="Good Shepherd",answer=message), None
    interval = re.fullmatch(r"set service checks to (60|90|120) seconds", topic)
    if interval:
        seconds = int(interval[1])
        with database() as db:
            current = db.execute("SELECT interval_seconds,revision FROM service_monitor").fetchone()
        if not current:
            raise guard.Error(503, "Wait for the first service check.")
        if seconds == current["interval_seconds"]:
            raise guard.Error(409, "This interval is already active.")
        plan = dict(kind="monitor", seconds=seconds, revision=current["revision"])
        preview = (f"Change automatic service checks from every {current['interval_seconds']} seconds "
                   f"to every {seconds} seconds, starting after the next check.")
        return dict(decision="Approval required", answer=preview, sources=["server"]), plan
    if topic in ("daily report", "activity report", "network status", "alerts", "any alerts"):
        with database() as db:
            db.execute("SET TRANSACTION READ ONLY")
            if topic == "network status":
                data = activity.latest_network(db)
                if data:
                    counts = data["details"]
                    message = (f"15 minutes ending {data['happened']:%Y-%m-%d %H:%M %Z} · "
                               f"{counts['queries']} DNS requests, {counts['blocked']} blocked. "
                               f"Clients: {counts['clients']}." + (" Partial sample." if counts["partial"] else ""))
                else:
                    message = "No DNS sample recorded. Open Monitor in the network dashboard."
            elif topic in ("alerts","any alerts"):
                data = activity.alerts(db)
                message = f"{len(data)} open alerts." + "".join("\n" + a["message"] for a in data)
            else:
                data = activity.report(db, datetime.now(timezone.utc).date())
                message = data["summary"]
        return dict(decision="Read only", sources=[topic], provider="Activity", answer=message, report=data), None
    command = actions.parse(text)
    if command:
        if command[0] == "inspect":
            return dict(decision="Denied", answer="Individual DNS investigations require the network dashboard."), None
        return prepare_command(command)
    return investigate(text, allowed=gateway.DS_READS), None


def submit_instruction(body, actor):
    try:
        with database() as db:
            return delegation.submit(db, actor, body.id, body.instruction,
                                     lambda: prepare_request(body.instruction, getattr(body,"page",None)))
    except ValueError as exc:
        raise guard.Error(400, str(exc)) from None


agent_summon.install(app, database, cradle_host.SOCKET)
cradle_host.install(app, server_status, cradle.status)
cradle.install(app, lambda: database(), PAGE_HELP, server_status, submit_instruction, Instruction)


@app.post("/bridge/v1/requests")
def bridge_submit(body: Instruction, request: Request):
    delegation.authorize(request, "val")
    return submit_instruction(body, "val")


@app.get("/bridge/v1/requests/{identifier}")
def bridge_receipt(identifier: UUID, request: Request):
    delegation.authorize(request, "val")
    with database() as db:
        return delegation.receipt(delegation.lookup(db, identifier, "val"))


@app.get("/bridge/v1/reports")
def bridge_report(request: Request, day: date, offset: int = Query(0,ge=0,le=1000000)):
    delegation.authorize(request, "val")
    with database() as db:
        if offset == 0:
            activity.log(db, "admin", f"val · retrieved activity for {day}")
        return activity.report(db, day, offset=offset)


@app.post("/owner/requests")
def owner_submit(body: DashboardInstruction, request: Request):
    delegation.authorize(request, "owner")
    return submit_instruction(body, "owner")


def execute_plan(db, plan):
    kind = plan["kind"]
    if kind == "monitor" and plan["seconds"] in (60,90,120):
        changed = db.execute("""UPDATE service_monitor SET interval_seconds=%s,revision=revision+1
                                WHERE revision=%s RETURNING revision""",
                             (plan["seconds"],plan["revision"])).fetchone()
        if not changed:
            raise guard.Error(409, "Monitoring settings changed. Request a new preview.")
        return f"Service checks set to every {plan['seconds']} seconds."
    if kind in ("profile", "rename"):
        device = Device(**plan["device"])
        if not device.id or not device.revision:
            raise ValueError("Missing device revision.")
        inventory.inventory(db, "save", device)
        return "Inventory updated. Device permissions are simulated."
    if kind == "schedule":
        policy = BoundaryChange(action="save", **{k:v for k,v in plan.items() if k != "kind"})
        boundaries.change(db, policy)
        return "Simulated schedule saved."
    raise ValueError("Unsupported action.")


@app.post("/owner/review/{identifier}")
def owner_review(identifier: UUID, body: Decision, request: Request):
    delegation.authorize(request, "owner")
    try:
        with database() as db:
            return delegation.decide(db, identifier, body.decision, execute_plan)
    except (inventory.Conflict, boundaries.Conflict, ValueError) as exc:
        raise guard.Error(409, str(exc)) from None


@app.post("/owner/alerts/{kind}/{identifier}")
def review_alert(kind: Literal["service","network"], identifier: int, body: AlertDecision, request: Request):
    delegation.authorize(request, "owner")
    with database() as db:
        if not activity.review(db, kind, identifier, body.decision):
            raise guard.Error(409, "Alert already changed. Refresh to see its status.")
    return {"decision": body.decision}


@app.get("/owner/report")
def owner_report(request: Request, day: date, search: str = Query("",max_length=100),
                 offset: int = Query(0,ge=0,le=1000000)):
    delegation.authorize(request, "owner")
    with database() as db:
        return activity.report(db, day, search, offset)


@app.get("/owner/overview")
def owner_overview(request: Request):
    delegation.authorize(request, "owner")
    readings = server_status()
    result = {"services":readings, "metrics":resources.snapshot(), "retention":RETENTION_DAYS,
              "applications":[{"name":"Network protection","url":"/"}],
              "cradle":cradle.status(), "bridge":bool(os.getenv("DS_VAL_TOKEN")), "history":None}
    if readings["postgres"] == "ready":
        with database() as db:
            result["history"] = dict(alerts=activity.alerts(db), approvals=delegation.queue(db),
                                     devices=inventory.inventory(db,"list"),
                                     network=activity.latest_network(db),
                                     monitor=db.execute("SELECT last_check,interval_seconds FROM service_monitor").fetchone())
    return result


async def delivery_loop():
    while True:
        try:
            if await asyncio.to_thread(protection.deliver, database):
                continue
        except psycopg.Error:
            logging.warning("Waiting for notification storage.")
        await asyncio.sleep(10)


def parental_client(request):
    delegation.authorize(request,"owner")
    basic = request.headers.get("x-adguard","")
    if re.fullmatch(r"Basic [a-zA-Z0-9+/=]{1,4096}",basic):
        return guard.client({"Authorization":basic})
    return connection(request)


@app.get("/owner/filter")
def filter_status(request: Request):
    call = parental_client(request)
    with database() as db:
        return protection.current(db,call)[1]


class DeliveryTest(BaseModel):
    index: int = Field(ge=0, le=11)
    channel: str = Field(pattern="^(email|phone)$")
    revision: int
    confirm: StrictBool


@app.post("/owner/filter/test-message")
def test_message(body: DeliveryTest, request: Request):
    delegation.authorize(request, "owner")
    with database() as db:
        row = db.execute("SELECT revision,people FROM protection").fetchone()
        if row["revision"] != body.revision or body.index >= len(row["people"]):
            raise guard.Error(409, "Contacts changed. Reopen safeguards and try again.")
        person = row["people"][body.index]
        owner = db.execute("SELECT profile->>'name' AS name FROM household").fetchone()
    recipient = person.get(body.channel)
    if not recipient:
        raise guard.Error(400, "Choose a saved delivery method.")
    greeting = "Hi " + person["name"] if person.get("name") else "Hello"
    name = owner and owner["name"]
    partner = name if name and name != "Owner" else "Your accountability partner"
    message = (f"{greeting}, this is Good Shepherd. {partner} is testing adult filter notifications. "
               "No settings changed. Please let them know you received this test.")
    ready = protection.channels()[body.channel]
    if not body.confirm:
        return dict(message=message, ready=ready)
    if not ready:
        raise guard.Error(409, "This delivery method is not configured.")
    if not cache.set("filter:delivery-test", "1", nx=True, ex=30):
        raise guard.Error(429, "Wait 30 seconds between tests.")
    try:
        protection.send(dict(channel=body.channel, recipient=recipient, message=message))
    except Exception:
        raise guard.Error(502, "Could not confirm delivery. Check with your partner before retrying.") from None
    return dict(accepted=True)


class AddressLookup(BaseModel):
    address: str = Field(min_length=3,max_length=250,repr=False)


@app.post("/owner/filter/coordinates")
def lookup_location(body: AddressLookup, request: Request):
    from http.client import HTTPSConnection, HTTPException
    from urllib.parse import urlencode
    parental_client(request)
    query=urlencode(dict(address=body.address,benchmark="Public_AR_Current",format="json"))
    connection=HTTPSConnection("geocoding.geo.census.gov",timeout=7)
    try:
        connection.request("GET","/geocoder/locations/onelineaddress?"+query)
        result=connection.getresponse()
        if result.status!=200:
            raise ValueError()
        matches=json.loads(result.read(100000))["result"]["addressMatches"]
        if len(matches)!=1:
            raise guard.Error(400,"No unique match. Include street, city, state and ZIP or use your current location.")
        match=matches[0]
        return dict(address=match["matchedAddress"],lat=match["coordinates"]["y"],lon=match["coordinates"]["x"])
    except (OSError,HTTPException,ValueError,KeyError,TypeError):
        raise guard.Error(502,"Address lookup unavailable. Use your current location or try again.")
    finally:
        connection.close()


@app.post("/owner/filter/settings")
def save_filter(body: protection.Settings, request: Request):
    call = parental_client(request)
    with database() as db:
        protection.configure(db,call,body)
    return {"saved":True}


class Toggle(BaseModel):
    enabled: StrictBool
    revision: int
    step: Literal[0,1,2]
    safeguards: Optional[protection.Safeguards] = None
    password: str = Field(default="",max_length=128,repr=False)
    challenge: str = Field(default="",pattern=r"^[a-zA-Z0-9_-]{0,43}$")


@app.post("/owner/filter/toggle")
def toggle_filter(body: Toggle, request: Request):
    call = parental_client(request)
    if body.enabled and body.step == 2:
        raise guard.Error(400,"Invalid confirmation.")
    with database() as db:
        if (not body.enabled and body.step == 2 and
                db.execute("SELECT partner_hash FROM protection FOR UPDATE").fetchone()["partner_hash"]):
            attempts=cache.incr("partner:attempts")
            if attempts==1:
                cache.expire("partner:attempts",300)
            if attempts>5:
                raise guard.Error(429,"Too many attempts. Try again in five minutes.")
        result=protection.change(db,call,body)
        if result.get("verified") and not body.enabled:
            cache.delete("partner:attempts")
        return result


class AdultDomain(BaseModel):
    domain: str = Field(max_length=253)
    remove: StrictBool = False


@app.post("/owner/filter/domain")
def adult_domain(body: AdultDomain, request: Request):
    call=parental_client(request)
    with database() as db:
        protection.edit_domain(db,call,body.domain.strip().lower(),body.remove)
    return {"saved":True}


@app.get("/owner/log")
def ai_history(request: Request):
    delegation.authorize(request,"owner")
    with database() as db:
        return db.execute("""SELECT created,actor,CASE WHEN status='pending' AND expires<now()
             THEN 'expired' ELSE status END AS status, result->>'answer' AS answer FROM delegations
             WHERE status<>'pending' OR expires>now() ORDER BY created DESC LIMIT 50""").fetchall()


@app.get("/owner/shepherd")
def shepherd(request: Request):
    delegation.authorize(request,"owner")
    with database() as db:
        return {"devices":inventory.inventory(db,"list"),"series":personal.traffic(db),
                "limits":db.execute("SELECT * FROM shepherd_settings").fetchone(),
                "history":db.execute("""SELECT s.device,s.last_seen,count(a.id) AS samples,
                    s.last_seen < now()-interval '30 days' AS archived
                    FROM device_seen s LEFT JOIN activity a ON a.category='device'
                    AND a.details->>'device'=s.device::text GROUP BY s.device,s.last_seen""").fetchall()}


@app.get("/owner/shepherd/{device}")
def device_history(device: UUID, request: Request):
    delegation.authorize(request,"owner")
    with database() as db:
        return db.execute("""SELECT happened,details FROM activity WHERE category='device'
            AND details->>'device'=%s ORDER BY happened DESC LIMIT 100""",(str(device),)).fetchall()


class Limits(BaseModel):
    volume: StrictBool | None = None
    repeated: StrictBool | None = None
    burst: int = Field(ge=1,le=500)
    blocks: int = Field(ge=1,le=500)
    unknown: StrictBool


@app.post("/owner/shepherd")
def save_limits(body: Limits, request: Request):
    delegation.authorize(request,"owner")
    with database() as db:
        db.execute("""UPDATE shepherd_settings SET burst=%s,blocks=%s,unknown=%s,
                   volume=coalesce(%s,volume), repeated=coalesce(%s,repeated)""",
                   (body.burst,body.blocks,body.unknown,body.volume,body.repeated))
        activity.log(db,"admin","Changed Good Shepherd alert settings")
    return {"saved":True}


@app.get("/owner/sites")
def sites(request: Request):
    delegation.authorize(request,"owner")
    with database() as db:
        return db.execute("SELECT * FROM site_schedules ORDER BY host").fetchall()


class Site(BaseModel):
    host: str = Field(max_length=253)
    start: int = Field(ge=0,le=1439)
    end: int = Field(ge=0,le=1439)
    allowance: int | None = Field(default=None,ge=1,le=1440)
    remove: StrictBool = False


@app.post("/owner/sites")
def save_site(body: Site, request: Request):
    delegation.authorize(request,"owner")
    host = body.host.strip().lower()
    if not guard.domain_pattern.fullmatch(host) or (body.allowance is None and body.start == body.end):
        raise guard.Error(400,"Enter a domain and two distinct times.")
    with database() as db:
        db.execute("UPDATE household SET revision=revision+1")
        if body.remove:
            db.execute("DELETE FROM site_schedules WHERE host=%s",(host,))
        else:
            db.execute("""INSERT INTO site_schedules(host,start,finish,allowance) VALUES (%s,%s,%s,%s)
                ON CONFLICT(host) DO UPDATE SET start=excluded.start,finish=excluded.finish,allowance=excluded.allowance""",
                (host,body.start,body.end,body.allowance))
        activity.log(db,"admin","Removed site schedule" if body.remove else "Saved site schedule")
    return {"saved":True}


class Speed(BaseModel):
    kind: Literal["internet","tunnel"]
    down: float = Field(ge=0,le=1000000)
    up: float = Field(ge=0,le=1000000)


class WorkerState(BaseModel):
    running: StrictBool
    speed: Optional[Speed] = None
    sample: Optional[Speed] = None


@app.post("/vpn-worker")
def worker_poll(body: WorkerState, request: Request):
    secret = os.getenv("DS_VPN_WORKER","")
    if not re.fullmatch("[0-9a-f]{64}",secret) or not secrets.compare_digest(
            request.headers.get("authorization","").encode(),("Bearer "+secret).encode()):
        raise guard.Error(401,"VPN helper credential required.")
    cache.set("lab:state","running" if body.running else "stopped",ex=12)
    if body.sample and cache.get("lab:busy")==body.sample.kind.encode():
        cache.set("lab:sample",body.sample.model_dump_json(),ex=4)
    if body.speed and cache.get("lab:busy") == body.speed.kind.encode():
        result = dict(body.speed.model_dump(),measured=datetime.now(timezone.utc).isoformat())
        if body.speed.kind == "internet":
            with database() as db:
                history.save(db,result)
        with cache.pipeline() as pipeline:
            pipeline.set("lab:"+body.speed.kind,json.dumps(result),ex=86400)
            pipeline.delete("lab:busy","lab:sample")
            pipeline.execute()
    action = cache.getdel("lab:action")
    return {"action":action.decode() if action else None}


@app.get("/owner/lab")
def lab_state(request: Request):
    delegation.authorize(request,"owner")
    state = cache.get("lab:state")
    speeds = {kind:json.loads(cache.get("lab:"+kind) or "null") for kind in ("internet","tunnel")}
    if not speeds["internet"]:
        with database() as db:
            speeds["internet"] = db.execute("SELECT * FROM speed_history ORDER BY measured DESC LIMIT 1").fetchone()
    return {"worker":state.decode() if state else None,"probe":tunnel.status(),
            "speeds":speeds,"busy":cache.get("lab:busy"),"sample":json.loads(cache.get("lab:sample") or "null")}


@app.post("/owner/lab/{action}")
def lab_control(action: Literal["start","stop","internet","tunnel"], request: Request):
    delegation.authorize(request,"owner")
    if not cache.exists("lab:state"):
        raise guard.Error(503,"Run Open Server.command to connect the VPN helper.")
    if action == "tunnel" and tunnel.status()["state"] != "connected":
        raise guard.Error(409,"Start the test tunnel and wait for a reply first.")
    with cache.lock("lab:submit",timeout=5,blocking_timeout=2):
        if cache.exists("lab:action","lab:busy"):
            raise guard.Error(409,"A test or VPN change is already running.")
        with cache.pipeline() as pipeline:
            if action in ("internet","tunnel"):
                pipeline.set("lab:busy",action,ex=60)
            pipeline.set("lab:action",action,ex=8)
            pipeline.execute()
    with database() as db:
        activity.log(db,"admin","Owner requested VPN lab " + action)
    return {"queued":True}


@app.get("/owner/household")
def get_household(request: Request):
    delegation.authorize(request,"owner")
    with database() as db:
        return personal.settings(db)


@app.post("/owner/profile")
def set_profile(body: personal.Profile, request: Request):
    delegation.authorize(request,"owner")
    with database() as db:
        db.execute("UPDATE household SET profile=%s || jsonb_build_object('plan',profile->'plan')",(Jsonb(body.model_dump()),))
    return {"saved":True}


class PlanSpeed(BaseModel):
    plan: int = Field(ge=0,le=100000)


@app.post("/owner/plan")
def save_plan(body:PlanSpeed,request:Request):
    delegation.authorize(request,"owner")
    with database() as db:
        db.execute("UPDATE household SET profile=jsonb_set(profile,'{plan}',to_jsonb(%s::int))",(body.plan,))
    return {"saved":True}


@app.post("/owner/switches")
def set_switches(body: personal.Switches, request: Request):
    delegation.authorize(request,"owner")
    with database() as db:
        personal.save_switches(db,body)
        activity.log(db,"admin","Updated website boundary preview")
    return {"saved":True}


class Power(BaseModel):
    enabled: StrictBool


@app.post("/owner/monitoring")
def set_monitoring(body: Power, request: Request):
    delegation.authorize(request,"owner")
    with database() as db:
        db.execute("UPDATE household SET active=%s",(body.enabled,))
        activity.log(db,"admin","Device activity recording " + ("on" if body.enabled else "off"))
    return {"enabled":body.enabled}


@app.post("/owner/adguard")
def set_adguard(body: Power, request: Request):
    call = parental_client(request)
    with database() as db:
        personal.set_protection(db,call,body.enabled)
        activity.log(db,"admin","AdGuard protection " + ("on" if body.enabled else "off"))
    return {"enabled":body.enabled}


@app.get("/owner/blocks")
@app.post("/owner/blocks")
def boundary_blocks(request: Request, revision: Optional[int] = None):
    call = parental_client(request)
    apply = request.method == "POST"
    with database() as db:
        current = db.execute("SELECT * FROM household FOR UPDATE").fetchone()
        if apply and revision != current["revision"]:
            raise guard.Error(409,"Your choices changed. Refresh and review them.")
        groups = current["groups"]
        domains = set()
        if current["override"] != "allow":
            for group in groups:
                domains.update(current["selected"].get(group, personal.catalog(current["custom"])[group]))
        result = guard.sync_blocks(call,domains,apply)
        result["selected"]=sorted(domains)
        if apply:
            activity.log(db,"admin",f"Applied {len(domains)} Good Shepherd DNS blocks")
        return result

@app.get("/owner/connection-history")
def speed_history(request: Request, days: int = Query(default=7,ge=0,le=366)):
    delegation.authorize(request,"owner")
    with database() as db:
        return history.history(db,days,RETENTION_DAYS)


@app.post("/owner/checks/{kind}")
def set_checks(kind: Literal["daily","watch"], body: Power, request: Request):
    delegation.authorize(request,"owner")
    with database() as db:
        if kind == "daily":
            db.execute("UPDATE household SET daily=%s",(body.enabled,))
        else:
            db.execute("UPDATE household SET watch=%s, checked=NULL",(body.enabled,))
            if not body.enabled:
                db.execute("""UPDATE connection_gaps SET ended=now(),source='Internet check stopped during outage'
                              WHERE ended IS NULL""")
        activity.log(db,"admin",kind+" checks "+("enabled" if body.enabled else "disabled"))
    return {"enabled":body.enabled}
