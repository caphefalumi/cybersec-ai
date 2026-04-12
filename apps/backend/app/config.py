"""
Application configuration loaded from environment variables.

Best practice: centralize all environment-based settings here instead of
scattering os.environ.get() calls throughout the codebase.
"""

from __future__ import annotations

import os


class Settings:
    """Application settings loaded from environment variables."""

    # API Identity
    APP_TITLE: str = "Cybersecurity AI API"
    APP_DESCRIPTION: str = "AI-powered fraud detection, phishing URL detection, text analysis, and AI chatbot"
    APP_VERSION: str = "2.0.0"

    # Cloudflare Worker (history store)
    WORKER_URL: str = os.environ.get(
        "WORKER_URL",
        "https://cybersec-history-worker.dangduytoan13l.workers.dev",
    )

    # CORS
    CORS_ORIGINS: list[str] = [
        "http://localhost:5173",
        "http://localhost:3000",
        "https://cybersec-ai.pages.dev",
    ]

    # Rate Limiting
    RATE_LIMIT_REQUESTS: int = 100
    RATE_LIMIT_WINDOW: int = 60  # seconds

    # Upload
    MAX_UPLOAD_SIZE_BYTES: int = 700 * 1024 * 1024  # 700 MB
    # DistilBERT URL inference is far slower per row than tree models, so a
    # tighter row cap prevents response timeouts on large files.
    MAX_DISTILBERT_URL_ROWS: int = 300_000
    # Truncate the prediction_frame in JSON responses to avoid HTTP body
    # size limits when returning many rows to the frontend.
    MAX_RESPONSE_TABLE_ROWS: int = 10_000
    CSV_CHUNK_SIZE: int = 10_000
    DISTILBERT_CHUNK_SIZE: int = 1_000  # smaller chunks for frequent progress updates

    # Valid model names grouped by prediction task. Requests specifying an
    # unsupported combination are rejected before any model is loaded.
    ALLOWED_MODELS_BY_TASK: dict[str, set[str]] = {
        "credit_card": {"lightgbm", "xgboost"},
        "phishing_url": {"random_forest", "xgboost", "distilbert"},
        "phishing_email": {"random_forest", "tfidf", "distilbert"},
        "phishing_sms": {"distilbert", "tinybert", "electra_small_discriminator"},
    }

    # None means predict every available row without sub-sampling.
    ROWS_TO_PREDICT_OPTIONS: dict[str, int | None] = {
        "5000": 5000,
        "10000": 10000,
        "100000": 100000,
        "all": None,
    }


settings = Settings()
