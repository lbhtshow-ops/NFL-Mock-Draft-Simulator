"""add durable draft transaction history and ownership baselines

Revision ID: a91c7e4d2b10
Revises: f8d2c9a71b44
"""
from alembic import op
import sqlalchemy as sa

revision = "a91c7e4d2b10"
down_revision = "f8d2c9a71b44"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "draft_ownership_baselines",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("mock_draft_id", sa.Integer(), nullable=False),
        sa.Column("asset_type", sa.String(length=20), nullable=False),
        sa.Column("asset_ref", sa.String(length=120), nullable=False),
        sa.Column("baseline_team_id", sa.Integer(), nullable=False),
        sa.Column("baseline_selection_status", sa.String(length=40), nullable=True),
        sa.Column("baseline_metadata_json", sa.Text(), nullable=False, server_default="{}"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("asset_type IN ('SELECTION','CAPITAL')", name="ck_draft_baseline_asset_type"),
        sa.ForeignKeyConstraint(["mock_draft_id"], ["mock_drafts.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["baseline_team_id"], ["teams.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("mock_draft_id", "asset_type", "asset_ref", name="uq_draft_baseline_session_asset"),
    )
    op.create_index("ix_draft_ownership_baselines_mock_draft_id", "draft_ownership_baselines", ["mock_draft_id"])

    op.create_table(
        "draft_transactions",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("transaction_uid", sa.String(length=80), nullable=False),
        sa.Column("mock_draft_id", sa.Integer(), nullable=False),
        sa.Column("transaction_type", sa.String(length=24), nullable=False),
        sa.Column("initiator_type", sa.String(length=32), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("participating_team_ids_json", sa.Text(), nullable=False, server_default="[]"),
        sa.Column("request_fingerprint", sa.String(length=64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("transaction_type IN ('TRADE','RESTART')", name="ck_draft_transaction_type"),
        sa.CheckConstraint("status = 'CONFIRMED'", name="ck_draft_transaction_status"),
        sa.ForeignKeyConstraint(["mock_draft_id"], ["mock_drafts.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("mock_draft_id", "transaction_uid", name="uq_draft_transaction_session_uid"),
    )
    op.create_index("ix_draft_transactions_mock_draft_id", "draft_transactions", ["mock_draft_id"])
    op.create_index("ix_draft_transactions_created_at", "draft_transactions", ["created_at"])

    op.create_table(
        "draft_transaction_assets",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("transaction_id", sa.Integer(), nullable=False),
        sa.Column("asset_type", sa.String(length=20), nullable=False),
        sa.Column("asset_ref", sa.String(length=120), nullable=False),
        sa.Column("previous_team_id", sa.Integer(), nullable=False),
        sa.Column("new_team_id", sa.Integer(), nullable=False),
        sa.Column("asset_metadata_json", sa.Text(), nullable=False, server_default="{}"),
        sa.CheckConstraint("asset_type IN ('SELECTION','CAPITAL')", name="ck_draft_transaction_asset_type"),
        sa.ForeignKeyConstraint(["transaction_id"], ["draft_transactions.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["previous_team_id"], ["teams.id"]),
        sa.ForeignKeyConstraint(["new_team_id"], ["teams.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("transaction_id", "asset_type", "asset_ref", name="uq_draft_transaction_asset"),
    )
    op.create_index("ix_draft_transaction_assets_transaction_id", "draft_transaction_assets", ["transaction_id"])


def downgrade():
    op.drop_index("ix_draft_transaction_assets_transaction_id", table_name="draft_transaction_assets")
    op.drop_table("draft_transaction_assets")
    op.drop_index("ix_draft_transactions_created_at", table_name="draft_transactions")
    op.drop_index("ix_draft_transactions_mock_draft_id", table_name="draft_transactions")
    op.drop_table("draft_transactions")
    op.drop_index("ix_draft_ownership_baselines_mock_draft_id", table_name="draft_ownership_baselines")
    op.drop_table("draft_ownership_baselines")
