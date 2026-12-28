import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import JSON, DateTime, ForeignKey, String, Text, Uuid
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.user import utcnow

JSONType = JSON().with_variant(JSONB(), "postgresql")

DEFAULT_SAFETY_DISCLAIMER = (
    "RECLAIM provides structured organizational guidance only. It cannot guarantee file "
    "recovery, deadline extensions, or employment outcomes, and does not diagnose "
    "mental-health conditions or replace professional support."
)


class Situation(Base):
    """Crisis intake record and AI situation assessment owned by a user."""

    __tablename__ = "situations"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    scenario: Mapped[str] = mapped_column(String(50), nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    available_resources: Mapped[str] = mapped_column(Text, default="", nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="intake", nullable=False)
    assessment_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    practical_concerns: Mapped[list[str]] = mapped_column(JSONType, default=list, nullable=False)
    potential_consequences: Mapped[list[str]] = mapped_column(JSONType, default=list, nullable=False)
    contextual_questions: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONType, default=list, nullable=False
    )
    contextual_answers: Mapped[dict[str, str]] = mapped_column(
        JSONType, default=dict, nullable=False
    )
    safety_disclaimer: Mapped[str] = mapped_column(
        Text, default=DEFAULT_SAFETY_DISCLAIMER, nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    user = relationship("User", back_populates="situations")
    plans = relationship(
        "RecoveryPlan",
        back_populates="situation",
        cascade="all, delete-orphan",
        order_by="desc(RecoveryPlan.version)",
    )
    checkins = relationship(
        "EmotionalCheckIn",
        back_populates="situation",
        cascade="all, delete-orphan",
        order_by="desc(EmotionalCheckIn.created_at)",
    )
    sources = relationship(
        "SourceReference",
        back_populates="situation",
        cascade="all, delete-orphan",
        order_by="desc(SourceReference.relevance_score)",
    )
