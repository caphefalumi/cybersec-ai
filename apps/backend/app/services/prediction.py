"""
Prediction service - Coordinates model inference for all task types.
"""
import logging
from typing import Dict, Any, Literal, Optional
import pandas as pd
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
import xgboost as xgb

from .model_registry import get_model_registry, ModelType

logger = logging.getLogger(__name__)


class PredictionService:
    _instance = None
    
    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
            cls._instance._initialized = False
        return cls._instance
    
    def __init__(self):
        if self._initialized:
            return
        self._initialized = True
        self.registry = get_model_registry()
        self._fallback_models: Dict[str, Any] = {}
        logger.info("PredictionService initialized")
    
    def _get_fallback_model(self, model_type: ModelType) -> Any:
        if model_type in self._fallback_models:
            return self._fallback_models[model_type]
        
        if model_type == "random_forest":
            model = RandomForestClassifier(n_estimators=100, random_state=42, n_jobs=-1)
            model.fit([[0] * 30], [0])
        elif model_type == "xgboost":
            model = xgb.XGBClassifier(n_estimators=100, random_state=42, use_label_encoder=False, eval_metric="logloss")
            model.fit([[0] * 30], [0])
        elif model_type == "logistic_regression":
            model = LogisticRegression(max_iter=1000, random_state=42)
            model.fit([[0] * 30], [0])
        else:
            raise ValueError(f"Unknown model type: {model_type}")
        
        self._fallback_models[model_type] = model
        return model
    
    def _extract_url_features(self, url: str) -> list[float]:
        features = []
        features.append(len(url))
        features.append(len(url.split("/")))
        features.append(url.count("."))
        features.append(1 if url.startswith("https") else 0)
        features.append(sum(1 for c in url if c.isdigit()))
        features.append(sum(1 for c in url if c in "-_"))
        features.append(1 if any(suspicious in url.lower() for suspicious in ["login", "verify", "secure", "account", "update"]) else 0)
        features.append(url.count("@"))
        features.append(1 if "://" in url else 0)
        features.append(len(url.split(".")))
        while len(features) < 30:
            features.append(0)
        return features[:30]
    
    def _extract_text_features(self, text: str) -> list[float]:
        features = []
        features.append(len(text))
        features.append(len(text.split()))
        features.append(sum(1 for c in text if c.isupper()) / max(len(text), 1))
        features.append(sum(1 for c in text if c.isdigit()))
        features.append(text.count("!"))
        features.append(text.count("?"))
        features.append(1 if any(word in text.lower() for word in ["urgent", "verify", "suspended", "confirm", "click"]) else 0)
        features.append(len([w for w in text.split() if len(w) > 10]))
        features.append(text.count("@"))
        features.append(sum(1 for c in text if c in "-_."))
        while len(features) < 30:
            features.append(0)
        return features[:30]
    
    def predict_csv(self, df: pd.DataFrame, model_type: ModelType = "random_forest") -> Dict[str, Any]:
        try:
            model = self.registry.load_model(f"{model_type}_fraud")
        except FileNotFoundError:
            logger.warning(f"Model {model_type}_fraud not found, using fallback")
            model = self._get_fallback_model(model_type)
        
        feature_cols = [col for col in df.columns if col.lower() not in ["id", "class", "label", "is_fraud", "fraud"]]
        if not feature_cols:
            feature_cols = list(df.columns)[:30]
            while len(df.columns) < 30:
                df[str(len(df.columns))] = 0
        
        X = df[feature_cols].fillna(0).values
        if X.shape[1] < 30:
            padding = np.zeros((X.shape[0], 30 - X.shape[1]))
            X = np.hstack([X, padding])
        X = X[:, :30]
        
        predictions = model.predict(X)
        probabilities = model.predict_proba(X)[:, 1] if hasattr(model, "predict_proba") else predictions
        
        labels = ["Fraud" if p == 1 else "Legitimate" for p in predictions]
        confidence_scores = probabilities.tolist()
        uncertain_flags = [bool(p < 0.6 or p > 0.9) for p in confidence_scores]
        
        fraud_count = int(sum(predictions))
        total_count = len(predictions)
        
        return {
            "predictions": predictions.tolist(),
            "labels": labels,
            "confidence_scores": confidence_scores,
            "uncertain_flags": uncertain_flags,
            "summary_statistics": {
                "total_count": total_count,
                "fraud_count": fraud_count,
                "fraud_percentage": round(fraud_count / total_count * 100, 2) if total_count > 0 else 0,
                "average_confidence": round(float(np.mean(confidence_scores)), 3),
                "uncertain_count": sum(uncertain_flags),
            },
            "top_risk_items": [],
        }
    
    def predict_url(self, url: str) -> Dict[str, Any]:
        try:
            model = self.registry.load_model("random_forest_url")
        except FileNotFoundError:
            logger.warning("Model random_forest_url not found, using fallback")
            model = self._get_fallback_model("random_forest")
        
        features = self._extract_url_features(url)
        features = np.array(features).reshape(1, -1)
        
        prediction = int(model.predict(features)[0])
        probability = float(model.predict_proba(features)[0][1]) if hasattr(model, "predict_proba") else float(prediction)
        
        label = "Phishing" if prediction == 1 else "Safe"
        uncertain = bool(probability < 0.6 or probability > 0.9)
        
        return {
            "predictions": [prediction],
            "labels": [label],
            "confidence_scores": [round(probability, 3)],
            "uncertain_flags": [uncertain],
            "original_data": {"features": {"url_length": len(url), "has_https": url.startswith("https")}},
        }
    
    def predict_text(self, text: str, text_type: Literal["email", "sms"] = "email") -> Dict[str, Any]:
        try:
            model = self.registry.load_model(f"logistic_regression_{text_type}")
        except FileNotFoundError:
            logger.warning(f"Model logistic_regression_{text_type} not found, using fallback")
            model = self._get_fallback_model("logistic_regression")
        
        features = self._extract_text_features(text)
        features = np.array(features).reshape(1, -1)
        
        prediction = int(model.predict(features)[0])
        probability = float(model.predict_proba(features)[0][1]) if hasattr(model, "predict_proba") else float(prediction)
        
        label = "Phishing" if prediction == 1 else "Legitimate"
        uncertain = bool(probability < 0.6 or probability > 0.9)
        
        suspicious_keywords = []
        if prediction == 1:
            keyword_list = ["urgent", "verify", "suspended", "confirm", "click", "password", "bank", "account"]
            suspicious_keywords = [kw for kw in keyword_list if kw in text.lower()]
        
        return {
            "predictions": [prediction],
            "labels": [label],
            "confidence_scores": [round(probability, 3)],
            "uncertain_flags": [uncertain],
            "suspicious_keywords": suspicious_keywords,
        }


_service: Optional[PredictionService] = None


def get_prediction_service() -> PredictionService:
    global _service
    if _service is None:
        _service = PredictionService()
    return _service
