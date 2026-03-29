from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException as StarletteHTTPException
import logging
import time
from datetime import datetime
from collections import defaultdict
from typing import Dict, Tuple

from .routers import upload, predict, history

# Configure structured logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="Cybersecurity AI Web Application",
    description="AI-powered fraud detection, phishing detection, and malware detection API",
    version="1.0.0"
)


# Rate limiting storage
# Requirements: 6.9, 17.6
rate_limit_storage: Dict[str, Tuple[int, float]] = defaultdict(lambda: (0, 0.0))
RATE_LIMIT_REQUESTS = 100  # requests per minute
RATE_LIMIT_WINDOW = 60  # seconds

# CORS middleware configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Configure with specific origins in production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Rate limiting middleware
# Requirements: 6.9, 17.6, 17.7

@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next):
    """
    Rate limiting middleware: 100 requests per minute per IP.
    
    Returns 429 status with retry-after header when limit exceeded.
    
    Requirements: 6.9, 17.6, 17.7
    """
    # Get client IP
    client_ip = request.client.host if request.client else "unknown"
    
    # Skip rate limiting for health check
    if request.url.path in ["/health", "/"]:
        return await call_next(request)
    
    current_time = time.time()
    
    # Get current request count and window start time
    request_count, window_start = rate_limit_storage[client_ip]
    
    # Reset window if expired
    if current_time - window_start > RATE_LIMIT_WINDOW:
        request_count = 0
        window_start = current_time
    
    # Check rate limit
    if request_count >= RATE_LIMIT_REQUESTS:
        retry_after = int(RATE_LIMIT_WINDOW - (current_time - window_start))
        logger.warning(
            f"Rate limit exceeded for IP {client_ip} - {request_count} requests in window"
        )
        return JSONResponse(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            content={
                "error": "Rate limit exceeded",
                "message": f"Too many requests. Please try again in {retry_after} seconds.",
                "retry_after": retry_after,
                "status_code": 429,
                "timestamp": datetime.utcnow().isoformat()
            },
            headers={"Retry-After": str(retry_after)}
        )
    
    # Increment request count
    rate_limit_storage[client_ip] = (request_count + 1, window_start)
    
    # Process request
    response = await call_next(request)
    return response

# Include routers
app.include_router(upload.router)
app.include_router(predict.router)
app.include_router(history.router)


# Global exception handlers
# Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.9, 7.10

@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request: Request, exc: StarletteHTTPException):
    """
    Handle HTTP exceptions with structured logging.
    
    Requirements: 7.2, 7.3, 7.9
    """
    logger.error(
        f"HTTP {exc.status_code} - {request.method} {request.url.path} - {exc.detail}",
        extra={
            "timestamp": datetime.utcnow().isoformat(),
            "endpoint": request.url.path,
            "method": request.method,
            "status_code": exc.status_code
        }
    )
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "error": exc.detail,
            "status_code": exc.status_code,
            "timestamp": datetime.utcnow().isoformat()
        }
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    """
    Handle request validation errors (400 Bad Request).
    
    Requirements: 7.1, 7.9
    """
    logger.error(
        f"Validation error - {request.method} {request.url.path} - {exc.errors()}",
        extra={
            "timestamp": datetime.utcnow().isoformat(),
            "endpoint": request.url.path,
            "method": request.method,
            "errors": exc.errors()
        }
    )
    return JSONResponse(
        status_code=status.HTTP_400_BAD_REQUEST,
        content={
            "error": "Validation error",
            "details": exc.errors(),
            "status_code": 400,
            "timestamp": datetime.utcnow().isoformat()
        }
    )


@app.exception_handler(Exception)
async def general_exception_handler(request: Request, exc: Exception):
    """
    Handle all uncaught exceptions (500 Internal Server Error).
    
    Requirements: 7.6, 7.9, 7.10
    """
    logger.error(
        f"Unhandled exception - {request.method} {request.url.path} - {str(exc)}",
        exc_info=True,
        extra={
            "timestamp": datetime.utcnow().isoformat(),
            "endpoint": request.url.path,
            "method": request.method
        }
    )
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "error": "Internal server error",
            "message": "An unexpected error occurred. Please try again later.",
            "status_code": 500,
            "timestamp": datetime.utcnow().isoformat()
        }
    )


# Request timeout middleware
# Requirements: 7.7, 7.10

@app.middleware("http")
async def timeout_middleware(request: Request, call_next):
    """
    Add request timeout handling (30 seconds).
    
    Requirements: 7.7, 7.10
    """
    start_time = time.time()
    
    try:
        response = await call_next(request)
        
        # Log request duration
        duration = time.time() - start_time
        logger.info(
            f"{request.method} {request.url.path} - {response.status_code} - {duration:.3f}s"
        )
        
        # Check if request exceeded timeout threshold
        if duration > 30:
            logger.warning(
                f"Request exceeded 30s timeout: {request.method} {request.url.path} - {duration:.3f}s"
            )
        
        return response
    
    except Exception as e:
        duration = time.time() - start_time
        logger.error(
            f"Request failed - {request.method} {request.url.path} - {duration:.3f}s - {str(e)}",
            exc_info=True
        )
        raise

@app.get("/health", tags=["Health"])
async def health_check():
    """
    Health check endpoint to verify API is running.
    
    Returns:
        JSON response with status and message
    
    Example Response:
        ```json
        {
            "status": "healthy",
            "message": "Cybersecurity AI API is running"
        }
        ```
    
    Requirements: 10.1, 10.2, 19.5
    """
    return {
        "status": "healthy",
        "message": "Cybersecurity AI API is running"
    }


@app.get("/", tags=["Root"])
async def root():
    """
    Root endpoint with API information and documentation links.
    
    Returns:
        JSON response with API metadata and documentation URLs
    
    Example Response:
        ```json
        {
            "message": "Cybersecurity AI Web Application API",
            "version": "1.0.0",
            "docs": "/docs",
            "redoc": "/redoc"
        }
        ```
    
    Requirements: 10.1, 10.2
    """
    return {
        "message": "Cybersecurity AI Web Application API",
        "version": "1.0.0",
        "docs": "/docs",
        "redoc": "/redoc"
    }
