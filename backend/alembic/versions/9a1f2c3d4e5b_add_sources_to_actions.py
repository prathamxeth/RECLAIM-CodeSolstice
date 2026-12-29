"""add_sources_to_actions

Revision ID: 9a1f2c3d4e5b
Revises: d45cbc638d53
Create Date: 2026-12-29 10:20:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '9a1f2c3d4e5b'
down_revision: Union[str, Sequence[str], None] = 'd45cbc638d53'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add sources JSON/JSONB column to actions table."""
    op.add_column(
        'actions',
        sa.Column(
            'sources',
            sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), 'postgresql'),
            nullable=False,
            server_default=sa.text("'[]'"),
        ),
    )


def downgrade() -> None:
    """Remove sources column from actions table."""
    op.drop_column('actions', 'sources')
