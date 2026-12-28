from fastapi.testclient import TestClient


def test_register_login_and_me(client: TestClient) -> None:
    register_res = client.post(
        "/api/v1/auth/register",
        json={
            "email": "sumit@reclaim.app",
            "password": "password123",
            "full_name": "Sumit Yadav",
        },
    )
    assert register_res.status_code == 201
    register_data = register_res.json()
    assert register_data["token_type"] == "bearer"
    assert register_data["user"]["email"] == "sumit@reclaim.app"
    assert register_data["user"]["is_demo"] is False

    dup_res = client.post(
        "/api/v1/auth/register",
        json={
            "email": "sumit@reclaim.app",
            "password": "password123",
            "full_name": "Sumit Yadav",
        },
    )
    assert dup_res.status_code == 409

    bad_login = client.post(
        "/api/v1/auth/login",
        json={"email": "sumit@reclaim.app", "password": "wrong-password"},
    )
    assert bad_login.status_code == 401

    login_res = client.post(
        "/api/v1/auth/login",
        json={"email": "sumit@reclaim.app", "password": "password123"},
    )
    assert login_res.status_code == 200
    token = login_res.json()["access_token"]

    me_res = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert me_res.status_code == 200
    assert me_res.json()["email"] == "sumit@reclaim.app"


def test_me_requires_valid_token(client: TestClient) -> None:
    assert client.get("/api/v1/auth/me").status_code == 401
    assert (
        client.get(
            "/api/v1/auth/me",
            headers={"Authorization": "Bearer not-a-valid-jwt"},
        ).status_code
        == 401
    )


def test_demo_login_seeds_sample_scenarios_idempotently(client: TestClient) -> None:
    demo_res = client.post("/api/v1/auth/demo")
    assert demo_res.status_code == 200
    demo_data = demo_res.json()
    assert demo_data["user"]["email"] == "demo@reclaim.app"
    assert demo_data["user"]["is_demo"] is True

    token = demo_data["access_token"]
    history_res = client.get(
        "/api/v1/situations",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert history_res.status_code == 200
    scenarios = {item["scenario"] for item in history_res.json()}
    assert {"laptop-crash", "job-loss"}.issubset(scenarios)

    # Second demo login should not duplicate seeded scenarios
    second_demo = client.post("/api/v1/auth/demo")
    assert second_demo.status_code == 200
    second_history = client.get(
        "/api/v1/situations",
        headers={"Authorization": f"Bearer {second_demo.json()['access_token']}"},
    )
    assert len(second_history.json()) == len(history_res.json())
