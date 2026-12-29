"""Run via docker compose exec -T api python -B - < test_cradle_host.py.
Uses short test visits without changing permissions or household settings.
"""
if __name__ == "__main__":
    import os
    import json
    import httpx

    local = httpx.Client(base_url="http://127.0.0.1:8000/cradle/", timeout=12)
    owner = {"x-ds": "dashboard", "authorization": "Bearer " + os.environ["DS_OWNER_TOKEN"]}
    assert local.get("state").status_code == 403
    assert local.get("state", headers={"x-ds":"dashboard","x-gs-owner":"verified"}).status_code == 401
    assert local.get("state", headers={**owner,"origin":"https://invalid.example"}).status_code == 403
    assert local.get("mcp").status_code == 401
    state = local.get("state",headers=owner).raise_for_status().json()
    assert state["title"] == "Good Shepherd"
    assert "server_health" not in state["policy"]["visitor"]
    for role in ("visitor","owner"):
        tools = ["orientation"] if role=="visitor" else ["orientation","server_health"]
        response = local.post("visits", headers=owner,json=dict(label="Local read test",role=role,
                                                                  minutes=1,tools=tools))
        response.raise_for_status()
        visit = response.json()
        auth = {"authorization":"Bearer "+visit["token"], "accept":"application/json, text/event-stream"}
        def rpc(method, **params):
            return local.post("mcp", headers=auth,
                              json={"jsonrpc":"2.0","id":1,"method":method,"params":params}
                              ).raise_for_status().json()["result"]
        try:
            assert local.get("state",headers={**auth,"x-ds":"dashboard"}).status_code==401
            rpc("initialize",protocolVersion="2025-06-18",capabilities={},clientInfo={"name":"test","version":"1"})
            assert [t["name"] for t in rpc("tools/list")["tools"]] == tools
            result = rpc("tools/call",name="server_health",arguments={})
            if role=="visitor":
                assert result.get("isError")
            else:
                assert json.loads(result["content"][0]["text"])["api"]=="ready"
        finally:
            local.delete("visits/"+visit["id"],headers=owner).raise_for_status()
        assert local.get("mcp",headers=auth).status_code==401
    tools = ["orientation","inbox","reply"]
    visit = local.post("visits",headers=owner,json=dict(label="Isolated chat test",role="owner",minutes=1,tools=tools)).raise_for_status().json()
    auth = {"authorization":"Bearer "+visit["token"], "accept":"application/json, text/event-stream"}
    path = "visits/"+visit["id"]
    try:
        def chat(method, **params):
            return local.post("http://127.0.0.1:8000/mcp",headers=auth,json={
                "jsonrpc":"2.0","id":1,"method":method,"params":params}).raise_for_status().json()["result"]
        chat("initialize",protocolVersion="2025-06-18",capabilities={},clientInfo={"name":"test","version":"1"})
        assert [t["name"] for t in chat("tools/list")["tools"]] == tools
        assert chat("tools/call",name="server_health",arguments={}).get("isError")
        local.post(path+"/messages",headers=owner,json={"text":"ping"}).raise_for_status()
        assert json.loads(chat("tools/call",name="inbox",arguments={})["content"][0]["text"])[0]["text"]=="ping"
        chat("tools/call",name="reply",arguments={"text":"pong"})
        assert local.get(path+"/messages",headers=owner).json()[-1]["text"]=="pong"
    finally:
        local.delete(path,headers=owner).raise_for_status()
    assert local.get("http://127.0.0.1:8000/mcp",headers=auth).status_code==401
    print("Good Shepherd admin boundary, MCP scope, live status and revocation passed")
