import logging
from datetime import timedelta

import pytest
from fastapi.middleware.cors import CORSMiddleware
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.database import normalize_database_url
from app.core.security import create_access_token


def test_normalize_database_url_supports_neon_and_render() -> None:
    neon_pg = (
        "postgresql://neondb_owner:secret@ep-sky-123.us-east-2.aws.neon.tech/"
        "neondb?sslmode=require&channel_binding=require"
    )
    assert normalize_database_url(neon_pg) == (
        "postgresql+psycopg://neondb_owner:secret@ep-sky-123.us-east-2.aws.neon.tech/"
        "neondb?sslmode=require&channel_binding=require"
    )

    render_legacy = "postgres://user:pass@dpg-123.oregon-postgres.render.com/reclaim?sslmode=require"
    assert normalize_database_url(render_legacy) == (
        "postgresql+psycopg://user:pass@dpg-123.oregon-postgres.render.com/"
        "reclaim?sslmode=require"
    )

    assert normalize_database_url("sqlite+pysqlite:///:memory:") == "sqlite+pysqlite:///:memory:"


def test_validate_production_security_rejects_weak_secrets() -> None:
    with pytest.raises(ValueError):
        Settings(app_env="production").validate_production_security()

    with pytest.raises(ValueError):
        Settings(app_env="production", jwt_secret_key="too-short").validate_production_security()

    strong = Settings(
        app_env="production",
        jwt_secret_key="a-very-strong-production-secret-key-at-least-32-chars",
    )
    strong.validate_production_security()


def test_bff_end_to_end_smoke_flow_and_log_privacy(
    client: TestClient,
    caplog: pytest.LogCaptureFixture,
) -> None:
    sensitive_text = "PRIVATE_CRISIS_DETAILS_DO_NOT_LOG_12345"
    secret_pw = "SuperSecretPass!99"

    with caplog.at_level(logging.INFO):
        reg = client.post(
            "/api/v1/auth/register",
            json={"name": "PWA BFF User", "email": "bff-e2e@reclaim.app", "password": secret_pw},
        )
        assert reg.status_code == 201

        login = client.post(
            "/api/v1/auth/login",
            json={"email": "bff-e2e@reclaim.app", "password": secret_pw},
        )
        assert login.status_code == 200
        access_token = login.json()["access_token"]
        refresh_token = login.json()["refresh_token"]
        headers = {"Authorization": f"Bearer {access_token}"}

        dash_initial = client.get("/api/v1/dashboard", headers=headers)
        assert dash_initial.status_code == 200
        assert dash_initial.json()["total_situations"] == 0

        sit = client.post(
            "/api/v1/situations",
            headers=headers,
            json={
                "title": "Next.js BFF smoke test",
                "description": sensitive_text,
                "category": "tech",
                "urgency": "high",
            },
        )
        assert sit.status_code == 201
        sit_id = sit.json()["id"]

        ctx = client.put(
            f"/api/v1/situations/{sit_id}/context",
            headers=headers,
            json={"available_resources": ["Phone"], "constraints": ["Low battery"]},
        )
        assert ctx.status_code == 200

        action = client.post(
            f"/api/v1/situations/{sit_id}/actions",
            headers=headers,
            json={"title": "Confirm backup file", "priority": "high"},
        )
        assert action.status_code == 201
        action_id = action.json()["id"]

        patched = client.patch(
            f"/api/v1/actions/{action_id}",
            headers=headers,
            json={"status": "completed"},
        )
        assert patched.status_code == 200

        checkin = client.post(
            f"/api/v1/situations/{sit_id}/check-ins",
            headers=headers,
            json={"mood": "relieved", "optional_feedback": "Backup located"},
        )
        assert checkin.status_code == 201

        rotated = client.post("/api/v1/auth/refresh", json={"refresh_token": refresh_token})
        assert rotated.status_code == 200
        new_refresh = rotated.json()["refresh_token"]

        logout = client.post("/api/v1/auth/logout", json={"refresh_token": new_refresh})
        assert logout.status_code == 200

        openapi = client.get("/openapi.json")
        assert openapi.status_code == 200
        assert "/api/v1/dashboard" in openapi.json()["paths"]

    combined_logs = "\n".join(record.getMessage() for record in caplog.records)
    assert sensitive_text not in combined_logs
    assert secret_pw not in combined_logs
    assert refresh_token not in combined_logs
    assert access_token not in combined_logs


def test_bff_proxy_refresh_flow_and_cors_configuration(client: TestClient) -> None:
    # Simulate Next.js BFF server-side proxy: expired access token triggers /auth/refresh rotation.
    reg = client.post(
        "/api/v1/auth/register",
        json={"name": "BFF Proxy", "email": "proxy-bff@reclaim.app", "password": "password123"},
    )
    assert reg.status_code == 201
    user_id = reg.json()["user"]["id"]
    refresh_token = reg.json()["refresh_token"]

    expired_access = create_access_token(subject=user_id, expires_delta=timedelta(seconds=-5))
    first_try = client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {expired_access}"},
    )
    assert first_try.status_code == 401

    rotated = client.post("/api/v1/auth/refresh", json={"refresh_token": refresh_token})
    assert rotated.status_code == 200
    new_access = rotated.json()["access_token"]
    new_refresh = rotated.json()["refresh_token"]

    retry = client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {new_access}"},
    )
    assert retry.status_code == 200
    assert retry.json()["email"] == "proxy-bff@reclaim.app"

    logout = client.post("/api/v1/auth/logout", json={"refresh_token": new_refresh})
    assert logout.status_code == 200

    # Verify configurable CORS_ORIGINS list parsing and CORSMiddleware headers for web origins.
    cfg = Settings(cors_origins="http://localhost:3000, https://reclaim.vercel.app ")
    assert cfg.cors_origin_list == ["http://localhost:3000", "https://reclaim.vercel.app"]

    from fastapi import FastAPI

    cors_app = FastAPI()
    cors_app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.cors_origin_list,
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["Authorization", "Content-Type"],
    )

    @cors_app.get("/health")
    def _health():
        return {"status": "ok"}

    with TestClient(cors_app) as cors_client:
        preflight = cors_client.options(
            "/health",
            headers={
                "Origin": "http://localhost:3000",
                "Access-Control-Request-Method": "GET",
                "Access-Control-Request-Headers": "Authorization, Content-Type",
            },
        )
        assert preflight.status_code == 200
        assert preflight.headers.get("access-control-allow-origin") == "http://localhost:3000"
