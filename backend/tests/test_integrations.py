import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import BaseModel

from app.integrations import (
    ExternalAPIConnector,
    ExternalServiceError,
    GeminiLLMProvider,
    IntegrationConfigError,
    IntegrationSettings,
    IntegrationTimeoutError,
    generate_with_fallback,
    get_llm_provider,
)
from app.main import app


class _SamplePayload(BaseModel):
    query: str


class _SampleResponse(BaseModel):
    ok: bool


class _ChecklistPreview(BaseModel):
    summary: str
    steps: list[str]


def test_integration_settings_masks_secret_key() -> None:
    settings = IntegrationSettings(
        llm_provider="example-provider",
        llm_api_key="super-secret-token",
    )
    assert settings.has_llm_credentials() is True
    assert "super-secret-token" not in repr(settings)
    assert "super-secret-token" not in str(settings.llm_api_key)


def test_integration_settings_missing_credentials() -> None:
    settings = IntegrationSettings(llm_provider=None, llm_api_key=None)
    assert settings.has_llm_credentials() is False


def test_connector_validates_response_with_mock_transport() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path == "/ping"
        return httpx.Response(200, json={"ok": True})

    connector = ExternalAPIConnector(
        service_name="mock-service",
        base_url="https://example.test",
        timeout_seconds=5.0,
        transport=httpx.MockTransport(handler),
    )
    result = connector.request_json(
        "POST",
        "/ping",
        payload=_SamplePayload(query="hello"),
        response_model=_SampleResponse,
    )
    assert result.ok is True


def test_connector_maps_timeout_error() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("timed out", request=request)

    connector = ExternalAPIConnector(
        service_name="mock-service",
        base_url="https://example.test",
        timeout_seconds=2.5,
        transport=httpx.MockTransport(handler),
    )
    with pytest.raises(IntegrationTimeoutError) as exc_info:
        connector.request_json("GET", "/slow", response_model=_SampleResponse)
    assert exc_info.value.status_code == 504


def test_connector_maps_invalid_payload_error() -> None:
    def handler(_: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"unexpected": "shape"})

    connector = ExternalAPIConnector(
        service_name="mock-service",
        base_url="https://example.test",
        transport=httpx.MockTransport(handler),
    )
    with pytest.raises(ExternalServiceError) as exc_info:
        connector.request_json("GET", "/bad", response_model=_SampleResponse)
    assert exc_info.value.status_code == 502


def test_cors_headers_on_health_endpoint() -> None:
    from app.core.config import get_settings

    origins = get_settings().cors_origin_list
    test_origin = origins[0] if origins else "http://localhost:3000"
    client = TestClient(app)
    response = client.get("/health", headers={"Origin": test_origin})
    assert response.status_code == 200
    if origins:
        assert response.headers.get("access-control-allow-origin") == test_origin


def test_swagger_docs_endpoint_available() -> None:
    client = TestClient(app)
    response = client.get("/docs")
    assert response.status_code == 200


def test_gemini_provider_structured_success() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path == "/v1beta/models/gemini-2.5-flash:generateContent"
        assert request.headers.get("x-goog-api-key") == "test-gemini-key"
        assert "test-gemini-key" not in str(request.url)
        return httpx.Response(
            200,
            json={
                "candidates": [
                    {
                        "content": {
                            "parts": [
                                {
                                    "text": '{"summary": "Check cloud backups first.", "steps": ["Open Google Drive", "Check email attachments"]}'
                                }
                            ]
                        }
                    }
                ]
            },
        )

    settings = IntegrationSettings(
        llm_provider="gemini",
        llm_api_key="test-gemini-key",
        api_max_retries=0,
    )
    provider = get_llm_provider(settings, transport=httpx.MockTransport(handler))
    assert isinstance(provider, GeminiLLMProvider)
    result = provider.generate_structured(
        system_prompt="Return JSON checklist.",
        user_prompt="My laptop crashed.",
        response_schema=_ChecklistPreview,
    )
    assert result.used_fallback is False
    assert result.provider == "gemini"
    assert result.parsed_json == {
        "summary": "Check cloud backups first.",
        "steps": ["Open Google Drive", "Check email attachments"],
    }


def test_gemini_provider_missing_key_raises_config_error() -> None:
    settings = IntegrationSettings(llm_provider="gemini", llm_api_key=None)
    with pytest.raises(IntegrationConfigError):
        get_llm_provider(settings)


def test_gemini_provider_retries_on_rate_limit_and_falls_back() -> None:
    attempts = 0

    def handler(_: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        return httpx.Response(429, json={"error": {"message": "Rate limited"}})

    settings = IntegrationSettings(
        llm_provider="gemini",
        llm_api_key="test-gemini-key",
        api_max_retries=1,
    )
    result = generate_with_fallback(
        system_prompt="Return JSON.",
        user_prompt="Laptop crashed.",
        response_schema=_ChecklistPreview,
        settings=settings,
        transport=httpx.MockTransport(handler),
        fallback_builder=lambda code: {
            "summary": f"Fallback ({code})",
            "steps": ["Check another device"],
        },
    )
    assert attempts == 2
    assert result.used_fallback is True
    assert result.parsed_json == {
        "summary": "Fallback (EXTERNAL_SERVICE_ERROR)",
        "steps": ["Check another device"],
    }


def test_gemini_provider_malformed_json_triggers_fallback() -> None:
    def handler(_: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={"candidates": [{"content": {"parts": [{"text": "not-json"}]}}]},
        )

    settings = IntegrationSettings(
        llm_provider="gemini",
        llm_api_key="test-gemini-key",
        api_max_retries=0,
    )
    result = generate_with_fallback(
        system_prompt="Return JSON.",
        user_prompt="Job loss.",
        settings=settings,
        transport=httpx.MockTransport(handler),
        fallback_builder=lambda code: {"summary": "Safe fallback", "code": code},
    )
    assert result.used_fallback is True
    assert result.parsed_json == {
        "summary": "Safe fallback",
        "code": "EXTERNAL_SERVICE_ERROR",
    }


def test_readiness_endpoint_returns_200_when_db_ok(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("app.api.health.check_database_connection", lambda: True)
    client = TestClient(app)
    response = client.get("/health/ready")
    assert response.status_code == 200
    assert response.json() == {"status": "ready", "checks": {"database": "ok"}}


def test_readiness_endpoint_returns_503_without_leaking_db_details(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr("app.api.health.check_database_connection", lambda: False)
    client = TestClient(app)
    response = client.get("/health/ready")
    assert response.status_code == 503
    body = response.json()
    assert body == {"status": "not_ready", "checks": {"database": "unavailable"}}
    assert "postgresql" not in response.text.lower()
    assert "password" not in response.text.lower()


def test_correlation_id_propagation_and_sanitization() -> None:
    client = TestClient(app)

    valid_res = client.get("/health", headers={"X-Request-ID": "reclaim_req_12345"})
    assert valid_res.status_code == 200
    assert valid_res.headers.get("X-Request-ID") == "reclaim_req_12345"

    invalid_res = client.get("/health", headers={"X-Request-ID": "bad<script>id"})
    assert invalid_res.status_code == 200
    generated_id = invalid_res.headers.get("X-Request-ID")
    assert generated_id is not None
    assert generated_id != "bad<script>id"
    assert len(generated_id) >= 8


def test_unhandled_exception_returns_safe_500_with_request_id() -> None:
    from fastapi import FastAPI

    from app.main import request_correlation_middleware, unhandled_exception_handler

    test_app = FastAPI()
    test_app.middleware("http")(request_correlation_middleware)
    test_app.add_exception_handler(Exception, unhandled_exception_handler)

    @test_app.get("/boom")
    def boom() -> None:
        raise RuntimeError("secret-db-password-leak")

    client = TestClient(test_app, raise_server_exceptions=False)
    response = client.get("/boom", headers={"X-Request-ID": "trace-boom-0001"})
    assert response.status_code == 500
    assert response.headers.get("X-Request-ID") == "trace-boom-0001"
    data = response.json()
    assert data["detail"]["code"] == "internal_server_error"
    assert data["detail"]["request_id"] == "trace-boom-0001"
    assert "secret-db-password-leak" not in response.text
