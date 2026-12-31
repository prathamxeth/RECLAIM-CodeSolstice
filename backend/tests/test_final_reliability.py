from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import logging
import time

from fastapi.testclient import TestClient
import httpx
import pytest
from sqlalchemy import create_engine, event, select
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings
from app.core.database import Base, get_db
from app.main import app
from app.models.recovery import RecoveryPlan
from app.models.situation import Situation
from app.services.ai_service import AIPlanOutput, AIPlannedAction, get_ai_service


@pytest.fixture(autouse=True)
def _clear_settings() -> None:
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def _register(client: TestClient, email: str) -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/register",
        json={"name": "Reliability User", "email": email, "password": "password123"},
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_database_connectivity_failure_returns_structured_503_not_401(
    caplog: pytest.LogCaptureFixture,
) -> None:
    def _broken_db():
        raise OperationalError("SELECT 1", {}, Exception("postgresql://secret:pw@host/db down"))
        yield  # pragma: no cover

    app.dependency_overrides[get_db] = _broken_db
    caplog.set_level(logging.INFO)
    try:
        client = TestClient(app, raise_server_exceptions=False)
        res = client.get(
            "/api/v1/users/me",
            headers={"Authorization": "Bearer any-token"},
        )
        assert res.status_code == 503
        body = res.json()
        assert body["detail"]["code"] == "database_unavailable"
        assert "request_id" in body["detail"]
        assert "postgresql://" not in res.text
        assert "secret" not in res.text
        assert "postgresql://" not in caplog.text
        assert "secret" not in caplog.text
    finally:
        app.dependency_overrides.clear()


def test_concurrent_persist_plan_idempotency_and_conflict(tmp_path: Path) -> None:
    db_file = tmp_path / "concurrent_persist.db"
    engine = create_engine(
        f"sqlite+pysqlite:///{db_file.as_posix()}",
        connect_args={"check_same_thread": False, "timeout": 30.0},
    )

    @event.listens_for(engine, "connect")
    def _pragma(dbapi_conn, _record) -> None:
        cur = dbapi_conn.cursor()
        cur.execute("PRAGMA foreign_keys=ON")
        cur.execute("PRAGMA journal_mode=WAL")
        cur.close()

    Base.metadata.create_all(bind=engine)
    LocalSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    def _override_db():
        session = LocalSession()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = _override_db
    try:
        with TestClient(app) as setup_client:
            headers = _register(setup_client, "persist-conc@reclaim.app")
            other_headers = _register(setup_client, "persist-other@reclaim.app")

        payload = {
            "idempotency_key": "stable-sit-key-1",
            "title": "Laptop failure before exam",
            "description": "My laptop died 2 hours before submission and I only have a phone.",
            "category": "academic",
            "urgency": "high",
            "summary": "Recover Drive copy and alert TA.",
            "actions": [
                {"title": "Open Drive on phone", "description": "Verify last auto-save", "priority": "high", "position": 0},
                {"title": "Email TA", "description": "Attach Drive timestamp", "priority": "medium", "position": 1},
            ],
        }

        def _post_once() -> tuple[int, str]:
            with TestClient(app) as c:
                r = c.post("/api/v1/situations/persist-plan", headers=headers, json=payload)
                return r.status_code, r.json()["id"]

        with ThreadPoolExecutor(max_workers=4) as pool:
            results = list(pool.map(lambda _: _post_once(), range(4)))

        assert all(code == 201 for code, _ in results)
        sit_ids = {sid for _, sid in results}
        assert len(sit_ids) == 1
        persisted_sit_id = next(iter(sit_ids))

        # Reusing exact same key with incompatible content -> 409 Conflict
        with TestClient(app) as c:
            conflict = c.post(
                "/api/v1/situations/persist-plan",
                headers=headers,
                json={
                    **payload,
                    "title": "Missed IRCTC train",
                    "description": "Completely different missed train crisis.",
                },
            )
            assert conflict.status_code == 409
            assert conflict.json()["detail"]["code"] == "idempotency_key_conflict"

            # New key creates a distinct new situation
            fresh = c.post(
                "/api/v1/situations/persist-plan",
                headers=headers,
                json={**payload, "idempotency_key": "stable-sit-key-2"},
            )
            assert fresh.status_code == 201
            assert fresh.json()["id"] != persisted_sit_id

            # Cross-user isolation on GET and outcome/resolve/replan
            assert c.get(f"/api/v1/situations/{persisted_sit_id}", headers=other_headers).status_code == 404

        verify_db: Session = LocalSession()
        try:
            sits = list(verify_db.scalars(select(Situation)).all())
            plans = list(verify_db.scalars(select(RecoveryPlan)).all())
            assert len(sits) == 2
            assert len(plans) == 2
        finally:
            verify_db.close()
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def test_concurrent_generate_plan_invokes_ai_once_and_timeout_leaves_zero_partial_plans(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    db_file = tmp_path / "concurrent_gen_plan.db"
    engine = create_engine(
        f"sqlite+pysqlite:///{db_file.as_posix()}",
        connect_args={"check_same_thread": False, "timeout": 30.0},
    )

    @event.listens_for(engine, "connect")
    def _pragma(dbapi_conn, _record) -> None:
        cur = dbapi_conn.cursor()
        cur.execute("PRAGMA foreign_keys=ON")
        cur.execute("PRAGMA journal_mode=WAL")
        cur.close()

    Base.metadata.create_all(bind=engine)
    LocalSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    def _override_db():
        session = LocalSession()
        try:
            yield session
        finally:
            session.close()

    ai_calls = 0

    class _SlowAI:
        def generate_plan(self, situation, context, additional_notes=None):
            nonlocal ai_calls
            ai_calls += 1
            time.sleep(0.08)
            return AIPlanOutput(
                title="Single Flight Plan",
                summary="Generated once cleanly.",
                actions=[AIPlannedAction(title="Step 1", description="Do 1", priority="high", position=0)],
            )

    app.dependency_overrides[get_db] = _override_db
    app.dependency_overrides[get_ai_service] = lambda: _SlowAI()
    try:
        with TestClient(app) as setup_client:
            headers = _register(setup_client, "plan-conc@reclaim.app")
            sit_id = setup_client.post(
                "/api/v1/situations",
                headers=headers,
                json={"title": "Lost phone", "description": "Lost phone near metro", "category": "phone", "urgency": "high"},
            ).json()["id"]

        def _gen_once() -> tuple[int, str]:
            with TestClient(app) as c:
                r = c.post(f"/api/v1/situations/{sit_id}/plan", headers=headers)
                return r.status_code, r.json()["id"]

        with ThreadPoolExecutor(max_workers=3) as pool:
            results = list(pool.map(lambda _: _gen_once(), range(3)))

        assert all(code == 201 for code, _ in results)
        assert len({pid for _, pid in results}) == 1
        assert ai_calls == 1

        # Timeout against upstream AI service on replan -> 503 with v1 intact
        app.dependency_overrides.pop(get_ai_service, None)
        monkeypatch.setenv("AI_SERVICE_URL", "https://ai.reclaim.internal")
        get_settings.cache_clear()

        def _timeout_post(url: str, json: dict, timeout: float, headers: dict | None = None) -> httpx.Response:
            raise httpx.ReadTimeout("upstream read timeout")

        monkeypatch.setattr(httpx, "post", _timeout_post)
        with TestClient(app) as c:
            rp_503 = c.post(f"/api/v1/situations/{sit_id}/replan", headers=headers, json={"reason": "Retry"})
            assert rp_503.status_code == 503
            assert rp_503.json()["detail"]["code"] == "ai_service_unavailable"
            detail = c.get(f"/api/v1/situations/{sit_id}", headers=headers).json()
            assert [p["version"] for p in detail["plans"]] == [1]
    finally:
        app.dependency_overrides.clear()
        engine.dispose()
