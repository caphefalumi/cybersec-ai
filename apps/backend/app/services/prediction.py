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
        """Extract the 45 features expected by PhiUSIILPhishingURL models."""
        import re
        from urllib.parse import urlparse

        parsed = urlparse(url)
        domain = parsed.netloc or ""
        path = parsed.path or ""
        full = url

        # Strip port from domain for length calc
        domain_clean = domain.split(":")[0]

        # TLD extraction
        parts = domain_clean.split(".")
        tld = parts[-1] if len(parts) > 1 else ""
        subdomains = parts[:-2] if len(parts) > 2 else []

        # Obfuscation chars: %, @, hex sequences
        obf_chars = len(re.findall(r'%[0-9a-fA-F]{2}|@', full))
        obf_ratio = obf_chars / max(len(full), 1)

        letters = sum(1 for c in full if c.isalpha())
        digits = sum(1 for c in full if c.isdigit())
        special = sum(1 for c in full if not c.isalnum() and c not in "/:.-_?=&#%@")

        features = [
            len(full),                                          # URLLength
            len(domain_clean),                                  # DomainLength
            1 if re.match(r'^\d{1,3}(\.\d{1,3}){3}$', domain_clean) else 0,  # IsDomainsIP
            letters / max(len(full), 1),                        # CharContinuationRate
            len(tld),                                           # TLDLength
            len(subdomains),                                    # NoOfSubDomain
            1 if obf_chars > 0 else 0,                         # HasObfuscation
            obf_chars,                                          # NoOfObfuscatedChar
            obf_ratio,                                          # ObfuscationRatio
            letters,                                            # NoOfLettersInURL
            letters / max(len(full), 1),                        # LetterRatioInURL
            digits,                                             # NoOfDegitsInURL
            digits / max(len(full), 1),                         # DegitRatioInURL
            full.count("="),                                    # NoOfEqualsInURL
            full.count("?"),                                    # NoOfQMarkInURL
            full.count("&"),                                    # NoOfAmpersandInURL
            special,                                            # NoOfOtherSpecialCharsInURL
            special / max(len(full), 1),                        # SpacialCharRatioInURL
            1 if parsed.scheme == "https" else 0,               # IsHTTPS
            # Page-level features — default to 0 (not fetched)
            0,   # LineOfCode
            0,   # LargestLineLength
            0,   # HasTitle
            0,   # HasFavicon
            0,   # Robots
            0,   # IsResponsive
            0,   # NoOfURLRedirect
            0,   # NoOfSelfRedirect
            0,   # HasDescription
            0,   # NoOfPopup
            0,   # NoOfiFrame
            0,   # HasExternalFormSubmit
            0,   # HasSocialNet
            0,   # HasSubmitButton
            0,   # HasHiddenFields
            0,   # HasPasswordField
            1 if "bank" in full.lower() else 0,                 # Bank
            1 if "pay" in full.lower() else 0,                  # Pay
            1 if "crypto" in full.lower() or "bitcoin" in full.lower() else 0,  # Crypto
            0,   # HasCopyrightInfo
            0,   # NoOfImage
            0,   # NoOfCSS
            0,   # NoOfJS
            0,   # NoOfSelfRef
            0,   # NoOfEmptyRef
            0,   # NoOfExternalRef
        ]
        return features[:45]
    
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
        # Map model_type to actual filenames in app/models/
        csv_model_map = {
            "random_forest": "credit_card_1",
            "xgboost": "credit_card_2",
        }
        model_name = csv_model_map.get(model_type, "credit_card_1")
        try:
            model = self.registry.load_model(model_name)
        except FileNotFoundError:
            logger.warning(f"Model {model_name} not found, using fallback")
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
    
    # Feature names expected by PhiUSIILPhishingURL models
    _URL_FEATURE_NAMES = [
        "URLLength", "DomainLength", "IsDomainIP", "CharContinuationRate",
        "TLDLength", "NoOfSubDomain", "HasObfuscation", "NoOfObfuscatedChar",
        "ObfuscationRatio", "NoOfLettersInURL", "LetterRatioInURL",
        "NoOfDegitsInURL", "DegitRatioInURL", "NoOfEqualsInURL", "NoOfQMarkInURL",
        "NoOfAmpersandInURL", "NoOfOtherSpecialCharsInURL", "SpacialCharRatioInURL",
        "IsHTTPS", "LineOfCode", "LargestLineLength", "HasTitle", "HasFavicon",
        "Robots", "IsResponsive", "NoOfURLRedirect", "NoOfSelfRedirect",
        "HasDescription", "NoOfPopup", "NoOfiFrame", "HasExternalFormSubmit",
        "HasSocialNet", "HasSubmitButton", "HasHiddenFields", "HasPasswordField",
        "Bank", "Pay", "Crypto", "HasCopyrightInfo", "NoOfImage", "NoOfCSS",
        "NoOfJS", "NoOfSelfRef", "NoOfEmptyRef", "NoOfExternalRef",
    ]

    def predict_url(self, url: str) -> Dict[str, Any]:
        # Try both URL model variants
        for model_name in ["PhiUSIILPhishingURL_xgboost", "PhiUSIILPhishingURL_random_forest"]:
            try:
                model = self.registry.load_model(model_name)
                break
            except FileNotFoundError:
                continue
        else:
            logger.warning("No URL phishing model found, using fallback")
            model = self._get_fallback_model("random_forest")
        
        feature_values = self._extract_url_features(url)
        features = pd.DataFrame([feature_values], columns=self._URL_FEATURE_NAMES)
        
        prediction = int(model.predict(features)[0])
        if hasattr(model, "predict_proba"):
            proba = model.predict_proba(features)[0]
            probability = float(proba[prediction])  # confidence in the actual predicted class
            phishing_prob = float(proba[1])
        else:
            probability = float(prediction)
            phishing_prob = probability
        
        label = "Phishing" if prediction == 1 else "Safe"
        uncertain = bool(probability < 0.6)
        
        return {
            "predictions": [prediction],
            "labels": [label],
            "confidence_scores": [round(probability, 3)],
            "phishing_probability": round(phishing_prob, 3),
            "uncertain_flags": [uncertain],
            "original_data": {"features": {"url_length": len(url), "has_https": url.startswith("https")}},
        }
    
    def predict_text(self, text: str, text_type: Literal["email", "sms"] = "email") -> Dict[str, Any]:
        try:
            email_bundle = self.registry.load_model("email")
        except FileNotFoundError:
            logger.warning("Model email not found, using fallback")
            email_bundle = None
        
        if isinstance(email_bundle, dict) and "vectorizer" in email_bundle and "model" in email_bundle:
            vectorizer = email_bundle["vectorizer"]
            model = email_bundle["model"]
            features = vectorizer.transform([text])
        else:
            # Fallback: use hand-crafted features
            model = email_bundle if email_bundle is not None else self._get_fallback_model("logistic_regression")
            features = np.array(self._extract_text_features(text)).reshape(1, -1)
        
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
