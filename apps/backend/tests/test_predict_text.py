"""
Unit tests for text prediction endpoint.

Tests the POST /api/predict/text endpoint for SMS/Email phishing detection.

Requirements: 3.4, 3.5, 3.6, 3.7, 3.8, 6.4
"""

import pytest
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


class TestTextPredictionEndpoint:
    """Test suite for text prediction endpoint"""
    
    def test_predict_text_valid_email(self):
        """Test text prediction with valid email content"""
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
        assert "prediction" in data
        assert "label" in data
        assert "confidence_score" in data
        assert "is_uncertain" in data
        assert "suspicious_keywords" in data
        assert "summary_statistics" in data
        
        # Check data types
        assert isinstance(data["prediction"], int)
        assert data["prediction"] in [0, 1]
        assert isinstance(data["label"], str)
        assert isinstance(data["confidence_score"], float)
        assert 0 <= data["confidence_score"] <= 1
        assert isinstance(data["is_uncertain"], bool)
        assert isinstance(data["suspicious_keywords"], list)
    
    def test_predict_text_valid_sms(self):
        """Test text prediction with valid SMS content"""
        payload = {
            "text": "Congratulations! You've won a prize. Reply with your bank details to claim.",
            "input_type": "sms"
        }
        
        response = client.post("/api/predict/text", json=payload)
        
        assert response.status_code == 200
        data = response.json()
        
        assert data["status"] == "success"
        assert data["input_type"] == "sms"
        assert "suspicious_keywords" in data
    
    def test_predict_text_legitimate_content(self):
        """Test text prediction with legitimate content"""
        payload = {
            "text": "Hi John, thanks for your email. I'll send you the report by tomorrow afternoon.",
            "input_type": "email"
        }
        
        response = client.post("/api/predict/text", json=payload)
        
        assert response.status_code == 200
        data = response.json()
        
        assert data["status"] == "success"
        assert "prediction" in data
        assert "confidence_score" in data
    
    def test_predict_text_suspicious_keywords_detected(self):
        """Test that suspicious keywords are detected in phishing text"""
        payload = {
            "text": "URGENT: Your account will expire immediately. Click to verify your password now!",
            "input_type": "email"
        }
        
        response = client.post("/api/predict/text", json=payload)
        
        assert response.status_code == 200
        data = response.json()
        
        # Should detect suspicious keywords like 'urgent', 'expire', 'verify', 'password'
        assert len(data["suspicious_keywords"]) > 0
    
    def test_predict_text_too_short(self):
        """Test text prediction with text shorter than minimum length"""
        payload = {
            "text": "Hello",  # Only 5 characters, minimum is 10
            "input_type": "email"
        }
        
        response = client.post("/api/predict/text", json=payload)
        
        # Should return 422 validation error
        assert response.status_code == 422
    
    def test_predict_text_invalid_input_type(self):
        """Test text prediction with invalid input_type"""
        payload = {
            "text": "This is a test message with enough characters.",
            "input_type": "invalid_type"  # Should be 'sms' or 'email'
        }
        
        response = client.post("/api/predict/text", json=payload)
        
        # Should return 422 validation error
        assert response.status_code == 422
    
    def test_predict_text_missing_text_field(self):
        """Test text prediction with missing text field"""
        payload = {
            "input_type": "email"
            # Missing 'text' field
        }
        
        response = client.post("/api/predict/text", json=payload)
        
        # Should return 422 validation error
        assert response.status_code == 422
    
    def test_predict_text_missing_input_type_field(self):
        """Test text prediction with missing input_type field"""
        payload = {
            "text": "This is a test message with enough characters."
            # Missing 'input_type' field
        }
        
        response = client.post("/api/predict/text", json=payload)
        
        # Should return 422 validation error
        assert response.status_code == 422
    
    def test_predict_text_sql_injection_attempt(self):
        """Test text prediction rejects SQL injection patterns"""
        payload = {
            "text": "Hello'; DROP TABLE users; --",
            "input_type": "email"
        }
        
        response = client.post("/api/predict/text", json=payload)
        
        # Should return 422 validation error due to SQL injection pattern
        assert response.status_code == 422
    
    def test_predict_text_long_content(self):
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
        if len(long_text) > 200:
            assert data["text"].endswith("...")
    
    def test_predict_text_confidence_threshold(self):
        """Test that uncertain flag is set correctly based on confidence threshold"""
        payload = {
            "text": "This is a test message to check confidence scoring.",
            "input_type": "email"
        }
        
        response = client.post("/api/predict/text", json=payload)
        
        assert response.status_code == 200
        data = response.json()
        
        # If confidence < 0.6, is_uncertain should be True
        if data["confidence_score"] < 0.6:
            assert data["is_uncertain"] is True
        else:
            assert data["is_uncertain"] is False
    
    def test_predict_text_summary_statistics(self):
        """Test that summary statistics are included in response"""
        payload = {
            "text": "Test message for checking summary statistics in response.",
            "input_type": "sms"
        }
        
        response = client.post("/api/predict/text", json=payload)
        
        assert response.status_code == 200
        data = response.json()
        
        # Check summary statistics structure
        stats = data["summary_statistics"]
        assert "total_count" in stats
        assert "fraud_count" in stats
        assert "legitimate_count" in stats
        assert "fraud_percentage" in stats
        assert stats["total_count"] == 1  # Single prediction


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
