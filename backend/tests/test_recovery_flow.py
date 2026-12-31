from fastapi.testclient import TestClient

from app.main import app
from app.services.ai_service import AIPlanOutput, AIPlannedAction, get_ai_service


def _register_headers(client: TestClient, email: str, name: str = "User") -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/register",
        json={"name": name, "email": email, "password": "password123"},
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_situations_context_manual_actions_events_checkins_and_dashboard(
    client: TestClient,
) -> None:
    headers = _register_headers(client, "flow@reclaim.app", "Flow User")

    # 1. Create two situations
    sit_1 = client.post(
        "/api/v1/situations",
        headers=headers,
        json={
            "title": "Laptop crashed before deadline",
            "description": "Laptop won't boot and assignment is due tonight.",
            "category": "academic",
            "urgency": "high",
        },
    )
    assert sit_1.status_code == 201
    sit_1_id = sit_1.json()["id"]

    sit_2 = client.post(
        "/api/v1/situations",
        headers=headers,
        json={
            "title": "Missed last train",
            "description": "Stranded at station with low battery.",
            "category": "transit",
            "urgency": "medium",
        },
    )
    assert sit_2.status_code == 201
    sit_2_id = sit_2.json()["id"]

    # 2. Upsert situation_context
    ctx = client.put(
        f"/api/v1/situations/{sit_1_id}/context",
        headers=headers,
        json={
            "available_resources": ["Phone", "Google Drive"],
            "constraints": ["No spare charger"],
            "clarification_answers": {"has_backup": "Yes, Drive sync"},
            "deadline": "2026-12-30T23:59:00Z",
        },
    )
    assert ctx.status_code == 200
    assert ctx.json()["available_resources"] == ["Phone", "Google Drive"]

    # 3. AI plan/replan return explicit 503 when AI service is not configured
    plan_503 = client.post(f"/api/v1/situations/{sit_1_id}/plan", headers=headers)
    assert plan_503.status_code == 503
    assert plan_503.json()["detail"]["code"] == "ai_service_unavailable"

    replan_503 = client.post(
        f"/api/v1/situations/{sit_1_id}/replan",
        headers=headers,
        json={"reason": "Lab closed"},
    )
    assert replan_503.status_code == 503
    assert replan_503.json()["detail"]["code"] == "ai_service_unavailable"

    followup_503 = client.post(
        f"/api/v1/situations/{sit_1_id}/follow-up",
        headers=headers,
        json={"question": "What should I check first?"},
    )
    assert followup_503.status_code == 503
    assert followup_503.json()["detail"]["code"] == "ai_service_unavailable"

    # 4. Manual actions, status transitions, action_events, and reopening
    act_1 = client.post(
        f"/api/v1/situations/{sit_1_id}/actions",
        headers=headers,
        json={"title": "Check Drive backup", "description": "Open on phone", "priority": "high"},
    )
    assert act_1.status_code == 201
    act_1_id = act_1.json()["id"]

    act_2 = client.post(
        f"/api/v1/situations/{sit_1_id}/actions",
        headers=headers,
        json={"title": "Email professor", "description": "Send early heads-up", "priority": "medium"},
    )
    assert act_2.status_code == 201
    act_2_id = act_2.json()["id"]

    # Transition pending -> blocked -> completed -> reopened (in_progress) -> completed
    b_res = client.patch(
        f"/api/v1/actions/{act_1_id}",
        headers=headers,
        json={"status": "blocked", "blocked_reason": "Two-factor prompt on old laptop"},
    )
    assert b_res.status_code == 200
    assert b_res.json()["blocked_reason"] == "Two-factor prompt on old laptop"

    c_res = client.patch(
        f"/api/v1/actions/{act_1_id}",
        headers=headers,
        json={"status": "completed"},
    )
    assert c_res.status_code == 200
    assert c_res.json()["completed_at"] is not None
    assert c_res.json()["blocked_reason"] is None

    reopen_res = client.patch(
        f"/api/v1/actions/{act_1_id}",
        headers=headers,
        json={"status": "in_progress"},
    )
    assert reopen_res.status_code == 200
    assert reopen_res.json()["completed_at"] is None

    done_again = client.patch(
        f"/api/v1/actions/{act_1_id}",
        headers=headers,
        json={"status": "completed"},
    )
    assert done_again.status_code == 200
    assert len(done_again.json()["events"]) == 4

    # 5. Check-ins & resolving situation 2
    ci_res = client.post(
        f"/api/v1/situations/{sit_1_id}/check-ins",
        headers=headers,
        json={"mood": "focused", "optional_feedback": "Drive copy confirmed"},
    )
    assert ci_res.status_code == 201

    ci_list = client.get(f"/api/v1/situations/{sit_1_id}/check-ins", headers=headers)
    assert ci_list.status_code == 200
    assert len(ci_list.json()) == 1

    resolve_res = client.patch(
        f"/api/v1/situations/{sit_2_id}",
        headers=headers,
        json={"status": "resolved"},
    )
    assert resolve_res.status_code == 200

    # 6. Dashboard calculations (1 of 2 actions completed => 50.0%)
    dash = client.get("/api/v1/dashboard", headers=headers)
    assert dash.status_code == 200
    dash_data = dash.json()
    assert dash_data["total_situations"] == 2
    assert dash_data["active_situations"] == 1
    assert dash_data["resolved_situations"] == 1
    assert dash_data["total_actions"] == 2
    assert dash_data["completed_actions"] == 1
    assert dash_data["pending_actions"] == 1
    assert dash_data["overall_progress_percentage"] == 50.0

    # Delete action 2 and delete situation 2
    assert client.delete(f"/api/v1/actions/{act_2_id}", headers=headers).status_code == 204
    assert client.delete(f"/api/v1/situations/{sit_2_id}", headers=headers).status_code == 204


def test_ai_replan_preserves_completed_actions_when_service_connected(
    client: TestClient,
) -> None:
    class _StubAIService:
        def generate_plan(self, situation, context, additional_notes=None):
            return AIPlanOutput(
                title="Initial AI Plan",
                summary="Initial AI plan",
                explanation="Grounded in test steps",
                actions=[
                    AIPlannedAction(title="Step A", description="Do A", priority="high", position=0),
                    AIPlannedAction(title="Step B", description="Do B", priority="medium", position=1),
                ],
            )

        def replan(self, situation, context, current_plan, reason, new_constraints, additional_notes=None):
            return AIPlanOutput(
                title="Replanned AI Plan",
                summary=f"Replanned: {reason}",
                actions=[
                    AIPlannedAction(title="Step C", description="New step", priority="high", position=0),
                ],
            )

    headers = _register_headers(client, "aihook@reclaim.app")
    sit = client.post(
        "/api/v1/situations",
        headers=headers,
        json={
            "title": "AI hook test",
            "description": "Testing connected AI replanning",
            "category": "work",
            "urgency": "high",
        },
    ).json()
    sit_id = sit["id"]

    app.dependency_overrides[get_ai_service] = lambda: _StubAIService()
    try:
        v1 = client.post(f"/api/v1/situations/{sit_id}/plan", headers=headers)
        assert v1.status_code == 201
        assert v1.json()["version"] == 1
        first_action_id = v1.json()["actions"][0]["id"]

        client.patch(
            f"/api/v1/actions/{first_action_id}",
            headers=headers,
            json={"status": "completed"},
        )

        v2 = client.post(
            f"/api/v1/situations/{sit_id}/replan",
            headers=headers,
            json={"reason": "Schedule changed"},
        )
        assert v2.status_code == 201
        v2_data = v2.json()
        assert v2_data["version"] == 2
        assert [a["title"] for a in v2_data["actions"]] == ["Step A", "Step C"]
        assert v2_data["actions"][0]["status"] == "completed"
        assert v2_data["actions"][1]["status"] == "pending"
    finally:
        app.dependency_overrides.pop(get_ai_service, None)


def test_cross_user_isolation_and_openapi_docs(client: TestClient) -> None:
    user_a = _register_headers(client, "alice@reclaim.app", "Alice")
    user_b = _register_headers(client, "bob@reclaim.app", "Bob")

    sit = client.post(
        "/api/v1/situations",
        headers=user_a,
        json={
            "title": "Alice crisis",
            "description": "Private crisis details",
            "category": "personal",
            "urgency": "high",
        },
    ).json()
    sit_id = sit["id"]
    action = client.post(
        f"/api/v1/situations/{sit_id}/actions",
        headers=user_a,
        json={"title": "Private step"},
    ).json()

    assert client.get(f"/api/v1/situations/{sit_id}", headers=user_b).status_code == 404
    assert client.patch(f"/api/v1/situations/{sit_id}", headers=user_b, json={"title": "Hack"}).status_code == 404
    assert client.delete(f"/api/v1/situations/{sit_id}", headers=user_b).status_code == 404
    assert client.put(f"/api/v1/situations/{sit_id}/context", headers=user_b, json={}).status_code == 404
    assert client.get(f"/api/v1/situations/{sit_id}/plan", headers=user_b).status_code == 404
    assert client.post(f"/api/v1/situations/{sit_id}/check-ins", headers=user_b, json={"mood": "calm"}).status_code == 404
    assert client.patch(f"/api/v1/actions/{action['id']}", headers=user_b, json={"status": "completed"}).status_code == 404
    assert client.delete(f"/api/v1/actions/{action['id']}", headers=user_b).status_code == 404
    assert client.post(f"/api/v1/situations/{sit_id}/follow-up", headers=user_b, json={"question": "Probe"}).status_code == 404

    assert client.get("/docs").status_code == 200
    openapi = client.get("/openapi.json")
    assert openapi.status_code == 200
    paths = openapi.json()["paths"]
    for expected in [
        "/health",
        "/api/v1/auth/register",
        "/api/v1/auth/login",
        "/api/v1/auth/refresh",
        "/api/v1/auth/logout",
        "/api/v1/users/me",
        "/api/v1/situations",
        "/api/v1/situations/{situation_id}/context",
        "/api/v1/situations/{situation_id}/plan",
        "/api/v1/situations/{situation_id}/replan",
        "/api/v1/situations/{situation_id}/follow-up",
        "/api/v1/situations/{situation_id}/actions",
        "/api/v1/actions/{action_id}",
        "/api/v1/situations/{situation_id}/check-ins",
        "/api/v1/dashboard",
    ]:
        assert expected in paths


def test_minimal_situation_payload_matches_bff_recovery_api(client: TestClient) -> None:
    headers = _register_headers(client, "minimal-sit@reclaim.app", "Minimal")
    res = client.post(
        "/api/v1/situations",
        headers=headers,
        json={
            "title": "Laptop crashed before submission",
            "description": "Laptop crashed before submission and deadline is tonight.",
        },
    )
    assert res.status_code == 201
    data = res.json()
    assert data["category"] == "general"
    assert data["urgency"] == "medium"
    assert data["status"] == "active"


def test_invalid_request_handling_returns_422(client: TestClient) -> None:
    bad_reg = client.post(
        "/api/v1/auth/register",
        json={"name": "Bad", "email": "not-an-email", "password": "123"},
    )
    assert bad_reg.status_code == 422

    headers = _register_headers(client, "invalid@reclaim.app", "Valid User")

    assert (
        client.get("/api/v1/situations/not-a-uuid", headers=headers).status_code == 422
    )
    assert (
        client.post(
            "/api/v1/situations",
            headers=headers,
            json={"title": "", "description": "x", "category": "tech", "urgency": "high"},
        ).status_code
        == 422
    )

    sit_id = client.post(
        "/api/v1/situations",
        headers=headers,
        json={
            "title": "Valid",
            "description": "Valid situation",
            "category": "tech",
            "urgency": "high",
        },
    ).json()["id"]

    assert (
        client.patch(
            f"/api/v1/situations/{sit_id}",
            headers=headers,
            json={"status": "invalid_status"},
        ).status_code
        == 422
    )

    action_id = client.post(
        f"/api/v1/situations/{sit_id}/actions",
        headers=headers,
        json={"title": "Step"},
    ).json()["id"]

    assert (
        client.patch(
            f"/api/v1/actions/{action_id}",
            headers=headers,
            json={"status": "nonexistent_status"},
        ).status_code
        == 422
    )


def test_checkins_support_all_12_spark_moods_and_newest_first_history(
    client: TestClient,
) -> None:
    headers = _register_headers(client, "sparkmoods@reclaim.app", "Mood User")
    sit_id = client.post(
        "/api/v1/situations",
        headers=headers,
        json={
            "title": "Emotional check-in history test",
            "description": "Verifying all 12 Spark moods persist cleanly.",
            "category": "personal",
            "urgency": "medium",
        },
    ).json()["id"]

    spark_moods = [
        "overwhelmed",
        "steady",
        "relieved",
        "anxious",
        "calm",
        "frustrated",
        "hopeful",
        "exhausted",
        "focused",
        "uncertain",
        "grateful",
        "determined",
    ]
    for idx, mood in enumerate(spark_moods):
        res = client.post(
            f"/api/v1/situations/{sit_id}/check-ins",
            headers=headers,
            json={
                "mood": mood,
                "optional_feedback": f"Reflection entry {idx + 1}",
            },
        )
        assert res.status_code == 201
        body = res.json()
        assert body["mood"] == mood
        assert body["optional_feedback"] == f"Reflection entry {idx + 1}"

    history = client.get(f"/api/v1/situations/{sit_id}/check-ins", headers=headers)
    assert history.status_code == 200
    items = history.json()
    assert len(items) == 12
    assert {item["mood"] for item in items} == set(spark_moods)
    # Ordered newest-first
    timestamps = [item["created_at"] for item in items]
    assert timestamps == sorted(timestamps, reverse=True)
