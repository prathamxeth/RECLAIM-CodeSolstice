import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import JSON, DateTime, ForeignKey, String, Text, Uuid
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.core.security import utcnow

JSONType = JSON().with_variant(JSONB(), "postgresql")


class Situation(Base):
    """Crisis situation created and owned by a user."""

    __tablename__ = "situations"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    category: Mapped[str] = mapped_column(String(64), nullable=False)
    urgency: Mapped[str] = mapped_column(String(32), nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="active", nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    user = relationship("User", back_populates="situations")
    context = relationship(
        "SituationContext",
        back_populates="situation",
        uselist=False,
        cascade="all, delete-orphan",
    )
    plans = relationship(
        "RecoveryPlan",
        back_populates="situation",
        cascade="all, delete-orphan",
        order_by="desc(RecoveryPlan.version)",
    )
    check_ins = relationship(
        "CheckIn",
        back_populates="situation",
        cascade="all, delete-orphan",
        order_by="desc(CheckIn.created_at)",
    )


class SituationContext(Base):
    """One-to-one resources, constraints, clarifications, and deadline for a situation."""

    __tablename__ = "situation_context"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    situation_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("situations.id", ondelete="CASCADE"),
        unique=True,
        index=True,
        nullable=False,
    )
    available_resources: Mapped[Any] = mapped_column(JSONType, default=list, nullable=False)
    constraints: Mapped[Any] = mapped_column(JSONType, default=list, nullable=False)
    clarification_answers: Mapped[dict[str, Any]] = mapped_column(
        JSONType, default=dict, nullable=False
    )
    deadline: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    situation = relationship("Situation", back_populates="context")
