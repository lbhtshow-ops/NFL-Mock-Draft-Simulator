"""Guarded session draft-capital materialization for the P28 local runtime."""

import json
import os
import hashlib
from pathlib import Path

from sqlalchemy import text
from sqlalchemy.orm import Session

from . import models


ARTIFACT_PATH = Path(__file__).resolve().parents[2] / "frontend" / "data" / "p28-draft-capital-ownership-reconciliation.json"
AUTHORIZATION_ENV = "LBHT_P28_DRAFT_CAPITAL_SEED_AUTHORIZED"
# Explicitly reviewed linear descendants that preserve the P28 tables and constraints.
# Never replace this with open-ended or "head" acceptance.
AUTHORIZED_REVISIONS = {
    "f8d2c9a71b44",
    "a91c7e4d2b10",
    "b82d41f0c321",
    "c34f1e2a9b01",
    "d45a6f3b8c21",
    "f1a7c3d9e2b4",
    "f2b8d4e0a6c5",
    "a3c5e7f9b2d4",  # BETA-09B.1: Data API protection only (RLS flags and grants); no P28 table or constraint change
    "b13e5a7c9d21",  # BETA-13: adds mock_drafts.variation_epoch (NOT NULL DEFAULT 0) only; no P28 table or constraint change
    "c6e8a0b2d4f6",  # BETA-13: creates fie_prospect_fact_projections (RLS) only; no P28 table or constraint change
    "e3a9c5d7f1b8",  # V25.5: creates draft_evaluation_snapshots (RLS, FK to mock_drafts) only; no P28 table or constraint change
    "b7d41e9c2a60",  # Maintenance RC: creates scouting_media_assets (RLS) only; no P28 table or constraint change
    "c4e6a8f0b2d7",  # V25.7: adds mock_drafts.completed_at (nullable) and grading tables (RLS) only; no P28 table or constraint change
}
AUTHORIZED_ARTIFACT_SHA256 = "4e389a9710e8bce6d1d608dfdc9d2297b79c9858fbd4072db2296049a24dfc52"
TEAM_NAMES = {
    "ARI": "Cardinals", "ATL": "Falcons", "BAL": "Ravens", "BUF": "Bills", "CAR": "Panthers", "CHI": "Bears",
    "CIN": "Bengals", "CLE": "Browns", "DAL": "Cowboys", "DEN": "Broncos", "DET": "Lions", "GB": "Packers",
    "HOU": "Texans", "IND": "Colts", "JAX": "Jaguars", "KC": "Chiefs", "LAC": "Chargers", "LAR": "Rams",
    "LV": "Raiders", "MIA": "Dolphins", "MIN": "Vikings", "NE": "Patriots", "NO": "Saints", "NYG": "Giants",
    "NYJ": "Jets", "PHI": "Eagles", "PIT": "Steelers", "SEA": "Seahawks", "SF": "49ers", "TB": "Buccaneers",
    "TEN": "Titans", "WAS": "Commanders",
}


def _normalized_name(value: str) -> str:
    return "".join(character for character in value.lower() if character.isalnum())


def _load_artifact():
    raw = ARTIFACT_PATH.read_bytes()
    if hashlib.sha256(raw).hexdigest() != AUTHORIZED_ARTIFACT_SHA256:
        # A Windows checkout (core.autocrlf) stores the same JSON with CRLF line endings.
        # Accept only that exact transformation of the authorized bytes; any other change fails.
        normalized = raw.replace(b"\r\n", b"\n")
        if normalized == raw or hashlib.sha256(normalized).hexdigest() != AUTHORIZED_ARTIFACT_SHA256:
            raise ValueError("Draft-capital ownership artifact hash is not authorized")
        raw = normalized
    artifact = json.loads(raw)
    if artifact.get("contract") != "P28_DRAFT_CAPITAL_OWNERSHIP_RECONCILIATION" or artifact.get("version") != "2.0.0":
        raise ValueError("Draft-capital ownership artifact contract mismatch")
    if artifact.get("coverage", {}).get("totalBaseAssets") != 448 or len(artifact.get("assets", [])) != 448:
        raise ValueError("Draft-capital ownership artifact must contain exactly 448 base assets")
    return artifact


def _team_ids(db: Session):
    rows = db.query(models.Team).filter(models.Team.year == 2026).all()
    by_name = {_normalized_name(row.name): row.id for row in rows}
    resolved = {}
    for code, name in TEAM_NAMES.items():
        team_id = by_name.get(_normalized_name(name))
        if team_id is None:
            raise ValueError(f"Missing unique 2026 team identity for {code}")
        resolved[code] = team_id
    if len(set(resolved.values())) != 32:
        raise ValueError("Draft-capital team identity mapping is not one-to-one")
    return resolved


def _eligible_assets(artifact, mock_draft):
    return [
        asset for asset in artifact["assets"]
        if asset.get("seedEligible")
        and not (
            asset["draftYear"] == mock_draft.year
            and asset["round"] <= mock_draft.num_rounds
        )
    ]


def _add_asset(db: Session, mock_draft_id: int, asset, team_ids, baseline_snapshot_id: str):
    row = models.DraftCapitalAsset(
        mock_draft_id=mock_draft_id,
        asset_uid=asset["assetUid"],
        draft_year=asset["draftYear"],
        round=asset["round"],
        overall_pick=None,
        original_team_id=team_ids[asset["originalTeam"]],
        current_team_id=team_ids[asset["currentTeam"]],
        ownership_status=asset["ownershipStatus"],
        selection_status="UNEXERCISED",
        conditional_restriction=None,
        source_refs_json=json.dumps(asset.get("sourceRefs", []), separators=(",", ":")),
        compensatory=False,
        forfeited=False,
        baseline_snapshot_id=baseline_snapshot_id,
    )
    db.add(row)
    return row


def materialize_session_draft_capital(db: Session, mock_draft: models.MockDraft):
    """Add authorized, non-duplicative assets to a new session without committing."""
    if os.getenv(AUTHORIZATION_ENV, "").lower() != "true":
        return {"status": "DISABLED_PENDING_OWNER_AUTHORIZATION", "created": 0}
    if mock_draft.year != 2027:
        return {"status": "NOT_APPLICABLE", "created": 0}
    revision = db.execute(text("select version_num from alembic_version limit 1")).scalar()
    if revision not in AUTHORIZED_REVISIONS:
        raise ValueError(f"Draft-capital schema revision mismatch: {revision}")
    existing = db.query(models.DraftCapitalAsset.id).filter(models.DraftCapitalAsset.mock_draft_id == mock_draft.id).first()
    if existing:
        raise ValueError("Session draft capital already exists")

    artifact = _load_artifact()
    team_ids = _team_ids(db)
    eligible = _eligible_assets(artifact, mock_draft)
    created = 0
    for asset in eligible:
        _add_asset(db, mock_draft.id, asset, team_ids, artifact["baselineSnapshotId"])
        created += 1
    return {"status": "MATERIALIZED_PENDING_TRANSACTION_COMMIT", "created": created, "withheld": 448 - len(eligible), "baselineSnapshotId": artifact["baselineSnapshotId"]}


def ensure_session_draft_capital(db: Session, mock_draft_id: int):
    """BETA-09B2: give a saved session that predates seeding its draft capital, then commit.

    Idempotent and non-destructive. It reuses materialize_session_draft_capital, so the
    authorization flag, schema revision, artifact hash and withheld (unresolved) assets
    apply unchanged. A session with no capital rows cannot have traded capital, so the
    artifact ownership is still that session's ownership. When the session already has a
    durable ownership baseline, the new assets join it so restart stays complete.
    """
    if os.getenv(AUTHORIZATION_ENV, "").lower() != "true":
        return {"status": "DISABLED_PENDING_OWNER_AUTHORIZATION", "created": 0}
    # Serialize concurrent first loads of one session; the unique (session, asset) constraint is the backstop.
    mock_draft = db.query(models.MockDraft).filter(models.MockDraft.id == mock_draft_id).with_for_update().first()
    if mock_draft is None or mock_draft.year != 2027:
        db.rollback()
        return {"status": "NOT_APPLICABLE", "created": 0}
    try:
        artifact = _load_artifact()
        team_ids = _team_ids(db)
        eligible = _eligible_assets(artifact, mock_draft)
        existing_uids = {
            uid for (uid,) in db.query(models.DraftCapitalAsset.asset_uid)
            .filter(models.DraftCapitalAsset.mock_draft_id == mock_draft_id).all()
        }
        missing = [asset for asset in eligible if asset["assetUid"] not in existing_uids]
        new_rows = [
            _add_asset(db, mock_draft_id, asset, team_ids, artifact["baselineSnapshotId"])
            for asset in missing
        ]
        db.flush()
        baseline_count = 0
        has_baseline = db.query(models.DraftOwnershipBaseline.id).filter(models.DraftOwnershipBaseline.mock_draft_id == mock_draft_id).first()
        if has_baseline:
            baseline_refs = {
                ref for (ref,) in db.query(models.DraftOwnershipBaseline.asset_ref).filter(
                    models.DraftOwnershipBaseline.mock_draft_id == mock_draft_id,
                    models.DraftOwnershipBaseline.asset_type == "CAPITAL",
                ).all()
            }
            for asset in new_rows:
                if asset.asset_uid in baseline_refs:
                    continue
                db.add(models.DraftOwnershipBaseline(
                    mock_draft_id=mock_draft_id, asset_type="CAPITAL", asset_ref=asset.asset_uid,
                    baseline_team_id=asset.current_team_id, baseline_selection_status=asset.selection_status,
                    baseline_metadata_json=json.dumps({"ownershipStatus": asset.ownership_status}, separators=(",", ":")),
                ))
                baseline_count += 1
        db.commit()
        return {
            "status": "BACKFILLED" if missing else "EXISTING_COMPLETE",
            "created": len(missing),
            "withheld": 448 - len(eligible),
            "baselineSnapshotId": artifact["baselineSnapshotId"],
            "baselineAssetCount": baseline_count,
        }
    except Exception:
        db.rollback()
        raise
