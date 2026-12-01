"""Align the inherited runtime schema with the current SQLAlchemy Team model.

Revision ID: 20260807_4g
Revises: e7ca17d25a8b
Create Date: 2026-08-07

Historical migration copied byte-for-byte in behavior from the deployment mirror so
the active migration graph represents the recovery database's established lineage.
It is already applied on that database and will not be executed by the P28 upgrade.
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "20260807_4g"
down_revision: Union[str, None] = "e7ca17d25a8b"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

def upgrade() -> None:
    op.add_column("teams", sa.Column("year", sa.Integer(), nullable=False, server_default=sa.text("2026")))
    op.alter_column("teams", "year", server_default=None)

def downgrade() -> None:
    op.drop_column("teams", "year")
