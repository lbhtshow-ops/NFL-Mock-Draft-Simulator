"""extend existing promotions for explicitly authorized advertisements

Revision ID: d45a6f3b8c21
Revises: c34f1e2a9b01

Preparation only: P35-R1 does not execute this migration.
"""
from alembic import op
import sqlalchemy as sa

revision = "d45a6f3b8c21"
down_revision = "c34f1e2a9b01"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("lbht_promotions", sa.Column("content_type", sa.String(20), nullable=False, server_default="LBHT"))
    op.add_column("lbht_promotions", sa.Column("sponsor_name", sa.String(160), nullable=True))
    op.add_column("lbht_promotions", sa.Column("logo_url", sa.String(2048), nullable=True))
    op.add_column("lbht_promotions", sa.Column("starts_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("lbht_promotions", sa.Column("ends_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("lbht_promotions", sa.Column("rotation_weight", sa.Integer(), nullable=False, server_default="1"))
    op.add_column("lbht_promotions", sa.Column("paused", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.create_check_constraint("ck_lbht_promotions_content_type", "lbht_promotions", "content_type IN ('LBHT','ADVERTISEMENT')")
    op.create_check_constraint("ck_lbht_promotions_rotation_weight", "lbht_promotions", "rotation_weight BETWEEN 1 AND 100")
    op.create_check_constraint("ck_lbht_promotions_schedule", "lbht_promotions", "ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at")


def downgrade():
    op.drop_constraint("ck_lbht_promotions_schedule", "lbht_promotions", type_="check")
    op.drop_constraint("ck_lbht_promotions_rotation_weight", "lbht_promotions", type_="check")
    op.drop_constraint("ck_lbht_promotions_content_type", "lbht_promotions", type_="check")
    for column in ("paused", "rotation_weight", "ends_at", "starts_at", "logo_url", "sponsor_name", "content_type"):
        op.drop_column("lbht_promotions", column)
