from abc import ABC, abstractmethod
import json
import logging
import time
from typing import Any, Callable, TypeVar

import httpx
from pydantic import BaseModel, Field, ValidationError

from app.integrations.config import IntegrationSettings, get_integration_settings
from app.integrations.errors import (
    ExternalServiceError,
    IntegrationConfigError,
    IntegrationError,
    IntegrationTimeoutError,
)

logger = logging.getLogger(__name__)
TSchema = TypeVar("TSchema", bound=BaseModel)


class LLMResult(BaseModel):
    """Normalized result returned by an LLM provider or fallback handler."""

    text: str
    parsed_json: dict[str, Any] | None = None
    provider: str
    model: str
    used_fallback: bool = False
    fallback_reason: str | None = None


class BaseLLMProvider(ABC):
    """Provider-independent interface for structured LLM generation."""

    @abstractmethod
    def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        response_schema: type[TSchema] | None = None,
    ) -> LLMResult:
        """Generate a structured JSON response from the LLM provider."""


def _strip_markdown_fences(raw_text: str) -> str:
    cleaned = raw_text.strip()
    if cleaned.startswith("```"):
        lines = cleaned.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        cleaned = "\n".join(lines).strip()
    return cleaned


class GeminiLLMProvider(BaseLLMProvider):
    """Google Gemini REST API connector using httpx with timeout, retry, and validation."""

    provider_name = "gemini"

    def __init__(
        self,
        *,
        api_key: str,
        model: str = "gemini-2.5-flash",
        base_url: str = "https://generativelanguage.googleapis.com",
        timeout_seconds: float = 15.0,
        max_retries: int = 2,
        temperature: float = 0.3,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        if not api_key.strip():
            raise IntegrationConfigError("Gemini API key is missing.")
        self._api_key = api_key.strip()
        self.model = model
        self.base_url = base_url.rstrip("/")
        self.timeout_seconds = timeout_seconds
        self.max_retries = max_retries
        self.temperature = temperature
        self._transport = transport

    def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        response_schema: type[TSchema] | None = None,
    ) -> LLMResult:
        path = f"/v1beta/models/{self.model}:generateContent"
        payload: dict[str, Any] = {
            "systemInstruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
            "generationConfig": {
                "temperature": self.temperature,
                "responseMimeType": "application/json",
            },
        }
        headers = {
            "Content-Type": "application/json",
            "Accept": "application/json",
            "x-goog-api-key": self._api_key,
        }

        response = self._post_with_retries(path, payload=payload, headers=headers)
        raw_text = self._extract_candidate_text(response)
        parsed = self._parse_and_validate_json(raw_text, response_schema)

        return LLMResult(
            text=raw_text,
            parsed_json=parsed,
            provider=self.provider_name,
            model=self.model,
            used_fallback=False,
        )

    def _post_with_retries(
        self,
        path: str,
        *,
        payload: dict[str, Any],
        headers: dict[str, str],
    ) -> httpx.Response:
        timeout = httpx.Timeout(self.timeout_seconds)
        last_error: IntegrationError | None = None

        for attempt in range(self.max_retries + 1):
            try:
                with httpx.Client(
                    base_url=self.base_url,
                    timeout=timeout,
                    transport=self._transport,
                ) as client:
                    response = client.post(path, json=payload, headers=headers)
            except httpx.TimeoutException as exc:
                last_error = IntegrationTimeoutError("Gemini API", self.timeout_seconds)
                if attempt < self.max_retries:
                    time.sleep(0.3 * (2**attempt))
                    continue
                raise last_error from exc
            except httpx.HTTPError as exc:
                last_error = ExternalServiceError("Gemini API", "Transport failure")
                if attempt < self.max_retries:
                    time.sleep(0.3 * (2**attempt))
                    continue
                raise last_error from exc

            if response.status_code in (429, 502, 503, 504):
                last_error = ExternalServiceError(
                    "Gemini API",
                    f"HTTP {response.status_code}",
                    status_code=response.status_code,
                )
                if attempt < self.max_retries:
                    time.sleep(0.3 * (2**attempt))
                    continue
                raise last_error

            if response.is_error:
                raise ExternalServiceError(
                    "Gemini API",
                    f"HTTP {response.status_code}",
                    status_code=502 if response.status_code < 500 else response.status_code,
                )

            return response

        raise last_error or ExternalServiceError("Gemini API", "Unknown failure")

    @staticmethod
    def _extract_candidate_text(response: httpx.Response) -> str:
        try:
            body = response.json()
        except ValueError as exc:
            raise ExternalServiceError("Gemini API", "Non-JSON response") from exc

        candidates = body.get("candidates")
        if not isinstance(candidates, list) or not candidates:
            raise ExternalServiceError("Gemini API", "No candidates returned")

        parts = candidates[0].get("content", {}).get("parts", [])
        if not isinstance(parts, list) or not parts or not isinstance(parts[0].get("text"), str):
            raise ExternalServiceError("Gemini API", "Empty candidate content")

        return parts[0]["text"]

    @staticmethod
    def _parse_and_validate_json(
        raw_text: str,
        response_schema: type[TSchema] | None,
    ) -> dict[str, Any]:
        cleaned = _strip_markdown_fences(raw_text)
        try:
            parsed = json.loads(cleaned)
        except ValueError as exc:
            raise ExternalServiceError("Gemini API", "Malformed JSON output") from exc

        if not isinstance(parsed, dict):
            raise ExternalServiceError("Gemini API", "Expected JSON object output")

        if response_schema is not None:
            try:
                validated = response_schema.model_validate(parsed)
                return validated.model_dump(mode="json")
            except ValidationError as exc:
                raise ExternalServiceError(
                    "Gemini API", "Response failed schema validation"
                ) from exc

        return parsed


def get_llm_provider(
    settings: IntegrationSettings | None = None,
    *,
    transport: httpx.BaseTransport | None = None,
) -> BaseLLMProvider:
    """Build the configured LLM provider from IntegrationSettings."""
    cfg = settings or get_integration_settings()
    if cfg.llm_api_key is None or not cfg.llm_api_key.get_secret_value().strip():
        raise IntegrationConfigError("LLM_API_KEY / GEMINI_API_KEY is not configured.")

    provider_name = cfg.resolved_provider()
    if provider_name != "gemini":
        raise IntegrationConfigError(f"Unsupported LLM provider: {provider_name}")

    return GeminiLLMProvider(
        api_key=cfg.llm_api_key.get_secret_value(),
        model=cfg.llm_model,
        base_url=cfg.llm_base_url,
        timeout_seconds=cfg.api_timeout_seconds,
        max_retries=cfg.api_max_retries,
        temperature=cfg.llm_temperature,
        transport=transport,
    )


def generate_with_fallback(
    *,
    system_prompt: str,
    user_prompt: str,
    fallback_builder: Callable[[str], dict[str, Any]],
    response_schema: type[TSchema] | None = None,
    settings: IntegrationSettings | None = None,
    transport: httpx.BaseTransport | None = None,
) -> LLMResult:
    """Call the configured LLM provider and return a deterministic fallback on any failure."""
    cfg = settings or get_integration_settings()
    try:
        provider = get_llm_provider(cfg, transport=transport)
        return provider.generate_structured(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            response_schema=response_schema,
        )
    except IntegrationError as exc:
        logger.warning(
            "LLM provider failed (%s); returning deterministic fallback.", exc.code
        )
        fallback_payload = fallback_builder(exc.code)
        return LLMResult(
            text=json.dumps(fallback_payload),
            parsed_json=fallback_payload,
            provider=cfg.resolved_provider(),
            model=cfg.llm_model,
            used_fallback=True,
            fallback_reason=exc.message,
        )
