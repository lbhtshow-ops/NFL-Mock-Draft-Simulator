"""Local-only rehearsal of V25.5 evaluation snapshots against a DISPOSABLE Postgres (port 55441)."""
import os, sys, json, hashlib
from types import SimpleNamespace
assert "55441" in os.environ["DATABASE_URL"]
os.environ["LBHT_PRIVATE_BETA_OWNER_USER_IDS"] = "11111111-1111-4111-8111-111111111111"
os.environ["LBHT_PRIVATE_BETA_TESTER_USER_IDS"] = "22222222-2222-4222-8222-222222222222,33333333-3333-4333-8333-333333333333"
sys.path.insert(0, sys.argv[1])
from fastapi import Header, HTTPException
from fastapi.testclient import TestClient
from backend.apps import promotion_authorization, models
from backend.database import SessionLocal
from backend.main import app
def ident(x_test_user: str | None = Header(default=None)):
    if not x_test_user: raise HTTPException(status_code=401, detail="Authentication required")
    return SimpleNamespace(user_id=x_test_user)
app.dependency_overrides[promotion_authorization.current_lbht_member] = ident
OWNER, OTHER = "22222222-2222-4222-8222-222222222222", "33333333-3333-4333-8333-333333333333"
results = []
def check(name, ok):
    results.append(ok); print(("PASS " if ok else "FAIL ") + name)
db = SessionLocal()
team = models.Team(name="Tennessee Titans", year=2027, **{k: 1 for k in ("qb","rb","wr","te","ot","iol","de","dt","lb","cb","s")}); db.add(team); db.flush()
player = models.Player(name="Test Prospect", position="OT", college="Test", rank=9, year=2027)
db.add(player); db.flush()
draft = models.MockDraft(name="snap", num_rounds=1, year=2027, owner_user_id=OWNER); db.add(draft); db.flush()
dp = models.DraftPick(round=1, pick_number=9, year=2027, current_team_id=team.id, original_team_id=team.id); db.add(dp); db.flush()
pick = models.MockDraftPick(mock_draft_id=draft.id, draft_pick_id=dp.id, team_id=team.id, original_team_id=team.id, player_id=player.id); db.add(pick); db.commit()
fingerprint = f"{pick.id}:{player.id}:{team.id}:9"
c = TestClient(app)
url = f"/mock_drafts/{draft.id}/evaluation-snapshot"
H = {"X-Test-User": OWNER}
def ev(version, overall, grade, pick_score, pick_grade, pick_id=None, player_id=None, team_id=None, number=9):
    sel = {"pick": {"id": pick_id or pick.id, "team": {"id": team_id or team.id}, "player": {"id": player_id or player.id}, "draft_pick": {"pick_number": number}}, "score": pick_score, "grade": pick_grade}
    return [{"version": version, "team": {"id": team.id, "name": team.name}, "overallScore": overall, "grade": grade, "categories": {"picks": {"score": pick_score}}, "selections": [sel]}]
V1, V22 = "LBHT-DRAFT-EVALUATION-1.0.0", "LBHT-DRAFT-EVALUATION-2.2.0"
body = {"evaluation_version": V1, "selection_fingerprint": fingerprint, "trade_inputs": "none", "evaluations": ev(V1, 84, "B", 84, "B")}
check("anonymous read refused", c.get(url).status_code == 401)
check("non-owner read hidden (404)", c.get(url, headers={"X-Test-User": OTHER}).status_code == 404)
check("non-owner write hidden (404)", c.post(url, headers={"X-Test-User": OTHER}, json=body).status_code == 404)
check("empty list before any snapshot", c.get(url, headers=H).json()["snapshots"] == [])
check("fabricated selection fingerprint refused (409)", c.post(url, headers=H, json={**body, "selection_fingerprint": "1:2:3:4"}).status_code == 409)
check("unknown version refused (422)", c.post(url, headers=H, json={**body, "evaluation_version": "made-up"}).status_code == 422)
check("well-formed but never-shipped version refused (422)", c.post(url, headers=H, json={**body, "evaluation_version": "LBHT-DRAFT-EVALUATION-9.9.9"}).status_code == 422)
# Forgery attempts (client-supplied scores/grades)
check("forged: A+ grade on an 84 score refused", c.post(url, headers=H, json={**body, "evaluations": ev(V1, 84, "A+", 84, "B")}).status_code == 422)
check("forged: pick grade not matching pick score refused", c.post(url, headers=H, json={**body, "evaluations": ev(V1, 84, "B", 60, "A")}).status_code == 422)
check("forged: score above 100 refused", c.post(url, headers=H, json={**body, "evaluations": ev(V1, 140, "A+", 84, "B")}).status_code == 422)
check("forged: grade for a pick that did not happen refused", c.post(url, headers=H, json={**body, "evaluations": ev(V1, 84, "B", 84, "B", pick_id=999999)}).status_code == 422)
check("forged: real pick id with a different player refused", c.post(url, headers=H, json={**body, "evaluations": ev(V1, 84, "B", 84, "B", player_id=999999)}).status_code == 422)
check("forged: real pick credited to another team refused", c.post(url, headers=H, json={**body, "evaluations": ev(V1, 84, "B", 84, "B", team_id=999999)}).status_code == 422)
check("forged: evaluation version differs from payload version refused", c.post(url, headers=H, json={**body, "evaluations": ev(V22, 84, "B", 84, "B")}).status_code == 422)
check("forged: grades with no selections refused", c.post(url, headers=H, json={**body, "evaluations": [{"version": V1, "team": {"id": team.id}, "grade": "A+", "overallScore": 99}]}).status_code == 422)
check("nothing stored by any rejected write", db.query(models.DraftEvaluationSnapshot).filter_by(mock_draft_id=draft.id).count() == 0)
first = c.post(url, headers=H, json=body)
check("first write stored", first.status_code == 200 and first.json()["replayed"] is False)
second = c.post(url, headers=H, json={**body, "evaluation_version": V22, "evaluations": ev(V22, 95, "A", 95, "A")})
check("later model cannot overwrite: first grade returned", second.json()["replayed"] is True and second.json()["evaluations"][0]["grade"] == "B" and second.json()["evaluation_version"] == V1)
listed = c.get(url, headers=H).json()["snapshots"]
check("read returns the stored grade with trade-input hash", len(listed) == 1 and listed[0]["evaluations"][0]["grade"] == "B" and listed[0]["trade_inputs_sha256"] == hashlib.sha256(b"none").hexdigest())
other_trades = c.post(url, headers=H, json={**body, "trade_inputs": "TRADE:abc", "evaluations": ev(V1, 75, "C", 75, "C")})
check("different trade inputs make a separate snapshot", other_trades.json()["replayed"] is False and len(c.get(url, headers=H).json()["snapshots"]) == 2)
pick.player_id = None; db.commit()
check("after a restart (selections cleared) stored snapshots are not served for new selections", c.get(url, headers=H).json()["snapshots"] == [])
check("rows preserved as history", db.query(models.DraftEvaluationSnapshot).filter_by(mock_draft_id=draft.id).count() == 2)
db.expire_all()
big = {**body, "trade_inputs": "big", "evaluations": [{"x": "y" * 600000}]}
pick.player_id = player.id; db.commit()
check("oversized payload refused (413)", c.post(url, headers=H, json=big).status_code == 413)
print(json.dumps({"passed": sum(results), "total": len(results)}))
