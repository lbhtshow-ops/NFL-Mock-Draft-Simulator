"""Add mock_drafts.variation_epoch (BETA-13 Restart variation). Revision: b13e5a7c9d21; down: a3c5e7f9b2d4.

Additive only: one NOT NULL integer column with server default 0 on an existing table. Existing sessions keep
epoch 0, whose decision keys are byte-identical to the pre-epoch keys, so saved drafts replay unchanged.
Restart increments the epoch inside its existing locked durable transaction. No new table is created, so the
BETA-09B.1 Data API protection (RLS and revoked grants on mock_drafts) is unaffected.
Downgrade drops the column (sessions then behave exactly as before this revision).
"""
from alembic import op
import sqlalchemy as sa

revision = "b13e5a7c9d21"
down_revision = "a3c5e7f9b2d4"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("mock_drafts", sa.Column("variation_epoch", sa.Integer(), nullable=False, server_default=sa.text("0")))


def downgrade():
    op.drop_column("mock_drafts", "variation_epoch")
