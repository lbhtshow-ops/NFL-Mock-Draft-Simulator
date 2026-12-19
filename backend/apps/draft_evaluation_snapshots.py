"""V25.5 durable completed-draft evaluation snapshots (first write wins, insert-only).

The grading engine runs in the frontend. Its first result for a completed draft's exact selections and trade inputs is
stored here and returned on every later view and device, so a completed grade never changes silently when the model
changes. The server verifies that the submitted selection fingerprint matches the draft's actual completed selections
(computed the same way as frontend/src/engines/draftEvaluation/DraftEvaluationSnapshotStore.evaluationFingerprint),
so a snapshot cannot be attached to selections that did not happen.
"""
import hashlib
import json
import re

from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import models

MAX_PAYLOAD_BYTES = 512 * 1024
MEMBER_BROWSER_ORIGINAL = "MEMBER_BROWSER_ORIGINAL"
MAX_TRADE_INPUTS_BYTES = 64 * 1024
VERSION_PATTERN = re.compile(r"^LBHT-DRAFT-EVALUATION-[0-9]+\.[0-9]+\.[0-9]+(?:-[A-Z]+)?$")
# Only engine versions the application has actually shipped (mirrors frontend PRESERVED_VERSIONS). 1.0.0 is the
# production engine before V25.5, so grades already cached in members' browsers remain preservable.
ACCEPTED_VERSIONS = frozenset({
    "LBHT-DRAFT-EVALUATION-1.0.0",
    "LBHT-DRAFT-EVALUATION-2.0.0-CANDIDATE",
    "LBHT-DRAFT-EVALUATION-2.1.0-CANDIDATE",
    "LBHT-DRAFT-EVALUATION-2.2.0",
})
# Letter bands shared by every accepted engine version (frontend letterGrade / legacyLetterGrade).
GRADE_BANDS = ((97, "A+"), (93, "A"), (90, "A-"), (87, "B+"), (83, "B"), (80, "B-"), (77, "C+"), (73, "C"), (70, "C-"), (67, "D+"), (63, "D"), (60, "D-"))


def letter_grade(score: float) -> str:
    return next((letter for floor, letter in GRADE_BANDS if score >= floor), "F")


def _sha(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def _completed_rows(db: Session, mock_draft_id: int):
    return (
        db.query(models.MockDraftPick)
        .filter(models.MockDraftPick.mock_draft_id == mock_draft_id, models.MockDraftPick.player_id.isnot(None))
        .all()
    )


def _identity(row) -> tuple[str, str, str, str]:
    pick_number = row.draft_pick.pick_number if row.draft_pick is not None else ""
    return tuple(str(v) for v in (row.id, row.player_id, row.team_id, pick_number))


def server_selection_fingerprint(db: Session, mock_draft_id: int) -> str:
    return "|".join(sorted(":".join(_identity(row)) for row in _completed_rows(db, mock_draft_id)))


def _reject(detail: str):
    raise HTTPException(status_code=422, detail=f"Evaluation rejected: {detail}")


def _score(value, label: str):
    if value is None:
        return None
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not 0 <= value <= 100:
        _reject(f"{label} score out of range")
    return float(value)


def verify_evaluations(evaluations: list, version: str, rows) -> None:
    """Server-side consistency checks on client-computed evaluations.

    Every evaluation must carry the payload's engine version; every grade must equal the engine's letter band for its
    score; and every graded selection must be one of this draft's actual completed picks (pick id, player, team and
    pick number), with no pick graded twice. A payload that invents grades, grades picks that did not happen, or
    mismatches grade and score is rejected. (A plausible score for a real pick cannot be re-derived here, because the
    engine runs in the browser; such a snapshot is only ever served back to the draft's own owner.)
    """
    actual = {str(row.id): _identity(row) for row in rows}
    seen = set()
    for evaluation in evaluations:
        if not isinstance(evaluation, dict) or evaluation.get("version") != version:
            _reject("engine version mismatch")
        overall = _score(evaluation.get("overallScore"), "overall")
        expected = "Limited" if overall is None else letter_grade(overall)
        if evaluation.get("grade") != expected:
            _reject("overall grade does not match its score")
        for category in (evaluation.get("categories") or {}).values():
            if isinstance(category, dict):
                _score(category.get("score"), "category")
        team_id = str((evaluation.get("team") or {}).get("id"))
        selections = evaluation.get("selections")
        if not isinstance(selections, list):
            _reject("selections required")
        for selection in selections:
            pick = (selection or {}).get("pick") or {}
            pick_id = str(pick.get("id"))
            claimed = (pick_id, str((pick.get("player") or {}).get("id")), str((pick.get("team") or {}).get("id")), str((pick.get("draft_pick") or {}).get("pick_number", "")))
            if actual.get(pick_id) != claimed or claimed[2] != team_id or pick_id in seen:
                _reject("selection is not one of this draft's completed picks")
            seen.add(pick_id)
            score = _score(selection.get("score"), "pick")
            if selection.get("grade") != (None if score is None else letter_grade(score)):
                _reject("pick grade does not match its score")


def _validated(payload) -> tuple[str, str, str, str]:
    version = str(payload.get("evaluation_version") or "")
    if not VERSION_PATTERN.match(version) or version not in ACCEPTED_VERSIONS:
        raise HTTPException(status_code=422, detail="Unknown evaluation version")
    fingerprint = payload.get("selection_fingerprint")
    trade_inputs = payload.get("trade_inputs")
    evaluations = payload.get("evaluations")
    if not isinstance(fingerprint, str) or not fingerprint:
        raise HTTPException(status_code=422, detail="Selection fingerprint required")
    if not isinstance(trade_inputs, str) or len(trade_inputs.encode("utf-8")) > MAX_TRADE_INPUTS_BYTES:
        raise HTTPException(status_code=422, detail="Trade inputs required")
    if not isinstance(evaluations, list) or not evaluations:
        raise HTTPException(status_code=422, detail="Evaluations required")
    body = json.dumps(evaluations, separators=(",", ":"), sort_keys=True)
    if len(body.encode("utf-8")) > MAX_PAYLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Evaluation snapshot too large")
    return version, fingerprint, trade_inputs, body


def _response(row, replayed: bool):
    return {
        "evaluation_version": row.evaluation_version,
        "evaluations": json.loads(row.payload_json),
        "payload_sha256": row.payload_sha256,
        "created_at": row.created_at.isoformat() if row.created_at else None,
        "provenance": row.provenance,
        "replayed": replayed,
    }


def list_snapshots(db: Session, mock_draft_id: int):
    """Browser-saved grades for the draft's CURRENT completed selections (fingerprint computed server-side), one per
    trade-input set. V25.7: grades made by LBHT's grader are read through evaluation_reads.grade_view, never here."""
    rows = (
        db.query(models.DraftEvaluationSnapshot)
        .filter(
            models.DraftEvaluationSnapshot.mock_draft_id == mock_draft_id,
            models.DraftEvaluationSnapshot.provenance == MEMBER_BROWSER_ORIGINAL,
            models.DraftEvaluationSnapshot.selection_fingerprint_sha256 == _sha(server_selection_fingerprint(db, mock_draft_id)),
        )
        .order_by(models.DraftEvaluationSnapshot.id)
        .all()
    )
    return {"snapshots": [{**_response(row, replayed=True), "trade_inputs_sha256": row.trade_inputs_sha256} for row in rows]}


def save_snapshot(db: Session, mock_draft_id: int, payload: dict, identity):
    version, fingerprint, trade_inputs, body = _validated(payload or {})
    rows = _completed_rows(db, mock_draft_id)
    if fingerprint != "|".join(sorted(":".join(_identity(row)) for row in rows)):
        raise HTTPException(status_code=409, detail="Selections changed; evaluation not saved")
    verify_evaluations(payload["evaluations"], version, rows)
    # V25.7: a member's browser grade is one provenance among several; first write wins within it.
    keys = dict(mock_draft_id=mock_draft_id, selection_fingerprint_sha256=_sha(fingerprint), trade_inputs_sha256=_sha(trade_inputs),
                provenance=MEMBER_BROWSER_ORIGINAL)
    existing = db.query(models.DraftEvaluationSnapshot).filter_by(**keys).first()
    if existing is not None:
        return _response(existing, replayed=True)  # first write wins; the stored grade is authoritative
    row = models.DraftEvaluationSnapshot(**keys, evaluation_version=version, methodology_version=version, payload_json=body, payload_sha256=_sha(body), created_by=getattr(identity, "user_id", None))
    db.add(row)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()  # a concurrent first write won
        return _response(db.query(models.DraftEvaluationSnapshot).filter_by(**keys).first(), replayed=True)
    db.refresh(row)
    return _response(row, replayed=False)
