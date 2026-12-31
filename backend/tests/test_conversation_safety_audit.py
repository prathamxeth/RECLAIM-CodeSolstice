from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
import threading
import time
import uuid

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine, event, select
from sqlalchemy.orm import Session, sessionmaker

from app.core.database import Base, get_db
from app.main import app
from app.models.recovery import ConversationMessage
from app.services.ai_service import (
    AIConverseOutput,
    AIPlanOutput,
    AIPlannedAction,
    AIServiceUnavailableError,
    get_ai_service,
)


def _register_headers(client: TestClient, email: str) -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/register",
        json={"name": "Audit User", "email": email, "password": "password123"},
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _create_situation_with_plan(client: TestClient, headers: dict[str, str]) -> tuple[str, str]:
    res = client.post(
        "/api/v1/situations/persist-plan",
        headers=headers,
        json={
            "title": "Laptop crashed before deadline",
            "description": "My laptop crashed and I only have my Android phone.",
            "category": "academic",
            "urgency": "high",
            "summary": "Check cloud backups and notify instructor.",
            "actions": [
                {
                    "title": "Check Google Drive draft",
                    "description": "Open Google Drive on phone.",
                    "priority": "high",
                    "position": 0,
                    "sources": [
                        {
                            "source_id": "doc-drive-1",
                            "title": "Cloud Version Recovery",
                            "url": "https://support.google.com/docs/answer/190843",
                            "snippet": "Open version history from Drive.",
                        }
                    ],
                },
                {
                    "title": "Email instructor",
                    "description": "Send brief update.",
                    "priority": "medium",
                    "position": 1,
                    "sources": [],
                },
            ],
        },
    )
    assert res.status_code == 201
    body = res.json()
    return body["id"], body["latest_plan"]["actions"][0]["id"]


def test_audit_1_2_concurrent_identical_submissions_single_turn_and_provider_count(
    tmp_path: Path,
) -> None:
    db_file = tmp_path / "concurrent_audit.db"
    engine = create_engine(
        f"sqlite+pysqlite:///{db_file.as_posix()}",
        connect_args={"check_same_thread": False, "timeout": 30.0},
    )

    @event.listens_for(engine, "connect")
    def _configure_sqlite(dbapi_connection, _connection_record) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.close()

    Base.metadata.create_all(bind=engine)
    LocalSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    counter_lock = threading.Lock()
    provider_calls = 0

    class _CountingFakeAI:
        def converse(self, **kwargs) -> AIConverseOutput:
            nonlocal provider_calls
            time.sleep(0.05)
            with counter_lock:
                provider_calls += 1
            return AIConverseOutput(
                content="Check Google Drive on your Android phone first.",
                sources=[],
                language_code="en",
            )

    def _override_get_db():
        s = LocalSession()
        try:
            yield s
        finally:
            s.close()

    app.dependency_overrides[get_db] = _override_get_db
    app.dependency_overrides[get_ai_service] = lambda: _CountingFakeAI()

    try:
        with TestClient(app) as client:
            headers = _register_headers(client, "concurrent-audit@example.com")
            sit_id, _ = _create_situation_with_plan(client, headers)

            barrier = threading.Barrier(4)

            def _submit() -> tuple[int, dict]:
                barrier.wait(timeout=5.0)
                with TestClient(app) as worker_client:
                    r = worker_client.post(
                        f"/api/v1/situations/{sit_id}/messages",
                        headers=headers,
                        json={
                            "content": "Can I recover my draft from phone?",
                            "idempotency_key": "concurrent-turn-k1",
                        },
                    )
                    return r.status_code, r.json()

            with ThreadPoolExecutor(max_workers=4) as pool:
                results = list(pool.map(lambda _: _submit(), range(4)))

            assert all(code == 201 for code, _ in results), results
            assistant_ids = {body["assistant_message"]["id"] for _, body in results}
            user_ids = {body["user_message"]["id"] for _, body in results}
            assert len(assistant_ids) == 1
            assert len(user_ids) == 1
            assert sum(1 for _, body in results if body["idempotent_replay"] is False) == 1
            assert sum(1 for _, body in results if body["idempotent_replay"] is True) == 3

            with LocalSession() as check_db:
                rows = list(
                    check_db.scalars(
                        select(ConversationMessage).where(
                            ConversationMessage.situation_id == uuid.UUID(sit_id)
                        )
                    ).all()
                )
            assert sum(1 for r in rows if r.role == "user") == 1
            assert sum(1 for r in rows if r.role == "assistant") == 1
            assert provider_calls == 1
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def test_audit_3_4_reused_idempotency_conflict_and_503_retry_recovery(
    client: TestClient,
    db_session: Session,
) -> None:
    calls = {"count": 0, "fail": True}

    class _ToggleAI:
        def converse(self, **kwargs) -> AIConverseOutput:
            calls["count"] += 1
            if calls["fail"]:
                raise AIServiceUnavailableError("Temporary upstream outage.")
            return AIConverseOutput(
                content="Recovered guidance for " + kwargs["latest_message"],
                sources=[],
                language_code="en",
            )

    app.dependency_overrides[get_ai_service] = lambda: _ToggleAI()
    try:
        headers = _register_headers(client, "conflict-retry@example.com")
        sit_id, _ = _create_situation_with_plan(client, headers)

        # Check 4a: transient 503 preserves user row and 0 assistant rows
        fail_res = client.post(
            f"/api/v1/situations/{sit_id}/messages",
            headers=headers,
            json={"content": "First message", "idempotency_key": "k1"},
        )
        assert fail_res.status_code == 503
        assert fail_res.json()["detail"]["code"] == "ai_service_unavailable"
        rows_mid = list(
            db_session.scalars(
                select(ConversationMessage).where(
                    ConversationMessage.situation_id == uuid.UUID(sit_id)
                )
            ).all()
        )
        assert len([r for r in rows_mid if r.role == "user"]) == 1
        assert len([r for r in rows_mid if r.role == "assistant"]) == 0

        # Check 3 (mid-flight 503 conflict): reusing k1 with different content -> 409 Conflict
        mid_conflict = client.post(
            f"/api/v1/situations/{sit_id}/messages",
            headers=headers,
            json={"content": "Different message", "idempotency_key": "k1"},
        )
        assert mid_conflict.status_code == 409
        assert mid_conflict.json()["detail"]["code"] == "idempotency_key_conflict"

        # Check 4b: retry exact same key + content once provider succeeds -> 201, 1 user + 1 assistant
        calls["fail"] = False
        ok_res = client.post(
            f"/api/v1/situations/{sit_id}/messages",
            headers=headers,
            json={"content": "First message", "idempotency_key": "k1"},
        )
        assert ok_res.status_code == 201
        assert ok_res.json()["idempotent_replay"] is False
        assert ok_res.json()["assistant_message"]["content"] == "Recovered guidance for First message"

        rows_done = list(
            db_session.scalars(
                select(ConversationMessage).where(
                    ConversationMessage.situation_id == uuid.UUID(sit_id)
                )
            ).all()
        )
        assert len([r for r in rows_done if r.role == "user"]) == 1
        assert len([r for r in rows_done if r.role == "assistant"]) == 1
        assert calls["count"] == 2  # 1 failed + 1 retry

        # Check 3 (completed turn conflict): reusing completed k1 with different content -> 409 Conflict
        done_conflict = client.post(
            f"/api/v1/situations/{sit_id}/messages",
            headers=headers,
            json={"content": "Different message", "idempotency_key": "k1"},
        )
        assert done_conflict.status_code == 409
        assert done_conflict.json()["detail"]["code"] == "idempotency_key_conflict"
        assert calls["count"] == 2
    finally:
        app.dependency_overrides.pop(get_ai_service, None)


def test_audit_5_identical_timestamp_deterministic_order_cursors_and_auth(
    client: TestClient,
    db_session: Session,
) -> None:
    owner_headers = _register_headers(client, "order-owner@example.com")
    other_headers = _register_headers(client, "order-other@example.com")
    sit_id, _ = _create_situation_with_plan(client, owner_headers)
    sit_uuid = uuid.UUID(sit_id)

    same_ts = datetime(2026, 12, 30, 10, 0, 0, tzinfo=timezone.utc)
    ids = [
        uuid.UUID("00000000-0000-0000-0000-000000000001"),
        uuid.UUID("00000000-0000-0000-0000-000000000002"),
        uuid.UUID("00000000-0000-0000-0000-000000000003"),
        uuid.UUID("00000000-0000-0000-0000-000000000004"),
    ]
    for idx, msg_id in enumerate(ids):
        db_session.add(
            ConversationMessage(
                id=msg_id,
                situation_id=sit_uuid,
                role="user" if idx % 2 == 0 else "assistant",
                content=f"msg-{idx + 1}",
                created_at=same_ts,
            )
        )
    db_session.commit()

    # Unauthenticated and cross-user checks
    assert client.get(f"/api/v1/situations/{sit_id}/messages").status_code == 401
    assert client.get(f"/api/v1/situations/{sit_id}/messages", headers=other_headers).status_code == 404

    full = client.get(f"/api/v1/situations/{sit_id}/messages", headers=owner_headers)
    assert full.status_code == 200
    assert [m["content"] for m in full.json()] == ["msg-1", "msg-2", "msg-3", "msg-4"]

    page_after = client.get(
        f"/api/v1/situations/{sit_id}/messages",
        headers=owner_headers,
        params={"after": str(ids[1]), "limit": 2},
    )
    assert [m["content"] for m in page_after.json()] == ["msg-3", "msg-4"]

    page_before = client.get(
        f"/api/v1/situations/{sit_id}/messages",
        headers=owner_headers,
        params={"before": str(ids[2]), "limit": 10},
    )
    assert [m["content"] for m in page_before.json()] == ["msg-1", "msg-2"]


def test_audit_6_7_partially_resolved_unresolved_and_optional_feedback(
    client: TestClient,
) -> None:
    headers = _register_headers(client, "outcomes-audit@example.com")
    sit_partial, _ = _create_situation_with_plan(client, headers)
    sit_unresolved, _ = _create_situation_with_plan(client, headers)
    sit_empty_resolve, _ = _create_situation_with_plan(client, headers)
    sit_skip_resolve, _ = _create_situation_with_plan(client, headers)

    # Check 6: partially_resolved via POST /resolve keeps status=active and resolved_at=None
    r_partial = client.post(
        f"/api/v1/situations/{sit_partial}/resolve",
        headers=headers,
        json={"resolution_outcome": "partially_resolved", "helpfulness_rating": 4},
    )
    assert r_partial.status_code == 200
    assert r_partial.json()["status"] == "active"
    assert r_partial.json()["resolved_at"] is None
    assert r_partial.json()["resolution_outcome"] == "partially_resolved"
    assert r_partial.json()["helpfulness_rating"] == 4

    # Check 6: unresolved via POST /resolve and PATCH keeps status=active and resolved_at=None
    r_unres = client.post(
        f"/api/v1/situations/{sit_unresolved}/resolve",
        headers=headers,
        json={"resolution_outcome": "unresolved", "resolution_feedback": "Still blocked on portal."},
    )
    assert r_unres.status_code == 200
    assert r_unres.json()["status"] == "active"
    assert r_unres.json()["resolved_at"] is None

    p_unres = client.patch(
        f"/api/v1/situations/{sit_unresolved}",
        headers=headers,
        json={"status": "resolved", "resolution_outcome": "partially_resolved"},
    )
    assert p_unres.status_code == 200
    assert p_unres.json()["status"] == "active"
    assert p_unres.json()["resolved_at"] is None

    # Check 7: omitting all feedback fields, omitting mood, and skip_feedback=True
    r_empty = client.post(
        f"/api/v1/situations/{sit_empty_resolve}/resolve",
        headers=headers,
        json={},
    )
    assert r_empty.status_code == 200
    assert r_empty.json()["status"] == "resolved"
    assert r_empty.json()["helpfulness_rating"] is None
    assert r_empty.json()["resolution_mood"] is None
    assert r_empty.json()["resolved_at"] is not None

    r_skip = client.post(
        f"/api/v1/situations/{sit_skip_resolve}/resolve",
        headers=headers,
        json={"skip_feedback": True, "helpfulness_rating": 5},
    )
    assert r_skip.status_code == 200
    assert r_skip.json()["status"] == "resolved"
    assert r_skip.json()["helpfulness_rating"] is None

    for bad_val in (0, 6):
        bad = client.post(
            f"/api/v1/situations/{sit_empty_resolve}/resolve",
            headers=headers,
            json={"helpfulness_rating": bad_val},
        )
        assert bad.status_code == 422


def test_audit_8_replan_preserves_completed_milestone_and_conversation_history(
    client: TestClient,
) -> None:
    class _PlanAndConverseAI:
        def converse(self, **kwargs) -> AIConverseOutput:
            return AIConverseOutput(
                content="Turn reply: " + kwargs["latest_message"],
                sources=[],
                language_code="en",
            )

        def replan(self, **kwargs) -> AIPlanOutput:
            return AIPlanOutput(
                summary="Updated plan preserving completed steps.",
                actions=[
                    AIPlannedAction(
                        title="Borrow roommate laptop",
                        description="Use shared lab or roommate device.",
                        priority="high",
                        position=0,
                    )
                ],
            )

    app.dependency_overrides[get_ai_service] = lambda: _PlanAndConverseAI()
    try:
        headers = _register_headers(client, "replan-conv@example.com")
        sit_id, first_action_id = _create_situation_with_plan(client, headers)

        # Complete first action (has completed_at and 1 source)
        patched = client.patch(
            f"/api/v1/actions/{first_action_id}",
            headers=headers,
            json={"status": "completed"},
        )
        assert patched.status_code == 200
        orig_completed_at = patched.json()["completed_at"]
        orig_sources = patched.json()["sources"]
        assert orig_completed_at is not None
        assert len(orig_sources) == 1

        # Record two conversation turns
        for i in range(1, 3):
            m_res = client.post(
                f"/api/v1/situations/{sit_id}/messages",
                headers=headers,
                json={"content": f"Turn {i}", "idempotency_key": f"replan-k{i}"},
            )
            assert m_res.status_code == 201

        # Replan
        rp = client.post(
            f"/api/v1/situations/{sit_id}/replan",
            headers=headers,
            json={"reason": "Laptop still dead", "new_constraints": ["Phone only"]},
        )
        assert rp.status_code == 201
        rp_body = rp.json()
        assert rp_body["version"] == 2
        completed_list = [a for a in rp_body["actions"] if a["status"] == "completed"]
        assert len(completed_list) == 1
        assert completed_list[0]["title"] == "Check Google Drive draft"
        assert completed_list[0]["completed_at"] == orig_completed_at
        assert completed_list[0]["sources"] == orig_sources

        # All 4 conversation messages (2 user + 2 assistant) intact and ordered
        msgs = client.get(f"/api/v1/situations/{sit_id}/messages", headers=headers).json()
        assert [m["content"] for m in msgs] == [
            "Turn 1",
            "Turn reply: Turn 1",
            "Turn 2",
            "Turn reply: Turn 2",
        ]
    finally:
        app.dependency_overrides.pop(get_ai_service, None)
