"""BETA-10 Package D offline acceptance: Contributor Studio server rules.

In-memory SQLite with the contributor tables only; LBHT sign-in replaced by a test header.
No local/production database, no network.

    DATABASE_URL=postgresql://unused@127.0.0.1:1/unused venv/Scripts/python.exe backend/tests/test_beta10_contributor_studio.py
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


db = Session()
for name in ("Studio Org A", "Studio Org B"):
    db.add(models.ScoutingContributorOrganization(display_name=name, biography="", status="ACTIVE", created_by=ADMIN, updated_by=ADMIN))
db.commit()
org_a_id, org_b_id = [row.id for row in db.query(models.ScoutingContributorOrganization).order_by(models.ScoutingContributorOrganization.id).all()]
db.add(models.ScoutingContributor(organization_id=org_a_id, display_name="Analyst A", biography="", status="ACTIVE", created_by=ADMIN, updated_by=ADMIN))
db.add(models.ScoutingContributor(organization_id=org_b_id, display_name="Analyst B", biography="", status="ACTIVE", created_by=ADMIN, updated_by=ADMIN))
db.commit()
contrib_a, contrib_b = [row.id for row in db.query(models.ScoutingContributor).order_by(models.ScoutingContributor.id).all()]
db.close()
client.post(f"/admin/scouting/contributors/{contrib_a}/account", json={"account_user_id": ALICE}, headers=as_user(ADMIN))
client.post(f"/admin/scouting/contributors/{contrib_b}/account", json={"account_user_id": BOB}, headers=as_user(ADMIN))

body = {"application_prospect_ref": PROSPECT, "title": "Mensah - studio test", "sections": {"overview": "Timing passer.", "strengths": "Placement.", "development_areas": "Velocity.", "projected_role": "Day 2 starter."},
        "film_context": "Two games", "publication_permission": True, "change_summary": "Initial"}

# Authorized prospect selection.
unknown = client.post("/contributor/scouting/reports", json=dict(body, application_prospect_ref="app-prospect:2027:not-a-real-prospect"), headers=as_user(ALICE))
check("unknown prospect refused", unknown.status_code == 422 and "inventory" in unknown.text, unknown.text[:120])
check("non-governed reference refused", client.post("/contributor/scouting/reports", json=dict(body, application_prospect_ref="Darian Mensah"), headers=as_user(ALICE)).status_code == 422)
created = client.post("/contributor/scouting/reports", json=body, headers=as_user(ALICE)).json()
rid = created.get("id")
check("inventory prospect accepted", created.get("status") == "DRAFT")
check("edit to an unknown prospect refused", client.put(f"/contributor/scouting/reports/{rid}", json=dict(body, application_prospect_ref="app-prospect:2027:nobody"), headers=as_user(ALICE)).status_code == 422)

# Authorized prospect list and submission completeness.
check("contributor reads the authorized prospect list", len(client.get("/contributor/scouting/prospects", headers=as_user(ALICE)).json()) >= 400 and PROSPECT in client.get("/contributor/scouting/prospects", headers=as_user(ALICE)).json())
check("prospect list needs a designated contributor", client.get("/contributor/scouting/prospects", headers=as_user("00000000-0000-4000-8000-0000000000ff")).status_code == 403)
thin = client.post("/contributor/scouting/reports", json=dict(body, sections={"overview": "Only a summary."}), headers=as_user(ALICE)).json()
thin_submit = client.post(f"/contributor/scouting/reports/{thin['id']}/submit", headers=as_user(ALICE))
check("incomplete report cannot be submitted", thin_submit.status_code == 422 and "strengths" in thin_submit.text, thin_submit.text[:120])

# Withdrawal of a published report by its author.
check("cannot withdraw a draft", client.post(f"/contributor/scouting/reports/{rid}/withdraw", headers=as_user(ALICE)).status_code == 409)
client.post(f"/contributor/scouting/reports/{rid}/submit", headers=as_user(ALICE))
check("admin publishes", client.post(f"/admin/scouting/reports/{rid}/publish", headers=as_user(ADMIN)).json().get("status") == "PUBLISHED")
db = Session()
db.add(models.ContributorEvidenceSubmission(report_id=rid, application_prospect_ref=PROSPECT, contributor_id=contrib_a, publisher_independence_key=f"organization:{org_a_id}", observation_json="{}", evidence_state="QUALIFIED_PENDING_FIE_GATES", evaluation_authorized=False, created_by=ADMIN, updated_by=ADMIN))
db.commit(); db.close()
check("public before withdrawal", len(client.get(f"/prospects/{PROSPECT}/contributor-reports").json()) == 1)
check("another contributor cannot withdraw it", client.post(f"/contributor/scouting/reports/{rid}/withdraw", headers=as_user(BOB)).status_code == 404)
check("author withdraws own published report", client.post(f"/contributor/scouting/reports/{rid}/withdraw", headers=as_user(ALICE)).json().get("status") == "UNPUBLISHED")
check("withdrawn report no longer public", client.get(f"/prospects/{PROSPECT}/contributor-reports").json() == [])
db = Session()
evidence = db.query(models.ContributorEvidenceSubmission).filter(models.ContributorEvidenceSubmission.report_id == rid).one()
audit = [row.action for row in db.query(models.ContributorScoutingAudit).filter(models.ContributorScoutingAudit.entity_type == "REPORT", models.ContributorScoutingAudit.entity_id == rid).all()]
db.close()
check("linked evidence withdrawn with the report", evidence.evidence_state == "UNAVAILABLE_REPORT_WITHDRAWN" and evidence.evaluation_authorized is False)
check("withdrawal audited", "CONTRIBUTOR_WITHDRAW" in audit, str(audit))
check("contributor still cannot publish or archive", all(client.post(f"/contributor/scouting/reports/{rid}/{a}", headers=as_user(ALICE)).status_code == 403 for a in ("publish", "archive", "unpublish")))
check("withdrawn report stays locked for edits", client.put(f"/contributor/scouting/reports/{rid}", json=body, headers=as_user(ALICE)).status_code == 409)
check("admin archives", client.post(f"/admin/scouting/reports/{rid}/archive", headers=as_user(ADMIN)).json().get("status") == "ARCHIVED")
check("archived report cannot be republished", client.post(f"/admin/scouting/reports/{rid}/publish", headers=as_user(ADMIN)).status_code == 409)

failed = [name for name, ok, _ in results if not ok]
print(f"\n{len(results) - len(failed)}/{len(results)} checks passed")
sys.exit(1 if failed else 0)
