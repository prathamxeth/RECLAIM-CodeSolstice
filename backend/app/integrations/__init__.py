"""Minimal API integration foundation for external connectors and config."""

from app.integrations.config import IntegrationSettings, get_integration_settings
from app.integrations.errors import (
    ExternalServiceError,
    IntegrationConfigError,
    IntegrationError,
    IntegrationTimeoutError,
)
from app.integrations.http_client import ExternalAPIConnector
from app.integrations.llm_provider import (
    BaseLLMProvider,
    GeminiLLMProvider,
    LLMResult,
    generate_with_fallback,
    get_llm_provider,
)
from app.integrations.schemas import ConnectorStatus, IntegrationErrorResponse

__all__ = [
    "BaseLLMProvider",
    "ConnectorStatus",
    "ExternalAPIConnector",
    "ExternalServiceError",
    "GeminiLLMProvider",
    "IntegrationConfigError",
    "IntegrationError",
    "IntegrationErrorResponse",
    "IntegrationSettings",
    "IntegrationTimeoutError",
    "LLMResult",
    "generate_with_fallback",
    "get_integration_settings",
    "get_llm_provider",
]
