class IntegrationError(Exception):
    """Base error for external API and integration failures."""

    def __init__(
        self,
        message: str,
        *,
        code: str = "INTEGRATION_ERROR",
        status_code: int = 502,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.code = code
        self.status_code = status_code


class IntegrationConfigError(IntegrationError):
    """Raised when required integration configuration or credentials are missing."""

    def __init__(self, message: str) -> None:
        super().__init__(message, code="INTEGRATION_CONFIG_ERROR", status_code=500)


class IntegrationTimeoutError(IntegrationError):
    """Raised when an external API request exceeds the configured timeout."""

    def __init__(self, service: str, timeout_seconds: float) -> None:
        super().__init__(
            f"{service} request timed out after {timeout_seconds:.1f}s",
            code="INTEGRATION_TIMEOUT",
            status_code=504,
        )


class ExternalServiceError(IntegrationError):
    """Raised when an external API returns an error or invalid payload."""

    def __init__(self, service: str, detail: str, status_code: int = 502) -> None:
        super().__init__(
            f"{service} error: {detail}",
            code="EXTERNAL_SERVICE_ERROR",
            status_code=status_code,
        )
