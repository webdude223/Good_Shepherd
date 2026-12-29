"""Owner-initiated summons for the paired server connector. Never sends chat content."""
import base64
import hashlib
import hmac
import http.client
import ipaddress
import json
import re
import secrets
import socket
import threading
import time
from datetime import datetime, timezone
from urllib.parse import urlsplit

import httpx
from fastapi import Request, Response
from fastapi.responses import JSONResponse
from psycopg.types.json import Jsonb
from starlette.concurrency import run_in_threadpool

import delegation
import guard

EVENT = "agent.summoned"
TOOLS = ["orientation", "inbox", "reply"]
HUMAN = {"x-cradle":"human", "x-gs-owner":"verified"}
SCHEMA = {"type":"object", "properties":{}, "additionalProperties":False}
DEFINITION = {"name":EVENT, "description":"The owner pressed Summon your agent in Good Shepherd.",
              "delivery":["webhook"], "inputSchema":SCHEMA, "payloadSchema":SCHEMA}


def initialize(db):
    db.execute("""CREATE TABLE IF NOT EXISTS guppi_pair (
        singleton BOOLEAN PRIMARY KEY CHECK(singleton), fingerprint TEXT NOT NULL,
        subscription JSONB, visit_id TEXT)""")


def iso(at):
    return datetime.fromtimestamp(at, timezone.utc).isoformat().replace("+00:00","Z")


def deliver(sub, event):
    """Pin the validated public address while retaining the hostname for TLS and SNI."""
    url = urlsplit(sub["url"])
    host = url.hostname or ""
    if (url.scheme != "https" or url.port not in (None,443) or url.username is not None
            or url.fragment or not re.fullmatch(r"(?:[a-z0-9-]+\.)*(?:chatgpt|openai)\.com", host)):
        raise ValueError("Invalid callback")
    address = socket.getaddrinfo(host,443,type=socket.SOCK_STREAM)[0][4][0]
    ip = ipaddress.ip_address(address)
    if not ip.is_global or ip.is_multicast:
        raise ValueError("Invalid address")
    body = json.dumps(event,separators=(",",":")).encode()
    eid = event.get("eventId") or "msg_"+secrets.token_hex(16)
    stamp = str(int(time.time()))
    data = f"{eid}.{stamp}.".encode()+body
    keys = [sub["key"]]
    if sub.get("rotate_until",0) > time.time():
        keys.append(sub["previous"])
    signatures = ["v1,"+base64.b64encode(hmac.digest(base64.b64decode(k),data,"sha256")).decode()
                  for k in keys]
    conn = http.client.HTTPSConnection(host,timeout=5)
    conn._create_connection = lambda *_args, **_kwargs: socket.create_connection((address,443),timeout=5)
    try:
        target = (url.path or "/")+("?"+url.query if url.query else "")
        conn.request("POST",target,body,{"Content-Type":"application/json",
                     "webhook-id":eid,"webhook-timestamp":stamp,"webhook-signature":" ".join(signatures),
                     "X-MCP-Subscription-Id":sub["id"]})
        response = conn.getresponse()
        return response.status, response.read(4096)
    finally:
        conn.close()


def subscription(params, fingerprint, old):
    delivery = params.get("delivery")
    if (params.get("name") != EVENT or params.get("arguments",{}) != {} or
            not isinstance(delivery,dict) or delivery.get("mode") != "webhook"):
        raise ValueError()
    url, secret = delivery.get("url"), delivery.get("secret")
    if not isinstance(url,str) or not isinstance(secret,str) or not secret.startswith("whsec_"):
        raise ValueError()
    key = secret[6:]
    if not 24 <= len(base64.b64decode(key,validate=True)) <= 64:
        raise ValueError()
    ttl = params.get("ttlMs")
    if ttl is not None and (type(ttl) is not int or ttl <= 0):
        raise ValueError()
    sid = "sub_"+hashlib.sha256((fingerprint+EVENT+url).encode()).hexdigest()
    sub = dict(url=url,key=key,id=sid,expires=time.time()+min(ttl or 86400000,86400000)/1000)
    if old and old["expires"] > time.time():
        if old["id"] != sid:
            raise ValueError("Already subscribed")
        if old["key"] != key:
            sub.update(previous=old["key"],rotate_until=time.time()+120)
    challenge = secrets.token_hex(32)
    status, body = deliver(sub,dict(type="verification",challenge=challenge))
    if not 200 <= status < 300 or not secrets.compare_digest(json.loads(body)["challenge"],challenge):
        raise ValueError()
    return sub


def install(app, database, socket_path):
    lock = threading.Lock()
    active = {}
    last = 0

    def pairing():
        with database() as db:
            return db.execute("SELECT * FROM guppi_pair WHERE singleton").fetchone()

    @app.post("/owner/guppi/pair",include_in_schema=False)
    def pair(request: Request, body: dict):
        delegation.authorize(request,"owner",key_only=True)
        digest = body.get("fingerprint")
        if not isinstance(digest,str) or not re.fullmatch("[0-9a-f]{64}",digest):
            raise guard.Error(400,"Invalid pairing.")
        with lock, database() as db:
            db.execute("""INSERT INTO guppi_pair(singleton,fingerprint) VALUES(TRUE,%s)
                ON CONFLICT(singleton) DO UPDATE SET fingerprint=excluded.fingerprint,subscription=NULL
                WHERE guppi_pair.fingerprint<>excluded.fingerprint""",(digest,))
        return {"paired":True}

    @app.post("/owner/guppi/summon",include_in_schema=False)
    def summon(request: Request):
        nonlocal last
        delegation.authorize(request,"owner")
        with lock:
            row = pairing()
            if not row:
                return {"status":"unpaired"}
            if time.monotonic()-last < 15:
                raise guard.Error(429,"Wait a few seconds before summoning again.")
            try:
                with httpx.Client(transport=httpx.HTTPTransport(uds=socket_path),
                                  base_url="http://cradle",headers=HUMAN) as client:
                    visits = [v for v in client.get("/state").raise_for_status().json()["visits"]
                              if v["label"]=="Guppi"]
                    if any(v["id"] != row["visit_id"] or not v["own"] for v in visits):
                        raise guard.Error(409,"End the other Guppi visit in Cradle first.")
                    if visits and active.get("id") != row["visit_id"]:
                        client.delete("/visits/"+row["visit_id"]).raise_for_status()
                        visits = []
                    if not visits:
                        result = client.post("/visits",json=dict(label="Guppi",role="owner",tools=TOOLS,minutes=60))
                        if result.status_code == 403:
                            raise guard.Error(403,"Allow orientation, inbox and reply in Cradle permissions.")
                        v = result.raise_for_status().json()
                        active.clear()
                        active.update(v)
                        with database() as db:
                            db.execute("UPDATE guppi_pair SET visit_id=%s",(v["id"],))
            except httpx.HTTPError:
                raise guard.Error(503,"Cradle is unavailable.") from None
            sub = row["subscription"]
            if not sub or sub["expires"] <= time.time():
                return {"status":"setup"}
            last = time.monotonic()
            event = dict(eventId="evt_"+secrets.token_hex(16),name=EVENT,timestamp=iso(time.time()),data={},cursor=None)
        for delay in (0,1,2):
            if delay:
                time.sleep(delay)
            current = pairing()
            if (not current or current["subscription"] != sub or sub["expires"] <= time.time()
                    or current["visit_id"] != active.get("id")):
                break
            try:
                status, _ = deliver(sub,event)
                if 200 <= status < 300:
                    return {"status":"sent"}
                if status == 410:
                    with database() as db:
                        db.execute("UPDATE guppi_pair SET subscription=NULL WHERE subscription=%s",(Jsonb(sub),))
                    return {"status":"setup"}
                if status < 500 and status != 429:
                    break
            except (OSError,ValueError,http.client.HTTPException):
                pass
        return {"status":"failed"}

    def events(method, params, fingerprint):
        if method == "events/list":
            return {"events":[DEFINITION]}
        with lock:
            row = pairing()
            if not row or row["fingerprint"] != fingerprint:
                raise ValueError()
            old = row["subscription"]
            if method == "events/subscribe":
                sub = subscription(params,fingerprint,old)
                result = dict(id=sub["id"],refreshBefore=iso(sub["expires"]),cursor=None,truncated=False)
            elif method == "events/unsubscribe" and old and params.get("id",params.get("subscriptionId"))==old["id"]:
                sub, result = None, {}
            else:
                raise ValueError()
            with database() as db:
                db.execute("UPDATE guppi_pair SET subscription=%s",(Jsonb(sub) if sub else None,))
            return result

    @app.api_route("/paired-mcp",methods=["POST","GET","DELETE"],include_in_schema=False)
    async def paired(request: Request):
        if "origin" in request.headers or request.url.hostname not in ("127.0.0.1","localhost"):
            return Response(status_code=403)
        auth = request.headers.get("authorization","")
        row = await run_in_threadpool(pairing)
        if not row or not secrets.compare_digest(hashlib.sha256(auth.encode()).hexdigest(),row["fingerprint"]):
            return Response(status_code=401)
        if request.method != "POST":
            return Response(status_code=405)
        data = bytearray()
        async for chunk in request.stream():
            data.extend(chunk)
            if len(data)>32768:
                return Response(status_code=413)
        try:
            obj = json.loads(data)
            if not isinstance(obj,dict) or obj.get("jsonrpc")!="2.0":
                raise ValueError()
        except (ValueError,RecursionError):
            return Response(status_code=400)
        method = obj.get("method")
        rpc = dict(jsonrpc="2.0",id=obj.get("id"))
        if method in ("events/list","events/subscribe","events/unsubscribe"):
            try:
                result = await run_in_threadpool(events,method,obj.get("params",{}),row["fingerprint"])
                return JSONResponse(dict(rpc,result=result))
            except (OSError,ValueError,KeyError,TypeError,AttributeError,http.client.HTTPException):
                return JSONResponse(dict(rpc,error=dict(code=-32015,message="Callback unavailable",
                                    data={"reason":"challenge_failed"})))
        # Only the human can start a visit. The paired credential alone cannot open one.
        visit = active.copy()
        if not visit or visit["id"] != row["visit_id"] or visit["expires"] <= time.time()*1000:
            if method == "initialize":
                return JSONResponse(dict(rpc,result=dict(protocolVersion="2025-06-18",capabilities={"events":{},"tools":{}},
                    serverInfo=dict(name="Good Shepherd Cradle",version="1"))))
            if method == "tools/list":
                return JSONResponse(dict(rpc,result={"tools":[]}))
            if method=="notifications/initialized":
                return Response(status_code=202)
            return Response(status_code=403)
        headers = {"authorization":"Bearer "+visit["token"],"content-type":"application/json",
                   "accept":"application/json, text/event-stream"}
        try:
            async with httpx.AsyncClient(transport=httpx.AsyncHTTPTransport(uds=socket_path),
                                         base_url="http://cradle",timeout=8) as client:
                upstream = await client.post("/mcp",content=bytes(data),headers=headers)
            if method=="initialize" and upstream.status_code==200:
                init=upstream.json()
                if "result" in init:
                    init["result"]["capabilities"]["events"]={}
                return JSONResponse(init)
            return Response(upstream.content,status_code=upstream.status_code,
                            media_type=upstream.headers.get("content-type"))
        except httpx.HTTPError:
            return Response(status_code=503)
