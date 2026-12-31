from pydantic import BaseModel, Field


class IntegrationErrorResponse(BaseModel):
    """Standardized error envelope for integration failures."""

    code: str = Field(..., description="Machine-readable error code")
    message: str = Field(..., description="Human-readable error summary")
    status_code: int = Field(..., ge=400, le=599)


class ConnectorStatus(BaseModel):
    """Non-sensitive status summary for an external connector."""

    provider: str | None = None
    configured: bool = False
    timeout_seconds: float
