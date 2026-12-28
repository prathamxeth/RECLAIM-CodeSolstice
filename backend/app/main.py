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
from app.core.config import get_settings
from app.core.logging import setup_logging
from app.services.ai_service import AIServiceUnavailableError

settings = get_settings()
setup_logging(settings.log_level)
logger = logging.getLogger(__name__)

app = FastAPI(
    title=settings.app_name,
    version="0.3.0",
    docs_url="/docs",
    redoc_url="/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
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


app.include_router(health_router)
app.include_router(auth_router)
app.include_router(users_router)
app.include_router(situations_router)
app.include_router(actions_router)
app.include_router(dashboard_router)
logger.info("FastAPI application initialized in %s mode", settings.app_env)
