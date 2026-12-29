"""Run in the API container via stdin. Isolated HTTP server and temporary tables."""
if __name__ == "__main__":
    from contextlib import asynccontextmanager, nullcontext
    from unittest.mock import patch
    from uuid import uuid4
    import os
    import logging
    from fastapi.testclient import TestClient
    import main
    import cradle

    logging.disable(logging.INFO)

    @asynccontextmanager
    async def isolated(app):
        async with cradle.mcp.session_manager.run():
            yield

    main.app.router.lifespan_context = isolated
    owner = {"x-ds":"dashboard", "authorization":"Bearer " + os.environ["DS_OWNER_TOKEN"]}
    # Reuse one connection so nested summary reads see the same temporary tables.
    # The outer delegation has already inserted a receipt in this transaction.
    class TemporaryTables:
        def execute(self, sql, *args):
            if not sql.startswith("SET TRANSACTION"):
                return db.execute(sql, *args)

    with main.database() as db, patch.object(main, "database", return_value=nullcontext(TemporaryTables())), \
            TestClient(main.app, base_url="http://127.0.0.1:8100") as client:
        for table in ("service_monitor", "service_incidents", "delegations", "activity", "devices","boundary_rules"):
            db.execute(f"CREATE TEMP TABLE {table} (LIKE public.{table} INCLUDING ALL)")
        db.execute("ALTER TABLE activity ALTER COLUMN id DROP DEFAULT")
        db.execute("ALTER TABLE activity ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY")
        db.execute("INSERT INTO service_monitor(singleton,first_check,last_check) VALUES(true,now(),now())")
        assert client.post("/mcp",headers=owner).status_code == 401
        assert client.post("/owner/cradle/invite",headers={"x-ds":"dashboard"}).status_code == 401
        invite = client.post("/owner/cradle/invite",headers=owner).json()
        headers = {"authorization":"Bearer "+invite["key"],"accept":"application/json, text/event-stream"}
        assert client.post("/mcp",headers={**headers,"origin":"http://localhost"}).status_code == 403

        def rpc(method, **params):
            response = client.post("/mcp", headers=headers, json={
                "jsonrpc":"2.0","id":1,"method":method,"params":params})
            assert response.status_code == 200, response.text
            return response.json()["result"]

        def tool(name, **arguments):
            result = rpc("tools/call", name=name, arguments=arguments)
            assert not result.get("isError"), result
            import json
            return json.loads(result["content"][0]["text"])

        rpc("initialize",protocolVersion="2025-06-18",capabilities={},clientInfo={"name":"test","version":"1"})
        assert {t["name"] for t in rpc("tools/list")["tools"]} == {
            "orientation","check","instruments","navigate","propose","receipt"}
        assert tool("orientation")["shared_panel"] is None
        assert "services" in tool("instruments")
        for topic in ("devices","boundaries","service history","vpn","network status","daily report"):
            assert tool("check",topic=topic)["status"]=="completed"
        assert rpc("tools/call",name="navigate",arguments={"page":"vpn"})["isError"]
        def share(page="overview",tab=str(uuid4())):
            return client.post("/owner/cradle-view",headers=owner,json={
                "actor":invite["visit"]["actor"],"tab":tab,"page":page}).json()["open"]
        assert share() is None
        assert tool("orientation")["shared_panel"]=="overview"
        tool("navigate",page="vpn")
        assert share()=="vpn" and share() is None
        share(None)
        identifier = str(uuid4())
        proposal = dict(request_id=identifier, command="Set service checks to 120 seconds")
        assert tool("propose",**proposal)["status"]=="pending"
        assert tool("propose",**proposal)["status"]=="pending"
        review="/owner/review/"+identifier
        assert client.post(review,headers={**headers,"x-ds":"dashboard"},json={"decision":"approve"}).status_code==401
        assert db.execute("SELECT interval_seconds FROM service_monitor").fetchone()["interval_seconds"]==90
        assert client.post(review,headers=owner,json={"decision":"approve"}).json()["status"]=="executed"
        assert tool("receipt",request_id=identifier)["status"]=="executed"
        assert client.post("/owner/cradle/revoke",headers=owner).is_success
        assert client.post("/mcp",headers=headers).status_code==401
        print("MCP handshake, six tools, sharing, approvals and revocation passed.")
