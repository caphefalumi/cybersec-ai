from typing import Optional

from pydantic import BaseModel


class ChatRequest(BaseModel):
    message: str
    history: Optional[list] = None


class ToolResult(BaseModel):
    tool: str
    result: dict


class ChatResponse(BaseModel):
    response: str
    tool_results: list[ToolResult]
    sources: list
