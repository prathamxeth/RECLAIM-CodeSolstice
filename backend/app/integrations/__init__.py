"""Minimal API integration foundation for external connectors and config."""

from app.integrations.config import IntegrationSettings, get_integration_settings
from app.integrations.errors import (
    ExternalServiceError,
    IntegrationConfigError,
    IntegrationError,
    IntegrationTimeoutError,
)
from app.integrations.http_client import ExternalAPIConnector
from app.integrations.schemas import ConnectorStatus, IntegrationErrorResponse

__all__ = [
    "ConnectorStatus",
    "ExternalAPIConnector",
    "ExternalServiceError",
    "IntegrationConfigError",
    "IntegrationError",
    "IntegrationErrorResponse",
    "IntegrationSettings",
    "IntegrationTimeoutError",
    "get_integration_settings",
]
