"""BETA-09B2: full 2027/2028 draft capital is tradeable regardless of simulation length."""
import os
import sys
import types
import unittest

from fastapi import HTTPException
from sqlalchemy import create_engine, text
from sqlalchemy.orm import declarative_base, sessionmaker
from sqlalchemy.pool import StaticPool

database_stub = types.ModuleType("backend.database")
database_stub.Base = declarative_base()
sys.modules.setdefault("backend.database", database_stub)

from backend.apps import crud, models, schemas
from backend.apps.draft_capital_materializer import AUTHORIZATION_ENV, TEAM_NAMES, ensure_session_draft_capital

WITHHELD = 13  # unresolved or conditional assets in the authorized artifact (never seeded)


def _session():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    models.Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    session.execute(text("create table alembic_version (version_num varchar(32) not null)"))
    session.execute(text("insert into alembic_version(version_num) values ('a3c5e7f9b2d4')"))
    needs = dict(qb=5, rb=5, wr=5, te=5, ot=5, iol=5, de=5, dt=5, lb=5, cb=5, s=5, year=2026)
    session.add_all([models.Team(name=name, **needs) for name in TEAM_NAMES.values()])
    session.commit()
    return session


def _saved_draft(session, rounds, year=2027, baseline=False):
    """A saved session created while seeding was disabled: selections only, no capital."""
    draft = models.MockDraft(name=f"{rounds}-round saved", num_rounds=rounds, year=year)
    team = session.query(models.Team).first()
    order = models.DraftPick(pick_number=1, round=1, year=year, current_team_id=team.id, original_team_id=team.id)
    session.add_all([draft, order])
    session.flush()
    pick = models.MockDraftPick(mock_draft_id=draft.id, draft_pick_id=order.id, team_id=team.id, original_team_id=team.id)
    session.add(pick)
    session.flush()
    if baseline:
        session.add(models.DraftOwnershipBaseline(
            mock_draft_id=draft.id, asset_type="SELECTION", asset_ref=str(pick.id),
            baseline_team_id=team.id, baseline_selection_status="UNSELECTED", baseline_metadata_json="{}",
        ))
    session.commit()
    return draft, pick


class FullDraftCapitalTests(unittest.TestCase):
    def setUp(self):
        os.environ[AUTHORIZATION_ENV] = "true"
        os.environ.pop(crud.DURABLE_TRANSACTION_ENV, None)

    def tearDown(self):
        os.environ.pop(AUTHORIZATION_ENV, None)
        os.environ.pop(crud.DURABLE_TRANSACTION_ENV, None)

    def _rounds(self, assets, year):
        return sorted({asset.round for asset in assets if asset.draft_year == year})

    def test_capital_covers_every_round_outside_the_simulation(self):
        session = _session()
        for rounds in range(1, 8):
            draft, _ = _saved_draft(session, rounds)
            assets = crud.get_draft_capital_assets(session, draft.id)
            self.assertEqual(self._rounds(assets, 2027), list(range(rounds + 1, 8)), rounds)
            self.assertEqual(self._rounds(assets, 2028), [1, 2, 3, 4, 5, 6, 7], rounds)
            self.assertTrue(all(asset.overall_pick is None for asset in assets))
            self.assertTrue(all(asset.selection_status == "UNEXERCISED" for asset in assets))
            # Simulation length and scheduled selections are untouched.
            self.assertEqual(session.get(models.MockDraft, draft.id).num_rounds, rounds)
            self.assertEqual(session.query(models.MockDraftPick).filter_by(mock_draft_id=draft.id).count(), 1)
        counts = {
            d.num_rounds: session.query(models.DraftCapitalAsset).filter_by(mock_draft_id=d.id).count()
            for d in session.query(models.MockDraft).all()
        }
        self.assertEqual(counts[1], 405)  # equals the new-session materializer contract
        self.assertEqual(counts[7], 222)

    def test_backfill_is_idempotent_and_gated(self):
        session = _session()
        draft, _ = _saved_draft(session, 1)
        os.environ.pop(AUTHORIZATION_ENV, None)
        self.assertEqual(crud.get_draft_capital_assets(session, draft.id), [])
        os.environ[AUTHORIZATION_ENV] = "true"
        first = [a.asset_uid for a in crud.get_draft_capital_assets(session, draft.id)]
        second = [a.asset_uid for a in crud.get_draft_capital_assets(session, draft.id)]
        self.assertEqual(first, second)
        self.assertEqual(len(first), len(set(first)))
        self.assertEqual(ensure_session_draft_capital(session, draft.id)["status"], "EXISTING_COMPLETE")
        other_year, _ = _saved_draft(session, 1, year=2026)
        self.assertEqual(crud.get_draft_capital_assets(session, other_year.id), [])

    def test_backfill_never_overwrites_traded_capital(self):
        session = _session()
        draft, _ = _saved_draft(session, 1)
        asset = crud.get_draft_capital_assets(session, draft.id)[0]
        receiver = session.query(models.Team).filter(models.Team.id != asset.current_team_id).first()
        crud.execute_mock_draft_trade(session, draft.id, schemas.MockDraftTradeCreate(
            initiator_type="USER_INITIATED", changes=[schemas.MockDraftTradeChange(
                asset_type="CAPITAL", asset_uid=asset.asset_uid,
                expected_team_id=asset.current_team_id, receiving_team_id=receiver.id)]))
        crud.get_draft_capital_assets(session, draft.id)  # reopen
        reloaded = session.query(models.DraftCapitalAsset).filter_by(mock_draft_id=draft.id, asset_uid=asset.asset_uid).one()
        self.assertEqual(reloaded.current_team_id, receiver.id)
        self.assertEqual(reloaded.ownership_status, "SESSION_TRADE")

    def test_partial_inventory_is_completed_without_overwriting_existing_capital(self):
        session = _session()
        draft, _ = _saved_draft(session, 1, baseline=True)
        first = crud.get_draft_capital_assets(session, draft.id)[0]
        receiver = session.query(models.Team).filter(models.Team.id != first.current_team_id).first()
        first.current_team_id = receiver.id
        first.ownership_status = "SESSION_TRADE"
        keep_uid = first.asset_uid
        session.query(models.DraftCapitalAsset).filter(
            models.DraftCapitalAsset.mock_draft_id == draft.id,
            models.DraftCapitalAsset.asset_uid != keep_uid,
        ).delete(synchronize_session=False)
        session.commit()

        repaired = crud.get_draft_capital_assets(session, draft.id)

        self.assertEqual(len(repaired), 405)
        kept = next(asset for asset in repaired if asset.asset_uid == keep_uid)
        self.assertEqual(kept.current_team_id, receiver.id)
        self.assertEqual(kept.ownership_status, "SESSION_TRADE")
        self.assertEqual(len({asset.asset_uid for asset in repaired}), len(repaired))
        self.assertEqual(session.get(models.MockDraft, draft.id).num_rounds, 1)

    def test_out_of_scope_capital_trades_without_double_spending(self):
        session = _session()
        draft, pick = _saved_draft(session, 1)
        assets = crud.get_draft_capital_assets(session, draft.id)
        late_2027 = next(a for a in assets if a.draft_year == 2027 and a.round == 7)
        owner = late_2027.current_team_id
        receiver = session.query(models.Team).filter(models.Team.id != owner).first().id
        change = dict(asset_type="CAPITAL", asset_uid=late_2027.asset_uid, expected_team_id=owner, receiving_team_id=receiver)
        for initiator in ("USER_INITIATED",):
            crud.execute_mock_draft_trade(session, draft.id, schemas.MockDraftTradeCreate(
                initiator_type=initiator, changes=[schemas.MockDraftTradeChange(**change)]))
        # The former owner can no longer spend it (CPU offers and CPU-to-CPU use the same endpoint).
        with self.assertRaises(HTTPException) as stale:
            crud.execute_mock_draft_trade(session, draft.id, schemas.MockDraftTradeCreate(
                initiator_type="AUTONOMOUS_CPU_TO_CPU", changes=[schemas.MockDraftTradeChange(**change)]))
        self.assertEqual(stale.exception.status_code, 409)
        # Duplicates within one package are refused.
        with self.assertRaises(HTTPException):
            crud.execute_mock_draft_trade(session, draft.id, schemas.MockDraftTradeCreate(
                initiator_type="INCOMING_CPU", changes=[
                    schemas.MockDraftTradeChange(asset_type="CAPITAL", asset_uid=late_2027.asset_uid, expected_team_id=receiver, receiving_team_id=owner),
                    schemas.MockDraftTradeChange(asset_type="CAPITAL", asset_uid=late_2027.asset_uid, expected_team_id=receiver, receiving_team_id=owner)]))
        self.assertEqual(session.get(models.MockDraft, draft.id).num_rounds, 1)
        self.assertEqual(session.query(models.MockDraftPick).filter_by(mock_draft_id=draft.id).count(), 1)

    def test_restricted_capital_stays_protected(self):
        session = _session()
        draft, _ = _saved_draft(session, 1)
        asset = crud.get_draft_capital_assets(session, draft.id)[0]
        asset.conditional_restriction = "Top-10 protected"
        session.commit()
        receiver = session.query(models.Team).filter(models.Team.id != asset.current_team_id).first().id
        with self.assertRaises(HTTPException) as refused:
            crud.execute_mock_draft_trade(session, draft.id, schemas.MockDraftTradeCreate(
                initiator_type="USER_INITIATED", changes=[schemas.MockDraftTradeChange(
                    asset_type="CAPITAL", asset_uid=asset.asset_uid,
                    expected_team_id=asset.current_team_id, receiving_team_id=receiver)]))
        self.assertEqual(refused.exception.status_code, 409)

    def test_backfill_keeps_durable_restart_complete(self):
        os.environ[crud.DURABLE_TRANSACTION_ENV] = "true"
        session = _session()
        draft, pick = _saved_draft(session, 3, baseline=True)
        assets = crud.get_draft_capital_assets(session, draft.id)
        baselines = session.query(models.DraftOwnershipBaseline).filter_by(mock_draft_id=draft.id, asset_type="CAPITAL").count()
        self.assertEqual(baselines, len(assets))
        asset = assets[0]
        original_owner = asset.current_team_id
        receiver = session.query(models.Team).filter(models.Team.id != original_owner).first().id
        crud.execute_mock_draft_trade(session, draft.id, schemas.MockDraftTradeCreate(
            transaction_uid="b2-trade", initiator_type="USER_INITIATED", changes=[schemas.MockDraftTradeChange(
                asset_type="CAPITAL", asset_uid=asset.asset_uid, expected_team_id=original_owner, receiving_team_id=receiver)]))
        result = crud.restart_mock_draft(session, draft.id, schemas.MockDraftRestartCreate(
            transaction_uid="b2-restart", initiator_type="USER_INITIATED"))
        self.assertEqual(result["restored_capital_count"], 1)
        restored = session.query(models.DraftCapitalAsset).filter_by(mock_draft_id=draft.id, asset_uid=asset.asset_uid).one()
        self.assertEqual(restored.current_team_id, original_owner)

    def test_saved_draft_without_baseline_gains_no_fabricated_baseline(self):
        os.environ[crud.DURABLE_TRANSACTION_ENV] = "true"
        session = _session()
        draft, _ = _saved_draft(session, 1, baseline=False)
        crud.get_draft_capital_assets(session, draft.id)
        self.assertEqual(session.query(models.DraftOwnershipBaseline).filter_by(mock_draft_id=draft.id).count(), 0)


if __name__ == "__main__":
    unittest.main()
