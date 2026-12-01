"""BETA-08 closeout: offline checks for the pick-overwrite guard and the shared-recap
trade evidence. Uses an in-memory SQLite database built from the models; no real
database, network or account is touched.
Run from the repository root:  venv\\Scripts\\python.exe backend\\scripts\\validate_beta08_closeout_backend.py
"""

import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
os.environ.setdefault("DATABASE_URL", "postgresql://unused@127.0.0.1:1/unused")

from fastapi import HTTPException  # noqa: E402
from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402

from backend.apps import crud, models, schemas  # noqa: E402
from backend.apps import draft_result_sharing as sharing  # noqa: E402

results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))


engine = create_engine("sqlite://")
models.Base.metadata.create_all(engine)
db = sessionmaker(bind=engine)()

from sqlalchemy import Boolean, DateTime, Float, Integer, Numeric  # noqa: E402


def make(model, **values):
    """Fill required columns the fixture does not care about with neutral values."""
    for column in model.__table__.columns:
        if column.name in values or column.nullable or column.primary_key or column.default is not None or column.server_default is not None or column.foreign_keys:
            continue
        kind = type(column.type)
        values[column.name] = False if issubclass(kind, Boolean) else 0 if issubclass(kind, (Integer, Float, Numeric)) else None if issubclass(kind, DateTime) else "x"
    return model(**values)


teams = [make(models.Team, id=index, name=f"Team {index}", year=2027) for index in (1, 2, 3)]
db.add_all(teams)
draft = make(models.MockDraft, id=1, name="fixture", year=2027, num_rounds=1, owner_user_id="11111111-1111-4111-8111-111111111111") if hasattr(models.MockDraft, "owner_user_id") else make(models.MockDraft, id=1, name="fixture", year=2027, num_rounds=1)
db.add(draft)
picks = [make(models.DraftPick, id=index, year=2027, round=1, pick_number=index, current_team_id=index, original_team_id=index) for index in (1, 2, 3)]
db.add_all(picks)
players = [make(models.Player, id=index, name=f"Prospect {index}", position="QB", college="X", year=2027, rank=index) for index in (10, 11, 12)]
db.add_all(players)
mock_picks = [make(models.MockDraftPick, id=index, mock_draft_id=1, draft_pick_id=index, team_id=index, original_team_id=index) for index in (1, 2, 3)]
db.add_all(mock_picks)
db.add(make(models.UserControlledTeam, mock_draft_id=1, team_id=1))
db.commit()

crud.DraftabilityIndex = lambda: type("D", (), {"evaluate": lambda self, player: (True, None)})()


def put(pick_id, player_id):
    return crud.update_mock_draft_pick(db, pick_id, schemas.MockDraftPickUpdate(player_id=player_id))


put(1, 10)
check("first save of a pick succeeds", db.get(models.MockDraftPick, 1).player_id == 10)
put(1, 10)
check("re-saving the same prospect is idempotent", db.get(models.MockDraftPick, 1).player_id == 10)
try:
    put(1, 11)
    check("a made pick cannot be overwritten with another prospect", False, "accepted")
except HTTPException as error:
    check("a made pick cannot be overwritten with another prospect", error.status_code == 409 and "Pick already made" in error.detail, error.detail)
check("the original selection is kept after a rejected overwrite", db.get(models.MockDraftPick, 1).player_id == 10)
put(1, None)
check("undo (explicit null) still clears the pick", db.get(models.MockDraftPick, 1).player_id is None)
put(1, 11)
check("a pick can be made again after undo", db.get(models.MockDraftPick, 1).player_id == 11)
try:
    put(2, 11)
    check("duplicate prospect still rejected", False)
except HTTPException as error:
    check("duplicate prospect still rejected", error.status_code == 409 and "already selected" in error.detail)


def add_tx(tx_id, kind, teams_json, assets=(), created="2026-11-30 10:00:00"):
    from datetime import datetime
    db.add(models.DraftTransaction(id=tx_id, transaction_uid=f"uid-{tx_id}", mock_draft_id=1, transaction_type=kind, initiator_type="USER_INITIATED", status="CONFIRMED", participating_team_ids_json=json.dumps(teams_json), request_fingerprint="f" * 64, created_at=datetime.fromisoformat(created)))
    for index, (from_team, to_team, pick_number) in enumerate(assets):
        db.add(models.DraftTransactionAsset(transaction_id=tx_id, asset_type="SELECTION", asset_ref=f"{tx_id}-{index}", previous_team_id=from_team, new_team_id=to_team, asset_metadata_json=json.dumps({"round": 1, "pickNumber": pick_number, "year": 2027})))


add_tx(1, "TRADE", [1, 2], [(1, 2, 1), (2, 1, 2)], "2026-11-30 10:00:00")       # before the restart
add_tx(2, "RESTART", [], (), "2026-11-30 10:05:00")
add_tx(3, "TRADE", [1, 3], [(3, 1, 3), (1, 3, 1)], "2026-11-30 10:10:00")       # current execution, controlled team
add_tx(4, "TRADE", [2, 3], [(2, 3, 2)], "2026-11-30 10:11:00")                  # current, other teams only
db.commit()
shared = sharing._shared_trades(db, 1, {1})
check("shared recap: only current-execution trades of controlled teams", len(shared) == 1 and json.loads(shared[0]["participating_team_ids_json"]) == [1, 3], shared)
public_keys = set().union(*[set(item) for item in shared]) | set().union(*[set(asset) for item in shared for asset in item["assets"]])
check("shared recap: no uids, initiators, fingerprints, timestamps or asset refs", not public_keys & {"transaction_uid", "initiator_type", "request_fingerprint", "created_at", "asset_ref", "status", "mock_draft_id"}, public_keys)
check("shared recap: pick metadata kept for grading", json.loads(shared[0]["assets"][0]["asset_metadata_json"]) == {"round": 1, "pickNumber": 3, "year": 2027})
check("durable history untouched", db.query(models.DraftTransaction).count() == 4)

check("update of a missing player returns None (404), not an error", crud.update_player(db, 999999, schemas.PlayerUpdate(name="x")) is None)

passed = sum(1 for _, ok, _ in results if ok)
for name, ok, detail in results:
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + ("" if ok else f"  ({detail})"))
print(f"\nBETA-08 closeout backend: {passed}/{len(results)} passed")
sys.exit(0 if passed == len(results) else 1)
