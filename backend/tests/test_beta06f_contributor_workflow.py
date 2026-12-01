"""BETA-06F-E offline acceptance: designated scouting contributor workflow.

Runs against an in-memory SQLite database containing only the contributor tables, with
LBHT sign-in replaced by a test header. No local/production database, no network.

    DATABASE_URL=postgresql://unused@127.0.0.1:1/unused venv/Scripts/python.exe backend/tests/test_beta06f_contributor_workflow.py
(DATABASE_URL is only needed so backend.database imports; it is never connected.)
"""

import os
import sys
from types import SimpleNamespace

os.environ.setdefault("DATABASE_URL", "postgresql://unused@127.0.0.1:1/unused")
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))

from fastapi import Header, HTTPException  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

import backend.main as main  # noqa: E402
from backend.apps import models  # noqa: E402
from backend.apps import contributor_workflow as workflow  # noqa: E402
from backend.apps import promotion_authorization as auth  # noqa: E402

ADMIN = "00000000-0000-4000-8000-0000000000aa"
ALICE = "00000000-0000-4000-8000-00000000a11c"
BOB = "00000000-0000-4000-8000-0000000000b0"
OUTSIDER = "00000000-0000-4000-8000-0000000000ff"
PROSPECT = "app-prospect:2027:darian-mensah"

engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
TABLES = [models.ScoutingContributorOrganization.__table__, models.ScoutingContributor.__table__, models.ContributorScoutingReport.__table__,
          models.ContributorScoutingReportRevision.__table__, models.ContributorEvidenceSubmission.__table__, models.ContributorScoutingAudit.__table__]
models.Base.metadata.create_all(engine, tables=TABLES)
Session = sessionmaker(bind=engine)


def override_db():
    db = Session()
    try:
        yield db
    finally:
        db.close()


def override_member(x_test_user: str | None = Header(default=None)):
    if not x_test_user:
        raise HTTPException(status_code=401, detail="LBHT authentication required")
    return SimpleNamespace(user_id=x_test_user)


def override_admin(x_test_user: str | None = Header(default=None)):
    identity = override_member(x_test_user)
    if identity.user_id != ADMIN:
        raise HTTPException(status_code=403, detail="Content administrator permission required")
    return identity


main.app.dependency_overrides[main.get_db] = override_db
main.app.dependency_overrides[workflow.get_db] = override_db
main.app.dependency_overrides[auth.current_lbht_member] = override_member
main.app.dependency_overrides[auth.require_content_administrator] = override_admin
client = TestClient(main.app)
as_user = lambda user: {"X-Test-User": user}  # noqa: E731

results = []


def check(name, condition, detail=""):
    results.append((name, bool(condition), detail))
    print(("PASS " if condition else "FAIL ") + name + (f"  [{detail}]" if detail and not condition else ""))


# Seed two organizations/contributors the way an administrator does today.
db = Session()
for name in ("Independent Analyst Org", "Scouting Org B"):
    db.add(models.ScoutingContributorOrganization(display_name=name, biography="", status="ACTIVE", created_by=ADMIN, updated_by=ADMIN))
db.commit()
org_a, org_b = db.query(models.ScoutingContributorOrganization).order_by(models.ScoutingContributorOrganization.id).all()
db.add(models.ScoutingContributor(organization_id=org_a.id, display_name="Analyst A", biography="", status="ACTIVE", created_by=ADMIN, updated_by=ADMIN))
db.add(models.ScoutingContributor(organization_id=org_b.id, display_name="Analyst B", biography="", status="ACTIVE", created_by=ADMIN, updated_by=ADMIN))
db.commit()
contrib_a, contrib_b = [row.id for row in db.query(models.ScoutingContributor).order_by(models.ScoutingContributor.id).all()]
db.close()

report_body = {
    "application_prospect_ref": PROSPECT,
    "title": "Mensah - fall evaluation",
    "sections": {"overview": "Timing passer.", "strengths": "Places throws.", "development_areas": "Velocity under pressure.", "football_iq": "Works through reads."},
    "grade_value": "82", "grade_scale": "Contributor 0-100",
    "references": ["https://example.com/notes"], "video_url": "https://www.youtube.com/watch?v=abc",
    "publication_permission": True, "change_summary": "Initial draft",
    # Forged attribution attempts must be ignored:
    "organization_id": 999, "contributor_id": 999, "featured": True,
}

# 1. Unauthenticated and undesignated users are rejected server-side.
check("unauthenticated rejected", client.get("/contributor/scouting/me").status_code == 401)
check("undesignated account rejected", client.get("/contributor/scouting/me", headers=as_user(OUTSIDER)).status_code == 403)

# 2. Only an administrator can designate accounts.
check("non-admin cannot designate itself", client.post(f"/admin/scouting/contributors/{contrib_a}/account", json={"account_user_id": OUTSIDER}, headers=as_user(OUTSIDER)).status_code == 403)
check("admin designates A", client.post(f"/admin/scouting/contributors/{contrib_a}/account", json={"account_user_id": ALICE}, headers=as_user(ADMIN)).status_code == 200)
check("admin designates B", client.post(f"/admin/scouting/contributors/{contrib_b}/account", json={"account_user_id": BOB}, headers=as_user(ADMIN)).status_code == 200)
check("one account cannot hold two designations", client.post(f"/admin/scouting/contributors/{contrib_b}/account", json={"account_user_id": ALICE}, headers=as_user(ADMIN)).status_code == 409)
me = client.get("/contributor/scouting/me", headers=as_user(ALICE)).json()
check("designated contributor sees own profile", me.get("contributor", {}).get("id") == contrib_a and me.get("organization", {}).get("display_name") == "Independent Analyst Org")

# 3. Create: attribution comes from the designation, not the request.
created = client.post("/contributor/scouting/reports", json=report_body, headers=as_user(ALICE))
report = created.json()
report_id = report.get("id")
check("contributor creates draft", created.status_code == 200 and report.get("status") == "DRAFT", created.text[:200])
check("forged attribution ignored", report.get("contributor", {}).get("id") == contrib_a and report.get("featured") is False)

# 4. Revise and revision history.
edit = dict(report_body, title="Mensah - fall evaluation (rev)", change_summary="Tightened notes")
check("contributor revises own draft", client.put(f"/contributor/scouting/reports/{report_id}", json=edit, headers=as_user(ALICE)).json().get("revision_number") == 2)
revisions = client.get(f"/contributor/scouting/reports/{report_id}/revisions", headers=as_user(ALICE)).json()
check("revision history recorded", [rev["revision_number"] for rev in revisions] == [2, 1])

# 5. Ownership isolation.
check("other contributor cannot read revisions", client.get(f"/contributor/scouting/reports/{report_id}/revisions", headers=as_user(BOB)).status_code == 404)
check("other contributor cannot edit", client.put(f"/contributor/scouting/reports/{report_id}", json=edit, headers=as_user(BOB)).status_code == 404)
check("other contributor cannot submit", client.post(f"/contributor/scouting/reports/{report_id}/submit", headers=as_user(BOB)).status_code == 404)
check("other contributor's list excludes it", all(row["id"] != report_id for row in client.get("/contributor/scouting/reports", headers=as_user(BOB)).json()))

# 6. Contributors cannot bypass editorial approval.
for action in ("publish", "unpublish", "archive"):
    check(f"contributor cannot {action}", client.post(f"/contributor/scouting/reports/{report_id}/{action}", headers=as_user(ALICE)).status_code == 403)
check("contributor cannot use admin publish", client.post(f"/admin/scouting/reports/{report_id}/publish", headers=as_user(ALICE)).status_code == 403)

# 7. Submit, review, reject, resubmit, publish, withdraw.
check("draft not public", client.get(f"/prospects/{PROSPECT}/contributor-reports").json() == [])
check("contributor submits", client.post(f"/contributor/scouting/reports/{report_id}/submit", headers=as_user(ALICE)).json().get("status") == "SUBMITTED")
check("submitted report locked for edits", client.put(f"/contributor/scouting/reports/{report_id}", json=edit, headers=as_user(ALICE)).status_code == 409)
check("admin rejects with note", client.post(f"/admin/scouting/reports/{report_id}/reject", json={"note": "Add film context"}, headers=as_user(ADMIN)).json().get("status") == "REJECTED")
check("contributor revises returned report", client.put(f"/contributor/scouting/reports/{report_id}", json=dict(edit, film_context="Two games reviewed"), headers=as_user(ALICE)).json().get("revision_number") == 3)
check("contributor resubmits", client.post(f"/contributor/scouting/reports/{report_id}/submit", headers=as_user(ALICE)).json().get("status") == "SUBMITTED")
check("contributor can retract while pending", client.post(f"/contributor/scouting/reports/{report_id}/retract", headers=as_user(ALICE)).json().get("status") == "DRAFT")
client.post(f"/contributor/scouting/reports/{report_id}/submit", headers=as_user(ALICE))
check("admin publishes", client.post(f"/admin/scouting/reports/{report_id}/publish", headers=as_user(ADMIN)).json().get("status") == "PUBLISHED")
public = client.get(f"/prospects/{PROSPECT}/contributor-reports").json()
check("published report is public with attribution", len(public) == 1 and public[0].get("contributor", {}).get("display_name") == "Analyst A")
check("contributor grade kept with its own scale", public[0].get("grade_value") == "82" and public[0].get("grade_scale") == "Contributor 0-100")
check("public view hides internal permission flag", "publication_permission" not in public[0])
check("published report locked for contributor edits", client.put(f"/contributor/scouting/reports/{report_id}", json=edit, headers=as_user(ALICE)).status_code == 409)
check("admin withdraws (unpublish)", client.post(f"/admin/scouting/reports/{report_id}/unpublish", headers=as_user(ADMIN)).json().get("status") == "UNPUBLISHED")
check("withdrawn report no longer public", client.get(f"/prospects/{PROSPECT}/contributor-reports").json() == [])

# 8. Audit trail and revocation.
db = Session()
actions = [row.action for row in db.query(models.ContributorScoutingAudit).filter(models.ContributorScoutingAudit.entity_type == "REPORT", models.ContributorScoutingAudit.entity_id == report_id).order_by(models.ContributorScoutingAudit.id).all()]
designations = [row.action for row in db.query(models.ContributorScoutingAudit).filter(models.ContributorScoutingAudit.entity_type == "CONTRIBUTOR").all()]
db.close()
check("report audit trail complete", actions[:2] == ["CONTRIBUTOR_CREATE_DRAFT", "CONTRIBUTOR_REVISE"] and "REJECT" in actions and "PUBLISH" in actions and "UNPUBLISH" in actions, str(actions))
check("designations audited", designations.count("DESIGNATE_ACCOUNT") == 2, str(designations))
check("admin revokes designation", client.delete(f"/admin/scouting/contributors/{contrib_a}/account", headers=as_user(ADMIN)).status_code == 200)
check("revoked account loses access", client.get("/contributor/scouting/reports", headers=as_user(ALICE)).status_code == 403)

failed = [name for name, ok, _ in results if not ok]
print(f"\n{len(results) - len(failed)}/{len(results)} checks passed")
sys.exit(1 if failed else 0)
