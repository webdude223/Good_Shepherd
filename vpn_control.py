"""Local companion for the existing two-container lab. No inbound listener."""
from pathlib import Path
import json
import subprocess
import time
import urllib.request
import fcntl
from concurrent.futures import ThreadPoolExecutor

root = Path(__file__).resolve().parent


def counters(interface):
    output = subprocess.check_output(["/usr/sbin/netstat","-ibn","-I",interface],timeout=2,text=True)
    for line in output.splitlines():
        parts=line.split()
        if len(parts)>=10 and parts[0]==interface and parts[2].startswith("<Link"):
            return time.monotonic(),int(parts[6]),int(parts[9])
    raise ValueError("No interface counters")


def measure(kind, docker, live):
    try:
        if kind == "internet":
            command = ["/usr/bin/networkQuality","-c","-M","15"]
            # Apple reports its final capacity at exit. Show actual interface
            # throughput while waiting, keeping unrelated traffic out of history.
            with subprocess.Popen(command,stdout=subprocess.PIPE) as proc:
                deadline=time.monotonic()+45
                try:
                    route=subprocess.check_output(["/sbin/route","-n","get","default"],text=True,timeout=2)
                    interface=next(x.split()[-1] for x in route.splitlines() if "interface:" in x)
                    previous=counters(interface)
                    while proc.poll() is None and time.monotonic()<deadline:
                        time.sleep(.35)
                        now=counters(interface)
                        elapsed=now[0]-previous[0]
                        rates=[max(0,(now[i]-previous[i])*8/elapsed/1e6) for i in (1,2)]
                        live["sample"]=dict(kind=kind,down=rates[0],up=rates[1])
                        previous=now
                except (StopIteration,OSError,ValueError,subprocess.SubprocessError):
                    pass
                try:
                    result=json.loads(proc.communicate(timeout=max(1,deadline-time.monotonic()))[0])
                except subprocess.TimeoutExpired:
                    proc.kill()
                    proc.wait()
                    raise
            down = result["dl_throughput"] if "dl_throughput" in result else result["downlink_capacity"]
            up = result["ul_throughput"] if "ul_throughput" in result else result["uplink_capacity"]
            return {"kind":kind,"down":down/1e6,"up":up/1e6}
        command = docker + ["exec","-T","vpn-client","/probe","speed"]
        samples=[]
        for _ in range(4):
            result=json.loads(subprocess.check_output(command,cwd=root,timeout=10))
            if not result["ok"]:
                break
            live["sample"]=dict(kind=kind,down=result["down"],up=result["up"])
            samples.append(live["sample"])
        if samples:
            return dict(kind=kind, **{key:sum(s[key] for s in samples)/len(samples) for key in ("down","up")})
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
        live = {}
        state = running()
        checked = time.monotonic()
        while True:
            if time.monotonic()-checked > 30:
                state = running()
                checked = time.monotonic()
            speed = test.result() if test and test.done() else None
            request = urllib.request.Request("http://127.0.0.1:8100/vpn-worker",
                json.dumps({"running":state,"speed":speed,"sample":live.get("sample") if test and not speed else None}).encode(),
                {"Authorization":"Bearer "+token,"Content-Type":"application/json"})
            try:
                with urllib.request.urlopen(request,timeout=5) as response:
                    action = json.load(response)["action"]
            except (OSError, ValueError):
                return
            if speed:
                test = None
            if action in ("internet","tunnel") and test is None:
                live.clear()
                test = executor.submit(measure,action,docker,live)
            if action in ("start","stop"):
                subprocess.run(docker+[action,"vpn-client"],cwd=root,timeout=30)
                state = running()
            time.sleep(.35 if test else 2)


if __name__ == "__main__":
    run()
