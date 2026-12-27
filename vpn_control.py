"""Local companion for the existing two-container lab. No inbound listener."""
from pathlib import Path
import json
import subprocess
import time
import urllib.request
import fcntl

root = Path(__file__).resolve().parent


def run():
    with (root / ".vpn-helper.lock").open("a") as lock:
        try:
            fcntl.flock(lock,fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return
        token = next(line.partition("=")[2] for line in (root/".env").read_text().splitlines()
                     if line.startswith("DS_VPN_WORKER="))
        docker = ["docker","--context","desktop-linux","compose","-f","compose.yaml","--env-file",".env"]
        def running():
            return bool(subprocess.check_output(docker+["ps","--status","running","-q","vpn-client"],
                                                cwd=root,timeout=10).strip())
        state = running()
        checked = time.monotonic()
        while True:
            if time.monotonic()-checked > 30:
                state = running()
                checked = time.monotonic()
            request = urllib.request.Request("http://127.0.0.1:8100/vpn-worker",
                json.dumps({"running":state}).encode(),
                {"Authorization":"Bearer "+token,"Content-Type":"application/json"})
            try:
                with urllib.request.urlopen(request,timeout=5) as response:
                    action = json.load(response)["action"]
            except (OSError, ValueError):
                return
            if action in ("start","stop"):
                subprocess.run(docker+[action,"vpn-client"],cwd=root,timeout=30)
                state = running()
            time.sleep(2)


if __name__ == "__main__":
    run()
