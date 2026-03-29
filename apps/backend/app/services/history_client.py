"""
History Client Service

Posts prediction records to the Cloudflare Worker (D1-backed) instead of
writing to a local JSON file. Falls back silently so prediction endpoints
still work even if the Worker is unreachable.
"""

import os
import logging
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, Optional

import httpx

logger = logging.getLogger(__name__)

# Worker URL — override via HISTORY_WORKER_URL env var in production
WORKER_URL = os.getenv("HISTORY_WORKER_URL", "http://localhost:8787")


def _make_id() -> str:
    return f"pred_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:8]}"


async def save_prediction(
    input_type: str,
    model_used: str,
    result_summary: Dict[str, Any],
    metadata: Optional[Dict[str, Any]] = None,
    confidence_avg: Optional[float] = None,
    uncertain_count: Optional[int] = None,
) -> Optional[str]:
    """
    POST a prediction record to the Worker's /api/predictions endpoint.

    Returns the new record id on success, None on failure.
    """
    record_id = _make_id()
    payload = {
        "id": record_id,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "input_type": input_type,
        "model_used": model_used,
        "result_summary": result_summary,
        "metadata": metadata,
        "confidence_avg": confidence_avg,
        "uncertain_count": uncertain_count,
    }

    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.post(f"{WORKER_URL}/api/predictions", json=payload)
            resp.raise_for_status()
            logger.info(f"Saved prediction history: {record_id}")
            return record_id
    except Exception as exc:
        # Non-fatal — prediction result is still returned to the user
        logger.warning(f"Failed to save prediction history (worker unreachable?): {exc}")
        return None
