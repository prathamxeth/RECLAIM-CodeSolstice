import uuid
from datetime import datetime
from typing import Literal

from pydantic import AliasChoices, BaseModel, ConfigDict, Field

ScenarioId = Literal[
    "laptop-crash",
    "job-loss",
    "lost-phone",
    "missed-transport",
    "something-else",
]
SituationStatus = Literal["intake", "assessed", "active", "resolved"]
FocusMode = Literal["practical", "emotional", "balanced"]
ActionPriority = Literal["urgent", "next", "later"]
ActionStatus = Literal["pending", "in_progress", "done", "skipped"]


class ContextualQuestion(BaseModel):
    """Contextual follow-up prompt presented during AI assessment."""

    id: str
    question: str
    hint: str | None = None


class SituationCreate(BaseModel):
    """Intake payload aligned with frontend IntakeDraft and REST clients."""

    scenario: ScenarioId
    title: str | None = Field(default=None, max_length=160)
    description: str = Field(
        min_length=3,
        max_length=4000,
        validation_alias=AliasChoices("description", "situation"),
    )
    available_resources: str = Field(
        default="",
        max_length=2000,
        validation_alias=AliasChoices("available_resources", "resources"),
    )


class SituationUpdate(BaseModel):
    """Partial update for a situation."""

    title: str | None = Field(default=None, min_length=1, max_length=160)
    status: SituationStatus | None = None
    available_resources: str | None = Field(default=None, max_length=2000)


class AssessSituationRequest(BaseModel):
    """Contextual answers and optional focus preference for situation assessment."""

    answers: dict[str, str] = Field(default_factory=dict)
    focus_mode: FocusMode | None = None


class ReplanSituationRequest(BaseModel):
    """New circumstance details for dynamic recovery replanning."""

    reason: str = Field(min_length=3, max_length=1000)
    new_context: str = Field(default="", max_length=2000)
    focus_mode: FocusMode | None = None


class ActionItemUpdate(BaseModel):
    """Update status, priority, or notes on a checklist action."""

    status: ActionStatus | None = None
    priority: ActionPriority | None = None
    notes: str | None = Field(default=None, max_length=1000)


class ActionItemRead(BaseModel):
    """Serialized action item inside a recovery plan."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    plan_id: uuid.UUID
    title: str
    description: str
    priority: str
    order_index: int
    status: str
    notes: str | None
    completed_at: datetime | None
    created_at: datetime
    updated_at: datetime


class RecoveryPlanRead(BaseModel):
    """Serialized versioned recovery plan with ordered actions."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    situation_id: uuid.UUID
    version: int
    focus_mode: str
    summary: str
    replan_reason: str | None
    is_active: bool
    created_at: datetime
    actions: list[ActionItemRead] = Field(default_factory=list)


class CheckInCreate(BaseModel):
    """Emotional follow-up check-in payload."""

    mood_score: int = Field(ge=1, le=5)
    feeling_label: str = Field(min_length=1, max_length=64)
    what_helped: str | None = Field(default=None, max_length=1000)
    reflection: str | None = Field(default=None, max_length=2000)


class CheckInRead(BaseModel):
    """Serialized emotional check-in record."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    situation_id: uuid.UUID
    user_id: uuid.UUID
    mood_score: int
    feeling_label: str
    what_helped: str | None
    reflection: str | None
    created_at: datetime


class SourceReferenceRead(BaseModel):
    """RAG-backed or curated fallback reference citation."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    situation_id: uuid.UUID
    plan_id: uuid.UUID | None
    title: str
    source_name: str
    url_or_ref: str
    excerpt: str
    relevance_score: float
    created_at: datetime


class SituationSummary(BaseModel):
    """Compact situation summary for recovery history lists."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    scenario: str
    title: str
    description: str
    status: str
    created_at: datetime
    updated_at: datetime


class SituationDetail(BaseModel):
    """Full situation payload including assessment, active plan, history, check-ins, and sources."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    scenario: str
    title: str
    description: str
    available_resources: str
    status: str
    assessment_summary: str | None
    practical_concerns: list[str]
    potential_consequences: list[str]
    contextual_questions: list[ContextualQuestion]
    contextual_answers: dict[str, str]
    safety_disclaimer: str
    created_at: datetime
    updated_at: datetime
    active_plan: RecoveryPlanRead | None = None
    plans: list[RecoveryPlanRead] = Field(default_factory=list)
    checkins: list[CheckInRead] = Field(default_factory=list)
    sources: list[SourceReferenceRead] = Field(default_factory=list)
