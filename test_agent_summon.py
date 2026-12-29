"""Run inside the API container. Temporary database and mock receiver only."""
import base64
import hashlib
import json
import os
import secrets
from contextlib import nullcontext
from unittest.mock import patch

import httpx
from fastapi import FastAPI
from fastapi.testclient import TestClient
import agent_summon as a
import main

if __name__ == "__main__":
    app = FastAPI()
    auth = {"authorization":"Bearer gs-pair-"+secrets.token_urlsafe(32)}
    owner = {"authorization":"Bearer "+os.environ["DS_OWNER_TOKEN"]}
    params = dict(name=a.EVENT,arguments={},delivery=dict(mode="webhook",url="https://chatgpt.com/test",
                  secret="whsec_"+base64.b64encode(secrets.token_bytes(32)).decode()))
    recorded = []
    def receiver(sub, event):
        recorded.append(event)
        return 200,json.dumps(event)
    class FakeRoom:
        def __init__(self,**kwargs): pass
        def __enter__(self): return self
        def __exit__(self,*args): pass
        def get(self,path):
            return httpx.Response(200,json={"visits":[]},request=httpx.Request("GET","http://test"))
        def post(self,path,json):
            assert sorted(json["tools"])==["inbox","orientation","reply"]
            return httpx.Response(201,json={"token":"test","id":"test","expires":9999999999999},
                                  request=httpx.Request("POST","http://test"))
    with main.database() as db:
        db.execute("CREATE TEMP TABLE guppi_pair (LIKE public.guppi_pair INCLUDING ALL)")
        a.install(app,lambda:nullcontext(db),"/dev/null")
        with TestClient(app,base_url="http://127.0.0.1:8000") as client:
            def rpc(method,args={}):
                return client.post("/paired-mcp",headers=auth,json=dict(id=1,jsonrpc="2.0",method=method,params=args))
            assert rpc("events/list").status_code==401
            digest=hashlib.sha256(auth["authorization"].encode()).hexdigest()
            client.post("/owner/guppi/pair",headers=owner,json={"fingerprint":digest}).raise_for_status()
            assert rpc("events/list").json()["result"]["events"] == [a.DEFINITION]
            assert rpc("tools/list").json()["result"]["tools"] == []
            assert rpc("tools/call",{"name":"inbox"}).status_code==403
            with patch.object(a,"deliver",return_value=(200,b'{"challenge":"wrong"}')):
                assert rpc("events/subscribe",params).json()["error"]["code"]==-32015
            with patch.object(a,"deliver",receiver),patch.object(a.httpx,"Client",FakeRoom):
                sid=rpc("events/subscribe",params).json()["result"]["id"]
                assert recorded[0]["type"]=="verification"
                assert client.post("/owner/guppi/summon",headers=owner).json()["status"]=="sent"
                assert recorded[1]["data"]=={} and recorded[1]["name"]==a.EVENT
                assert rpc("events/unsubscribe",dict(id=sid)).json()["result"]=={}
    print("Pairing, event discovery, verification, summon and unsubscribe passed.")
