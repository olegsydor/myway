"""Separate local state across atomic imports and replacements."""
from alembic import op
import sqlalchemy as sa

revision = "a26a02e4b901"
down_revision = "a26a01e4b901"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("workspace_revision", sa.BigInteger(), nullable=False, server_default="0"))


def downgrade() -> None:
    op.drop_column("users", "workspace_revision")
