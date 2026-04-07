"""
AI chatbot router powered by Cloudflare AI (Nemotron-3-120B).

Supports tool-calling for real-time threat analysis.
"""
import json
import logging
from typing import Optional

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from ..constants import CYBERSECURITY_PROMPT, TOOL_DEFINITIONS
from ..services.prediction import get_prediction_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/chatbot", tags=["chatbot"])


async def call_tool(tool_name: str, arguments: dict) -> dict:
    if tool_name == "analyze_url":
        url = arguments.get("url", "")
        try:
            service = get_prediction_service()
            results = service.predict_url(url)
        except Exception as e:
            logger.warning("ML model error: %s", e)
            results = {
                "predictions": [0],
                "labels": ["unknown"],
                "confidence_scores": [0.5],
                "uncertain_flags": [True],
            }

        prediction = results["predictions"][0]
        label = results["labels"][0]
        confidence = results["confidence_scores"][0]
        risk = (
            "high"
            if prediction == 1 and confidence > 0.8
            else "medium" if prediction == 1 else "low"
        )

        return {
            "url": url,
            "is_phishing": prediction == 1,
            "risk_level": risk,
            "confidence": confidence,
            "analysis": f"This URL is classified as {label} with {confidence*100:.1f}% confidence.",
        }

    if tool_name == "analyze_text":
        text = arguments.get("text", "")
        text_type = arguments.get("text_type", "email")
        try:
            service = get_prediction_service()
            results = service.predict_text(text, text_type)
        except Exception as e:
            logger.warning("ML model error: %s", e)
            results = {
                "predictions": [0],
                "labels": ["unknown"],
                "confidence_scores": [0.5],
                "uncertain_flags": [True],
            }

        prediction = results["predictions"][0]
        label = results["labels"][0]
        confidence = results["confidence_scores"][0]

        return {
            "text_type": text_type,
            "is_phishing": prediction == 1,
            "risk_level": (
                "high"
                if prediction == 1 and confidence > 0.8
                else "medium" if prediction == 1 else "low"
            ),
            "confidence": confidence,
            "suspicious_keywords": results.get("suspicious_keywords", []),
            "analysis": f"This {text_type} is classified as {label} with {confidence*100:.1f}% confidence.",
        }

    return {"error": f"Unknown tool: {tool_name}"}


@router.post("")
async def chatbot(request: Request):
    try:
        body = await request.json()
        user_message = body.get("message", "")
        history = body.get("history", [])
        ai = request.app.state.AI

        messages = [{"role": "system", "content": CYBERSECURITY_PROMPT}]
        messages.extend(history[-10:])
        messages.append({"role": "user", "content": user_message})

        response = await ai.run(
            "@cf/nvidia/nemotron-3-120b-a12b",
            {"messages": messages, "tools": TOOL_DEFINITIONS},
        )

        response_text = response.get("response", "")
        tool_calls = response.get("tool_calls", [])

        tool_results = []
        for tool_call in tool_calls:
            tool_name = tool_call.get("name") or tool_call.get("toolName")
            args = tool_call.get("arguments") or {}
            if isinstance(args, str):
                args = json.loads(args)

            result = await call_tool(tool_name, args)
            tool_results.append({"tool": tool_name, "result": result})

            messages.append(
                {"role": "tool", "content": json.dumps(result), "name": tool_name}
            )

        if tool_results:
            final_response = await ai.run(
                "@cf/nvidia/nemotron-3-120b-a12b", {"messages": messages}
            )
            response_text = final_response.get("response", response_text)

        return {
            "response": response_text,
            "tool_results": tool_results,
            "sources": [],
        }
    except Exception as e:
        logger.error("Chatbot error: %s", e)
        return JSONResponse(
            status_code=500, content={"error": f"Chatbot error: {str(e)}"}
        )
