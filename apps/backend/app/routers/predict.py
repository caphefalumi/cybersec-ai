"""
Prediction Router for Cybersecurity AI Web Application

This module implements prediction endpoints for URL and text analysis.
Provides POST /api/predict/url endpoint for phishing URL detection.
Provides POST /api/predict/text endpoint for SMS/Email phishing detection.

Requirements: 2.5, 2.6, 2.7, 2.8, 2.9, 3.4, 3.5, 3.6, 3.7, 3.8, 6.3, 6.4
"""

import logging
from typing import Dict, Any
from fastapi import APIRouter, HTTPException
from fastapi.responses import JSONResponse

from ..services.validation import URLInput, TextInput
from ..services.prediction import get_prediction_service
from ..services.history_client import save_prediction

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Create router
router = APIRouter(
    prefix="/api/predict",
    tags=["Prediction"]
)


@router.post("/url")
async def predict_url(url_input: URLInput) -> JSONResponse:
    """
    Predict if a URL is phishing or legitimate.
    
    This endpoint accepts a URL string, validates the format and checks for SSRF attacks,
    extracts URL features (length, special characters, domain characteristics),
    executes the phishing detection model, and returns prediction with confidence score
    and risk indicators.
    
    Args:
        url_input: URLInput schema containing:
            - url: URL string to analyze (must start with http:// or https://)
    
    Returns:
        JSONResponse containing:
        - status: "success"
        - url: Original URL analyzed
        - prediction: Binary prediction (0=Safe, 1=Phishing)
        - label: Human-readable label ("Safe" or "Phishing")
        - confidence_score: Confidence score between 0 and 1
        - is_uncertain: Boolean flag if confidence < 0.6
        - risk_level: Risk level indicator ("low", "medium", "high")
        - risk_indicators: Dictionary of extracted URL features
        - summary_statistics: Aggregate statistics
    
    Raises:
        HTTPException 400: Invalid URL format or SSRF attack detected
        HTTPException 500: Internal server error during prediction
    
    Requirements: 2.5, 2.6, 2.7, 2.8, 2.9, 6.3
    """
    logger.info(f"Received URL prediction request: url={url_input.url}")
    
    try:
        # Step 1: URL validation is handled by Pydantic URLInput schema
        # This includes format validation and SSRF protection
        # Requirements: 2.6, 2.7
        url = url_input.url
        logger.info("URL validation passed")
        
        # Step 2: Execute prediction using prediction service
        # This will extract features and call the phishing detection model
        # Requirements: 2.7, 2.8
        try:
            prediction_service = get_prediction_service()
            results = prediction_service.predict_url(url)
            logger.info(f"URL prediction completed: {results['labels'][0]}")
        except ValueError as e:
            logger.error(f"Prediction failed: {str(e)}")
            raise HTTPException(
                status_code=500,
                detail=f"Prediction service error: {str(e)}"
            )
        except Exception as e:
            logger.error(f"Unexpected error during prediction: {str(e)}")
            raise HTTPException(
                status_code=500,
                detail=f"Internal server error during prediction: {str(e)}"
            )
        
        # Step 3: Extract single prediction result (predict_url returns array format)
        prediction = results["predictions"][0]
        label = results["labels"][0]
        confidence_score = results["confidence_scores"][0]
        is_uncertain = results["uncertain_flags"][0]
        
        # Step 4: Determine risk level based on prediction and confidence
        # Requirements: 2.9
        if prediction == 0:
            # Safe URL
            risk_level = "low"
        else:
            # Phishing URL - determine risk level by confidence
            if confidence_score >= 0.8:
                risk_level = "high"
            elif confidence_score >= 0.6:
                risk_level = "medium"
            else:
                risk_level = "low"  # Uncertain prediction
        
        # Step 5: Extract risk indicators from original data
        # Requirements: 2.9
        original_data = results.get("original_data", {})
        risk_indicators = original_data.get("features", {})
        
        # Step 6: Build response with prediction, confidence, and risk indicators
        # Requirements: 2.9, 6.3
        response_data = {
            "status": "success",
            "url": url,
            "prediction": prediction,
            "label": label,
            "confidence_score": round(confidence_score, 3),
            "is_uncertain": is_uncertain,
            "risk_level": risk_level,
            "risk_indicators": risk_indicators,
            "summary_statistics": results.get("summary_statistics", {})
        }

        # Save to history (non-blocking, best-effort)
        await save_prediction(
            input_type="url",
            model_used="random_forest_phishing",
            result_summary={"label": label, "risk_level": risk_level},
            metadata={"url": url},
            confidence_avg=round(confidence_score, 3),
            uncertain_count=1 if is_uncertain else 0,
        )

        logger.info(f"URL prediction response prepared: label={label}, risk_level={risk_level}")
        return JSONResponse(content=response_data, status_code=200)
    
    except HTTPException:
        # Re-raise HTTP exceptions as-is
        raise
    except Exception as e:
        # Catch any unexpected errors
        logger.error(f"Unexpected error in predict_url endpoint: {str(e)}", exc_info=True)
        raise HTTPException(
            status_code=500,
            detail=f"Internal server error: {str(e)}"
        )


@router.post("/text")
async def predict_text(text_input: TextInput) -> JSONResponse:
    """
    Predict if SMS or email text is phishing or legitimate.
    
    This endpoint accepts text content (SMS or email), validates and sanitizes the input,
    preprocesses the text (lowercase, remove URLs, special characters), calls the prediction
    service with TF-IDF vectorization, and returns prediction with confidence score and
    highlighted suspicious keywords.
    
    Args:
        text_input: TextInput schema containing:
            - text: Text content to analyze (minimum 10 characters)
            - input_type: Type of text ("sms" or "email")
    
    Returns:
        JSONResponse containing:
        - status: "success"
        - text: Original text analyzed (truncated if > 200 chars)
        - input_type: Type of input ("sms" or "email")
        - prediction: Binary prediction (0=Legitimate, 1=Phishing)
        - label: Human-readable label ("Legitimate" or "Phishing")
        - confidence_score: Confidence score between 0 and 1
        - is_uncertain: Boolean flag if confidence < 0.6
        - suspicious_keywords: List of suspicious keywords found in text
        - summary_statistics: Aggregate statistics
    
    Raises:
        HTTPException 400: Invalid text format, too short, or malicious patterns detected
        HTTPException 500: Internal server error during prediction
    
    Requirements: 3.4, 3.5, 3.6, 3.7, 3.8, 6.4
    """
    logger.info(f"Received text prediction request: input_type={text_input.input_type}, text_length={len(text_input.text)}")
    
    try:
        # Step 1: Text validation and sanitization is handled by Pydantic TextInput schema
        # This includes length validation and SQL injection pattern detection
        # Requirements: 3.4, 3.5
        text = text_input.text
        input_type = text_input.input_type
        logger.info("Text validation passed")
        
        # Step 2: Execute prediction using prediction service
        # This will preprocess text (lowercase, remove URLs/special chars) and call the model
        # Requirements: 3.5, 3.6, 3.7
        try:
            prediction_service = get_prediction_service()
            results = prediction_service.predict_text(
                text=text,
                text_type=input_type,
                use_tfidf=True  # Use TF-IDF + Logistic Regression
            )
            logger.info(f"Text prediction completed: {results['labels'][0]}")
        except ValueError as e:
            logger.error(f"Prediction failed: {str(e)}")
            raise HTTPException(
                status_code=500,
                detail=f"Prediction service error: {str(e)}"
            )
        except Exception as e:
            logger.error(f"Unexpected error during prediction: {str(e)}")
            raise HTTPException(
                status_code=500,
                detail=f"Internal server error during prediction: {str(e)}"
            )
        
        # Step 3: Extract single prediction result
        prediction = results["predictions"][0]
        label = results["labels"][0]
        confidence_score = results["confidence_scores"][0]
        is_uncertain = results["uncertain_flags"][0]
        
        # Step 4: Extract suspicious keywords from results
        # Requirements: 3.8
        suspicious_keywords = results.get("suspicious_keywords", [])
        
        # Step 5: Truncate text for response if too long (keep first 200 chars)
        text_display = text if len(text) <= 200 else text[:200] + "..."
        
        # Step 6: Build response with prediction, confidence, and suspicious keywords
        # Requirements: 3.8, 6.4
        response_data = {
            "status": "success",
            "text": text_display,
            "input_type": input_type,
            "prediction": prediction,
            "label": label,
            "confidence_score": round(confidence_score, 3),
            "is_uncertain": is_uncertain,
            "suspicious_keywords": suspicious_keywords,
            "summary_statistics": results.get("summary_statistics", {})
        }

        # Save to history (non-blocking, best-effort)
        await save_prediction(
            input_type="text",
            model_used="logistic_regression_tfidf",
            result_summary={"label": label, "suspicious_keywords": suspicious_keywords},
            metadata={"input_type": input_type, "text_preview": text[:100]},
            confidence_avg=round(confidence_score, 3),
            uncertain_count=1 if is_uncertain else 0,
        )

        logger.info(f"Text prediction response prepared: label={label}, keywords_found={len(suspicious_keywords)}")
        return JSONResponse(content=response_data, status_code=200)
    
    except HTTPException:
        # Re-raise HTTP exceptions as-is
        raise
    except Exception as e:
        # Catch any unexpected errors
        logger.error(f"Unexpected error in predict_text endpoint: {str(e)}", exc_info=True)
        raise HTTPException(
            status_code=500,
            detail=f"Internal server error: {str(e)}"
        )
