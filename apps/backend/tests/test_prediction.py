"""
Unit tests for prediction service.

Tests cover:
- CSV prediction with Random Forest and XGBoost
- URL prediction with feature extraction
- Text prediction with TF-IDF
- Postprocessing: label conversion, confidence scores, uncertainty flagging
- Summary statistics calculation
"""

import pytest
import numpy as np
import pandas as pd
from unittest.mock import Mock, patch, MagicMock

from app.services.prediction import PredictionService, get_prediction_service


class TestPredictionService:
    """Test suite for PredictionService class."""
    
    @pytest.fixture
    def service(self):
        """Create a PredictionService instance for testing."""
        return PredictionService()
    
    @pytest.fixture
    def mock_model_loader(self):
        """Create a mock model loader."""
        with patch('app.services.prediction.get_model_loader') as mock:
            yield mock
    
    def test_initialization(self, service):
        """Test PredictionService initialization."""
        assert service.confidence_threshold == 0.6
        assert service.model_loader is not None
    
    def test_convert_to_labels_csv(self, service):
        """Test label conversion for CSV fraud detection."""
        predictions = np.array([0, 1, 0, 1])
        labels = service._convert_to_labels(predictions, "csv")
        
        assert labels == ["Legitimate", "Fraud", "Legitimate", "Fraud"]
    
    def test_convert_to_labels_url(self, service):
        """Test label conversion for URL phishing detection."""
        predictions = np.array([0, 1, 0])
        labels = service._convert_to_labels(predictions, "url")
        
        assert labels == ["Safe", "Phishing", "Safe"]
    
    def test_convert_to_labels_text(self, service):
        """Test label conversion for text phishing detection."""
        predictions = np.array([1, 0, 1])
        labels = service._convert_to_labels(predictions, "text")
        
        assert labels == ["Phishing", "Legitimate", "Phishing"]
    
    def test_extract_suspicious_keywords(self, service):
        """Test extraction of suspicious keywords from text."""
        text = "urgent action required verify your account password immediately"
        keywords = service._extract_suspicious_keywords(text)
        
        assert "urgent" in keywords
        assert "verify" in keywords
        assert "account" in keywords
        assert "password" in keywords
        assert "immediately" in keywords
    
    def test_extract_suspicious_keywords_none_found(self, service):
        """Test keyword extraction when no suspicious keywords present."""
        text = "hello this is a normal message"
        keywords = service._extract_suspicious_keywords(text)
        
        assert len(keywords) == 0
    
    def test_postprocess_predictions_basic(self, service):
        """Test basic postprocessing of predictions."""
        predictions = np.array([0, 1, 1, 0, 1])
        confidence_scores = np.array([0.9, 0.8, 0.5, 0.7, 0.95])
        
        results = service._postprocess_predictions(
            predictions=predictions,
            confidence_scores=confidence_scores,
            input_type="csv",
            original_data=None
        )
        
        assert results['summary_statistics']['total_count'] == 5
        assert results['summary_statistics']['fraud_count'] == 3
        assert results['summary_statistics']['legitimate_count'] == 2
        assert results['summary_statistics']['fraud_percentage'] == 60.0
        assert results['summary_statistics']['uncertain_count'] == 1  # confidence 0.5 < 0.6
    
    def test_postprocess_predictions_uncertainty_flagging(self, service):
        """Test uncertainty flagging for low confidence predictions."""
        predictions = np.array([1, 1, 0])
        confidence_scores = np.array([0.95, 0.55, 0.4])
        
        results = service._postprocess_predictions(
            predictions=predictions,
            confidence_scores=confidence_scores,
            input_type="csv",
            original_data=None
        )
        
        uncertain_flags = results['uncertain_flags']
        assert uncertain_flags[0] == False  # 0.95 >= 0.6
        assert uncertain_flags[1] == True   # 0.55 < 0.6
        assert uncertain_flags[2] == True   # 0.4 < 0.6
    
    def test_postprocess_predictions_top_risk_items(self, service):
        """Test identification of top 10 highest risk items."""
        predictions = np.array([1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1])
        confidence_scores = np.array([0.6, 0.3, 0.95, 0.8, 0.2, 0.75, 0.9, 0.1, 0.85, 0.7, 0.4, 0.65])
        
        results = service._postprocess_predictions(
            predictions=predictions,
            confidence_scores=confidence_scores,
            input_type="csv",
            original_data=None
        )
        
        top_risk = results['top_risk_items']
        assert len(top_risk) == 10
        # Highest confidence should be first
        assert top_risk[0]['confidence'] == 0.95
        assert top_risk[0]['index'] == 2
    
    @patch('app.services.prediction.preprocess_csv_batch')
    def test_predict_csv_random_forest(self, mock_preprocess, service, mock_model_loader):
        """Test CSV prediction with Random Forest model."""
        # Setup mock data
        df = pd.DataFrame({
            'feature1': [1, 2, 3],
            'feature2': [4, 5, 6]
        })
        
        df_processed = pd.DataFrame({
            'feature1': [0.1, 0.2, 0.3],
            'feature2': [0.4, 0.5, 0.6]
        })
        
        metadata = {'scalers': {}, 'encoders': {}}
        mock_preprocess.return_value = (df_processed, metadata)
        
        # Setup mock model
        mock_model = Mock()
        mock_model.predict.return_value = np.array([0, 1, 0])
        mock_model.predict_proba.return_value = np.array([[0.9, 0.1], [0.3, 0.7], [0.8, 0.2]])
        
        mock_loader_instance = Mock()
        mock_loader_instance.get_model.return_value = mock_model
        mock_model_loader.return_value = mock_loader_instance
        service.model_loader = mock_loader_instance
        
        # Execute prediction
        results = service.predict_csv(df, model_type="random_forest")
        
        # Verify results
        assert results['summary_statistics']['total_count'] == 3
        assert results['summary_statistics']['fraud_count'] == 1
        assert len(results['predictions']) == 3
        assert len(results['confidence_scores']) == 3
        assert 'preprocessing_metadata' in results
    
    @patch('app.services.prediction.extract_url_features')
    def test_predict_url(self, mock_extract_features, service, mock_model_loader):
        """Test URL prediction for phishing detection."""
        # Setup mock features
        mock_features = {
            'url_length': 50,
            'num_dots': 3,
            'has_ip_address': 0,
            'special_char_count': 5
        }
        mock_extract_features.return_value = mock_features
        
        # Setup mock model
        mock_model = Mock()
        mock_model.predict.return_value = np.array([1])
        mock_model.predict_proba.return_value = np.array([[0.2, 0.8]])
        
        mock_loader_instance = Mock()
        mock_loader_instance.get_model.return_value = mock_model
        mock_model_loader.return_value = mock_loader_instance
        service.model_loader = mock_loader_instance
        
        # Execute prediction
        url = "http://suspicious-site.com/phishing"
        results = service.predict_url(url)
        
        # Verify results
        assert results['labels'][0] == "Phishing"
        assert results['confidence_scores'][0] == 0.8
        assert results['input_type'] == "url"
    
    @patch('app.services.prediction.preprocess_text')
    @patch('app.services.prediction.vectorize_text')
    def test_predict_text_tfidf(self, mock_vectorize, mock_preprocess, service, mock_model_loader):
        """Test text prediction with TF-IDF vectorization."""
        # Setup mocks
        mock_preprocess.return_value = "urgent verify your account"
        mock_vectorize.return_value = (np.array([[0.1, 0.2, 0.3, 0.4]]), Mock())
        
        # Setup mock model and vectorizer
        mock_model = Mock()
        mock_model.predict.return_value = np.array([1])
        mock_model.predict_proba.return_value = np.array([[0.15, 0.85]])
        
        mock_vectorizer = Mock()
        
        mock_loader_instance = Mock()
        mock_loader_instance.get_model.side_effect = lambda name: mock_vectorizer if name == "tfidf_vectorizer" else mock_model
        mock_model_loader.return_value = mock_loader_instance
        service.model_loader = mock_loader_instance
        
        # Execute prediction
        text = "URGENT: Verify your account immediately!"
        results = service.predict_text(text, text_type="email", use_tfidf=True)
        
        # Verify results
        assert results['labels'][0] == "Phishing"
        assert results['confidence_scores'][0] == 0.85
        assert 'suspicious_keywords' in results
        assert results['input_type'] == "text"
    
    def test_predict_text_distilbert_not_implemented(self, service):
        """Test that DistilBERT prediction raises NotImplementedError."""
        with pytest.raises(NotImplementedError):
            service.predict_text("test text", use_tfidf=False)
    
    def test_predict_csv_model_not_found(self, service, mock_model_loader):
        """Test error handling when model is not found."""
        df = pd.DataFrame({'feature1': [1, 2, 3]})
        
        mock_loader_instance = Mock()
        mock_loader_instance.get_model.side_effect = KeyError("Model not found")
        mock_model_loader.return_value = mock_loader_instance
        service.model_loader = mock_loader_instance
        
        with pytest.raises(ValueError, match="not available"):
            service.predict_csv(df)
    
    def test_get_prediction_service_singleton(self):
        """Test that get_prediction_service returns singleton instance."""
        service1 = get_prediction_service()
        service2 = get_prediction_service()
        
        assert service1 is service2


class TestPredictionServiceIntegration:
    """Integration tests requiring actual models (if available)."""
    
    def test_summary_statistics_calculation(self):
        """Test summary statistics calculation with various scenarios."""
        service = PredictionService()
        
        # Test with all fraud
        predictions = np.array([1, 1, 1, 1])
        confidence_scores = np.array([0.9, 0.8, 0.7, 0.95])
        
        results = service._postprocess_predictions(
            predictions=predictions,
            confidence_scores=confidence_scores,
            input_type="csv",
            original_data=None
        )
        
        assert results['summary_statistics']['fraud_percentage'] == 100.0
        assert results['summary_statistics']['legitimate_count'] == 0
    
    def test_summary_statistics_empty(self):
        """Test summary statistics with empty predictions."""
        service = PredictionService()
        
        predictions = np.array([])
        confidence_scores = np.array([])
        
        results = service._postprocess_predictions(
            predictions=predictions,
            confidence_scores=confidence_scores,
            input_type="csv",
            original_data=None
        )
        
        assert results['summary_statistics']['total_count'] == 0
        assert results['summary_statistics']['fraud_percentage'] == 0.0
