"""Offline security fixtures for BETA-07 restricted private-beta access."""

import os
import sys
from types import SimpleNamespace

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))
os.environ.setdefault("DATABASE_URL", "postgresql://unused@127.0.0.1:1/unused")

from fastapi import Depends, FastAPI, HTTPException  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from backend.apps import private_beta_authorization as beta  # noqa: E402
from backend import main  # noqa: E402

OWNER = "00000000-0000-4000-8000-000000000001"
TESTER = "00000000-0000-4000-8000-000000000002"
OUTSIDER = "00000000-0000-4000-8000-000000000003"


def status(call):
    try:
        call()
    except HTTPException as exc:
        return exc.status_code
    return 200


os.environ.pop("LBHT_PRIVATE_BETA_OWNER_USER_IDS", None)
os.environ.pop("LBHT_PRIVATE_BETA_TESTER_USER_IDS", None)
assert status(lambda: beta.private_beta_user_ids()) == 503

os.environ["LBHT_PRIVATE_BETA_OWNER_USER_IDS"] = OWNER
os.environ["LBHT_PRIVATE_BETA_TESTER_USER_IDS"] = TESTER
assert beta.require_private_beta_member(SimpleNamespace(user_id=OWNER)).user_id == OWNER
assert beta.require_private_beta_member(SimpleNamespace(user_id=TESTER)).user_id == TESTER
assert status(lambda: beta.require_private_beta_member(SimpleNamespace(user_id=OUTSIDER))) == 403

# Revocation is immediate on the next request and does not affect owner/admin/contributor policy.
os.environ["LBHT_PRIVATE_BETA_TESTER_USER_IDS"] = ""
assert status(lambda: beta.require_private_beta_member(SimpleNamespace(user_id=TESTER))) == 403
assert beta.require_private_beta_member(SimpleNamespace(user_id=OWNER)).user_id == OWNER

# Malformed configuration fails closed instead of partially accepting the list.
os.environ["LBHT_PRIVATE_BETA_TESTER_USER_IDS"] = "not-a-uuid"
assert status(lambda: beta.private_beta_user_ids()) == 503

# Verify the dependency boundary separately from the allowlist parser.
os.environ["LBHT_PRIVATE_BETA_TESTER_USER_IDS"] = TESTER
app = FastAPI()


@app.get("/protected")
def protected(identity=Depends(beta.require_private_beta_member)):
    return {"user_id": identity.user_id}


def member_override():
    return SimpleNamespace(user_id=TESTER)


app.dependency_overrides[beta.current_lbht_member] = member_override
client = TestClient(app)
assert client.get("/protected").status_code == 200

app.dependency_overrides[beta.current_lbht_member] = lambda: SimpleNamespace(user_id=OUTSIDER)
assert client.get("/protected").status_code == 403

# Every active draft-session API is bound to the server dependency, including direct GETs.
protected_prefixes = ("/mock_drafts", "/mock_draft_picks", "/user_controlled_teams")
protected_routes = [route for route in main.app.routes if getattr(route, "path", "").startswith(protected_prefixes)]
assert len(protected_routes) >= 18
for route in protected_routes:
    dependency_names = {getattr(dependency.call, "__name__", "") for dependency in route.dependant.dependencies}
    assert "require_private_beta_member" in dependency_names, route.path

print(f"BETA-07 private beta authorization: 10 policy checks + {len(protected_routes)} direct API bindings PASS")
