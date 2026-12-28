from fastapi.testclient import TestClient


def _auth_headers(client: TestClient, email: str) -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "password123", "full_name": "Test User"},
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_end_to_end_recovery_flow(client: TestClient) -> None:
    headers = _auth_headers(client, "flow@reclaim.app")

    # 1. Crisis intake using frontend IntakeDraft field names
    intake_res = client.post(
        "/api/v1/situations",
        headers=headers,
        json={
            "scenario": "laptop-crash",
            "situation": "My laptop died and my project report is due tonight.",
            "resources": "Phone, Google Drive, campus computer lab",
        },
    )
    assert intake_res.status_code == 201
    situation = intake_res.json()
    situation_id = situation["id"]
    assert situation["status"] == "intake"
    assert len(situation["contextual_questions"]) >= 2
    assert "does not diagnose" in situation["safety_disclaimer"]

    # 2. AI Assessment -> creates v1 active plan + source references
    assess_res = client.post(
        f"/api/v1/situations/{situation_id}/assess",
        headers=headers,
        json={
            "answers": {"backup_device": "Campus lab PC is open for 3 hours"},
            "focus_mode": "practical",
        },
    )
    assert assess_res.status_code == 200
    assessed = assess_res.json()
    assert assessed["status"] == "active"
    assert assessed["assessment_summary"]
    assert len(assessed["practical_concerns"]) >= 1
    assert assessed["active_plan"]["version"] == 1
    assert assessed["active_plan"]["focus_mode"] == "practical"
    assert len(assessed["active_plan"]["actions"]) >= 3
    assert len(assessed["sources"]) >= 1

    # 3. Action tracking
    first_action_id = assessed["active_plan"]["actions"][0]["id"]
    action_res = client.patch(
        f"/api/v1/actions/{first_action_id}",
        headers=headers,
        json={"status": "done", "notes": "Recovered draft from Google Drive"},
    )
    assert action_res.status_code == 200
    action_data = action_res.json()
    assert action_data["status"] == "done"
    assert action_data["completed_at"] is not None
    assert action_data["notes"] == "Recovered draft from Google Drive"

    # 4. Dynamic replanning -> creates v2 active plan and marks v1 inactive
    replan_res = client.post(
        f"/api/v1/situations/{situation_id}/replan",
        headers=headers,
        json={
            "reason": "Campus lab closed early",
            "new_context": "Borrowing roommate's laptop for 90 minutes",
            "focus_mode": "practical",
        },
    )
    assert replan_res.status_code == 200
    replanned = replan_res.json()
    assert replanned["active_plan"]["version"] == 2
    assert replanned["active_plan"]["replan_reason"] == "Campus lab closed early"
    assert len(replanned["plans"]) == 2
    versions_active = {p["version"]: p["is_active"] for p in replanned["plans"]}
    assert versions_active == {2: True, 1: False}

    # 5. Emotional check-in
    checkin_res = client.post(
        f"/api/v1/situations/{situation_id}/checkins",
        headers=headers,
        json={
            "mood_score": 4,
            "feeling_label": "calmer",
            "what_helped": "Knowing the Drive copy exists",
            "reflection": "Ready to submit from roommate laptop",
        },
    )
    assert checkin_res.status_code == 201
    assert checkin_res.json()["mood_score"] == 4

    checkins_list = client.get(
        f"/api/v1/situations/{situation_id}/checkins",
        headers=headers,
    )
    assert checkins_list.status_code == 200
    assert len(checkins_list.json()) == 1

    # 6. History & status update
    resolve_res = client.patch(
        f"/api/v1/situations/{situation_id}",
        headers=headers,
        json={"status": "resolved"},
    )
    assert resolve_res.status_code == 200
    assert resolve_res.json()["status"] == "resolved"

    history_res = client.get(
        "/api/v1/situations?status=resolved",
        headers=headers,
    )
    assert history_res.status_code == 200
    assert len(history_res.json()) == 1
    assert history_res.json()[0]["id"] == situation_id


def test_user_cannot_access_other_users_situation_or_action(client: TestClient) -> None:
    user_a = _auth_headers(client, "alice@reclaim.app")
    user_b = _auth_headers(client, "bob@reclaim.app")

    create_res = client.post(
        "/api/v1/situations",
        headers=user_a,
        json={
            "scenario": "job-loss",
            "description": "Lost my role today and feel overwhelmed.",
            "available_resources": "Savings and mentor contact",
        },
    )
    assert create_res.status_code == 201
    situation_id = create_res.json()["id"]

    assess_res = client.post(
        f"/api/v1/situations/{situation_id}/assess",
        headers=user_a,
        json={"answers": {}},
    )
    action_id = assess_res.json()["active_plan"]["actions"][0]["id"]

    assert client.get(f"/api/v1/situations/{situation_id}", headers=user_b).status_code == 404
    assert (
        client.patch(
            f"/api/v1/actions/{action_id}",
            headers=user_b,
            json={"status": "done"},
        ).status_code
        == 404
    )
