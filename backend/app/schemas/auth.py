import uuid
from datetime import datetime

from pydantic import AliasChoices, BaseModel, ConfigDict, EmailStr, Field


class UserRegister(BaseModel):
    """Payload to register a new user account."""

    name: str | None = Field(
        default=None,
        max_length=120,
        validation_alias=AliasChoices("name", "full_name"),
    )
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)


class UserLogin(BaseModel):
    """Payload to authenticate with email and password."""

    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class RefreshTokenRequest(BaseModel):
    """Payload to rotate a refresh token and obtain a new access token."""

    refresh_token: str = Field(min_length=16, max_length=512)


class LogoutRequest(BaseModel):
    """Optional refresh token to revoke on logout."""

    refresh_token: str | None = Field(default=None, max_length=512)


class UserRead(BaseModel):
    """Public user profile returned by user and auth endpoints."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    email: EmailStr
    onboarding_completed: bool
    created_at: datetime
    updated_at: datetime


class UserUpdate(BaseModel):
    """Partial update payload for the authenticated user's profile."""

    name: str | None = Field(default=None, min_length=1, max_length=120)
    onboarding_completed: bool | None = None


class AuthTokenResponse(BaseModel):
    """Bearer JWT access token and rotating refresh token payload for BFF auth."""

    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserRead
