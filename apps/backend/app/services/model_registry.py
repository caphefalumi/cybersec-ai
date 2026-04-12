"""
Model Registry - Loads and caches ML models from pkl/pth checkpoint files.
"""

import logging
import os
import pickle
from pathlib import Path
from typing import Any, Literal, Optional

import joblib
import torch

logger = logging.getLogger(__name__)

ModelType = Literal[
    "random_forest",
    "xgboost",
    "lightgbm",
    "tfidf",
    "logistic_regression",
    "distilbert",
    "tinybert",
    "electra_small_discriminator",
]


class ModelRegistry:
    _instance: Optional["ModelRegistry"] = None
    _models: dict[str, Any] = {}
    _vectorizers: dict[str, Any] = {}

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
        repo_root = Path(__file__).resolve().parents[4]
        notebook_url_models_dir = repo_root / "notebooks" / "url-detection"

        # Keep notebook-exported artifacts as a fallback source so local model
        # rebuilds can be consumed without copying files into app/models.
        self.model_search_dirs: list[Path] = [self.models_dir]
        if notebook_url_models_dir.exists() and notebook_url_models_dir != self.models_dir:
            self.model_search_dirs.append(notebook_url_models_dir)

        logger.info(
            "ModelRegistry initialized with model search dirs: %s",
            ", ".join(str(path) for path in self.model_search_dirs),
        )

    def _resolve_model_path(self, model_name: str) -> Path | None:
        for search_dir in self.model_search_dirs:
            for ext in [".pkl", ".pth"]:
                path = search_dir / f"{model_name}{ext}"
                if path.exists():
                    return path
        return None

    def load_model(self, model_name: str) -> Any:
        if model_name in self._models:
            logger.debug(f"Returning cached model: {model_name}")
            return self._models[model_name]

        model_path = self._resolve_model_path(model_name)
        if model_path is None:
            raise FileNotFoundError(f"Model not found: {model_name} (searched: {self.model_search_dirs})")

        logger.info(f"Loading model from: {model_path}")

        if model_path.suffix == ".pth":
            model = torch.load(model_path, map_location="cpu")
            if hasattr(model, "eval"):
                model.eval()
        else:
            try:
                with open(model_path, "rb") as f:
                    model = pickle.load(f)
            except Exception as pickle_error:
                # Some notebook exports are serialized with joblib; retrying here
                # keeps the registry tolerant to both serialization formats.
                logger.warning(
                    "pickle.load failed for %s (%s). Retrying with joblib.load.",
                    model_path,
                    pickle_error,
                )
                model = joblib.load(model_path)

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

    def get_model_path(self, model_name: str) -> Path | None:
        return self._resolve_model_path(model_name)

    def list_available_models(self) -> dict[str, Path | None]:
        models = {}
        for search_dir in self.model_search_dirs:
            if not search_dir.exists():
                continue
            for path in search_dir.iterdir():
                if path.suffix in [".pkl", ".pth"]:
                    models[path.stem] = path
        return models

    def preload_models(self, model_names: list[str]):
        for name in model_names:
            try:
                self.load_model(name)
            except FileNotFoundError as e:
                logger.warning(f"Could not preload {name}: {e}")


def get_model_registry() -> ModelRegistry:
    return ModelRegistry()
