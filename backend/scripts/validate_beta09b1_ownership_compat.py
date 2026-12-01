"""BETA-09B.1: saved-draft ownership works on the database in DATABASE_URL, whether
mock_drafts.owner_user_id is uuid (production, added outside Alembic) or varchar(36)
(created by migration f2b8d4e0a6c5).

Runs the release backend's own ownership code (models + draft_access_authorization)
inside ONE transaction that is always rolled back: nothing is written. Uses fabricated
account ids only and prints no stored identifiers.
Run:  set DATABASE_URL, then  venv\\Scripts\\python.exe backend\\scripts\\validate_beta09b1_ownership_compat.py
Exit code 0 only if every check passes.
"""

import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
for name in ("LBHT_LOCAL_DATABASE_MODE", "LBHT_CONTENT_ADMIN_USER_IDS", "LBHT_PROMOTION_ADMIN_USER_IDS"):
    os.environ.pop(name, None)  # ownership is tested as a non-administrator, against DATABASE_URL only

from fastapi import HTTPException  # noqa: E402
from sqlalchemy import text  # noqa: E402

from backend.apps import models  # noqa: E402
from backend.apps.draft_access_authorization import owned_drafts_query, require_draft_access  # noqa: E402
from backend.database import SessionLocal  # noqa: E402


class Identity:
    def __init__(self, user_id):
        self.user_id = user_id


OWNER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
OTHER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
results = []


def check(name, ok):
    results.append((name, bool(ok)))


def denied(draft_id, identity):
    try:
        require_draft_access(db, draft_id, identity)
        return False
    except HTTPException as error:
        return error.status_code == 404


db = SessionLocal()
try:
    column_type = db.execute(text(
        "SELECT format_type(a.atttypid, a.atttypmod) FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid "
        "WHERE c.relname = 'mock_drafts' AND a.attname = 'owner_user_id' AND NOT a.attisdropped"
    )).scalar()
    print(f"owner_user_id column type: {column_type}")
    unowned_before = db.query(models.MockDraft).filter(models.MockDraft.owner_user_id.is_(None)).count()
    legacy = db.query(models.MockDraft).filter(models.MockDraft.owner_user_id.is_(None)).first()

    draft = models.MockDraft(name="BETA-09B.1 ownership check (rolled back)", num_rounds=1, year=2027, owner_user_id=OWNER.upper())
    db.add(draft)
    db.flush()
    db.expire(draft)
    db.refresh(draft)
    check("owner id stored and read back as a canonical lowercase string", isinstance(draft.owner_user_id, str) and draft.owner_user_id == OWNER)
    check("owner can open their own draft", require_draft_access(db, draft.id, Identity(OWNER)).id == draft.id)
    check("another account gets 404 on that draft", denied(draft.id, Identity(OTHER)))
    if legacy is not None:
        check("legacy unowned draft stays hidden from non-administrators (404)", denied(legacy.id, Identity(OWNER)))
    check("owner's draft list contains only the owned draft", [row.id for row in owned_drafts_query(db, Identity(OWNER)).all()] == [draft.id])
    check("another account's draft list is empty", owned_drafts_query(db, Identity(OTHER)).count() == 0)
    check("existing unowned drafts were not changed", db.query(models.MockDraft).filter(models.MockDraft.owner_user_id.is_(None)).count() == unowned_before)
finally:
    db.rollback()
    db.close()

passed = sum(1 for _, ok in results if ok)
for name, ok in results:
    print(f"{'PASS' if ok else 'FAIL'}  {name}")
print(f"\nOwnership compatibility ({column_type}): {passed}/{len(results)} passed")
sys.exit(0 if results and passed == len(results) else 1)
