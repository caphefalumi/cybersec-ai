"""
CSV Upload Router - Batch fraud detection from CSV files.
"""
import logging
import pandas as pd
from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from fastapi.responses import JSONResponse

from ..services.prediction import get_prediction_service
from ..services.validation import validate_csv_file_size, validate_csv_extension

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["Upload"])


@router.post("/upload")
async def upload_csv(
    file: UploadFile = File(...),
    model_type: str = Form(default="random_forest"),
) -> JSONResponse:
    if model_type not in ["random_forest", "xgboost"]:
        raise HTTPException(status_code=422, detail="model_type must be 'random_forest' or 'xgboost'")
    
    try:
        validate_csv_extension(file.filename)
        validate_csv_file_size(file)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    
    try:
        df = pd.read_csv(file.file)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to parse CSV: {e}")
    
    logger.info(f"Parsed {file.filename} file successfully")
    logger.info(f"CSV columns: {df.columns.tolist()}")
    logger.info(f"CSV shape: {df.shape}")

    if df.empty:
        raise HTTPException(status_code=400, detail="CSV file is empty")
    
    try:
        service = get_prediction_service()
        results = service.predict_csv(df, model_type=model_type)
    except Exception as e:
        logger.error(f"Prediction failed: {e}")
        raise HTTPException(status_code=500, detail=f"Prediction failed: {e}")
    
    return JSONResponse(content={
        "status": "success",
        "filename": file.filename,
        "model_type": model_type,
        "predictions": results["predictions"],
        "labels": results["labels"],
        "confidence_scores": results["confidence_scores"],
        "uncertain_flags": results["uncertain_flags"],
        "summary_statistics": results["summary_statistics"],
        "top_risk_items": results["top_risk_items"],
    })
