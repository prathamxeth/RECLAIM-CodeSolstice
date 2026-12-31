import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import (
    AliasChoices,
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)

SituationStatus = Literal["active", "resolved", "archived"]
ActionStatus = Literal[
    "pending", "in_progress", "completed", "blocked", "skipped", "failed"
]


class SourceReference(BaseModel):
    """RAG citation metadata attached to plans, actions, or follow-up answers."""

    model_config = ConfigDict(extra="allow")

    title: str = Field(min_length=1, max_length=300)
    url: str | None = Field(default=None, max_length=1000)
    snippet: str | None = Field(default=None, max_length=4000)
    source_id: str | None = Field(default=None, max_length=200)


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
    helpfulness_rating: int | None = Field(default=None, ge=1, le=5)
    resolution_outcome: str | None = Field(default=None, max_length=64)
    resolution_feedback: str | None = Field(default=None, max_length=4000)
    resolution_mood: str | None = Field(default=None, max_length=64)


class SituationResolveRequest(BaseModel):
    """Optional post-resolution feedback submitted when resolving a situation."""

    model_config = ConfigDict(extra="forbid")

    helpfulness_rating: int | None = Field(default=None, ge=1, le=5)
    resolution_outcome: str | None = Field(default=None, max_length=64)
    resolution_feedback: str | None = Field(default=None, max_length=4000)
    resolution_mood: str | None = Field(default=None, max_length=64)
    skip_feedback: bool = False
    confirmed: bool = True
    continue_recovery: bool = False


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
    description: str = Field(
        default="",
        max_length=2000,
        validation_alias=AliasChoices("description", "explanation"),
    )
    priority: str = Field(default="medium", min_length=1, max_length=32)
    position: int | None = Field(default=None, ge=0)
    sources: list[SourceReference] = Field(default_factory=list)


class ActionUpdate(BaseModel):
    """Update fields or status on an action item."""

    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    priority: str | None = Field(default=None, min_length=1, max_length=32)
    status: ActionStatus | None = None
    position: int | None = Field(default=None, ge=0)
    blocked_reason: str | None = Field(default=None, max_length=1000)
    was_helpful: bool | None = None
    outcome_note: str | None = Field(default=None, max_length=1000)
    sources: list[SourceReference] | None = None

    @field_validator("outcome_note", mode="before")
    @classmethod
    def _validate_outcome_note(cls, value: Any) -> Any:
        if value is None:
            return None
        if isinstance(value, str):
            stripped = value.strip()
            if not stripped:
                raise ValueError("outcome_note must not be empty or whitespace-only.")
            return stripped
        return value


class ActionEventRead(BaseModel):
    """Serialized action status transition event."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    action_id: uuid.UUID
    previous_status: str
    new_status: str
    created_at: datetime


class ActionRead(BaseModel):
    """Serialized action item with transition events and persisted citations."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    plan_id: uuid.UUID
    title: str
    description: str
    priority: str
    status: str
    position: int
    blocked_reason: str | None
    was_helpful: bool | None = None
    outcome_note: str | None = None
    completed_at: datetime | None
    sources: list[SourceReference] = Field(default_factory=list)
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
    user_feedback: str | None = Field(default=None, max_length=2000)

    @field_validator("user_feedback", mode="before")
    @classmethod
    def _strip_optional_feedback(cls, value: Any) -> Any:
        if value is None:
            return None
        if isinstance(value, str):
            return value.strip() or None
        return value


class PersistPlanActionInput(BaseModel):
    """Action item supplied in a pre-generated AI plan payload."""

    title: str = Field(min_length=1, max_length=200)
    description: str = Field(
        default="",
        max_length=2000,
        validation_alias=AliasChoices("description", "explanation"),
    )
    priority: str = Field(default="medium", min_length=1, max_length=32)
    position: int | None = Field(default=None, ge=0)
    sources: list[SourceReference] = Field(default_factory=list)

    @field_validator("title", mode="before")
    @classmethod
    def _truncate_action_title(cls, value: Any) -> Any:
        if isinstance(value, str):
            return value.strip()[:200]
        return value

    @field_validator("description", mode="before")
    @classmethod
    def _default_description(cls, value: Any) -> str:
        if value is None:
            return ""
        return str(value).strip()[:2000]

    @field_validator("priority", mode="before")
    @classmethod
    def _default_priority(cls, value: Any) -> str:
        if value is None or not str(value).strip():
            return "medium"
        return str(value).strip()[:32]

    @field_validator("sources", mode="before")
    @classmethod
    def _default_action_sources(cls, value: Any) -> Any:
        return [] if value is None else value


class PersistPlanRequest(BaseModel):
    """Single-transaction persistence payload for a streamed or pre-generated AI plan."""

    situation_id: uuid.UUID | None = None
    idempotency_key: str | None = Field(default=None, min_length=1, max_length=128)
    title: str | None = Field(default=None, max_length=200)
    description: str = Field(
        min_length=3,
        max_length=5000,
        validation_alias=AliasChoices("description", "situation"),
    )
    category: str = Field(default="general", min_length=1, max_length=64)
    urgency: str = Field(default="medium", min_length=1, max_length=32)
    plan_title: str | None = Field(default=None, max_length=200)
    summary: str = Field(default="", max_length=4000)
    explanation: str | None = Field(default=None, max_length=4000)
    sources: list[SourceReference] = Field(default_factory=list)
    actions: list[PersistPlanActionInput] = Field(min_length=1)
    context: SituationContextUpsert | None = None

    @field_validator("idempotency_key", mode="before")
    @classmethod
    def _blank_idempotency_to_none(cls, value: Any) -> Any:
        if value is None:
            return None
        stripped = str(value).strip()
        return stripped[:128] if stripped else None

    @field_validator("title", "plan_title", mode="before")
    @classmethod
    def _truncate_optional_title(cls, value: Any) -> Any:
        if value is None:
            return None
        stripped = str(value).strip()
        return stripped[:200] if stripped else None

    @field_validator("category", mode="before")
    @classmethod
    def _default_category(cls, value: Any) -> str:
        if value is None or not str(value).strip():
            return "general"
        return str(value).strip()[:64]

    @field_validator("urgency", mode="before")
    @classmethod
    def _default_urgency(cls, value: Any) -> str:
        if value is None or not str(value).strip():
            return "medium"
        return str(value).strip()[:32]

    @field_validator("summary", mode="before")
    @classmethod
    def _default_summary(cls, value: Any) -> str:
        if value is None:
            return ""
        return str(value).strip()[:4000]

    @field_validator("sources", mode="before")
    @classmethod
    def _default_plan_sources(cls, value: Any) -> Any:
        return [] if value is None else value


class FollowUpRequest(BaseModel):
    """Non-mutating follow-up question payload (accepts question or reason alias)."""

    question: str = Field(
        min_length=1,
        max_length=2000,
        validation_alias=AliasChoices("question", "reason"),
    )


class FollowUpResponse(BaseModel):
    """Non-mutating follow-up answer paired with RAG source citations."""

    answer: str
    sources: list[SourceReference] = Field(default_factory=list)


class ConversationMessageCreate(BaseModel):
    """User-submitted conversational turn payload (rejects role or assistant fields)."""

    model_config = ConfigDict(extra="forbid")

    content: str = Field(min_length=1, max_length=4000)
    language_code: str | None = Field(default=None, min_length=2, max_length=16)
    milestone_action_id: uuid.UUID | None = None
    idempotency_key: str | None = Field(default=None, min_length=1, max_length=128)
    client_turn_id: str | None = Field(default=None, min_length=1, max_length=128)

    @field_validator("content", mode="before")
    @classmethod
    def _validate_non_blank_content(cls, value: Any) -> Any:
        if isinstance(value, str):
            stripped = value.strip()
            if not stripped:
                raise ValueError("Message content must not be blank.")
            return stripped
        return value

    @field_validator("language_code", "idempotency_key", "client_turn_id", mode="before")
    @classmethod
    def _blank_optional_to_none(cls, value: Any) -> Any:
        if value is None:
            return None
        stripped = str(value).strip()
        return stripped or None


class ConversationMessageRead(BaseModel):
    """Serialized persisted conversation message with structured assistant metadata."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    situation_id: uuid.UUID
    role: Literal["user", "assistant"]
    content: str
    language_code: str | None = None
    sources: list[SourceReference] = Field(default_factory=list)
    milestone_action_id: uuid.UUID | None = None
    plan_id: uuid.UUID | None = None
    clarification: str | None = None
    suggested_next_milestone: str | None = None
    plan_update_recommended: bool = False
    resolution_confirmation_requested: bool = False
    created_at: datetime

    @model_validator(mode="before")
    @classmethod
    def _extract_metadata_fields(cls, value: Any) -> Any:
        if isinstance(value, dict):
            meta = value.get("metadata_json") or {}
            if not isinstance(meta, dict):
                meta = {}
            return {
                **value,
                "clarification": value.get("clarification") or meta.get("clarification"),
                "suggested_next_milestone": value.get("suggested_next_milestone")
                or meta.get("suggested_next_milestone"),
                "plan_update_recommended": bool(
                    value.get("plan_update_recommended")
                    if "plan_update_recommended" in value
                    else meta.get("plan_update_recommended", False)
                ),
                "resolution_confirmation_requested": bool(
                    value.get("resolution_confirmation_requested")
                    if "resolution_confirmation_requested" in value
                    else meta.get("resolution_confirmation_requested", False)
                ),
            }

        meta = getattr(value, "metadata_json", None) or {}
        if not isinstance(meta, dict):
            meta = {}
        return {
            "id": value.id,
            "situation_id": value.situation_id,
            "role": value.role,
            "content": value.content,
            "language_code": value.language_code,
            "sources": value.sources or [],
            "milestone_action_id": value.milestone_action_id,
            "plan_id": value.plan_id,
            "clarification": meta.get("clarification"),
            "suggested_next_milestone": meta.get("suggested_next_milestone"),
            "plan_update_recommended": bool(meta.get("plan_update_recommended", False)),
            "resolution_confirmation_requested": bool(
                meta.get("resolution_confirmation_requested", False)
            ),
            "created_at": value.created_at,
        }


class ConversationTurnResponse(BaseModel):
    """Persisted user and assistant messages for a single conversation turn."""

    user_message: ConversationMessageRead
    assistant_message: ConversationMessageRead
    idempotent_replay: bool = False


class RecoveryPlanRead(BaseModel):
    """Serialized recovery plan with ordered actions and persisted citations."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    situation_id: uuid.UUID
    version: int
    title: str | None = None
    summary: str
    explanation: str | None = None
    sources: list[SourceReference] = Field(default_factory=list)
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
    helpfulness_rating: int | None = None
    resolution_outcome: str | None = None
    resolution_feedback: str | None = None
    resolution_mood: str | None = None
    resolved_at: datetime | None = None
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
    helpfulness_rating: int | None = None
    resolution_outcome: str | None = None
    resolution_feedback: str | None = None
    resolution_mood: str | None = None
    resolved_at: datetime | None = None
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
