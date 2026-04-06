"""
Prediction Router - URL and text analysis endpoints.
"""
import logging
import time
import uuid
import httpx
import os
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse

from ..services.validation import URLInput, TextInput
from ..services.prediction import get_prediction_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/predict", tags=["predictions"])

WORKER_URL = os.environ.get("WORKER_URL", "https://cybersec-history-worker.dangduytoan13l.workers.dev")


async def save_to_worker(input_type: str, model_used: str, result_summary: dict, metadata: dict = None, auth_token: str = None):
    try:
        headers = {}
        if auth_token:
            headers["Authorization"] = f"Bearer {auth_token}"
        
        async with httpx.AsyncClient(timeout=10.0) as client:
            await client.post(
                f"{WORKER_URL}/api/predictions",
                json={
                    "id": str(uuid.uuid4()),
                    "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ"),
                    "input_type": input_type,
                    "model_used": model_used,
                    "result_summary": result_summary,
                    "metadata": metadata,
                },
                headers=headers
            )
    except Exception as e:
        logger.warning(f"Failed to save to worker (non-fatal): {e}")


@router.post("/url")
async def predict_url(input_data: URLInput, request: Request) -> JSONResponse:
    start_time = time.time()
    try:
        logger.info(f"Processing URL prediction for: {input_data.url[:50]}... using model: {input_data.model_type}")
        service = get_prediction_service()
        results = service.predict_url(input_data.url, input_data.model_type)
    except Exception as e:
        logger.error(f"URL prediction failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))
    
    elapsed_time = time.time() - start_time
    
    prediction = results["predictions"][0]
    label = results["labels"][0]
    confidence = results["confidence_scores"][0]
    uncertain = results["uncertain_flags"][0]
    phishing_prob = results.get("phishing_probability", confidence if prediction == 1 else 1 - confidence)
    prob_fraud = results.get("prob_fraud", phishing_prob)
    prob_legitimate = results.get("prob_legitimate", 1 - prob_fraud if prob_fraud is not None else None)
    features = results.get("features", results.get("original_data", {}).get("features", {}))
    top_similar_urls = results.get("top_similar_urls", features.get("top_similar_urls", []) if isinstance(features, dict) else [])
    model_used = results.get("model_used", input_data.model_type)
    
    risk_level = "low"
    if prediction == 1:
        if phishing_prob >= 0.8:
            risk_level = "high"
        elif phishing_prob >= 0.6:
            risk_level = "medium"
    
    result_summary = {
        "url": input_data.url[:100],
        "prediction": prediction,
        "label": label,
        "confidence": confidence,
        "risk_level": risk_level,
    }
    metadata = {
        "prob_fraud": prob_fraud,
        "prob_legitimate": prob_legitimate,
        "is_uncertain": uncertain,
        "elapsed_time": elapsed_time,
    }
    
    auth_header = request.headers.get("authorization", "")
    auth_token = auth_header.replace("Bearer ", "") if auth_header.startswith("Bearer ") else None
    await save_to_worker("url", model_used, result_summary, metadata, auth_token)
    
    return JSONResponse(content={
        "status": "success",
        "url": input_data.url,
        "prediction": prediction,
        "label": label,
        "confidence_score": confidence,
        "prob_fraud": prob_fraud,
        "prob_legitimate": prob_legitimate,
        "is_uncertain": uncertain,
        "risk_level": risk_level,
        "risk_indicators": features,
        "top_similar_urls": top_similar_urls,
        "model_used": model_used,
        "elapsed_time": round(elapsed_time, 3),
        "features": features,
    })


@router.post("/text")
async def predict_text(input_data: TextInput, request: Request) -> JSONResponse:
    start_time = time.time()
    try:
        logger.info(f"Processing text prediction for {input_data.input_type}")
        service = get_prediction_service()
        results = service.predict_text(input_data.text, input_data.input_type)
    except Exception as e:
        logger.error(f"Text prediction failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))
    
    elapsed_time = time.time() - start_time
    
    prediction = results["predictions"][0]
    label = results["labels"][0]
    confidence = results["confidence_scores"][0]
    uncertain = results["uncertain_flags"][0]
    
    text_display = input_data.text[:200] + "..." if len(input_data.text) > 200 else input_data.text
    
    result_summary = {
        "text": text_display,
        "input_type": input_data.input_type,
        "prediction": prediction,
        "label": label,
        "confidence": confidence,
    }
    metadata = {
        "is_uncertain": uncertain,
        "suspicious_keywords": results.get("suspicious_keywords", []),
        "elapsed_time": elapsed_time,
    }
    
    auth_header = request.headers.get("authorization", "")
    auth_token = auth_header.replace("Bearer ", "") if auth_header.startswith("Bearer ") else None
    await save_to_worker("text", f"text_{input_data.input_type}", result_summary, metadata, auth_token)
    
    return JSONResponse(content={
        "status": "success",
        "text": text_display,
        "input_type": input_data.input_type,
        "prediction": prediction,
        "label": label,
        "confidence_score": confidence,
        "is_uncertain": uncertain,
        "suspicious_keywords": results.get("suspicious_keywords", []),
        "elapsed_time": round(elapsed_time, 3),
    })
