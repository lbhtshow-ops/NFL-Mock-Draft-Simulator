"""V25.7: capture a completed draft's grading inputs when its final pick is saved (V25_7_FINAL_DESIGN.md section 5.1).

In the same transaction that saves the final pick, the server:
- sets mock_drafts.completed_at (once);
- stores the player inventory the Results page would read (evaluation_inventory_sets, shared, insert-only);
- stores the draft exactly as the Results page would read it from the API (draft, picks, user_controlled_teams,
  transactions; serialized with the API's own response schemas) plus a PENDING grading job (draft_evaluation_inputs).
No grading happens in the request. Capture runs inside a savepoint: if it fails, nothing of it is stored, the error is
logged and the pick itself is still saved (a member is never blocked from finishing a draft).

Off unless EVALUATION_SERVER_CAPTURE=on, so deploying this code changes nothing until the owner turns it on.
"""
import gzip
import hashlib
import json
import logging
import os
from datetime import datetime, timezone
from pathlib import Path

import threading

from sqlalchemy import func
from sqlalchemy.orm import selectinload
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session

from . import crud, models, schemas
from .prospect_draftability import annotate_draftability

log = logging.getLogger("lbht.evaluation_capture")
EVALUATOR_DIR = Path(__file__).resolve().parents[1] / "evaluator"
CAPTURE_FLAG = "EVALUATION_SERVER_CAPTURE"


def capture_enabled() -> bool:
    return os.getenv(CAPTURE_FLAG, "").strip().lower() == "on"


def current_evaluator() -> dict:
    """backend/evaluator/current.json, checked against the bundle file it names."""
    current = json.loads((EVALUATOR_DIR / "current.json").read_text(encoding="utf-8"))
    bundle = EVALUATOR_DIR / "bundles" / current["file"]
    if not bundle.is_file():
        raise FileNotFoundError(f"Evaluator bundle {current['file']} is missing")
    return current


def _dump(schema, value):
    """Serialize like FastAPI's response_model does (validate from attributes, JSON mode, by alias)."""
    return schema.model_validate(value).model_dump(mode="json", by_alias=True)


def _canonical(value) -> bytes:
    return json.dumps(value, separators=(",", ":"), sort_keys=True, ensure_ascii=False).encode("utf-8")


def _sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _js(value) -> str:
    """String conversion as JavaScript template literals do it, for the values that occur in trade assets."""
    if value is None:
        return "null"
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value)


def applicable_transactions(transactions: list) -> list:
    """frontend/src/utils/draftTransactions.js applicableDraftTransactions: newest first, up to the latest restart."""
    rows = list(transactions or [])
    cut = next((index for index, tx in enumerate(rows) if (tx or {}).get("transaction_type") == "RESTART"), None)
    return [tx for tx in (rows if cut is None else rows[:cut]) if (tx or {}).get("transaction_type") != "RESTART"]


def trade_inputs_fingerprint(transactions: list, team_ids: list) -> str:
    """frontend/src/utils/draftTransactions.js tradeInputsFingerprint (FNV-1a over UTF-16 code units)."""
    ids = {float(team) for team in team_ids}
    rows = []
    for tx in transactions or []:
        if (tx or {}).get("transaction_type") != "TRADE":
            continue
        try:
            participants = json.loads(tx.get("participating_team_ids_json") or "[]")
            if not any(float(team) in ids for team in participants):
                continue
        except (TypeError, ValueError):
            continue
        assets = sorted(
            f"{_js(a.get('asset_type'))}:{_js(a.get('previous_team_id'))}>{_js(a.get('new_team_id'))}:{a.get('asset_metadata_json') or ''}"
            for a in tx.get("assets") or []
        )
        rows.append(",".join(assets))
    if not rows:
        return "none"
    rows.sort()
    text = "|".join(rows).encode("utf-16-le")
    value = 2166136261
    for index in range(0, len(text), 2):
        value ^= text[index] | (text[index + 1] << 8)
        value = (value * 16777619) & 0xFFFFFFFF
    return f"t{len(rows)}-{value:x}"


def selection_fingerprint(picks: list) -> str:
    """frontend DraftEvaluationSnapshotStore.evaluationFingerprint over the API's pick rows."""
    def part(value):
        return "" if value is None else _js(value)
    return "|".join(sorted(
        ":".join(part(v) for v in (pick.get("id"), (pick.get("player") or {}).get("id"), (pick.get("team") or {}).get("id"), (pick.get("draft_pick") or {}).get("pick_number")))
        for pick in picks if pick.get("player")
    ))


def controlled_team_ids(picks: list, controlled_rows: list) -> list:
    """The Results page's controlled teams: teams named in user_controlled_teams that hold a pick, in pick order."""
    wanted = [row.get("team_id") for row in controlled_rows]
    ordered = sorted(picks, key=lambda pick: float((pick.get("draft_pick") or {}).get("pick_number") or 0))
    seen = []
    for pick in ordered:
        team_id = (pick.get("team") or {}).get("id")
        if team_id in wanted and team_id not in seen:
            seen.append(team_id)
    return seen


_inventory_cache = {}
_inventory_lock = threading.Lock()


def _inventory(db: Session, year: int) -> tuple[list, bytes, str]:
    """GET /players/by_year/ for `year` (draftability annotated), cached per process by a fingerprint of the raw rows.

    The annotation depends only on the player rows (and code shipped with the release), so equal rows give an equal
    inventory. Any change to any player row changes the fingerprint and rebuilds it.
    """
    rows = crud.get_players(db, year=year)
    columns = [column.key for column in models.Player.__table__.columns]
    key = hashlib.sha256(repr([[getattr(row, name) for name in columns] for row in rows]).encode("utf-8")).hexdigest()
    with _inventory_lock:
        cached = _inventory_cache.get(year)
        if cached and cached[0] == key:
            return cached[1], cached[2], cached[3]
    inventory = [_dump(schemas.PlayerBase, row) for row in annotate_draftability(rows)]
    data = _canonical(inventory)
    entry = (key, inventory, data, _sha(data))
    with _inventory_lock:
        _inventory_cache[year] = entry
    return entry[1], entry[2], entry[3]


def _picks(db: Session, draft_id: int):
    """crud.get_mock_draft_picks (same rows and order), loading each pick's relations in a few queries instead of one per pick."""
    return (
        db.query(models.MockDraftPick)
        .join(models.DraftPick, models.MockDraftPick.draft_pick_id == models.DraftPick.id)
        .filter(models.MockDraftPick.mock_draft_id == draft_id)
        .options(selectinload(models.MockDraftPick.player), selectinload(models.MockDraftPick.team),
                 selectinload(models.MockDraftPick.draft_pick), selectinload(models.MockDraftPick.original_team))
        .order_by(models.DraftPick.pick_number.asc(), models.MockDraftPick.id.asc())
        .limit(300)
        .all()
    )


def completion_record(db: Session, draft) -> tuple[dict, list]:
    """What the Results page reads from the API for this draft, and the inventory it ranks against."""
    record, inventory, _data, _sha256 = _completion(db, draft)
    return record, inventory


def _completion(db: Session, draft):
    picks = [_dump(schemas.MockDraftPickBase, row) for row in _picks(db, draft.id)]
    record = {
        "draft": _dump(schemas.MockDraftBase, draft),
        "picks": picks,
        "user_controlled_teams": [_dump(schemas.UserControlledTeamBase, row) for row in crud.get_user_controlled_teams(db, draft.id)],
        "transactions": [_dump(schemas.DraftTransactionBase, row) for row in crud.get_draft_transactions(db, draft.id)],
    }
    inventory, inventory_bytes, inventory_sha = _inventory(db, draft.year)
    return record, inventory, inventory_bytes, inventory_sha


def identity_for(record: dict) -> dict:
    picks = record["picks"]
    team_ids = controlled_team_ids(picks, record["user_controlled_teams"])
    selection = selection_fingerprint(picks)
    trades = trade_inputs_fingerprint(applicable_transactions(record["transactions"]), team_ids)
    epoch = int(record["draft"].get("variation_epoch") or 0)
    identity = _sha(_canonical({"selection": selection, "trades": trades, "epoch": epoch, "controlled": team_ids}))
    return {"identity_sha256": identity, "selection_fingerprint_sha256": _sha(selection.encode("utf-8")),
            "trade_inputs_sha256": _sha(trades.encode("utf-8")), "selection_fingerprint": selection, "trade_inputs": trades}


def _insert(db: Session, model):
    return (pg_insert if db.bind.dialect.name == "postgresql" else sqlite_insert)(model)


def store_inputs(db: Session, draft, job_kind: str = "ORIGINAL", now: datetime | None = None) -> dict:
    """Capture the draft and queue a grading job (insert, or nothing if this identity already has one)."""
    current = current_evaluator()
    record, inventory, inventory_bytes, inventory_sha = _completion(db, draft)
    keys = identity_for(record)
    db.execute(_insert(db, models.EvaluationInventorySet.__table__).values(
        sha256=inventory_sha, rows_gzip=gzip.compress(inventory_bytes, mtime=0), row_count=len(inventory),
    ).on_conflict_do_nothing(index_elements=["sha256"]))
    record_bytes = _canonical(record)
    db.execute(_insert(db, models.DraftEvaluationInput.__table__).values(
        mock_draft_id=draft.id, identity_sha256=keys["identity_sha256"],
        selection_fingerprint_sha256=keys["selection_fingerprint_sha256"], trade_inputs_sha256=keys["trade_inputs_sha256"],
        job_kind=job_kind, methodology_version=current["model"], record_gzip=gzip.compress(record_bytes, mtime=0),
        record_sha256=_sha(record_bytes), inventory_sha256=inventory_sha, evaluator_sha256=current["sha256"],
        team_context_version=f"team-needs:{current['teamNeedsSha256'][:12]}", job_state="PENDING", attempts=0,
        next_attempt_at=now or datetime.now(timezone.utc), captured_at=now or datetime.now(timezone.utc),
    ).on_conflict_do_nothing(index_elements=["mock_draft_id", "identity_sha256", "job_kind", "methodology_version"]))
    return {**keys, "inventory_sha256": inventory_sha, "evaluator_sha256": current["sha256"]}


def capture_if_completed(db: Session, draft) -> dict | None:
    """Called by the pick-save path before its commit. Returns the captured identity, or None."""
    if not capture_enabled() or draft is None:
        return None
    db.flush()
    open_picks = db.query(func.count(models.MockDraftPick.id)).filter(
        models.MockDraftPick.mock_draft_id == draft.id, models.MockDraftPick.player_id.is_(None)).scalar()
    made = db.query(func.count(models.MockDraftPick.id)).filter(
        models.MockDraftPick.mock_draft_id == draft.id, models.MockDraftPick.player_id.isnot(None)).scalar()
    if open_picks or not made:
        return None
    now = datetime.now(timezone.utc)
    if draft.completed_at is None:
        draft.completed_at = now
    savepoint = db.begin_nested()
    try:
        captured = store_inputs(db, draft, now=now)
        savepoint.commit()
        return captured
    except Exception:  # a capture failure must never stop the member's pick from saving
        savepoint.rollback()
        log.exception("EVALUATION_CAPTURE_FAILED draft=%s", draft.id)
        return None
