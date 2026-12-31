from pathlib import Path
import uuid

from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory
from fastapi.testclient import TestClient
import httpx
import pytest
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.recovery import ConversationMessage
from app.models.situation import Situation
from app.models.user import User


@pytest.fixture(autouse=True)
def _clear_settings_cache() -> None:
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def _register_headers(client: TestClient, email: str, name: str = "Conv User") -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/register",
        json={"name": name, "email": email, "password": "password123"},
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _create_situation_with_plan(client: TestClient, headers: dict[str, str]) -> tuple[str, str]:
    res = client.post(
        "/api/v1/situations/persist-plan",
        headers=headers,
        json={
            "title": "Scholarship payment failed before deadline",
            "description": "My scholarship portal payment failed and deadline is tonight.",
            "category": "scholarships_exams_applications",
            "urgency": "high",
            "summary": "Verify transaction status and escalate with reference ID.",
            "context": {
                "available_resources": ["Phone", "Bank app"],
                "constraints": ["No laptop access"],
            },
            "actions": [
                {
                    "title": "Check bank debit status",
                    "description": "Open banking app to confirm pending/failed status.",
                    "priority": "high",
                    "position": 0,
                }
            ],
        },
    )
    assert res.status_code == 201
    body = res.json()
    return body["id"], body["latest_plan"]["actions"][0]["id"]


def test_alembic_single_head_and_isolated_sqlite_upgrade_downgrade(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    backend_dir = Path(__file__).resolve().parents[1]
    alembic_cfg = Config(str(backend_dir / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(backend_dir / "alembic"))
    db_file = tmp_path / "isolated_alembic.db"
    db_url = f"sqlite+pysqlite:///{db_file.as_posix()}"
    monkeypatch.setenv("DATABASE_URL", db_url)
    get_settings.cache_clear()
    alembic_cfg.set_main_option("sqlalchemy.url", db_url)

    script = ScriptDirectory.from_config(alembic_cfg)
    assert script.get_heads() == ["a4e9b2c1d703"]

    command.upgrade(alembic_cfg, "head")
    engine = create_engine(db_url)
    try:
        inspector = inspect(engine)
        tables = set(inspector.get_table_names())
        assert "conversation_messages" in tables
        sit_cols = {col["name"] for col in inspector.get_columns("situations")}
        assert {
            "helpfulness_rating",
            "resolution_outcome",
            "resolution_feedback",
            "resolution_mood",
            "resolved_at",
        }.issubset(sit_cols)
        with engine.connect() as conn:
            ver = conn.execute(text("SELECT version_num FROM alembic_version")).scalar_one()
            assert ver == "a4e9b2c1d703"
    finally:
        engine.dispose()

    command.downgrade(alembic_cfg, "f1874f62662f")
    command.upgrade(alembic_cfg, "head")


def test_conversation_auth_isolation_and_input_validation(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("AI_SERVICE_URL", raising=False)
    owner_headers = _register_headers(client, "conv-owner@example.com", "Owner")
    other_headers = _register_headers(client, "conv-other@example.com", "Other")
    sit_id, action_id = _create_situation_with_plan(client, owner_headers)
    other_sit_id, other_action_id = _create_situation_with_plan(client, other_headers)

    assert client.get(f"/api/v1/situations/{sit_id}/messages").status_code == 401
    assert (
        client.post(
            f"/api/v1/situations/{sit_id}/messages",
            json={"content": "Hi"},
        ).status_code
        == 401
    )

    # Cross-user isolation
    assert client.get(f"/api/v1/situations/{sit_id}/messages", headers=other_headers).status_code == 404
    assert (
        client.post(
            f"/api/v1/situations/{sit_id}/messages",
            headers=other_headers,
            json={"content": "Hi"},
        ).status_code
        == 404
    )
    assert (
        client.post(
            f"/api/v1/situations/{sit_id}/resolve",
            headers=other_headers,
            json={"skip_feedback": True},
        ).status_code
        == 404
    )

    # Cross-situation milestone_action_id rejected
    assert (
        client.post(
            f"/api/v1/situations/{sit_id}/messages",
            headers=owner_headers,
            json={"content": "Help", "milestone_action_id": other_action_id},
        ).status_code
        == 404
    )
    assert other_sit_id != sit_id

    # Role spoofing and blank content rejected (extra="forbid")
    assert (
        client.post(
            f"/api/v1/situations/{sit_id}/messages",
            headers=owner_headers,
            json={"content": "Spoof attempt", "role": "assistant"},
        ).status_code
        == 422
    )
    assert (
        client.post(
            f"/api/v1/situations/{sit_id}/messages",
            headers=owner_headers,
            json={"content": "   "},
        ).status_code
        == 422
    )
    assert action_id


def test_three_phase_turn_idempotency_cursor_and_503_recovery(
    client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    headers = _register_headers(client, "conv-turns@example.com", "Turns User")
    sit_id, action_id = _create_situation_with_plan(client, headers)

    # 1. Provider fails on first attempt -> 503, but user message stays persisted cleanly
    monkeypatch.delenv("AI_SERVICE_URL", raising=False)
    get_settings.cache_clear()
    fail_res = client.post(
        f"/api/v1/situations/{sit_id}/messages",
        headers=headers,
        json={
            "content": "My portal payment failed and I only have my phone.",
            "language_code": "en-IN",
            "milestone_action_id": action_id,
            "idempotency_key": "turn-1",
        },
    )
    assert fail_res.status_code == 503
    assert fail_res.json()["detail"]["code"] == "ai_service_unavailable"

    history_after_fail = client.get(f"/api/v1/situations/{sit_id}/messages", headers=headers)
    assert history_after_fail.status_code == 200
    assert len(history_after_fail.json()) == 1
    assert history_after_fail.json()[0]["role"] == "user"

    # 2. Retry same idempotency_key once AI is live -> completes turn without duplicate user row
    monkeypatch.setenv("AI_SERVICE_URL", "https://ai.example.test")
    monkeypatch.setenv("AI_SERVICE_API_KEY", "test-ai-key")
    get_settings.cache_clear()
    converse_calls: list[dict] = []

    def _fake_post(url: str, json: dict, timeout: float, headers: dict | None = None) -> httpx.Response:
        assert not db_session.in_transaction(), "DB transaction must not stay open during AI call"
        converse_calls.append(json)
        turn_num = len(converse_calls)
        return httpx.Response(
            200,
            request=httpx.Request("POST", url),
            json={
                "acknowledgment": "Got it.",
                "response": f"Assistant response #{turn_num}",
                "clarification_question": "Do you have the bank UTR reference?"
                if turn_num == 1
                else None,
                "suggested_next_action": "Download failed payment screenshot",
                "citations": [
                    {
                        "title": "NSP Grievance Portal",
                        "url": "https://scholarships.gov.in/",
                        "excerpt": "Attach UTR and payment timestamp.",
                    }
                ],
                "needs_replan": turn_num == 1,
                "needs_resolution_confirmation": turn_num == 2,
                "category": "scholarships_exams_applications",
                "urgency": "high",
                "safety_concern": False,
                "language": "en-IN",
            },
        )

    monkeypatch.setattr(httpx, "post", _fake_post)

    retry_ok = client.post(
        f"/api/v1/situations/{sit_id}/messages",
        headers=headers,
        json={
            "content": "My portal payment failed and I only have my phone.",
            "language_code": "en-IN",
            "milestone_action_id": action_id,
            "idempotency_key": "turn-1",
        },
    )
    assert retry_ok.status_code == 201
    t1 = retry_ok.json()
    assert t1["idempotent_replay"] is False
    assert t1["user_message"]["role"] == "user"
    assert t1["assistant_message"]["role"] == "assistant"
    assert t1["assistant_message"]["content"] == "Assistant response #1"
    assert t1["assistant_message"]["clarification"] == "Do you have the bank UTR reference?"
    assert t1["assistant_message"]["suggested_next_milestone"] == "Download failed payment screenshot"
    assert t1["assistant_message"]["plan_update_recommended"] is True
    assert t1["assistant_message"]["resolution_confirmation_requested"] is False
    assert len(t1["assistant_message"]["sources"]) == 1
    assert len(converse_calls) == 1

    # 3. Exact idempotent replay -> no new AI call, no duplicate rows
    replay_res = client.post(
        f"/api/v1/situations/{sit_id}/messages",
        headers=headers,
        json={
            "content": "My portal payment failed and I only have my phone.",
            "idempotency_key": "turn-1",
        },
    )
    assert replay_res.status_code == 201
    assert replay_res.json()["idempotent_replay"] is True
    assert replay_res.json()["assistant_message"]["id"] == t1["assistant_message"]["id"]
    assert len(converse_calls) == 1

    # 4. Second turn receives turn-1 history and does NOT mutate checklist actions
    turn2_res = client.post(
        f"/api/v1/situations/{sit_id}/messages",
        headers=headers,
        json={
            "content": "Yes I found the UTR, looks resolved now.",
            "idempotency_key": "turn-2",
        },
    )
    assert turn2_res.status_code == 201
    assert len(converse_calls) == 2
    assert len(converse_calls[1]["history"]) == 2
    assert turn2_res.json()["assistant_message"]["resolution_confirmation_requested"] is True

    # Milestones untouched
    sit_detail = client.get(f"/api/v1/situations/{sit_id}", headers=headers).json()
    assert len(sit_detail["latest_plan"]["actions"]) == 1
    assert sit_detail["latest_plan"]["actions"][0]["status"] == "pending"

    # 5. Chronological listing + cursor pagination (after & before)
    all_msgs = client.get(f"/api/v1/situations/{sit_id}/messages", headers=headers).json()
    assert [m["role"] for m in all_msgs] == ["user", "assistant", "user", "assistant"]

    after_first = client.get(
        f"/api/v1/situations/{sit_id}/messages",
        headers=headers,
        params={"after": all_msgs[0]["id"], "limit": 2},
    ).json()
    assert [m["id"] for m in after_first] == [all_msgs[1]["id"], all_msgs[2]["id"]]

    before_last = client.get(
        f"/api/v1/situations/{sit_id}/messages",
        headers=headers,
        params={"before": all_msgs[3]["id"]},
    ).json()
    assert [m["id"] for m in before_last] == [
        all_msgs[0]["id"],
        all_msgs[1]["id"],
        all_msgs[2]["id"],
    ]


def test_db_unique_constraint_prevents_duplicate_turn_roles(db_session: Session) -> None:
    user = User(name="U", email="uniq@example.com", password_hash="hash")
    db_session.add(user)
    db_session.flush()
    sit = Situation(
        user_id=user.id,
        title="Test",
        description="Test description",
        category="general",
        urgency="medium",
    )
    db_session.add(sit)
    db_session.flush()

    db_session.add(
        ConversationMessage(
            situation_id=sit.id,
            role="user",
            content="First",
            idempotency_key="same-key",
        )
    )
    db_session.commit()

    db_session.add(
        ConversationMessage(
            situation_id=sit.id,
            role="user",
            content="Duplicate",
            idempotency_key="same-key",
        )
    )
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


def test_post_resolution_optional_feedback_skip_and_openapi(client: TestClient) -> None:
    headers = _register_headers(client, "conv-resolve@example.com", "Resolve User")
    sit1_id, _ = _create_situation_with_plan(client, headers)
    sit2_id, _ = _create_situation_with_plan(client, headers)

    # Full optional feedback via POST /resolve
    res1 = client.post(
        f"/api/v1/situations/{sit1_id}/resolve",
        headers=headers,
        json={
            "helpfulness_rating": 5,
            "resolution_outcome": "resolved_with_plan",
            "resolution_feedback": "Clear steps helped me file in time.",
            "resolution_mood": "relieved",
        },
    )
    assert res1.status_code == 200
    body1 = res1.json()
    assert body1["status"] == "resolved"
    assert body1["helpfulness_rating"] == 5
    assert body1["resolution_outcome"] == "resolved_with_plan"
    assert body1["resolution_feedback"] == "Clear steps helped me file in time."
    assert body1["resolution_mood"] == "relieved"
    assert body1["resolved_at"] is not None

    # Skip feedback via POST /resolve
    res2 = client.post(
        f"/api/v1/situations/{sit2_id}/resolve",
        headers=headers,
        json={"skip_feedback": True},
    )
    assert res2.status_code == 200
    body2 = res2.json()
    assert body2["status"] == "resolved"
    assert body2["helpfulness_rating"] is None
    assert body2["resolution_mood"] is None
    assert body2["resolved_at"] is not None

    # Invalid rating rejected (1..5)
    bad_rating = client.post(
        f"/api/v1/situations/{sit2_id}/resolve",
        headers=headers,
        json={"helpfulness_rating": 6},
    )
    assert bad_rating.status_code == 422

    # Reopen clears resolved_at; existing check-ins still work unchanged
    reopened = client.patch(
        f"/api/v1/situations/{sit2_id}",
        headers=headers,
        json={"status": "active"},
    )
    assert reopened.status_code == 200
    assert reopened.json()["status"] == "active"
    assert reopened.json()["resolved_at"] is None

    ci = client.post(
        f"/api/v1/situations/{sit1_id}/check-ins",
        headers=headers,
        json={"mood": "relieved", "optional_feedback": "Still feeling steady."},
    )
    assert ci.status_code == 201

    paths = client.get("/openapi.json").json()["paths"]
    assert "/api/v1/situations/{situation_id}/messages" in paths
    assert "/api/v1/situations/{situation_id}/resolve" in paths
