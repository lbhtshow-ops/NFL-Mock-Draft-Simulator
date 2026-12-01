"""create persistent LBHT promotions

Revision ID: b82d41f0c321
Revises: a91c7e4d2b10
"""
from alembic import op
import sqlalchemy as sa

revision = "b82d41f0c321"
down_revision = "a91c7e4d2b10"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "lbht_promotions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("headline", sa.String(180), nullable=False),
        sa.Column("detail", sa.Text(), nullable=False, server_default=""),
        sa.Column("destination_url", sa.String(2048), nullable=True),
        sa.Column("placement_draft_wire", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("placement_live_wire", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("status", sa.String(20), nullable=False, server_default="DRAFT"),
        sa.Column("created_by", sa.String(36), nullable=False),
        sa.Column("updated_by", sa.String(36), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("status IN ('DRAFT','PUBLISHED','UNPUBLISHED','REMOVED')", name="ck_lbht_promotions_status"),
    )
    op.create_index("ix_lbht_promotions_status", "lbht_promotions", ["status"])


def downgrade():
    op.drop_index("ix_lbht_promotions_status", table_name="lbht_promotions")
    op.drop_table("lbht_promotions")
