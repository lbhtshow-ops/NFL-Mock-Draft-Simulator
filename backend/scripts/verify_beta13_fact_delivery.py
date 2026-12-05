"""BETA-13 server-side prospect fact delivery: end-to-end verification on a disposable SQLite database.

Usage: python backend/scripts/verify_beta13_fact_delivery.py <fie_prospect_facts.jsonl> <scratch dir>

Path: private FIE records (jsonl) -> migration-created projection table -> incremental materialization ->
GET /prospect-intelligence/facts/{ref} through the real FastAPI app. Only the sign-in verifier is replaced by a
header-driven test identity (the private-beta allowlist and every route rule are the application's own).
Prints PASS/FAIL lines and measurements (sizes, latency); no provider values. Exit 1 on any failure.
"""
import json, os, statistics, sys, time, tracemalloc
from types import SimpleNamespace

jsonl, scratch = sys.argv[1], sys.argv[2]
db_file = os.path.join(scratch, "fact_delivery.sqlite")
if os.path.exists(db_file):
    os.remove(db_file)
url = f"sqlite:///{db_file.replace(os.sep, '/')}"
os.environ["DATABASE_URL"] = url
os.environ["LBHT_PRIVATE_BETA_OWNER_USER_IDS"] = "11111111-1111-4111-8111-111111111111"
os.environ["LBHT_PRIVATE_BETA_TESTER_USER_IDS"] = "22222222-2222-4222-8222-222222222222"
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))
import sqlalchemy
_real = sqlalchemy.create_engine
sqlalchemy.create_engine = lambda u, **kw: _real(u, connect_args={"check_same_thread": False}) if str(u).startswith("sqlite") else _real(u, **kw)

from alembic.migration import MigrationContext
from alembic.operations import Operations
from fastapi import Header, HTTPException
from fastapi.testclient import TestClient
import importlib.util

failed = []
def check(ok, label):
    print(("PASS  " if ok else "FAIL  ") + label)
    if not ok:
        failed.append(label)

# 1. The additive migration creates the table (PostgreSQL protection is rehearsed separately on PostgreSQL).
spec = importlib.util.spec_from_file_location("mig", os.path.join(os.path.dirname(__file__), "..", "..", "alembic", "versions", "c6e8a0b2d4f6_create_fie_prospect_fact_projections.py"))
mig = importlib.util.module_from_spec(spec); spec.loader.exec_module(mig)
engine = sqlalchemy.create_engine(url)
with engine.begin() as conn:
    mig.op = Operations(MigrationContext.configure(conn))
    import alembic.op as alembic_op  # noqa: F401
    mig.upgrade.__globals__["op"] = Operations(MigrationContext.configure(conn))
    mig.upgrade()
cols = {c["name"] for c in sqlalchemy.inspect(engine).get_columns("fie_prospect_fact_projections")}
check({"application_prospect_ref", "fie_record_id", "content_hash", "payload_json", "attribution", "observed_through", "materialized_at"} <= cols, "migration creates fie_prospect_fact_projections (additive)")
check(mig.down_revision == "b13e5a7c9d21" and mig.revision == "c6e8a0b2d4f6", "migration chains after b13e5a7c9d21")

# 2. Incremental materialization.
from backend.scripts import materialize_fie_prospect_facts as mat
records = mat.load_records(jsonl)
first = mat.materialize(records, url)
second = mat.materialize(records, url)
check(first["inserted"] == len(records) and second["unchanged"] == len(records) and second["inserted"] == second["updated"] == 0, f"materialization is incremental ({first['inserted']} inserted, then {second['unchanged']} unchanged)")
one_ref = next(iter(records))
changed = dict(records); changed[one_ref] = {**records[one_ref], "content_hash": "0" * 64}
third = mat.materialize(changed, url)
check(third["updated"] == 1 and third["unchanged"] == len(records) - 1, "a changed record replaces only its row")
pruned = mat.materialize({k: v for k, v in records.items() if k != one_ref}, url, prune=True)
check(pruned["pruned"] == 1, "--prune removes a prospect whose record is gone")
mat.materialize(records, url)
try:
    mat.materialize(records, "postgresql://user:pw@db.example.com:5432/x")
    check(False, "remote database refused without owner authorization")
except PermissionError:
    check(True, "remote database refused without owner authorization")

# 3. The real app with a header-driven identity in place of the sign-in verifier.
from backend.main import app
from backend.apps import promotion_authorization, prospect_fact_delivery
def test_identity(x_test_user: str | None = Header(default=None)):
    if not x_test_user:
        raise HTTPException(status_code=401, detail="Authentication required")
    return SimpleNamespace(user_id=x_test_user)
app.dependency_overrides[promotion_authorization.current_lbht_member] = test_identity
client = TestClient(app)
OWNER, TESTER, OUTSIDER = "11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222", "33333333-3333-4333-8333-333333333333"
prospect_fact_delivery.guard.__init__(per_minute=1000, distinct_per_hour=1000, distinct_per_day=1000)

path = lambda ref: f"/prospect-intelligence/facts/{ref}"
with_production = next(r for r, rec in records.items() if (rec["record_payload"].get("cfbdProduction") or {}).get("seasons"))
r = client.get(path(with_production), headers={"X-Test-User": OWNER})
body = r.json()
check(r.status_code == 200 and body["status"] == "AVAILABLE" and body["record"]["applicationProspectRef"] == with_production, "member receives the prospect's validated record")
check(body["attribution"] == "Data provided by CollegeFootballData.com" and body["freshness"]["contentHash"] == records[with_production]["content_hash"] and body["freshness"]["materializedAt"], "attribution and freshness metadata returned")
check(r.headers.get("cache-control") == "private, max-age=300", "response is private (no shared caching)")
check(client.get(path(with_production)).status_code == 401, "no sign-in: 401")
check(client.get(path(with_production), headers={"X-Test-User": OUTSIDER}).status_code == 403, "signed in but not in the private beta: 403")
check(client.get(path(with_production), headers={"X-Test-User": TESTER}).json()["status"] == "AVAILABLE", "a second member (other account) gets the same shared facts")
check(client.get(path("app-prospect:2027:nobody-here"), headers={"X-Test-User": OWNER}).json()["status"] == "UNAVAILABLE", "unknown prospect: UNAVAILABLE (no error)")
check(client.get("/prospect-intelligence/facts/not-a-ref", headers={"X-Test-User": OWNER}).status_code == 400, "malformed reference rejected")
check(client.get("/prospect-intelligence/facts", headers={"X-Test-User": OWNER}).status_code in (404, 405), "no list or bulk route exists")
check(client.get("/prospect-intelligence/facts/%2A", headers={"X-Test-User": OWNER}).status_code in (400, 404), "wildcard reference rejected")

# 4. Extraction guard (fresh limits; owner and tester are independent).
prospect_fact_delivery.guard.__init__(per_minute=5, distinct_per_hour=3, distinct_per_day=4)
refs = list(records)[:6]
statuses = [client.get(path(ref), headers={"X-Test-User": OWNER}).status_code for ref in refs[:4]]
check(statuses == [200, 200, 200, 429], f"distinct prospects per hour capped ({statuses})")
limited = client.get(path(refs[3]), headers={"X-Test-User": OWNER})
check(limited.status_code == 429 and limited.json()["detail"] == "DISTINCT_PROSPECT_HOURLY_CAP" and limited.headers.get("retry-after"), "cap reports reason and Retry-After")
check(client.get(path(refs[0]), headers={"X-Test-User": OWNER}).status_code == 200, "re-opening an already opened prospect is not blocked by the distinct cap")
check(client.get(path(refs[0]), headers={"X-Test-User": TESTER}).status_code == 200, "one member's limit never affects another member")
rates = [client.get(path(refs[0]), headers={"X-Test-User": TESTER}).status_code for _ in range(6)]
check(rates.count(429) >= 1, f"per-minute request rate capped ({rates})")
clock = [0.0]
g = prospect_fact_delivery.ExtractionGuard(per_minute=100, distinct_per_hour=2, distinct_per_day=3, clock=lambda: clock[0])
seq = [g.check("m", "a"), g.check("m", "b"), g.check("m", "c")]
clock[0] = 3601; after_hour = g.check("m", "c"); daily = g.check("m", "d")
clock[0] = 86401 + 3601; next_day = g.check("m", "e")
check(seq[:2] == [None, None] and seq[2][0] == "DISTINCT_PROSPECT_HOURLY_CAP" and after_hour is None and daily[0] == "DISTINCT_PROSPECT_DAILY_CAP" and next_day is None, "hourly and daily windows roll over")

# 5. Failure recovery: a corrupt stored row is reported, other prospects still served.
with engine.begin() as conn:
    conn.execute(sqlalchemy.text("UPDATE fie_prospect_fact_projections SET payload_json='{bad' WHERE application_prospect_ref=:r"), {"r": refs[5]})
prospect_fact_delivery.guard.__init__(per_minute=1000, distinct_per_hour=1000, distinct_per_day=1000)
check(client.get(path(refs[5]), headers={"X-Test-User": OWNER}).status_code == 500 and client.get(path(refs[4]), headers={"X-Test-User": OWNER}).status_code == 200, "a corrupt row fails alone; other prospects are still served")
mat.materialize(changed, url); mat.materialize(records, url)
check(client.get(path(refs[5]), headers={"X-Test-User": OWNER}).json().get("status") == "AVAILABLE", "re-materialization repairs the row")

# 6. Measurements.
tracemalloc.start()
timings, sizes = [], []
for ref in list(records)[:200]:
    t = time.perf_counter(); resp = client.get(path(ref), headers={"X-Test-User": OWNER}); timings.append((time.perf_counter() - t) * 1000); sizes.append(len(resp.content))
current, peak = tracemalloc.get_traced_memory(); tracemalloc.stop()
timings.sort()
db_bytes = os.path.getsize(db_file)
print(json.dumps({"records": len(records), "sqliteFileBytes": db_bytes, "responseBytes": {"median": statistics.median(sizes), "max": max(sizes)},
                  "latencyMs": {"p50": round(timings[len(timings) // 2], 2), "p95": round(timings[int(len(timings) * .95)], 2)}, "peakTracedMemoryKB": round(peak / 1024)}))
print(f"BETA-13 fact delivery: {'FAIL' if failed else 'PASS'} ({len(failed)} failed)")
sys.exit(1 if failed else 0)
