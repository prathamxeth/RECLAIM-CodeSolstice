import logging
from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.actions import router as actions_router
from app.api.auth import router as auth_router
from app.api.dashboard import router as dashboard_router
from app.api.health import router as health_router
from app.api.situations import router as situations_router
from app.api.users import router as users_router
from app.api.voice import router as voice_router
from app.core.config import get_settings
from app.core.logging import setup_logging
from app.services.ai_service import AIServiceUnavailableError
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

if settings.cors_origin_list:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["Authorization", "Content-Type"],
    )


@app.exception_handler(AIServiceUnavailableError)
async def ai_service_unavailable_handler(
    _request: Request,
    exc: AIServiceUnavailableError,
) -> JSONResponse:
    """Return an explicit 503 response when the downstream AI/RAG service is unavailable."""
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content={
            "detail": {
                "code": "ai_service_unavailable",
                "message": str(exc),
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


@app.exception_handler(Exception)
async def unhandled_exception_handler(
    request: Request,
    exc: Exception,
) -> JSONResponse:
    """Return a structured 500 error without exposing sensitive payloads or stack traces."""
    logger.error(
        "Unhandled error type=%s method=%s path=%s",
        type(exc).__name__,
        request.method,
        request.url.path,
    )
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "detail": {
                "code": "internal_server_error",
                "message": "An unexpected internal error occurred.",
            }
        },
    )


app.include_router(health_router)
app.include_router(auth_router)
app.include_router(users_router)
app.include_router(situations_router)
app.include_router(actions_router)
app.include_router(dashboard_router)
app.include_router(voice_router)
logger.info("FastAPI application initialized in %s mode", settings.app_env)
