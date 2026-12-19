"""V25.7 server-authoritative grading: durable inputs, job queue, provenance. Revision: c4e6a8f0b2d7; down: b7d41e9c2a60.

Additive (docs/v257/V25_7_FINAL_DESIGN.md section 4). Existing rows keep their values:
- mock_drafts.completed_at (nullable; set by the server only, in the transaction that saves the final pick).
- evaluation_activations: one row per activation, written only by the owner's activation step, never by a deploy.
- evaluation_inventory_sets: the player inventory used for board ranks, gzip-compressed, keyed by SHA-256, insert-only.
- evaluation_capture_requests: completed drafts waiting for the worker to capture them (the final pick's request only
  writes this small row; the grader is fixed here, at completion).
- draft_evaluation_inputs: the draft as captured at completion (gzip JSON) plus the durable grading job columns.
- draft_evaluation_snapshots gains provenance, methodology_version, evaluator_sha256, inputs_id, team_context_version.
  Existing rows are browser-made grades, so provenance defaults to MEMBER_BROWSER_ORIGINAL and methodology_version is
  copied from evaluation_version. The single uniqueness rule (draft, selections, trades) becomes one partial unique
  index per provenance, so a server grade and a member's browser grade for the same draft can both be kept.

Release order: the migration runs while the V25.6 backend is still live, and that backend saves browser grades without
methodology_version. On PostgreSQL a BEFORE INSERT trigger fills a missing methodology_version from the row's own
evaluation_version, so those saves keep working until the V25.7 backend (which always sets it) is live. Harmless after.

On Supabase the new tables get row-level security with no policies and no Data API privileges, verified in the
same transaction (as in e3a9c5d7f1b8); otherwise the upgrade rolls back.

Downgrade drops the new tables, columns and indexes and restores the old uniqueness rule. It refuses (changing nothing)
while any server-made or current-model grade exists, because the old rule cannot hold them and deleting grades must be
an explicit owner decision, not a side effect of a rollback.
"""
import logging

import sqlalchemy as sa
from alembic import op

revision = "c4e6a8f0b2d7"
down_revision = "b7d41e9c2a60"
branch_labels = None
depends_on = None

log = logging.getLogger("alembic.runtime.migration")
SNAPSHOTS = "draft_evaluation_snapshots"
FILL_FUNCTION = "lbht_fill_snapshot_methodology_version"
FILL_TRIGGER = "trg_draft_evaluation_snapshots_methodology_version"
NEW_TABLES = ("evaluation_activations", "evaluation_inventory_sets", "evaluation_capture_requests", "draft_evaluation_inputs")
SEQUENCES = ("evaluation_activations_id_seq", "evaluation_capture_requests_id_seq", "draft_evaluation_inputs_id_seq")
CAPTURE_STATES = ("PENDING", "DONE", "SUPERSEDED", "FAILED")
DATA_API_ROLES = ("anon", "authenticated")
PROVENANCES = ("SERVER_VERIFIED", "MEMBER_BROWSER_ORIGINAL", "CURRENT_MODEL_REQUEST")
JOB_KINDS = ("ORIGINAL", "CURRENT_MODEL_REQUEST")
JOB_STATES = ("PENDING", "RUNNING", "READY", "FAILED")


class ServerGradingProtectionFailed(RuntimeError):
    """A new table could not be proven unreachable by the Data API roles (the upgrade rolls back)."""


class ServerGradingDowngradeRefused(RuntimeError):
    """Server-made grades exist; the downgrade would have to delete them."""


def _in(column, values):
    return f"{column} IN ({', '.join(repr(v) for v in values)})"


def upgrade():
    op.add_column("mock_drafts", sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True))

    op.create_table(
        "evaluation_activations",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(40), nullable=False, unique=True),
        sa.Column("activated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("activated_by", sa.String(80), nullable=False),
    )
    op.create_table(
        "evaluation_inventory_sets",
        sa.Column("sha256", sa.String(64), primary_key=True),
        sa.Column("rows_gzip", sa.LargeBinary(), nullable=False),
        sa.Column("row_count", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("sha256 ~ '^[0-9a-f]{64}$'", name="ck_evaluation_inventory_sets_sha256"),
    )
    op.create_table(
        "evaluation_capture_requests",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("mock_draft_id", sa.Integer(), sa.ForeignKey("mock_drafts.id", ondelete="CASCADE"), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("methodology_version", sa.String(80), nullable=False),
        sa.Column("evaluator_sha256", sa.String(64), nullable=False),
        sa.Column("team_context_version", sa.String(80), nullable=False),
        sa.Column("state", sa.String(12), nullable=False, server_default="PENDING"),
        sa.Column("attempts", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("next_attempt_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("requested_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("finished_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_error_code", sa.String(60), nullable=True),
        sa.UniqueConstraint("mock_draft_id", "completed_at", name="uq_evaluation_capture_requests_completion"),
        sa.CheckConstraint(_in("state", CAPTURE_STATES), name="ck_evaluation_capture_requests_state"),
        sa.CheckConstraint("attempts >= 0", name="ck_evaluation_capture_requests_attempts"),
    )
    op.create_index("ix_evaluation_capture_requests_queue", "evaluation_capture_requests", ["state", "next_attempt_at"])
    op.create_table(
        "draft_evaluation_inputs",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("mock_draft_id", sa.Integer(), sa.ForeignKey("mock_drafts.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("identity_sha256", sa.String(64), nullable=False),
        sa.Column("selection_fingerprint_sha256", sa.String(64), nullable=False),
        sa.Column("trade_inputs_sha256", sa.String(64), nullable=False),
        sa.Column("job_kind", sa.String(24), nullable=False),
        sa.Column("methodology_version", sa.String(80), nullable=False),
        sa.Column("record_gzip", sa.LargeBinary(), nullable=False),
        sa.Column("record_sha256", sa.String(64), nullable=False),
        sa.Column("inventory_sha256", sa.String(64), sa.ForeignKey("evaluation_inventory_sets.sha256"), nullable=False),
        sa.Column("evaluator_sha256", sa.String(64), nullable=False),
        sa.Column("team_context_version", sa.String(80), nullable=False),
        sa.Column("captured_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("job_state", sa.String(12), nullable=False, server_default="PENDING"),
        sa.Column("attempts", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("next_attempt_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("lease_owner", sa.String(80), nullable=True),
        sa.Column("lease_expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_error_code", sa.String(60), nullable=True),
        sa.Column("finished_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("mock_draft_id", "identity_sha256", "job_kind", "methodology_version", name="uq_draft_evaluation_inputs_job"),
        sa.CheckConstraint(_in("job_kind", JOB_KINDS), name="ck_draft_evaluation_inputs_job_kind"),
        sa.CheckConstraint(_in("job_state", JOB_STATES), name="ck_draft_evaluation_inputs_job_state"),
        sa.CheckConstraint("attempts >= 0", name="ck_draft_evaluation_inputs_attempts"),
    )
    op.create_index("ix_draft_evaluation_inputs_queue", "draft_evaluation_inputs", ["job_state", "next_attempt_at"])

    op.add_column(SNAPSHOTS, sa.Column("provenance", sa.String(32), nullable=False, server_default="MEMBER_BROWSER_ORIGINAL"))
    op.add_column(SNAPSHOTS, sa.Column("methodology_version", sa.String(80), nullable=True))
    op.add_column(SNAPSHOTS, sa.Column("evaluator_sha256", sa.String(64), nullable=True))
    op.add_column(SNAPSHOTS, sa.Column("inputs_id", sa.Integer(), sa.ForeignKey("draft_evaluation_inputs.id", ondelete="SET NULL"), nullable=True))
    op.add_column(SNAPSHOTS, sa.Column("team_context_version", sa.String(80), nullable=True))
    op.execute(f"UPDATE {SNAPSHOTS} SET methodology_version = evaluation_version WHERE methodology_version IS NULL")
    op.alter_column(SNAPSHOTS, "methodology_version", nullable=False)
    op.create_check_constraint("ck_draft_evaluation_snapshots_provenance", SNAPSHOTS, _in("provenance", PROVENANCES))
    op.create_check_constraint(
        "ck_draft_evaluation_snapshots_server_inputs", SNAPSHOTS,
        "provenance = 'MEMBER_BROWSER_ORIGINAL' OR (inputs_id IS NOT NULL AND evaluator_sha256 IS NOT NULL)",
    )
    op.drop_constraint("uq_draft_evaluation_snapshot_inputs", SNAPSHOTS, type_="unique")
    identity = ["mock_draft_id", "selection_fingerprint_sha256", "trade_inputs_sha256"]
    for provenance, extra in (("SERVER_VERIFIED", []), ("MEMBER_BROWSER_ORIGINAL", []), ("CURRENT_MODEL_REQUEST", ["methodology_version"])):
        op.create_index(
            f"uq_draft_evaluation_snapshots_{provenance.lower()}", SNAPSHOTS, identity + extra, unique=True,
            postgresql_where=sa.text(f"provenance = '{provenance}'"), sqlite_where=sa.text(f"provenance = '{provenance}'"),
        )

    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return
    op.execute(f"""
        CREATE FUNCTION {FILL_FUNCTION}() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
        BEGIN
          NEW.methodology_version := COALESCE(NEW.methodology_version, NEW.evaluation_version);
          RETURN NEW;
        END $$
    """)
    op.execute(f"REVOKE ALL ON FUNCTION {FILL_FUNCTION}() FROM PUBLIC")
    op.execute(f"CREATE TRIGGER {FILL_TRIGGER} BEFORE INSERT ON {SNAPSHOTS} FOR EACH ROW EXECUTE FUNCTION {FILL_FUNCTION}()")
    roles = [r for (r,) in bind.execute(sa.text("SELECT rolname FROM pg_roles WHERE rolname::text = ANY(CAST(:r AS text[])) ORDER BY 1"), {"r": list(DATA_API_ROLES)})]
    if not roles:
        log.info("No Supabase Data API roles here; the V25.7 tables need no Data API protection.")
        return
    quoted = ", ".join(bind.execute(sa.text("SELECT quote_ident(:n)"), {"n": r}).scalar() for r in roles)
    for table in NEW_TABLES:
        op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
        op.execute(f"REVOKE ALL ON TABLE {table} FROM {quoted}")
    for sequence in SEQUENCES:
        op.execute(f"REVOKE ALL ON SEQUENCE {sequence} FROM {quoted}")
    leaked = bind.execute(sa.text(
        """
        SELECT count(*) FROM pg_class c, unnest(CAST(:r AS text[])) AS role
        WHERE c.relnamespace = to_regnamespace(current_schema()) AND (
          (c.relname = ANY(CAST(:t AS text[])) AND (NOT c.relrowsecurity OR c.relforcerowsecurity
             OR has_table_privilege(role, c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')))
          OR (c.relkind = 'S' AND c.relname = ANY(CAST(:s AS text[])) AND has_sequence_privilege(role, c.oid, 'USAGE,SELECT,UPDATE')))
        """
    ), {"r": roles, "t": list(NEW_TABLES), "s": list(SEQUENCES)}).scalar()
    if leaked:
        raise ServerGradingProtectionFailed(f"V25.7 tables are still reachable by {roles} (or RLS is forced). Nothing was changed.")
    log.info("V25.7 server grading tables created and protected from the Data API roles %s.", roles)


def downgrade():
    bind = op.get_bind()
    server_made = bind.execute(sa.text(f"SELECT count(*) FROM {SNAPSHOTS} WHERE provenance <> 'MEMBER_BROWSER_ORIGINAL'")).scalar()
    if server_made:
        raise ServerGradingDowngradeRefused(
            f"{server_made} server-made or current-model grades exist. Downgrading would delete them; nothing was changed."
        )
    if bind.dialect.name == "postgresql":
        op.execute(f"DROP TRIGGER IF EXISTS {FILL_TRIGGER} ON {SNAPSHOTS}")
        op.execute(f"DROP FUNCTION IF EXISTS {FILL_FUNCTION}()")
    for provenance in PROVENANCES:
        op.drop_index(f"uq_draft_evaluation_snapshots_{provenance.lower()}", table_name=SNAPSHOTS)
    op.create_unique_constraint("uq_draft_evaluation_snapshot_inputs", SNAPSHOTS, ["mock_draft_id", "selection_fingerprint_sha256", "trade_inputs_sha256"])
    op.drop_constraint("ck_draft_evaluation_snapshots_server_inputs", SNAPSHOTS, type_="check")
    op.drop_constraint("ck_draft_evaluation_snapshots_provenance", SNAPSHOTS, type_="check")
    for column in ("team_context_version", "inputs_id", "evaluator_sha256", "methodology_version", "provenance"):
        op.drop_column(SNAPSHOTS, column)
    op.drop_index("ix_draft_evaluation_inputs_queue", table_name="draft_evaluation_inputs")
    op.drop_table("draft_evaluation_inputs")
    op.drop_index("ix_evaluation_capture_requests_queue", table_name="evaluation_capture_requests")
    op.drop_table("evaluation_capture_requests")
    op.drop_table("evaluation_inventory_sets")
    op.drop_table("evaluation_activations")
    op.drop_column("mock_drafts", "completed_at")
