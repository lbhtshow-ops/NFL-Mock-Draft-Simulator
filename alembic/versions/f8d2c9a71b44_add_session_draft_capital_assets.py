"""add immutable session draft capital assets

Revision ID: f8d2c9a71b44
Revises: 20260807_4g
"""
from alembic import op
import sqlalchemy as sa

revision = "f8d2c9a71b44"
down_revision = "20260807_4g"
branch_labels = None
depends_on = None

def upgrade():
    op.create_table("draft_capital_assets",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("mock_draft_id", sa.Integer(), nullable=False),
        sa.Column("asset_uid", sa.String(length=120), nullable=False),
        sa.Column("draft_year", sa.Integer(), nullable=False),
        sa.Column("round", sa.Integer(), nullable=False),
        sa.Column("overall_pick", sa.Integer(), nullable=True),
        sa.Column("original_team_id", sa.Integer(), nullable=False),
        sa.Column("current_team_id", sa.Integer(), nullable=False),
        sa.Column("ownership_status", sa.String(length=40), nullable=False, server_default="ORIGINAL"),
        sa.Column("selection_status", sa.String(length=40), nullable=False, server_default="UNEXERCISED"),
        sa.Column("conditional_restriction", sa.Text(), nullable=True),
        sa.Column("source_refs_json", sa.Text(), nullable=False, server_default="[]"),
        sa.Column("compensatory", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("forfeited", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("baseline_snapshot_id", sa.String(length=160), nullable=False),
        sa.CheckConstraint("draft_year >= 2027", name="ck_draft_capital_year"),
        sa.CheckConstraint("round BETWEEN 1 AND 7", name="ck_draft_capital_round"),
        sa.CheckConstraint("overall_pick IS NULL OR overall_pick > 0", name="ck_draft_capital_overall_pick"),
        sa.ForeignKeyConstraint(["mock_draft_id"], ["mock_drafts.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["original_team_id"], ["teams.id"]),
        sa.ForeignKeyConstraint(["current_team_id"], ["teams.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("mock_draft_id", "asset_uid", name="uq_draft_capital_asset_session_uid"),
    )
    op.create_index("ix_draft_capital_assets_mock_draft_id", "draft_capital_assets", ["mock_draft_id"])
    op.create_index("ix_draft_capital_assets_current_team_id", "draft_capital_assets", ["current_team_id"])

def downgrade():
    op.drop_index("ix_draft_capital_assets_current_team_id", table_name="draft_capital_assets")
    op.drop_index("ix_draft_capital_assets_mock_draft_id", table_name="draft_capital_assets")
    op.drop_table("draft_capital_assets")
