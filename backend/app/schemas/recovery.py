import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

SituationStatus = Literal["active", "resolved", "archived"]
ActionStatus = Literal["pending", "in_progress", "completed", "blocked", "skipped"]


class SituationCreate(BaseModel):
    """Create a new crisis situation."""

    title: str = Field(min_length=1, max_length=200)
    description: str = Field(min_length=3, max_length=5000)
    category: str = Field(default="general", min_length=1, max_length=64)
    urgency: str = Field(default="medium", min_length=1, max_length=32)


class SituationUpdate(BaseModel):
    """Partial update for an owned situation."""

    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, min_length=3, max_length=5000)
    category: str | None = Field(default=None, min_length=1, max_length=64)
    urgency: str | None = Field(default=None, min_length=1, max_length=32)
    status: SituationStatus | None = None


class SituationContextUpsert(BaseModel):
    """Upsert context payload for a situation."""

    available_resources: list[str] | str = Field(default_factory=list)
    constraints: list[str] | str = Field(default_factory=list)
    clarification_answers: dict[str, Any] = Field(default_factory=dict)
    deadline: datetime | None = None


class SituationContextRead(BaseModel):
    """Serialized situation context."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    situation_id: uuid.UUID
    available_resources: Any
    constraints: Any
    clarification_answers: dict[str, Any]
    deadline: datetime | None


class ActionCreate(BaseModel):
    """Create a manual action item on a situation's checklist."""

    title: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=2000)
    priority: str = Field(default="medium", min_length=1, max_length=32)
    position: int | None = Field(default=None, ge=0)


class ActionUpdate(BaseModel):
    """Update fields or status on an action item."""

    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    priority: str | None = Field(default=None, min_length=1, max_length=32)
    status: ActionStatus | None = None
    position: int | None = Field(default=None, ge=0)
    blocked_reason: str | None = Field(default=None, max_length=1000)


class ActionEventRead(BaseModel):
    """Serialized action status transition event."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    action_id: uuid.UUID
    previous_status: str
    new_status: str
    created_at: datetime


class ActionSourceRead(BaseModel):
    """Validated source citation attached to an action item."""

    title: str
    url: str
    excerpt: str = ""


class ActionRead(BaseModel):
    """Serialized action item with transition events."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    plan_id: uuid.UUID
    title: str
    description: str
    priority: str
    status: str
    position: int
    blocked_reason: str | None
    sources: list[ActionSourceRead] = Field(default_factory=list)
    completed_at: datetime | None
    created_at: datetime
    events: list[ActionEventRead] = Field(default_factory=list)


class PlanGenerateRequest(BaseModel):
    """Optional parameters passed to AI plan generation."""

    additional_notes: str | None = Field(default=None, max_length=2000)


class ReplanRequest(BaseModel):
    """Context for AI dynamic replanning."""

    reason: str = Field(default="", max_length=1000)
    new_constraints: list[str] | str = Field(default_factory=list)
    additional_notes: str | None = Field(default=None, max_length=2000)


class RecoveryPlanRead(BaseModel):
    """Serialized recovery plan with ordered actions."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    situation_id: uuid.UUID
    version: int
    summary: str
    created_at: datetime
    actions: list[ActionRead] = Field(default_factory=list)


class CheckInCreate(BaseModel):
    """Emotional check-in payload."""

    mood: str = Field(min_length=1, max_length=64)
    optional_feedback: str | None = Field(default=None, max_length=2000)


class CheckInRead(BaseModel):
    """Serialized emotional check-in."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    situation_id: uuid.UUID
    mood: str
    optional_feedback: str | None
    created_at: datetime


class SituationSummary(BaseModel):
    """Compact situation summary for list views."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    category: str
    urgency: str
    status: str
    created_at: datetime
    updated_at: datetime


class SituationDetail(BaseModel):
    """Full situation detail including context, plans, and check-ins."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    title: str
    description: str
    category: str
    urgency: str
    status: str
    created_at: datetime
    updated_at: datetime
    context: SituationContextRead | None = None
    latest_plan: RecoveryPlanRead | None = None
    plans: list[RecoveryPlanRead] = Field(default_factory=list)
    check_ins: list[CheckInRead] = Field(default_factory=list)


class DashboardSituationProgress(BaseModel):
    """Per-situation progress snapshot for recovery history."""

    id: uuid.UUID
    title: str
    category: str
    urgency: str
    status: str
    latest_plan_version: int | None
    total_actions: int
    completed_actions: int
    progress_percentage: float
    latest_mood: str | None
    updated_at: datetime


class DashboardResponse(BaseModel):
    """Aggregated user recovery dashboard metrics and history summary."""

    total_situations: int
    active_situations: int
    resolved_situations: int
    archived_situations: int
    total_actions: int
    completed_actions: int
    in_progress_actions: int
    pending_actions: int
    blocked_actions: int
    skipped_actions: int
    overall_progress_percentage: float
    recovery_history: list[DashboardSituationProgress]
