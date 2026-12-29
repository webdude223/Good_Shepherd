#!/usr/bin/env python3
"""Start a private, temporary, scoped Good Shepherd connection."""
import getpass
import hashlib
import secrets
import http.client
import json
import os
from pathlib import Path
import re
import stat
import sys
import tempfile

root = Path(__file__).resolve().parents[1]
private = root / ".cradle-private"
runtime = root.parent / "Digital Nervous System/.horizon-private/bin/tunnel-client-runtime"
os.umask(0o077)


def post(path, auth, body):
    connection = http.client.HTTPConnection("127.0.0.1", 8100, timeout=8)
    try:
        connection.request("POST", path, json.dumps(body), {
            "Content-Type":"application/json", "Accept":"application/json, text/event-stream",
            "Authorization":auth, "X-DS":"dashboard" if path != "/mcp" else "mcp"})
        response = connection.getresponse()
        if response.status == 401 and path == "/mcp":
            return None
        if response.status == 409:
            sys.exit("An agent visit is already active. Review it in Agent cradle.")
        if response.status not in (200, 201):
            sys.exit("Local request failed (HTTP %d)." % response.status)
        return json.loads(response.read())
    finally:
        connection.close()


def validate(auth):
    def rpc(method, **params):
        data = post("/mcp", auth, {"jsonrpc":"2.0","id":1,"method":method,"params":params})
        if data is None:
            return None
        if "result" not in data:
            sys.exit("Unexpected MCP response.")
        return data["result"]

    if rpc("initialize", protocolVersion="2025-06-18", capabilities={},
           clientInfo={"name":"guppi-local-check","version":"1"}) is None:
        return False
    tools = rpc("tools/list")["tools"]
    if len(tools) != 1 or tools[0]["name"] != "orientation" or not tools[0]["annotations"]["readOnlyHint"]:
        sys.exit("Refusing to route anything except read-only orientation.")
    result = rpc("tools/call", name="orientation", arguments={})
    if result.get("isError") or json.loads(result["content"][0]["text"])["scope"] != "orientation-only":
        sys.exit("Read-only check failed.")
    print("Local initialization, tools/list and orientation passed.", flush=True)
    return True


def chat_header(path):
    owner = next(line.split("=",1)[1] for line in (root / ".env").read_text().splitlines()
                 if line.startswith("DS_OWNER_TOKEN="))
    auth = path.read_text().strip() if path.exists() else ""
    if not re.fullmatch(r"Bearer gs-pair-[A-Za-z0-9_-]{43}", auth) or "--rotate" in sys.argv:
        auth = "Bearer gs-pair-" + secrets.token_urlsafe(32)
        with tempfile.NamedTemporaryFile(mode="w", dir=private, delete=False) as f:
            f.write(auth)
        os.replace(f.name,path)
    post("/owner/guppi/pair", "Bearer "+owner, {"fingerprint":hashlib.sha256(auth.encode()).hexdigest()})
    result = post("/mcp",auth,{"jsonrpc":"2.0","id":1,"method":"events/list","params":{}})
    if not result or result["result"]["events"][0]["name"] != "agent.summoned":
        sys.exit("Server pairing unavailable.")
    print("Server paired. Use Summon your agent in Good Shepherd to open a chat visit.",flush=True)
    return path


def prepare(chat=False):
    if private.is_symlink() or private.stat().st_uid != os.getuid() or private.stat().st_mode & 0o077:
        sys.exit("Expected a private local directory.")
    path = private / ("guppi-pair.header" if chat else "guppi.header")
    if path.exists():
        mode = path.lstat()
        if not stat.S_ISREG(mode.st_mode) or mode.st_uid != os.getuid() or mode.st_mode & 0o077:
            sys.exit("Unsafe credential file permissions.")
    if chat:
        return chat_header(path)
    if path.exists():
        auth = path.read_text().strip()
        if re.fullmatch(r"Bearer byoa-[a-zA-Z0-9_-]{43}", auth) and validate(auth):
            return path
    owner = next(line.split("=",1)[1] for line in (root / ".env").read_text().splitlines()
                 if line.startswith("DS_OWNER_TOKEN="))
    invite = post("/owner/cradle/invite-guppi", "Bearer " + owner, {})
    if not invite["visit"]["orientation_only"]:
        sys.exit("Unexpected visit type.")
    auth = "Bearer " + invite["key"]
    if not validate(auth):
        sys.exit("Key unavailable.")
    with tempfile.NamedTemporaryFile(mode="w", dir=private, delete=False) as f:
        f.write(auth)
    os.replace(f.name, path)
    return path


def main():
    tunnel = (private / "guppi-tunnel.id").read_text().strip()
    if not re.fullmatch(r"tunnel_[a-zA-Z0-9_-]+",tunnel) or not runtime.is_file():
        sys.exit("Check Good Shepherd tunnel ID and private tunnel runtime.")
    if "--prepare" in sys.argv:
        prepare("--chat" in sys.argv)
        return
    key = os.environ.pop("OPENAI_API_KEY","").strip()
    if not key and sys.stdin.isatty():
        print("\033]0;Guppi — Paste Key Here\007", end="", flush=True)
        print("\n=== Guppi — Paste Key Here ===\nPress Command-V, then Return. The key stays hidden.", flush=True)
        key = getpass.getpass("Platform key (hidden): ").strip()
        print("\033]0;Guppi — Good Shepherd Tunnel\007", end="", flush=True)
    if not key.startswith("sk-"):
        sys.exit("Missing Platform runtime key.")
    header = prepare("--chat" in sys.argv)
    print("Starting Good Shepherd Cradle. Keep this window open. Control-C stops the tunnel.",flush=True)
    os.execve(runtime, [str(runtime), "run",
        "--control-plane.tunnel-id",tunnel,
        "--control-plane.api-key","env:CONTROL_PLANE_API_KEY",
        "--mcp.server-url","url=http://127.0.0.1:8100/mcp",
        "--mcp.extra-headers","Authorization: file:" + str(header),
        "--mcp.oauth-discovery","disabled",
        "--health.listen-addr","127.0.0.1:0",
        "--log.format","json",
        "--log.level","warn"], {"CONTROL_PLANE_API_KEY":key,"PATH":"/usr/bin:/bin"})


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, KeyError, StopIteration, http.client.HTTPException):
        sys.exit("Check local server availability, tunnel configuration and private file permissions.")
