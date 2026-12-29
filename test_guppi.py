"""Container-only test, no dashboard actions or database writes."""
if __name__ == "__main__":
    import json
    import os
    from contextlib import asynccontextmanager
    from unittest.mock import patch
    from fastapi.testclient import TestClient
    import main
    import cradle

    @asynccontextmanager
    async def isolated(app):
        async with cradle.mcp.session_manager.run(), cradle.proof.session_manager.run():
            yield

    main.app.router.lifespan_context = isolated
    owner = {"x-ds": "dashboard", "authorization": "Bearer " + os.environ["DS_OWNER_TOKEN"]}
    with TestClient(main.app, base_url="http://127.0.0.1:8100") as client:
        invite = client.post("/owner/cradle/invite-guppi", headers=owner).json()
        headers = {"authorization": "Bearer " + invite["key"], "accept": "application/json, text/event-stream"}
        assert invite["visit"]["orientation_only"]
        assert client.get("/owner/overview", headers={**headers, "x-ds":"dashboard"}).status_code == 401

        def rpc(method, **params):
            return client.post("/mcp", headers=headers, json={
                "jsonrpc":"2.0", "id":1, "method":method, "params":params})

        rpc("initialize", protocolVersion="2025-06-18", capabilities={},
            clientInfo={"name":"test","version":"1"}).raise_for_status()
        tools = rpc("tools/list").json()["result"]["tools"]
        assert [t["name"] for t in tools] == ["orientation"]
        assert tools[0]["annotations"]["readOnlyHint"]
        assert cradle.status()["seen"] == 0
        headers["X-DS"] = "mcp"
        rpc("tools/call", name="orientation", arguments={}).json()["result"]
        assert cradle.status()["seen"] == 0
        headers.pop("X-DS")
        result = rpc("tools/call", name="orientation", arguments={}).json()["result"]
        assert cradle.status()["seen"] > 0
        assert json.loads(result["content"][0]["text"])["scope"] == "orientation-only"
        with patch.object(cradle,"time",return_value=invite["visit"]["expires"]):
            assert rpc("tools/list").status_code==401
        client.post("/owner/cradle/revoke",headers=owner).raise_for_status()
        assert rpc("tools/list").status_code==401
        print("Orientation-only discovery, read, expiry and revocation passed.")
