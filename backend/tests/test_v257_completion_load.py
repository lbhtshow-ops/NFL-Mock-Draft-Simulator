"""V25.7 memory and speed under load (design §5.4 and §9 test 10). Local only, against a disposable PostgreSQL server.

The real backend (gate, pick-save route, capture, grading worker, Node grader) runs in this process on 127.0.0.1 with a
stand-in sign-in for one fake tester. Real local test drafts are cloned so each wave has its own drafts, and each
draft's final pick is saved over HTTP:
- wave "spread": 50 final picks within 10 seconds (one every 0.2 s); wave "burst": 50 final picks at once;
- each wave runs twice, with capture off (today's cost) and with capture on (the V25.7 cost);
Acceptance: every completion request succeeds; every captured draft is graded (one stored grade each); in the spread
wave (the design's case) capture adds at most 150 ms at the 95th percentile (decision D5); the backend plus the grader
stay under 75% of the service memory limit (V257_MEMORY_LIMIT_MB, default 512). The burst wave's added time is
reported, not judged: 50 final picks in the same instant is beyond the design's case. This process also runs the test
client, so its memory is an overestimate.
V257_EMULATE_RENDER=1 (Windows): before anything starts, this process and its children (the Node grader) are capped at
the CPU the Render probe measured (half a CPU about 4.4 times slower than this machine, design §13), so the timings
approximate Render's. The test client shares the cap, which makes both waves slower by the same amount.
Then: a grader forced past its memory cap is killed, stores nothing and the job is graded on retry; with the memory
limit forced to 0 the grader is replaced after every job and every grade is still stored; and a job captured before a
weekly grader update is graded with the earlier grader (even when the worker captures it after the update) while a
later job uses the new one (design §3.1; the test grader file and current.json change are removed again).

Usage: V257_REHEARSAL_SERVER_URL=postgresql+psycopg2://user@127.0.0.1:PORT/postgres V257_SOURCE_SQLITE=path.sqlite \
       python backend/tests/test_v257_completion_load.py
"""
import asyncio
import json
import os
import subprocess
import sys
import threading
import time

from sqlalchemy import Boolean, create_engine, inspect, text
from sqlalchemy.engine import make_url

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, ROOT)
SERVER = os.environ.get("V257_REHEARSAL_SERVER_URL")
SOURCE = os.environ.get("V257_SOURCE_SQLITE")
if not SERVER or not SOURCE:
    print("SKIP: set V257_REHEARSAL_SERVER_URL (disposable local PostgreSQL) and V257_SOURCE_SQLITE")
    sys.exit(0)
if make_url(SERVER).host not in {"127.0.0.1", "localhost", "::1"}:
    raise SystemExit("Refusing: V257_REHEARSAL_SERVER_URL must be a loopback host")
RENDER_BENCH_MS, LOCAL_BENCH_MS = 91.4, 20.7  # design §13


def emulate_render_cpu():
    """Cap this process and its future children at the Render probe's CPU (Windows job object hard cap)."""
    import ctypes
    from ctypes import wintypes
    kernel32 = ctypes.windll.kernel32
    kernel32.CreateJobObjectW.restype = wintypes.HANDLE
    kernel32.SetInformationJobObject.argtypes = [wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p, wintypes.DWORD]
    kernel32.GetCurrentProcess.restype = wintypes.HANDLE
    kernel32.AssignProcessToJobObject.argtypes = [wintypes.HANDLE, wintypes.HANDLE]

    class CpuRate(ctypes.Structure):
        _fields_ = [("ControlFlags", wintypes.DWORD), ("CpuRate", wintypes.DWORD)]

    cores = LOCAL_BENCH_MS / RENDER_BENCH_MS  # share of one local CPU
    rate = CpuRate(0x1 | 0x4, max(1, round(cores / os.cpu_count() * 10000)))  # ENABLE | HARD_CAP, in 1/100 of a percent
    job = kernel32.CreateJobObjectW(None, None)
    if not (job and kernel32.SetInformationJobObject(job, 15, ctypes.byref(rate), ctypes.sizeof(rate))
            and kernel32.AssignProcessToJobObject(job, kernel32.GetCurrentProcess())):
        raise SystemExit("Could not apply the CPU cap")
    return cores


if os.environ.get("V257_EMULATE_RENDER") == "1":
    share = emulate_render_cpu()
    import shutil as _shutil
    bench = ("const t=process.hrtime.bigint();let s=0;for(let r=0;r<40;r++){const rows=[];for(let i=0;i<450;i++)rows.push({id:i,name:'player'+i,"
             "position:['QB','WR','EDGE','CB'][i%4],rank:i+1,grade:(i*7919)%100,college:'school'+(i%90),notes:'x'.repeat(40)});"
             "const back=JSON.parse(JSON.stringify(rows));back.sort((a,b)=>a.grade-b.grade||a.id-b.id);s+=back[0].id;}"
             "console.log(Number(process.hrtime.bigint()-t)/1e6)")
    node = os.environ.get("LBHT_NODE_PATH") or _shutil.which("node")
    measured = min(float(subprocess.run([node, "-e", bench], capture_output=True, text=True).stdout) for _ in range(3))
    print(f"info: Render emulation on: {share:.2f} of one local CPU; probe benchmark {measured:.0f} ms (Render {RENDER_BENCH_MS} ms)")
LIMIT_MB = int(os.environ.get("V257_MEMORY_LIMIT_MB", "512"))
WAVE, PORT, TEST_USER = 50, 8031, "00000000-0000-4000-8000-0000000010ad"
DB_NAME = "v257_completion_load"
URL = make_url(SERVER).set(database=DB_NAME).render_as_string(hide_password=False)
os.environ.update(DATABASE_URL=URL, LBHT_LOCAL_DATABASE_MODE="false", LBHT_PRIVATE_BETA_OWNER_USER_IDS=TEST_USER,
                  LBHT_P28_DURABLE_TRANSACTION_SCHEMA_ENABLED="true", EVALUATION_SERVER_GRADING="on")
os.environ.pop("EVALUATION_SERVER_CAPTURE", None)

admin = create_engine(SERVER, isolation_level="AUTOCOMMIT")
with admin.connect() as conn:
    conn.execute(text(f"DROP DATABASE IF EXISTS {DB_NAME} WITH (FORCE)"))
    conn.execute(text(f"CREATE DATABASE {DB_NAME}"))
done = subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], cwd=ROOT, capture_output=True, text=True,
                      env={**os.environ, "LBHT_LOCAL_DATABASE_MODE": ""})
if done.returncode:
    raise SystemExit(done.stdout + done.stderr)

import httpx  # noqa: E402
import uvicorn  # noqa: E402
from backend.apps import evaluation_jobs, evaluation_worker, models, promotion_authorization  # noqa: E402
from backend.apps.P27B3B1_lbht_identity_rc2 import IdentityRejected, VerifiedLBHTIdentity  # noqa: E402


def _local_identity(authorization, provider_url=None, public_key=None, transport=None):
    if authorization != "Bearer local-test-token":
        raise IdentityRejected("Authentication verification failed")
    return VerifiedLBHTIdentity(user_id=TEST_USER)


promotion_authorization._trusted_auth_config = lambda: ("https://localtest.supabase.co", "local-anon")
promotion_authorization.verify_lbht_identity = _local_identity
from backend import main  # noqa: E402

results = []


def check(name, condition, detail=""):
    results.append((name, bool(condition)))
    print(("PASS " if condition else "FAIL ") + name + (f" ({detail})" if detail and not condition else ""))


# ---- memory of this process (backend + test client), sampled every 50 ms ----
def rss_bytes() -> int:
    if sys.platform == "win32":
        import ctypes
        from ctypes import wintypes

        class Counters(ctypes.Structure):
            _fields_ = [("cb", wintypes.DWORD), ("PageFaultCount", wintypes.DWORD)] + [
                (name, ctypes.c_size_t) for name in ("PeakWorkingSetSize", "WorkingSetSize", "QuotaPeakPagedPoolUsage",
                                                     "QuotaPagedPoolUsage", "QuotaPeakNonPagedPoolUsage",
                                                     "QuotaNonPagedPoolUsage", "PagefileUsage", "PeakPagefileUsage")]
        counters = Counters(); counters.cb = ctypes.sizeof(Counters)
        current = ctypes.windll.kernel32.GetCurrentProcess
        current.restype = wintypes.HANDLE
        info = ctypes.windll.psapi.GetProcessMemoryInfo
        info.argtypes = [wintypes.HANDLE, ctypes.c_void_p, wintypes.DWORD]
        if not info(current(), ctypes.byref(counters), counters.cb):
            raise OSError("GetProcessMemoryInfo failed")
        return counters.WorkingSetSize
    with open("/proc/self/status") as status:
        return next(int(line.split()[1]) * 1024 for line in status if line.startswith("VmRSS:"))


peak = {"rss": 0}
sampling = threading.Event()


def sample():
    while not sampling.is_set():
        peak["rss"] = max(peak["rss"], rss_bytes())
        time.sleep(0.05)


# ---- test drafts: real local drafts, cloned so every wave has its own ----
engine = create_engine(URL)
source = create_engine(f"sqlite:///{SOURCE}")
pg = inspect(engine)
with source.connect() as src:
    templates = [row[0] for row in src.execute(text(
        "SELECT m.id FROM mock_drafts m JOIN mock_draft_picks p ON p.mock_draft_id = m.id GROUP BY m.id "
        "HAVING sum(p.player_id IS NULL) = 0 ORDER BY count(p.id) DESC, m.id"))][:14]


def copy(table, where=""):
    columns = {c["name"]: c for c in pg.get_columns(table)}
    with source.connect() as src:
        names = [r[1] for r in src.execute(text(f"PRAGMA table_info({table})")) if r[1] in columns]
        rows = [dict(zip(names, row)) for row in src.execute(text(f"SELECT {', '.join(names)} FROM {table} {where}"))]
    for row in rows:
        for name, value in row.items():
            if isinstance(columns[name]["type"], Boolean) and value is not None:
                row[name] = bool(value)
            elif columns[name]["type"].__class__.__name__ == "ARRAY" and isinstance(value, str):
                row[name] = json.loads(value)
    if rows:
        with engine.begin() as conn:
            conn.execute(models.Base.metadata.tables[table].insert(), rows)
            if "id" in columns:
                conn.execute(text(f"SELECT setval(pg_get_serial_sequence('{table}', 'id'), (SELECT max(id) FROM {table}))"))


ids = ",".join(map(str, templates))
for table, where in [("teams", ""), ("players", "WHERE year = 2027"), ("draft_picks", ""), ("mock_drafts", f"WHERE id IN ({ids})"),
                     ("mock_draft_picks", f"WHERE mock_draft_id IN ({ids})"), ("user_controlled_teams", f"WHERE mock_draft_id IN ({ids})"),
                     ("draft_capital_assets", f"WHERE mock_draft_id IN ({ids})")]:
    copy(table, where)
tables = models.Base.metadata.tables
CHILDREN = ("mock_draft_picks", "user_controlled_teams", "draft_capital_assets")
with engine.connect() as conn:
    template_rows = {t: conn.execute(tables["mock_drafts"].select().where(tables["mock_drafts"].c.id == t)).mappings().one() for t in templates}
    child_rows = {(name, t): [dict(r) for r in conn.execute(tables[name].select().where(tables[name].c.mock_draft_id == t)).mappings()]
                  for name in CHILDREN for t in templates}


def clone_wave(count):
    """New drafts copied from the templates, each with its final pick not yet made. Returns [(pick_id, player_id)]."""
    finals = []
    with engine.begin() as conn:
        for n in range(count):
            template = templates[n % len(templates)]
            draft = {k: v for k, v in template_rows[template].items() if k != "id"}
            draft.update(owner_user_id=TEST_USER, completed_at=None, name=f"load {n}")
            new_id = conn.execute(tables["mock_drafts"].insert().values(**draft).returning(tables["mock_drafts"].c.id)).scalar()
            for name in CHILDREN:
                rows = [{**{k: v for k, v in row.items() if k != "id"}, "mock_draft_id": new_id} for row in child_rows[(name, template)]]
                if rows:
                    conn.execute(tables[name].insert(), rows)
            last = conn.execute(text(
                "SELECT p.id, p.player_id FROM mock_draft_picks p JOIN draft_picks d ON d.id = p.draft_pick_id "
                "WHERE p.mock_draft_id = :d ORDER BY d.pick_number DESC LIMIT 1"), {"d": new_id}).one()
            conn.execute(text("UPDATE mock_draft_picks SET player_id = NULL WHERE id = :p"), {"p": last.id})
            finals.append((last.id, last.player_id, new_id))
    return finals


async def wave(finals, spacing):
    async with httpx.AsyncClient(base_url=f"http://127.0.0.1:{PORT}", headers={"Authorization": "Bearer local-test-token"}, timeout=60) as client:
        async def one(index, pick_id, player_id):
            await asyncio.sleep(index * spacing)
            began = time.perf_counter()
            response = await client.put(f"/mock_draft_picks/{pick_id}", json={"player_id": player_id})
            return response.status_code, time.perf_counter() - began
        return await asyncio.gather(*(one(i, p, player) for i, (p, player, _d) in enumerate(finals)))


def p95(values):
    ordered = sorted(values)
    return ordered[max(0, int(round(0.95 * len(ordered))) - 1)]


def queue_empty():
    with engine.connect() as conn:
        return not conn.execute(text("SELECT (SELECT count(*) FROM draft_evaluation_inputs WHERE job_state IN ('PENDING', 'RUNNING')) "
                                     "+ (SELECT count(*) FROM evaluation_capture_requests WHERE state = 'PENDING')")).scalar()


# ---- run the backend ----
config = uvicorn.Config(main.app, host="127.0.0.1", port=PORT, log_level="warning", lifespan="on")
server = uvicorn.Server(config)
thread = threading.Thread(target=server.run, daemon=True)
thread.start()
for _ in range(100):
    if server.started:
        break
    time.sleep(0.1)
check("backend started with the grading worker", server.started and main._grading_worker.thread is not None and main._grading_worker.thread.is_alive())
waves = {name: clone_wave(WAVE) for name in ("spread-off", "burst-off", "spread-on", "burst-on")}
print(f"info: {len(templates)} template drafts cloned into {4 * WAVE} test drafts; process memory before the waves {rss_bytes() / 1048576:.0f} MB")
threading.Thread(target=sample, daemon=True).start()
timings, statuses, drain = {}, {}, {}
for name, finals in waves.items():
    os.environ["EVALUATION_SERVER_CAPTURE"] = "on" if name.endswith("-on") else "off"
    outcome = asyncio.run(wave(finals, 0.2 if name.startswith("spread") else 0.0))
    statuses[name] = [status for status, _ in outcome]
    timings[name] = [seconds for _, seconds in outcome]
    if name.endswith("-on"):
        began = time.perf_counter()
        while not queue_empty() and time.perf_counter() - began < 180:
            time.sleep(0.25)
        drain[name] = time.perf_counter() - began
grader_peak = main._grading_worker.grader.max_rss
sampling.set()
server.should_exit = True
thread.join(timeout=30)

for name in waves:
    check(f"{name}: all {WAVE} completion requests succeeded", statuses[name] == [200] * WAVE, f"{statuses[name]}")
with engine.connect() as conn:
    for name in ("spread-on", "burst-on"):
        drafts = [d for _p, _player, d in waves[name]]
        stored = conn.execute(text("SELECT count(DISTINCT mock_draft_id) FROM draft_evaluation_snapshots WHERE provenance = 'SERVER_VERIFIED' "
                                   "AND mock_draft_id = ANY(:d)"), {"d": drafts}).scalar()
        jobs = conn.execute(text("SELECT count(*) FROM draft_evaluation_inputs WHERE mock_draft_id = ANY(:d)"), {"d": drafts}).scalar()
        check(f"{name}: every completed draft queued one job and has one stored grade", stored == WAVE and jobs == WAVE, f"{jobs} jobs, {stored} grades")
    off_drafts = [d for name in ("spread-off", "burst-off") for _p, _player, d in waves[name]]
    check("capture off: nothing requested or queued", conn.execute(text(
        "SELECT (SELECT count(*) FROM draft_evaluation_inputs WHERE mock_draft_id = ANY(:d)) + (SELECT count(*) FROM evaluation_capture_requests WHERE mock_draft_id = ANY(:d))"),
        {"d": off_drafts}).scalar() == 0)
for shape in ("spread", "burst"):
    added = p95(timings[f"{shape}-on"]) - p95(timings[f"{shape}-off"])
    print(f"info: {shape}: completion p95 {1000 * p95(timings[shape + '-off']):.0f} ms without capture, {1000 * p95(timings[shape + '-on']):.0f} ms with capture "
          f"(added {1000 * added:.0f} ms); all graded {drain[shape + '-on']:.1f} s after the last request")
    if shape == "spread":
        check("50 completions within 10 s: capture adds at most 150 ms at the 95th percentile", added <= 0.150, f"{1000 * added:.0f} ms")
total = peak["rss"] + grader_peak
print(f"info: peak memory {peak['rss'] / 1048576:.0f} MB backend and test client, {grader_peak / 1048576:.0f} MB grader; "
      f"{total / 1048576:.0f} MB of a {LIMIT_MB} MB limit ({100 * total / (LIMIT_MB * 1048576):.0f}%)")
check(f"backend plus grader stayed under 75% of {LIMIT_MB} MB", 0 < total < 0.75 * LIMIT_MB * 1048576, f"{total / 1048576:.0f} MB")

# ---- a grader past its memory cap ----
from sqlalchemy.orm import sessionmaker  # noqa: E402
Session = sessionmaker(bind=engine)
os.environ["EVALUATION_SERVER_CAPTURE"] = "on"
from backend.apps import crud, evaluation_capture, schemas  # noqa: E402


def finish_captures():
    db = Session()
    try:
        while evaluation_capture.finish_next_capture(db) is not None:
            pass
    finally:
        db.close()


def complete(finals, finish=True):
    db = Session()
    try:
        for pick_id, player_id, _d in finals:
            crud.update_mock_draft_pick(db, pick_id, schemas.MockDraftPickUpdate(player_id=player_id))
    finally:
        db.close()
    if finish:
        finish_captures()


capped = clone_wave(1)
complete(capped)
grader = evaluation_worker.GraderProcess()
heap = evaluation_worker.HEAP_MB
evaluation_worker.HEAP_MB = 4  # far below what loading the evaluator needs: V8 aborts with out of memory
db = Session()
state = evaluation_worker.process_one(db, grader, "load-test")
job = db.execute(text("SELECT job_state, attempts, last_error_code FROM draft_evaluation_inputs WHERE mock_draft_id = :d"), {"d": capped[0][2]}).one()
stored = db.execute(text("SELECT count(*) FROM draft_evaluation_snapshots WHERE mock_draft_id = :d"), {"d": capped[0][2]}).scalar()
check("grader past its memory cap: killed, nothing stored, retry scheduled", state == "PENDING" and job.attempts == 1 and job.last_error_code == "GRADER_EXITED"
      and stored == 0 and grader.proc is None, f"{state} {tuple(job)} stored={stored}")
evaluation_worker.HEAP_MB = heap
db.execute(text("UPDATE draft_evaluation_inputs SET next_attempt_at = now() - interval '1 second' WHERE mock_draft_id = :d"), {"d": capped[0][2]})
db.commit()
check("after the cap is restored the retried job is graded", evaluation_worker.process_one(db, grader, "load-test") == "READY")

replaced = clone_wave(3)
complete(replaced)
limit = evaluation_worker.RSS_LIMIT
evaluation_worker.RSS_LIMIT = 0  # every reply is over the limit: the process is replaced after each job
graded, fresh = [], []
for _ in range(3):
    graded.append(evaluation_worker.process_one(db, grader, "load-test"))
    fresh.append(grader.proc is None)
evaluation_worker.RSS_LIMIT = limit
grader.stop()
db.close()
check("grader over its memory limit is replaced after the job, and the grade is kept", graded == ["READY"] * 3 and all(fresh), f"{graded} {fresh}")

# ---- a job captured before a weekly update keeps the earlier grader ----
import gzip  # noqa: E402
import hashlib  # noqa: E402
from pathlib import Path  # noqa: E402
evaluator_dir = Path(ROOT) / "backend" / "evaluator"
current_file = evaluator_dir / "current.json"
saved_current = current_file.read_bytes()
earlier = json.loads(saved_current)
captured_before = clone_wave(1)
complete(captured_before, finish=False)  # completed now; the worker captures it only after the update below
code = gzip.decompress((evaluator_dir / "bundles" / earlier["file"]).read_bytes()) + b"\n// weekly update test\n"
later_sha = hashlib.sha256(code).hexdigest()
later_file = evaluator_dir / "bundles" / f"evaluator-2.2.0-{later_sha[:12]}.mjs.gz"
try:
    later_file.write_bytes(gzip.compress(code, mtime=0))
    current_file.write_text(json.dumps({**earlier, "file": later_file.name, "sha256": later_sha}, indent=2) + "\n", encoding="utf-8")
    captured_after = clone_wave(1)
    complete(captured_after, finish=False)
    finish_captures()
    db = Session()
    graded = [evaluation_worker.process_one(db, grader, "load-test") for _ in range(2)]
    used = dict(db.execute(text("SELECT mock_draft_id, evaluator_sha256 FROM draft_evaluation_snapshots WHERE mock_draft_id IN (:a, :b)"),
                           {"a": captured_before[0][2], "b": captured_after[0][2]}).all())
    db.close()
    grader.stop()
    check("weekly update: a job captured before it is graded with the earlier grader, a later job with the new one",
          graded == ["READY", "READY"] and used.get(captured_before[0][2]) == earlier["sha256"] and used.get(captured_after[0][2]) == later_sha, f"{graded} {used}")
finally:
    current_file.write_bytes(saved_current)
    later_file.unlink(missing_ok=True)

engine.dispose()
with admin.connect() as conn:
    conn.execute(text(f"DROP DATABASE IF EXISTS {DB_NAME} WITH (FORCE)"))
passed = sum(1 for _, ok in results if ok)
print(f"V25.7 completion load: {passed}/{len(results)} passed")
sys.exit(0 if passed == len(results) else 1)
