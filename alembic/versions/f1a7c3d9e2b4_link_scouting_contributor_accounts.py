"""link scouting contributors to LBHT accounts (BETA-06F-E)

Additive and reversible: one nullable, unique column. Existing rows are unaffected.
NOT APPLIED. Activation must be coordinated with BETA-07A, which owns the activation of
b82d41f0c321 / c34f1e2a9b01 / d45a6f3b8c21. Applying this also requires adding
f1a7c3d9e2b4 to any schema revision guards (e.g. draft_capital_materializer
AUTHORIZED_REVISIONS and the local start script), in the same authorized step.
"""

from alembic import op
import sqlalchemy as sa


revision = "f1a7c3d9e2b4"
down_revision = "d45a6f3b8c21"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("scouting_contributors", sa.Column("account_user_id", sa.String(36), nullable=True))
    op.create_index(
        "ix_scouting_contributors_account_user_id",
        "scouting_contributors",
        ["account_user_id"],
        unique=True,
    )


def downgrade():
    op.drop_index("ix_scouting_contributors_account_user_id", table_name="scouting_contributors")
    op.drop_column("scouting_contributors", "account_user_id")
