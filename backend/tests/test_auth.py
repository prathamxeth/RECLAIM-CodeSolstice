from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import create_access_token, hash_refresh_token, utcnow
from app.models.user import RefreshSession


def test_register_login_refresh_rotation_and_logout(client: TestClient) -> None:
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "name": "Sumit Yadav",
            "email": "sumit@reclaim.app",
            "password": "password123",
        },
    )
    assert reg.status_code == 201
    reg_data = reg.json()
    assert reg_data["token_type"] == "bearer"
    assert reg_data["expires_in"] > 0
    assert reg_data["user"]["email"] == "sumit@reclaim.app"
    assert reg_data["user"]["onboarding_completed"] is False

    # Duplicate email returns 409
    dup = client.post(
        "/api/v1/auth/register",
        json={"name": "Dup", "email": "sumit@reclaim.app", "password": "password123"},
    )
    assert dup.status_code == 409

    # Wrong password returns 401
    bad_login = client.post(
        "/api/v1/auth/login",
        json={"email": "sumit@reclaim.app", "password": "wrong"},
    )
    assert bad_login.status_code == 401

    # Valid login issues fresh tokens
    login = client.post(
        "/api/v1/auth/login",
        json={"email": "sumit@reclaim.app", "password": "password123"},
    )
    assert login.status_code == 200
    refresh_1 = login.json()["refresh_token"]

    # Refresh token rotation succeeds once
    rotated = client.post(
        "/api/v1/auth/refresh",
        json={"refresh_token": refresh_1},
    )
    assert rotated.status_code == 200
    refresh_2 = rotated.json()["refresh_token"]
    assert refresh_2 != refresh_1

    # Reuse of rotated refresh_1 fails AND revokes refresh_2
    reuse = client.post(
        "/api/v1/auth/refresh",
        json={"refresh_token": refresh_1},
    )
    assert reuse.status_code == 401
    assert (
        client.post("/api/v1/auth/refresh", json={"refresh_token": refresh_2}).status_code
        == 401
    )

    # New login + explicit logout revokes refresh token
    login_2 = client.post(
        "/api/v1/auth/login",
        json={"email": "sumit@reclaim.app", "password": "password123"},
    )
    refresh_3 = login_2.json()["refresh_token"]
    logout = client.post(
        "/api/v1/auth/logout",
        json={"refresh_token": refresh_3},
    )
    assert logout.status_code == 200
    assert (
        client.post("/api/v1/auth/refresh", json={"refresh_token": refresh_3}).status_code
        == 401
    )


def test_user_profile_crud_and_token_requirements(client: TestClient) -> None:
    assert client.get("/api/v1/users/me").status_code == 401
    assert (
        client.get(
            "/api/v1/users/me",
            headers={"Authorization": "Bearer invalid-token"},
        ).status_code
        == 401
    )

    reg = client.post(
        "/api/v1/auth/register",
        json={
            "name": "PWA User",
            "email": "pwa-user@reclaim.app",
            "password": "password123",
        },
    )
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    me = client.get("/api/v1/users/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["name"] == "PWA User"

    patched = client.patch(
        "/api/v1/users/me",
        headers=headers,
        json={"name": "PWA Updated", "onboarding_completed": True},
    )
    assert patched.status_code == 200
    assert patched.json()["name"] == "PWA Updated"
    assert patched.json()["onboarding_completed"] is True

    deleted = client.delete("/api/v1/users/me", headers=headers)
    assert deleted.status_code == 204
    assert client.get("/api/v1/users/me", headers=headers).status_code == 401


def test_expired_access_and_refresh_tokens_are_rejected(
    client: TestClient, db_session: Session
) -> None:
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "name": "Expiry User",
            "email": "expiry@reclaim.app",
            "password": "password123",
        },
    )
    assert reg.status_code == 201
    user_id = reg.json()["user"]["id"]
    refresh_token = reg.json()["refresh_token"]

    expired_access = create_access_token(
        subject=user_id,
        expires_delta=timedelta(seconds=-10),
    )
    assert (
        client.get(
            "/api/v1/users/me",
            headers={"Authorization": f"Bearer {expired_access}"},
        ).status_code
        == 401
    )

    session = db_session.scalar(
        select(RefreshSession).where(
            RefreshSession.token_hash == hash_refresh_token(refresh_token)
        )
    )
    assert session is not None
    session.expires_at = utcnow() - timedelta(minutes=5)
    db_session.commit()

    refresh_res = client.post(
        "/api/v1/auth/refresh",
        json={"refresh_token": refresh_token},
    )
    assert refresh_res.status_code == 401


def test_register_accepts_bff_full_name_and_omitted_name(client: TestClient) -> None:
    res_full = client.post(
        "/api/v1/auth/register",
        json={
            "email": "bff-fullname@reclaim.app",
            "password": "password123",
            "full_name": "Pratham BFF",
        },
    )
    assert res_full.status_code == 201
    assert res_full.json()["user"]["name"] == "Pratham BFF"

    res_minimal = client.post(
        "/api/v1/auth/register",
        json={
            "email": "minimal-user@reclaim.app",
            "password": "password123",
        },
    )
    assert res_minimal.status_code == 201
    assert res_minimal.json()["user"]["name"] == "minimal-user"
