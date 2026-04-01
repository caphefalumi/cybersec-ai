import logging
from fastapi import Request
from fastapi.responses import JSONResponse

from ..services.validation import URLInput, TextInput

logger = logging.getLogger(__name__)


async def predict_url(request: Request) -> JSONResponse:
    try:
        body = await request.json()
        url = body.get("url", "")
        
        if not url:
            return JSONResponse(status_code=400, content={"error": "Missing URL"})
        
        if not url.startswith(("http://", "https://")):
            return JSONResponse(status_code=400, content={"error": "URL must start with http:// or https://"})
        
        try:
            from ..services.prediction import get_prediction_service
            service = get_prediction_service()
            results = service.predict_url(url)
        except Exception as e:
            logger.warning(f"ML model not available, using fallback: {e}")
            results = {
                "predictions": [0],
                "labels": ["unknown"],
                "confidence_scores": [0.5],
                "uncertain_flags": [True],
                "original_data": {"features": {}},
            }
        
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
            "url": url,
            "prediction": prediction,
            "label": label,
            "confidence_score": confidence,
            "is_uncertain": uncertain,
            "risk_level": risk_level,
            "risk_indicators": results.get("original_data", {}).get("features", {}),
        })
    except Exception as e:
        logger.error(f"URL prediction failed: {e}")
        return JSONResponse(status_code=500, content={"error": str(e)})


async def predict_text(request: Request) -> JSONResponse:
    try:
        body = await request.json()
        text = body.get("text", "")
        input_type = body.get("input_type", "email")
        
        if not text:
            return JSONResponse(status_code=400, content={"error": "Missing text"})
        
        if len(text) < 10:
            return JSONResponse(status_code=400, content={"error": "Text too short (min 10 characters)"})
        
        try:
            from ..services.prediction import get_prediction_service
            service = get_prediction_service()
            results = service.predict_text(text, input_type)
        except Exception as e:
            logger.warning(f"ML model not available, using fallback: {e}")
            results = {
                "predictions": [0],
                "labels": ["unknown"],
                "confidence_scores": [0.5],
                "uncertain_flags": [True],
                "suspicious_keywords": [],
            }
        
        prediction = results["predictions"][0]
        label = results["labels"][0]
        confidence = results["confidence_scores"][0]
        uncertain = results["uncertain_flags"][0]
        
        text_display = text[:200] + "..." if len(text) > 200 else text
        
        return JSONResponse(content={
            "status": "success",
            "text": text_display,
            "input_type": input_type,
            "prediction": prediction,
            "label": label,
            "confidence_score": confidence,
            "is_uncertain": uncertain,
            "suspicious_keywords": results.get("suspicious_keywords", []),
        })
    except Exception as e:
        logger.error(f"Text prediction failed: {e}")
        return JSONResponse(status_code=500, content={"error": str(e)})
