"""V25.7: what the Results page and shared links read about a draft's grade (design §7, §8, §8.1).

The server decides which rules apply, from two facts only: whether the draft's current run was completed after
the owner's activation step (mock_drafts.completed_at >= evaluation_activations.activated_at), and whether a grade
made by LBHT's grader exists. The page never decides from a flag, a browser setting or its own clock.

- Graded by LBHT (completed after activation): only the SERVER_VERIFIED grade is shown. Until it exists the page
  says the grade is being prepared (job waiting or running) or isn't available yet (no job, or the job failed).
- Earlier drafts (completed before activation, or never completed): the grade a member's browser saved
  (MEMBER_BROWSER_ORIGINAL) is shown with its own label; with none anywhere, the owner may ask for a grade with
  the current model (CURRENT_MODEL_REQUEST), which goes through the same job queue and is labelled as such.
- Shared links show the SERVER_VERIFIED grade only (decision D2).

Reading never depends on EVALUATION_SERVER_GRADING; only offering a new current-model request does, because
nothing would grade it while the worker is paused.
"""
import json
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from . import models
from .draft_access_authorization import _canonical
from .evaluation_capture import draft_record, identity_for, store_inputs, current_evaluator
from .evaluation_worker import grading_enabled

ACTIVATION_NAME = "V25.7"
SERVER_VERIFIED = "SERVER_VERIFIED"
MEMBER_BROWSER_ORIGINAL = "MEMBER_BROWSER_ORIGINAL"
CURRENT_MODEL_REQUEST = "CURRENT_MODEL_REQUEST"
WAITING = ("PENDING", "RUNNING")


def _utc(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)  # SQLite returns naive UTC


def activated_at(db: Session) -> datetime | None:
    return _utc(db.query(models.EvaluationActivation.activated_at).filter(
        models.EvaluationActivation.name == ACTIVATION_NAME).scalar())


def graded_by_lbht(db: Session, draft) -> bool:
    """True when the draft's current run was completed after activation (the unambiguous rule of design §4)."""
    start, done = activated_at(db), _utc(draft.completed_at)
    return bool(start and done and done >= start)


def _complete(db: Session, draft_id: int) -> bool:
    open_picks = db.query(func.count(models.MockDraftPick.id)).filter(
        models.MockDraftPick.mock_draft_id == draft_id, models.MockDraftPick.player_id.is_(None)).scalar()
    made = db.query(func.count(models.MockDraftPick.id)).filter(
        models.MockDraftPick.mock_draft_id == draft_id, models.MockDraftPick.player_id.isnot(None)).scalar()
    return not open_picks and bool(made)


def _grade(row) -> dict | None:
    if row is None:
        return None
    return {"evaluation_version": row.evaluation_version, "evaluations": json.loads(row.payload_json),
            "created_at": _utc(row.created_at).isoformat() if row.created_at else None}


def _rows(db: Session, draft_id: int, keys: dict, provenance: str):
    return (db.query(models.DraftEvaluationSnapshot)
            .filter(models.DraftEvaluationSnapshot.mock_draft_id == draft_id,
                    models.DraftEvaluationSnapshot.selection_fingerprint_sha256 == keys["selection_fingerprint_sha256"],
                    models.DraftEvaluationSnapshot.trade_inputs_sha256 == keys["trade_inputs_sha256"],
                    models.DraftEvaluationSnapshot.provenance == provenance)
            .order_by(models.DraftEvaluationSnapshot.id.desc()))


def _job_state(db: Session, draft_id: int, identity: str, kind: str) -> str | None:
    if kind == "ORIGINAL" and db.query(models.EvaluationCaptureRequest.id).filter(
            models.EvaluationCaptureRequest.mock_draft_id == draft_id, models.EvaluationCaptureRequest.state == "PENDING").first():
        return "PREPARING"  # completed moments ago; the worker is capturing it
    states = [row[0] for row in db.query(models.DraftEvaluationInput.job_state).filter(
        models.DraftEvaluationInput.mock_draft_id == draft_id, models.DraftEvaluationInput.identity_sha256 == identity,
        models.DraftEvaluationInput.job_kind == kind).all()]
    if any(state in WAITING for state in states):
        return "PREPARING"
    return "UNAVAILABLE" if states else None


def is_owner(draft, identity) -> bool:
    return identity is not None and draft.owner_user_id == _canonical(identity.user_id)


def grade_view(db: Session, draft, identity=None) -> dict:
    """The current run's grade for the Results page. Read-only."""
    keys = identity_for(draft_record(db, draft))
    lbht = graded_by_lbht(db, draft)
    owner = is_owner(draft, identity)
    verified = _grade(_rows(db, draft.id, keys, SERVER_VERIFIED).first())
    view = {
        "rules": "GRADED_BY_LBHT" if lbht else "EARLIER_DRAFT",
        "trade_inputs_sha256": keys["trade_inputs_sha256"],
        "verified": verified,
        "status": "READY" if verified else None,
        "saved_original": None, "current_model": None, "current_model_status": None,
        "can_save_original": False, "can_request_current_model": False,
    }
    if lbht:
        if not verified:
            view["status"] = _job_state(db, draft.id, keys["identity_sha256"], "ORIGINAL") or "UNAVAILABLE"
        return view
    view["saved_original"] = _grade(_rows(db, draft.id, keys, MEMBER_BROWSER_ORIGINAL).first())
    view["current_model"] = _grade(_rows(db, draft.id, keys, CURRENT_MODEL_REQUEST).first())
    if view["current_model"] is None:
        view["current_model_status"] = _job_state(db, draft.id, keys["identity_sha256"], CURRENT_MODEL_REQUEST)
    complete = _complete(db, draft.id)
    view["can_save_original"] = owner and complete and view["saved_original"] is None
    view["can_request_current_model"] = (owner and complete and grading_enabled() and verified is None
                                         and view["saved_original"] is None and view["current_model"] is None
                                         and view["current_model_status"] is None)
    return view


def require_owner_of_earlier_draft(db: Session, draft, identity) -> None:
    """Writes are the draft owner's alone (administrators read but never write), and only for earlier drafts."""
    if not is_owner(draft, identity):
        raise HTTPException(status_code=403, detail="Only the draft's owner can save its grade")
    if graded_by_lbht(db, draft):
        raise HTTPException(status_code=409, detail="This draft is graded by LBHT")


def request_current_model_grade(db: Session, draft, identity) -> dict:
    """Owner asks for a grade with the current model; queued like any other grading job (design §5.3)."""
    require_owner_of_earlier_draft(db, draft, identity)
    if not _complete(db, draft.id):
        raise HTTPException(status_code=409, detail="Only a completed draft can be graded")
    if not grading_enabled():
        raise HTTPException(status_code=503, detail="Grading isn't available right now. Please try again later.")
    current_evaluator()  # fails loudly before anything is written if the evaluator file is missing
    store_inputs(db, draft, job_kind=CURRENT_MODEL_REQUEST)
    db.commit()
    return grade_view(db, draft, identity)


def shared_grade(db: Session, draft) -> dict:
    """Shared links carry the grade made by LBHT's grader only (decision D2)."""
    keys = identity_for(draft_record(db, draft))
    return {"verified": _grade(_rows(db, draft.id, keys, SERVER_VERIFIED).first())}
