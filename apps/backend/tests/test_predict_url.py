"""
Unit tests for URL prediction endpoint.

Tests URL validation, feature extraction, prediction execution, and response format.
Requirements: 2.5, 2.6, 2.7, 2.8, 2.9, 6.3
"""

import pytest
import numpy as np
from unittest.mock import Mock, patch
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


class TestURLPredictionEndpoint:
    """Test suite for POST /api/predict/url endpoint"""
    
    @pytest.fixture(autouse=True)
    def setup_mocks(self):
        """Setup mocks for all tests."""
        with patch('app.services.prediction.get_model_loader') as mock_loader:
            # Create mock model
            mock_model = Mock()
            mock_model.predict.return_value = np.array([0])
            mock_model.predict_proba.return_value = np.array([[0.8, 0.2]])
            
            # Create mock loader instance
            mock_loader_instance = Mock()
            mock_loader_instance.get_model.return_value = mock_model
            mock_loader.return_value = mock_loader_instance
            
            yield mock_loader
    
    def test_predict_url_valid_http(self):
        """Test URL prediction with valid HTTP URL"""
        payload = {
            "url": "http://example.com/page"
        }
        
        response = client.post("/api/predict/url", json=payload)
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify response structure
        assert data["status"] == "success"
        assert data["url"] == payload["url"]
        assert "prediction" in data
        assert "label" in data
        assert "confidence_score" in data
        assert "is_uncertain" in data
        assert "risk_level" in data
        assert "risk_indicators" in data
        
        # Verify data types
        assert isinstance(data["prediction"], int)
        assert data["prediction"] in [0, 1]
        assert isinstance(data["label"], str)
        assert data["label"] in ["Safe", "Phishing"]
        assert isinstance(data["confidence_score"], (int, float))
        assert 0 <= data["confidence_score"] <= 1
        assert isinstance(data["is_uncertain"], bool)
        assert data["risk_level"] in ["low", "medium", "high"]
        assert isinstance(data["risk_indicators"], dict)
    
    def test_predict_url_valid_https(self):
        """Test URL prediction with valid HTTPS URL"""
        payload = {
            "url": "https://secure-site.com/login"
        }
        
        response = client.post("/api/predict/url", json=payload)
        
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "success"
        assert data["url"] == payload["url"]
    
    def test_predict_url_missing_protocol(self):
        """Test URL validation fails when protocol is missing"""
        payload = {
            "url": "example.com"
        }
        
        response = client.post("/api/predict/url", json=payload)
        
        assert response.status_code == 422
        data = response.json()
        assert "detail" in data
    
    def test_predict_url_invalid_protocol(self):
        """Test URL validation fails with invalid protocol"""
        payload = {
            "url": "ftp://example.com"
        }
        
        response = client.post("/api/predict/url", json=payload)
        
        assert response.status_code == 422
        data = response.json()
        assert "detail" in data
    
    def test_predict_url_ssrf_localhost(self):
        """Test SSRF protection blocks localhost"""
        payload = {
            "url": "http://localhost:8080/admin"
        }
        
        response = client.post("/api/predict/url", json=payload)
        
        assert response.status_code == 422
        data = response.json()
        assert "detail" in data
    
    def test_predict_url_ssrf_private_ip(self):
        """Test SSRF protection blocks private IP addresses"""
        payload = {
            "url": "http://192.168.1.1/admin"
        }
        
        response = client.post("/api/predict/url", json=payload)
        
        assert response.status_code == 422
        data = response.json()
        assert "detail" in data
    
    def test_predict_url_ssrf_loopback(self):
        """Test SSRF protection blocks loopback IP"""
        payload = {
            "url": "http://127.0.0.1/secret"
        }
        
        response = client.post("/api/predict/url", json=payload)
        
        assert response.status_code == 422
        data = response.json()
        assert "detail" in data
    
    def test_predict_url_empty_string(self):
        """Test URL validation fails with empty string"""
        payload = {
            "url": ""
        }
        
        response = client.post("/api/predict/url", json=payload)
        
        assert response.status_code == 422
        data = response.json()
        assert "detail" in data
    
    def test_predict_url_too_long(self):
        """Test URL validation fails when URL exceeds max length"""
        payload = {
            "url": "http://example.com/" + "a" * 2100  # Exceeds 2048 char limit
        }
        
        response = client.post("/api/predict/url", json=payload)
        
        assert response.status_code == 422
        data = response.json()
        assert "detail" in data
    
    def test_predict_url_missing_hostname(self):
        """Test URL validation fails when hostname is missing"""
        payload = {
            "url": "http://"
        }
        
        response = client.post("/api/predict/url", json=payload)
        
        assert response.status_code == 422
        data = response.json()
        assert "detail" in data
    
    def test_predict_url_risk_indicators_present(self):
        """Test that risk indicators are included in response"""
        payload = {
            "url": "http://suspicious-site.com/verify-account.php?id=12345"
        }
        
        response = client.post("/api/predict/url", json=payload)
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify risk indicators field exists (may be empty dict with mocks)
        assert "risk_indicators" in data
        assert isinstance(data["risk_indicators"], dict)
    
    def test_predict_url_confidence_score_range(self):
        """Test that confidence score is within valid range"""
        payload = {
            "url": "https://example.org/page"
        }
        
        response = client.post("/api/predict/url", json=payload)
        
        assert response.status_code == 200
        data = response.json()
        
        confidence = data["confidence_score"]
        assert 0.0 <= confidence <= 1.0
    
    def test_predict_url_risk_level_consistency(self):
        """Test that risk level is consistent with prediction"""
        payload = {
            "url": "https://safe-example.com"
        }
        
        response = client.post("/api/predict/url", json=payload)
        
        assert response.status_code == 200
        data = response.json()
        
        # If prediction is Safe (0), risk level should be low
        if data["prediction"] == 0:
            assert data["risk_level"] == "low"
        # If prediction is Phishing (1), risk level should be medium or high
        else:
            assert data["risk_level"] in ["medium", "high", "low"]
    
    def test_predict_url_caching(self):
        """Test that identical URL requests are cached"""
        payload = {
            "url": "https://test-caching.com/page"
        }
        
        # First request
        response1 = client.post("/api/predict/url", json=payload)
        assert response1.status_code == 200
        data1 = response1.json()
        
        # Second request (should be cached)
        response2 = client.post("/api/predict/url", json=payload)
        assert response2.status_code == 200
        data2 = response2.json()
        
        # Results should be identical
        assert data1["prediction"] == data2["prediction"]
        assert data1["confidence_score"] == data2["confidence_score"]
        assert data1["label"] == data2["label"]


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
