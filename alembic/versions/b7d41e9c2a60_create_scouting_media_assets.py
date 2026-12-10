"""Create scouting_media_assets (maintenance RC: contributor logo and analyst photo uploads).
Revision: b7d41e9c2a60; down: e3a9c5d7f1b8.

Additive and reversible: one new table. No existing table, column or constraint changes.
Images are stored re-encoded (WebP, no metadata) and are served only while an ACTIVE
organization or analyst references them (backend/apps/contributor_media.py).
On Supabase, in the SAME transaction, row-level security is enabled (no policies) and every
privilege is revoked from the Data API roles, then verified; the upgrade rolls back otherwise.
NOT APPLIED. Applying requires owner authorization and adding b7d41e9c2a60 to
draft_capital_materializer.AUTHORIZED_REVISIONS in the same authorized step.
"""
import logging

import sqlalchemy as sa
from alembic import op

revision = "b7d41e9c2a60"
down_revision = "e3a9c5d7f1b8"
branch_labels = None
depends_on = None

log = logging.getLogger("alembic.runtime.migration")
TABLE = "scouting_media_assets"
DATA_API_ROLES = ("anon", "authenticated")


class MediaProtectionFailed(RuntimeError):
    """The media table could not be proven unreachable by the Data API roles (the upgrade rolls back)."""


def upgrade():
    op.create_table(
        TABLE,
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("kind", sa.String(16), nullable=False),
        sa.Column("entity_type", sa.String(20), nullable=False, index=True),
        sa.Column("entity_id", sa.Integer(), nullable=False, index=True),
        sa.Column("content_type", sa.String(40), nullable=False, server_default="image/webp"),
        sa.Column("data", sa.LargeBinary(), nullable=False),
        sa.Column("sha256", sa.String(64), nullable=False),
        sa.Column("width", sa.Integer(), nullable=False),
        sa.Column("height", sa.Integer(), nullable=False),
        sa.Column("byte_size", sa.Integer(), nullable=False),
        sa.Column("created_by", sa.String(36), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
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
        raise MediaProtectionFailed(f"{TABLE} is reachable by a Data API role")


def downgrade():
    op.drop_table(TABLE)
