"""Local-only end-to-end rehearsal of the scouting contributor workflow against a DISPOSABLE Postgres (port 55441)."""
import os, sys, json
from types import SimpleNamespace
assert "55441" in os.environ["DATABASE_URL"]
ADMIN, CONTRIB, MEMBER, OUTSIDER = ("11111111-1111-4111-8111-111111111111", "44444444-4444-4444-8444-444444444444",
                                    "22222222-2222-4222-8222-222222222222", "55555555-5555-4555-8555-555555555555")
os.environ["LBHT_PRIVATE_BETA_OWNER_USER_IDS"] = ADMIN
os.environ["LBHT_PRIVATE_BETA_TESTER_USER_IDS"] = f"{MEMBER},{CONTRIB}"
os.environ["LBHT_CONTENT_ADMIN_USER_IDS"] = ADMIN
sys.path.insert(0, sys.argv[1])
from fastapi import Header, HTTPException
from fastapi.testclient import TestClient
from backend.apps import promotion_authorization
from backend.main import app
def ident(x_test_user: str | None = Header(default=None)):
    if not x_test_user: raise HTTPException(status_code=401, detail="Authentication required")
    return SimpleNamespace(user_id=x_test_user)
app.dependency_overrides[promotion_authorization.current_lbht_member] = ident
c = TestClient(app)
H = lambda u: {"X-Test-User": u}
res = []
def check(name, ok, extra=""):
    res.append(bool(ok)); print(("PASS " if ok else "FAIL ") + name + (f"  [{extra}]" if extra and not ok else ""))
# --- owner setup (designation)
check("non-admin cannot create organizations", c.post("/admin/scouting/organizations", headers=H(CONTRIB), json={"display_name": "X"}).status_code in (403, 404))
org = c.post("/admin/scouting/organizations", headers=H(ADMIN), json={"display_name": "Rehearsal Scouting Co", "biography": "Test org"})
check("owner creates organization", org.status_code == 200, org.text[:200]); org = org.json()
con = c.post("/admin/scouting/contributors", headers=H(ADMIN), json={"organization_id": org["id"], "display_name": "Rehearsal Scout", "biography": "Test"})
check("owner creates contributor profile", con.status_code == 200, con.text[:200]); con = con.json()
check("before designation the account has no contributor role", c.get("/me/scouting-roles", headers=H(CONTRIB)).json().get("contributor") is False, c.get("/me/scouting-roles", headers=H(CONTRIB)).text)
check("before designation contributor endpoints refuse", c.get("/contributor/scouting/me", headers=H(CONTRIB)).status_code in (403, 404))
d = c.post(f"/admin/scouting/contributors/{con['id']}/account", headers=H(ADMIN), json={"account_user_id": CONTRIB})
check("owner designates the account", d.status_code == 200, d.text[:200])
check("non-admin cannot designate", c.post(f"/admin/scouting/contributors/{con['id']}/account", headers=H(CONTRIB), json={"account_user_id": OUTSIDER}).status_code in (403, 404))
# --- discover
roles = c.get("/me/scouting-roles", headers=H(CONTRIB)).json()
check("discover: roles show contributor (navigation appears)", roles.get("contributor") is True and roles.get("content_administrator") is False, json.dumps(roles))
check("discover: other members see no contributor role", c.get("/me/scouting-roles", headers=H(MEMBER)).json().get("contributor") is False)
# --- search
prospects = c.get("/contributor/scouting/prospects", headers=H(CONTRIB)).json()
ref = next((p for p in prospects if "elijah-green" in p), prospects[0])
check("search: governed inventory offered", len(prospects) > 400, len(prospects))
# --- create / submit
body = {"application_prospect_ref": ref, "title": "Rehearsal report", "sections": {"overview": "Overview text."}, "publication_permission": True, "change_summary": "first"}
check("report on a prospect outside the inventory refused", c.post("/contributor/scouting/reports", headers=H(CONTRIB), json={**body, "application_prospect_ref": "app-prospect:2027:not-a-real-person"}).status_code == 422)
r = c.post("/contributor/scouting/reports", headers=H(CONTRIB), json={**body, "organization_id": 999, "contributor_id": 999})
check("create draft", r.status_code == 200 and r.json()["status"] == "DRAFT", r.text[:200]); rid = r.json()["id"]
check("attribution comes from designation, not body", (r.json().get("contributor") or {}).get("display_name") == "Rehearsal Scout" and (r.json().get("organization") or {}).get("display_name") == "Rehearsal Scouting Co")
check("incomplete report cannot be submitted (422)", c.post(f"/contributor/scouting/reports/{rid}/submit", headers=H(CONTRIB)).status_code == 422)
u = c.put(f"/contributor/scouting/reports/{rid}", headers=H(CONTRIB), json={**body, "sections": {"overview": "Overview.", "strengths": "Strengths.", "development_areas": "Areas."}, "change_summary": "complete"})
check("revise draft", u.status_code == 200, u.text[:200])
check("revisions visible to author", len(c.get(f"/contributor/scouting/reports/{rid}/revisions", headers=H(CONTRIB)).json()) >= 2)
check("contributor cannot publish", c.post(f"/contributor/scouting/reports/{rid}/publish", headers=H(CONTRIB)).status_code == 403)
s = c.post(f"/contributor/scouting/reports/{rid}/submit", headers=H(CONTRIB))
check("submit for review", s.status_code == 200 and s.json()["status"] == "SUBMITTED", s.text[:200])
check("submitted report not editable", c.put(f"/contributor/scouting/reports/{rid}", headers=H(CONTRIB), json=body).status_code in (409, 403))
check("not public before approval", c.get(f"/prospects/{ref}/contributor-reports").json() == [])
# --- review: reject then resubmit
rj = c.post(f"/admin/scouting/reports/{rid}/reject", headers=H(ADMIN), json={"note": "Add film context."})
check("owner returns report with a note", rj.status_code == 200 and rj.json()["status"] == "REJECTED", rj.text[:200])
mine = c.get("/contributor/scouting/reports", headers=H(CONTRIB)).json()
check("author sees the review note", any(x["id"] == rid and x.get("review_note") == "Add film context." for x in mine))
c.put(f"/contributor/scouting/reports/{rid}", headers=H(CONTRIB), json={**body, "sections": {"overview": "Overview.", "strengths": "Strengths.", "development_areas": "Areas."}, "film_context": "2026 games 1-4", "change_summary": "film context"})
check("resubmit", c.post(f"/contributor/scouting/reports/{rid}/submit", headers=H(CONTRIB)).json()["status"] == "SUBMITTED")
# --- publish
check("other members cannot publish", c.post(f"/admin/scouting/reports/{rid}/publish", headers=H(MEMBER)).status_code in (403, 404))
p = c.post(f"/admin/scouting/reports/{rid}/publish", headers=H(ADMIN))
check("owner publishes", p.status_code == 200 and p.json()["status"] == "PUBLISHED", p.text[:200])
pub = c.get(f"/prospects/{ref}/contributor-reports")
check("reflected in Prospect Intelligence (public read, no auth)", pub.status_code == 200 and len(pub.json()) == 1 and pub.json()[0]["title"] == "Rehearsal report", pub.text[:200])
check("public view exposes no account ids", ADMIN not in pub.text and CONTRIB not in pub.text)
# --- revocation
rv = c.delete(f"/admin/scouting/contributors/{con['id']}/account", headers=H(ADMIN))
check("owner revokes designation", rv.status_code == 200, rv.text[:200])
check("revoked account loses contributor access", c.get("/contributor/scouting/reports", headers=H(CONTRIB)).status_code in (403, 404))
check("revoked account loses navigation role", c.get("/me/scouting-roles", headers=H(CONTRIB)).json().get("contributor") is False)
check("published report persists after revocation", len(c.get(f"/prospects/{ref}/contributor-reports").json()) == 1)
c.post(f"/admin/scouting/contributors/{con['id']}/account", headers=H(ADMIN), json={"account_user_id": CONTRIB})
w = c.post(f"/contributor/scouting/reports/{rid}/withdraw", headers=H(CONTRIB))
check("author withdraws own published report", w.status_code == 200 and w.json()["status"] == "UNPUBLISHED", w.text[:200])
check("withdrawn report leaves Prospect Intelligence", c.get(f"/prospects/{ref}/contributor-reports").json() == [])
other = c.post("/contributor/scouting/reports", headers=H(CONTRIB), json=body).json()["id"]
check("outsider cannot read another's report", c.get("/contributor/scouting/reports", headers=H(OUTSIDER)).status_code in (403, 404))
print(json.dumps({"passed": sum(res), "total": len(res), "ref": ref}))
