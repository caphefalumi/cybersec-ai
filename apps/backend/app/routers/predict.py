"""
Prediction router — URL and text analysis endpoints.
"""
import logging
import time

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse

from ..services.validation import URLInput, TextInput
from ..services.prediction import get_prediction_service
from ..services.history_client import save_prediction_to_worker, extract_auth_token

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/predict", tags=["predictions"])


def _build_url_response(input_data: URLInput, results: dict, elapsed_time: float) -> dict:
    prediction = results["predictions"][0]
    label = results["labels"][0]
    confidence = results["confidence_scores"][0]
    uncertain = results["uncertain_flags"][0]
    phishing_prob = results.get("phishing_probability", confidence if prediction == 1 else 1 - confidence)
    prob_legitimate = results.get("prob_legitimate", 1 - phishing_prob if phishing_prob is not None else None)
    features = results.get("features", results.get("original_data", {}).get("features", {}))
    top_similar_urls = results.get("top_similar_urls", features.get("top_similar_urls", []) if isinstance(features, dict) else [])
    model_used = results.get("model_used", input_data.model_type)

    risk_level = "low"
    if prediction == 1:
        risk_level = "high" if phishing_prob >= 0.8 else "medium" if phishing_prob >= 0.6 else "low"

    return {
        "status": "success",
        "url": input_data.url,
        "prediction": prediction,
        "label": label,
        "confidence_score": confidence,
        "prob_fraud": phishing_prob,
        "prob_legitimate": prob_legitimate,
        "is_uncertain": uncertain,
        "risk_level": risk_level,
        "risk_indicators": features,
        "top_similar_urls": top_similar_urls,
        "model_used": model_used,
        "elapsed_time": round(elapsed_time, 3),
        "features": features,
    }


def _build_text_response(input_data: TextInput, results: dict, elapsed_time: float) -> dict:
    prediction = results["predictions"][0]
    label = results["labels"][0]
    confidence = results["confidence_scores"][0]
    uncertain = results["uncertain_flags"][0]
    prob_fraud = results.get("prob_fraud_scores", [confidence if prediction == 1 else 1 - confidence])[0]
    prob_legitimate = results.get("prob_legitimate_scores", [1 - prob_fraud])[0]
    risk_level = "high" if prediction == 1 and prob_fraud >= 0.8 else "medium" if prediction == 1 else "low"
    text_display = input_data.text[:200] + "..." if len(input_data.text) > 200 else input_data.text

    return {
        "status": "success",
        "text": text_display,
        "input_type": input_data.input_type,
        "prediction": prediction,
        "label": label,
        "confidence_score": confidence,
        "confidence": confidence,
        "is_phishing": prediction == 1,
        "prob_fraud": prob_fraud,
        "prob_legitimate": prob_legitimate,
        "is_uncertain": uncertain,
        "risk_level": risk_level,
        "suspicious_keywords": results.get("suspicious_keywords", []),
        "model_type": input_data.model_type or results.get("model_used"),
        "model_used": results.get("model_used", input_data.model_type or input_data.input_type),
        "elapsed_time": round(elapsed_time, 3),
    }


@router.post("/url")
async def predict_url(input_data: URLInput, request: Request) -> JSONResponse:
    start_time = time.time()
    try:
        logger.info("Processing URL prediction: %s using model: %s", input_data.url[:50], input_data.model_type)
        service = get_prediction_service()
        results = service.predict_url(input_data.url, input_data.model_type)
    except Exception as e:
        logger.error("URL prediction failed: %s", e)
        raise HTTPException(status_code=500, detail=str(e))

    elapsed_time = time.time() - start_time
    response_data = _build_url_response(input_data, results, elapsed_time)

    result_summary = {
        "url": input_data.url[:100],
        "prediction": response_data["prediction"],
        "label": response_data["label"],
        "confidence": response_data["confidence_score"],
        "risk_level": response_data["risk_level"],
    }
    metadata = {
        "prob_fraud": response_data["prob_fraud"],
        "prob_legitimate": response_data["prob_legitimate"],
        "is_uncertain": response_data["is_uncertain"],
        "elapsed_time": elapsed_time,
    }

    auth_token = extract_auth_token(request)
    await save_prediction_to_worker("url", response_data["model_used"], result_summary, metadata, auth_token)

    return JSONResponse(content=response_data)


@router.post("/text")
async def predict_text(input_data: TextInput, request: Request) -> JSONResponse:
    start_time = time.time()
    try:
        logger.info(
            "Processing text prediction for %s using model: %s",
            input_data.input_type,
            input_data.model_type or "default",
        )
        service = get_prediction_service()
        results = service.predict_text(input_data.text, input_data.input_type, input_data.model_type)
    except Exception as e:
        logger.error("Text prediction failed: %s", e)
        raise HTTPException(status_code=500, detail=str(e))

    elapsed_time = time.time() - start_time
    response_data = _build_text_response(input_data, results, elapsed_time)

    result_summary = {
        "text": response_data["text"],
        "input_type": response_data["input_type"],
        "prediction": response_data["prediction"],
        "label": response_data["label"],
        "confidence": response_data["confidence_score"],
    }
    metadata = {
        "is_uncertain": response_data["is_uncertain"],
        "suspicious_keywords": results.get("suspicious_keywords", []),
        "prob_fraud": response_data["prob_fraud"],
        "prob_legitimate": response_data["prob_legitimate"],
        "elapsed_time": elapsed_time,
    }

    auth_token = extract_auth_token(request)
    await save_prediction_to_worker(
        "text",
        response_data["model_used"],
        result_summary,
        metadata,
        auth_token,
    )

    return JSONResponse(content=response_data)
