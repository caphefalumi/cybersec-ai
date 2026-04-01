from fastapi import FastAPI, Request, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import logging
import time
import json
from typing import Optional
from fastapi import FastAPI, Request

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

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

from .routers.predict import predict_url, predict_text
from .routers.upload import upload_csv

app.add_api_route("/api/predict/url", predict_url, methods=["POST"])
app.add_api_route("/api/predict/text", predict_text, methods=["POST"])
app.add_api_route("/api/upload", upload_csv, methods=["POST"])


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
    request: Request,
    page: int = 1,
    limit: int = 20,
    input_type: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
):
    try:
        limit = min(100, max(1, limit))
        offset = (page - 1) * limit
        
        query = "SELECT * FROM predictions WHERE 1=1"
        params = []
        
        if input_type:
            query += " AND input_type = ?"
            params.append(input_type)
        if start_date:
            query += " AND timestamp >= ?"
            params.append(start_date)
        if end_date:
            query += " AND timestamp <= ?"
            params.append(end_date)
        
        query += " ORDER BY timestamp DESC LIMIT ? OFFSET ?"
        params.extend([limit, offset])
        
        db = request.app.state.DB
        results = await db.prepare(query).bind(*params).all()
        
        predictions = []
        for row in results:
            predictions.append({
                "id": row.get("id"),
                "timestamp": row.get("timestamp"),
                "input_type": row.get("input_type"),
                "model_used": row.get("model_used"),
                "result_summary": json.loads(row.get("result_summary", "{}")),
                "metadata": json.loads(row.get("metadata")) if row.get("metadata") else None,
                "confidence_avg": row.get("confidence_avg"),
                "uncertain_count": row.get("uncertain_count"),
            })
        
        return predictions
    except Exception as e:
        logger.error(f"Error fetching predictions: {e}")
        return JSONResponse(
            status_code=500,
            content={"error": str(e)}
        )


@app.get("/api/predictions/{pred_id}")
async def get_prediction(request: Request, pred_id: str):
    try:
        db = request.app.state.DB
        row = await db.prepare("SELECT * FROM predictions WHERE id = ?").bind(pred_id).first()
        
        if not row:
            return JSONResponse(
                status_code=404,
                content={"error": f"Prediction '{pred_id}' not found"}
            )
        
        return {
            "id": row.get("id"),
            "timestamp": row.get("timestamp"),
            "input_type": row.get("input_type"),
            "model_used": row.get("model_used"),
            "result_summary": json.loads(row.get("result_summary", "{}")),
            "metadata": json.loads(row.get("metadata")) if row.get("metadata") else None,
            "confidence_avg": row.get("confidence_avg"),
            "uncertain_count": row.get("uncertain_count"),
        }
    except Exception as e:
        logger.error(f"Error fetching prediction: {e}")
        return JSONResponse(status_code=500, content={"error": str(e)})


class PredictionCreate:
    def __init__(self, id: str, input_type: str, model_used: str, result_summary: dict, 
                 timestamp: Optional[str] = None, metadata: Optional[dict] = None,
                 confidence_avg: Optional[float] = None, uncertain_count: Optional[int] = None):
        self.id = id
        self.input_type = input_type
        self.model_used = model_used
        self.result_summary = result_summary
        self.timestamp = timestamp
        self.metadata = metadata
        self.confidence_avg = confidence_avg
        self.uncertain_count = uncertain_count


@app.post("/api/predictions")
async def create_prediction(request: Request):
    try:
        body = await request.json()
        db = request.app.state.DB
        ts = body.get("timestamp") or time.strftime("%Y-%m-%dT%H:%M:%SZ")
        
        await db.prepare("""
            INSERT INTO predictions (id, timestamp, input_type, model_used, result_summary, metadata, confidence_avg, uncertain_count)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """).bind(
            body.get("id"),
            ts,
            body.get("input_type"),
            body.get("model_used"),
            json.dumps(body.get("result_summary")),
            json.dumps(body.get("metadata")) if body.get("metadata") else None,
            body.get("confidence_avg"),
            body.get("uncertain_count"),
        ).run()
        
        await db.prepare("""
            DELETE FROM predictions WHERE id NOT IN (
                SELECT id FROM predictions ORDER BY timestamp DESC LIMIT 100
            )
        """).run()
        
        row = await db.prepare("SELECT * FROM predictions WHERE id = ?").bind(body.get("id")).first()
        
        if not row:
            return JSONResponse(status_code=500, content={"error": "Failed to create prediction"})
        
        return {
            "id": row.get("id"),
            "timestamp": row.get("timestamp"),
            "input_type": row.get("input_type"),
            "model_used": row.get("model_used"),
            "result_summary": json.loads(row.get("result_summary", "{}")),
            "metadata": json.loads(row.get("metadata")) if row.get("metadata") else None,
            "confidence_avg": row.get("confidence_avg"),
            "uncertain_count": row.get("uncertain_count"),
        }
    except Exception as e:
        logger.error(f"Error creating prediction: {e}")
        return JSONResponse(status_code=500, content={"error": str(e)})


@app.delete("/api/predictions/{pred_id}")
async def delete_prediction(request: Request, pred_id: str):
    try:
        db = request.app.state.DB
        existing = await db.prepare("SELECT id FROM predictions WHERE id = ?").bind(pred_id).first()
        
        if not existing:
            return JSONResponse(status_code=404, content={"error": f"Prediction '{pred_id}' not found"})
        
        await db.prepare("DELETE FROM predictions WHERE id = ?").bind(pred_id).run()
        
        return {"status": "deleted", "id": pred_id}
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
