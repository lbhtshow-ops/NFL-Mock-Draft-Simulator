"""Create draft_evaluation_snapshots (V25.5 durable grade preservation). Revision: e3a9c5d7f1b8; down: c6e8a0b2d4f6.

Additive only: one new insert-only table, no change to any existing table or row.

A completed draft's evaluation (grade, categories, per-pick explanations) is stored the first time it is produced,
keyed by the draft's selection fingerprint and trade inputs. Later views on any device show that stored result, so a
completed grade never changes silently when the grading model is updated. A restart or a new trade changes the
fingerprint and therefore produces a new snapshot; earlier snapshots are kept as history.

On Supabase, in the SAME transaction this revision enables row-level security (no policies) and revokes every
privilege from ``anon`` and ``authenticated``, then verifies nothing is reachable; otherwise the upgrade rolls back.
On PostgreSQL without the Data API roles (local and rehearsal databases) only the table is created.

Sequencing note: FIE delivery migration d7f1b3c5e9a2 also names c6e8a0b2d4f6 as its parent. Whichever ships second
must be re-parented onto the other (a one-line down_revision change) so the chain keeps a single head.
Downgrade drops the table (grades then fall back to browser-local preservation).
"""
import logging

import sqlalchemy as sa
from alembic import op

revision = "e3a9c5d7f1b8"
down_revision = "c6e8a0b2d4f6"
branch_labels = None
depends_on = None

log = logging.getLogger("alembic.runtime.migration")
TABLE = "draft_evaluation_snapshots"
SEQUENCE = f"{TABLE}_id_seq"
DATA_API_ROLES = ("anon", "authenticated")


class EvaluationSnapshotProtectionFailed(RuntimeError):
    """The snapshot table could not be proven unreachable by the Data API roles (the upgrade rolls back)."""


def upgrade():
    op.create_table(
        TABLE,
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("mock_draft_id", sa.Integer(), sa.ForeignKey("mock_drafts.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("evaluation_version", sa.String(80), nullable=False),
        sa.Column("selection_fingerprint_sha256", sa.String(64), nullable=False),
        sa.Column("trade_inputs_sha256", sa.String(64), nullable=False),
        sa.Column("payload_json", sa.Text(), nullable=False),
        sa.Column("payload_sha256", sa.String(64), nullable=False),
        sa.Column("created_by", sa.String(80), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("mock_draft_id", "selection_fingerprint_sha256", "trade_inputs_sha256", name="uq_draft_evaluation_snapshot_inputs"),
    )
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return
    roles = [r for (r,) in bind.execute(sa.text("SELECT rolname FROM pg_roles WHERE rolname::text = ANY(CAST(:r AS text[])) ORDER BY 1"), {"r": list(DATA_API_ROLES)})]
    if not roles:
        log.info("No Supabase Data API roles here; %s needs no Data API protection.", TABLE)
        return
    quoted = ", ".join(bind.execute(sa.text("SELECT quote_ident(:n)"), {"n": r}).scalar() for r in roles)
    op.execute(f"ALTER TABLE {TABLE} ENABLE ROW LEVEL SECURITY")
    op.execute(f"REVOKE ALL ON TABLE {TABLE} FROM {quoted}")
    op.execute(f"REVOKE ALL ON SEQUENCE {SEQUENCE} FROM {quoted}")
    leaked = bind.execute(sa.text(
        """
        SELECT count(*) FROM pg_class c, unnest(CAST(:r AS text[])) AS role
        WHERE c.relnamespace = to_regnamespace(current_schema()) AND (
          (c.relname = :t AND (NOT c.relrowsecurity OR c.relforcerowsecurity OR has_table_privilege(role, c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')))
          OR (c.relkind = 'S' AND c.relname = :s AND has_sequence_privilege(role, c.oid, 'USAGE,SELECT,UPDATE')))
        """
    ), {"r": roles, "t": TABLE, "s": SEQUENCE}).scalar()
    if leaked:
        raise EvaluationSnapshotProtectionFailed(f"{TABLE} is still reachable by {roles} (or RLS is forced). Nothing was changed.")
    log.info("%s created and protected from the Data API roles %s.", TABLE, roles)


def downgrade():
    op.drop_table(TABLE)
