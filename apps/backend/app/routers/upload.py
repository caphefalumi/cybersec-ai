"""
CSV Upload Router for Cybersecurity AI Web Application

This module implements the CSV upload endpoint that accepts multipart/form-data,
validates file size, parses CSV to DataFrame, validates columns, and executes
batch predictions.

Requirements: 1.3, 1.4, 1.5, 1.8, 1.9, 1.10, 6.2, 17.5
"""

import logging
from typing import Dict, Any
import pandas as pd
from fastapi import APIRouter, UploadFile, File, HTTPException, Form
from fastapi.responses import JSONResponse

from ..services.validation import validate_csv_file, validate_csv_columns
from ..services.prediction import get_prediction_service
from ..services.history_client import save_prediction

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Create router
router = APIRouter(
    prefix="/api",
    tags=["Upload"]
)


@router.post("/upload")
async def upload_csv(
    file: UploadFile = File(..., description="CSV file for batch predictions"),
    model_type: str = Form(default="random_forest", description="Model type: random_forest or xgboost")
) -> JSONResponse:
    """
    Upload CSV file for batch fraud detection predictions.
    
    This endpoint accepts a CSV file via multipart/form-data, validates the file,
    parses it to a DataFrame, validates required columns, executes batch predictions,
    and returns results with confidence scores and summary statistics.
    
    Args:
        file: CSV file upload (max 10MB)
        model_type: Model to use for predictions ("random_forest" or "xgboost")
    
    Returns:
        JSONResponse containing:
        - predictions: List of binary predictions (0/1)
        - labels: Human-readable labels (Fraud/Legitimate)
        - confidence_scores: Confidence scores for each prediction
        - uncertain_flags: Boolean flags for uncertain predictions
        - summary_statistics: Aggregate statistics (fraud count, percentage, etc.)
        - top_risk_items: Top 10 highest risk items
        - preprocessing_metadata: Information about preprocessing steps
    
    Raises:
        HTTPException 400: Invalid file format or missing required columns
        HTTPException 413: File size exceeds 10MB limit
        HTTPException 422: Invalid model_type parameter
        HTTPException 500: Internal server error during processing
    
    Requirements: 1.3, 1.4, 1.5, 1.8, 1.9, 1.10, 6.2, 17.5
    """
    logger.info(f"Received CSV upload request: filename={file.filename}, model_type={model_type}")
    
    # Validate model_type parameter
    if model_type not in ["random_forest", "xgboost"]:
        logger.error(f"Invalid model_type: {model_type}")
        raise HTTPException(
            status_code=422,
            detail="model_type must be either 'random_forest' or 'xgboost'"
        )
    
    try:
        # Step 1: Validate CSV file (file size, extension, magic bytes)
        # Requirements: 1.4, 17.5
        validate_csv_file(file, max_size_mb=10)
        logger.info("CSV file validation passed")
        
        # Step 2: Parse CSV to DataFrame
        # Requirements: 1.5
        try:
            df = pd.read_csv(file.file)
            logger.info(f"CSV parsed successfully: {len(df)} rows, {len(df.columns)} columns")
        except Exception as e:
            logger.error(f"Failed to parse CSV: {str(e)}")
            raise HTTPException(
                status_code=400,
                detail=f"Failed to parse CSV file: {str(e)}"
            )
        
        # Step 3: Validate DataFrame is not empty
        if df.empty:
            logger.error("CSV file is empty")
            raise HTTPException(
                status_code=400,
                detail="CSV file is empty. Please upload a file with data."
            )
        
        # Step 4: Validate required columns based on model type
        # Requirements: 1.8
        # For fraud detection models, we need transaction-related columns
        # The preprocessing service will handle missing columns by imputation
        # but we should check for at least some expected columns
        required_columns = []  # Will be validated by preprocessing service
        
        # Log column information for debugging
        logger.info(f"CSV columns: {list(df.columns)}")
        
        # Step 5: Execute batch predictions using prediction service
        # Requirements: 1.9, 1.10
        try:
            prediction_service = get_prediction_service()
            results = prediction_service.predict_csv(df, model_type=model_type)
            logger.info(f"Predictions completed: {results['summary_statistics']['total_count']} rows processed")
        except ValueError as e:
            logger.error(f"Prediction failed: {str(e)}")
            raise HTTPException(
                status_code=400,
                detail=f"Prediction failed: {str(e)}"
            )
        except Exception as e:
            logger.error(f"Unexpected error during prediction: {str(e)}")
            raise HTTPException(
                status_code=500,
                detail=f"Internal server error during prediction: {str(e)}"
            )
        
        # Step 6: Return results as JSON
        # Requirements: 1.10, 6.2
        response_data = {
            "status": "success",
            "filename": file.filename,
            "model_type": model_type,
            "predictions": results["predictions"],
            "labels": results["labels"],
            "confidence_scores": results["confidence_scores"],
            "uncertain_flags": results["uncertain_flags"],
            "summary_statistics": results["summary_statistics"],
            "top_risk_items": results["top_risk_items"],
            "preprocessing_metadata": results.get("preprocessing_metadata", {})
        }

        # Save to history (non-blocking, best-effort)
        await save_prediction(
            input_type="csv",
            model_used=model_type,
            result_summary=results["summary_statistics"],
            metadata={"file_name": file.filename, "row_count": len(df)},
            confidence_avg=results["summary_statistics"].get("average_confidence"),
            uncertain_count=results["summary_statistics"].get("uncertain_count"),
        )

        logger.info("CSV upload and prediction completed successfully")
        return JSONResponse(content=response_data, status_code=200)
    
    except HTTPException:
        # Re-raise HTTP exceptions as-is
        raise
    except Exception as e:
        # Catch any unexpected errors
        logger.error(f"Unexpected error in upload endpoint: {str(e)}", exc_info=True)
        raise HTTPException(
            status_code=500,
            detail=f"Internal server error: {str(e)}"
        )
