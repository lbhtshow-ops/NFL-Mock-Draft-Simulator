"""
Defines CRUD operations for players, teams, draft picks, mock drafts, mock draft picks, and user-controlled teams in the PostgreSQL database using SQLAlchemy ORM.
"""

import logging


# Import necessary packages
from sqlalchemy.orm import Session, selectinload
from sqlalchemy import text
import hashlib
import json
import os
from . import models, schemas
from .runtime_draft_order import resolve_runtime_draft_order
from .draft_capital_materializer import ensure_session_draft_capital, materialize_session_draft_capital
from .projected_draft_order import resolve_projected_assignments
from .prospect_draftability import NOT_AUTHORIZED_DETAIL, annotate_draftability, runtime_draftability_index
from fastapi import HTTPException
from .application_inventory_2027 import (
    RUNTIME_INVENTORY_SOURCE,
    RUNTIME_INVENTORY_STATUS,
    RUNTIME_INVENTORY_VERSION,
    runtime_inventory_rows,
)
from .runtime_prospect_identity import is_runtime_identity_authorized


DURABLE_TRANSACTION_ENV = "LBHT_P28_DURABLE_TRANSACTION_SCHEMA_ENABLED"
DURABLE_INITIATORS = {"USER_INITIATED", "INCOMING_CPU", "AUTONOMOUS_CPU_TO_CPU", "SYSTEM_RESTART"}


def _durable_transactions_enabled():
    return os.getenv(DURABLE_TRANSACTION_ENV, "").lower() == "true"


def _request_fingerprint(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(",", ":")).encode("utf-8")).hexdigest()


def _capture_session_ownership_baseline(db: Session, mock_draft_id: int):
    if not _durable_transactions_enabled():
        return 0
    db.flush()
    if db.query(models.DraftOwnershipBaseline.id).filter(models.DraftOwnershipBaseline.mock_draft_id == mock_draft_id).first():
        raise ValueError("Session ownership baseline already exists")
    rows = []
    for pick in db.query(models.MockDraftPick).filter(models.MockDraftPick.mock_draft_id == mock_draft_id).all():
        rows.append(models.DraftOwnershipBaseline(
            mock_draft_id=mock_draft_id, asset_type="SELECTION", asset_ref=str(pick.id),
            baseline_team_id=pick.team_id, baseline_selection_status="UNSELECTED",
            baseline_metadata_json=json.dumps({"originalTeamId": pick.original_team_id}, separators=(",", ":")),
        ))
    for asset in db.query(models.DraftCapitalAsset).filter(models.DraftCapitalAsset.mock_draft_id == mock_draft_id).all():
        rows.append(models.DraftOwnershipBaseline(
            mock_draft_id=mock_draft_id, asset_type="CAPITAL", asset_ref=asset.asset_uid,
            baseline_team_id=asset.current_team_id, baseline_selection_status=asset.selection_status,
            baseline_metadata_json=json.dumps({"ownershipStatus": asset.ownership_status}, separators=(",", ":")),
        ))
    db.add_all(rows)
    return len(rows)


# Create player and add to database
def create_player(db: Session, player: schemas.PlayerCreate):
    db_player = models.Player(name=player.name, position=player.position, college=player.college, rank=player.rank, year=player.year)
    db.add(db_player)
    db.commit()
    db.refresh(db_player)
    return db_player

# Retrieve player from database by ID
def get_player(db: Session, player_id: int):
    return db.query(models.Player).filter(models.Player.id == player_id).first()

# Retrieve all players from database, filtered by year with pagination support
def get_players(db: Session, year: int = 2025):
    return (
        db.query(models.Player)
        .filter(models.Player.year == year)
        .order_by(models.Player.rank.asc())
        .all()
    )

# Update player information in the database
def update_player(db: Session, player_id: int, player: schemas.PlayerUpdate):
    db_player = db.query(models.Player).filter(models.Player.id == player_id).first()
    if db_player is None:  # BETA-08: missing player -> 404 (was an AttributeError/500)
        return None
    if db_player.name:
        if player.name:
            db_player.name = player.name
        if player.position:
            db_player.position = player.position
        if player.college:
            db_player.college = player.college
        if player.rank:
            db_player.rank = player.rank
        if player.year:
            db_player.year = player.year
        db.commit()
        db.refresh(db_player)
    return db_player

# Delete player from database by ID
def delete_player(db: Session, player_id: int):
    db_player = db.query(models.Player).filter(models.Player.id == player_id).first()
    if db_player:
        db.delete(db_player)
        db.commit()
        return db_player
    return None

# Create team and add to database
def create_team(db: Session, team: schemas.TeamCreate):
    db_team = models.Team(name=team.name, qb=team.qb, rb=team.rb, wr=team.wr,te=team.te, ot=team.ot, iol=team.iol, de=team.de, dt=team.dt, lb=team.lb, cb=team.cb, s=team.s, year=team.year)
    db.add(db_team)
    db.commit()
    db.refresh(db_team)
    return db_team

# Retrieve team from database by ID
def get_team(db: Session, team_id: int):
    return db.query(models.Team).filter(models.Team.id == team_id).first()

# Retrieve all teams from database from specified year, with pagination support
def get_teams(db: Session, year: int = 2026, skip: int = 0, limit: int = 32):
    return db.query(models.Team).filter(models.Team.year == year).order_by(models.Team.id).offset(skip).limit(limit).all()

# Update team information in the database
def update_team(db: Session, team_id: int, team: schemas.TeamUpdate):
    db_team = db.query(models.Team).filter(models.Team.id == team_id).first()
    if db_team:
        if team.name:
            db_team.name = team.name
        if team.qb:
            db_team.qb = team.qb
        if team.rb:
            db_team.rb = team.rb
        if team.wr:
            db_team.wr = team.wr
        if team.te:
            db_team.te = team.te
        if team.ot:
            db_team.ot = team.ot
        if team.iol:
            db_team.iol = team.iol
        if team.de:
            db_team.de = team.de
        if team.dt:
            db_team.dt = team.dt
        if team.lb:
            db_team.lb = team.lb
        if team.cb:
            db_team.cb = team.cb
        if team.s:
            db_team.s = team.s
        if team.year:
            db_team.year = team.year
        db.commit()
        db.refresh(db_team)
    return db_team

# Delete team from database by ID
def delete_team(db: Session, team_id: int):
    db_team = db.query(models.Team).filter(models.Team.id == team_id).first()
    if db_team:
        db.delete(db_team)
        db.commit()
        return db_team
    return None

# Create draft pick and add to database
def create_draft_pick(db: Session, draft_pick: schemas.DraftPickCreate):
    db_draft_pick = models.DraftPick(pick_number=draft_pick.pick_number, round=draft_pick.round, year=draft_pick.year, current_team_id=draft_pick.current_team_id, original_team_id=draft_pick.original_team_id)
    db.add(db_draft_pick)
    db.commit()
    db.refresh(db_draft_pick)
    return db_draft_pick

# Retrieve draft pick from database by ID
def get_draft_pick(db: Session, draft_pick_id: int):
    return db.query(models.DraftPick).filter(models.DraftPick.id == draft_pick_id).first()

# Retrieve all draft picks from database, with pagination support and optional year filter
def get_draft_picks(db: Session, year: int = None, skip: int = 0, limit: int = 300):
    query = db.query(models.DraftPick)
    if year:
        query = query.filter(models.DraftPick.year == year)
    return query.order_by(models.DraftPick.pick_number).offset(skip).limit(limit).all()

# Retrieve draft picks from database, filtered by round and year
def get_draft_picks_by_round(db: Session, num_rounds: int, year: int = 2026):
    return db.query(models.DraftPick).filter(models.DraftPick.round <= num_rounds, models.DraftPick.year == year).all()

# Update draft pick information in the database
def update_draft_pick(db: Session, draft_pick_id: int, draft_pick: schemas.DraftPickUpdate):
    db_draft_pick = db.query(models.DraftPick).filter(models.DraftPick.id == draft_pick_id).first()
    if db_draft_pick:
        if draft_pick.pick_number:
            db_draft_pick.pick_number = draft_pick.pick_number
        if draft_pick.round:
            db_draft_pick.round = draft_pick.round
        if draft_pick.year:
            db_draft_pick.year = draft_pick.year
        if draft_pick.current_team_id:
            db_draft_pick.current_team_id = draft_pick.current_team_id
        if draft_pick.original_team_id:
            db_draft_pick.original_team_id = draft_pick.original_team_id
        db.commit()
        db.refresh(db_draft_pick)
    return db_draft_pick

# Delete draft pick from database by ID
def delete_draft_pick(db: Session, draft_pick_id: int):
    db_draft_pick = db.query(models.DraftPick).filter(models.DraftPick.id == draft_pick_id).first()
    if db_draft_pick:
        db.delete(db_draft_pick)
        db.commit()
        return db_draft_pick
    return None

# Create mock draft with associated user-controlled teams and mock draft picks based on specified number of rounds and year, and add to database
def _ensure_2027_application_inventory_players(db: Session):
    """Resolve the explicitly activated application catalog without writing it.

    BETA-09B3D moves catalog activation into the owner-operated transactional
    materializer. Draft creation must never become an implicit database release path.
    Existing legacy rows remain authoritative for their stored display fields; the
    stable application reference is used only to resolve the approved runtime set.
    """
    desired_rows = runtime_inventory_rows()
    desired_by_ref = {row["application_prospect_ref"]: row for row in desired_rows}

    existing_players = (
        db.query(models.Player)
        .filter(models.Player.year == 2027)
        .all()
    )
    existing_by_ref = {
        player.application_prospect_ref: player
        for player in existing_players
        if player.application_prospect_ref
    }

    missing_refs = sorted(set(desired_by_ref) - set(existing_by_ref))
    if missing_refs:
        raise ValueError(
            "2027 application inventory is not activated; "
            f"{len(missing_refs)} approved prospect references are missing"
        )

    desired_refs = set(desired_by_ref)
    materialized = [
        player
        for player in db.query(models.Player)
        .filter(models.Player.year == 2027)
        .order_by(models.Player.rank.asc(), models.Player.id.asc())
        .all()
        if player.application_prospect_ref in desired_refs
    ]
    if len(materialized) != len(desired_refs):
        raise ValueError("2027 application inventory activation is incomplete")
    return materialized


# Create mock draft with associated user-controlled teams and mock draft picks.
# For the 2027 product-development path, the legacy runtime consumes the approved
# Application Prospect Catalog materialization and a runtime-materialized draft-order
# template when needed.
def create_mock_draft_bootstrap(db: Session, payload: schemas.MockDraftBootstrapCreate, owner_user_id: str | None = None):
    try:
        if not 1 <= payload.num_rounds <= 7:
            raise ValueError("num_rounds must be between 1 and 7")
        if payload.year not in (2025, 2026, 2027):
            raise ValueError(f"Unsupported draft year: {payload.year}")

        inventory_players = None
        if payload.year == 2027:
            inventory_players = _ensure_2027_application_inventory_players(db)
            if not inventory_players:
                raise ValueError("2027 application prospect runtime inventory is empty")

        order_resolution = resolve_runtime_draft_order(
            db,
            requested_year=payload.year,
            num_rounds=payload.num_rounds,
        )

        # Session-specific projected order (read-only). Resolved before any session row
        # is written so an invalid snapshot rejects the draft cleanly.
        projected_order = resolve_projected_assignments(db, order_resolution.picks, payload.year)

        db_mock_draft = models.MockDraft(
            name=payload.name,
            num_rounds=payload.num_rounds,
            year=payload.year,
            owner_user_id=owner_user_id
        )
        db.add(db_mock_draft)
        db.flush()

        for team_id in payload.user_team_ids:
            db.add(models.UserControlledTeam(
                mock_draft_id=db_mock_draft.id,
                team_id=team_id
            ))

        draft_picks = list(order_resolution.picks)

        if not draft_picks:
            raise ValueError(
                f"Runtime draft order is empty for year={payload.year}, "
                f"rounds<={payload.num_rounds}"
            )

        preview_limited = False
        if payload.year == 2027 and inventory_players is not None:
            # Draftable inventory and intelligence coverage are intentionally separate.
            # Base-profile prospects may participate in the runtime without fabricated
            # Football Intelligence. Until the catalog exceeds the full draft order, the
            # session is bounded only by actual catalog inventory—not the old 16-player
            # enrichment cohort.
            if len(inventory_players) < len(draft_picks):
                preview_limited = True
                draft_picks = draft_picks[: len(inventory_players)]

        for pick in draft_picks:
            original_team_id, current_team_id = (
                projected_order.assignments.get(int(pick.id), (pick.original_team_id, pick.current_team_id))
                if projected_order else (pick.original_team_id, pick.current_team_id)
            )
            db.add(models.MockDraftPick(
                mock_draft_id=db_mock_draft.id,
                draft_pick_id=pick.id,
                team_id=current_team_id,
                original_team_id=original_team_id
            ))

        draft_capital_result = materialize_session_draft_capital(db, db_mock_draft)
        baseline_count = _capture_session_ownership_baseline(db, db_mock_draft.id)

        db.commit()
        db.refresh(db_mock_draft)

        # Transient response metadata. These fields are application/runtime state only
        # and intentionally do not modify the legacy mock_drafts table.
        db_mock_draft.runtime_contract_version = payload.runtime_contract_version or "2.1"
        db_mock_draft.draft_mode = payload.draft_mode or "standard"
        db_mock_draft.draft_order_source_year = order_resolution.source_year
        db_mock_draft.draft_order_materialized = order_resolution.materialized
        db_mock_draft.draft_order_status = order_resolution.status
        db_mock_draft.draft_order_snapshot_id = projected_order.snapshot_id if projected_order else None
        db_mock_draft.preview_limited = preview_limited
        db_mock_draft.draft_capital_status = draft_capital_result["status"]
        db_mock_draft.draft_capital_asset_count = draft_capital_result["created"]
        db_mock_draft.ownership_baseline_asset_count = baseline_count
        db_mock_draft.runtime_status = (
            RUNTIME_INVENTORY_STATUS if payload.year == 2027 else "LEGACY_RUNTIME"
        )
        if payload.year == 2027:
            db_mock_draft.prospect_source = RUNTIME_INVENTORY_SOURCE
            db_mock_draft.prospect_projection_version = RUNTIME_INVENTORY_VERSION
            db_mock_draft.prospect_inventory_version = RUNTIME_INVENTORY_VERSION
            db_mock_draft.prospect_inventory_status = RUNTIME_INVENTORY_STATUS
            db_mock_draft.prospect_count = len(inventory_players or [])

        return db_mock_draft
    except Exception:
        db.rollback()
        raise

# Create mock draft and add to database
def create_mock_draft(db: Session, mock_draft: schemas.MockDraftCreate, owner_user_id: str | None = None):
    db_mock_draft = models.MockDraft(name=mock_draft.name, num_rounds=mock_draft.num_rounds, year=mock_draft.year, owner_user_id=owner_user_id)
    db.add(db_mock_draft)
    db.commit()
    db.refresh(db_mock_draft)
    return db_mock_draft

# Retrieve mock draft from database by ID
def get_mock_draft(db: Session, mock_draft_id: int):
    return db.query(models.MockDraft).filter(models.MockDraft.id == mock_draft_id).first()

# Retrieve all mock drafts from database, with pagination support
def get_mock_drafts(db: Session, skip: int = 0, limit: int = 100):
    return db.query(models.MockDraft).offset(skip).limit(limit).all()

# Update mock draft information in the database
def update_mock_draft(db: Session, mock_draft_id: int, mock_draft: schemas.MockDraftUpdate):
    db_mock_draft = db.query(models.MockDraft).filter(models.MockDraft.id == mock_draft_id).first()
    if db_mock_draft:
        if mock_draft.name:
            db_mock_draft.name = mock_draft.name
        if mock_draft.num_rounds:
            db_mock_draft.num_rounds = mock_draft.num_rounds
        if mock_draft.year:
            db_mock_draft.year = mock_draft.year
        db.commit()
        db.refresh(db_mock_draft)
    return db_mock_draft

# Delete mock draft from database by ID
def delete_mock_draft(db: Session, mock_draft_id: int):
    db_mock_draft = db.query(models.MockDraft).filter(models.MockDraft.id == mock_draft_id).first()
    if db_mock_draft:
        db.delete(db_mock_draft)
        db.commit()
        return db_mock_draft
    return None

# Create mock draft pick and add to database
def create_mock_draft_pick(db: Session, mock_draft_pick: schemas.MockDraftPickCreate):
    db_mock_draft_pick = models.MockDraftPick(mock_draft_id=mock_draft_pick.mock_draft_id, team_id=mock_draft_pick.team_id, draft_pick_id=mock_draft_pick.draft_pick_id, original_team_id=mock_draft_pick.original_team_id)
    db.add(db_mock_draft_pick)
    db.commit()
    db.refresh(db_mock_draft_pick)
    return db_mock_draft_pick

# Retrieve mock draft pick from database by ID
def get_mock_draft_pick(db: Session, mock_draft_pick_id: int):
    return db.query(models.MockDraftPick).filter(models.MockDraftPick.id == mock_draft_pick_id).first()

# Retrieve all mock draft picks for specified mock draft from database, with pagination support
def get_mock_draft_picks(db: Session, mock_draft_id: int, skip: int = 0, limit: int = 300):
    # Same rows and order; each pick's player, teams and slot are loaded in four batched queries instead of
    # up to four queries per pick when the response is prepared.
    return (
        db.query(models.MockDraftPick)
        .join(models.DraftPick, models.MockDraftPick.draft_pick_id == models.DraftPick.id)
        .filter(models.MockDraftPick.mock_draft_id == mock_draft_id)
        .options(
            selectinload(models.MockDraftPick.player),
            selectinload(models.MockDraftPick.team),
            selectinload(models.MockDraftPick.draft_pick),
            selectinload(models.MockDraftPick.original_team),
        )
        .order_by(models.DraftPick.pick_number.asc(), models.MockDraftPick.id.asc())
        .offset(skip)
        .limit(limit)
        .all()
    )

# Update mock draft pick information in the database
def update_mock_draft_pick(db: Session, mock_draft_pick_id: int, mock_draft_pick: schemas.MockDraftPickUpdate):
    # BETA-08: lock the pick row so two concurrent writers (for example the same Auto
    # draft open in two tabs) are serialized instead of both being accepted.
    db_mock_draft_pick = (
        db.query(models.MockDraftPick)
        .filter(models.MockDraftPick.id == mock_draft_pick_id)
        .with_for_update()
        .first()
    )
    if db_mock_draft_pick is None:
        return None

    # Distinguish an omitted player_id from an explicit null (undo).
    supplied = getattr(mock_draft_pick, "model_fields_set", None)
    if supplied is None:
        supplied = getattr(mock_draft_pick, "__fields_set__", set())
    player_supplied = "player_id" in supplied

    # The pick-update endpoint cannot move a pick between sessions
    # or substitute a different draft-order record.
    for protected_field in ("mock_draft_id", "draft_pick_id"):
        if protected_field in supplied:
            raise HTTPException(
                status_code=422,
                detail=f"{protected_field} cannot be changed through this endpoint",
            )

    draft = (
        db.query(models.MockDraft)
        .filter(models.MockDraft.id == db_mock_draft_pick.mock_draft_id)
        .first()
    )
    if draft is None:
        raise HTTPException(status_code=422, detail="Draft session not found")

    # BETA-08: a made pick is never overwritten with a different prospect. Re-saving the
    # same prospect is idempotent; undo (explicit null) is unchanged.
    if (
        player_supplied
        and mock_draft_pick.player_id is not None
        and db_mock_draft_pick.player_id is not None
        and db_mock_draft_pick.player_id != mock_draft_pick.player_id
    ):
        raise HTTPException(
            status_code=409,
            detail="Pick already made; reload the saved draft",
        )

    if player_supplied and mock_draft_pick.player_id is not None:
        player = (
            db.query(models.Player)
            .filter(models.Player.id == mock_draft_pick.player_id)
            .first()
        )
        if player is None:
            raise HTTPException(status_code=422, detail="Prospect does not exist")
        if player.year != draft.year:
            raise HTTPException(status_code=422, detail="Prospect draft year mismatch")

        # Single backend authority (also exposed as Player.draftable by the inventory API).
        draftable, _reason = runtime_draftability_index().evaluate(player)
        if not draftable:
            raise HTTPException(status_code=422, detail=NOT_AUTHORIZED_DETAIL)

        duplicate = (
            db.query(models.MockDraftPick)
            .filter(
                models.MockDraftPick.mock_draft_id == db_mock_draft_pick.mock_draft_id,
                models.MockDraftPick.player_id == player.id,
                models.MockDraftPick.id != db_mock_draft_pick.id,
            )
            .first()
        )
        if duplicate is not None:
            raise HTTPException(
                status_code=409,
                detail="Prospect already selected in this draft",
            )

    if player_supplied:
        db_mock_draft_pick.player_id = mock_draft_pick.player_id

    # Preserve existing trade and ownership-field update behavior.
    if mock_draft_pick.team_id:
        db_mock_draft_pick.team_id = mock_draft_pick.team_id
    if mock_draft_pick.original_team_id:
        db_mock_draft_pick.original_team_id = mock_draft_pick.original_team_id

    # V25.7: the save that completes the draft records completed_at and, when EVALUATION_SERVER_CAPTURE=on, captures
    # its grading inputs and queues the grading job (one transaction). A capture failure never blocks the pick.
    if player_supplied and mock_draft_pick.player_id is not None:
        from .evaluation_capture import capture_if_completed
        capture_if_completed(db, draft)

    db.commit()
    db.refresh(db_mock_draft_pick)
    return db_mock_draft_pick

def execute_mock_draft_trade(db: Session, mock_draft_id: int, trade: schemas.MockDraftTradeCreate):
    try:
        if not trade.changes or len(trade.changes) > 16:
            raise HTTPException(status_code=422, detail="A trade requires between 1 and 16 pick changes")
        if trade.initiator_type not in DURABLE_INITIATORS - {"SYSTEM_RESTART"}:
            raise HTTPException(status_code=422, detail="Unsupported trade initiator type")
        durable = _durable_transactions_enabled()
        if durable and (not trade.transaction_uid or len(trade.transaction_uid) > 80):
            raise HTTPException(status_code=422, detail="Durable trades require a bounded transaction UID")
        fingerprint = _request_fingerprint({
            "type": "TRADE", "initiator": trade.initiator_type,
            "changes": [change.model_dump() for change in trade.changes],
        })
        if durable:
            existing_transaction = db.query(models.DraftTransaction).filter(
                models.DraftTransaction.mock_draft_id == mock_draft_id,
                models.DraftTransaction.transaction_uid == trade.transaction_uid,
            ).first()
            if existing_transaction:
                if existing_transaction.transaction_type != "TRADE" or existing_transaction.request_fingerprint != fingerprint:
                    raise HTTPException(status_code=409, detail="Transaction UID was already used for a different operation")
                existing_assets = db.query(models.DraftTransactionAsset).filter(models.DraftTransactionAsset.transaction_id == existing_transaction.id).all()
                return {
                    "mock_draft_id": mock_draft_id,
                    "updated_pick_ids": [int(row.asset_ref) for row in existing_assets if row.asset_type == "SELECTION"],
                    "updated_asset_uids": [row.asset_ref for row in existing_assets if row.asset_type == "CAPITAL"],
                    "status": "TRADE_COMMITTED", "transaction_uid": trade.transaction_uid, "replayed": True,
                }
        selection_changes = [change for change in trade.changes if change.asset_type == "SELECTION"]
        capital_changes = [change for change in trade.changes if change.asset_type == "CAPITAL"]
        if len(selection_changes) + len(capital_changes) != len(trade.changes):
            raise HTTPException(status_code=422, detail="Unsupported trade asset type")
        if any(change.mock_draft_pick_id is None for change in selection_changes) or any(not change.asset_uid for change in capital_changes):
            raise HTTPException(status_code=422, detail="Trade asset identity is incomplete")
        ids = [change.mock_draft_pick_id for change in selection_changes]
        asset_uids = [change.asset_uid for change in capital_changes]
        if len(ids) != len(set(ids)):
            raise HTTPException(status_code=422, detail="A pick cannot appear twice in one trade")
        if len(asset_uids) != len(set(asset_uids)):
            raise HTTPException(status_code=422, detail="A capital asset cannot appear twice in one trade")
        rows = db.query(models.MockDraftPick).filter(models.MockDraftPick.id.in_(ids)).with_for_update().all()
        by_id = {row.id: row for row in rows}
        if len(by_id) != len(ids):
            raise HTTPException(status_code=409, detail="One or more trade assets no longer exist")
        capital_rows = db.query(models.DraftCapitalAsset).filter(models.DraftCapitalAsset.mock_draft_id == mock_draft_id, models.DraftCapitalAsset.asset_uid.in_(asset_uids)).with_for_update().all() if asset_uids else []
        capital_by_uid = {row.asset_uid: row for row in capital_rows}
        if len(capital_by_uid) != len(asset_uids):
            raise HTTPException(status_code=409, detail="One or more draft-capital assets no longer exist")
        receiving_team_ids = {change.receiving_team_id for change in trade.changes}
        valid_team_ids = {row.id for row in db.query(models.Team.id).filter(models.Team.id.in_(receiving_team_ids)).all()}
        if valid_team_ids != receiving_team_ids:
            raise HTTPException(status_code=422, detail="One or more receiving teams do not exist")
        for change in selection_changes:
            row = by_id[change.mock_draft_pick_id]
            if row.mock_draft_id != mock_draft_id:
                raise HTTPException(status_code=422, detail="Trade assets must belong to the active draft session")
            if row.player_id is not None:
                raise HTTPException(status_code=409, detail="A selected pick cannot be traded")
            if row.team_id != change.expected_team_id:
                raise HTTPException(status_code=409, detail="Pick ownership changed; reload the trade package")
            if change.receiving_team_id == change.expected_team_id:
                raise HTTPException(status_code=422, detail="Receiving team must differ from current owner")
        for change in capital_changes:
            asset = capital_by_uid[change.asset_uid]
            if asset.forfeited or asset.selection_status != "UNEXERCISED":
                raise HTTPException(status_code=409, detail="Exercised or forfeited capital cannot be traded")
            if asset.conditional_restriction or asset.ownership_status in {"CONDITIONAL_OWNERSHIP_UNRESOLVED", "CONFLICTING_SOURCE_CLAIMS"}:
                raise HTTPException(status_code=409, detail="Conditional or unresolved draft capital cannot be traded")
            if asset.current_team_id != change.expected_team_id:
                raise HTTPException(status_code=409, detail="Draft-capital ownership changed; reload the trade package")
            if change.receiving_team_id == change.expected_team_id:
                raise HTTPException(status_code=422, detail="Receiving team must differ from current owner")
        for change in selection_changes:
            by_id[change.mock_draft_pick_id].team_id = change.receiving_team_id
        for change in capital_changes:
            asset = capital_by_uid[change.asset_uid]
            asset.current_team_id = change.receiving_team_id
            asset.ownership_status = "SESSION_TRADE"
        if durable:
            transaction = models.DraftTransaction(
                transaction_uid=trade.transaction_uid, mock_draft_id=mock_draft_id,
                transaction_type="TRADE", initiator_type=trade.initiator_type, status="CONFIRMED",
                participating_team_ids_json=json.dumps(sorted({change.expected_team_id for change in trade.changes} | receiving_team_ids)),
                request_fingerprint=fingerprint,
            )
            db.add(transaction)
            db.flush()
            for change in selection_changes:
                row = by_id[change.mock_draft_pick_id]
                db.add(models.DraftTransactionAsset(
                    transaction_id=transaction.id, asset_type="SELECTION", asset_ref=str(row.id),
                    previous_team_id=change.expected_team_id, new_team_id=change.receiving_team_id,
                    asset_metadata_json=json.dumps({"round": row.draft_pick.round, "pickNumber": row.draft_pick.pick_number, "year": row.draft_pick.year}, separators=(",", ":")),
                ))
            for change in capital_changes:
                asset = capital_by_uid[change.asset_uid]
                db.add(models.DraftTransactionAsset(
                    transaction_id=transaction.id, asset_type="CAPITAL", asset_ref=asset.asset_uid,
                    previous_team_id=change.expected_team_id, new_team_id=change.receiving_team_id,
                    asset_metadata_json=json.dumps({"round": asset.round, "overallPick": asset.overall_pick, "year": asset.draft_year}, separators=(",", ":")),
                ))
        db.commit()
        return {"mock_draft_id": mock_draft_id, "updated_pick_ids": ids, "updated_asset_uids": asset_uids, "status": "TRADE_COMMITTED", "transaction_uid": trade.transaction_uid, "replayed": False}
    except Exception:
        db.rollback()
        raise

def get_draft_capital_assets(db: Session, mock_draft_id: int):
    # BETA-09B2: trade capital never depends on simulation length. A saved session created
    # before seeding was authorized receives its out-of-scope capital on its next load.
    try:
        ensure_session_draft_capital(db, mock_draft_id)
    except ValueError as error:
        logging.getLogger(__name__).warning("Draft-capital backfill refused for session %s: %s", mock_draft_id, error)
    return db.query(models.DraftCapitalAsset).filter(models.DraftCapitalAsset.mock_draft_id == mock_draft_id).order_by(models.DraftCapitalAsset.draft_year, models.DraftCapitalAsset.round, models.DraftCapitalAsset.overall_pick.nullslast(), models.DraftCapitalAsset.asset_uid).all()


def get_draft_transactions(db: Session, mock_draft_id: int):
    if not _durable_transactions_enabled():
        return []
    transactions = db.query(models.DraftTransaction).filter(models.DraftTransaction.mock_draft_id == mock_draft_id).order_by(models.DraftTransaction.created_at.desc(), models.DraftTransaction.id.desc()).all()
    result = []
    for transaction in transactions:
        assets = db.query(models.DraftTransactionAsset).filter(models.DraftTransactionAsset.transaction_id == transaction.id).order_by(models.DraftTransactionAsset.id).all()
        result.append({
            "transaction_uid": transaction.transaction_uid, "mock_draft_id": transaction.mock_draft_id,
            "transaction_type": transaction.transaction_type, "initiator_type": transaction.initiator_type,
            "status": transaction.status, "participating_team_ids_json": transaction.participating_team_ids_json,
            "created_at": transaction.created_at, "assets": assets,
        })
    return result


def restart_mock_draft(db: Session, mock_draft_id: int, restart: schemas.MockDraftRestartCreate):
    if not _durable_transactions_enabled():
        raise HTTPException(status_code=409, detail="Durable ownership baselines are not active for this runtime")
    if not restart.transaction_uid or len(restart.transaction_uid) > 80:
        raise HTTPException(status_code=422, detail="Restart requires a bounded transaction UID")
    if restart.initiator_type not in {"USER_INITIATED", "SYSTEM_RESTART"}:
        raise HTTPException(status_code=422, detail="Unsupported restart initiator type")
    fingerprint = _request_fingerprint({"type": "RESTART", "initiator": restart.initiator_type})
    try:
        existing = db.query(models.DraftTransaction).filter(
            models.DraftTransaction.mock_draft_id == mock_draft_id,
            models.DraftTransaction.transaction_uid == restart.transaction_uid,
        ).first()
        if existing:
            if existing.transaction_type != "RESTART" or existing.request_fingerprint != fingerprint:
                raise HTTPException(status_code=409, detail="Transaction UID was already used for a different operation")
            assets = db.query(models.DraftTransactionAsset).filter(models.DraftTransactionAsset.transaction_id == existing.id).all()
            replay_draft = db.query(models.MockDraft).filter(models.MockDraft.id == mock_draft_id).first()
            # A replayed (duplicate) Restart never increments the epoch again.
            return {"mock_draft_id": mock_draft_id, "transaction_uid": restart.transaction_uid, "status": "RESTART_COMMITTED", "variation_epoch": int(replay_draft.variation_epoch or 0) if replay_draft else None, "restored_pick_count": len([row for row in assets if row.asset_type == "SELECTION"]), "restored_capital_count": len([row for row in assets if row.asset_type == "CAPITAL"]), "cleared_selection_count": 0, "replayed": True}

        draft = db.query(models.MockDraft).filter(models.MockDraft.id == mock_draft_id).with_for_update().first()
        if not draft:
            raise HTTPException(status_code=404, detail="Mock draft not found")
        picks = db.query(models.MockDraftPick).filter(models.MockDraftPick.mock_draft_id == mock_draft_id).with_for_update().all()
        capital = db.query(models.DraftCapitalAsset).filter(models.DraftCapitalAsset.mock_draft_id == mock_draft_id).with_for_update().all()
        baselines = db.query(models.DraftOwnershipBaseline).filter(models.DraftOwnershipBaseline.mock_draft_id == mock_draft_id).with_for_update().all()
        baseline_map = {(row.asset_type, row.asset_ref): row for row in baselines}
        expected = {("SELECTION", str(row.id)) for row in picks} | {("CAPITAL", row.asset_uid) for row in capital}
        if set(baseline_map) != expected:
            raise HTTPException(status_code=409, detail="Complete pre-simulation ownership baseline is unavailable; restart refused")

        transaction = models.DraftTransaction(
            transaction_uid=restart.transaction_uid, mock_draft_id=mock_draft_id,
            transaction_type="RESTART", initiator_type=restart.initiator_type, status="CONFIRMED",
            participating_team_ids_json="[]", request_fingerprint=fingerprint,
        )
        db.add(transaction)
        db.flush()
        cleared = 0
        restored_picks = 0
        restored_capital = 0
        participating = set()
        for pick in picks:
            baseline = baseline_map[("SELECTION", str(pick.id))]
            if pick.player_id is not None:
                cleared += 1
            if pick.team_id != baseline.baseline_team_id:
                restored_picks += 1
                participating.update((pick.team_id, baseline.baseline_team_id))
                db.add(models.DraftTransactionAsset(transaction_id=transaction.id, asset_type="SELECTION", asset_ref=str(pick.id), previous_team_id=pick.team_id, new_team_id=baseline.baseline_team_id, asset_metadata_json=json.dumps({"selectionCleared": pick.player_id is not None})))
            pick.player_id = None
            pick.team_id = baseline.baseline_team_id
        for asset in capital:
            baseline = baseline_map[("CAPITAL", asset.asset_uid)]
            metadata = json.loads(baseline.baseline_metadata_json or "{}")
            if asset.current_team_id != baseline.baseline_team_id:
                restored_capital += 1
                participating.update((asset.current_team_id, baseline.baseline_team_id))
                db.add(models.DraftTransactionAsset(transaction_id=transaction.id, asset_type="CAPITAL", asset_ref=asset.asset_uid, previous_team_id=asset.current_team_id, new_team_id=baseline.baseline_team_id, asset_metadata_json=json.dumps({"year": asset.draft_year, "round": asset.round})))
            asset.current_team_id = baseline.baseline_team_id
            asset.selection_status = baseline.baseline_selection_status or "UNEXERCISED"
            asset.ownership_status = metadata.get("ownershipStatus", asset.ownership_status)
        transaction.participating_team_ids_json = json.dumps(sorted(participating))
        # BETA-13: fresh simulation variation, atomic with the restart (the draft row is locked FOR UPDATE).
        # Atomic SQL increment (no read-modify-write), so concurrent restarts never lose an increment.
        # V25.7: completed_at describes the current run, so the next completion is judged against activation afresh.
        db.query(models.MockDraft).filter(models.MockDraft.id == mock_draft_id).update(
            {models.MockDraft.variation_epoch: models.MockDraft.variation_epoch + 1, models.MockDraft.completed_at: None},
            synchronize_session=False)
        db.flush()
        new_epoch = db.query(models.MockDraft.variation_epoch).filter(models.MockDraft.id == mock_draft_id).scalar()
        db.commit()
        return {"mock_draft_id": mock_draft_id, "transaction_uid": restart.transaction_uid, "status": "RESTART_COMMITTED", "variation_epoch": int(new_epoch), "restored_pick_count": restored_picks, "restored_capital_count": restored_capital, "cleared_selection_count": cleared, "replayed": False}
    except Exception:
        db.rollback()
        raise

# Delete mock draft pick from database by ID
def delete_mock_draft_pick(db: Session, mock_draft_pick_id: int):
    db_mock_draft_pick = db.query(models.MockDraftPick).filter(models.MockDraftPick.id == mock_draft_pick_id).first()
    if db_mock_draft_pick:
        db.delete(db_mock_draft_pick)
        db.commit()
        return db_mock_draft_pick
    return None

# Create user-controlled team and add to database
def create_user_controlled_team(db: Session, user_controlled_team: schemas.UserControlledTeamCreate):
    db_user_controlled_team = models.UserControlledTeam(mock_draft_id=user_controlled_team.mock_draft_id, team_id=user_controlled_team.team_id)
    db.add(db_user_controlled_team)
    db.commit()
    db.refresh(db_user_controlled_team)
    return db_user_controlled_team

# Retrieve user-controlled team from database by ID
def get_user_controlled_team(db: Session, user_controlled_team_id: int):
    return db.query(models.UserControlledTeam).filter(models.UserControlledTeam.id == user_controlled_team_id).first()

# Retrieve all user-controlled teams for specified mock draft from database, with pagination support
def get_user_controlled_teams(db: Session, mock_draft_id: int, skip: int = 0, limit: int = 32):
    return db.query(models.UserControlledTeam).filter(models.UserControlledTeam.mock_draft_id == mock_draft_id).offset(skip).limit(limit).all()

# Update user-controlled team information in the database
def update_user_controlled_team(db: Session, user_controlled_team_id: int, user_controlled_team: schemas.UserControlledTeamUpdate):
    db_user_controlled_team = db.query(models.UserControlledTeam).filter(models.UserControlledTeam.id == user_controlled_team_id).first()
    if db_user_controlled_team:
        if user_controlled_team.mock_draft_id:
            db_user_controlled_team.mock_draft_id = user_controlled_team.mock_draft_id
        if user_controlled_team.team_id:
            db_user_controlled_team.team_id = user_controlled_team.team_id
        db.commit()
        db.refresh(db_user_controlled_team)
    return db_user_controlled_team

# Delete user-controlled team from database by ID
def delete_user_controlled_team(db: Session, user_controlled_team_id: int):
    db_user_controlled_team = db.query(models.UserControlledTeam).filter(models.UserControlledTeam.id == user_controlled_team_id).first()
    if db_user_controlled_team:
        db.delete(db_user_controlled_team)
        db.commit()
        return db_user_controlled_team
    return None
