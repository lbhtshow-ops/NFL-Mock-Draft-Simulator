import os
import sys
from types import SimpleNamespace
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))
os.environ.setdefault("DATABASE_URL", "postgresql://unused@127.0.0.1:1/unused")

from fastapi import HTTPException
from backend.apps import models
from backend.apps.draft_access_authorization import draft_owner_for_creation, require_draft_access, require_child_access
from backend.apps.draft_result_sharing import create_result_share
from backend import main

ALICE = "11111111-1111-4111-8111-111111111111"
BOB = "22222222-2222-4222-8222-222222222222"
ADMIN = "33333333-3333-4333-8333-333333333333"
os.environ["LBHT_CONTENT_ADMIN_USER_IDS"] = ADMIN

class Query:
    def __init__(self, rows): self.rows = rows
    def filter(self, *conditions): return self
    def first(self): return self.rows[0] if self.rows else None
    def all(self): return self.rows
class DB:
    def __init__(self, rows): self.rows = rows; self.added = []
    def query(self, model): return Query(self.rows.get(model, []))
    def add(self, value): self.added.append(value)
    def commit(self): pass

def identity(value): return SimpleNamespace(user_id=value)
def denied(fn):
    try: fn()
    except HTTPException as exc: return exc.status_code
    return None

assert draft_owner_for_creation(identity(ALICE)) == ALICE
owned = SimpleNamespace(id=7, owner_user_id=ALICE)
legacy = SimpleNamespace(id=141, owner_user_id=None)
assert require_draft_access(DB({models.MockDraft:[owned]}), 7, identity(ALICE)) is owned
assert denied(lambda: require_draft_access(DB({models.MockDraft:[owned]}), 7, identity(BOB))) == 404
assert require_draft_access(DB({models.MockDraft:[owned]}), 7, identity(ADMIN)) is owned
assert denied(lambda: require_draft_access(DB({models.MockDraft:[legacy]}), 141, identity(ALICE))) == 404
assert require_draft_access(DB({models.MockDraft:[legacy]}), 141, identity(ADMIN)) is legacy
child = SimpleNamespace(id=9, mock_draft_id=7)
db = DB({models.MockDraft:[owned], models.MockDraftPick:[child]})
assert require_child_access(db, models.MockDraftPick, 9, identity(ALICE)) is child
assert denied(lambda: require_child_access(db, models.MockDraftPick, 9, identity(BOB))) == 404
completed = SimpleNamespace(id=10, mock_draft_id=7, player_id=99)
share_db = DB({models.MockDraft:[owned], models.MockDraftPick:[completed]})
share_result = create_result_share(share_db, 7, identity(ALICE))
assert share_result["read_only"] is True and len(share_result["token"]) >= 32
assert len(share_db.added) == 1 and share_db.added[0].token_hash != share_result["token"] and len(share_db.added[0].token_hash) == 64
assert denied(lambda: create_result_share(DB({models.MockDraft:[owned], models.MockDraftPick:[completed]}), 7, identity(BOB))) == 404
incomplete = SimpleNamespace(id=11, mock_draft_id=7, player_id=None)
assert denied(lambda: create_result_share(DB({models.MockDraft:[owned], models.MockDraftPick:[incomplete]}), 7, identity(ALICE))) == 409
public_share_routes = [route for route in main.app.routes if getattr(route, "path", "") == "/shared-draft-results/{share_token}"]
assert len(public_share_routes) == 1 and public_share_routes[0].methods == {"GET"}
protected_share_routes = [route for route in main.app.routes if getattr(route, "path", "") == "/mock_drafts/{mock_draft_id}/result-share"]
assert {next(iter(route.methods)) for route in protected_share_routes} == {"POST", "DELETE"}
for route in protected_share_routes:
    assert "require_private_beta_member" in {getattr(item.call, "__name__", "") for item in route.dependant.dependencies}
print("BETA-06H draft ownership and read-only sharing: 15 policy checks PASS")
