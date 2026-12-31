import logging
import re
import time
import uuid
from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import InterfaceError, OperationalError

from app.api.actions import router as actions_router
from app.api.ai_rag import router as ai_rag_router
from app.api.auth import router as auth_router
from app.api.dashboard import router as dashboard_router
from app.api.health import router as health_router
from app.api.situations import router as situations_router
from app.api.users import router as users_router
from app.api.voice import router as voice_router
from app.core.config import get_settings
from app.core.logging import setup_logging
from app.services.ai_service import AIServiceUnavailableError
from app.services.sarvam_voice import VoiceProviderRequestError
from app.services.voice_service import (
    VoiceProviderTimeoutError,
    VoiceProviderUnavailableError,
)

settings = get_settings()
setup_logging(settings.log_level)
settings.validate_production_security()
logger = logging.getLogger(__name__)

app = FastAPI(
    title=settings.app_name,
    version="0.3.0",
    docs_url="/docs",
    redoc_url="/redoc",
)

_SAFE_REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9._-]{8,64}$")


def _resolve_request_id(raw_id: str | None) -> str:
    if raw_id and _SAFE_REQUEST_ID_RE.match(raw_id.strip()):
        return raw_id.strip()
    return uuid.uuid4().hex


if settings.cors_origin_list:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
        expose_headers=["X-Request-ID"],
    )


@app.middleware("http")
async def request_correlation_middleware(request: Request, call_next):
    """Attach a validated correlation ID and log safe request lifecycle metadata."""
    request_id = _resolve_request_id(request.headers.get("X-Request-ID"))
    request.state.request_id = request_id
    started = time.perf_counter()

    response = await call_next(request)
    duration_ms = round((time.perf_counter() - started) * 1000, 2)
    response.headers["X-Request-ID"] = request_id
    logger.info(
        "request_id=%s method=%s path=%s status=%s duration_ms=%s",
        request_id,
        request.method,
        request.url.path,
        response.status_code,
        duration_ms,
    )
    return response


@app.exception_handler(AIServiceUnavailableError)
async def ai_service_unavailable_handler(
    request: Request,
    exc: AIServiceUnavailableError,
) -> JSONResponse:
    """Return an explicit 503 response when the downstream AI/RAG service is unavailable."""
    request_id = getattr(request.state, "request_id", None) or _resolve_request_id(
        request.headers.get("X-Request-ID")
    )
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        headers={"X-Request-ID": request_id},
        content={
            "detail": {
                "code": "ai_service_unavailable",
                "message": str(exc),
                "request_id": request_id,
            }
        },
    )


@app.exception_handler(VoiceProviderRequestError)
async def voice_provider_request_error_handler(
    request: Request,
    exc: VoiceProviderRequestError,
) -> JSONResponse:
    """Return typed, sanitized error responses for upstream voice provider failures."""
    request_id = getattr(request.state, "request_id", None) or _resolve_request_id(
        request.headers.get("X-Request-ID")
    )
    headers = {"X-Request-ID": request_id}
    if exc.retry_after:
        headers["Retry-After"] = exc.retry_after
    return JSONResponse(
        status_code=exc.status_code,
        headers=headers,
        content={
            "detail": {
                "code": exc.code,
                "message": exc.message,
                "recoverable": exc.recoverable,
                "request_id": request_id,
            }
        },
    )


@app.exception_handler(VoiceProviderUnavailableError)
async def voice_provider_unavailable_handler(
    _request: Request,
    exc: VoiceProviderUnavailableError,
) -> JSONResponse:
    """Return an explicit 503 response when the voice provider is not wired."""
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content={
            "detail": {
                "code": "voice_provider_unavailable",
                "message": str(exc),
            }
        },
    )


@app.exception_handler(VoiceProviderTimeoutError)
async def voice_provider_timeout_handler(
    _request: Request,
    exc: VoiceProviderTimeoutError,
) -> JSONResponse:
    """Return an explicit 504 response when the voice provider times out."""
    return JSONResponse(
        status_code=status.HTTP_504_GATEWAY_TIMEOUT,
        content={
            "detail": {
                "code": "voice_provider_timeout",
                "message": str(exc),
            }
        },
    )


@app.exception_handler(OperationalError)
@app.exception_handler(InterfaceError)
async def database_unavailable_handler(
    request: Request,
    exc: Exception,
) -> JSONResponse:
    """Return a structured 503 response on database connectivity failures."""
    request_id = getattr(request.state, "request_id", None) or _resolve_request_id(
        request.headers.get("X-Request-ID")
    )
    logger.error(
        "Database unavailable request_id=%s type=%s method=%s path=%s",
        request_id,
        type(exc).__name__,
        request.method,
        request.url.path,
    )
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        headers={"X-Request-ID": request_id},
        content={
            "detail": {
                "code": "database_unavailable",
                "message": "Database service is temporarily unavailable.",
                "request_id": request_id,
            }
        },
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(
    request: Request,
    exc: Exception,
) -> JSONResponse:
    """Return a structured 500 error without exposing sensitive payloads or stack traces."""
    request_id = getattr(request.state, "request_id", None) or _resolve_request_id(
        request.headers.get("X-Request-ID")
    )
    logger.error(
        "Unhandled error request_id=%s type=%s method=%s path=%s",
        request_id,
        type(exc).__name__,
        request.method,
        request.url.path,
    )
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        headers={"X-Request-ID": request_id},
        content={
            "detail": {
                "code": "internal_server_error",
                "message": "An unexpected internal error occurred.",
                "request_id": request_id,
            }
        },
    )


app.include_router(health_router)
app.include_router(auth_router)
app.include_router(users_router)
app.include_router(situations_router)
app.include_router(actions_router)
app.include_router(ai_rag_router)
app.include_router(dashboard_router)
app.include_router(voice_router)
logger.info("FastAPI application initialized in %s mode", settings.app_env)
