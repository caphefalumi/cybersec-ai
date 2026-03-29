"""
Prediction Service for Cybersecurity AI Web Application

This module implements the prediction service that orchestrates model selection,
prediction execution, and postprocessing for fraud detection, phishing detection,
and malware detection.

Requirements: 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 8.9, 8.10, 9.6, 9.7, 9.8, 9.9
"""

import logging
import hashlib
import json
import time
from typing import Dict, List, Any, Optional, Tuple
import numpy as np
import pandas as pd

from .model_loader import get_model_loader
from .preprocessing import (
    preprocess_csv_batch,
    extract_url_features,
    preprocess_text,
    vectorize_text
)

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class PredictionCache:
    """
    In-memory cache for prediction results with TTL support.
    
    Stores prediction results keyed by input hash with 1-hour expiration.
    Requirements: 8.10
    """
    
    def __init__(self, ttl_seconds: int = 3600):
        """
        Initialize prediction cache.
        
        Args:
            ttl_seconds: Time-to-live for cache entries in seconds (default: 3600 = 1 hour)
        """
        self._cache: Dict[str, Tuple[Any, float]] = {}
        self.ttl_seconds = ttl_seconds
        logger.info(f"Initialized PredictionCache with TTL={ttl_seconds}s")
    
    def _generate_cache_key(self, input_data: Any, model_type: str) -> str:
        """
        Generate cache key from input data hash.
        
        Args:
            input_data: Input data (DataFrame, string, dict)
            model_type: Model type identifier
        
        Returns:
            SHA256 hash string as cache key
        
        Requirements: 8.10
        """
        # Convert input to string representation for hashing
        if isinstance(input_data, pd.DataFrame):
            # For DataFrames, use CSV representation
            data_str = input_data.to_csv(index=False)
        elif isinstance(input_data, dict):
            # For dicts, use JSON representation
            data_str = json.dumps(input_data, sort_keys=True)
        else:
            # For strings and other types
            data_str = str(input_data)
        
        # Combine data and model type for unique key
        combined = f"{model_type}:{data_str}"
        
        # Generate SHA256 hash
        cache_key = hashlib.sha256(combined.encode('utf-8')).hexdigest()
        return cache_key
    
    def get(self, input_data: Any, model_type: str) -> Optional[Dict[str, Any]]:
        """
        Retrieve cached prediction result if available and not expired.
        
        Args:
            input_data: Input data to look up
            model_type: Model type identifier
        
        Returns:
            Cached prediction result or None if not found/expired
        
        Requirements: 8.10
        """
        cache_key = self._generate_cache_key(input_data, model_type)
        
        if cache_key in self._cache:
            result, timestamp = self._cache[cache_key]
            current_time = time.time()
            
            # Check if cache entry has expired
            if current_time - timestamp < self.ttl_seconds:
                logger.info(f"Cache HIT for key: {cache_key[:16]}...")
                return result
            else:
                # Remove expired entry
                logger.info(f"Cache EXPIRED for key: {cache_key[:16]}...")
                del self._cache[cache_key]
        
        logger.info(f"Cache MISS for key: {cache_key[:16]}...")
        return None
    
    def set(self, input_data: Any, model_type: str, result: Dict[str, Any]) -> None:
        """
        Store prediction result in cache with current timestamp.
        
        Args:
            input_data: Input data used for prediction
            model_type: Model type identifier
            result: Prediction result to cache
        
        Requirements: 8.10
        """
        cache_key = self._generate_cache_key(input_data, model_type)
        current_time = time.time()
        self._cache[cache_key] = (result, current_time)
        logger.info(f"Cache SET for key: {cache_key[:16]}... (size: {len(self._cache)} entries)")
    
    def clear(self) -> None:
        """Clear all cache entries."""
        self._cache.clear()
        logger.info("Cache cleared")
    
    def cleanup_expired(self) -> int:
        """
        Remove all expired cache entries.
        
        Returns:
            Number of entries removed
        """
        current_time = time.time()
        expired_keys = [
            key for key, (_, timestamp) in self._cache.items()
            if current_time - timestamp >= self.ttl_seconds
        ]
        
        for key in expired_keys:
            del self._cache[key]
        
        if expired_keys:
            logger.info(f"Cleaned up {len(expired_keys)} expired cache entries")
        
        return len(expired_keys)


class PredictionService:
    """
    Service for executing predictions using loaded AI models.
    
    Handles:
    - Model selection based on input type
    - Prediction execution for CSV, URL, and text inputs
    - Postprocessing: label conversion, confidence scores, uncertainty flagging
    - Summary statistics calculation
    """
    
    def __init__(self):
        """Initialize prediction service with model loader and cache."""
        self.model_loader = get_model_loader()
        self.confidence_threshold = 0.6  # Threshold for uncertain predictions
        self.cache = PredictionCache(ttl_seconds=3600)  # 1-hour TTL
        logger.info("PredictionService initialized with caching enabled")
    
    def predict_csv(
        self,
        df: pd.DataFrame,
        model_type: str = "random_forest"
    ) -> Dict[str, Any]:
        """
        Execute predictions on CSV data using Random Forest or XGBoost.
        
        Args:
            df: Input DataFrame with transaction or fraud data
            model_type: Model to use ("random_forest" or "xgboost")
        
        Returns:
            Dictionary containing predictions, confidence scores, and summary statistics
        
        Requirements: 8.4, 8.5, 8.10, 9.6, 9.7, 9.8, 9.9
        """
        logger.info(f"Starting CSV prediction with model_type={model_type}")
        
        # Check cache first
        cache_key_data = {"data": df.to_dict(), "model_type": model_type}
        cached_result = self.cache.get(cache_key_data, f"csv_{model_type}")
        if cached_result is not None:
            logger.info("Returning cached CSV prediction result")
            return cached_result
        
        # Preprocess data
        df_processed, metadata = preprocess_csv_batch(df, model_type='fraud_detection')
        
        # Select model based on type
        if model_type == "xgboost":
            model_name = "random_forest_fraud"  # XGBoost bundle
        else:
            model_name = "random_forest_credit"  # Random Forest
        
        try:
            model = self.model_loader.get_model(model_name)
        except KeyError as e:
            logger.error(f"Model not found: {model_name}")
            raise ValueError(f"Model '{model_name}' not available") from e
        
        # Execute prediction
        predictions = model.predict(df_processed)
        
        # Get probability scores if available
        if hasattr(model, 'predict_proba'):
            probabilities = model.predict_proba(df_processed)
            # For binary classification, take probability of positive class
            confidence_scores = probabilities[:, 1] if probabilities.shape[1] > 1 else probabilities[:, 0]
        else:
            # If no probability available, use binary predictions as confidence
            confidence_scores = predictions.astype(float)
        
        # Postprocess results
        results = self._postprocess_predictions(
            predictions=predictions,
            confidence_scores=confidence_scores,
            input_type="csv",
            original_data=df
        )
        
        # Add preprocessing metadata
        results['preprocessing_metadata'] = metadata
        
        # Store in cache
        self.cache.set(cache_key_data, f"csv_{model_type}", results)
        
        logger.info(f"CSV prediction complete: {len(predictions)} rows processed")
        return results
    
    def predict_url(self, url: str) -> Dict[str, Any]:
        """
        Execute prediction on URL using Random Forest for phishing detection.
        
        Args:
            url: URL string to analyze
        
        Returns:
            Dictionary containing prediction, confidence score, and risk indicators
        
        Requirements: 8.4, 8.5, 8.10, 9.6, 9.7, 9.8
        """
        logger.info(f"Starting URL prediction for: {url}")
        
        # Check cache first
        cached_result = self.cache.get(url, "url_phishing")
        if cached_result is not None:
            logger.info("Returning cached URL prediction result")
            return cached_result
        
        # Extract URL features
        features = extract_url_features(url)
        
        # Convert features to DataFrame for model input
        feature_df = pd.DataFrame([features])
        
        # Get Random Forest phishing model
        try:
            model = self.model_loader.get_model("random_forest_phishing")
        except KeyError as e:
            logger.error("Phishing model not found")
            raise ValueError("Phishing detection model not available") from e
        
        # Execute prediction
        prediction = model.predict(feature_df)[0]
        
        # Get confidence score
        if hasattr(model, 'predict_proba'):
            probabilities = model.predict_proba(feature_df)
            confidence_score = probabilities[0, 1] if probabilities.shape[1] > 1 else probabilities[0, 0]
        else:
            confidence_score = float(prediction)
        
        # Postprocess results
        results = self._postprocess_predictions(
            predictions=np.array([prediction]),
            confidence_scores=np.array([confidence_score]),
            input_type="url",
            original_data={"url": url, "features": features}
        )
        
        # Store in cache
        self.cache.set(url, "url_phishing", results)
        
        logger.info(f"URL prediction complete: {results['labels'][0]}")
        return results
    
    def predict_text(
        self,
        text: str,
        text_type: str = "email",
        use_tfidf: bool = True
    ) -> Dict[str, Any]:
        """
        Execute prediction on text using Logistic Regression (TF-IDF) or DistilBERT.
        
        Args:
            text: Text content (email or SMS)
            text_type: Type of text ("email" or "sms")
            use_tfidf: Use TF-IDF + Logistic Regression (True) or DistilBERT (False)
        
        Returns:
            Dictionary containing prediction, confidence score, and suspicious keywords
        
        Requirements: 8.4, 8.6, 8.10, 9.6, 9.7, 9.8
        """
        logger.info(f"Starting text prediction for {text_type} (use_tfidf={use_tfidf})")
        
        # Check cache first
        cache_key_data = {"text": text, "text_type": text_type, "use_tfidf": use_tfidf}
        cached_result = self.cache.get(cache_key_data, "text_phishing")
        if cached_result is not None:
            logger.info("Returning cached text prediction result")
            return cached_result
        
        # Preprocess text
        processed_text = preprocess_text(text)
        
        if use_tfidf:
            # Use TF-IDF vectorization with pre-trained vectorizer
            try:
                vectorizer = self.model_loader.get_model("tfidf_vectorizer")
                model = self.model_loader.get_model("random_forest_phishing")
            except KeyError as e:
                logger.error("TF-IDF model or vectorizer not found")
                raise ValueError("Text classification model not available") from e
            
            # Vectorize text
            features, _ = vectorize_text([processed_text], vectorizer=vectorizer, fit=False)
            
            # Execute prediction
            prediction = model.predict(features)[0]
            
            # Get confidence score
            if hasattr(model, 'predict_proba'):
                probabilities = model.predict_proba(features)
                confidence_score = probabilities[0, 1] if probabilities.shape[1] > 1 else probabilities[0, 0]
            else:
                confidence_score = float(prediction)
        else:
            # DistilBERT implementation would go here
            # For now, raise NotImplementedError
            raise NotImplementedError("DistilBERT prediction not yet implemented")
        
        # Postprocess results
        results = self._postprocess_predictions(
            predictions=np.array([prediction]),
            confidence_scores=np.array([confidence_score]),
            input_type="text",
            original_data={"text": text, "processed_text": processed_text, "text_type": text_type}
        )
        
        # Add suspicious keywords (simple implementation based on common phishing terms)
        results['suspicious_keywords'] = self._extract_suspicious_keywords(processed_text)
        
        # Store in cache
        self.cache.set(cache_key_data, "text_phishing", results)
        
        logger.info(f"Text prediction complete: {results['labels'][0]}")
        return results
    
    def _postprocess_predictions(
        self,
        predictions: np.ndarray,
        confidence_scores: np.ndarray,
        input_type: str,
        original_data: Any
    ) -> Dict[str, Any]:
        """
        Postprocess predictions to human-readable format with statistics.
        
        Args:
            predictions: Raw model predictions (0/1)
            confidence_scores: Confidence scores (0-1)
            input_type: Type of input ("csv", "url", "text")
            original_data: Original input data for reference
        
        Returns:
            Dictionary with labels, confidence scores, uncertainty flags, and summary stats
        
        Requirements: 9.6, 9.7, 9.8, 9.9
        """
        # Convert predictions to human-readable labels
        labels = self._convert_to_labels(predictions, input_type)
        
        # Flag uncertain predictions (confidence < 0.6)
        uncertain_flags = confidence_scores < self.confidence_threshold
        
        # Calculate summary statistics
        fraud_count = int(np.sum(predictions == 1))
        total_count = len(predictions)
        fraud_percentage = (fraud_count / total_count * 100) if total_count > 0 else 0.0
        
        # Identify top 10 highest risk items
        top_risk_indices = np.argsort(confidence_scores)[-10:][::-1]
        top_risk_items = []
        
        for idx in top_risk_indices:
            if idx < len(predictions):
                top_risk_items.append({
                    'index': int(idx),
                    'prediction': int(predictions[idx]),
                    'label': labels[idx],
                    'confidence': float(confidence_scores[idx]),
                    'is_uncertain': bool(uncertain_flags[idx])
                })
        
        # Build result dictionary
        results = {
            'predictions': predictions.tolist(),
            'labels': labels,
            'confidence_scores': confidence_scores.tolist(),
            'uncertain_flags': uncertain_flags.tolist(),
            'summary_statistics': {
                'total_count': total_count,
                'fraud_count': fraud_count,
                'legitimate_count': total_count - fraud_count,
                'fraud_percentage': round(fraud_percentage, 2),
                'uncertain_count': int(np.sum(uncertain_flags)),
                'average_confidence': round(float(np.mean(confidence_scores)), 3)
            },
            'top_risk_items': top_risk_items,
            'input_type': input_type
        }
        
        return results
    
    def _convert_to_labels(self, predictions: np.ndarray, input_type: str) -> List[str]:
        """
        Convert binary predictions to human-readable labels.
        
        Args:
            predictions: Binary predictions (0/1)
            input_type: Type of input to determine label format
        
        Returns:
            List of human-readable labels
        
        Requirements: 9.6
        """
        if input_type == "csv":
            # For fraud detection
            label_map = {0: "Legitimate", 1: "Fraud"}
        elif input_type == "url":
            # For phishing URL detection
            label_map = {0: "Safe", 1: "Phishing"}
        elif input_type == "text":
            # For phishing text detection
            label_map = {0: "Legitimate", 1: "Phishing"}
        else:
            # Default
            label_map = {0: "Negative", 1: "Positive"}
        
        return [label_map.get(int(pred), "Unknown") for pred in predictions]
    
    def _extract_suspicious_keywords(self, text: str) -> List[str]:
        """
        Extract suspicious keywords from text that may indicate phishing.
        
        Args:
            text: Preprocessed text
        
        Returns:
            List of suspicious keywords found
        
        Requirements: 9.8
        """
        # Common phishing keywords
        phishing_keywords = [
            'urgent', 'verify', 'account', 'suspended', 'click', 'confirm',
            'password', 'update', 'security', 'alert', 'winner', 'prize',
            'claim', 'expire', 'immediately', 'action required', 'bank',
            'credit card', 'social security', 'tax', 'refund', 'invoice'
        ]
        
        text_lower = text.lower()
        found_keywords = []
        
        for keyword in phishing_keywords:
            if keyword in text_lower:
                found_keywords.append(keyword)
        
        return found_keywords


# Global service instance
_prediction_service: Optional[PredictionService] = None


def get_prediction_service() -> PredictionService:
    """
    Get the global PredictionService instance.
    
    Returns:
        PredictionService singleton instance
    """
    global _prediction_service
    if _prediction_service is None:
        _prediction_service = PredictionService()
    return _prediction_service
