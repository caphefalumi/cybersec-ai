"""
Prediction Router - URL and text analysis endpoints.
"""
import logging
from fastapi import APIRouter, HTTPException
from fastapi.responses import JSONResponse

from ..services.validation import URLInput, TextInput
from ..services.prediction import get_prediction_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/predict", tags=["Prediction"])


@router.post("/url")
async def predict_url(input_data: URLInput) -> JSONResponse:
    try:
        service = get_prediction_service()
        results = service.predict_url(input_data.url)
    except Exception as e:
        logger.error(f"URL prediction failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))
    
    prediction = results["predictions"][0]
    label = results["labels"][0]
    confidence = results["confidence_scores"][0]
    uncertain = results["uncertain_flags"][0]
    phishing_prob = results.get("phishing_probability", confidence if prediction == 1 else 1 - confidence)
    
    risk_level = "low"
    if prediction == 1:
        if phishing_prob >= 0.8:
            risk_level = "high"
        elif phishing_prob >= 0.6:
            risk_level = "medium"
    
    return JSONResponse(content={
        "status": "success",
        "url": input_data.url,
        "prediction": prediction,
        "label": label,
        "confidence_score": confidence,
        "is_uncertain": uncertain,
        "risk_level": risk_level,
        "risk_indicators": results.get("original_data", {}).get("features", {}),
    })


@router.post("/text")
async def predict_text(input_data: TextInput) -> JSONResponse:
    try:
        service = get_prediction_service()
        results = service.predict_text(input_data.text, input_data.input_type)
    except Exception as e:
        logger.error(f"Text prediction failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))
    
    prediction = results["predictions"][0]
    label = results["labels"][0]
    confidence = results["confidence_scores"][0]
    uncertain = results["uncertain_flags"][0]
    
    text_display = input_data.text[:200] + "..." if len(input_data.text) > 200 else input_data.text
    
    return JSONResponse(content={
        "status": "success",
        "text": text_display,
        "input_type": input_data.input_type,
        "prediction": prediction,
        "label": label,
        "confidence_score": confidence,
        "is_uncertain": uncertain,
        "suspicious_keywords": results.get("suspicious_keywords", []),
    })
