"""Create fie_prospect_fact_projections (BETA-13 server-side prospect statistics). Revision: c6e8a0b2d4f6; down: b13e5a7c9d21.

Additive only: one new table, no change to any existing table or row.

The table is a read-only MDS delivery projection of FIE canonical prospect statistical records (the FIE stays
canonical; each row names the FIE record id, contract version and content hash). It holds acquired provider data
that may be displayed per prospect to authenticated members but must never be reachable in bulk. On Supabase,
default privileges would expose a new public table to the Data API roles, so in the SAME transaction this
revision enables row-level security (no policies) and revokes every privilege from ``anon`` and ``authenticated``,
then verifies nothing is reachable. It fails closed (the whole upgrade rolls back) if protection cannot be proven.
The backend connects as the owner, which RLS that is enabled but not forced never restricts.

On PostgreSQL without the Data API roles (local and rehearsal databases) only the table is created.
Downgrade drops the table (the delivery endpoint then reports the facts as unavailable).
"""
import logging

import sqlalchemy as sa
from alembic import op

revision = "c6e8a0b2d4f6"
down_revision = "b13e5a7c9d21"
branch_labels = None
depends_on = None

log = logging.getLogger("alembic.runtime.migration")
TABLE = "fie_prospect_fact_projections"
DATA_API_ROLES = ("anon", "authenticated")


class FactProjectionProtectionFailed(RuntimeError):
    """The projection table could not be proven unreachable by the Data API roles (the upgrade rolls back)."""


def upgrade():
    op.create_table(
        TABLE,
        sa.Column("application_prospect_ref", sa.String(160), primary_key=True),
        sa.Column("fie_record_id", sa.String(200), nullable=False),
        sa.Column("fie_contract", sa.String(80), nullable=False),
        sa.Column("fie_contract_version", sa.String(20), nullable=False),
        sa.Column("content_hash", sa.String(64), nullable=False),
        sa.Column("payload_json", sa.Text(), nullable=False),
        sa.Column("attribution", sa.String(120), nullable=False),
        sa.Column("publication_scope", sa.String(60), nullable=False),
        sa.Column("observed_through", sa.DateTime(timezone=True), nullable=True),
        sa.Column("materialized_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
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
    leaked = bind.execute(sa.text(
        """
        SELECT count(*) FROM pg_class c, unnest(CAST(:r AS text[])) AS role
        WHERE c.relnamespace = to_regnamespace(current_schema()) AND c.relname = :t
          AND (NOT c.relrowsecurity OR c.relforcerowsecurity OR has_table_privilege(role, c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'))
        """
    ), {"r": roles, "t": TABLE}).scalar()
    if leaked:
        raise FactProjectionProtectionFailed(f"{TABLE} is still reachable by {roles} (or RLS is forced). Nothing was changed.")
    log.info("%s created and protected from the Data API roles %s.", TABLE, roles)


def downgrade():
    op.drop_table(TABLE)
