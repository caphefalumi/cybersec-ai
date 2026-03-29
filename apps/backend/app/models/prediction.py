"""
Prediction Models for Cybersecurity AI Web Application

This module defines Pydantic models for prediction records and implements
file-based storage for prediction history.

Requirements: 14.1
"""

from datetime import datetime, timezone
from typing import Optional, List, Dict, Any, Literal
from pydantic import BaseModel, Field, ConfigDict
import json
import os
from pathlib import Path
import logging

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class PredictionRecord(BaseModel):
    """
    Pydantic model for prediction records.
    
    Stores prediction metadata including timestamp, input type, model used,
    and result summary.
    
    Requirements: 14.1
    """
    model_config = ConfigDict(json_schema_extra={
        "example": {
            "id": "pred_20240115_123456_abc123",
            "timestamp": "2024-01-15T12:34:56.789Z",
            "input_type": "csv",
            "model_used": "random_forest",
            "result_summary": {
                "total_count": 100,
                "fraud_count": 15,
                "fraud_percentage": 15.0
            },
            "metadata": {
                "file_name": "transactions.csv",
                "row_count": 100
            }
        }
    })
    
    id: str = Field(
        ...,
        description="Unique identifier for the prediction record"
    )
    timestamp: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        description="UTC timestamp when prediction was created"
    )
    input_type: Literal["csv", "url", "text"] = Field(
        ...,
        description="Type of input data (csv, url, or text)"
    )
    model_used: str = Field(
        ...,
        description="Name of the AI model used for prediction"
    )
    result_summary: Dict[str, Any] = Field(
        ...,
        description="Summary of prediction results (counts, percentages, etc.)"
    )
    metadata: Optional[Dict[str, Any]] = Field(
        default=None,
        description="Additional metadata about the prediction (file name, URL, text preview, etc.)"
    )
    confidence_avg: Optional[float] = Field(
        default=None,
        description="Average confidence score across all predictions"
    )
    uncertain_count: Optional[int] = Field(
        default=None,
        description="Number of predictions flagged as uncertain"
    )


class PredictionHistoryStorage:
    """
    File-based storage for prediction history using JSON.
    
    Implements storage and retrieval of prediction records with support for:
    - Adding new predictions
    - Retrieving all predictions
    - Retrieving specific prediction by ID
    - Deleting predictions
    - Limiting storage to last 100 records
    
    Requirements: 14.1
    """
    
    def __init__(self, storage_path: str = "data/prediction_history.json"):
        """
        Initialize prediction history storage.
        
        Args:
            storage_path: Path to JSON file for storing prediction history
        """
        self.storage_path = Path(storage_path)
        self._ensure_storage_exists()
        logger.info(f"Initialized PredictionHistoryStorage at {self.storage_path}")
    
    def _ensure_storage_exists(self) -> None:
        """
        Ensure storage directory and file exist.
        
        Creates directory and empty JSON file if they don't exist.
        """
        # Create directory if it doesn't exist
        self.storage_path.parent.mkdir(parents=True, exist_ok=True)
        
        # Create empty JSON file if it doesn't exist
        if not self.storage_path.exists():
            self._write_records([])
            logger.info(f"Created new storage file at {self.storage_path}")
    
    def _read_records(self) -> List[Dict[str, Any]]:
        """
        Read all prediction records from storage.
        
        Returns:
            List of prediction record dictionaries
        """
        try:
            with open(self.storage_path, 'r', encoding='utf-8') as f:
                records = json.load(f)
                return records if isinstance(records, list) else []
        except json.JSONDecodeError as e:
            logger.error(f"Failed to decode JSON from {self.storage_path}: {e}")
            return []
        except Exception as e:
            logger.error(f"Failed to read records: {e}")
            return []
    
    def _write_records(self, records: List[Dict[str, Any]]) -> None:
        """
        Write prediction records to storage.
        
        Args:
            records: List of prediction record dictionaries
        """
        try:
            with open(self.storage_path, 'w', encoding='utf-8') as f:
                json.dump(records, f, indent=2, default=str)
        except Exception as e:
            logger.error(f"Failed to write records: {e}")
            raise
    
    def add_prediction(self, record: PredictionRecord) -> PredictionRecord:
        """
        Add a new prediction record to storage.
        
        Limits storage to last 100 records by removing oldest entries.
        
        Args:
            record: PredictionRecord to store
        
        Returns:
            The stored PredictionRecord
        
        Requirements: 14.1
        """
        # Read existing records
        records = self._read_records()
        
        # Convert record to dict
        record_dict = record.model_dump(mode='json')
        
        # Add new record at the beginning (most recent first)
        records.insert(0, record_dict)
        
        # Limit to last 100 records
        if len(records) > 100:
            records = records[:100]
            logger.info(f"Trimmed prediction history to 100 records")
        
        # Write back to storage
        self._write_records(records)
        
        logger.info(f"Added prediction record: {record.id}")
        return record
    
    def get_all_predictions(
        self,
        limit: int = 100,
        offset: int = 0
    ) -> List[PredictionRecord]:
        """
        Retrieve all prediction records with pagination.
        
        Args:
            limit: Maximum number of records to return (default: 100)
            offset: Number of records to skip (default: 0)
        
        Returns:
            List of PredictionRecord objects
        
        Requirements: 14.1
        """
        records = self._read_records()
        
        # Apply pagination
        paginated_records = records[offset:offset + limit]
        
        # Convert to PredictionRecord objects
        prediction_records = []
        for record_dict in paginated_records:
            try:
                prediction_records.append(PredictionRecord(**record_dict))
            except Exception as e:
                logger.error(f"Failed to parse record: {e}")
                continue
        
        logger.info(f"Retrieved {len(prediction_records)} prediction records")
        return prediction_records
    
    def get_prediction_by_id(self, prediction_id: str) -> Optional[PredictionRecord]:
        """
        Retrieve a specific prediction record by ID.
        
        Args:
            prediction_id: Unique identifier of the prediction
        
        Returns:
            PredictionRecord if found, None otherwise
        
        Requirements: 14.1
        """
        records = self._read_records()
        
        for record_dict in records:
            if record_dict.get('id') == prediction_id:
                try:
                    return PredictionRecord(**record_dict)
                except Exception as e:
                    logger.error(f"Failed to parse record {prediction_id}: {e}")
                    return None
        
        logger.warning(f"Prediction record not found: {prediction_id}")
        return None
    
    def delete_prediction(self, prediction_id: str) -> bool:
        """
        Delete a prediction record by ID.
        
        Args:
            prediction_id: Unique identifier of the prediction to delete
        
        Returns:
            True if deleted successfully, False if not found
        
        Requirements: 14.1
        """
        records = self._read_records()
        
        # Find and remove the record
        initial_count = len(records)
        records = [r for r in records if r.get('id') != prediction_id]
        
        if len(records) < initial_count:
            self._write_records(records)
            logger.info(f"Deleted prediction record: {prediction_id}")
            return True
        else:
            logger.warning(f"Prediction record not found for deletion: {prediction_id}")
            return False
    
    def clear_all(self) -> int:
        """
        Clear all prediction records from storage.
        
        Returns:
            Number of records deleted
        """
        records = self._read_records()
        count = len(records)
        self._write_records([])
        logger.info(f"Cleared {count} prediction records")
        return count


# Global storage instance
_prediction_storage: Optional[PredictionHistoryStorage] = None


def get_prediction_storage() -> PredictionHistoryStorage:
    """
    Get the global PredictionHistoryStorage instance.
    
    Returns:
        PredictionHistoryStorage singleton instance
    """
    global _prediction_storage
    if _prediction_storage is None:
        _prediction_storage = PredictionHistoryStorage()
    return _prediction_storage
