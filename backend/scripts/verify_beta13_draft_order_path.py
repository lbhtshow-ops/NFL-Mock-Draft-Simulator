"""BETA-13 Package E: weekly draft-order path, verified end to end in isolation.

Weekly workflow output (a newer published JSON) -> backend validation -> GET /draft-order/current
(homepage) -> new draft sessions. Saved sessions keep their order. Invalid, older, other-year or
unreachable publications keep the last good snapshot. The remote fetch is replaced in this process
only (no network); LBHT_DRAFT_ORDER_SNAPSHOT_URL is set in this process only.

Usage: python backend/scripts/verify_beta13_draft_order_path.py <disposable sqlite or local PostgreSQL URL>
Exit 1 on any failure. Never run against production.
"""
import copy, json, os, sys
url = sys.argv[1]
if "onrender" in url or "supabase" in url:
    sys.exit("refusing a non-local database")
os.environ["DATABASE_URL"] = url
os.environ.setdefault("LBHT_P28_DURABLE_TRANSACTION_SCHEMA_ENABLED", "true")
os.environ["LBHT_DRAFT_ORDER_SNAPSHOT_URL"] = "https://raw.githubusercontent.com/example/verification/CurrentDynamicDraftOrderSnapshot.json"
os.environ["LBHT_DRAFT_ORDER_REFRESH_SECONDS"] = "60"
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))
import sqlalchemy
if url.startswith("sqlite"):
    _real = sqlalchemy.create_engine
    sqlalchemy.create_engine = lambda u, **kw: _real(u, connect_args={"check_same_thread": False}) if str(u).startswith("sqlite") else _real(u, **kw)
from backend import database
from backend.apps import models
if url.startswith("sqlite"):
    for t in models.Base.metadata.sorted_tables: t.create(database.engine, checkfirst=True)
    with database.engine.begin() as conn:
        if "variation_epoch" not in [r[1] for r in conn.exec_driver_sql("PRAGMA table_info(mock_drafts)")]:
            conn.exec_driver_sql("ALTER TABLE mock_drafts ADD COLUMN variation_epoch INTEGER NOT NULL DEFAULT 0")
from fastapi.testclient import TestClient
from backend.main import app
from backend.apps import draft_order_source as dos
from backend.apps.draft_capital_materializer import TEAM_NAMES
from backend.apps.private_beta_authorization import require_private_beta_member
from backend.apps.P27B3B1_lbht_identity_rc2 import VerifiedLBHTIdentity
app.dependency_overrides[require_private_beta_member] = lambda: VerifiedLBHTIdentity(user_id="00000000-0000-4000-8000-0000000b13e0")
c = TestClient(app)
failed, total = [], 0
def check(ok, label):
    global total; total += 1
    print(("PASS  " if ok else "FAIL  ") + label)
    if not ok: failed.append(label)

bundled = json.loads(dos.BUNDLED_JSON.read_text(encoding="utf-8"))
served = {"payload": None, "error": None}
def fake_fetch(_url, timeout):
    if served["error"]: raise served["error"]
    return copy.deepcopy(served["payload"])
dos._fetch_remote = fake_fetch
clock = {"t": 1_000_000.0}
_real_current = dos.current_snapshot
dos.current_snapshot = lambda now=None: _real_current(clock["t"] if now is None else now)
def tick(): clock["t"] += 61  # pass the refresh interval so the next read re-checks the publication

def bootstrap(name):
    r = c.post("/mock_drafts/bootstrap", json={"name": name, "num_rounds": 1, "year": 2027, "user_team_ids": [], "draft_mode": "standard", "runtime_contract_version": "2.1"})
    return r, (r.json() if r.status_code == 200 else {})
def first_two(draft_id):
    picks = sorted(c.get(f"/mock_draft_picks/{draft_id}").json(), key=lambda p: p["draft_pick"]["pick_number"])
    return [p["team"]["name"] for p in picks[:2]]
def home():
    return c.get("/draft-order/current").json()

# 0. Bundled state: a session created before the weekly publication.
dos.reset_cache_for_tests(); served["payload"] = bundled
r, saved = bootstrap("before-weekly")
check(r.status_code == 200, f"draft created from the current order ({r.status_code})")
saved_order = first_two(saved["id"]) if saved else []
check(saved_order == [TEAM_NAMES[bundled["firstRound"][0]["currentTeam"]], TEAM_NAMES[bundled["firstRound"][1]["currentTeam"]]], f"session slots 1-2 follow the snapshot ({saved_order})")

# 1. Weekly workflow publishes a newer validated order (slots 1 and 2 swap).
weekly = copy.deepcopy(bundled)
weekly["snapshotId"] = f"{bundled['draftYear']}-verification-week"; weekly["freshness"]["asOf"] = "2099-01-01"; weekly["freshness"]["label"] = "Verification week"
weekly["firstRound"][0]["originalTeam"], weekly["firstRound"][1]["originalTeam"] = weekly["firstRound"][1]["originalTeam"], weekly["firstRound"][0]["originalTeam"]
weekly["firstRound"][0]["currentTeam"], weekly["firstRound"][1]["currentTeam"] = weekly["firstRound"][1]["currentTeam"], weekly["firstRound"][0]["currentTeam"]
served["payload"] = weekly; tick()
h = home()
check(json.dumps(h).find("verification-week") >= 0 and json.dumps(h).find("REMOTE") >= 0, "homepage endpoint serves the published weekly order (source REMOTE)")
r, fresh = bootstrap("after-weekly")
check(r.status_code == 200 and first_two(fresh["id"]) == [TEAM_NAMES[weekly["firstRound"][0]["currentTeam"]], TEAM_NAMES[weekly["firstRound"][1]["currentTeam"]]], "a new session uses the weekly order")
check(first_two(saved["id"]) == saved_order, "the saved session keeps its original order (no mutation from standings)")

# 2. Unsafe publications never replace the last good order.
for label, payload, error in [
    ("malformed (31 clubs)", {**copy.deepcopy(weekly), "firstRound": weekly["firstRound"][:31], "freshness": {**weekly["freshness"], "asOf": "2099-02-01"}}, None),
    ("older than the bundled snapshot", {**copy.deepcopy(weekly), "freshness": {**weekly["freshness"], "asOf": "2000-01-01"}}, None),
    ("different draft year", {**copy.deepcopy(weekly), "draftYear": bundled["draftYear"] + 1, "freshness": {**weekly["freshness"], "asOf": "2099-03-01"}}, None),
    ("unreachable", None, OSError("simulated outage")),
]:
    served["payload"], served["error"] = payload, error; tick()
    h = home(); text = json.dumps(h)
    check("verification-week" in text and "lastError" in text and '"lastError": null' not in text, f"{label} publication rejected; last good order kept and the error recorded")
    r, d = bootstrap(f"during-{label}")
    check(r.status_code == 200 and first_two(d["id"]) == [TEAM_NAMES[weekly["firstRound"][0]["currentTeam"]], TEAM_NAMES[weekly["firstRound"][1]["currentTeam"]]], f"draft creation still succeeds during a {label} publication")

# 3. No URL configured: the bundled release snapshot is served.
served["error"] = None; os.environ["LBHT_DRAFT_ORDER_SNAPSHOT_URL"] = ""; dos.reset_cache_for_tests(); tick()
check("REMOTE" not in json.dumps(home()) and bundled["snapshotId"] in json.dumps(home()), "without LBHT_DRAFT_ORDER_SNAPSHOT_URL the bundled snapshot is served (current production behaviour)")
print(json.dumps({"passed": total - len(failed), "total": total}))
sys.exit(1 if failed else 0)
