r"""BETA-13 Gate 5 (V49): isolated verification of the prospect-fact delivery limits.

Verifies that the backend honors LBHT_FACTS_DISTINCT_PER_HOUR=40 and LBHT_FACTS_DISTINCT_PER_DAY=60, that the
per-minute request protection (30/min) is kept, and that an empty fie_prospect_fact_projections table yields the
graceful 200 UNAVAILABLE response. No database connection, no network, no CFBD request.

Usage (repository root):
    venv\Scripts\python.exe backend\scripts\verify_fact_delivery_limits.py
Exit 0 when every check passes, 1 otherwise.
"""
import os, sys
from pathlib import Path
os.environ.update({"LBHT_FACTS_DISTINCT_PER_HOUR": "40", "LBHT_FACTS_DISTINCT_PER_DAY": "60", "DATABASE_URL": "postgresql://unused@127.0.0.1:1/unused_never_connected"})
os.environ.pop("LBHT_FACTS_PER_MINUTE", None)
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from fastapi import FastAPI
from fastapi.testclient import TestClient
from backend.apps import prospect_fact_delivery as pfd
from backend.apps.private_beta_authorization import require_private_beta_member
from backend.apps.P27B3B1_lbht_identity_rc2 import VerifiedLBHTIdentity
fails = []
def check(ok, label):
    print(("PASS  " if ok else "FAIL  ") + label)
    if not ok: fails.append(label)
g = pfd.guard
check((g.per_minute, g.distinct_per_hour, g.distinct_per_day) == (30, 40, 60), f"environment honored: per-minute {g.per_minute}, distinct/hour {g.distinct_per_hour}, distinct/day {g.distinct_per_day}")
t = [0.0]
guard = pfd.ExtractionGuard(30, 40, 60, clock=lambda: t[0])
refs = [f"app-prospect:2027:p{i}" for i in range(200)]
res = []
for i in range(40):
    t[0] += 3; res.append(guard.check("m1", refs[i]))
check(all(r is None for r in res), "40 distinct prospects within an hour allowed")
t[0] += 3; r = guard.check("m1", refs[40])
check(r == ("DISTINCT_PROSPECT_HOURLY_CAP", 3600), f"41st distinct prospect in the hour refused ({r})")
t[0] += 3; check(guard.check("m1", refs[5]) is None, "re-opening an already-opened prospect is not a new distinct prospect")
check(guard.check("m2", refs[40]) is None, "caps are per member")
t[0] += 3601
res = [guard.check("m1", refs[40 + i]) for i in range(20)]
check(all(r is None for r in res), "next hour: 20 more distinct prospects (60 total today) allowed")
t[0] += 61; r = guard.check("m1", refs[60])
check(r == ("DISTINCT_PROSPECT_DAILY_CAP", 86400), f"61st distinct prospect in 24 h refused ({r})")
t[0] += 86400; check(guard.check("m1", refs[61]) is None, "after 24 h the daily window resets")
burst = pfd.ExtractionGuard(30, 40, 60, clock=lambda: t[0])
out = [burst.check("m3", refs[0]) for _ in range(31)]
check(all(r is None for r in out[:30]) and out[30][0] == "RATE_LIMITED", "per-minute request protection (30/min) still applies")
# HTTP layer with an empty projections table
class FakeDB:
    def get(self, model, key): return None
app = FastAPI(); app.include_router(pfd.build_router(lambda: FakeDB()))
app.dependency_overrides[require_private_beta_member] = lambda: VerifiedLBHTIdentity(user_id="00000000-0000-4000-8000-0000000000aa")
pfd.guard = pfd.ExtractionGuard(30, 40, 60, clock=lambda: t[0])
c = TestClient(app)
r = c.get("/prospect-intelligence/facts/app-prospect:2027:jackson-harris")
check(r.status_code == 200 and r.json()["status"] == "UNAVAILABLE" and r.json()["record"] is None, "empty projections table: 200 UNAVAILABLE, no record (graceful statistics-unavailable)")
check(r.headers.get("cache-control") == "private, max-age=300", "Cache-Control private, max-age=300")
for i in range(39):
    t[0] += 2; c.get(f"/prospect-intelligence/facts/app-prospect:2027:q{i}")
t[0] += 2; r = c.get("/prospect-intelligence/facts/app-prospect:2027:q-over")
check(r.status_code == 429 and r.json()["detail"] == "DISTINCT_PROSPECT_HOURLY_CAP" and r.headers.get("retry-after") == "3600", "HTTP 429 with Retry-After 3600 at the 41st distinct prospect")
print(f"{len(fails)} failed")
sys.exit(1 if fails else 0)
