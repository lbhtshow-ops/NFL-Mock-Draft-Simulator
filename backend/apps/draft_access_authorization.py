"""Server-side saved-draft ownership enforcement for private beta sessions."""
import os
from uuid import UUID
from fastapi import HTTPException
from . import models

def _canonical(value):
    try: return str(UUID(str(value)))
    except (ValueError, TypeError, AttributeError) as exc: raise HTTPException(status_code=401, detail="LBHT authentication required") from exc

def _admin_ids():
    configured = os.environ.get("LBHT_CONTENT_ADMIN_USER_IDS", "").strip() or os.environ.get("LBHT_PROMOTION_ADMIN_USER_IDS", "")
    try: return {str(UUID(value.strip())) for value in configured.split(",") if value.strip()}
    except (ValueError, TypeError) as exc: raise HTTPException(status_code=503, detail="Draft administration policy is unavailable") from exc

def draft_owner_for_creation(identity): return _canonical(identity.user_id)

def require_draft_access(db, draft_id, identity):
    """Allow the immutable owner or an explicit administrator; never infer legacy ownership."""
    draft = db.query(models.MockDraft).filter(models.MockDraft.id == draft_id).first()
    caller = _canonical(identity.user_id)
    if draft is None or (draft.owner_user_id != caller and caller not in _admin_ids()):
        raise HTTPException(status_code=404, detail="Mock draft not found")
    return draft

def require_child_access(db, child_model, child_id, identity):
    child = db.query(child_model).filter(child_model.id == child_id).first()
    if child is None: raise HTTPException(status_code=404, detail="Draft record not found")
    require_draft_access(db, child.mock_draft_id, identity)
    return child

def owned_drafts_query(db, identity):
    caller = _canonical(identity.user_id)
    query = db.query(models.MockDraft)
    return query if caller in _admin_ids() else query.filter(models.MockDraft.owner_user_id == caller)
