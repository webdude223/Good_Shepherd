"""Measure only the API container and its filesystem, without Docker socket access."""
from pathlib import Path
import shutil
import time


def cpu_seconds():
    for line in Path("/sys/fs/cgroup/cpu.stat").read_text().splitlines():
        name, value = line.split()
        if name == "usage_usec":
            return int(value) / 1_000_000
    raise ValueError()


def snapshot():
    disk = shutil.disk_usage("/")
    data = {"disk_used":disk.used, "disk_total":disk.total, "cpu_cores":None, "memory":None}
    try:
        data["memory"] = int(Path("/sys/fs/cgroup/memory.current").read_text())
        start = time.monotonic()
        initial = cpu_seconds()
        time.sleep(0.25)
        data["cpu_cores"] = round((cpu_seconds() - initial) / (time.monotonic() - start), 3)
    except (OSError, ValueError):
        pass
    return data
