from fastapi import FastAPI, Request, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import logging
import time
import json
import os
import uuid
import httpx
from typing import Optional
from fastapi import FastAPI, Request

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

WORKER_URL = os.environ.get("WORKER_URL", "https://cybersec-history-worker.dangduytoan13l.workers.dev")

async def save_prediction_to_worker(input_type: str, model_used: str, result_summary: dict, metadata: dict = None):
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.post(
                f"{WORKER_URL}/api/predictions",
                json={
                    "id": str(uuid.uuid4()),
                    "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ"),
                    "input_type": input_type,
                    "model_used": model_used,
                    "result_summary": result_summary,
                    "metadata": metadata,
                }
            )
            if response.status_code == 201:
                logger.info(f"Saved prediction to Worker: {input_type}")
                return response.json()
            else:
                logger.warning(f"Failed to save prediction: {response.status_code}")
                return None
    except Exception as e:
        logger.warning(f"Worker save error (non-fatal): {e}")
        return None

app = FastAPI(
    title="Cybersecurity AI API",
    description="AI-powered fraud detection, phishing URL detection, text analysis, and AI chatbot",
    version="2.0.0"
)

rate_limit_storage = {}
RATE_LIMIT_REQUESTS = 100
RATE_LIMIT_WINDOW = 60

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000", "https://cybersec-ai.pages.dev"],
    allow_credentials=True,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)


def get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next):
    client_ip = get_client_ip(request)
    
    if request.url.path in ["/health", "/"]:
        return await call_next(request)
    
    current_time = time.time()
    
    if client_ip not in rate_limit_storage:
        rate_limit_storage[client_ip] = (0, current_time)
    
    request_count, window_start = rate_limit_storage[client_ip]
    
    if current_time - window_start > RATE_LIMIT_WINDOW:
        request_count = 0
        window_start = current_time
    
    if request_count >= RATE_LIMIT_REQUESTS:
        retry_after = int(RATE_LIMIT_WINDOW - (current_time - window_start))
        return JSONResponse(
            status_code=429,
            content={"error": "Rate limit exceeded", "retry_after": retry_after},
            headers={"Retry-After": str(retry_after)}
        )
    
    rate_limit_storage[client_ip] = (request_count + 1, window_start)
    return await call_next(request)


@app.middleware("http")
async def log_requests(request: Request, call_next):
    start_time = time.time()
    response = await call_next(request)
    duration = time.time() - start_time
    logger.info(f"{request.method} {request.url.path} - {response.status_code} - {duration:.3f}s")
    return response

from .routers.predict import router as predict_router
from .routers.upload import upload_csv, get_upload_job_status, get_upload_job_result

app.include_router(predict_router)
app.add_api_route("/api/upload", upload_csv, methods=["POST"])
app.add_api_route("/api/upload/jobs/{job_id}", get_upload_job_status, methods=["GET"])
app.add_api_route("/api/upload/jobs/{job_id}/result", get_upload_job_result, methods=["GET"])


@app.get("/health")
async def health_check():
    return {
        "status": "healthy", 
        "service": "cybersecurity-ai-api",
        "version": "2.0.0"
    }


@app.get("/")
async def root():
    return {
        "message": "Cybersecurity AI API",
        "version": "2.0.0",
    }


@app.get("/api/predictions")
async def get_predictions(
    page: int = 1,
    limit: int = 20,
    input_type: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
):
    try:
        limit = min(100, max(1, limit))
        params = {"page": page, "limit": limit}
        if input_type:
            params["input_type"] = input_type
        if start_date:
            params["start_date"] = start_date
        if end_date:
            params["end_date"] = end_date
        
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(f"{WORKER_URL}/api/predictions", params=params)
            if response.status_code == 200:
                return response.json()
            return []
    except Exception as e:
        logger.error(f"Error fetching predictions: {e}")
        return []


@app.get("/api/predictions/{pred_id}")
async def get_prediction(pred_id: str):
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(f"{WORKER_URL}/api/predictions/{pred_id}")
            if response.status_code == 200:
                return response.json()
            return JSONResponse(status_code=404, content={"error": f"Prediction '{pred_id}' not found"})
    except Exception as e:
        logger.error(f"Error fetching prediction: {e}")
        return JSONResponse(status_code=500, content={"error": str(e)})


@app.post("/api/predictions")
async def create_prediction(request: Request):
    try:
        body = await request.json()
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.post(f"{WORKER_URL}/api/predictions", json=body)
            if response.status_code == 201:
                return response.json()
            return JSONResponse(status_code=response.status_code, content=response.json())
    except Exception as e:
        logger.error(f"Error creating prediction: {e}")
        return JSONResponse(status_code=500, content={"error": str(e)})


@app.delete("/api/predictions/{pred_id}")
async def delete_prediction(pred_id: str):
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.delete(f"{WORKER_URL}/api/predictions/{pred_id}")
            if response.status_code == 204:
                return {"status": "deleted", "id": pred_id}
            if response.status_code == 404:
                return JSONResponse(status_code=404, content={"error": f"Prediction '{pred_id}' not found"})
            return JSONResponse(status_code=response.status_code, content={"error": "Delete failed"})
    except Exception as e:
        logger.error(f"Error deleting prediction: {e}")
        return JSONResponse(status_code=500, content={"error": str(e)})


CYBERSECURITY_PROMPT = """You are CyberSec AI - an expert cybersecurity assistant specializing in:
- Phishing URL detection and analysis
- Email fraud identification
- Credit card fraud detection
- SMS/Message scam detection
- Security best practices

You have access to tools to analyze URLs and text for security threats. When a user provides a URL, text, or asks about security, use the appropriate tool to help them.

Available tools:
- analyze_url: Analyze a URL for phishing/malicious indicators
- analyze_text: Analyze text (email, SMS) for phishing/fraud
- check_file_safety: Analyze uploaded content for threats

Always use tools when user provides content to analyze. Provide clear, helpful results."""


TOOL_DEFINITIONS = [
    {
        "name": "analyze_url",
        "description": "Analyze a URL to determine if it's a phishing attempt or malicious. Use when user provides a URL to check or asks about URL safety.",
        "parameters": {
            "type": "object",
            "properties": {
                "url": {"type": "string", "description": "The URL to analyze"}
            },
            "required": ["url"]
        }
    },
    {
        "name": "analyze_text",
        "description": "Analyze text content (email, SMS, message) for phishing or fraud indicators. Use when user provides text to check or asks about message safety.",
        "parameters": {
            "type": "object",
            "properties": {
                "text": {"type": "string", "description": "The text content to analyze"},
                "text_type": {"type": "string", "description": "Type of text: 'email' or 'sms'", "enum": ["email", "sms"]}
            },
            "required": ["text"]
        }
    },
]


async def call_tool(tool_name: str, arguments: dict) -> dict:
    if tool_name == "analyze_url":
        url = arguments.get("url", "")
        try:
            from .services.prediction import get_prediction_service
            service = get_prediction_service()
            results = service.predict_url(url)
        except Exception as e:
            logger.warning(f"ML model error: {e}")
            results = {
                "predictions": [0], "labels": ["unknown"],
                "confidence_scores": [0.5], "uncertain_flags": [True]
            }
        
        prediction = results["predictions"][0]
        label = results["labels"][0]
        confidence = results["confidence_scores"][0]
        risk = "high" if prediction == 1 and confidence > 0.8 else "medium" if prediction == 1 else "low"
        
        return {
            "url": url,
            "is_phishing": prediction == 1,
            "risk_level": risk,
            "confidence": confidence,
            "analysis": f"This URL is classified as {label} with {confidence*100:.1f}% confidence."
        }
    
    elif tool_name == "analyze_text":
        text = arguments.get("text", "")
        text_type = arguments.get("text_type", "email")
        try:
            from .services.prediction import get_prediction_service
            service = get_prediction_service()
            results = service.predict_text(text, text_type)
        except Exception as e:
            logger.warning(f"ML model error: {e}")
            results = {
                "predictions": [0], "labels": ["unknown"],
                "confidence_scores": [0.5], "uncertain_flags": [True]
            }
        
        prediction = results["predictions"][0]
        label = results["labels"][0]
        confidence = results["confidence_scores"][0]
        
        return {
            "text_type": text_type,
            "is_phishing": prediction == 1,
            "risk_level": "high" if prediction == 1 and confidence > 0.8 else "medium" if prediction == 1 else "low",
            "confidence": confidence,
            "suspicious_keywords": results.get("suspicious_keywords", []),
            "analysis": f"This {text_type} is classified as {label} with {confidence*100:.1f}% confidence."
        }
    
    return {"error": f"Unknown tool: {tool_name}"}


class ChatRequest:
    def __init__(self, message: str, history: Optional[list] = None):
        self.message = message
        self.history = history or []


@app.post("/api/chatbot")
async def chatbot(request: Request):
    try:
        body = await request.json()
        user_message = body.get("message", "")
        history = body.get("history", [])
        
        ai = request.app.state.AI
        
        messages = [
            {"role": "system", "content": CYBERSECURITY_PROMPT},
        ]
        
        messages.extend(history[-10:])
        messages.append({"role": "user", "content": user_message})
        
        response = await ai.run(
            "@cf/nvidia/nemotron-3-120b-a12b",
            {
                "messages": messages,
                "tools": TOOL_DEFINITIONS,
            },
        )
        
        response_text = response.get("response", "")
        tool_calls = response.get("tool_calls", [])
        
        tool_results = []
        for tool_call in tool_calls:
            tool_name = tool_call.get("name") or tool_call.get("toolName")
            args = tool_call.get("arguments") or {}
            if isinstance(args, str):
                import json
                args = json.loads(args)
            
            result = await call_tool(tool_name, args)
            tool_results.append({
                "tool": tool_name,
                "result": result
            })
            
            messages.append({
                "role": "tool",
                "content": json.dumps(result),
                "name": tool_name
            })
        
        if tool_results:
            final_response = await ai.run(
                "@cf/nvidia/nemotron-3-120b-a12b",
                {"messages": messages},
            )
            response_text = final_response.get("response", response_text)
        
        return {
            "response": response_text,
            "tool_results": tool_results,
            "sources": [],
        }
    except Exception as e:
        logger.error(f"Chatbot error: {e}")
        return JSONResponse(status_code=500, content={"error": f"Chatbot error: {str(e)}"})
