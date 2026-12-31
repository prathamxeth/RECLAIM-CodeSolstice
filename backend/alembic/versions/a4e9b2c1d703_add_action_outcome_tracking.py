"""add_action_outcome_tracking

Revision ID: a4e9b2c1d703
Revises: 9c4d8e2a1b3f
Create Date: 2026-12-31 17:45:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = "a4e9b2c1d703"
down_revision: Union[str, Sequence[str], None] = "9c4d8e2a1b3f"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add nullable outcome tracking columns (was_helpful, outcome_note) to actions."""
    with op.batch_alter_table("actions") as batch_op:
        batch_op.add_column(sa.Column("was_helpful", sa.Boolean(), nullable=True))
        batch_op.add_column(sa.Column("outcome_note", sa.Text(), nullable=True))


def downgrade() -> None:
    """Drop outcome tracking columns from actions."""
    with op.batch_alter_table("actions") as batch_op:
        batch_op.drop_column("outcome_note")
        batch_op.drop_column("was_helpful")
