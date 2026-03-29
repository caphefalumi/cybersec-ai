"""
Unit tests for CSV upload endpoint.

Tests file validation, CSV parsing, column validation, and batch predictions.
Requirements: 1.3, 1.4, 1.5, 1.8, 1.9, 1.10, 6.2, 17.5
"""

import pytest
import pandas as pd
import io
from unittest.mock import patch, MagicMock
from fastapi.testclient import TestClient
from fastapi import UploadFile

from app.main import app
from app.services.prediction import get_prediction_service


client = TestClient(app)


@pytest.fixture
def mock_prediction_service():
    """Mock prediction service to avoid loading actual models"""
    with patch('app.routers.upload.get_prediction_service') as mock:
        service = MagicMock()
        # Mock predict_csv to return expected structure
        service.predict_csv.return_value = {
            'predictions': [0, 1],
            'labels': ['Legitimate', 'Fraud'],
            'confidence_scores': [0.85, 0.92],
            'uncertain_flags': [False, False],
            'summary_statistics': {
                'total_count': 2,
                'fraud_count': 1,
                'legitimate_count': 1,
                'fraud_percentage': 50.0,
                'uncertain_count': 0,
                'average_confidence': 0.885
            },
            'top_risk_items': [
                {
                    'index': 1,
                    'prediction': 1,
                    'label': 'Fraud',
                    'confidence': 0.92,
                    'is_uncertain': False
                }
            ],
            'preprocessing_metadata': {
                'features_used': 30,
                'scaling_method': 'StandardScaler'
            }
        }
        mock.return_value = service
        yield mock


class TestCSVUploadEndpoint:
    """Test suite for POST /api/upload endpoint"""
    
    def test_upload_valid_csv_random_forest(self, mock_prediction_service):
        """Test uploading valid CSV with random_forest model"""
        # Create sample CSV data
        csv_data = """V1,V2,V3,V4,V5,V6,V7,V8,V9,V10,V11,V12,V13,V14,V15,V16,V17,V18,V19,V20,V21,V22,V23,V24,V25,V26,V27,V28,Amount,Class
-1.359807,0.358622,-0.072781,2.536347,1.378155,-0.338321,0.462388,0.239599,0.098698,0.363787,0.090794,-0.551600,-0.617801,-0.991390,-0.311169,1.468177,-0.470401,0.207971,0.025791,0.403993,0.251412,-0.018307,0.277838,-0.110474,0.066928,0.128539,-0.189115,0.133558,149.62,0
1.191857,0.266151,0.166480,0.448154,0.060018,-0.082361,-0.078803,0.085102,-0.255425,-0.166974,1.612727,1.065235,0.489095,-0.143772,0.635558,0.463917,-0.114805,-0.183361,-0.145783,-0.069083,-0.225775,-0.638672,0.101288,-0.339846,0.167170,0.125895,-0.008983,0.014724,2.69,0"""
        
        csv_file = io.BytesIO(csv_data.encode('utf-8'))
        
        response = client.post(
            "/api/upload",
            files={"file": ("test.csv", csv_file, "text/csv")},
            data={"model_type": "random_forest"}
        )
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify response structure
        assert data["status"] == "success"
        assert data["filename"] == "test.csv"
        assert data["model_type"] == "random_forest"
        assert "predictions" in data
        assert "labels" in data
        assert "confidence_scores" in data
        assert "summary_statistics" in data
        assert len(data["predictions"]) == 2  # Two rows
    
    def test_upload_valid_csv_xgboost(self, mock_prediction_service):
        """Test uploading valid CSV with xgboost model"""
        csv_data = """V1,V2,V3,V4,Amount,Class
-1.359807,0.358622,-0.072781,2.536347,149.62,0
1.191857,0.266151,0.166480,0.448154,2.69,0"""
        
        csv_file = io.BytesIO(csv_data.encode('utf-8'))
        
        response = client.post(
            "/api/upload",
            files={"file": ("test.csv", csv_file, "text/csv")},
            data={"model_type": "xgboost"}
        )
        
        assert response.status_code == 200
        data = response.json()
        assert data["model_type"] == "xgboost"
    
    def test_upload_invalid_file_extension(self):
        """Test uploading file with non-CSV extension"""
        txt_data = "This is not a CSV file"
        txt_file = io.BytesIO(txt_data.encode('utf-8'))
        
        response = client.post(
            "/api/upload",
            files={"file": ("test.txt", txt_file, "text/plain")},
            data={"model_type": "random_forest"}
        )
        
        assert response.status_code == 400
        assert "must have .csv extension" in response.json()["detail"]
    
    def test_upload_file_too_large(self, mock_prediction_service):
        """Test uploading file exceeding 10MB limit"""
        # Create a large CSV (>10MB) - need ~2M rows to exceed 10MB
        large_data = "col1,col2,col3\n" + ("1,2,3\n" * 2000000)
        large_file = io.BytesIO(large_data.encode('utf-8'))
        
        response = client.post(
            "/api/upload",
            files={"file": ("large.csv", large_file, "text/csv")},
            data={"model_type": "random_forest"}
        )
        
        assert response.status_code == 413
        assert "exceeds maximum allowed size" in response.json()["detail"]
    
    def test_upload_empty_csv(self):
        """Test uploading empty CSV file"""
        csv_data = "col1,col2,col3\n"  # Header only, no data
        csv_file = io.BytesIO(csv_data.encode('utf-8'))
        
        response = client.post(
            "/api/upload",
            files={"file": ("empty.csv", csv_file, "text/csv")},
            data={"model_type": "random_forest"}
        )
        
        assert response.status_code == 400
        assert "empty" in response.json()["detail"].lower()
    
    def test_upload_invalid_model_type(self):
        """Test uploading with invalid model_type parameter"""
        csv_data = "col1,col2\n1,2\n3,4\n"
        csv_file = io.BytesIO(csv_data.encode('utf-8'))
        
        response = client.post(
            "/api/upload",
            files={"file": ("test.csv", csv_file, "text/csv")},
            data={"model_type": "invalid_model"}
        )
        
        assert response.status_code == 422
        assert "random_forest" in response.json()["detail"]
        assert "xgboost" in response.json()["detail"]
    
    def test_upload_malformed_csv(self):
        """Test uploading malformed CSV data"""
        csv_data = "col1,col2\n1,2,3,4,5\n"  # Inconsistent columns
        csv_file = io.BytesIO(csv_data.encode('utf-8'))
        
        response = client.post(
            "/api/upload",
            files={"file": ("malformed.csv", csv_file, "text/csv")},
            data={"model_type": "random_forest"}
        )
        
        # Should either parse with error or fail gracefully
        assert response.status_code in [400, 500]
    
    def test_upload_response_includes_summary_statistics(self, mock_prediction_service):
        """Test that response includes summary statistics"""
        csv_data = """V1,V2,V3,Amount,Class
-1.359807,0.358622,-0.072781,149.62,0
1.191857,0.266151,0.166480,2.69,0
-0.966272,0.185226,1.792993,378.66,0"""
        
        csv_file = io.BytesIO(csv_data.encode('utf-8'))
        
        response = client.post(
            "/api/upload",
            files={"file": ("test.csv", csv_file, "text/csv")},
            data={"model_type": "random_forest"}
        )
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify summary statistics structure
        stats = data["summary_statistics"]
        assert "total_count" in stats
        assert "fraud_count" in stats
        assert "legitimate_count" in stats
        assert "fraud_percentage" in stats
        assert "uncertain_count" in stats
        assert "average_confidence" in stats
    
    def test_upload_response_includes_top_risk_items(self, mock_prediction_service):
        """Test that response includes top risk items"""
        csv_data = """V1,V2,V3,Amount,Class
-1.359807,0.358622,-0.072781,149.62,0
1.191857,0.266151,0.166480,2.69,0"""
        
        csv_file = io.BytesIO(csv_data.encode('utf-8'))
        
        response = client.post(
            "/api/upload",
            files={"file": ("test.csv", csv_file, "text/csv")},
            data={"model_type": "random_forest"}
        )
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify top risk items structure
        assert "top_risk_items" in data
        assert isinstance(data["top_risk_items"], list)
        if len(data["top_risk_items"]) > 0:
            item = data["top_risk_items"][0]
            assert "index" in item
            assert "prediction" in item
            assert "label" in item
            assert "confidence" in item
            assert "is_uncertain" in item
    
    def test_upload_non_csv_content(self):
        """Test uploading binary file with .csv extension"""
        # Create binary data (not text)
        binary_data = b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR'
        binary_file = io.BytesIO(binary_data)
        
        response = client.post(
            "/api/upload",
            files={"file": ("fake.csv", binary_file, "text/csv")},
            data={"model_type": "random_forest"}
        )
        
        assert response.status_code == 400
        assert "valid" in response.json()["detail"].lower()


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
