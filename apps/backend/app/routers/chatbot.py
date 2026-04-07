import logging
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/chatbot", tags=["chatbot"])

llm_generator = None


def get_llm():
    global llm_generator
    if llm_generator is None:
        from .services.llm import LocalLLMGenerator
        llm_generator = LocalLLMGenerator()
    return llm_generator


class ChatRequest(BaseModel):
    message: str


class ChatResponse(BaseModel):
    response: str


@router.post("", response_model=ChatResponse)
async def chatbot(request: ChatRequest):
    try:
        llm = get_llm()
        response = llm.generate(request.message)
        return ChatResponse(response=response)
    except Exception as e:
        logger.error("Local chatbot error: %s", e)
        raise HTTPException(status_code=500, detail=f"Chatbot error: {str(e)}")
