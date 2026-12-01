"""BETA-08: reference-data write protection (offline; stubbed database and identity).

Verifies that create/update/delete on /players, /teams and /draft_picks:
- reject unauthenticated callers (401),
- fail closed when no administrator policy is configured (503),
- reject signed-in non-administrators (403),
- reach the handler only for a configured content administrator,
and that public reads remain unauthenticated.
No real database, network or account is used.
Run from the repository root:  venv\\Scripts\\python.exe backend\\scripts\\validate_beta08_reference_write_protection.py
"""

import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
# Same convention as the existing backend tests: an unreachable placeholder; never connected.
os.environ.setdefault("DATABASE_URL", "postgresql://unused@127.0.0.1:1/unused")

from fastapi.testclient import TestClient  # noqa: E402

from backend import main  # noqa: E402
from backend.apps import crud  # noqa: E402
from backend.apps.P27B3B1_lbht_identity_rc2 import VerifiedLBHTIdentity  # noqa: E402
from backend.apps.promotion_authorization import current_lbht_member  # noqa: E402

ADMIN = "11111111-1111-4111-8111-111111111111"
MEMBER = "22222222-2222-4222-8222-222222222222"
handler_calls = []


class StubRow(dict):
    def __getattr__(self, name):
        return self.get(name)


def stub(name):
    def run(*args, **kwargs):
        handler_calls.append(name)
        return None  # handlers translate None into 404: proves the handler was reached
    return run


for name in ["create_player", "update_player", "delete_player", "create_team", "update_team", "delete_team",
             "create_draft_pick", "update_draft_pick", "delete_draft_pick"]:
    setattr(crud, name, stub(name))
crud.get_teams = lambda *a, **k: []
crud.get_draft_picks = lambda *a, **k: []


def fake_db():
    yield None


main.app.dependency_overrides[main.get_db] = fake_db
client = TestClient(main.app)
results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))


WRITES = [
    ("POST", "/players/", {"name": "x"}), ("PUT", "/players/1", {}), ("DELETE", "/players/1", None),
    ("POST", "/teams/", {"name": "x"}), ("PUT", "/teams/1", {}), ("DELETE", "/teams/1", None),
    ("POST", "/draft_picks/", {}), ("PUT", "/draft_picks/1", {}), ("DELETE", "/draft_picks/1", None),
]


def call(method, path, body):
    return client.request(method, path, json=body) if body is not None else client.request(method, path)


def as_user(user_id):
    main.app.dependency_overrides[current_lbht_member] = lambda: VerifiedLBHTIdentity(user_id=user_id)


def anonymous():
    main.app.dependency_overrides.pop(current_lbht_member, None)


saved = {key: os.environ.get(key) for key in ["LBHT_CONTENT_ADMIN_USER_IDS", "LBHT_PROMOTION_ADMIN_USER_IDS", "LBHT_AUTH_SUPABASE_PROJECT_REF", "LBHT_AUTH_SUPABASE_URL", "LBHT_AUTH_SUPABASE_ANON_KEY"]}
try:
    # Fabricated but well-formed auth configuration, so a missing token yields 401.
    os.environ["LBHT_AUTH_SUPABASE_PROJECT_REF"] = "abcdefghijklmnopqrst"
    os.environ["LBHT_AUTH_SUPABASE_URL"] = "https://abcdefghijklmnopqrst.supabase.co"
    os.environ["LBHT_AUTH_SUPABASE_ANON_KEY"] = "sb_publishable_offline_check"

    anonymous()
    for method, path, body in WRITES:
        response = call(method, path, body)
        check(f"anonymous {method} {path} -> 401", response.status_code == 401, response.status_code)

    as_user(ADMIN)
    os.environ.pop("LBHT_CONTENT_ADMIN_USER_IDS", None)
    os.environ.pop("LBHT_PROMOTION_ADMIN_USER_IDS", None)
    for method, path, body in WRITES:
        response = call(method, path, body)
        check(f"no admin policy {method} {path} -> 503", response.status_code == 503, response.status_code)

    os.environ["LBHT_CONTENT_ADMIN_USER_IDS"] = ADMIN
    as_user(MEMBER)
    for method, path, body in WRITES:
        response = call(method, path, body)
        check(f"non-admin {method} {path} -> 403", response.status_code == 403, response.status_code)

    as_user(ADMIN)
    handler_calls.clear()
    for method, path, body in WRITES:
        response = call(method, path, body)
        # Reaching the handler: 404 from a stubbed None (PUT/DELETE) or 422/500-free validation path (POST).
        check(f"admin {method} {path} passes authorization", response.status_code not in (401, 403, 503), response.status_code)
    check("admin requests reached the handlers", len(handler_calls) >= 6, handler_calls)

    anonymous()
    check("public read /teams/ stays open", client.get("/teams/").status_code == 200)
    check("public read /draft_picks/ stays open", client.get("/draft_picks/").status_code == 200)
finally:
    for key, value in saved.items():
        if value is None:
            os.environ.pop(key, None)
        else:
            os.environ[key] = value
    main.app.dependency_overrides.clear()

passed = sum(1 for _, ok, _ in results if ok)
for name, ok, detail in results:
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + ("" if ok else f"  ({detail})"))
print(f"\nBETA-08 reference write protection: {passed}/{len(results)} passed")
sys.exit(0 if passed == len(results) else 1)
