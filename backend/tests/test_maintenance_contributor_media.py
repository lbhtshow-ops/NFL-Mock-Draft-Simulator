"""Maintenance RC offline acceptance: contributor media uploads and administrator member search.

In-memory SQLite, LBHT sign-in replaced by a test header, member directory replaced by a stub.
No local/production database, no network.

    DATABASE_URL=postgresql://unused@127.0.0.1:1/unused venv/Scripts/python.exe backend/tests/test_maintenance_contributor_media.py
"""

import base64
import io
import os
import sys
from types import SimpleNamespace

os.environ.setdefault("DATABASE_URL", "postgresql://unused@127.0.0.1:1/unused")
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))

from fastapi import Header, HTTPException  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from PIL import Image  # noqa: E402
from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

import backend.main as main  # noqa: E402
from backend.apps import contributor_media as media  # noqa: E402
from backend.apps import models  # noqa: E402
from backend.apps import promotion_authorization as auth  # noqa: E402

ADMIN = "00000000-0000-4000-8000-0000000000aa"
MEMBER = "00000000-0000-4000-8000-00000000a11c"
# MEDIA_ACCEPT_DATABASE_URL: run the same acceptance against an isolated PostgreSQL database that was migrated with
# alembic (real tables, RLS and grants from b7d41e9c2a60). Otherwise in-memory SQLite.
ACCEPT_URL = os.environ.get("MEDIA_ACCEPT_DATABASE_URL")
if ACCEPT_URL:
    assert "127.0.0.1:55441" in ACCEPT_URL, "isolated rehearsal cluster only"
    engine = create_engine(ACCEPT_URL)
else:
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    models.Base.metadata.create_all(engine, tables=[models.ScoutingContributorOrganization.__table__, models.ScoutingContributor.__table__, models.ContributorScoutingAudit.__table__, media.ScoutingMediaAsset.__table__])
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
main.app.dependency_overrides[media.get_db] = override_db
main.app.dependency_overrides[auth.current_lbht_member] = override_member
main.app.dependency_overrides[auth.require_content_administrator] = override_admin
client = TestClient(main.app)
as_user = lambda user: {"X-Test-User": user}  # noqa: E731
results = []


def check(name, condition, detail=""):
    results.append(bool(condition))
    print(("PASS " if condition else "FAIL ") + name + (f"  [{detail}]" if detail and not condition else ""))


def png(width, height, exif=False):
    image = Image.new("RGB", (width, height), (20, 60, 120))
    out = io.BytesIO()
    if exif:
        data = Image.Exif(); data[0x010E] = "secret-gps-note"
        image.save(out, format="JPEG", exif=data.tobytes())
    else:
        image.save(out, format="PNG")
    return base64.b64encode(out.getvalue()).decode()


db = Session()
db.add(models.ScoutingContributorOrganization(display_name="Media Org", biography="", status="ACTIVE", created_by=ADMIN, updated_by=ADMIN)); db.commit()
org_id = db.query(models.ScoutingContributorOrganization).first().id
db.add(models.ScoutingContributor(organization_id=org_id, display_name="Media Analyst", biography="", status="ACTIVE", created_by=ADMIN, updated_by=ADMIN)); db.commit()
analyst_id = db.query(models.ScoutingContributor).first().id
db.close()

r = client.put(f"/admin/scouting/organizations/{org_id}/logo", json={"data_base64": png(1200, 600)}, headers=as_user(MEMBER))
check("Non-administrator cannot upload", r.status_code == 403, r.status_code)
r = client.put(f"/admin/scouting/organizations/{org_id}/logo", json={"data_base64": png(1200, 600)}, headers=as_user(ADMIN))
check("Administrator uploads a logo", r.status_code == 200, r.text)
logo = r.json().get("logo_url", "")
check("Logo is resized to fit 512 px and stored as a media path", logo.startswith("/scouting/media/") and r.json()["width"] == 512 and r.json()["height"] == 256, r.json())
served = client.get(logo)
check("Public can load the active organization's logo as WebP (cached at most 5 minutes, so removal takes effect quickly)", served.status_code == 200 and served.headers["content-type"] == "image/webp" and "max-age=300" in served.headers.get("cache-control", "") and served.headers.get("x-content-type-options") == "nosniff", served.status_code)
r = client.put(f"/admin/scouting/contributors/{analyst_id}/avatar", json={"data_base64": png(900, 500, exif=True)}, headers=as_user(ADMIN))
avatar = r.json().get("avatar_url", "")
check("Analyst photo is cropped square to 400 px", r.status_code == 200 and r.json()["width"] == 400 and r.json()["height"] == 400, r.text)
check("Metadata is stripped (EXIF text absent from stored image)", b"secret-gps-note" not in client.get(avatar).content)
r = client.put(f"/admin/scouting/organizations/{org_id}/logo", json={"data_base64": base64.b64encode(b"<html><script>alert(1)</script></html>").decode()}, headers=as_user(ADMIN))
check("Non-image file is rejected", r.status_code == 422, r.text)
r = client.put(f"/admin/scouting/organizations/{org_id}/logo", json={"data_base64": png(20, 20)}, headers=as_user(ADMIN))
check("Tiny image is rejected", r.status_code == 422, r.text)
big = base64.b64encode(os.urandom(5 * 1024 * 1024 + 10)).decode()
r = client.put(f"/admin/scouting/organizations/{org_id}/logo", json={"data_base64": big}, headers=as_user(ADMIN))
check("Upload over 5 MB is rejected", r.status_code in (413, 422), r.status_code)
bomb = Image.new("L", (8000, 8000)); out = io.BytesIO(); bomb.save(out, format="PNG")
r = client.put(f"/admin/scouting/organizations/{org_id}/logo", json={"data_base64": base64.b64encode(out.getvalue()).decode()}, headers=as_user(ADMIN))
check("Image over 40 megapixels (decompression bomb) is rejected", r.status_code == 422, r.status_code)
r = client.put(f"/admin/scouting/organizations/{org_id}/logo", json={"data_base64": png(300, 300)}, headers=as_user(ADMIN))
replaced = r.json().get("logo_url")
check("Replacing a logo serves the new one and deletes the old one", r.status_code == 200 and replaced != logo and client.get(logo).status_code == 404 and client.get(replaced).status_code == 200)
db = Session(); db.query(models.ScoutingContributor).filter(models.ScoutingContributor.id == analyst_id).update({"status": "INACTIVE"}); db.commit(); db.close()
check("An inactive analyst's photo is not publicly served", client.get(avatar).status_code == 404)
r = client.delete(f"/admin/scouting/organizations/{org_id}/logo", headers=as_user(ADMIN))
check("Removing a logo clears it and stops serving it", r.status_code == 200 and client.get(replaced).status_code == 404)
db = Session(); remaining = db.query(media.ScoutingMediaAsset).count(); audits = [row.action for row in db.query(models.ContributorScoutingAudit).all()]; db.close()
check("Only the analyst photo remains stored", remaining == 1, remaining)
check("Uploads, replacement and removal are audited", {"UPLOAD_IMAGE", "REPLACE_IMAGE", "REMOVE_IMAGE"} <= set(audits), audits)
check("Unknown media path is 404", client.get("/scouting/media/not-an-id.webp").status_code == 404)

for name in ("LBHT_AUTH_SUPABASE_PROJECT_REF", "LBHT_AUTH_SUPABASE_URL", "LBHT_AUTH_SUPABASE_ANON_KEY"): os.environ.pop(name, None)
bearer = {**as_user(ADMIN), "Authorization": "Bearer test-admin-token"}
r = client.get("/admin/scouting/members/search", params={"q": "scout"}, headers=bearer)
check("Member search fails closed when the members platform is not configured", r.status_code == 503, r.status_code)
check("Member search needs the administrator's own token (no server credential)", client.get("/admin/scouting/members/search", params={"q": "scout"}, headers=as_user(ADMIN)).status_code == 401)
import inspect
check("No service-role or directory credential is read", "SERVICE_ROLE" not in inspect.getsource(media).upper() and "DIRECTORY_KEY" not in inspect.getsource(media))
sent = {}
class FakeResponse:
    status_code = 200
    def json(self): return [{"id": MEMBER, "username": "scout_alice", "email": "alice@example.test"}]
def fake_post(url, json=None, headers=None, timeout=None):
    sent.update(url=url, body=json, headers=headers); return FakeResponse()
os.environ.update(LBHT_AUTH_SUPABASE_PROJECT_REF="abcdefghijklmnopqrst", LBHT_AUTH_SUPABASE_URL="https://abcdefghijklmnopqrst.supabase.co", LBHT_AUTH_SUPABASE_ANON_KEY="public-anon-key")
real_post = media.requests.post; media.requests.post = fake_post
r = client.get("/admin/scouting/members/search", params={"q": "scout"}, headers=bearer)
media.requests.post = real_post
check("Lookup calls only the narrow members-platform function with the caller's token and the public key", r.status_code == 200 and sent.get("url", "").endswith("/rest/v1/rpc/lbht_admin_member_lookup") and sent["headers"]["Authorization"] == "Bearer test-admin-token" and sent["headers"]["apikey"] == "public-anon-key" and sent["body"] == {"p_query": "scout"}, (r.status_code, sent.get("url")))
check("Member search is administrator-only", client.get("/admin/scouting/members/search", params={"q": "scout"}, headers=as_user(MEMBER)).status_code == 403)
media._directory_lookup = lambda query, authorization: [{"account_user_id": MEMBER, "username": "scout_alice", "email": "alice@example.test"}] if query in {"scout", "alice@example.test"} else []
r = client.get("/admin/scouting/members/search", params={"q": "scout"}, headers=bearer)
check("Username search returns matching members", r.status_code == 200 and r.json()[0]["username"] == "scout_alice", r.text)
check("Email search requires a full address", client.get("/admin/scouting/members/search", params={"q": "alice@exa"}, headers=bearer).status_code == 422)
check("Wildcard and filter characters are rejected", client.get("/admin/scouting/members/search", params={"q": "a*,or(x)"}, headers=bearer).status_code == 422)
db = Session(); search_audit = db.query(models.ContributorScoutingAudit).filter(models.ContributorScoutingAudit.entity_type == "MEMBER_SEARCH").first(); db.close()
check("Search is audited without storing the query", search_audit is not None and "scout" not in search_audit.details_json, search_audit.details_json if search_audit else None)

print(f"Contributor media and member search: {sum(results)}/{len(results)} passed")
sys.exit(0 if all(results) else 1)
