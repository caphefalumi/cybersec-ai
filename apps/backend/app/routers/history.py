"""
Prediction history CRUD router.

Proxies requests to the Cloudflare Worker history store.
"""

import logging

import httpx
from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from ..config import settings

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/predictions", tags=["history"])


@router.get("")
async def get_predictions(
    page: int = 1,
    limit: int = 20,
    input_type: str | None = None,
    start_date: str | None = None,
    end_date: str | None = None,
):
    # Cap limit server-side so clients cannot exhaust the Worker's D1 query budget.
    limit = min(100, max(1, limit))
    params = {"page": page, "limit": limit}
    if input_type:
        params["input_type"] = input_type
    if start_date:
        params["start_date"] = start_date
    if end_date:
        params["end_date"] = end_date

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(f"{settings.WORKER_URL}/api/predictions", params=params)
            if response.status_code == 200:
                return response.json()
            # Return an empty list rather than propagating a 5xx so the
            # history page gracefully shows no data on Worker outages.
            return []
    except Exception as e:
        logger.error("Error fetching predictions: %s", e)
        return []


@router.get("/{pred_id}")
async def get_prediction(pred_id: str):
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(f"{settings.WORKER_URL}/api/predictions/{pred_id}")
            if response.status_code == 200:
                return response.json()
            return JSONResponse(
                status_code=404,
                content={"error": f"Prediction '{pred_id}' not found"},
            )
    except Exception as e:
        logger.error("Error fetching prediction: %s", e)
        return JSONResponse(status_code=500, content={"error": str(e)})


@router.post("")
async def create_prediction(request: Request):
    try:
        body = await request.json()
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.post(f"{settings.WORKER_URL}/api/predictions", json=body)
            if response.status_code == 201:
                return response.json()
            return JSONResponse(
                status_code=response.status_code,
                content=response.json(),
            )
    except Exception as e:
        logger.error("Error creating prediction: %s", e)
        return JSONResponse(status_code=500, content={"error": str(e)})


@router.delete("/{pred_id}")
async def delete_prediction(pred_id: str):
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.delete(f"{settings.WORKER_URL}/api/predictions/{pred_id}")
            if response.status_code == 204:
                return {"status": "deleted", "id": pred_id}
            if response.status_code == 404:
                return JSONResponse(
                    status_code=404,
                    content={"error": f"Prediction '{pred_id}' not found"},
                )
            return JSONResponse(
                status_code=response.status_code,
                content={"error": "Delete failed"},
            )
    except Exception as e:
        logger.error("Error deleting prediction: %s", e)
        return JSONResponse(status_code=500, content={"error": str(e)})
