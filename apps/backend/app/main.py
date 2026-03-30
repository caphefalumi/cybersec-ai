from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import logging
import time
from collections import defaultdict
from typing import Dict, Tuple

from .routers import upload, predict

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="Cybersecurity AI API",
    description="AI-powered fraud detection, phishing URL detection, and text analysis",
    version="1.0.0"
)

rate_limit_storage: Dict[str, Tuple[int, float]] = defaultdict(lambda: (0, 0.0))
RATE_LIMIT_REQUESTS = 100
RATE_LIMIT_WINDOW = 60

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next):
    client_ip = request.client.host if request.client else "unknown"
    
    if request.url.path in ["/health", "/"]:
        return await call_next(request)
    
    current_time = time.time()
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


app.include_router(upload.router)
app.include_router(predict.router)


@app.get("/health", tags=["Health"])
async def health_check():
    return {"status": "healthy", "service": "cybersecurity-ai-api"}


@app.get("/", tags=["Root"])
async def root():
    return {
        "message": "Cybersecurity AI API",
        "version": "1.0.0",
        "docs": "/docs",
    }
