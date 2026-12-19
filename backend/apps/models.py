"""
Defines SQLAlchemy ORM model structures for players, teams, draft picks, mock drafts, mock draft picks, and user-controlled teams in the PostgreSQL database.
"""


# Import necessary packages and modules
from sqlalchemy import Column, Integer, String, ForeignKey, ARRAY, Boolean, Text, UniqueConstraint, DateTime, func, text, Index, LargeBinary
from sqlalchemy.orm import relationship, deferred
from sqlalchemy.types import TypeDecorator
from ..database import Base
from .application_prospect_reference import resolve_application_prospect_ref


class CanonicalUuidString(TypeDecorator):
    """BETA-09B.1: ownership identifiers as canonical lowercase UUID strings.

    The production mock_drafts.owner_user_id column is a PostgreSQL uuid (added outside
    Alembic); databases created by migration f2b8d4e0a6c5 use varchar(36). The psycopg2
    dialect returns uuid columns as uuid.UUID objects, which never compare equal to the
    verified caller id (a str), so owners would be denied their own drafts. This type
    always presents the value as str(value).lower() and binds plain strings, which
    PostgreSQL accepts for both uuid and varchar(36) columns. Stored data is unchanged.
    """

    impl = String(36)
    cache_ok = True

    def process_bind_param(self, value, dialect):
        return None if value is None else str(value).lower()

    def process_result_value(self, value, dialect):
        return None if value is None else str(value).lower()


# Define ORM model for Player
class Player(Base):
    __tablename__ = "players"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    position = Column(String(10), nullable=False)
    college = Column(String(100), nullable=False)
    rank = Column(Integer, nullable=False)
    year = Column(Integer, nullable=False)

    @property
    def application_prospect_ref(self):
        """Stable application bridge reference; not a canonical FID identifier."""
        return resolve_application_prospect_ref(year=self.year, name=self.name, position=self.position, college=self.college)


# Define ORM model for Team
class Team(Base):
    __tablename__ = "teams"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(50), nullable=False)
    qb = Column(Integer, nullable=False)
    rb = Column(Integer, nullable=False)
    wr = Column(Integer, nullable=False)
    te = Column(Integer, nullable=False)
    ot = Column(Integer, nullable=False)
    iol = Column(Integer, nullable=False)
    de = Column(Integer, nullable=False)
    dt = Column(Integer, nullable=False)
    lb = Column(Integer, nullable=False)
    cb = Column(Integer, nullable=False)
    s = Column(Integer, nullable=False)
    year = Column(Integer, nullable=False)

    draft_picks = relationship("DraftPick", foreign_keys="[DraftPick.current_team_id]", back_populates="current_team")


# Define ORM model for DraftPick
class DraftPick(Base):
    __tablename__ = "draft_picks"

    id = Column(Integer, primary_key=True, index=True)
    pick_number = Column(Integer, nullable=False)
    round = Column(Integer, nullable=False)
    year = Column(Integer, nullable=False)

    current_team_id = Column(Integer, ForeignKey("teams.id"), nullable=False)
    original_team_id = Column(Integer, ForeignKey("teams.id"), nullable=False)

    current_team = relationship("Team", foreign_keys=[current_team_id], back_populates="draft_picks")


# Define ORM model for MockDraft
class MockDraft(Base):
    __tablename__ = "mock_drafts"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100))
    num_rounds = Column(Integer, nullable=False)
    year = Column(Integer, nullable=False)
    # Historical rows remain null until an explicit, separately authorized policy exists.
    owner_user_id = Column(CanonicalUuidString(), nullable=True, index=True)
    # BETA-13: simulation variation epoch. 0 for every new and existing session (keys unchanged);
    # incremented only by a committed Restart transaction.
    variation_epoch = Column(Integer, nullable=False, default=0, server_default=text("0"))
    # V25.7: set once by the server in the transaction that saves the final pick; never sent by a client.
    completed_at = Column(DateTime(timezone=True), nullable=True)

    mock_draft_picks = relationship("MockDraftPick", back_populates="mock_draft")


class DraftResultShare(Base):
    __tablename__ = "draft_result_shares"
    __table_args__ = (UniqueConstraint("token_hash", name="uq_draft_result_share_token_hash"),)
    id = Column(Integer, primary_key=True)
    mock_draft_id = Column(Integer, ForeignKey("mock_drafts.id", ondelete="CASCADE"), nullable=False, index=True)
    token_hash = Column(String(64), nullable=False)
    created_by = Column(String(36), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    revoked_at = Column(DateTime(timezone=True), nullable=True)


# V25.5: insert-only completed-draft evaluation snapshots (migration e3a9c5d7f1b8). The first stored evaluation for a
# draft's exact selections and trade inputs is shown on every device and is never recalculated by a newer model.
_SNAPSHOT_IDENTITY = ("mock_draft_id", "selection_fingerprint_sha256", "trade_inputs_sha256")


class DraftEvaluationSnapshot(Base):
    __tablename__ = "draft_evaluation_snapshots"
    # V25.7 (migration c4e6a8f0b2d7): first write wins per provenance, enforced by partial unique indexes.
    __table_args__ = (
        Index("uq_draft_evaluation_snapshots_server_verified", *_SNAPSHOT_IDENTITY, unique=True,
              postgresql_where=text("provenance = 'SERVER_VERIFIED'"), sqlite_where=text("provenance = 'SERVER_VERIFIED'")),
        Index("uq_draft_evaluation_snapshots_member_browser_original", *_SNAPSHOT_IDENTITY, unique=True,
              postgresql_where=text("provenance = 'MEMBER_BROWSER_ORIGINAL'"), sqlite_where=text("provenance = 'MEMBER_BROWSER_ORIGINAL'")),
        Index("uq_draft_evaluation_snapshots_current_model_request", *_SNAPSHOT_IDENTITY, "methodology_version", unique=True,
              postgresql_where=text("provenance = 'CURRENT_MODEL_REQUEST'"), sqlite_where=text("provenance = 'CURRENT_MODEL_REQUEST'")),
    )
    id = Column(Integer, primary_key=True)
    mock_draft_id = Column(Integer, ForeignKey("mock_drafts.id", ondelete="CASCADE"), nullable=False, index=True)
    evaluation_version = Column(String(80), nullable=False)
    selection_fingerprint_sha256 = Column(String(64), nullable=False)
    trade_inputs_sha256 = Column(String(64), nullable=False)
    payload_json = Column(Text, nullable=False)
    payload_sha256 = Column(String(64), nullable=False)
    created_by = Column(String(80), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    provenance = Column(String(32), nullable=False, default="MEMBER_BROWSER_ORIGINAL", server_default="MEMBER_BROWSER_ORIGINAL")
    methodology_version = Column(String(80), nullable=False)
    evaluator_sha256 = Column(String(64), nullable=True)
    inputs_id = Column(Integer, ForeignKey("draft_evaluation_inputs.id", ondelete="SET NULL"), nullable=True)
    team_context_version = Column(String(80), nullable=True)


class EvaluationActivation(Base):
    """V25.7: written once by the owner's activation step, never by a deploy."""
    __tablename__ = "evaluation_activations"
    id = Column(Integer, primary_key=True)
    name = Column(String(40), nullable=False, unique=True)
    activated_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    activated_by = Column(String(80), nullable=False)


class EvaluationInventorySet(Base):
    """V25.7: player inventory used for board ranks, gzip JSON keyed by SHA-256 of the uncompressed bytes. Insert-only."""
    __tablename__ = "evaluation_inventory_sets"
    sha256 = Column(String(64), primary_key=True)
    rows_gzip = Column(LargeBinary, nullable=False)
    row_count = Column(Integer, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())


class DraftEvaluationInput(Base):
    """V25.7: a completed draft as captured at completion, plus its durable grading job."""
    __tablename__ = "draft_evaluation_inputs"
    __table_args__ = (
        UniqueConstraint("mock_draft_id", "identity_sha256", "job_kind", "methodology_version", name="uq_draft_evaluation_inputs_job"),
        Index("ix_draft_evaluation_inputs_queue", "job_state", "next_attempt_at"),
    )
    id = Column(Integer, primary_key=True)
    mock_draft_id = Column(Integer, ForeignKey("mock_drafts.id", ondelete="CASCADE"), nullable=False, index=True)
    identity_sha256 = Column(String(64), nullable=False)
    selection_fingerprint_sha256 = Column(String(64), nullable=False)
    trade_inputs_sha256 = Column(String(64), nullable=False)
    job_kind = Column(String(24), nullable=False)
    methodology_version = Column(String(80), nullable=False)
    record_gzip = deferred(Column(LargeBinary, nullable=False))
    record_sha256 = Column(String(64), nullable=False)
    inventory_sha256 = Column(String(64), ForeignKey("evaluation_inventory_sets.sha256"), nullable=False)
    evaluator_sha256 = Column(String(64), nullable=False)
    team_context_version = Column(String(80), nullable=False)
    captured_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    job_state = Column(String(12), nullable=False, default="PENDING", server_default="PENDING")
    attempts = Column(Integer, nullable=False, default=0, server_default=text("0"))
    next_attempt_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    lease_owner = Column(String(80), nullable=True)
    lease_expires_at = Column(DateTime(timezone=True), nullable=True)
    last_error_code = Column(String(60), nullable=True)
    finished_at = Column(DateTime(timezone=True), nullable=True)


class EvaluationCaptureRequest(Base):
    """V25.7: a completed draft waiting for the grading worker to capture its inputs.

    The final pick's request only writes this row (fast); the worker captures the draft, queues the grading job and
    marks the row DONE. The grader is fixed here, at completion. A draft restarted before then is SUPERSEDED."""
    __tablename__ = "evaluation_capture_requests"
    __table_args__ = (
        UniqueConstraint("mock_draft_id", "completed_at", name="uq_evaluation_capture_requests_completion"),
        Index("ix_evaluation_capture_requests_queue", "state", "next_attempt_at"),
    )
    id = Column(Integer, primary_key=True)
    mock_draft_id = Column(Integer, ForeignKey("mock_drafts.id", ondelete="CASCADE"), nullable=False)
    completed_at = Column(DateTime(timezone=True), nullable=False)
    methodology_version = Column(String(80), nullable=False)
    evaluator_sha256 = Column(String(64), nullable=False)
    team_context_version = Column(String(80), nullable=False)
    state = Column(String(12), nullable=False, default="PENDING", server_default="PENDING")
    attempts = Column(Integer, nullable=False, default=0, server_default=text("0"))
    next_attempt_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    requested_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    finished_at = Column(DateTime(timezone=True), nullable=True)
    last_error_code = Column(String(60), nullable=True)


# Define ORM model for MockDraftPick
class MockDraftPick(Base):
    __tablename__ = "mock_draft_picks"

    id = Column(Integer, primary_key=True, index=True)

    mock_draft_id = Column(Integer, ForeignKey("mock_drafts.id"), nullable=False)
    player_id = Column(Integer, ForeignKey("players.id"), nullable=True)
    team_id = Column(Integer, ForeignKey("teams.id"), nullable=False)
    draft_pick_id = Column(Integer, ForeignKey("draft_picks.id"), nullable=False)
    original_team_id = Column(Integer, ForeignKey("teams.id"), nullable=False)

    mock_draft = relationship("MockDraft", back_populates="mock_draft_picks")
    player = relationship("Player")
    team = relationship("Team", foreign_keys=[team_id])
    draft_pick = relationship("DraftPick")
    original_team = relationship("Team", foreign_keys=[original_team_id])

class DraftCapitalAsset(Base):
    __tablename__ = "draft_capital_assets"
    __table_args__ = (UniqueConstraint("mock_draft_id", "asset_uid", name="uq_draft_capital_asset_session_uid"),)

    id = Column(Integer, primary_key=True, index=True)
    mock_draft_id = Column(Integer, ForeignKey("mock_drafts.id"), nullable=False, index=True)
    asset_uid = Column(String(120), nullable=False)
    draft_year = Column(Integer, nullable=False)
    round = Column(Integer, nullable=False)
    overall_pick = Column(Integer, nullable=True)
    original_team_id = Column(Integer, ForeignKey("teams.id"), nullable=False)
    current_team_id = Column(Integer, ForeignKey("teams.id"), nullable=False, index=True)
    ownership_status = Column(String(40), nullable=False, default="ORIGINAL")
    selection_status = Column(String(40), nullable=False, default="UNEXERCISED")
    conditional_restriction = Column(Text, nullable=True)
    source_refs_json = Column(Text, nullable=False, default="[]")
    compensatory = Column(Boolean, nullable=False, default=False)
    forfeited = Column(Boolean, nullable=False, default=False)
    baseline_snapshot_id = Column(String(160), nullable=False)


class DraftOwnershipBaseline(Base):
    __tablename__ = "draft_ownership_baselines"
    __table_args__ = (UniqueConstraint("mock_draft_id", "asset_type", "asset_ref", name="uq_draft_baseline_session_asset"),)

    id = Column(Integer, primary_key=True, index=True)
    mock_draft_id = Column(Integer, ForeignKey("mock_drafts.id", ondelete="CASCADE"), nullable=False, index=True)
    asset_type = Column(String(20), nullable=False)
    asset_ref = Column(String(120), nullable=False)
    baseline_team_id = Column(Integer, ForeignKey("teams.id"), nullable=False)
    baseline_selection_status = Column(String(40), nullable=True)
    baseline_metadata_json = Column(Text, nullable=False, default="{}")
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())


class DraftTransaction(Base):
    __tablename__ = "draft_transactions"
    __table_args__ = (UniqueConstraint("mock_draft_id", "transaction_uid", name="uq_draft_transaction_session_uid"),)

    id = Column(Integer, primary_key=True, index=True)
    transaction_uid = Column(String(80), nullable=False)
    mock_draft_id = Column(Integer, ForeignKey("mock_drafts.id", ondelete="CASCADE"), nullable=False, index=True)
    transaction_type = Column(String(24), nullable=False)
    initiator_type = Column(String(32), nullable=False)
    status = Column(String(24), nullable=False)
    participating_team_ids_json = Column(Text, nullable=False, default="[]")
    request_fingerprint = Column(String(64), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now(), index=True)


class DraftTransactionAsset(Base):
    __tablename__ = "draft_transaction_assets"
    __table_args__ = (UniqueConstraint("transaction_id", "asset_type", "asset_ref", name="uq_draft_transaction_asset"),)

    id = Column(Integer, primary_key=True, index=True)
    transaction_id = Column(Integer, ForeignKey("draft_transactions.id", ondelete="CASCADE"), nullable=False, index=True)
    asset_type = Column(String(20), nullable=False)
    asset_ref = Column(String(120), nullable=False)
    previous_team_id = Column(Integer, ForeignKey("teams.id"), nullable=False)
    new_team_id = Column(Integer, ForeignKey("teams.id"), nullable=False)
    asset_metadata_json = Column(Text, nullable=False, default="{}")


class LBHTPromotion(Base):
    __tablename__ = "lbht_promotions"

    id = Column(Integer, primary_key=True, index=True)
    headline = Column(String(180), nullable=False)
    detail = Column(Text, nullable=False, default="")
    content_type = Column(String(20), nullable=False, default="LBHT")
    sponsor_name = Column(String(160), nullable=True)
    logo_url = Column(String(2048), nullable=True)
    destination_url = Column(String(2048), nullable=True)
    starts_at = Column(DateTime(timezone=True), nullable=True)
    ends_at = Column(DateTime(timezone=True), nullable=True)
    rotation_weight = Column(Integer, nullable=False, default=1)
    paused = Column(Boolean, nullable=False, default=False)
    placement_draft_wire = Column(Boolean, nullable=False, default=True)
    placement_live_wire = Column(Boolean, nullable=False, default=False)
    status = Column(String(20), nullable=False, default="DRAFT", index=True)
    created_by = Column(String(36), nullable=False)
    updated_by = Column(String(36), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now())


class ScoutingContributorOrganization(Base):
    __tablename__ = "scouting_contributor_organizations"

    id = Column(Integer, primary_key=True, index=True)
    display_name = Column(String(160), nullable=False, unique=True)
    biography = Column(Text, nullable=False, default="")
    logo_url = Column(String(2048), nullable=True)
    website_url = Column(String(2048), nullable=True)
    social_links_json = Column(Text, nullable=False, default="[]")
    status = Column(String(20), nullable=False, default="ACTIVE", index=True)
    created_by = Column(String(36), nullable=False)
    updated_by = Column(String(36), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now())


class ScoutingContributor(Base):
    __tablename__ = "scouting_contributors"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("scouting_contributor_organizations.id"), nullable=False, index=True)
    display_name = Column(String(160), nullable=False)
    biography = Column(Text, nullable=False, default="")
    # BETA-06F-E: LBHT account designated as this contributor. Added by migration
    # f1a7c3d9e2b4 (not yet applied). Deferred so existing queries do not select it
    # and keep working until the migration is activated.
    account_user_id = deferred(Column(String(36), nullable=True, unique=True, index=True))
    avatar_url = Column(String(2048), nullable=True)
    website_url = Column(String(2048), nullable=True)
    social_links_json = Column(Text, nullable=False, default="[]")
    status = Column(String(20), nullable=False, default="ACTIVE", index=True)
    created_by = Column(String(36), nullable=False)
    updated_by = Column(String(36), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now())


class ContributorScoutingReport(Base):
    __tablename__ = "contributor_scouting_reports"

    id = Column(Integer, primary_key=True, index=True)
    application_prospect_ref = Column(String(220), nullable=False, index=True)
    organization_id = Column(Integer, ForeignKey("scouting_contributor_organizations.id"), nullable=False, index=True)
    contributor_id = Column(Integer, ForeignKey("scouting_contributors.id"), nullable=False, index=True)
    title = Column(String(220), nullable=False)
    report_type = Column(String(32), nullable=False, default="FULL_REPORT")
    sections_json = Column(Text, nullable=False, default="{}")
    grade_value = Column(String(40), nullable=True)
    grade_scale = Column(String(120), nullable=True)
    observation_date = Column(DateTime(timezone=True), nullable=True)
    film_context = Column(Text, nullable=False, default="")
    references_json = Column(Text, nullable=False, default="[]")
    video_url = Column(String(2048), nullable=True)
    publication_permission = Column(Boolean, nullable=False, default=False)
    featured = Column(Boolean, nullable=False, default=False)
    status = Column(String(20), nullable=False, default="DRAFT", index=True)
    revision_number = Column(Integer, nullable=False, default=1)
    created_by = Column(String(36), nullable=False)
    updated_by = Column(String(36), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now())


class ContributorScoutingReportRevision(Base):
    __tablename__ = "contributor_scouting_report_revisions"

    id = Column(Integer, primary_key=True, index=True)
    report_id = Column(Integer, ForeignKey("contributor_scouting_reports.id"), nullable=False, index=True)
    revision_number = Column(Integer, nullable=False)
    snapshot_json = Column(Text, nullable=False)
    change_summary = Column(String(500), nullable=False, default="")
    actor_user_id = Column(String(36), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())


class ContributorEvidenceSubmission(Base):
    __tablename__ = "contributor_evidence_submissions"

    id = Column(Integer, primary_key=True, index=True)
    report_id = Column(Integer, ForeignKey("contributor_scouting_reports.id"), nullable=False, index=True)
    application_prospect_ref = Column(String(220), nullable=False, index=True)
    contributor_id = Column(Integer, ForeignKey("scouting_contributors.id"), nullable=False)
    publisher_independence_key = Column(String(220), nullable=False)
    trait_context = Column(String(160), nullable=True)
    position_context = Column(String(32), nullable=True)
    observation_json = Column(Text, nullable=False)
    evidence_state = Column(String(32), nullable=False, default="SUBMITTED_EDITORIAL_ONLY", index=True)
    evaluation_authorized = Column(Boolean, nullable=False, default=False)
    withdrawn_at = Column(DateTime(timezone=True), nullable=True)
    created_by = Column(String(36), nullable=False)
    updated_by = Column(String(36), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now())


class ContributorScoutingAudit(Base):
    __tablename__ = "contributor_scouting_audit"

    id = Column(Integer, primary_key=True, index=True)
    entity_type = Column(String(40), nullable=False, index=True)
    entity_id = Column(Integer, nullable=False, index=True)
    action = Column(String(40), nullable=False)
    actor_user_id = Column(String(36), nullable=False)
    details_json = Column(Text, nullable=False, default="{}")
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now(), index=True)


# Define ORM model for UserControlledTeam
class UserControlledTeam(Base):
    __tablename__ = "user_controlled_teams"

    id = Column(Integer, primary_key=True, index=True)

    mock_draft_id = Column(Integer, ForeignKey("mock_drafts.id"), nullable=False)
    team_id = Column(Integer, ForeignKey("teams.id"), nullable=False)


# BETA-13 server-side delivery: read-only MDS projection of FIE canonical prospect statistical facts.
# The FIE remains canonical: every row carries the FIE record id, contract version and content hash it was
# materialized from. Rows hold acquired provider data (CollegeFootballData) for per-prospect display to
# authenticated members only; the table is protected from the Supabase Data API (RLS, no grants).
class FieProspectFactProjection(Base):
    __tablename__ = "fie_prospect_fact_projections"

    application_prospect_ref = Column(String(160), primary_key=True)
    fie_record_id = Column(String(200), nullable=False)
    fie_contract = Column(String(80), nullable=False)
    fie_contract_version = Column(String(20), nullable=False)
    content_hash = Column(String(64), nullable=False)
    payload_json = Column(Text, nullable=False)
    attribution = Column(String(120), nullable=False)
    publication_scope = Column(String(60), nullable=False)
    observed_through = Column(DateTime(timezone=True), nullable=True)
    materialized_at = Column(DateTime(timezone=True), nullable=False)
    updated_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
