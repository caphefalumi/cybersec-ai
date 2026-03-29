"""
AI Model Loading Service

This module implements a singleton pattern for loading and managing AI models
used for fraud detection, phishing detection, and malware detection.

Models:
- Random Forest: Credit card fraud detection, phishing URL detection
- XGBoost: Credit card fraud detection with class imbalance handling
- Logistic Regression: Baseline model with TF-IDF features
- DistilBERT: Text-based phishing detection (email, SMS, URL text)
"""

import logging
import os
from pathlib import Path
from typing import Any, Dict, Optional
import joblib

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class ModelLoader:
    """
    Singleton class for loading and managing AI models.
    
    This class ensures models are loaded only once at startup and provides
    access to all loaded models throughout the application lifecycle.
    """
    
    _instance: Optional['ModelLoader'] = None
    _models: Dict[str, Any] = {}
    _initialized: bool = False
    
    def __new__(cls) -> 'ModelLoader':
        """Implement singleton pattern."""
        if cls._instance is None:
            cls._instance = super().__new__(cls)
        return cls._instance
    
    def __init__(self):
        """Initialize the model loader (only runs once due to singleton)."""
        if not self._initialized:
            self._initialized = True
            logger.info("Initializing ModelLoader singleton instance")
    
    def load_models(self, models_dir: str = "models") -> None:
        """
        Load all AI models from the specified directory.
        
        Args:
            models_dir: Directory containing model files (default: "models")
            
        Raises:
            FileNotFoundError: If models directory doesn't exist
            Exception: If model loading fails
        """
        models_path = Path(models_dir)
        
        # Check if models directory exists
        if not models_path.exists():
            error_msg = f"Models directory not found: {models_path.absolute()}"
            logger.error(error_msg)
            raise FileNotFoundError(error_msg)
        
        logger.info(f"Loading models from: {models_path.absolute()}")
        
        # Define model file mappings
        model_files = {
            "random_forest_fraud": "fraud_detection_model.pkl",  # XGBoost bundle from credit-card-1
            "random_forest_credit": "credit_card_2.pkl",  # Random Forest from credit-card-2
            "random_forest_phishing": "phishing_rf_dataset2.pkl",  # Random Forest for phishing
            "tfidf_vectorizer": "tfidf_vectorizer_dataset2.pkl",  # TF-IDF vectorizer
        }
        
        # Load each model
        for model_name, filename in model_files.items():
            self._load_model(model_name, models_path / filename)
        
        # Log loaded models
        loaded_models = list(self._models.keys())
        logger.info(f"Successfully loaded {len(loaded_models)} models: {loaded_models}")
    
    def _load_model(self, model_name: str, model_path: Path) -> None:
        """
        Load a single model file.
        
        Args:
            model_name: Identifier for the model
            model_path: Path to the model file
            
        Raises:
            FileNotFoundError: If model file doesn't exist
            Exception: If model loading fails
        """
        try:
            if not model_path.exists():
                error_msg = f"Model file not found: {model_path.absolute()}"
                logger.error(error_msg)
                raise FileNotFoundError(error_msg)
            
            logger.info(f"Loading model '{model_name}' from {model_path.name}")
            
            # Load model using joblib
            model = joblib.load(model_path)
            self._models[model_name] = model
            
            logger.info(f"Successfully loaded model '{model_name}'")
            
        except FileNotFoundError:
            raise
        except Exception as e:
            error_msg = f"Failed to load model '{model_name}' from {model_path}: {str(e)}"
            logger.error(error_msg)
            raise Exception(error_msg) from e
    
    def get_model(self, model_name: str) -> Any:
        """
        Retrieve a loaded model by name.
        
        Args:
            model_name: Identifier for the model
            
        Returns:
            The loaded model object
            
        Raises:
            KeyError: If model not found
        """
        if model_name not in self._models:
            available_models = list(self._models.keys())
            error_msg = f"Model '{model_name}' not found. Available models: {available_models}"
            logger.error(error_msg)
            raise KeyError(error_msg)
        
        return self._models[model_name]
    
    def get_all_models(self) -> Dict[str, Any]:
        """
        Get all loaded models.
        
        Returns:
            Dictionary of all loaded models
        """
        return self._models.copy()
    
    def is_loaded(self, model_name: str) -> bool:
        """
        Check if a specific model is loaded.
        
        Args:
            model_name: Identifier for the model
            
        Returns:
            True if model is loaded, False otherwise
        """
        return model_name in self._models
    
    def get_loaded_model_names(self) -> list[str]:
        """
        Get names of all loaded models.
        
        Returns:
            List of loaded model names
        """
        return list(self._models.keys())


# Global singleton instance
_model_loader_instance: Optional[ModelLoader] = None


def get_model_loader() -> ModelLoader:
    """
    Get the global ModelLoader singleton instance.
    
    Returns:
        ModelLoader singleton instance
    """
    global _model_loader_instance
    if _model_loader_instance is None:
        _model_loader_instance = ModelLoader()
    return _model_loader_instance


def initialize_models(models_dir: str = "models") -> None:
    """
    Initialize and load all models at application startup.
    
    This function should be called once during application startup.
    
    Args:
        models_dir: Directory containing model files
        
    Raises:
        Exception: If model loading fails
    """
    loader = get_model_loader()
    loader.load_models(models_dir)
    logger.info("Model initialization complete")
