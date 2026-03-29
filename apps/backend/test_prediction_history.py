"""
Unit tests for prediction history storage.

Tests the PredictionRecord model and PredictionHistoryStorage functionality.

Requirements: 14.1
"""

import pytest
import json
import tempfile
from pathlib import Path
from datetime import datetime, timezone
from app.models.prediction import (
    PredictionRecord,
    PredictionHistoryStorage
)


class TestPredictionRecord:
    """Test suite for PredictionRecord Pydantic model."""
    
    def test_create_prediction_record_with_all_fields(self):
        """Test creating a prediction record with all fields."""
        record = PredictionRecord(
            id="pred_test_001",
            timestamp=datetime(2024, 1, 15, 12, 30, 0),
            input_type="csv",
            model_used="random_forest",
            result_summary={
                "total_count": 100,
                "fraud_count": 15,
                "fraud_percentage": 15.0
            },
            metadata={
                "file_name": "test.csv",
                "row_count": 100
            },
            confidence_avg=0.85,
            uncertain_count=5
        )
        
        assert record.id == "pred_test_001"
        assert record.input_type == "csv"
        assert record.model_used == "random_forest"
        assert record.result_summary["fraud_count"] == 15
        assert record.metadata["file_name"] == "test.csv"
        assert record.confidence_avg == 0.85
        assert record.uncertain_count == 5
    
    def test_create_prediction_record_with_minimal_fields(self):
        """Test creating a prediction record with only required fields."""
        record = PredictionRecord(
            id="pred_test_002",
            input_type="url",
            model_used="random_forest_phishing",
            result_summary={
                "prediction": "Safe",
                "confidence": 0.92
            }
        )
        
        assert record.id == "pred_test_002"
        assert record.input_type == "url"
        assert record.model_used == "random_forest_phishing"
        assert record.metadata is None
        assert record.confidence_avg is None
    
    def test_prediction_record_timestamp_default(self):
        """Test that timestamp defaults to current UTC time."""
        record = PredictionRecord(
            id="pred_test_003",
            input_type="text",
            model_used="logistic_regression",
            result_summary={"prediction": "Phishing"}
        )
        
        # Check timestamp is recent (within last minute)
        now = datetime.now(timezone.utc)
        time_diff = (now - record.timestamp).total_seconds()
        assert time_diff < 60
    
    def test_prediction_record_input_type_validation(self):
        """Test that input_type only accepts valid values."""
        # Valid input types
        for input_type in ["csv", "url", "text"]:
            record = PredictionRecord(
                id=f"pred_test_{input_type}",
                input_type=input_type,
                model_used="test_model",
                result_summary={}
            )
            assert record.input_type == input_type
        
        # Invalid input type should raise validation error
        with pytest.raises(Exception):  # Pydantic ValidationError
            PredictionRecord(
                id="pred_test_invalid",
                input_type="invalid_type",
                model_used="test_model",
                result_summary={}
            )
    
    def test_prediction_record_serialization(self):
        """Test that prediction record can be serialized to JSON."""
        record = PredictionRecord(
            id="pred_test_004",
            input_type="csv",
            model_used="xgboost",
            result_summary={
                "total_count": 50,
                "fraud_count": 10
            },
            metadata={"source": "api"}
        )
        
        # Serialize to dict
        record_dict = record.model_dump()
        assert isinstance(record_dict, dict)
        assert record_dict["id"] == "pred_test_004"
        
        # Serialize to JSON
        record_json = record.model_dump_json()
        assert isinstance(record_json, str)
        assert "pred_test_004" in record_json


class TestPredictionHistoryStorage:
    """Test suite for PredictionHistoryStorage."""
    
    @pytest.fixture
    def temp_storage(self):
        """Create a temporary storage file for testing."""
        # Create a temporary directory
        temp_dir = tempfile.mkdtemp()
        temp_path = Path(temp_dir) / "test_predictions.json"
        
        storage = PredictionHistoryStorage(storage_path=str(temp_path))
        yield storage
        
        # Cleanup
        temp_path.unlink(missing_ok=True)
        Path(temp_dir).rmdir()
    
    @pytest.fixture
    def sample_record(self):
        """Create a sample prediction record for testing."""
        return PredictionRecord(
            id="pred_sample_001",
            input_type="csv",
            model_used="random_forest",
            result_summary={
                "total_count": 100,
                "fraud_count": 20,
                "fraud_percentage": 20.0
            },
            metadata={"file_name": "sample.csv"},
            confidence_avg=0.88,
            uncertain_count=3
        )
    
    def test_storage_initialization(self, temp_storage):
        """Test that storage initializes correctly."""
        assert temp_storage.storage_path.exists()
        
        # Check that empty file contains empty list
        with open(temp_storage.storage_path, 'r') as f:
            data = json.load(f)
            assert data == []
    
    def test_add_prediction(self, temp_storage, sample_record):
        """Test adding a prediction record."""
        result = temp_storage.add_prediction(sample_record)
        
        assert result.id == sample_record.id
        
        # Verify it was written to file
        records = temp_storage.get_all_predictions()
        assert len(records) == 1
        assert records[0].id == sample_record.id
    
    def test_add_multiple_predictions(self, temp_storage):
        """Test adding multiple prediction records."""
        records_to_add = []
        for i in range(5):
            record = PredictionRecord(
                id=f"pred_multi_{i}",
                input_type="url",
                model_used="random_forest_phishing",
                result_summary={"prediction": "Safe"}
            )
            records_to_add.append(record)
            temp_storage.add_prediction(record)
        
        # Retrieve all records
        all_records = temp_storage.get_all_predictions()
        assert len(all_records) == 5
        
        # Check they're in reverse order (most recent first)
        assert all_records[0].id == "pred_multi_4"
        assert all_records[4].id == "pred_multi_0"
    
    def test_storage_limit_100_records(self, temp_storage):
        """Test that storage limits to 100 records."""
        # Add 105 records
        for i in range(105):
            record = PredictionRecord(
                id=f"pred_limit_{i}",
                input_type="text",
                model_used="logistic_regression",
                result_summary={"prediction": "Legitimate"}
            )
            temp_storage.add_prediction(record)
        
        # Should only have 100 records
        all_records = temp_storage.get_all_predictions()
        assert len(all_records) == 100
        
        # Most recent should be pred_limit_104
        assert all_records[0].id == "pred_limit_104"
        
        # Oldest should be pred_limit_5 (0-4 were removed)
        assert all_records[99].id == "pred_limit_5"
    
    def test_get_prediction_by_id(self, temp_storage, sample_record):
        """Test retrieving a specific prediction by ID."""
        temp_storage.add_prediction(sample_record)
        
        # Retrieve by ID
        retrieved = temp_storage.get_prediction_by_id("pred_sample_001")
        
        assert retrieved is not None
        assert retrieved.id == sample_record.id
        assert retrieved.model_used == sample_record.model_used
        assert retrieved.result_summary == sample_record.result_summary
    
    def test_get_prediction_by_id_not_found(self, temp_storage):
        """Test retrieving a non-existent prediction."""
        result = temp_storage.get_prediction_by_id("nonexistent_id")
        assert result is None
    
    def test_delete_prediction(self, temp_storage, sample_record):
        """Test deleting a prediction record."""
        temp_storage.add_prediction(sample_record)
        
        # Verify it exists
        assert temp_storage.get_prediction_by_id("pred_sample_001") is not None
        
        # Delete it
        result = temp_storage.delete_prediction("pred_sample_001")
        assert result is True
        
        # Verify it's gone
        assert temp_storage.get_prediction_by_id("pred_sample_001") is None
    
    def test_delete_prediction_not_found(self, temp_storage):
        """Test deleting a non-existent prediction."""
        result = temp_storage.delete_prediction("nonexistent_id")
        assert result is False
    
    def test_get_all_predictions_pagination(self, temp_storage):
        """Test pagination when retrieving predictions."""
        # Add 25 records
        for i in range(25):
            record = PredictionRecord(
                id=f"pred_page_{i}",
                input_type="csv",
                model_used="random_forest",
                result_summary={"count": i}
            )
            temp_storage.add_prediction(record)
        
        # Get first page (10 records)
        page1 = temp_storage.get_all_predictions(limit=10, offset=0)
        assert len(page1) == 10
        assert page1[0].id == "pred_page_24"  # Most recent
        
        # Get second page
        page2 = temp_storage.get_all_predictions(limit=10, offset=10)
        assert len(page2) == 10
        assert page2[0].id == "pred_page_14"
        
        # Get third page
        page3 = temp_storage.get_all_predictions(limit=10, offset=20)
        assert len(page3) == 5  # Only 5 remaining
        assert page3[0].id == "pred_page_4"
    
    def test_clear_all(self, temp_storage):
        """Test clearing all prediction records."""
        # Add some records
        for i in range(10):
            record = PredictionRecord(
                id=f"pred_clear_{i}",
                input_type="url",
                model_used="random_forest_phishing",
                result_summary={}
            )
            temp_storage.add_prediction(record)
        
        # Clear all
        count = temp_storage.clear_all()
        assert count == 10
        
        # Verify empty
        all_records = temp_storage.get_all_predictions()
        assert len(all_records) == 0
    
    def test_storage_persistence(self, temp_storage, sample_record):
        """Test that data persists across storage instances."""
        # Add record with first instance
        temp_storage.add_prediction(sample_record)
        storage_path = temp_storage.storage_path
        
        # Create new storage instance with same path
        new_storage = PredictionHistoryStorage(storage_path=str(storage_path))
        
        # Retrieve record with new instance
        retrieved = new_storage.get_prediction_by_id("pred_sample_001")
        assert retrieved is not None
        assert retrieved.id == sample_record.id
    
    def test_storage_handles_corrupted_json(self):
        """Test that storage handles corrupted JSON gracefully."""
        with tempfile.NamedTemporaryFile(mode='w', delete=False, suffix='.json') as f:
            # Write invalid JSON
            f.write("{ invalid json }")
            temp_path = f.name
        
        try:
            storage = PredictionHistoryStorage(storage_path=temp_path)
            
            # Should return empty list for corrupted file
            records = storage.get_all_predictions()
            assert records == []
        finally:
            Path(temp_path).unlink(missing_ok=True)


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
