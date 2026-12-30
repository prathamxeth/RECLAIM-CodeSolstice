import uuid

from fastapi import APIRouter, Body, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.user import User
from app.schemas.recovery import (
    ActionCreate,
    ActionRead,
    CheckInCreate,
    CheckInRead,
    ConversationMessageCreate,
    ConversationMessageRead,
    ConversationTurnResponse,
    FollowUpRequest,
    FollowUpResponse,
    PersistPlanRequest,
    PlanGenerateRequest,
    RecoveryPlanRead,
    ReplanRequest,
    SituationContextRead,
    SituationContextUpsert,
    SituationCreate,
    SituationDetail,
    SituationResolveRequest,
    SituationStatus,
    SituationSummary,
    SituationUpdate,
)
from app.services.ai_service import RecoveryAIService, get_ai_service
from app.services.situation_service import (
    ask_follow_up,
    create_check_in,
    create_manual_action,
    create_situation,
    delete_situation,
    generate_ai_plan,
    get_latest_plan,
    get_owned_situation,
    list_check_ins,
    list_conversation_messages,
    list_situations,
    persist_streamed_plan,
    replan_with_ai,
    resolve_situation,
    send_conversation_message,
    serialize_situation_detail,
    update_situation,
    upsert_situation_context,
)

router = APIRouter(prefix="/api/v1/situations", tags=["situations"])


@router.post("", response_model=SituationDetail, status_code=status.HTTP_201_CREATED)
def create_situation_endpoint(
    payload: SituationCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> SituationDetail:
    """Create a crisis situation for the authenticated user."""
    return create_situation(db, current_user, payload)


@router.post(
    "/persist-plan",
    response_model=SituationDetail,
    status_code=status.HTTP_201_CREATED,
)
def persist_plan_endpoint(
    payload: PersistPlanRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> SituationDetail:
    """Atomically persist a situation, context, recovery plan, and all actions."""
    return persist_streamed_plan(db, current_user, payload)


@router.get("", response_model=list[SituationSummary])
def list_situations_endpoint(
    status_filter: SituationStatus | None = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[SituationSummary]:
    """List situations owned by the current user."""
    situations = list_situations(db, current_user, status_filter=status_filter)
    return [SituationSummary.model_validate(item) for item in situations]


@router.get("/{situation_id}", response_model=SituationDetail)
def get_situation_endpoint(
    situation_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> SituationDetail:
    """Retrieve situation details, context, plans, actions, and check-ins."""
    situation = get_owned_situation(db, current_user, situation_id)
    return serialize_situation_detail(situation)


@router.patch("/{situation_id}", response_model=SituationDetail)
def update_situation_endpoint(
    situation_id: uuid.UUID,
    payload: SituationUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> SituationDetail:
    """Update fields or status on an owned situation."""
    return update_situation(db, current_user, situation_id, payload)


@router.post("/{situation_id}/resolve", response_model=SituationDetail)
def resolve_situation_endpoint(
    situation_id: uuid.UUID,
    payload: SituationResolveRequest = Body(default_factory=SituationResolveRequest),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> SituationDetail:
    """Mark an owned situation resolved and optionally record feedback."""
    return resolve_situation(db, current_user, situation_id, payload)


@router.delete("/{situation_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_situation_endpoint(
    situation_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Response:
    """Delete an owned situation."""
    delete_situation(db, current_user, situation_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.put("/{situation_id}/context", response_model=SituationContextRead)
def upsert_context_endpoint(
    situation_id: uuid.UUID,
    payload: SituationContextUpsert,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> SituationContextRead:
    """Create or update situation context (resources, constraints, clarifications, deadline)."""
    context = upsert_situation_context(db, current_user, situation_id, payload)
    return SituationContextRead.model_validate(context)


@router.post(
    "/{situation_id}/plan",
    response_model=RecoveryPlanRead,
    status_code=status.HTTP_201_CREATED,
)
def generate_plan_endpoint(
    situation_id: uuid.UUID,
    payload: PlanGenerateRequest = Body(default_factory=PlanGenerateRequest),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    ai_service: RecoveryAIService = Depends(get_ai_service),
) -> RecoveryPlanRead:
    """Generate a recovery plan via the connected AI service (503 if unconfigured)."""
    return generate_ai_plan(
        db=db,
        user=current_user,
        situation_id=situation_id,
        ai_service=ai_service,
        additional_notes=payload.additional_notes,
    )


@router.get("/{situation_id}/plan", response_model=RecoveryPlanRead)
def get_plan_endpoint(
    situation_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> RecoveryPlanRead:
    """Fetch the latest versioned recovery plan for a situation."""
    return get_latest_plan(db, current_user, situation_id)


@router.post(
    "/{situation_id}/replan",
    response_model=RecoveryPlanRead,
    status_code=status.HTTP_201_CREATED,
)
def replan_endpoint(
    situation_id: uuid.UUID,
    payload: ReplanRequest = Body(default_factory=ReplanRequest),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    ai_service: RecoveryAIService = Depends(get_ai_service),
) -> RecoveryPlanRead:
    """Replan via AI service while preserving completed actions (503 if unconfigured)."""
    return replan_with_ai(
        db=db,
        user=current_user,
        situation_id=situation_id,
        payload=payload,
        ai_service=ai_service,
    )


@router.post("/{situation_id}/follow-up", response_model=FollowUpResponse)
def follow_up_endpoint(
    situation_id: uuid.UUID,
    payload: FollowUpRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    ai_service: RecoveryAIService = Depends(get_ai_service),
) -> FollowUpResponse:
    """Answer a non-mutating follow-up question via AI/RAG (503 if unconfigured)."""
    return ask_follow_up(
        db=db,
        user=current_user,
        situation_id=situation_id,
        question=payload.question,
        ai_service=ai_service,
    )


@router.post(
    "/{situation_id}/actions",
    response_model=ActionRead,
    status_code=status.HTTP_201_CREATED,
)
def create_action_endpoint(
    situation_id: uuid.UUID,
    payload: ActionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ActionRead:
    """Manually add an action item to a situation's recovery checklist."""
    action = create_manual_action(db, current_user, situation_id, payload)
    return ActionRead.model_validate(action)


@router.post(
    "/{situation_id}/check-ins",
    response_model=CheckInRead,
    status_code=status.HTTP_201_CREATED,
)
def create_check_in_endpoint(
    situation_id: uuid.UUID,
    payload: CheckInCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> CheckInRead:
    """Record an emotional check-in for an owned situation."""
    check_in = create_check_in(db, current_user, situation_id, payload)
    return CheckInRead.model_validate(check_in)


@router.get("/{situation_id}/check-ins", response_model=list[CheckInRead])
def list_check_ins_endpoint(
    situation_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[CheckInRead]:
    """List emotional check-ins for an owned situation."""
    check_ins = list_check_ins(db, current_user, situation_id)
    return [CheckInRead.model_validate(item) for item in check_ins]


@router.get("/{situation_id}/messages", response_model=list[ConversationMessageRead])
def list_conversation_messages_endpoint(
    situation_id: uuid.UUID,
    limit: int = Query(default=50, ge=1, le=100),
    after: str | None = Query(default=None),
    before: str | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[ConversationMessageRead]:
    """List persisted conversation turns for an owned situation in chronological order."""
    messages = list_conversation_messages(
        db=db,
        user=current_user,
        situation_id=situation_id,
        limit=limit,
        after=after,
        before=before,
    )
    return [ConversationMessageRead.model_validate(msg) for msg in messages]


@router.post(
    "/{situation_id}/messages",
    response_model=ConversationTurnResponse,
    status_code=status.HTTP_201_CREATED,
)
def send_conversation_message_endpoint(
    situation_id: uuid.UUID,
    payload: ConversationMessageCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    ai_service: RecoveryAIService = Depends(get_ai_service),
) -> ConversationTurnResponse:
    """Persist a user conversation turn, call AI/RAG outside DB locks, and persist reply."""
    return send_conversation_message(
        db=db,
        user=current_user,
        situation_id=situation_id,
        payload=payload,
        ai_service=ai_service,
    )
