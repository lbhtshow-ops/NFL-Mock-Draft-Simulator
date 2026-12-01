"""BETA-09A contributor UI integration: offline checks for the role endpoint, the
designation list, the contributor-visible review note and the publish safeguard.
In-memory SQLite + FastAPI TestClient with stubbed identity; no real database,
network or account.
Run from the repository root:  venv\\Scripts\\python.exe backend\\scripts\\validate_beta09a_contributor_ui_backend.py
"""

import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
os.environ.setdefault("DATABASE_URL", "postgresql://unused@127.0.0.1:1/unused")

from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

from backend import main  # noqa: E402
from backend.apps import contributor_workflow, models  # noqa: E402
from backend.apps.P27B3B1_lbht_identity_rc2 import VerifiedLBHTIdentity  # noqa: E402
from backend.apps.promotion_authorization import current_lbht_member  # noqa: E402

ADMIN = "11111111-1111-4111-8111-111111111111"
WRITER = "22222222-2222-4222-8222-222222222222"
OTHER = "33333333-3333-4333-8333-333333333333"
results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))


engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
models.Base.metadata.create_all(engine)
Session = sessionmaker(bind=engine)


def fake_db():
    db = Session()
    try:
        yield db
    finally:
        db.close()


main.app.dependency_overrides[main.get_db] = fake_db
main.app.dependency_overrides[contributor_workflow.get_db] = fake_db
client = TestClient(main.app)


def as_user(user_id):
    main.app.dependency_overrides[current_lbht_member] = lambda: VerifiedLBHTIdentity(user_id=user_id)


saved = os.environ.get("LBHT_CONTENT_ADMIN_USER_IDS")
os.environ["LBHT_CONTENT_ADMIN_USER_IDS"] = ADMIN
try:
    as_user(OTHER)
    roles = client.get("/me/scouting-roles").json()
    check("roles: member without roles sees none", roles == {"content_administrator": False, "contributor": False}, roles)
    check("roles: designations list is admin-only", client.get("/admin/scouting/contributors/designations").status_code == 403)

    as_user(ADMIN)
    check("roles: administrator", client.get("/me/scouting-roles").json()["content_administrator"] is True)
    org = client.post("/admin/scouting/organizations", json={"display_name": "Fixture Org"}).json()
    analyst = client.post("/admin/scouting/contributors", json={"organization_id": org["id"], "display_name": "Fixture Analyst"}).json()
    unlinked = client.post("/admin/scouting/contributors", json={"organization_id": org["id"], "display_name": "Unlinked Analyst"}).json()
    client.post(f"/admin/scouting/contributors/{analyst['id']}/account", json={"account_user_id": WRITER})
    designations = client.get("/admin/scouting/contributors/designations").json()
    check("designations: linked account shown to administrators", any(row["contributor_id"] == analyst["id"] and row["account_user_id"] == WRITER for row in designations), designations)
    check("designations: unlinked analyst has no account", any(row["contributor_id"] == unlinked["id"] and row["account_user_id"] is None for row in designations))

    as_user(WRITER)
    check("roles: designated contributor", client.get("/me/scouting-roles").json() == {"content_administrator": False, "contributor": True})
    body = {"application_prospect_ref": "app-prospect:fixture", "title": "Fixture report", "sections": {"overview": "Fixture text."}, "publication_permission": True}
    report = client.post("/contributor/scouting/reports", json=body).json()

    as_user(ADMIN)
    check("publish: a contributor's unsubmitted draft is refused", client.post(f"/admin/scouting/reports/{report['id']}/publish").status_code == 409)
    as_user(WRITER)
    client.post(f"/contributor/scouting/reports/{report['id']}/submit")
    as_user(ADMIN)
    rejected = client.post(f"/admin/scouting/reports/{report['id']}/reject", json={"note": "Please add film context."})
    check("review: return for changes", rejected.status_code == 200 and rejected.json()["status"] == "REJECTED")
    check("publish: a returned contributor report is refused until resubmitted", client.post(f"/admin/scouting/reports/{report['id']}/publish").status_code == 409)

    as_user(WRITER)
    mine = client.get("/contributor/scouting/reports").json()
    check("review note visible to the report's author", mine[0]["review_note"] == "Please add film context.", mine)
    client.put(f"/contributor/scouting/reports/{report['id']}", json={**body, "film_context": "Two games"})
    client.post(f"/contributor/scouting/reports/{report['id']}/submit")
    check("review note cleared once resubmitted", client.get("/contributor/scouting/reports").json()[0]["review_note"] is None)

    as_user(ADMIN)
    published = client.post(f"/admin/scouting/reports/{report['id']}/publish")
    check("publish: submitted report publishes", published.status_code == 200 and published.json()["status"] == "PUBLISHED")
    client.post(f"/admin/scouting/reports/{report['id']}/archive")
    check("publish: archived report is never republished", client.post(f"/admin/scouting/reports/{report['id']}/publish").status_code == 409)

    admin_report = client.post("/admin/scouting/reports", json={**body, "organization_id": org["id"], "contributor_id": unlinked["id"], "title": "Admin-written"}).json()
    check("publish: administrator-written draft publishes directly", client.post(f"/admin/scouting/reports/{admin_report['id']}/publish").status_code == 200)

    main.app.dependency_overrides.pop(current_lbht_member, None)
    check("roles: signed out is 401", client.get("/me/scouting-roles").status_code == 401)
finally:
    if saved is None:
        os.environ.pop("LBHT_CONTENT_ADMIN_USER_IDS", None)
    else:
        os.environ["LBHT_CONTENT_ADMIN_USER_IDS"] = saved
    main.app.dependency_overrides.clear()

passed = sum(1 for _, ok, _ in results if ok)
for name, ok, detail in results:
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + ("" if ok else f"  ({detail})"))
print(f"\nBETA-09A contributor UI backend: {passed}/{len(results)} passed")
sys.exit(0 if passed == len(results) else 1)
