import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.user import User
from app.schemas.recovery import ActionItemRead, ActionItemUpdate
from app.services.situation_service import update_action_item

router = APIRouter(prefix="/api/v1/actions", tags=["actions"])


@router.patch("/{action_id}", response_model=ActionItemRead)
def update_action_endpoint(
    action_id: uuid.UUID,
    payload: ActionItemUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ActionItemRead:
    """Update status, priority, or notes for a recovery checklist action."""
    action = update_action_item(db, current_user, action_id, payload)
    return ActionItemRead.model_validate(action)
