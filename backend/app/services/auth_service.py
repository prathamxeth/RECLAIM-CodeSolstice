import logging
from datetime import timedelta, timezone

from fastapi import HTTPException, status
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import (
    create_access_token,
    generate_refresh_token,
    hash_password,
    hash_refresh_token,
    utcnow,
    verify_password,
)
from app.models.user import RefreshSession, User
from app.schemas.auth import AuthTokenResponse, UserLogin, UserRead, UserRegister, UserUpdate

logger = logging.getLogger(__name__)


def _as_utc(dt):
    """Ensure datetimes loaded from SQLite (naive) compare cleanly as UTC."""
    if dt is not None and dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def _issue_session_tokens(db: Session, user: User) -> AuthTokenResponse:
    settings = get_settings()
    raw_refresh = generate_refresh_token()
    session = RefreshSession(
        user_id=user.id,
        token_hash=hash_refresh_token(raw_refresh),
        expires_at=utcnow() + timedelta(days=settings.refresh_token_expire_days),
    )
    db.add(session)
    db.commit()
    db.refresh(user)

    access_token = create_access_token(subject=str(user.id))
    return AuthTokenResponse(
        access_token=access_token,
        refresh_token=raw_refresh,
        expires_in=settings.access_token_expire_minutes * 60,
        user=UserRead.model_validate(user),
    )


def register_user(db: Session, payload: UserRegister) -> AuthTokenResponse:
    """Create a new user account and issue access + refresh tokens."""
    normalized_email = payload.email.strip().lower()
    existing = db.scalar(select(User).where(User.email == normalized_email))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    display_name = (payload.name or "").strip() or normalized_email.split("@", 1)[0][:120]
    user = User(
        name=display_name,
        email=normalized_email,
        password_hash=hash_password(payload.password),
        onboarding_completed=False,
    )
    db.add(user)
    try:
        db.flush()
        logger.info("Registered user account id=%s", user.id)
        return _issue_session_tokens(db, user)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        ) from exc


def authenticate_user(db: Session, payload: UserLogin) -> AuthTokenResponse:
    """Authenticate credentials and create a rotating refresh session."""
    normalized_email = payload.email.strip().lower()
    user = db.scalar(select(User).where(User.email == normalized_email))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    logger.info("Authenticated user id=%s", user.id)
    return _issue_session_tokens(db, user)


def rotate_refresh_session(db: Session, refresh_token: str) -> AuthTokenResponse:
    """Validate and rotate a refresh token, detecting token reuse."""
    token_hash = hash_refresh_token(refresh_token)
    session = db.scalar(select(RefreshSession).where(RefreshSession.token_hash == token_hash))
    if session is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    now = utcnow()
    if session.revoked_at is not None:
        # Revoke all remaining active sessions for this user on refresh-token reuse.
        db.execute(
            update(RefreshSession)
            .where(RefreshSession.user_id == session.user_id, RefreshSession.revoked_at.is_(None))
            .values(revoked_at=now)
        )
        db.commit()
        logger.warning("Detected revoked refresh token reuse for user id=%s", session.user_id)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token has been revoked.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if _as_utc(session.expires_at) <= now:
        session.revoked_at = now
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token has expired.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = db.get(User, session.user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authenticated user no longer exists.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    session.revoked_at = now
    return _issue_session_tokens(db, user)


def logout_session(
    db: Session,
    refresh_token: str | None = None,
    current_user: User | None = None,
) -> None:
    """Revoke a specific refresh session or all active sessions for the current user."""
    now = utcnow()
    if refresh_token:
        token_hash = hash_refresh_token(refresh_token)
        session = db.scalar(select(RefreshSession).where(RefreshSession.token_hash == token_hash))
        if session is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid refresh token.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        if current_user is not None and session.user_id != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Refresh session does not belong to the authenticated user.",
            )
        if session.revoked_at is None:
            session.revoked_at = now
            db.commit()
        return

    if current_user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Provide a refresh_token or Bearer access token to log out.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    db.execute(
        update(RefreshSession)
        .where(RefreshSession.user_id == current_user.id, RefreshSession.revoked_at.is_(None))
        .values(revoked_at=now)
    )
    db.commit()


def update_user_profile(db: Session, user: User, payload: UserUpdate) -> User:
    """Update profile fields on the authenticated user."""
    if payload.name is not None:
        user.name = payload.name.strip()
    if payload.onboarding_completed is not None:
        user.onboarding_completed = payload.onboarding_completed
    db.commit()
    db.refresh(user)
    return user


def delete_user_account(db: Session, user: User) -> None:
    """Delete the authenticated user account and cascade owned records."""
    logger.info("Deleting user account id=%s", user.id)
    db.delete(user)
    db.commit()
