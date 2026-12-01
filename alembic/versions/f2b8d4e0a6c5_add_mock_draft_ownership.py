"""Add immutable saved-draft ownership. Revision: f2b8d4e0a6c5; down: f1a7c3d9e2b4.

BETA-09B.1 production-schema compatibility
------------------------------------------
The production database (Alembic 20260807_4g) was found to already contain
``mock_drafts.owner_user_id`` (uuid, nullable, no default, commented as the verified
LBHT Supabase Auth UUID) and the btree index ``ix_mock_drafts_owner_user_id``. Both
were added outside Alembic. This migration therefore inspects the live schema:

* an existing ownership column is kept only after its definition is verified
  (type uuid or varchar(36), nullable, no default, and every stored value a
  well-formed UUID); anything else fails closed. It is never altered or rewritten;
* an existing index of that name is kept only if it is a plain, non-unique btree
  index on exactly ``mock_drafts(owner_user_id)``; anything else fails closed;
* absent objects are created exactly as before (a created column carries a marker
  comment, so a downgrade can tell it apart from a pre-existing one);
* ``draft_result_shares`` must not already exist; if it does, the migration fails closed.

Downgrade never destroys ownership data: the ownership column and its index are
dropped only when this migration created them (marker comment) and no draft has an
owner; otherwise they are kept.
"""
import logging
import re

import sqlalchemy as sa
from alembic import op

revision = "f2b8d4e0a6c5"
down_revision = "f1a7c3d9e2b4"
branch_labels = None
depends_on = None

log = logging.getLogger("alembic.runtime.migration")
CREATED_MARKER = "lbht-alembic:f2b8d4e0a6c5:created"
COMPATIBLE_OWNER_TYPES = {"uuid", "character varying(36)"}
UUID_PATTERN = r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"


class IncompatibleExistingSchema(RuntimeError):
    """Raised when a pre-existing object cannot be verified as compatible (fail closed)."""


def _owner_column(bind):
    return bind.execute(sa.text(
        """
        SELECT format_type(a.atttypid, a.atttypmod) AS column_type, a.attnotnull AS not_null,
               pg_get_expr(d.adbin, d.adrelid) AS default_expr,
               col_description(c.oid, a.attnum) AS column_comment
        FROM pg_attribute a
        JOIN pg_class c ON c.oid = a.attrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
        LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
        WHERE n.nspname = current_schema() AND c.relname = 'mock_drafts'
          AND a.attname = 'owner_user_id' AND a.attnum > 0 AND NOT a.attisdropped
        """
    )).mappings().first()


def _owner_index(bind):
    return bind.execute(sa.text(
        """
        SELECT t.relname AS table_name, am.amname AS method, i.indisunique AS is_unique,
               i.indisprimary AS is_primary, (i.indpred IS NULL AND i.indexprs IS NULL) AS is_plain,
               ARRAY(SELECT att.attname FROM unnest(i.indkey) WITH ORDINALITY AS k(attnum, ord)
                     JOIN pg_attribute att ON att.attrelid = i.indrelid AND att.attnum = k.attnum
                     ORDER BY k.ord) AS columns
        FROM pg_class ic
        JOIN pg_index i ON i.indexrelid = ic.oid
        JOIN pg_class t ON t.oid = i.indrelid
        JOIN pg_am am ON am.oid = ic.relam
        JOIN pg_namespace n ON n.oid = ic.relnamespace
        WHERE n.nspname = current_schema() AND ic.relname = 'ix_mock_drafts_owner_user_id'
        """
    )).mappings().first()


def _table_exists(bind, name):
    return bind.execute(sa.text("SELECT to_regclass(quote_ident(current_schema()) || '.' || quote_ident(:name)) IS NOT NULL"), {"name": name}).scalar()


def _verify_existing_owner_column(bind, column):
    problems = []
    if column["column_type"] not in COMPATIBLE_OWNER_TYPES:
        problems.append(f"type is {column['column_type']} (expected uuid or character varying(36))")
    if column["not_null"]:
        problems.append("column is NOT NULL (legacy drafts must remain unowned)")
    if column["default_expr"] is not None:
        problems.append("column has a default (ownership must never be assigned implicitly)")
    if column["column_type"] == "character varying(36)":
        invalid = bind.execute(sa.text(
            "SELECT count(*) FROM mock_drafts WHERE owner_user_id IS NOT NULL AND owner_user_id !~ :pattern"
        ), {"pattern": UUID_PATTERN}).scalar()
        if invalid:
            problems.append(f"{invalid} stored value(s) are not canonical lowercase UUIDs")
    if problems:
        raise IncompatibleExistingSchema(
            "Existing mock_drafts.owner_user_id is not compatible; nothing was changed: " + "; ".join(problems)
        )


def _verify_existing_owner_index(index):
    if not (index["table_name"] == "mock_drafts" and index["method"] == "btree" and not index["is_unique"]
            and not index["is_primary"] and index["is_plain"] and list(index["columns"]) == ["owner_user_id"]):
        raise IncompatibleExistingSchema(
            "Existing index ix_mock_drafts_owner_user_id is not a plain non-unique btree index on "
            f"mock_drafts(owner_user_id) (found table={index['table_name']}, method={index['method']}, "
            f"unique={index['is_unique']}, columns={list(index['columns'])}); nothing was changed."
        )


def upgrade():
    bind = op.get_bind()

    column = _owner_column(bind)
    if column is None:
        op.add_column("mock_drafts", sa.Column("owner_user_id", sa.String(36), nullable=True, comment=CREATED_MARKER))
    else:
        _verify_existing_owner_column(bind, column)
        owned = bind.execute(sa.text("SELECT count(*) FROM mock_drafts WHERE owner_user_id IS NOT NULL")).scalar()
        log.info("Pre-existing mock_drafts.owner_user_id verified compatible (%s, nullable, no default, %s owned draft(s)); kept unchanged.", column["column_type"], owned)

    index = _owner_index(bind)
    if index is None:
        op.create_index("ix_mock_drafts_owner_user_id", "mock_drafts", ["owner_user_id"], unique=False)
    else:
        _verify_existing_owner_index(index)
        log.info("Pre-existing index ix_mock_drafts_owner_user_id verified compatible; kept unchanged.")

    if _table_exists(bind, "draft_result_shares"):
        raise IncompatibleExistingSchema("Table draft_result_shares already exists outside this migration; nothing was changed.")
    op.create_table(
        "draft_result_shares",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("mock_draft_id", sa.Integer(), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("created_by", sa.String(length=36), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["mock_draft_id"], ["mock_drafts.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("token_hash", name="uq_draft_result_share_token_hash"),
    )
    op.create_index("ix_draft_result_shares_mock_draft_id", "draft_result_shares", ["mock_draft_id"], unique=False)


def downgrade():
    bind = op.get_bind()
    op.drop_index("ix_draft_result_shares_mock_draft_id", table_name="draft_result_shares")
    op.drop_table("draft_result_shares")
    column = _owner_column(bind)
    if column is None:
        return
    owned = bind.execute(sa.text("SELECT count(*) FROM mock_drafts WHERE owner_user_id IS NOT NULL")).scalar()
    if column["column_comment"] == CREATED_MARKER and not owned:
        if _owner_index(bind) is not None:
            op.drop_index("ix_mock_drafts_owner_user_id", table_name="mock_drafts")
        op.drop_column("mock_drafts", "owner_user_id")
    else:
        log.warning("Keeping mock_drafts.owner_user_id and its index: %s.",
                    "it holds ownership for %s draft(s)" % owned if owned else "it was not created by this migration")
