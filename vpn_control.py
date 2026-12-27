"""Local companion for the existing two-container lab. No inbound listener."""
from pathlib import Path
import json
import subprocess
import time
import urllib.request
import fcntl
from concurrent.futures import ThreadPoolExecutor

root = Path(__file__).resolve().parent


def measure(kind, docker):
    try:
        if kind == "internet":
            command = ["/usr/bin/networkQuality","-c","-M","15"]
            result = json.loads(subprocess.check_output(command,timeout=45))
            down = result["dl_throughput"] if "dl_throughput" in result else result["downlink_capacity"]
            up = result["ul_throughput"] if "ul_throughput" in result else result["uplink_capacity"]
            return {"kind":kind,"down":down/1e6,"up":up/1e6}
        command = docker + ["exec","-T","vpn-client","/probe","speed"]
        result = json.loads(subprocess.check_output(command,cwd=root,timeout=35))
        if result["ok"]:
            return {"kind":kind,"down":result["down"],"up":result["up"]}
    except (OSError,KeyError,ValueError,TypeError,subprocess.SubprocessError):
        pass
    return {"kind":kind,"down":0,"up":0}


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
        executor = ThreadPoolExecutor(max_workers=1)
        test = None
        state = running()
        checked = time.monotonic()
        while True:
            if time.monotonic()-checked > 30:
                state = running()
                checked = time.monotonic()
            speed = test.result() if test and test.done() else None
            request = urllib.request.Request("http://127.0.0.1:8100/vpn-worker",
                json.dumps({"running":state,"speed":speed}).encode(),
                {"Authorization":"Bearer "+token,"Content-Type":"application/json"})
            try:
                with urllib.request.urlopen(request,timeout=5) as response:
                    action = json.load(response)["action"]
            except (OSError, ValueError):
                return
            if speed:
                test = None
            if action in ("internet","tunnel") and test is None:
                test = executor.submit(measure,action,docker)
            if action in ("start","stop"):
                subprocess.run(docker+[action,"vpn-client"],cwd=root,timeout=30)
                state = running()
            time.sleep(2)


if __name__ == "__main__":
    run()
