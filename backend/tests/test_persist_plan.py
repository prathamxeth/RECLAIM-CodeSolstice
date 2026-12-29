import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.main import app
from app.models.recovery import Action, RecoveryPlan
from app.models.situation import Situation, SituationContext


def _register_headers(client: TestClient, email: str) -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/register",
        json={"full_name": "Persist Test", "email": email, "password": "password123"},
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_persist_plan_atomic_fields_idempotency_and_dashboard(client: TestClient) -> None:
    headers = _register_headers(client, "persist-full@reclaim.app")

    payload = {
        "idempotency_key": "stream-req-001",
        "title": "Laptop Crash Before Submission",
        "description": "My laptop crashed before tonight's university deadline.",
        "category": "academic",
        "urgency": "high",
        "plan_title": "Laptop Crash Recovery Plan",
        "summary": "Check cloud backups and notify your instructor immediately.",
        "explanation": "Prioritizes preserving work and communicating early.",
        "sources": [
            {
                "source_id": "plan-src-1",
                "title": "Academic Recovery Playbook",
                "url": "https://reclaim.docs/academic",
                "snippet": "Check cloud revisions before local repairs.",
            }
        ],
        "actions": [
            {
                "title": "Check Google Drive version history",
                "explanation": "Open Drive from your phone or campus PC.",
                "priority": "high",
                "position": 0,
                "sources": [
                    {
                        "source_id": "act-src-1",
                        "title": "Google Docs Version History",
                        "url": "https://support.google.com/docs/answer/190843",
                        "snippet": "Auto-saved revisions remain in the cloud.",
                    }
                ],
            },
            {
                "title": "Email instructor with evidence",
                "explanation": "Share timestamped draft status and error photo.",
                "priority": "medium",
                "position": 1,
                "sources": [],
            },
        ],
    }

    res1 = client.post("/api/v1/situations/persist-plan", headers=headers, json=payload)
    assert res1.status_code == 201
    data1 = res1.json()
    sid = data1["id"]
    plan1 = data1["latest_plan"]
    assert plan1["version"] == 1
    assert plan1["title"] == "Laptop Crash Recovery Plan"
    assert plan1["summary"] == "Check cloud backups and notify your instructor immediately."
    assert plan1["explanation"] == "Prioritizes preserving work and communicating early."
    assert plan1["sources"][0]["source_id"] == "plan-src-1"
    assert len(plan1["actions"]) == 2
    assert plan1["actions"][0]["priority"] == "high"
    assert plan1["actions"][0]["position"] == 0
    assert plan1["actions"][0]["description"] == "Open Drive from your phone or campus PC."
    assert plan1["actions"][0]["sources"][0]["source_id"] == "act-src-1"
    assert plan1["actions"][1]["position"] == 1

    # Idempotent retry with same idempotency_key returns existing situation & plan without duplicates
    res2 = client.post("/api/v1/situations/persist-plan", headers=headers, json=payload)
    assert res2.status_code == 201
    assert res2.json()["id"] == sid
    assert res2.json()["latest_plan"]["id"] == plan1["id"]

    # Complete first action and verify dashboard retrieval
    first_action_id = plan1["actions"][0]["id"]
    assert (
        client.patch(
            f"/api/v1/actions/{first_action_id}",
            headers=headers,
            json={"status": "completed"},
        ).status_code
        == 200
    )

    dash = client.get("/api/v1/dashboard", headers=headers)
    assert dash.status_code == 200
    dd = dash.json()
    assert dd["total_situations"] == 1
    assert dd["total_actions"] == 2
    assert dd["completed_actions"] == 1
    assert dd["overall_progress_percentage"] == 50.0

    # Persisting a v2 plan onto existing situation_id increments version and supports idempotency
    v2_payload = {
        "situation_id": sid,
        "idempotency_key": "stream-req-002",
        "description": payload["description"],
        "plan_title": "Adapted Laptop Recovery Plan",
        "summary": "Switched to roommate laptop.",
        "actions": [{"title": "Export PDF from roommate laptop", "priority": "high"}],
    }
    v2_res = client.post("/api/v1/situations/persist-plan", headers=headers, json=v2_payload)
    assert v2_res.status_code == 201
    assert v2_res.json()["latest_plan"]["version"] == 2

    v2_retry = client.post("/api/v1/situations/persist-plan", headers=headers, json=v2_payload)
    assert v2_retry.status_code == 201
    assert len(v2_retry.json()["plans"]) == 2


def test_persist_plan_rolls_back_on_partial_failure(
    client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    headers = _register_headers(client, "rollback@reclaim.app")

    orig_commit = db_session.commit

    def _boom_on_commit() -> None:
        raise RuntimeError("Simulated DB commit failure mid-transaction")

    monkeypatch.setattr(db_session, "commit", _boom_on_commit)

    with TestClient(app, raise_server_exceptions=False) as safe_client:
        res = safe_client.post(
            "/api/v1/situations/persist-plan",
            headers=headers,
            json={
                "idempotency_key": "fail-key-1",
                "title": "Should roll back completely",
                "description": "This write must leave zero orphan rows.",
                "actions": [
                    {"title": "Step 1", "priority": "high"},
                    {"title": "Step 2", "priority": "medium"},
                ],
            },
        )
    assert res.status_code == 500
    assert res.json()["detail"]["code"] == "internal_server_error"

    monkeypatch.setattr(db_session, "commit", orig_commit)

    assert db_session.scalar(select(func.count(Situation.id))) == 0
    assert db_session.scalar(select(func.count(SituationContext.id))) == 0
    assert db_session.scalar(select(func.count(RecoveryPlan.id))) == 0
    assert db_session.scalar(select(func.count(Action.id))) == 0


def test_persist_plan_cross_user_isolation_and_openapi(client: TestClient) -> None:
    user_a = _register_headers(client, "alice-persist@reclaim.app")
    user_b = _register_headers(client, "bob-persist@reclaim.app")

    res_a = client.post(
        "/api/v1/situations/persist-plan",
        headers=user_a,
        json={
            "idempotency_key": "shared-client-key",
            "title": "Alice private situation",
            "description": "Private details",
            "actions": [{"title": "Private step"}],
        },
    )
    assert res_a.status_code == 201
    sid_a = res_a.json()["id"]

    # Same idempotency_key for User B is isolated to User B's scope
    res_b = client.post(
        "/api/v1/situations/persist-plan",
        headers=user_b,
        json={
            "idempotency_key": "shared-client-key",
            "title": "Bob own situation",
            "description": "Bob details",
            "actions": [{"title": "Bob step"}],
        },
    )
    assert res_b.status_code == 201
    assert res_b.json()["id"] != sid_a

    # User B cannot attach a plan to User A's situation_id
    hijack = client.post(
        "/api/v1/situations/persist-plan",
        headers=user_b,
        json={
            "situation_id": sid_a,
            "description": "Attempted overwrite",
            "actions": [{"title": "Malicious action"}],
        },
    )
    assert hijack.status_code == 404

    openapi = client.get("/openapi.json")
    assert openapi.status_code == 200
    assert "/api/v1/situations/persist-plan" in openapi.json()["paths"]


def test_persist_plan_handles_bff_situation_alias_nulls_and_long_titles(
    client: TestClient,
) -> None:
    headers = _register_headers(client, "bff-edge@reclaim.app")
    long_title = "Very Long AI Plan Title " * 12  # > 200 chars

    res = client.post(
        "/api/v1/situations/persist-plan",
        headers=headers,
        json={
            "idempotency_key": "   ",
            "situation": "My laptop crashed before submission.",
            "category": "",
            "urgency": None,
            "plan_title": long_title,
            "summary": None,
            "sources": None,
            "actions": [
                {
                    "title": long_title,
                    "explanation": None,
                    "priority": "",
                    "sources": None,
                }
            ],
        },
    )
    assert res.status_code == 201
    data = res.json()
    assert data["category"] == "general"
    assert data["urgency"] == "medium"
    assert len(data["latest_plan"]["title"]) == 200
    assert len(data["latest_plan"]["actions"][0]["title"]) == 200
    assert data["latest_plan"]["actions"][0]["priority"] == "medium"
    assert data["latest_plan"]["actions"][0]["description"] == ""
