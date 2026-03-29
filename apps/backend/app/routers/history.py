"""
Prediction History Router

This module implements GET and DELETE endpoints for prediction history management.

Requirements: 6.5, 6.6, 6.7, 14.2, 14.3, 14.4, 14.5, 14.6, 14.8, 14.9, 14.10
"""

from fastapi import APIRouter, HTTPException, Query
from typing import List, Optional
from datetime import datetime

from ..models.prediction import PredictionRecord, get_prediction_storage

router = APIRouter(prefix="/api/predictions", tags=["Prediction History"])


@router.get("", response_model=List[PredictionRecord])
async def get_predictions(
    page: int = Query(1, ge=1, description="Page number (1-indexed)"),
    limit: int = Query(20, ge=1, le=100, description="Items per page"),
    input_type: Optional[str] = Query(None, description="Filter by input type (csv, url, text)"),
    start_date: Optional[str] = Query(None, description="Filter by start date (ISO format)"),
    end_date: Optional[str] = Query(None, description="Filter by end date (ISO format)")
):
    """
    Get paginated prediction history with optional filtering.
    
    Args:
        page: Page number (1-indexed)
        limit: Number of items per page (max 100)
        input_type: Filter by input type (csv, url, text)
        start_date: Filter predictions after this date (ISO format)
        end_date: Filter predictions before this date (ISO format)
    
    Returns:
        List of PredictionRecord objects
    
    Requirements: 6.5, 14.2, 14.3, 14.4, 14.8, 14.9, 14.10
    """
    storage = get_prediction_storage()
    
    # Get all predictions (storage already limits to 100)
    all_predictions = storage.get_all_predictions(limit=100, offset=0)
    
    # Apply filters
    filtered_predictions = all_predictions
    
    # Filter by input type
    if input_type:
        filtered_predictions = [
            p for p in filtered_predictions 
            if p.input_type == input_type
        ]
    
    # Filter by date range
    if start_date:
        try:
            start_dt = datetime.fromisoformat(start_date.replace('Z', '+00:00'))
            filtered_predictions = [
                p for p in filtered_predictions 
                if p.timestamp >= start_dt
            ]
        except ValueError:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid start_date format: {start_date}. Use ISO format (YYYY-MM-DDTHH:MM:SS)"
            )
    
    if end_date:
        try:
            end_dt = datetime.fromisoformat(end_date.replace('Z', '+00:00'))
            filtered_predictions = [
                p for p in filtered_predictions 
                if p.timestamp <= end_dt
            ]
        except ValueError:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid end_date format: {end_date}. Use ISO format (YYYY-MM-DDTHH:MM:SS)"
            )
    
    # Apply pagination
    offset = (page - 1) * limit
    paginated_predictions = filtered_predictions[offset:offset + limit]
    
    return paginated_predictions


@router.get("/{prediction_id}", response_model=PredictionRecord)
async def get_prediction_by_id(prediction_id: str):
    """
    Get specific prediction details by ID.
    
    Args:
        prediction_id: Unique identifier of the prediction
    
    Returns:
        PredictionRecord object
    
    Raises:
        HTTPException: 404 if prediction not found
    
    Requirements: 6.6, 14.4
    """
    storage = get_prediction_storage()
    
    prediction = storage.get_prediction_by_id(prediction_id)
    
    if prediction is None:
        raise HTTPException(
            status_code=404,
            detail=f"Prediction with id '{prediction_id}' not found"
        )
    
    return prediction


@router.delete("/{prediction_id}", status_code=204)
async def delete_prediction(prediction_id: str):
    """
    Delete a prediction record by ID.
    
    Args:
        prediction_id: Unique identifier of the prediction to delete
    
    Returns:
        204 No Content on successful deletion
    
    Raises:
        HTTPException: 404 if prediction not found
    
    Requirements: 6.7, 14.5, 14.6
    """
    storage = get_prediction_storage()
    
    deleted = storage.delete_prediction(prediction_id)
    
    if not deleted:
        raise HTTPException(
            status_code=404,
            detail=f"Prediction with id '{prediction_id}' not found"
        )
    
    # Return 204 No Content (no response body)
    return None
