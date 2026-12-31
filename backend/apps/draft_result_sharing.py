"""Tokenized, read-only sharing for completed draft results only."""
import hashlib
import json
import secrets
from datetime import datetime, timezone
from fastapi import HTTPException
from sqlalchemy.orm import Session
from . import models
from .draft_access_authorization import require_draft_access

def _digest(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()

def _completed_picks(db: Session, draft_id: int):
    picks = db.query(models.MockDraftPick).filter(models.MockDraftPick.mock_draft_id == draft_id).all()
    if not picks or any(pick.player_id is None for pick in picks):
        raise HTTPException(status_code=409, detail="Only completed draft results can be shared")
    return picks

def create_result_share(db: Session, draft_id: int, identity):
    require_draft_access(db, draft_id, identity)
    _completed_picks(db, draft_id)
    token = secrets.token_urlsafe(32)
    db.add(models.DraftResultShare(mock_draft_id=draft_id, token_hash=_digest(token), created_by=identity.user_id))
    db.commit()
    return {"token": token, "read_only": True}

def revoke_result_shares(db: Session, draft_id: int, identity):
    require_draft_access(db, draft_id, identity)
    now = datetime.now(timezone.utc)
    shares = db.query(models.DraftResultShare).filter(models.DraftResultShare.mock_draft_id == draft_id, models.DraftResultShare.revoked_at.is_(None)).all()
    for share in shares: share.revoked_at = now
    db.commit()
    return {"revoked": len(shares)}

def _team(team):
    return {key: getattr(team, key) for key in ("id","name","qb","rb","wr","te","ot","iol","de","dt","lb","cb","s","year")}

def active_share(db: Session, token: str):
    if not isinstance(token, str) or len(token) < 32 or len(token) > 128:
        raise HTTPException(status_code=404, detail="Shared draft results not found")
    share = db.query(models.DraftResultShare).filter(models.DraftResultShare.token_hash == _digest(token), models.DraftResultShare.revoked_at.is_(None)).first()
    if share is None: raise HTTPException(status_code=404, detail="Shared draft results not found")
    return share

def get_shared_results(db: Session, token: str):
    share = active_share(db, token)
    draft = db.query(models.MockDraft).filter(models.MockDraft.id == share.mock_draft_id).first()
    picks = _completed_picks(db, share.mock_draft_id)
    controlled = db.query(models.UserControlledTeam).filter(models.UserControlledTeam.mock_draft_id == share.mock_draft_id).all()
    team_ids = {pick.team_id for pick in picks} | {pick.original_team_id for pick in picks} | {entry.team_id for entry in controlled}
    teams = {team.id: team for team in db.query(models.Team).filter(models.Team.id.in_(team_ids)).all()}
    player_ids = {pick.player_id for pick in picks}
    players = {player.id: player for player in db.query(models.Player).filter(models.Player.id.in_(player_ids)).all()}
    pick_ids = {pick.draft_pick_id for pick in picks}
    draft_picks = {item.id: item for item in db.query(models.DraftPick).filter(models.DraftPick.id.in_(pick_ids)).all()}
    public_picks = []
    for pick in picks:
        player = players[pick.player_id]; selection = draft_picks[pick.draft_pick_id]
        public_picks.append({
            "id": pick.id,
            "player": {"id": player.id, "name": player.name, "position": player.position, "college": player.college, "rank": player.rank, "year": player.year},
            "team": _team(teams[pick.team_id]), "original_team": _team(teams[pick.original_team_id]),
            "draft_pick": {"id": selection.id, "pick_number": selection.pick_number, "round": selection.round, "year": selection.year, "current_team_id": selection.current_team_id, "original_team_id": selection.original_team_id},
        })
    controlled_ids = {entry.team_id for entry in controlled}
    from .evaluation_reads import shared_grade  # V25.7: the grade made by LBHT's grader only (decision D2)
    return {"draft": {"name": draft.name, "num_rounds": draft.num_rounds, "year": draft.year}, "picks": public_picks, "controlled_teams": [{"team": _team(teams[entry.team_id])} for entry in controlled], "trades": _shared_trades(db, share.mock_draft_id, controlled_ids), "grade": shared_grade(db, draft), "read_only": True}


def _shared_trades(db: Session, draft_id: int, controlled_ids: set):
    """BETA-08: the minimum trade evidence the recap's evaluation needs, so a shared
    recap grades exactly like the owner's Results.

    Only trades of the current draft execution (after the latest restart) that involve
    a controlled team. Only team ids and pick metadata (round, pick number, year) are
    included: no transaction uids, initiators, fingerprints, timestamps, asset refs or
    account data. Durable history is read, never changed."""
    rows = db.query(models.DraftTransaction).filter(models.DraftTransaction.mock_draft_id == draft_id).order_by(models.DraftTransaction.created_at.desc(), models.DraftTransaction.id.desc()).all()
    shared = []
    for row in rows:
        if row.transaction_type == "RESTART":
            break
        if row.transaction_type != "TRADE" or row.status != "CONFIRMED":
            continue
        try:
            participants = {int(value) for value in json.loads(row.participating_team_ids_json or "[]")}
        except (TypeError, ValueError):
            continue
        if not participants & controlled_ids:
            continue
        assets = db.query(models.DraftTransactionAsset).filter(models.DraftTransactionAsset.transaction_id == row.id).order_by(models.DraftTransactionAsset.id).all()
        public_assets = []
        for asset in assets:
            try:
                meta = json.loads(asset.asset_metadata_json or "{}")
            except (TypeError, ValueError):
                meta = {}
            pick_number = meta.get("pickNumber", meta.get("overallPick"))
            public_assets.append({
                "asset_type": asset.asset_type if asset.asset_type in {"SELECTION", "CAPITAL"} else "OTHER",
                "previous_team_id": asset.previous_team_id,
                "new_team_id": asset.new_team_id,
                "asset_metadata_json": json.dumps({"round": meta.get("round"), "pickNumber": pick_number, "year": meta.get("year")}, separators=(",", ":")),
            })
        shared.append({"transaction_type": "TRADE", "participating_team_ids_json": json.dumps(sorted(participants)), "assets": public_assets})
    return shared
