"""
Integration tests for text prediction endpoint with mocked models.

Tests the POST /api/predict/text endpoint for SMS/Email phishing detection.

Requirements: 3.4, 3.5, 3.6, 3.7, 3.8, 6.4
"""

import pytest
from unittest.mock import Mock, patch, MagicMock
import numpy as np
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


@pytest.fixture
def mock_prediction_service():
    """Mock prediction service with text prediction capability"""
    with patch('app.routers.predict.get_prediction_service') as mock_service:
        service_instance = Mock()
        
        # Mock predict_text method
        def mock_predict_text(text, text_type, use_tfidf=True):
            # Simulate phishing detection based on keywords
            suspicious_keywords = []
            text_lower = text.lower()
            
            phishing_keywords = ['urgent', 'verify', 'account', 'suspended', 'click', 
                                'password', 'winner', 'prize', 'expire', 'immediately']
            
            for keyword in phishing_keywords:
                if keyword in text_lower:
                    suspicious_keywords.append(keyword)
            
            # Determine prediction based on keyword count
            is_phishing = len(suspicious_keywords) >= 2
            prediction = 1 if is_phishing else 0
            confidence = 0.85 if is_phishing else 0.75
            
            return {
                'predictions': [prediction],
                'labels': ['Phishing' if prediction == 1 else 'Legitimate'],
                'confidence_scores': [confidence],
                'uncertain_flags': [confidence < 0.6],
                'suspicious_keywords': suspicious_keywords,
                'summary_statistics': {
                    'total_count': 1,
                    'fraud_count': prediction,
                    'legitimate_count': 1 - prediction,
                    'fraud_percentage': prediction * 100,
                    'uncertain_count': 0,
                    'average_confidence': confidence
                }
            }
        
        service_instance.predict_text = mock_predict_text
        mock_service.return_value = service_instance
        
        yield mock_service


class TestTextPredictionEndpointIntegration:
    """Integration test suite for text prediction endpoint"""
    
    def test_predict_text_phishing_email(self, mock_prediction_service):
        """Test text prediction with phishing email content"""
        payload = {
            "text": "Dear customer, your account has been suspended. Click here to verify your identity immediately.",
            "input_type": "email"
        }
        
        response = client.post("/api/predict/text", json=payload)
        
        assert response.status_code == 200
        data = response.json()
        
        # Check response structure
        assert data["status"] == "success"
        assert "text" in data
        assert data["input_type"] == "email"
        assert data["prediction"] == 1  # Phishing
        assert data["label"] == "Phishing"
        assert isinstance(data["confidence_score"], float)
        assert 0 <= data["confidence_score"] <= 1
        assert isinstance(data["is_uncertain"], bool)
        assert isinstance(data["suspicious_keywords"], list)
        
        # Should detect suspicious keywords
        assert len(data["suspicious_keywords"]) > 0
        assert any(keyword in ['account', 'suspended', 'click', 'verify', 'immediately'] 
                  for keyword in data["suspicious_keywords"])
    
    def test_predict_text_phishing_sms(self, mock_prediction_service):
        """Test text prediction with phishing SMS content"""
        payload = {
            "text": "URGENT: You are the winner! Claim your prize immediately by clicking here to verify your account.",
            "input_type": "sms"
        }
        
        response = client.post("/api/predict/text", json=payload)
        
        assert response.status_code == 200
        data = response.json()
        
        assert data["status"] == "success"
        assert data["input_type"] == "sms"
        assert data["prediction"] == 1  # Phishing
        assert len(data["suspicious_keywords"]) >= 2  # Should detect multiple keywords
    
    def test_predict_text_legitimate_content(self, mock_prediction_service):
        """Test text prediction with legitimate content"""
        payload = {
            "text": "Hi John, thanks for your email. I'll send you the report by tomorrow afternoon.",
            "input_type": "email"
        }
        
        response = client.post("/api/predict/text", json=payload)
        
        assert response.status_code == 200
        data = response.json()
        
        assert data["status"] == "success"
        assert data["prediction"] == 0  # Legitimate
        assert data["label"] == "Legitimate"
        assert data["confidence_score"] > 0
    
    def test_predict_text_suspicious_keywords_detected(self, mock_prediction_service):
        """Test that suspicious keywords are detected in phishing text"""
        payload = {
            "text": "URGENT: Your account will expire immediately. Click to verify your password now!",
            "input_type": "email"
        }
        
        response = client.post("/api/predict/text", json=payload)
        
        assert response.status_code == 200
        data = response.json()
        
        # Should detect multiple suspicious keywords
        assert len(data["suspicious_keywords"]) >= 4
        expected_keywords = ['urgent', 'account', 'expire', 'immediately', 'click', 'verify', 'password']
        found_keywords = [kw for kw in expected_keywords if kw in data["suspicious_keywords"]]
        assert len(found_keywords) >= 4
    
    def test_predict_text_too_short(self, mock_prediction_service):
        """Test text prediction with text shorter than minimum length"""
        payload = {
            "text": "Hello",  # Only 5 characters, minimum is 10
            "input_type": "email"
        }
        
        response = client.post("/api/predict/text", json=payload)
        
        # Should return 422 validation error
        assert response.status_code == 422
        data = response.json()
        assert "detail" in data
    
    def test_predict_text_invalid_input_type(self, mock_prediction_service):
        """Test text prediction with invalid input_type"""
        payload = {
            "text": "This is a test message with enough characters.",
            "input_type": "invalid_type"  # Should be 'sms' or 'email'
        }
        
        response = client.post("/api/predict/text", json=payload)
        
        # Should return 422 validation error
        assert response.status_code == 422
    
    def test_predict_text_missing_fields(self, mock_prediction_service):
        """Test text prediction with missing required fields"""
        # Missing text field
        response1 = client.post("/api/predict/text", json={"input_type": "email"})
        assert response1.status_code == 422
        
        # Missing input_type field
        response2 = client.post("/api/predict/text", json={"text": "Test message here."})
        assert response2.status_code == 422
    
    def test_predict_text_sql_injection_attempt(self, mock_prediction_service):
        """Test text prediction rejects SQL injection patterns"""
        payload = {
            "text": "Hello'; DROP TABLE users; --",
            "input_type": "email"
        }
        
        response = client.post("/api/predict/text", json=payload)
        
        # Should return 422 validation error due to SQL injection pattern
        assert response.status_code == 422
    
    def test_predict_text_long_content_truncation(self, mock_prediction_service):
        """Test text prediction with long content (should truncate in response)"""
        long_text = "This is a very long email message. " * 50  # ~1750 characters
        
        payload = {
            "text": long_text,
            "input_type": "email"
        }
        
        response = client.post("/api/predict/text", json=payload)
        
        assert response.status_code == 200
        data = response.json()
        
        # Response text should be truncated to 200 chars + "..."
        assert len(data["text"]) <= 203  # 200 + "..."
        assert data["text"].endswith("...")
    
    def test_predict_text_response_structure(self, mock_prediction_service):
        """Test that response contains all required fields"""
        payload = {
            "text": "Test message for checking response structure.",
            "input_type": "sms"
        }
        
        response = client.post("/api/predict/text", json=payload)
        
        assert response.status_code == 200
        data = response.json()
        
        # Check all required fields are present
        required_fields = [
            "status", "text", "input_type", "prediction", "label",
            "confidence_score", "is_uncertain", "suspicious_keywords",
            "summary_statistics"
        ]
        
        for field in required_fields:
            assert field in data, f"Missing required field: {field}"
        
        # Check summary statistics structure
        stats = data["summary_statistics"]
        assert "total_count" in stats
        assert "fraud_count" in stats
        assert "legitimate_count" in stats
        assert "fraud_percentage" in stats
        assert stats["total_count"] == 1  # Single prediction
    
    def test_predict_text_confidence_score_range(self, mock_prediction_service):
        """Test that confidence score is within valid range"""
        payload = {
            "text": "This is a test message to check confidence scoring.",
            "input_type": "email"
        }
        
        response = client.post("/api/predict/text", json=payload)
        
        assert response.status_code == 200
        data = response.json()
        
        # Confidence score should be between 0 and 1
        assert 0 <= data["confidence_score"] <= 1
        
        # Uncertain flag should match confidence threshold
        if data["confidence_score"] < 0.6:
            assert data["is_uncertain"] is True
        else:
            assert data["is_uncertain"] is False
    
    def test_predict_text_prediction_values(self, mock_prediction_service):
        """Test that prediction values are valid"""
        payload = {
            "text": "Testing prediction value validation.",
            "input_type": "email"
        }
        
        response = client.post("/api/predict/text", json=payload)
        
        assert response.status_code == 200
        data = response.json()
        
        # Prediction should be 0 or 1
        assert data["prediction"] in [0, 1]
        
        # Label should match prediction
        if data["prediction"] == 0:
            assert data["label"] == "Legitimate"
        else:
            assert data["label"] == "Phishing"


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
