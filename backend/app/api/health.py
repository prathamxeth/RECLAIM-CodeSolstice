from fastapi import APIRouter, Response, status

from app.core.config import get_settings
from app.core.database import check_database_connection

router = APIRouter(tags=["health"])


@router.get("/health")
def health_check() -> dict[str, str]:
    """Liveness probe: confirm the API process is running."""
    settings = get_settings()
    return {
        "status": "ok",
        "service": settings.app_name,
        "environment": settings.app_env,
    }


@router.get("/health/ready")
def readiness_check(response: Response) -> dict[str, object]:
    """Readiness probe: verify PostgreSQL connectivity without exposing connection details."""
    db_ok = check_database_connection()
    if not db_ok:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
        return {
            "status": "not_ready",
            "checks": {"database": "unavailable"},
        }
    return {
        "status": "ready",
        "checks": {"database": "ok"},
    }
