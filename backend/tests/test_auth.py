from fastapi.testclient import TestClient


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
            "name": "Expo User",
            "email": "expo@reclaim.app",
            "password": "password123",
        },
    )
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    me = client.get("/api/v1/users/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["name"] == "Expo User"

    patched = client.patch(
        "/api/v1/users/me",
        headers=headers,
        json={"name": "Expo Updated", "onboarding_completed": True},
    )
    assert patched.status_code == 200
    assert patched.json()["name"] == "Expo Updated"
    assert patched.json()["onboarding_completed"] is True

    deleted = client.delete("/api/v1/users/me", headers=headers)
    assert deleted.status_code == 204
    assert client.get("/api/v1/users/me", headers=headers).status_code == 401
