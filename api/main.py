import re
from pathlib import Path
from fastapi import FastAPI, Request, Response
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

def database():
    return psycopg.connect(host="postgres", dbname="sovereignty", user="postgres",
                           connect_timeout=3, row_factory=dict_row)


@asynccontextmanager
async def lifespan(app):
    with database() as db:
        inventory.initialize(db)
        boundaries.initialize(db)
    yield


app = FastAPI(title="Digital Sovereignty", lifespan=lifespan)
cache = redis.Redis(host="redis", socket_connect_timeout=2, socket_timeout=2)


@app.get("/health")
def health(response: Response):
    try:
        with psycopg.connect(host="postgres", dbname="sovereignty", user="postgres",
                             connect_timeout=2) as db:
            database_ok = db.execute("SELECT 1").fetchone() == (1,)
    except psycopg.Error:
        database_ok = False
    try:
        redis_ok = cache.ping()
    except redis.RedisError:
        redis_ok = False
    if not (database_ok and redis_ok):
        response.status_code = 503
    return {"postgres": database_ok, "redis": redis_ok}


app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "api"])


@app.exception_handler(guard.Error)
async def guard_error(request, exc):
    return JSONResponse({"detail": str(exc)}, status_code=exc.status)


@app.middleware("http")
async def local_only(request: Request, call_next):
    if request.url.path.startswith("/guard/"):
        if (request.headers.get("x-ds") != "dashboard" or
                request.headers.get("origin", "http://127.0.0.1:8100") != "http://127.0.0.1:8100" or
                request.headers.get("sec-fetch-site", "same-origin") != "same-origin"):
            return Response(status_code=403)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    if request.url.path not in ("/docs", "/docs/oauth2-redirect", "/redoc"):
        response.headers["Content-Security-Policy"] = "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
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
    kind: str = Field(max_length=12)
    target: str = Field(default="", max_length=253)
    enabled: StrictBool


@app.post("/guard/change")
def update(body: Change, request: Request):
    guard.change(connection(request), body.kind, body.target, body.enabled)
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
            return inventory.inventory(db, action, body)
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


class BoundaryChange(BaseModel):
    action: Literal["save", "request", "cancel", "remove"]
    profile: Literal["Trusted", "Guest", "IoT", "Restricted"]
    category: Literal["Social media", "Adult content", "Gambling", "Gaming", "Streaming"]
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
    if body.action == "save" and (
        not policy or (policy.mode == "scheduled" and policy.start == policy.end)
        or (policy.mode == "budget" and not policy.minutes)
    ):
        raise guard.Error(400, "Choose distinct schedule times or a positive daily limit.")
    try:
        with database() as db:
            return boundaries.change(db, body)
    except boundaries.Conflict as exc:
        raise guard.Error(409, str(exc)) from None


@app.get("/boundaries.js", include_in_schema=False)
def boundaries_script():
    return FileResponse(Path(__file__).with_name("boundaries.js"))


@app.get("/guard/monitor")
def monitor_dns(request: Request):
    call = connection(request)
    call("status")
    with database() as db:
        devices = inventory.inventory(db, "list")
    return monitor.collect(call, devices)


@app.get("/monitor.js", include_in_schema=False)
def monitor_script():
    return FileResponse(Path(__file__).with_name("monitor.js"))


@app.get("/guard/vpn")
def vpn_status(request: Request):
    import tunnel
    connection(request)("status")
    return tunnel.status()


class Question(BaseModel):
    question: str = Field(min_length=1, max_length=400)


@app.post("/guard/ask")
def ask(body: Question, request: Request):
    import gateway
    import tunnel
    call = connection(request)
    status = call("status")
    try:
        command = actions.parse(body.question)
        if command:
            return preview(command, request, call)
    except ValueError as exc:
        raise guard.Error(400, str(exc)) from None
    except psycopg.Error:
        raise guard.Error(503, "Cannot load saved settings.") from None
    proposal = gateway.plan(body.question.strip())
    if proposal is None:
        raise guard.Error(503, "The adviser is unavailable. Check the adviser container.")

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

    readers = {"devices": devices_summary, "boundaries": boundary_summary,
               "dns": lambda: gateway.dns(call, status), "traffic": activity_summary,
               "vpn": lambda: gateway.vpn(tunnel.status())}
    try:
        result = gateway.run(proposal, readers)
    except psycopg.Error:
        raise guard.Error(503, "Inventory or boundary database unavailable.") from None
    return gateway.explain(proposal, result, body.question.strip())


@app.get("/adviser.js", include_in_schema=False)
def adviser_script():
    return FileResponse(Path(__file__).with_name("adviser.js"))


def preview(command, request, call):
    import gateway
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
        return gateway.explain(gateway.plan("Any alerts?") or {}, result,
                               "Explain these DNS counts. Avoid guessing the device, app or cause.")
    if command[0] == "rename":
        plan = dict(kind="rename", device={**row, "name": command[2]})
        answer = (f"Inventory only · {row['address']}\nCurrent name: {row['name']}\n"
                  f"Proposed name: {command[2]}\nThe device itself will keep its name.")
    return dict(answer=answer, decision="Approval required", provider="Local command",
                sources=[source], token=pending.issue(str(credentials(request)), plan))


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
        if kind == "rename":
            devices(request, "save", Device(**plan["device"]))
            return {"answer": "Saved. Refresh Inventory to see the new name."}
        if kind == "schedule":
            update_boundary(BoundaryChange(action="save", **plan), request)
            return {"answer": "Simulation saved. Refresh Boundaries to see it. Live filtering is unchanged."}
        raise ValueError("Unsupported change.")
    except ValueError as exc:
        raise guard.Error(400, str(exc)) from None
    except psycopg.Error:
        raise guard.Error(503, "Database unavailable. Refresh to verify changes.") from None
