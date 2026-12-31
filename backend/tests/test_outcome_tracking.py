from pathlib import Path
import uuid

from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory
from fastapi.testclient import TestClient
import httpx
import pytest
from sqlalchemy import create_engine, inspect, text

from app.api.ai_rag import ReplanAdapterRequest
from app.core.config import get_settings


@pytest.fixture(autouse=True)
def _clear_settings_cache() -> None:
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def _register_headers(client: TestClient, email: str, name: str = "Outcome User") -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/register",
        json={"name": name, "email": email, "password": "password123"},
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _create_situation_and_actions(client: TestClient, headers: dict[str, str]) -> tuple[str, list[str]]:
    sit = client.post(
        "/api/v1/situations",
        headers=headers,
        json={
            "title": "Scholarship portal fee stuck",
            "description": "Payment debited but portal still shows pending before deadline.",
            "category": "scholarships_exams_applications",
            "urgency": "high",
        },
    )
    assert sit.status_code == 201
    sit_id = sit.json()["id"]

    action_ids: list[str] = []
    for title in ("Download bank receipt", "Submit portal ticket", "Visit nodal desk", "Email dean"):
        res = client.post(
            f"/api/v1/situations/{sit_id}/actions",
            headers=headers,
            json={"title": title, "description": f"Steps for {title}", "priority": "high"},
        )
        assert res.status_code == 201
        action_ids.append(res.json()["id"])
    return sit_id, action_ids


def test_disposable_sqlite_migration_upgrade_downgrade_upgrade_preserves_rows(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    backend_dir = Path(__file__).resolve().parents[1]
    alembic_cfg = Config(str(backend_dir / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(backend_dir / "alembic"))
    db_file = tmp_path / "outcome_migration.db"
    db_url = f"sqlite+pysqlite:///{db_file.as_posix()}"
    monkeypatch.setenv("DATABASE_URL", db_url)
    get_settings.cache_clear()
    alembic_cfg.set_main_option("sqlalchemy.url", db_url)

    script = ScriptDirectory.from_config(alembic_cfg)
    assert script.get_heads() == ["a4e9b2c1d703"]

    # Seed pre-existing action at 9c4d8e2a1b3f, then upgrade -> downgrade -> upgrade
    command.upgrade(alembic_cfg, "9c4d8e2a1b3f")
    engine = create_engine(db_url)
    uid = uuid.uuid4().hex
    sid = uuid.uuid4().hex
    pid = uuid.uuid4().hex
    aid = uuid.uuid4().hex
    try:
        with engine.begin() as conn:
            conn.execute(
                text(
                    "INSERT INTO users (id, name, email, password_hash, onboarding_completed, created_at, updated_at) "
                    "VALUES (:id, 'Mig', 'mig@example.com', 'hash', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
                ),
                {"id": uid},
            )
            conn.execute(
                text(
                    "INSERT INTO situations (id, user_id, title, description, category, urgency, status, created_at, updated_at) "
                    "VALUES (:id, :uid, 'T', 'Desc', 'general', 'medium', 'active', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
                ),
                {"id": sid, "uid": uid},
            )
            conn.execute(
                text(
                    "INSERT INTO recovery_plans (id, situation_id, version, summary, sources, created_at) "
                    "VALUES (:id, :sid, 1, 'Sum', '[]', CURRENT_TIMESTAMP)"
                ),
                {"id": pid, "sid": sid},
            )
            conn.execute(
                text(
                    "INSERT INTO actions (id, plan_id, title, description, priority, status, position, sources, created_at) "
                    "VALUES (:id, :pid, 'Legacy step', '', 'medium', 'pending', 0, '[]', CURRENT_TIMESTAMP)"
                ),
                {"id": aid, "pid": pid},
            )

        command.upgrade(alembic_cfg, "head")
        cols = {c["name"]: c for c in inspect(engine).get_columns("actions")}
        assert "was_helpful" in cols and cols["was_helpful"]["nullable"] is True
        assert "outcome_note" in cols and cols["outcome_note"]["nullable"] is True
        with engine.connect() as conn:
            ver = conn.execute(text("SELECT version_num FROM alembic_version")).scalar_one()
            assert ver == "a4e9b2c1d703"
            row = conn.execute(
                text("SELECT title, was_helpful, outcome_note FROM actions WHERE id = :id"),
                {"id": aid},
            ).one()
            assert row[0] == "Legacy step"
            assert row[1] is None and row[2] is None

        command.downgrade(alembic_cfg, "9c4d8e2a1b3f")
        cols_down = {c["name"] for c in inspect(engine).get_columns("actions")}
        assert "was_helpful" not in cols_down
        assert "outcome_note" not in cols_down

        command.upgrade(alembic_cfg, "head")
        with engine.connect() as conn:
            ver_re = conn.execute(text("SELECT version_num FROM alembic_version")).scalar_one()
            assert ver_re == "a4e9b2c1d703"
            row_re = conn.execute(text("SELECT title FROM actions WHERE id = :id"), {"id": aid}).one()
            assert row_re[0] == "Legacy step"
    finally:
        engine.dispose()


def test_action_outcomes_validation_and_checkbox_does_not_auto_resolve(
    client: TestClient,
) -> None:
    headers = _register_headers(client, "outcomes@reclaim.app")
    sit_id, action_ids = _create_situation_and_actions(client, headers)
    a_helpful, a_failed, a_blocked, a_skipped = action_ids

    # Validation: reject whitespace-only and >1000 char outcome_note
    assert (
        client.patch(
            f"/api/v1/actions/{a_helpful}",
            headers=headers,
            json={"outcome_note": "   "},
        ).status_code
        == 422
    )
    assert (
        client.patch(
            f"/api/v1/actions/{a_helpful}",
            headers=headers,
            json={"outcome_note": ""},
        ).status_code
        == 422
    )
    assert (
        client.patch(
            f"/api/v1/actions/{a_helpful}",
            headers=headers,
            json={"outcome_note": "x" * 1001},
        ).status_code
        == 422
    )

    # Completed + unhelpful distinction (trimmed outcome_note)
    r_unhelpful_done = client.patch(
        f"/api/v1/actions/{a_helpful}",
        headers=headers,
        json={
            "status": "completed",
            "was_helpful": False,
            "outcome_note": "  Downloaded receipt, but portal still failed.  ",
        },
    )
    assert r_unhelpful_done.status_code == 200
    assert r_unhelpful_done.json()["status"] == "completed"
    assert r_unhelpful_done.json()["was_helpful"] is False
    assert r_unhelpful_done.json()["outcome_note"] == "Downloaded receipt, but portal still failed."

    # Mark helpful separately
    r_helpful = client.patch(
        f"/api/v1/actions/{a_helpful}",
        headers=headers,
        json={"was_helpful": True},
    )
    assert r_helpful.status_code == 200
    assert r_helpful.json()["was_helpful"] is True
    assert r_helpful.json()["outcome_note"] == "Downloaded receipt, but portal still failed."

    # Blocked -> Failed preserves blocker context in outcome_note
    r_blocked = client.patch(
        f"/api/v1/actions/{a_blocked}",
        headers=headers,
        json={"status": "blocked", "blocked_reason": "Office closed after 5 PM"},
    )
    assert r_blocked.status_code == 200
    assert r_blocked.json()["blocked_reason"] == "Office closed after 5 PM"

    r_failed = client.patch(
        f"/api/v1/actions/{a_failed}",
        headers=headers,
        json={
            "status": "failed",
            "was_helpful": False,
            "outcome_note": "Portal ticket returned 500 error",
        },
    )
    assert r_failed.status_code == 200
    assert r_failed.json()["status"] == "failed"
    assert r_failed.json()["events"][0]["new_status"] == "failed"

    r_skipped = client.patch(
        f"/api/v1/actions/{a_skipped}",
        headers=headers,
        json={"status": "skipped", "outcome_note": "Already escalated in person"},
    )
    assert r_skipped.status_code == 200
    assert r_skipped.json()["status"] == "skipped"

    # Completing all checkboxes never auto-resolves situation.status
    for aid in action_ids:
        assert (
            client.patch(
                f"/api/v1/actions/{aid}",
                headers=headers,
                json={"status": "completed"},
            ).status_code
            == 200
        )
    sit_detail = client.get(f"/api/v1/situations/{sit_id}", headers=headers).json()
    assert sit_detail["status"] == "active"
    assert sit_detail["resolved_at"] is None


def test_outcome_aware_replan_forwards_8_fields_preserves_history_and_rolls_back_on_error(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    captured_replan_payloads: list[dict] = []
    fail_replan = False

    def _fake_post(url: str, json: dict, timeout: float, headers: dict | None = None) -> httpx.Response:
        req = httpx.Request("POST", url)
        if url.endswith("/replan"):
            captured_replan_payloads.append(json)
            # Validate compatibility with Ayush's 77ac8b9 ReplanAdapterRequest schema
            ReplanAdapterRequest.model_validate(json)
            if fail_replan:
                return httpx.Response(503, request=req)
            return httpx.Response(
                200,
                request=req,
                json={
                    "title": "Adapted Fee Escalation Plan",
                    "summary": "Escalates around portal outage and evening closure.",
                    "actions": [
                        {
                            "title": "Email grievance cell with UTR receipt",
                            "explanation": "Attach bank UTR from another mail client.",
                            "priority": "high",
                        }
                    ],
                },
            )
        if url.endswith("/converse"):
            return httpx.Response(
                200,
                request=req,
                json={
                    "acknowledgment": "Understood.",
                    "response": "Keep your UTR screenshot ready.",
                    "citations": [],
                },
            )
        raise AssertionError(f"Unexpected URL: {url}")

    monkeypatch.setenv("AI_SERVICE_URL", "https://ai.reclaim.internal")
    monkeypatch.setenv("AI_SERVICE_API_KEY", "test-ai-key")
    get_settings.cache_clear()
    monkeypatch.setattr(httpx, "post", _fake_post)

    headers = _register_headers(client, "replan-outcomes@reclaim.app")
    other_headers = _register_headers(client, "other-outcomes@reclaim.app")
    sit_id, action_ids = _create_situation_and_actions(client, headers)
    a_done, a_failed, a_blocked, a_skipped = action_ids

    client.patch(
        f"/api/v1/actions/{a_done}",
        headers=headers,
        json={"status": "completed", "was_helpful": True, "outcome_note": "UTR clearly visible"},
    )
    client.patch(
        f"/api/v1/actions/{a_failed}",
        headers=headers,
        json={"status": "failed", "was_helpful": False, "outcome_note": "Grievance form crashed"},
    )
    client.patch(
        f"/api/v1/actions/{a_blocked}",
        headers=headers,
        json={"status": "blocked", "blocked_reason": "Desk closed until Monday"},
    )
    client.patch(
        f"/api/v1/actions/{a_skipped}",
        headers=headers,
        json={"status": "skipped", "outcome_note": "Dean away on leave"},
    )

    # Record a conversation turn before replanning
    msg_res = client.post(
        f"/api/v1/situations/{sit_id}/messages",
        headers=headers,
        json={
            "content": "The ticket portal crashed on submit.",
            "language_code": "en-IN",
            "idempotency_key": "turn-outcome-1",
        },
    )
    assert msg_res.status_code == 201
    assert msg_res.json()["idempotent_replay"] is False
    # Duplicate idempotency replay
    msg_replay = client.post(
        f"/api/v1/situations/{sit_id}/messages",
        headers=headers,
        json={
            "content": "The ticket portal crashed on submit.",
            "language_code": "en-IN",
            "idempotency_key": "turn-outcome-1",
        },
    )
    assert msg_replay.status_code == 201
    assert msg_replay.json()["idempotent_replay"] is True

    # Cross-user isolation (404)
    assert (
        client.patch(
            f"/api/v1/actions/{a_done}",
            headers=other_headers,
            json={"status": "failed"},
        ).status_code
        == 404
    )
    assert (
        client.post(
            f"/api/v1/situations/{sit_id}/replan",
            headers=other_headers,
            json={"reason": "Hijack"},
        ).status_code
        == 404
    )
    assert (
        client.post(
            f"/api/v1/situations/{sit_id}/resolve",
            headers=other_headers,
            json={"confirmed": True},
        ).status_code
        == 404
    )

    # Failed replan preserves v1 plan and situation status
    fail_replan = True
    failed_rp = client.post(
        f"/api/v1/situations/{sit_id}/replan",
        headers=headers,
        json={"reason": "Portal form broken"},
    )
    assert failed_rp.status_code == 503
    sit_after_fail = client.get(f"/api/v1/situations/{sit_id}", headers=headers).json()
    assert sit_after_fail["status"] == "active"
    assert len(sit_after_fail["plans"]) == 1
    assert sit_after_fail["latest_plan"]["version"] == 1

    # Successful replan forwards all 8 structured fields and preserves v1 + messages
    fail_replan = False
    rp_res = client.post(
        f"/api/v1/situations/{sit_id}/replan",
        headers=headers,
        json={
            "reason": "Portal ticket failed after payment",
            "new_constraints": ["Weekend closure", "Phone only"],
            "user_feedback": "Need an email escalation alternative",
        },
    )
    assert rp_res.status_code == 201
    v2 = rp_res.json()
    assert v2["version"] == 2
    assert v2["actions"][0]["title"] == "Download bank receipt"
    assert v2["actions"][0]["status"] == "completed"
    assert v2["actions"][0]["was_helpful"] is True
    assert v2["actions"][0]["outcome_note"] == "UTR clearly visible"

    sent = captured_replan_payloads[-1]
    assert sent["completed_actions"] == ["Download bank receipt"]
    assert sent["helpful_actions"] == ["Download bank receipt (UTR clearly visible)"]
    assert sent["unhelpful_actions"] == ["Submit portal ticket (Grievance form crashed)"]
    assert sent["failed_actions"] == ["Submit portal ticket (Grievance form crashed)"]
    assert sent["blocked_actions"] == [{"title": "Visit nodal desk", "blocked_reason": "Desk closed until Monday"}]
    assert sent["skipped_actions"] == ["Email dean (Dean away on leave)"]
    assert sent["user_feedback"] == "Need an email escalation alternative"
    assert sent["new_constraints"] == "Weekend closure, Phone only"

    # Explicit confirmation / reopening persistence + historical preservation
    unconfirmed = client.post(
        f"/api/v1/situations/{sit_id}/resolve",
        headers=headers,
        json={"confirmed": False, "resolution_outcome": "resolved"},
    )
    assert unconfirmed.status_code == 200
    assert unconfirmed.json()["status"] == "active"
    assert unconfirmed.json()["resolved_at"] is None

    confirmed = client.post(
        f"/api/v1/situations/{sit_id}/resolve",
        headers=headers,
        json={"confirmed": True, "helpfulness_rating": 5, "resolution_outcome": "resolved"},
    )
    assert confirmed.status_code == 200
    assert confirmed.json()["status"] == "resolved"
    assert confirmed.json()["resolved_at"] is not None

    reopened = client.post(
        f"/api/v1/situations/{sit_id}/resolve",
        headers=headers,
        json={"continue_recovery": True},
    )
    assert reopened.status_code == 200
    assert reopened.json()["status"] == "active"
    assert reopened.json()["resolved_at"] is None

    # Re-resolve then replan -> replanning also reopens cleanly while preserving v1/v2 & messages
    client.post(f"/api/v1/situations/{sit_id}/resolve", headers=headers, json={})
    v3_res = client.post(
        f"/api/v1/situations/{sit_id}/replan",
        headers=headers,
        json={"reason": "Follow-up bounced"},
    )
    assert v3_res.status_code == 201
    assert v3_res.json()["version"] == 3

    final_sit = client.get(f"/api/v1/situations/{sit_id}", headers=headers).json()
    assert final_sit["status"] == "active"
    assert final_sit["resolved_at"] is None
    assert [p["version"] for p in final_sit["plans"]] == [3, 2, 1]
    assert len(client.get(f"/api/v1/situations/{sit_id}/messages", headers=headers).json()) == 2
