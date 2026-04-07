"""
FastAPI dependency injection helpers.

Best practice: collect reusable dependencies here so routers stay thin
and testable.  Each dependency is a function decorated with @staticmethod
or placed at module level so it can be overridden in tests.
"""
from __future__ import annotations

import logging
import time
from collections import defaultdict
from typing import TYPE_CHECKING

from fastapi import Request
from fastapi.responses import JSONResponse

from .config import settings

if TYPE_CHECKING:
    pass

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Rate-limiting state
# ---------------------------------------------------------------------------
_rate_limit_storage: dict[str, tuple[int, float]] = defaultdict(
    lambda: (0, time.time())
)


def get_client_ip(request: Request) -> str:
    """Extract client IP from request, respecting X-Forwarded-For."""
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def check_rate_limit(request: Request) -> JSONResponse | None:
    """
    Check rate limit for the incoming request.

    Returns None if within limit; returns a 429 JSONResponse if exceeded.
    Call this at the top of rate-limit middleware functions.
    """
    client_ip = get_client_ip(request)
    current_time = time.time()

    request_count, window_start = _rate_limit_storage[client_ip]

    if current_time - window_start > settings.RATE_LIMIT_WINDOW:
        request_count = 0
        window_start = current_time

    if request_count >= settings.RATE_LIMIT_REQUESTS:
        retry_after = int(settings.RATE_LIMIT_WINDOW - (current_time - window_start))
        return JSONResponse(
            status_code=429,
            content={"error": "Rate limit exceeded", "retry_after": retry_after},
            headers={"Retry-After": str(retry_after)},
        )

    _rate_limit_storage[client_ip] = (request_count + 1, window_start)
    return None


def is_health_path(path: str) -> bool:
    """Paths that bypass rate limiting."""
    return path in {"/health", "/"}
