"""BETA-13 Package F: Restart variation epoch verification against the real backend routes.

Usage: python backend/scripts/verify_beta13_variation_epoch.py <DATABASE_URL>
The database must be disposable (a SQLite file or a PostgreSQL rehearsal copy at schema b13e5a7c9d21).
A test-only identity replaces sign-in through FastAPI dependency_overrides in this process only.
Exit 1 on any failure. Never run against production.
"""
import json, os, sys, threading, uuid
url = sys.argv[1]
if "onrender" in url or "supabase" in url:
    sys.exit("refusing a non-local database")
os.environ["DATABASE_URL"] = url
os.environ.setdefault("LBHT_P28_DURABLE_TRANSACTION_SCHEMA_ENABLED", "true")
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))
import sqlalchemy
if url.startswith("sqlite"):
    _real = sqlalchemy.create_engine
    sqlalchemy.create_engine = lambda u, **kw: _real(u, connect_args={"check_same_thread": False}) if str(u).startswith("sqlite") else _real(u, **kw)
from backend import database
from backend.apps import models, crud
if url.startswith("sqlite"):
    for t in models.Base.metadata.sorted_tables: t.create(database.engine, checkfirst=True)
    with database.engine.begin() as conn:  # SQLite stand-in for the Alembic migration on an older test file
        if "variation_epoch" not in [r[1] for r in conn.exec_driver_sql("PRAGMA table_info(mock_drafts)")]:
            conn.exec_driver_sql("ALTER TABLE mock_drafts ADD COLUMN variation_epoch INTEGER NOT NULL DEFAULT 0")
from fastapi.testclient import TestClient
from backend.main import app
from backend.apps.private_beta_authorization import require_private_beta_member
from backend.apps.P27B3B1_lbht_identity_rc2 import VerifiedLBHTIdentity
app.dependency_overrides[require_private_beta_member] = lambda: VerifiedLBHTIdentity(user_id="00000000-0000-4000-8000-0000000b1313")
c = TestClient(app)
results, failed = [], []
def check(ok, label):
    results.append(("PASS" if ok else "FAIL", label)); print(("PASS  " if ok else "FAIL  ") + label)
    if not ok: failed.append(label)
d = c.post("/mock_drafts/bootstrap", json={"name": "epoch", "num_rounds": 1, "year": 2027, "user_team_ids": [], "draft_mode": "standard", "runtime_contract_version": "2.1"})
check(d.status_code == 200, f"bootstrap ({d.status_code})"); draft = d.json(); did = draft["id"]
check(draft.get("variation_epoch") == 0, "new draft starts at epoch 0")
d2 = c.post("/mock_drafts/bootstrap", json={"name": "epoch2", "num_rounds": 1, "year": 2027, "user_team_ids": [], "draft_mode": "standard", "runtime_contract_version": "2.1"}).json()
picks = sorted(c.get(f"/mock_draft_picks/{did}").json(), key=lambda p: p["draft_pick"]["pick_number"])
picks2 = c.get(f"/mock_draft_picks/{d2['id']}").json()
check(not ({p["id"] for p in picks} & {p["id"] for p in picks2}), "independent drafts have independent pick keys")
baseline_order = [(p["id"], p["team"]["id"]) for p in picks]
players = c.get("/players/by_year/?year=2027").json()
check(c.put(f"/mock_draft_picks/{picks[0]['id']}", json={"player_id": players[0]["id"]}).status_code == 200, "selection saved before restart")
uid = f"restart-{uuid.uuid4()}"
r1 = c.post(f"/mock_drafts/{did}/restart", json={"transaction_uid": uid, "initiator_type": "USER_INITIATED"})
check(r1.status_code == 200 and r1.json().get("variation_epoch") == 1, f"restart commits and returns epoch 1 ({r1.status_code} {r1.text[:120]})")
r1b = c.post(f"/mock_drafts/{did}/restart", json={"transaction_uid": uid, "initiator_type": "USER_INITIATED"})
check(r1b.status_code == 200 and r1b.json().get("replayed") is True and r1b.json().get("variation_epoch") == 1, "duplicate restart is replayed without incrementing")
bad = c.post(f"/mock_drafts/{did}/restart", json={"transaction_uid": uid, "initiator_type": "SYSTEM_RESTART"})
check(bad.status_code == 409 and c.get(f"/mock_drafts/{did}").json().get("variation_epoch") == 1, "conflicting reuse of a UID fails without incrementing")
invalid = c.post(f"/mock_drafts/{did}/restart", json={"transaction_uid": "", "initiator_type": "USER_INITIATED"})
check(invalid.status_code == 422 and c.get(f"/mock_drafts/{did}").json().get("variation_epoch") == 1, "invalid restart fails without incrementing")
after = sorted(c.get(f"/mock_draft_picks/{did}").json(), key=lambda p: p["draft_pick"]["pick_number"])
check([(p["id"], p["team"]["id"]) for p in after] == baseline_order and all(p.get("player") is None for p in after), "restart keeps order, ownership and pick ids; clears selections")
check(c.get(f"/mock_drafts/{did}").json().get("variation_epoch") == 1, "refresh (GET) reads the persisted epoch")
# Concurrent distinct restarts: each committed restart increments exactly once.
codes = []
def go():
    codes.append(c.post(f"/mock_drafts/{did}/restart", json={"transaction_uid": f"restart-{uuid.uuid4()}", "initiator_type": "USER_INITIATED"}).status_code)
threads = [threading.Thread(target=go) for _ in range(4)]
[t.start() for t in threads]; [t.join() for t in threads]
epoch = c.get(f"/mock_drafts/{did}").json().get("variation_epoch")
check(epoch == 1 + codes.count(200), f"concurrent restarts: epoch {epoch} equals 1 + committed {codes.count(200)} (codes {sorted(codes)})")
check(c.get(f"/mock_drafts/{d2['id']}").json().get("variation_epoch") == 0, "other sessions unaffected")
print(json.dumps({"passed": len(results) - len(failed), "total": len(results)}))
sys.exit(1 if failed else 0)
