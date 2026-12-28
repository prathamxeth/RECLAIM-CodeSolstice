import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import BaseModel

from app.integrations import (
    ExternalAPIConnector,
    ExternalServiceError,
    IntegrationSettings,
    IntegrationTimeoutError,
)
from app.main import app


class _SamplePayload(BaseModel):
    query: str


class _SampleResponse(BaseModel):
    ok: bool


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
    client = TestClient(app)
    response = client.get("/health", headers={"Origin": "http://localhost:3000"})
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "http://localhost:3000"


def test_swagger_docs_endpoint_available() -> None:
    client = TestClient(app)
    response = client.get("/docs")
    assert response.status_code == 200
