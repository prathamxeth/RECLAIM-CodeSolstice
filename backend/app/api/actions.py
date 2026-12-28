import uuid

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.user import User
from app.schemas.recovery import ActionRead, ActionUpdate
from app.services.situation_service import delete_action, update_action

router = APIRouter(prefix="/api/v1/actions", tags=["actions"])


@router.patch("/{action_id}", response_model=ActionRead)
def update_action_endpoint(
    action_id: uuid.UUID,
    payload: ActionUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ActionRead:
    """Update an action item, logging status transitions to action_events."""
    action = update_action(db, current_user, action_id, payload)
    return ActionRead.model_validate(action)


@router.delete("/{action_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_action_endpoint(
    action_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Response:
    """Delete an action item owned by the authenticated user."""
    delete_action(db, current_user, action_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
