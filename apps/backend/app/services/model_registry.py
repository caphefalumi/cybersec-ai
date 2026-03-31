"""
Model Registry - Loads and caches ML models from pkl/pth checkpoint files.
"""
import os
import pickle
import torch
import logging
from pathlib import Path
from typing import Dict, Any, Optional, Literal, List

logger = logging.getLogger(__name__)

ModelType = Literal["random_forest", "xgboost", "logistic_regression", "distilbert"]


class ModelRegistry:
    _instance: Optional["ModelRegistry"] = None
    _models: Dict[str, Any] = {}
    _vectorizers: Dict[str, Any] = {}
    
    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
            cls._instance._initialized = False
        return cls._instance
    
    def __init__(self):
        if self._initialized:
            return
        self._initialized = True
        # Default to app/models relative to this file's location
        default_models_dir = Path(__file__).parent.parent / "models"
        self.models_dir = Path(os.environ.get("MODELS_DIR", str(default_models_dir)))
        logger.info(f"ModelRegistry initialized with models_dir: {self.models_dir}")
    
    def load_model(self, model_name: str) -> Any:
        if model_name in self._models:
            logger.info(f"Returning cached model: {model_name}")
            return self._models[model_name]
        
        model_path = self.models_dir / f"{model_name}.pkl"
        if not model_path.exists():
            model_path = self.models_dir / f"{model_name}.pth"
        
        if not model_path.exists():
            raise FileNotFoundError(f"Model not found: {model_name} (tried .pkl and .pth)")
        
        logger.info(f"Loading model from: {model_path}")
        
        if model_path.suffix == ".pth":
            model = torch.load(model_path, map_location="cpu")
            if hasattr(model, "eval"):
                model.eval()
        else:
            with open(model_path, "rb") as f:
                model = pickle.load(f)
        
        self._models[model_name] = model
        logger.info(f"Model loaded and cached: {model_name}")
        return model
    
    def load_vectorizer(self, vectorizer_name: str) -> Any:
        if vectorizer_name in self._vectorizers:
            return self._vectorizers[vectorizer_name]
        
        vectorizer_path = self.models_dir / f"{vectorizer_name}.pkl"
        if not vectorizer_path.exists():
            raise FileNotFoundError(f"Vectorizer not found: {vectorizer_name}")
        
        with open(vectorizer_path, "rb") as f:
            vectorizer = pickle.load(f)
        
        self._vectorizers[vectorizer_name] = vectorizer
        return vectorizer
    
    def get_model_path(self, model_name: str) -> Optional[Path]:
        for ext in [".pkl", ".pth"]:
            path = self.models_dir / f"{model_name}{ext}"
            if path.exists():
                return path
        return None
    
    def list_available_models(self) -> Dict[str, Optional[Path]]:
        if not self.models_dir.exists():
            return {}
        
        models = {}
        for path in self.models_dir.iterdir():
            if path.suffix in [".pkl", ".pth"]:
                models[path.stem] = path
        return models
    
    def preload_models(self, model_names: List[str]):
        for name in model_names:
            try:
                self.load_model(name)
            except FileNotFoundError as e:
                logger.warning(f"Could not preload {name}: {e}")


def get_model_registry() -> ModelRegistry:
    return ModelRegistry()
