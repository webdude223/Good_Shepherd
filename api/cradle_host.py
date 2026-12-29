"""Private HTTP adapter to the pinned Cradle runtime over a shared Unix socket."""
import json
import re
from time import time

import httpx
from fastapi import Request, Response
from starlette.concurrency import run_in_threadpool

import delegation
import guard

SOCKET = "/run/cradle/host.sock"
VISIT = r"visits/[0-9a-f-]{36}"
HUMAN = {
    "GET": rf"state|{VISIT}/messages",
    "POST": rf"visits|{VISIT}/messages",
    "DELETE": VISIT,
    "PUT": "roles/(?:visitor|owner)",
}


def presence(visits, original, now):
    # Both transports are stateless. Unused invitations are not agents.
    seen = [v["lastSeen"] for v in visits if v.get("lastSeen") and v["expires"] > now]
    if original and original["seen"] and original["expires"] * 1000 > now:
        seen.append(original["seen"] * 1000)
    if not seen:
        return "empty"
    return "online" if now - max(seen) <= 90000 else "offline"


def install(app, server_status, original_status):
    @app.get("/owner/agent-presence", include_in_schema=False)
    async def agent_presence(request: Request):
        delegation.authorize(request, "owner")
        try:
            async with httpx.AsyncClient(transport=httpx.AsyncHTTPTransport(uds=SOCKET),
                                         base_url="http://cradle", timeout=3) as client:
                result = await client.get("/state", headers={"x-cradle":"human", "x-gs-owner":"verified"})
                state = result.raise_for_status().json()
                visits = state["visits"]
                for v in visits:
                    if "inbox" in v["tools"] and "reply" in v["tools"]:
                        v["lastSeen"] = next((a["at"] for a in state["audit"]
                            if a.get("visit") == v["id"] and a["event"] in ("inbox", "reply")), None)
        except httpx.HTTPError:
            status = presence([], original_status(), time() * 1000)
            return {"state": "online" if status == "online" else "unknown"}
        return {"state": presence(visits, original_status(), time() * 1000)}


    @app.api_route("/cradle/{path:path}", methods=["GET", "POST", "PUT", "DELETE"],
                   include_in_schema=False)
    async def proxy(path: str, request: Request):
        agent = path == "mcp"
        headers = {"content-type": "application/json"}
        if agent:
            if "origin" in request.headers or request.url.hostname not in ("127.0.0.1", "localhost"):
                return Response(status_code=403)
            auth = request.headers.get("authorization", "")
            if not re.fullmatch(r"Bearer [A-Za-z0-9_-]{43}", auth):
                return Response(status_code=401)
            headers["authorization"] = auth
            for name in ("accept", "mcp-protocol-version", "mcp-session-id"):
                if name in request.headers:
                    headers[name] = request.headers[name]
        else:
            if not re.fullmatch(HUMAN[request.method], path):
                return Response(status_code=404)
            delegation.authorize(request, "owner")
            # Reconstruct headers from scratch. The owner credential stays in FastAPI.
            headers.update({"x-cradle": "human", "x-gs-owner": "verified"})

        data = bytearray()
        async for chunk in request.stream():
            if len(data) + len(chunk) > 32768:
                return Response(status_code=413)
            data.extend(chunk)
        try:
            async with httpx.AsyncClient(transport=httpx.AsyncHTTPTransport(uds=SOCKET),
                                         base_url="http://cradle", timeout=8) as client:
                if agent and request.method == "POST":
                    try:
                        payload = json.loads(data)
                    except (ValueError, RecursionError):
                        return Response(status_code=400)
                    params = payload.get("params") if isinstance(payload, dict) else None
                    if (isinstance(params, dict) and params.get("name") == "server_health"
                            and payload.get("method") == "tools/call"):
                        # Cradle rejects unknown keys before returning 405 for authenticated GET.
                        probe = await client.get("/mcp", headers=headers)
                        if probe.status_code != 405:
                            return Response(status_code=401)
                        readings = await run_in_threadpool(server_status)
                        headers["x-gs-status"] = json.dumps(readings)
                upstream = await client.request(request.method, "/" + path,
                                                content=bytes(data), headers=headers)
        except httpx.HTTPError:
            raise guard.Error(503, "Cradle is unavailable. Check the cradle service in Docker.") from None
        passthrough = {k: v for k, v in upstream.headers.items()
                       if k in ("content-type", "allow", "mcp-session-id", "mcp-protocol-version")}
        return Response(upstream.content, status_code=upstream.status_code, headers=passthrough)
