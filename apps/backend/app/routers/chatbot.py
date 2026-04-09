import logging

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from ..services.llm import generate_chat_response, stream_chat_response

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
    """Stream AI-generated responses for cybersecurity queries"""
    return StreamingResponse(
        stream_chat_response(request.message, request.history),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
        },
    )


@router.post("", response_model=ChatResponse)
async def chatbot(request: ChatRequest):
    """Generate AI responses for cybersecurity queries"""
    try:
        result = await generate_chat_response(request.message, request.history)
        return result
    except Exception as e:
        logger.error("Chatbot error: %s", e)
        raise HTTPException(status_code=500, detail=f"Chatbot error: {e!s}")
