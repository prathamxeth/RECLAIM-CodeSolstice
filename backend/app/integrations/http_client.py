from typing import TypeVar
import httpx
from pydantic import BaseModel, ValidationError

from app.integrations.errors import ExternalServiceError, IntegrationTimeoutError

TResponse = TypeVar("TResponse", bound=BaseModel)


class ExternalAPIConnector:
    """Thin HTTP connector with timeout, error mapping, and Pydantic validation."""

    def __init__(
        self,
        *,
        service_name: str,
        base_url: str,
        timeout_seconds: float = 15.0,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        self.service_name = service_name
        self.base_url = base_url.rstrip("/")
        self.timeout_seconds = timeout_seconds
        self._transport = transport

    def request_json(
        self,
        method: str,
        path: str,
        *,
        response_model: type[TResponse],
        payload: BaseModel | None = None,
        headers: dict[str, str] | None = None,
    ) -> TResponse:
        """Send an HTTP request and validate the JSON response against a Pydantic model."""
        timeout = httpx.Timeout(self.timeout_seconds)
        request_headers = {"Accept": "application/json", **(headers or {})}
        json_body = payload.model_dump(mode="json") if payload is not None else None

        try:
            with httpx.Client(
                base_url=self.base_url,
                timeout=timeout,
                transport=self._transport,
            ) as client:
                response = client.request(
                    method=method.upper(),
                    url=path,
                    json=json_body,
                    headers=request_headers,
                )
        except httpx.TimeoutException as exc:
            raise IntegrationTimeoutError(self.service_name, self.timeout_seconds) from exc
        except httpx.HTTPError as exc:
            raise ExternalServiceError(self.service_name, str(exc)) from exc

        if response.is_error:
            raise ExternalServiceError(
                self.service_name,
                f"HTTP {response.status_code}",
                status_code=response.status_code if response.status_code >= 500 else 502,
            )

        try:
            return response_model.model_validate(response.json())
        except (ValueError, ValidationError) as exc:
            raise ExternalServiceError(
                self.service_name,
                "Invalid response payload",
                status_code=502,
            ) from exc
