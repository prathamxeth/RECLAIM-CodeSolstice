import uuid

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.user import User
from app.schemas.recovery import (
    AssessSituationRequest,
    CheckInCreate,
    CheckInRead,
    ReplanSituationRequest,
    SituationCreate,
    SituationDetail,
    SituationStatus,
    SituationSummary,
    SituationUpdate,
)
from app.services.recovery_ai_adapter import RecoveryAIAdapter, get_recovery_ai_adapter
from app.services.situation_service import (
    assess_situation,
    create_checkin,
    create_situation,
    get_owned_situation,
    list_checkins,
    list_situations,
    replan_situation,
    serialize_situation_detail,
    update_situation,
)

router = APIRouter(prefix="/api/v1/situations", tags=["situations"])


@router.post("", response_model=SituationDetail, status_code=status.HTTP_201_CREATED)
def create_situation_endpoint(
    payload: SituationCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    adapter: RecoveryAIAdapter = Depends(get_recovery_ai_adapter),
) -> SituationDetail:
    """Create a crisis intake situation and return initial contextual questions."""
    return create_situation(db, current_user, payload, adapter)


@router.get("", response_model=list[SituationSummary])
def list_situations_endpoint(
    status_filter: SituationStatus | None = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[SituationSummary]:
    """List ongoing and past situations for the authenticated user."""
    situations = list_situations(db, current_user, status_filter=status_filter)
    return [SituationSummary.model_validate(item) for item in situations]


@router.get("/{situation_id}", response_model=SituationDetail)
def get_situation_endpoint(
    situation_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> SituationDetail:
    """Retrieve full details, active plan, plan history, check-ins, and sources."""
    situation = get_owned_situation(db, current_user, situation_id)
    return serialize_situation_detail(situation)


@router.patch("/{situation_id}", response_model=SituationDetail)
def update_situation_endpoint(
    situation_id: uuid.UUID,
    payload: SituationUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> SituationDetail:
    """Update title, status, or resources on an owned situation."""
    return update_situation(db, current_user, situation_id, payload)


@router.post("/{situation_id}/assess", response_model=SituationDetail)
def assess_situation_endpoint(
    situation_id: uuid.UUID,
    payload: AssessSituationRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    adapter: RecoveryAIAdapter = Depends(get_recovery_ai_adapter),
) -> SituationDetail:
    """Analyze the situation with contextual answers and generate the initial recovery plan."""
    return assess_situation(db, current_user, situation_id, payload, adapter)


@router.post("/{situation_id}/replan", response_model=SituationDetail)
def replan_situation_endpoint(
    situation_id: uuid.UUID,
    payload: ReplanSituationRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    adapter: RecoveryAIAdapter = Depends(get_recovery_ai_adapter),
) -> SituationDetail:
    """Adapt the active recovery checklist when circumstances change."""
    return replan_situation(db, current_user, situation_id, payload, adapter)


@router.post(
    "/{situation_id}/checkins",
    response_model=CheckInRead,
    status_code=status.HTTP_201_CREATED,
)
def create_checkin_endpoint(
    situation_id: uuid.UUID,
    payload: CheckInCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> CheckInRead:
    """Log an emotional follow-up check-in for a situation."""
    checkin = create_checkin(db, current_user, situation_id, payload)
    return CheckInRead.model_validate(checkin)


@router.get("/{situation_id}/checkins", response_model=list[CheckInRead])
def list_checkins_endpoint(
    situation_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[CheckInRead]:
    """List emotional check-ins for a situation."""
    checkins = list_checkins(db, current_user, situation_id)
    return [CheckInRead.model_validate(item) for item in checkins]
