"""
Rate-limiting HTTP middleware.

Checks IP-based rate limits for every non-health request.
"""

from fastapi import Request

from ..dependencies import check_rate_limit, is_health_path


async def rate_limit_middleware(request: Request, call_next):
    if is_health_path(request.url.path):
        return await call_next(request)

    limit_response = check_rate_limit(request)
    if limit_response is not None:
        return limit_response

    return await call_next(request)
