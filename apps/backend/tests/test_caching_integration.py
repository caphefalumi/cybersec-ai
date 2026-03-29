"""
Integration tests for prediction caching with actual prediction flow.

Tests cache behavior in realistic scenarios with mocked models.
Requirements: 8.10
"""

import pytest
import time
import pandas as pd
from unittest.mock import Mock, patch
from app.services.prediction import PredictionService


class TestCachingIntegration:
    """Integration tests for caching in prediction workflows."""
    
    @patch('app.services.prediction.get_model_loader')
    def test_csv_prediction_caching_flow(self, mock_loader):
        """Test complete CSV prediction flow with caching."""
        import numpy as np
        
        # Setup mock model
        mock_model = Mock()
        mock_model.predict.return_value = np.array([0, 1, 0])
        mock_model.predict_proba.return_value = np.array([[0.9, 0.1], [0.2, 0.8], [0.7, 0.3]])
        
        mock_loader_instance = Mock()
        mock_loader_instance.get_model.return_value = mock_model
        mock_loader.return_value = mock_loader_instance
        
        # Create service
        service = PredictionService()
        service.cache.clear()
        
        # Create test DataFrame
        df = pd.DataFrame({
            'feature1': [1.0, 2.0, 3.0],
            'feature2': [4.0, 5.0, 6.0]
        })
        
        # First prediction - should call model
        result1 = service.predict_csv(df, model_type="random_forest")
        assert mock_model.predict.call_count == 1
        assert len(result1['predictions']) == 3
        assert result1['predictions'] == [0, 1, 0]
        
        # Second prediction with same data - should use cache
        result2 = service.predict_csv(df, model_type="random_forest")
        assert mock_model.predict.call_count == 1  # Still 1, not called again
        assert result1 == result2
        
        # Third prediction with different data - should call model again
        df_different = pd.DataFrame({
            'feature1': [10.0, 20.0, 30.0],
            'feature2': [40.0, 50.0, 60.0]
        })
        result3 = service.predict_csv(df_different, model_type="random_forest")
        assert mock_model.predict.call_count == 2  # Called again
    
    @patch('app.services.prediction.get_model_loader')
    def test_url_prediction_caching_flow(self, mock_loader):
        """Test complete URL prediction flow with caching."""
        import numpy as np
        
        # Setup mock model
        mock_model = Mock()
        mock_model.predict.return_value = np.array([1])
        mock_model.predict_proba.return_value = np.array([[0.1, 0.9]])
        
        mock_loader_instance = Mock()
        mock_loader_instance.get_model.return_value = mock_model
        mock_loader.return_value = mock_loader_instance
        
        # Create service
        service = PredictionService()
        service.cache.clear()
        
        url = "http://phishing-site.com"
        
        # First prediction - should call model
        result1 = service.predict_url(url)
        assert mock_model.predict.call_count == 1
        assert result1['labels'][0] == "Phishing"
        
        # Second prediction with same URL - should use cache
        result2 = service.predict_url(url)
        assert mock_model.predict.call_count == 1  # Still 1
        assert result1 == result2
        
        # Third prediction with different URL - should call model again
        result3 = service.predict_url("http://different-site.com")
        assert mock_model.predict.call_count == 2
    
    @patch('app.services.prediction.get_model_loader')
    def test_text_prediction_caching_flow(self, mock_loader):
        """Test complete text prediction flow with caching."""
        import numpy as np
        from scipy.sparse import csr_matrix
        
        # Setup mock model and vectorizer
        mock_vectorizer = Mock()
        # Return sparse matrix like real TF-IDF
        mock_vectorizer.transform.return_value = csr_matrix([[0.1, 0.2, 0.3]])
        
        mock_model = Mock()
        mock_model.predict.return_value = np.array([1])
        mock_model.predict_proba.return_value = np.array([[0.2, 0.8]])
        
        mock_loader_instance = Mock()
        mock_loader_instance.get_model.side_effect = lambda name: {
            'tfidf_vectorizer': mock_vectorizer,
            'random_forest_phishing': mock_model
        }[name]
        mock_loader.return_value = mock_loader_instance
        
        # Create service
        service = PredictionService()
        service.cache.clear()
        
        text = "URGENT: Verify your account now!"
        
        # First prediction - should call model
        result1 = service.predict_text(text, text_type="email")
        assert mock_model.predict.call_count == 1
        assert result1['labels'][0] == "Phishing"
        
        # Second prediction with same text - should use cache
        result2 = service.predict_text(text, text_type="email")
        assert mock_model.predict.call_count == 1  # Still 1
        assert result1 == result2
        
        # Third prediction with different text - should call model again
        result3 = service.predict_text("Different message", text_type="email")
        assert mock_model.predict.call_count == 2
    
    @patch('app.services.prediction.get_model_loader')
    def test_cache_expiration_integration(self, mock_loader):
        """Test cache expiration in realistic scenario."""
        import numpy as np
        
        # Setup mock model
        mock_model = Mock()
        mock_model.predict.return_value = np.array([1])
        mock_model.predict_proba.return_value = np.array([[0.1, 0.9]])
        
        mock_loader_instance = Mock()
        mock_loader_instance.get_model.return_value = mock_model
        mock_loader.return_value = mock_loader_instance
        
        # Create service with short TTL
        service = PredictionService()
        service.cache.ttl_seconds = 1  # 1 second for testing
        service.cache.clear()
        
        url = "http://test.com"
        
        # First prediction
        result1 = service.predict_url(url)
        assert mock_model.predict.call_count == 1
        
        # Immediate second prediction - cache hit
        result2 = service.predict_url(url)
        assert mock_model.predict.call_count == 1
        
        # Wait for expiration
        time.sleep(1.1)
        
        # Third prediction after expiration - cache miss
        result3 = service.predict_url(url)
        assert mock_model.predict.call_count == 2
    
    @patch('app.services.prediction.get_model_loader')
    def test_cache_different_model_types(self, mock_loader):
        """Test cache handles different model types correctly."""
        import numpy as np
        
        # Setup mock model
        mock_model = Mock()
        mock_model.predict.return_value = np.array([0, 1])
        mock_model.predict_proba.return_value = np.array([[0.9, 0.1], [0.2, 0.8]])
        
        mock_loader_instance = Mock()
        mock_loader_instance.get_model.return_value = mock_model
        mock_loader.return_value = mock_loader_instance
        
        # Create service
        service = PredictionService()
        service.cache.clear()
        
        # Same DataFrame, different model types
        df = pd.DataFrame({'feature1': [1.0, 2.0], 'feature2': [3.0, 4.0]})
        
        # Predict with random_forest
        result1 = service.predict_csv(df, model_type="random_forest")
        assert mock_model.predict.call_count == 1
        
        # Predict with xgboost (different model type)
        result2 = service.predict_csv(df, model_type="xgboost")
        assert mock_model.predict.call_count == 2  # Should call model again
        
        # Predict with random_forest again - should use cache
        result3 = service.predict_csv(df, model_type="random_forest")
        assert mock_model.predict.call_count == 2  # Still 2
        assert result1 == result3
    
    @patch('app.services.prediction.get_model_loader')
    def test_cache_performance_improvement(self, mock_loader):
        """Test cache provides performance improvement."""
        import numpy as np
        
        # Setup mock model with artificial delay
        mock_model = Mock()
        
        def slow_predict(data):
            time.sleep(0.1)  # Simulate model inference time
            return np.array([1])
        
        mock_model.predict.side_effect = slow_predict
        mock_model.predict_proba.return_value = np.array([[0.1, 0.9]])
        
        mock_loader_instance = Mock()
        mock_loader_instance.get_model.return_value = mock_model
        mock_loader.return_value = mock_loader_instance
        
        # Create service
        service = PredictionService()
        service.cache.clear()
        
        url = "http://test.com"
        
        # First prediction - slow (cache miss)
        start1 = time.time()
        result1 = service.predict_url(url)
        elapsed1 = time.time() - start1
        
        # Second prediction - fast (cache hit)
        start2 = time.time()
        result2 = service.predict_url(url)
        elapsed2 = time.time() - start2
        
        # Cache hit should be significantly faster
        assert elapsed2 < elapsed1 / 10  # At least 10x faster
        assert result1 == result2


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
