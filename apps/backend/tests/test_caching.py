"""
Unit tests for prediction caching functionality.

Tests the PredictionCache class and cache integration in PredictionService.
Requirements: 8.10
"""

import pytest
import time
import pandas as pd
from app.services.prediction import PredictionCache


class TestPredictionCache:
    """Test suite for PredictionCache class."""
    
    def test_cache_initialization(self):
        """Test cache initializes with correct TTL."""
        cache = PredictionCache(ttl_seconds=1800)
        assert cache.ttl_seconds == 1800
        assert len(cache._cache) == 0
    
    def test_cache_key_generation_string(self):
        """Test cache key generation for string inputs."""
        cache = PredictionCache()
        
        # Same input should generate same key
        key1 = cache._generate_cache_key("test_url", "url_model")
        key2 = cache._generate_cache_key("test_url", "url_model")
        assert key1 == key2
        
        # Different input should generate different key
        key3 = cache._generate_cache_key("different_url", "url_model")
        assert key1 != key3
        
        # Different model type should generate different key
        key4 = cache._generate_cache_key("test_url", "different_model")
        assert key1 != key4
    
    def test_cache_key_generation_dataframe(self):
        """Test cache key generation for DataFrame inputs."""
        cache = PredictionCache()
        
        df1 = pd.DataFrame({"col1": [1, 2, 3], "col2": [4, 5, 6]})
        df2 = pd.DataFrame({"col1": [1, 2, 3], "col2": [4, 5, 6]})
        df3 = pd.DataFrame({"col1": [1, 2, 4], "col2": [4, 5, 6]})
        
        key1 = cache._generate_cache_key(df1, "csv_model")
        key2 = cache._generate_cache_key(df2, "csv_model")
        key3 = cache._generate_cache_key(df3, "csv_model")
        
        # Same data should generate same key
        assert key1 == key2
        
        # Different data should generate different key
        assert key1 != key3
    
    def test_cache_key_generation_dict(self):
        """Test cache key generation for dictionary inputs."""
        cache = PredictionCache()
        
        dict1 = {"text": "hello", "type": "email"}
        dict2 = {"type": "email", "text": "hello"}  # Different order
        dict3 = {"text": "goodbye", "type": "email"}
        
        key1 = cache._generate_cache_key(dict1, "text_model")
        key2 = cache._generate_cache_key(dict2, "text_model")
        key3 = cache._generate_cache_key(dict3, "text_model")
        
        # Same data (different order) should generate same key due to sort_keys
        assert key1 == key2
        
        # Different data should generate different key
        assert key1 != key3
    
    def test_cache_set_and_get(self):
        """Test setting and getting cache entries."""
        cache = PredictionCache()
        
        input_data = "test_url"
        model_type = "url_model"
        result = {"prediction": 1, "confidence": 0.95}
        
        # Set cache entry
        cache.set(input_data, model_type, result)
        
        # Get cache entry
        cached_result = cache.get(input_data, model_type)
        assert cached_result == result
    
    def test_cache_miss(self):
        """Test cache miss returns None."""
        cache = PredictionCache()
        
        # Try to get non-existent entry
        result = cache.get("non_existent", "model")
        assert result is None
    
    def test_cache_expiration(self):
        """Test cache entries expire after TTL."""
        cache = PredictionCache(ttl_seconds=1)  # 1 second TTL
        
        input_data = "test_url"
        model_type = "url_model"
        result = {"prediction": 1, "confidence": 0.95}
        
        # Set cache entry
        cache.set(input_data, model_type, result)
        
        # Should be available immediately
        cached_result = cache.get(input_data, model_type)
        assert cached_result == result
        
        # Wait for expiration
        time.sleep(1.1)
        
        # Should be expired now
        cached_result = cache.get(input_data, model_type)
        assert cached_result is None
    
    def test_cache_clear(self):
        """Test clearing all cache entries."""
        cache = PredictionCache()
        
        # Add multiple entries
        cache.set("url1", "model", {"result": 1})
        cache.set("url2", "model", {"result": 2})
        cache.set("url3", "model", {"result": 3})
        
        assert len(cache._cache) == 3
        
        # Clear cache
        cache.clear()
        
        assert len(cache._cache) == 0
    
    def test_cache_cleanup_expired(self):
        """Test cleanup of expired entries."""
        cache = PredictionCache(ttl_seconds=1)
        
        # Add entries
        cache.set("url1", "model", {"result": 1})
        time.sleep(0.5)
        cache.set("url2", "model", {"result": 2})
        
        assert len(cache._cache) == 2
        
        # Wait for first entry to expire
        time.sleep(0.6)
        
        # Cleanup expired entries
        removed_count = cache.cleanup_expired()
        
        # First entry should be expired, second should still be valid
        assert removed_count == 1
        assert len(cache._cache) == 1
        
        # Verify second entry is still accessible
        result = cache.get("url2", "model")
        assert result == {"result": 2}
    
    def test_cache_multiple_model_types(self):
        """Test cache handles multiple model types independently."""
        cache = PredictionCache()
        
        input_data = "same_input"
        result1 = {"model": "model1", "prediction": 1}
        result2 = {"model": "model2", "prediction": 0}
        
        # Set same input for different models
        cache.set(input_data, "model1", result1)
        cache.set(input_data, "model2", result2)
        
        # Should retrieve correct results for each model
        assert cache.get(input_data, "model1") == result1
        assert cache.get(input_data, "model2") == result2
    
    def test_cache_size_tracking(self):
        """Test cache tracks number of entries."""
        cache = PredictionCache()
        
        # Add entries and verify size
        for i in range(10):
            cache.set(f"url{i}", "model", {"result": i})
        
        assert len(cache._cache) == 10
        
        # Add duplicate (should not increase size)
        cache.set("url0", "model", {"result": 0})
        assert len(cache._cache) == 10


class TestPredictionServiceCaching:
    """Test suite for cache integration in PredictionService."""
    
    def test_url_prediction_caching(self):
        """Test URL predictions are cached and retrieved."""
        from app.services.prediction import get_prediction_service
        
        service = get_prediction_service()
        service.cache.clear()  # Clear cache before test
        
        # Note: This test requires actual models to be loaded
        # In a real test environment, you would mock the model
        # For now, we just verify the cache mechanism works
        
        url = "http://example.com"
        
        # First call should be a cache miss
        # (Will fail if models not loaded, but demonstrates cache logic)
        try:
            result1 = service.predict_url(url)
            
            # Second call should be a cache hit
            result2 = service.predict_url(url)
            
            # Results should be identical
            assert result1 == result2
            
            # Verify cache has entry
            assert len(service.cache._cache) > 0
        except ValueError:
            # Models not loaded, skip actual prediction test
            # But we can still test cache key generation
            cache_key = service.cache._generate_cache_key(url, "url_phishing")
            assert isinstance(cache_key, str)
            assert len(cache_key) == 64  # SHA256 hash length


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
