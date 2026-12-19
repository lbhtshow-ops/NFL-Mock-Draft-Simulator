"""V25.7 Render probe (design §6). Read-only: no database access, no environment variables printed, no network.
Writes one temporary file in the system temp folder and deletes it. Paste into the Render Shell of lbht-mds-api.

Reports: Node availability and version, CPU and memory limits from the container, current memory use, Python version,
a small CPU benchmark (to compare with the local machine), Node start-up time, and two safety tests:
- a Node process that runs too long is stopped on time;
- a Node process capped at a small heap (32 MB) is stopped by V8 when it goes over, and the probe carries on.
The heap test runs only when at least 250 MB is free, and uses a small cap so it never comes near the service's limit.
Prints one JSON line at the end; copy that line back.
"""
import json, os, platform, shutil, subprocess, sys, tempfile, time

out = {"probe": "LBHT_V257_RENDER_PROBE_1", "python": platform.python_version(), "machine": platform.machine(), "cpus_visible": os.cpu_count()}


def read(path):
    try:
        with open(path) as handle:
            return handle.read().strip()
    except OSError:
        return None


limit = read("/sys/fs/cgroup/memory.max") or read("/sys/fs/cgroup/memory/memory.limit_in_bytes")
used = read("/sys/fs/cgroup/memory.current") or read("/sys/fs/cgroup/memory/memory.usage_in_bytes")
mb = lambda v: round(int(v) / 1048576) if v and v.isdigit() else v
out["memory_limit_mb"] = mb(limit)
out["memory_used_mb"] = mb(used)
out["memory_peak_mb"] = mb(read("/sys/fs/cgroup/memory.peak"))
out["memory_free_mb"] = (mb(limit) - mb(used)) if isinstance(mb(limit), int) and isinstance(mb(used), int) else None
out["cgroup"] = "v2" if read("/sys/fs/cgroup/memory.max") is not None else ("v1" if read("/sys/fs/cgroup/memory/memory.limit_in_bytes") else "none")
out["cpu_max"] = read("/sys/fs/cgroup/cpu.max") or read("/sys/fs/cgroup/cpu/cpu.cfs_quota_us")
meminfo = read("/proc/meminfo") or ""
out["host_mem_available_mb"] = next((round(int(line.split()[1]) / 1024) for line in meminfo.splitlines() if line.startswith("MemAvailable:")), None)
out["tmp_free_mb"] = round(shutil.disk_usage(tempfile.gettempdir()).free / 1048576)

node = shutil.which("node")
out["node_path"] = node
if node:
    out["node_version"] = subprocess.run([node, "--version"], capture_output=True, text=True, timeout=20).stdout.strip()
    began = time.perf_counter()
    subprocess.run([node, "-e", "0"], capture_output=True, timeout=30)
    out["node_start_ms"] = round(1000 * (time.perf_counter() - began))
    bench = (
        "const t=process.hrtime.bigint();let s=0;for(let r=0;r<40;r++){const rows=[];"
        "for(let i=0;i<450;i++)rows.push({id:i,name:'player'+i,position:['QB','WR','EDGE','CB'][i%4],rank:i+1,"
        "grade:(i*7919)%100,college:'school'+(i%90),notes:'x'.repeat(40)});"
        "const back=JSON.parse(JSON.stringify(rows));back.sort((a,b)=>a.grade-b.grade||a.id-b.id);s+=back[0].id;}"
        "console.log(JSON.stringify({ms:Number(process.hrtime.bigint()-t)/1e6,s,rss:process.memoryUsage().rss}))"
    )
    runs = [json.loads(subprocess.run([node, "-e", bench], capture_output=True, text=True, timeout=60).stdout) for _ in range(3)]
    out["node_bench_ms"] = round(min(r["ms"] for r in runs), 1)
    out["node_idle_rss_mb"] = round(min(r["rss"] for r in runs) / 1048576)

    began = time.perf_counter()
    proc = subprocess.Popen([node, "-e", "for(;;){}"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        proc.wait(timeout=1)
        out["timeout_test"] = "EXITED_EARLY"
    except subprocess.TimeoutExpired:
        proc.kill()
        proc.wait(timeout=10)
        out["timeout_test"] = "STOPPED_ON_TIME" if time.perf_counter() - began < 5 else "SLOW_TO_STOP"

    free = out["memory_free_mb"] if isinstance(out["memory_free_mb"], int) else out["host_mem_available_mb"]
    if (isinstance(free, int) and free >= 250) or os.environ.get("LBHT_PROBE_LOCAL_TEST") == "1":
        script = os.path.join(tempfile.gettempdir(), f"lbht-v257-probe-{os.getpid()}.js")
        with open(script, "w") as handle:
            handle.write("const keep=[];for(;;){keep.push(new Array(100000).fill(keep.length));}\n")
        try:
            began = time.perf_counter()
            done = subprocess.run([node, "--max-old-space-size=32", script], capture_output=True, text=True, timeout=60)
            text = done.stderr or ""
            out["heap_cap_test"] = "STOPPED_BY_HEAP_CAP" if done.returncode != 0 and ("heap" in text.lower() or "memory" in text.lower()) else f"UNEXPECTED_EXIT_{done.returncode}"
            out["heap_cap_test_seconds"] = round(time.perf_counter() - began, 1)
        except subprocess.TimeoutExpired:
            out["heap_cap_test"] = "DID_NOT_STOP"
        finally:
            os.remove(script)
    else:
        out["heap_cap_test"] = f"SKIPPED_LOW_MEMORY_{free}"
    used_after = read("/sys/fs/cgroup/memory.current") or read("/sys/fs/cgroup/memory/memory.usage_in_bytes")
    out["memory_used_after_mb"] = mb(used_after)
else:
    out["node_version"] = None

print(json.dumps(out, separators=(",", ":")))
