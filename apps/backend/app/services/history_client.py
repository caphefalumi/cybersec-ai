"""
Client for the Cloudflare Worker history store.

Handles saving prediction records to the external Worker API.
"""

import logging
import time
import uuid

import httpx

from ..config import settings

logger = logging.getLogger(__name__)


async def save_prediction_to_worker(
    input_type: str,
    model_used: str,
    result_summary: dict,
    metadata: dict | None = None,
    auth_token: str | None = None,
) -> None:
    try:
        headers = {}
        if auth_token:
            headers["Authorization"] = f"Bearer {auth_token}"

        async with httpx.AsyncClient(timeout=10.0) as client:
            await client.post(
                f"{settings.WORKER_URL}/api/predictions",
                json={
                    "id": str(uuid.uuid4()),
                    "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ"),
                    "input_type": input_type,
                    "model_used": model_used,
                    "result_summary": result_summary,
                    "metadata": metadata,
                },
                headers=headers,
            )
    except Exception as e:
        logger.warning("Worker save error (non-fatal): %s", e)


def extract_auth_token(request) -> str | None:
    auth_header = getattr(request, "headers", {}).get("authorization", "")
    if auth_header.startswith("Bearer "):
        return auth_header[7:]
    return None
