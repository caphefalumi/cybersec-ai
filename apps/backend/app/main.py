import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .middleware import log_requests_middleware, rate_limit_middleware
from .routers import (
    chatbot_router,
    get_upload_job_result,
    get_upload_job_status,
    history_router,
    predict_router,
    upload_csv,
)

# Configure root logger so structured output flows to stdout in all deployment modes.
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


def create_app() -> FastAPI:
    # Use a factory function instead of a bare module-level instance so test
    # suites can call create_app() with different settings per test.
    app = FastAPI(
        title=settings.APP_TITLE,
        description=settings.APP_DESCRIPTION,
        version=settings.APP_VERSION,
    )

    # CORS must be registered before custom middleware so preflight OPTIONS
    # requests are resolved inside FastAPI's own CORS handler.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "Authorization"],
    )

    # Middleware added last is executed first for incoming requests, so
    # rate-limiting runs before logging to avoid counting rejected requests.
    app.middleware("http")(rate_limit_middleware)
    app.middleware("http")(log_requests_middleware)

    # Prediction and history routers use APIRouter for prefix/tag grouping.
    app.include_router(predict_router)
    # Upload routes use add_api_route instead of a router because each
    # endpoint has bespoke signature types (multipart, SSE, etc.).
    app.add_api_route("/api/upload", upload_csv, methods=["POST"])
    app.add_api_route("/api/upload/jobs/{job_id}", get_upload_job_status, methods=["GET"])
    app.add_api_route("/api/upload/jobs/{job_id}/result", get_upload_job_result, methods=["GET"])
    app.include_router(history_router)
    app.include_router(chatbot_router)

    @app.get("/health")
    async def health_check():
        # Shallow liveness probe — does not exercise DB or model loading.
        return {
            "status": "healthy",
            "service": "cybersecurity-ai-api",
            "version": settings.APP_VERSION,
        }

    @app.get("/")
    async def root():
        return {
            "message": settings.APP_TITLE,
            "version": settings.APP_VERSION,
        }

    return app


app = create_app()
