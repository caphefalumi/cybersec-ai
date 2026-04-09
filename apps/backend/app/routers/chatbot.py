import logging

import httpx
from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from ..config import settings

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/chatbot", tags=["chatbot"])


class ChatRequest(BaseModel):
    message: str
    history: list = []


class ChatResponse(BaseModel):
    response: str
    tool_results: list = []
    sources: list = []


@router.post("/stream")
async def chatbot_stream(request: ChatRequest):
    """Proxy streaming chatbot requests to Cloudflare Worker"""
    try:
        async with httpx.AsyncClient(timeout=120.0) as client:
            async with client.stream(
                "POST",
                f"{settings.WORKER_URL}/api/chatbot/stream",
                json={"message": request.message, "history": request.history},
            ) as response:
                if response.status_code != 200:
                    error_text = await response.aread()
                    logger.error("Worker error: %s", error_text)
                    raise HTTPException(
                        status_code=response.status_code,
                        detail="Chatbot service unavailable",
                    )

                async def stream_generator():
                    async for chunk in response.aiter_bytes():
                        yield chunk

                return StreamingResponse(
                    stream_generator(),
                    media_type="text/event-stream",
                    headers={
                        "Cache-Control": "no-cache",
                        "Connection": "keep-alive",
                    },
                )
    except httpx.TimeoutException:
        logger.error("Worker timeout")
        raise HTTPException(status_code=504, detail="Request timeout")
    except Exception as e:
        logger.error("Chatbot proxy error: %s", e)
        raise HTTPException(status_code=500, detail=f"Chatbot error: {e!s}")


@router.post("", response_model=ChatResponse)
async def chatbot(request: ChatRequest):
    """Proxy non-streaming chatbot requests to Cloudflare Worker"""
    try:
        async with httpx.AsyncClient(timeout=120.0) as client:
            response = await client.post(
                f"{settings.WORKER_URL}/api/chatbot",
                json={"message": request.message, "history": request.history},
            )

            if response.status_code != 200:
                logger.error("Worker error: %s", response.text)
                raise HTTPException(
                    status_code=response.status_code, detail="Chatbot service unavailable"
                )

            return response.json()
    except httpx.TimeoutException:
        logger.error("Worker timeout")
        raise HTTPException(status_code=504, detail="Request timeout")
    except Exception as e:
        logger.error("Chatbot proxy error: %s", e)
        raise HTTPException(status_code=500, detail=f"Chatbot error: {e!s}")
