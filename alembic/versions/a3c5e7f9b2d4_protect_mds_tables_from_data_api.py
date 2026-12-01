"""Protect every MDS table from direct Supabase Data API access. Revision: a3c5e7f9b2d4; down: f2b8d4e0a6c5.

BETA-09B.1 atomic new-table security safeguard
-----------------------------------------------
On Supabase, default privileges give the Data API roles ``anon`` and ``authenticated`` full access to every table
created in schema ``public``. The release migrations create 12 MDS tables there. This migration runs in the SAME
Alembic transaction as those migrations (``alembic/env.py`` runs the whole upgrade inside one
``context.begin_transaction()``), so the new tables are never visible, let alone reachable, without protection:

* row-level security is enabled (with no policies) on all 19 MDS tables, and
* every privilege on those tables and their sequences is revoked from ``anon`` and ``authenticated``.

The MDS backend is unaffected: it connects as the tables' owner (or a role with BYPASSRLS), and RLS that is
enabled but not forced never restricts the owner. Nothing else is touched: no data, no other schema or table,
no default privileges. This is the same operation as LBHT_MDS_BETA09B1_DATA_API_HARDENING.sql (B1), applied
atomically with the release.

Fails closed (the WHOLE upgrade rolls back, nothing is changed) if an MDS table is missing, if the migrating role
neither owns an MDS table nor bypasses RLS, if RLS is forced on an MDS table, or if any MDS table or sequence is
still reachable by the Data API roles afterwards.

On PostgreSQL without the Supabase Data API roles (local development and rehearsal databases), there is nothing
to protect against and the migration changes nothing.

Downgrade deliberately does NOT restore Data API access: re-exposing the tables is never automatic.
"""
import logging

import sqlalchemy as sa
from alembic import op

revision = "a3c5e7f9b2d4"
down_revision = "f2b8d4e0a6c5"
branch_labels = None
depends_on = None

log = logging.getLogger("alembic.runtime.migration")
DATA_API_ROLES = ("anon", "authenticated")
MDS_TABLES = (
    "alembic_version", "mock_drafts", "mock_draft_picks", "players", "teams", "draft_picks", "user_controlled_teams",
    "draft_capital_assets", "draft_transactions", "draft_transaction_assets", "draft_ownership_baselines",
    "scouting_contributor_organizations", "scouting_contributors", "contributor_scouting_reports",
    "contributor_scouting_report_revisions", "contributor_evidence_submissions", "contributor_scouting_audit",
    "lbht_promotions", "draft_result_shares",
)


class DataApiProtectionFailed(RuntimeError):
    """Raised when the MDS tables cannot be protected safely (fail closed; the upgrade rolls back)."""


def _quote(bind, name):
    return bind.execute(sa.text("SELECT quote_ident(:n)"), {"n": name}).scalar()


def upgrade():
    bind = op.get_bind()
    roles = [r for (r,) in bind.execute(sa.text("SELECT rolname FROM pg_roles WHERE rolname::text = ANY(CAST(:r AS text[])) ORDER BY 1"), {"r": list(DATA_API_ROLES)})]
    if not roles:
        log.info("No Supabase Data API roles (anon, authenticated) in this database; MDS tables need no Data API protection here.")
        return

    rows = bind.execute(sa.text(
        """
        SELECT c.relname, (c.relowner = r.oid) AS owned, (r.rolbypassrls OR r.rolsuper) AS bypass, c.relforcerowsecurity AS forced
        FROM pg_class c
        JOIN pg_roles r ON r.rolname = current_user
        WHERE c.relnamespace = to_regnamespace(current_schema()) AND c.relkind IN ('r', 'p') AND c.relname::text = ANY(CAST(:t AS text[]))
        """
    ), {"t": list(MDS_TABLES)}).mappings().all()
    found = {row["relname"]: row for row in rows}
    missing = sorted(set(MDS_TABLES) - set(found))
    if missing:
        raise DataApiProtectionFailed(f"MDS tables missing; nothing was changed: {missing}")
    no_access = sorted(name for name, row in found.items() if not (row["owned"] or row["bypass"]))
    if no_access:
        raise DataApiProtectionFailed(f"The migrating role neither owns nor bypasses RLS on {no_access}; enabling RLS would cut the backend's access. Nothing was changed.")
    forced = sorted(name for name, row in found.items() if row["forced"])
    if forced:
        raise DataApiProtectionFailed(f"RLS is forced on {forced}; the owner would be restricted. Nothing was changed.")

    quoted_roles = ", ".join(_quote(bind, r) for r in roles)
    for table in MDS_TABLES:
        qt = _quote(bind, table)
        op.execute(f"ALTER TABLE {qt} ENABLE ROW LEVEL SECURITY")
        op.execute(f"REVOKE ALL ON TABLE {qt} FROM {quoted_roles}")
    sequences = [s for (s,) in bind.execute(sa.text(
        """
        SELECT DISTINCT seq.relname FROM pg_depend d
        JOIN pg_class seq ON seq.oid = d.objid AND seq.relkind = 'S'
        JOIN pg_class tbl ON tbl.oid = d.refobjid
        WHERE d.classid = 'pg_class'::regclass AND tbl.relnamespace = to_regnamespace(current_schema())
          AND tbl.relname::text = ANY(CAST(:t AS text[])) AND d.deptype IN ('a', 'i')
        ORDER BY 1
        """
    ), {"t": list(MDS_TABLES)})]
    for sequence in sequences:
        op.execute(f"REVOKE ALL ON SEQUENCE {_quote(bind, sequence)} FROM {quoted_roles}")

    leaked = bind.execute(sa.text(
        """
        SELECT count(*) FROM pg_class c, unnest(CAST(:r AS text[])) AS role
        WHERE c.relnamespace = to_regnamespace(current_schema()) AND (
              (c.relname::text = ANY(CAST(:t AS text[])) AND (NOT c.relrowsecurity OR has_table_privilege(role, c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')))
           OR (c.relkind = 'S' AND c.relname::text = ANY(CAST(:s AS text[])) AND has_sequence_privilege(role, c.oid, 'USAGE,SELECT,UPDATE')))
        """
    ), {"r": roles, "t": list(MDS_TABLES), "s": sequences}).scalar()
    if leaked:
        raise DataApiProtectionFailed(f"{leaked} MDS table/sequence grant(s) still reachable by {roles} after protection (e.g. a PUBLIC grant). Nothing was changed.")
    log.info("All %d MDS tables and %d sequences protected from the Data API roles %s.", len(MDS_TABLES), len(sequences), roles)


def downgrade():
    log.warning("Data API protection of the MDS tables is intentionally kept on downgrade (re-exposure is never automatic).")
