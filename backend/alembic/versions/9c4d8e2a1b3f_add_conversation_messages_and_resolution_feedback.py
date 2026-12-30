"""add_conversation_messages_and_resolution_feedback

Revision ID: 9c4d8e2a1b3f
Revises: f1874f62662f
Create Date: 2026-12-30 15:12:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "9c4d8e2a1b3f"
down_revision: Union[str, Sequence[str], None] = "f1874f62662f"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add conversation_messages table and optional post-resolution feedback columns."""
    op.create_table(
        "conversation_messages",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("situation_id", sa.Uuid(), nullable=False),
        sa.Column("plan_id", sa.Uuid(), nullable=True),
        sa.Column("milestone_action_id", sa.Uuid(), nullable=True),
        sa.Column("role", sa.String(length=16), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("language_code", sa.String(length=16), nullable=True),
        sa.Column(
            "sources",
            sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql"),
            nullable=False,
            server_default=sa.text("'[]'"),
        ),
        sa.Column("idempotency_key", sa.String(length=128), nullable=True),
        sa.Column("client_turn_id", sa.String(length=128), nullable=True),
        sa.Column(
            "metadata_json",
            sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql"),
            nullable=True,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("role IN ('user', 'assistant')", name="ck_conversation_messages_role"),
        sa.ForeignKeyConstraint(["milestone_action_id"], ["actions.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["plan_id"], ["recovery_plans.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["situation_id"], ["situations.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "situation_id",
            "idempotency_key",
            "role",
            name="uq_conv_msg_situation_idem_role",
        ),
    )
    op.create_index(
        "ix_conversation_messages_situation_id",
        "conversation_messages",
        ["situation_id"],
        unique=False,
    )
    op.create_index(
        "ix_conversation_messages_situation_created",
        "conversation_messages",
        ["situation_id", "created_at"],
        unique=False,
    )

    with op.batch_alter_table("situations") as batch_op:
        batch_op.add_column(sa.Column("helpfulness_rating", sa.SmallInteger(), nullable=True))
        batch_op.add_column(
            sa.Column("resolution_outcome", sa.String(length=64), nullable=True)
        )
        batch_op.add_column(sa.Column("resolution_feedback", sa.Text(), nullable=True))
        batch_op.add_column(sa.Column("resolution_mood", sa.String(length=64), nullable=True))
        batch_op.add_column(
            sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True)
        )
        batch_op.create_check_constraint(
            "ck_situations_helpfulness_rating",
            "helpfulness_rating IS NULL OR (helpfulness_rating >= 1 AND helpfulness_rating <= 5)",
        )


def downgrade() -> None:
    """Remove conversation_messages table and post-resolution feedback columns."""
    with op.batch_alter_table("situations") as batch_op:
        batch_op.drop_constraint("ck_situations_helpfulness_rating", type_="check")
        batch_op.drop_column("resolved_at")
        batch_op.drop_column("resolution_mood")
        batch_op.drop_column("resolution_feedback")
        batch_op.drop_column("resolution_outcome")
        batch_op.drop_column("helpfulness_rating")

    op.drop_index(
        "ix_conversation_messages_situation_created",
        table_name="conversation_messages",
    )
    op.drop_index(
        "ix_conversation_messages_situation_id",
        table_name="conversation_messages",
    )
    op.drop_table("conversation_messages")
