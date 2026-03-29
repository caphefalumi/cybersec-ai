"""
Unit tests for preprocessing service.

Tests CSV preprocessing, URL feature extraction, and text preprocessing functions.
"""

import pytest
import pandas as pd
import numpy as np
from app.services.preprocessing import (
    preprocess_csv_data,
    extract_url_features,
    preprocess_text,
    create_tfidf_vectorizer,
    vectorize_text,
    preprocess_csv_batch,
    preprocess_text_batch
)


class TestCSVPreprocessing:
    """Tests for CSV data preprocessing functions"""
    
    def test_preprocess_csv_with_missing_values(self):
        """Test CSV preprocessing handles missing values with median imputation"""
        # Create sample DataFrame with missing values
        df = pd.DataFrame({
            'amount': [100.0, 200.0, np.nan, 400.0, 500.0],
            'time': [1.0, 2.0, 3.0, np.nan, 5.0],
            'category': ['A', 'B', 'A', 'C', 'B']
        })
        
        processed_df, metadata = preprocess_csv_data(df)
        
        # Check no missing values remain
        assert processed_df.isnull().sum().sum() == 0
        
        # Check metadata contains imputation info
        assert 'imputed_values' in metadata
        assert 'amount' in metadata['imputed_values']
        assert metadata['imputed_values']['amount']['method'] == 'median'
        assert metadata['imputed_values']['amount']['value'] == 300.0
    
    def test_preprocess_csv_categorical_encoding(self):
        """Test CSV preprocessing encodes categorical columns"""
        df = pd.DataFrame({
            'value': [10, 20, 30],
            'category': ['A', 'B', 'A']
        })
        
        processed_df, metadata = preprocess_csv_data(df)
        
        # Check categorical column is encoded
        assert processed_df['category'].dtype in [np.int32, np.int64]
        
        # Check metadata contains encoder info
        assert 'encoders' in metadata
        assert 'category' in metadata['encoders']
        assert set(metadata['encoders']['category']['classes']) == {'A', 'B'}
    
    def test_preprocess_csv_standard_scaling(self):
        """Test CSV preprocessing applies StandardScaler normalization"""
        df = pd.DataFrame({
            'value1': [100, 200, 300, 400, 500],
            'value2': [10, 20, 30, 40, 50]
        })
        
        processed_df, metadata = preprocess_csv_data(df)
        
        # Check scaling was applied (mean should be close to 0)
        assert abs(processed_df['value1'].mean()) < 1e-10
        # Standard deviation should be close to 1 (allowing for sample vs population std)
        assert 0.9 < processed_df['value1'].std() < 1.2
        
        # Check metadata contains scaler info
        assert 'scalers' in metadata
        assert 'standard_scaler' in metadata['scalers']
    
    def test_preprocess_csv_with_target_column(self):
        """Test CSV preprocessing excludes target column"""
        df = pd.DataFrame({
            'feature1': [1, 2, 3],
            'feature2': [4, 5, 6],
            'target': [0, 1, 0]
        })
        
        processed_df, metadata = preprocess_csv_data(
            df,
            numerical_columns=['feature1', 'feature2'],
            target_column='target'
        )
        
        # Check target column is not in features_used
        assert 'target' not in metadata['features_used']


class TestURLFeatureExtraction:
    """Tests for URL feature extraction functions"""
    
    def test_extract_url_features_basic(self):
        """Test basic URL feature extraction"""
        url = "https://www.example.com/path?param=value"
        features = extract_url_features(url)
        
        # Check all expected features are present
        assert 'url_length' in features
        assert 'num_dots' in features
        assert 'has_ip_address' in features
        assert 'special_char_count' in features
        assert 'num_subdomains' in features
        assert 'path_length' in features
        assert 'num_query_params' in features
        
        # Check specific values
        assert features['url_length'] == len(url)
        assert features['num_dots'] == 2  # www.example.com
        assert features['has_ip_address'] == 0
        assert features['path_length'] == len('/path')
        assert features['num_query_params'] == 1
    
    def test_extract_url_features_with_ip(self):
        """Test URL feature extraction detects IP addresses"""
        url = "http://192.168.1.1/page"
        features = extract_url_features(url)
        
        assert features['has_ip_address'] == 1
        assert features['num_dots'] == 3  # IP address has 3 dots
    
    def test_extract_url_features_special_chars(self):
        """Test URL feature extraction counts special characters"""
        url = "https://sub-domain.example.com/path_with-special@chars"
        features = extract_url_features(url)
        
        # Should count -, _, @ characters
        assert features['special_char_count'] > 0
    
    def test_extract_url_features_subdomains(self):
        """Test URL feature extraction counts subdomains"""
        url = "https://sub1.sub2.example.com/path"
        features = extract_url_features(url)
        
        # sub1.sub2.example.com has 2 subdomains (sub1, sub2)
        assert features['num_subdomains'] == 2
    
    def test_extract_url_features_invalid_url(self):
        """Test URL feature extraction handles invalid URLs gracefully"""
        url = "not-a-valid-url"
        features = extract_url_features(url)
        
        # Should return default features without crashing
        assert 'url_length' in features
        assert features['url_length'] == len(url)


class TestTextPreprocessing:
    """Tests for text preprocessing functions"""
    
    def test_preprocess_text_lowercase(self):
        """Test text preprocessing converts to lowercase"""
        text = "Hello WORLD This Is A Test"
        processed = preprocess_text(text)
        
        assert processed == processed.lower()
        assert "hello world this is a test" == processed
    
    def test_preprocess_text_remove_urls(self):
        """Test text preprocessing removes URLs"""
        text = "Check this link https://example.com for more info"
        processed = preprocess_text(text)
        
        assert "https://example.com" not in processed
        assert "check this link for more info" == processed
    
    def test_preprocess_text_remove_emails(self):
        """Test text preprocessing removes email addresses"""
        text = "Contact us at support@example.com for help"
        processed = preprocess_text(text)
        
        assert "support@example.com" not in processed
        assert "contact us at for help" == processed
    
    def test_preprocess_text_remove_special_chars(self):
        """Test text preprocessing removes special characters"""
        text = "Hello! How are you? I'm fine, thanks."
        processed = preprocess_text(text)
        
        # Should only contain alphanumeric and spaces
        assert all(c.isalnum() or c.isspace() for c in processed)
        assert "hello how are you i m fine thanks" == processed
    
    def test_preprocess_text_remove_extra_whitespace(self):
        """Test text preprocessing removes extra whitespace"""
        text = "Hello    world   with   extra    spaces"
        processed = preprocess_text(text)
        
        assert "  " not in processed
        assert "hello world with extra spaces" == processed
    
    def test_preprocess_text_combined(self):
        """Test text preprocessing with all features combined"""
        text = "URGENT! Visit https://phishing.com or email hack@evil.com NOW!!!"
        processed = preprocess_text(text)
        
        # Should be lowercase, no URLs, no emails, no special chars
        assert processed.islower()
        assert "https://" not in processed
        assert "@" not in processed
        assert "!" not in processed


class TestTFIDFVectorization:
    """Tests for TF-IDF vectorization functions"""
    
    def test_create_tfidf_vectorizer(self):
        """Test TF-IDF vectorizer creation with default parameters"""
        vectorizer = create_tfidf_vectorizer()
        
        assert vectorizer.max_features == 5000
        assert vectorizer.min_df == 1
        assert vectorizer.max_df == 0.95
        assert vectorizer.ngram_range == (1, 2)
    
    def test_vectorize_text_basic(self):
        """Test basic text vectorization"""
        texts = [
            "this is a test message",
            "another test message here",
            "final test message"
        ]
        
        features, vectorizer = vectorize_text(texts)
        
        # Check output shape
        assert features.shape[0] == len(texts)
        assert features.shape[1] > 0
        
        # Check vectorizer is fitted
        assert hasattr(vectorizer, 'vocabulary_')
    
    def test_vectorize_text_with_existing_vectorizer(self):
        """Test text vectorization with pre-fitted vectorizer"""
        train_texts = [
            "test message one",
            "test message two",
            "another test message",
            "more test data here"
        ]
        test_texts = ["test message three"]
        
        # Fit vectorizer on training data
        _, vectorizer = vectorize_text(train_texts, fit=True)
        
        # Transform test data with fitted vectorizer
        features, _ = vectorize_text(test_texts, vectorizer=vectorizer, fit=False)
        
        assert features.shape[0] == len(test_texts)


class TestBatchProcessing:
    """Tests for batch preprocessing functions"""
    
    def test_preprocess_csv_batch_fraud_detection(self):
        """Test batch CSV preprocessing for fraud detection"""
        df = pd.DataFrame({
            'V1': [1.0, 2.0, 3.0],
            'V2': [4.0, 5.0, 6.0],
            'Amount': [100.0, 200.0, 300.0],
            'Class': [0, 1, 0]
        })
        
        processed_df, metadata = preprocess_csv_batch(df, model_type='fraud_detection')
        
        # Check Class column is excluded from features
        assert 'Class' not in metadata['features_used']
        assert processed_df.shape[0] == 3
    
    def test_preprocess_text_batch(self):
        """Test batch text preprocessing and vectorization"""
        texts = [
            "This is a legitimate message",
            "URGENT! Click here NOW!!!",
            "Another normal message"
        ]
        
        features, vectorizer, preprocessed = preprocess_text_batch(texts)
        
        # Check outputs
        assert features.shape[0] == len(texts)
        assert len(preprocessed) == len(texts)
        assert all(text.islower() for text in preprocessed)
        assert hasattr(vectorizer, 'vocabulary_')


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
