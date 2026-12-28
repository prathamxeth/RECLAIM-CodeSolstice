from fastapi import APIRouter, Body, Depends, status
from sqlalchemy.orm import Session

from app.api.deps import get_optional_current_user
from app.core.database import get_db
from app.models.user import User
from app.schemas.auth import (
    AuthTokenResponse,
    LogoutRequest,
    RefreshTokenRequest,
    UserLogin,
    UserRegister,
)
from app.services.auth_service import (
    authenticate_user,
    logout_session,
    register_user,
    rotate_refresh_session,
)

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])


@router.post("/register", response_model=AuthTokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: UserRegister, db: Session = Depends(get_db)) -> AuthTokenResponse:
    """Register a user and return short-lived access token plus rotating refresh token."""
    return register_user(db, payload)


@router.post("/login", response_model=AuthTokenResponse)
def login(payload: UserLogin, db: Session = Depends(get_db)) -> AuthTokenResponse:
    """Authenticate email/password and return access token plus rotating refresh token."""
    return authenticate_user(db, payload)


@router.post("/refresh", response_model=AuthTokenResponse)
def refresh(payload: RefreshTokenRequest, db: Session = Depends(get_db)) -> AuthTokenResponse:
    """Rotate a valid refresh token and issue a fresh token pair."""
    return rotate_refresh_session(db, payload.refresh_token)


@router.post("/logout")
def logout(
    payload: LogoutRequest = Body(default_factory=LogoutRequest),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_current_user),
) -> dict[str, str]:
    """Revoke the provided refresh session or all active sessions for the current user."""
    logout_session(db, refresh_token=payload.refresh_token, current_user=current_user)
    return {"message": "Logged out successfully."}
