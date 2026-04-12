"""
Prediction service - Coordinates model inference for all task types.
"""

import json
import logging
import math
import pickle
import re
import warnings
from collections import Counter
from pathlib import Path
from typing import Any, Literal
from urllib.parse import urlparse

import numpy as np
import pandas as pd
import xgboost as xgb
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression

try:
    import torch
    from transformers import (
        AutoModelForSequenceClassification,
        AutoTokenizer,
        DistilBertForSequenceClassification,
        DistilBertTokenizerFast,
    )

    TRANSFORMERS_AVAILABLE = True
except ImportError:
    TRANSFORMERS_AVAILABLE = False

try:
    from safetensors.torch import load_file as load_safetensors_file

    SAFETENSORS_AVAILABLE = True
except ImportError:
    SAFETENSORS_AVAILABLE = False

from .model_registry import ModelType, get_model_registry

logger = logging.getLogger(__name__)


# ===== URLSimilarityIndex Helper Functions =====


def _extract_host(url: str) -> str:
    """Extract hostname from URL, handling various formats."""
    parsed = urlparse(url if "://" in str(url) else f"http://{url}")
    host = parsed.netloc or parsed.path.split("/")[0]
    return host.split("@")[-1].split(":")[0].lower()


def is_https(url: str) -> bool:
    """Return True when URL scheme is HTTPS (defaulting to HTTP if missing)."""
    parsed = urlparse(url if "://" in str(url) else f"http://{url}")
    return (parsed.scheme or "http").lower() == "https"


def preprocess_url_for_char_continuation(url: str) -> str:
    """Normalize URL domain similarly to notebook pipeline for continuation-rate calc."""
    host = _extract_host(url)
    if host.startswith("www."):
        host = host[4:]

    parts = [p for p in host.split(".") if p]
    if not parts:
        return "www"

    if len(parts) == 1:
        domain_core = parts[0]
    else:
        compound_tlds = {
            "co.uk",
            "org.uk",
            "ac.uk",
            "gov.uk",
            "com.au",
            "net.au",
            "org.au",
            "co.jp",
            "co.kr",
            "com.vn",
            "com.br",
            "com.cn",
            "com.sg",
            "lg.jp",
        }
        last_two = ".".join(parts[-2:])
        if len(parts) >= 3 and last_two in compound_tlds:
            domain_core = ".".join(parts[:-2])
        else:
            domain_core = ".".join(parts[:-1])

    return f"www.{domain_core}"


def _extract_domain_for_char_analysis(url: str) -> str:
    preprocessed = preprocess_url_for_char_continuation(url)
    if preprocessed.startswith("www."):
        return preprocessed[4:]
    return preprocessed


def _find_longest_sequence(text: str, predicate) -> int:
    max_length = 0
    current_length = 0
    for char in text:
        if predicate(char):
            current_length += 1
        else:
            max_length = max(max_length, current_length)
            current_length = 0
    return max(max_length, current_length)


def calculate_char_continuation_rate(url: str) -> float:
    """Notebook-aligned CharContinuationRate implementation."""
    domain_string = _extract_domain_for_char_analysis(url)
    if len(domain_string) == 0:
        return 0.0

    longest_alpha = _find_longest_sequence(domain_string, str.isalpha)
    longest_digit = _find_longest_sequence(domain_string, str.isdigit)
    longest_special = _find_longest_sequence(domain_string, lambda c: not c.isalnum())
    return (longest_alpha + longest_digit + longest_special) / len(domain_string)


def preprocess_url_for_similarity(url: str) -> str:
    """Normalize URL for USI by removing protocol and 'www.' prefix."""
    host = _extract_host(url)
    return host[4:] if host.startswith("www.") else host


def extract_valid_chars(text: str) -> list[str]:
    return re.findall(r"[a-z0-9]", str(text).lower())


def calculate_url_char_prob(url: str, prob_model: dict[str, float]) -> float:
    valid_chars = extract_valid_chars(url)
    n = len(valid_chars)
    if n == 0:
        return 0.0
    return sum(prob_model.get(char, 0.0) for char in valid_chars) / n


def _phishdataset_url_entropy(url: str) -> float:
    counts = Counter(url)
    total = len(url)
    if total == 0:
        return 0.0
    return -sum((count / total) * math.log2(count / total) for count in counts.values())


def _extract_phishdataset_url_features(url: str) -> dict[str, float]:
    """Extract lexical URL features aligned with PhishDatasetBenchmark notebook."""
    url = str(url)
    try:
        parsed = urlparse(url if url.startswith("http") else "http://" + url)
        scheme = parsed.scheme
        netloc = parsed.netloc
        path = parsed.path
        query = parsed.query
    except Exception:
        netloc = path = query = scheme = ""

    domain_part = netloc.split(":")[0]
    subdomains = domain_part.split(".") if domain_part else []
    tld = subdomains[-1] if len(subdomains) >= 1 else ""
    sld = subdomains[-2] if len(subdomains) >= 2 else ""

    is_ip = int(bool(re.match(r"^\d{1,3}(\.\d{1,3}){3}$", domain_part)))
    suspicious_words = [
        "login",
        "verify",
        "secure",
        "account",
        "update",
        "bank",
        "paypal",
        "confirm",
        "signin",
        "password",
        "credential",
        "free",
        "lucky",
        "bonus",
        "winner",
    ]
    url_lower = url.lower()

    return {
        "url_length": len(url),
        "domain_length": len(domain_part),
        "path_length": len(path),
        "query_length": len(query),
        "num_dots": url.count("."),
        "num_hyphens": url.count("-"),
        "num_underscores": url.count("_"),
        "num_slashes": url.count("/"),
        "num_at": url.count("@"),
        "num_question": url.count("?"),
        "num_equals": url.count("="),
        "num_ampersand": url.count("&"),
        "num_percent": url.count("%"),
        "num_digits": sum(char.isdigit() for char in url),
        "num_subdomains": max(0, len(subdomains) - 2),
        "has_https": int(scheme == "https"),
        "has_http": int(scheme == "http"),
        "has_ip": is_ip,
        "has_port": int(":" in netloc and not is_ip),
        "has_double_slash": int("//" in path),
        "has_suspicious": int(any(word in url_lower for word in suspicious_words)),
        "has_shortener": int(
            any(
                shortener in domain_part
                for shortener in ["bit.ly", "tinyurl", "goo.gl", "ow.ly", "t.co", "is.gd", "buff.ly"]
            )
        ),
        "tld_length": len(tld),
        "sld_length": len(sld),
        "path_depth": path.count("/"),
        "num_fragments": url.count("#"),
        "url_entropy": _phishdataset_url_entropy(url),
        "domain_entropy": _phishdataset_url_entropy(domain_part) if domain_part else 0.0,
        "digit_ratio": sum(char.isdigit() for char in url) / max(len(url), 1),
        "letter_ratio": sum(char.isalpha() for char in url) / max(len(url), 1),
    }


def clean_text(text: str) -> str:
    text = str(text).strip()
    return re.sub(r"\s+", " ", text)


def clean_text_notebook_style(text: str) -> str:
    """Notebook-style text cleaning used by CSV URL DistilBERT preprocessing."""
    text = str(text).lower()
    text = re.sub(r"http\S+", "", text)
    text = re.sub(r"[^a-zA-Z\s]", " ", text)
    text = re.sub(r"\s+", " ", text)
    return text.strip()


def calculate_url_similarity_index(src: str, tar: str) -> float:
    """
    Calculate URLSimilarityIndex (USI) using PhiUSIIL-style formula.
    Returns value in [0, 100].
    """
    src_norm = preprocess_url_for_similarity(src)
    tar_norm = preprocess_url_for_similarity(tar)

    if not src_norm or not tar_norm:
        return 0.0

    if len(src_norm) >= len(tar_norm):
        longer = list(src_norm)
        shorter = list(tar_norm)
    else:
        longer = list(tar_norm)
        shorter = list(src_norm)

    n_longest = len(longer)

    if n_longest == 0:
        return 0.0

    base_value = 50 / n_longest
    nsum = (n_longest * (n_longest + 1)) / 2
    similarity_index = 0.0

    i = 0
    # Keep n fixed to the initial longer length, matching notebook behavior.
    while i < len(shorter) and i < len(longer):
        if shorter[i] == longer[i]:
            similarity_index += base_value + (50 * (n_longest - i)) / nsum
            i += 1
        else:
            del longer[i]

    return max(0.0, min(100.0, similarity_index))


class PredictionService:
    _instance = None
    _DISTILBERT_USI_LENGTH_WINDOW = 5
    _DISTILBERT_USI_CANDIDATE_LIMIT = 6000
    _DISTILBERT_TOP_SIMILAR_K = 5
    _DISTILBERT_MAX_LENGTH = 128
    _DISTILBERT_BATCH_SIZE = 128
    _CREDIT_CARD_CONFIDENCE_TEMPERATURE = 1.8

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
        self._fallback_models: dict[str, Any] = {}
        self._distilbert_assets_dir = self.registry.models_dir / "distilBERT_assets"
        self._distilbert_model_dir = self._distilbert_assets_dir / "llm-all_model"
        self._text_transformer_model_dirs = {
            "distilbert": self._distilbert_model_dir,
            "tinybert": self.registry.models_dir / "tinyBERT",
            "electra_small_discriminator": self.registry.models_dir / "electra_small",
        }
        self._text_transformer_assets: dict[str, dict[str, Any]] = {}
        self._url_char_prob_model: dict[str, float] = {}
        self._distilbert_tokenizer = None
        self._distilbert_model = None
        self._distilbert_device = None
        repo_root = Path(__file__).resolve().parents[4]
        self._email_random_forest_model_path = (
            repo_root / "notebooks" / "email-detection" / "phishing-mail-2-model" / "phishing_rf_dataset2.pkl"
        )
        self._email_random_forest_vectorizer_path = (
            repo_root / "notebooks" / "email-detection" / "phishing-mail-2-model" / "tfidf_vectorizer_dataset2.pkl"
        )
        self._load_url_char_probabilities()
        # Load domain indexes for URLSimilarityIndex computation
        self._domain_index_by_first_len = {}
        self._domain_index_by_len = {}
        self._load_domain_indexes()
        # DistilBERT assets are loaded lazily only when distilbert inference is requested.
        logger.info("PredictionService initialized")

    def _load_url_char_probabilities(self):
        """Load URL character probability model used for URLCharProb feature."""
        try:
            prob_file = self._distilbert_assets_dir / "url_char_probabilities_2026.json"
            if not prob_file.exists():
                logger.warning(f"URL char probabilities file not found: {prob_file}. URLCharProb will be 0.")
                return

            with open(prob_file, encoding="utf-8") as f:
                loaded_probs = json.load(f)

            legit_char_prob = loaded_probs.get("legit_char_prob", {})
            if not isinstance(legit_char_prob, dict):
                logger.warning("Invalid legit_char_prob format. URLCharProb will be 0.")
                return

            self._url_char_prob_model = legit_char_prob
            logger.info(f"Loaded URL character probabilities from {prob_file}")
        except Exception as e:
            logger.warning(f"Failed to load URL character probabilities: {e}. URLCharProb will be 0.")

    def _load_domain_indexes(self):
        """Load pre-built domain indexes from pickle file."""
        try:
            domain_indexes_file = self._distilbert_assets_dir / "domain_indexes_2026.pkl"
            if domain_indexes_file.exists():
                with open(domain_indexes_file, "rb") as f:
                    self._domain_index_by_first_len, self._domain_index_by_len = pickle.load(f)
                logger.info(f"Loaded domain indexes from {domain_indexes_file}")
            else:
                logger.warning(f"Domain indexes file not found: {domain_indexes_file}. URLSimilarityIndex will be 0.")
        except Exception as e:
            logger.warning(f"Failed to load domain indexes: {e}. URLSimilarityIndex will be 0.")

    def _load_distilbert_assets(self):
        """Load DistilBERT tokenizer/model once to avoid per-request startup overhead."""
        if not TRANSFORMERS_AVAILABLE:
            return

        if not self._distilbert_model_dir.exists():
            logger.warning(f"DistilBERT model directory not found: {self._distilbert_model_dir}")
            return

        try:
            tokenizer = DistilBertTokenizerFast.from_pretrained(str(self._distilbert_model_dir))
            model = DistilBertForSequenceClassification.from_pretrained(str(self._distilbert_model_dir))

            model_safetensors_path = self._distilbert_model_dir / "model.safetensors"
            if model_safetensors_path.exists() and SAFETENSORS_AVAILABLE:
                state_dict = load_safetensors_file(model_safetensors_path)
                model.load_state_dict(state_dict, strict=False)
            elif model_safetensors_path.exists() and not SAFETENSORS_AVAILABLE:
                logger.warning(
                    "model.safetensors found but safetensors package is unavailable; using default from_pretrained loading."
                )

            device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
            model.to(device)
            model.eval()

            self._distilbert_tokenizer = tokenizer
            self._distilbert_model = model
            self._distilbert_device = device
            logger.info(f"Loaded DistilBERT assets from {self._distilbert_model_dir}")
        except Exception as e:
            logger.warning(f"Failed to load DistilBERT assets at startup: {e}")

    def _load_text_transformer_assets(self, model_type: str) -> tuple[Any, Any, Any]:
        """Load and cache text transformer assets for SMS/email inference."""
        if not TRANSFORMERS_AVAILABLE:
            raise RuntimeError("Transformer models require the transformers library. Please install it.")

        cached_assets = self._text_transformer_assets.get(model_type)
        if cached_assets is not None:
            return (
                cached_assets["tokenizer"],
                cached_assets["model"],
                cached_assets["device"],
            )

        model_dir = self._text_transformer_model_dirs.get(model_type)
        if model_dir is None:
            raise ValueError(f"Unsupported transformer model_type: {model_type}")
        if not model_dir.exists():
            raise RuntimeError(f"Model assets are not available in {model_dir}")

        try:
            if model_type == "distilbert":
                tokenizer = DistilBertTokenizerFast.from_pretrained(str(model_dir))
                model = DistilBertForSequenceClassification.from_pretrained(str(model_dir))
            else:
                tokenizer = AutoTokenizer.from_pretrained(str(model_dir))
                model = AutoModelForSequenceClassification.from_pretrained(str(model_dir))

            model_safetensors_path = model_dir / "model.safetensors"
            if model_safetensors_path.exists() and SAFETENSORS_AVAILABLE:
                state_dict = load_safetensors_file(model_safetensors_path)
                model.load_state_dict(state_dict, strict=False)
            elif model_safetensors_path.exists() and not SAFETENSORS_AVAILABLE:
                logger.warning(
                    "model.safetensors found for %s but safetensors package is unavailable; using default from_pretrained loading.",
                    model_type,
                )

            device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
            model.to(device)
            model.eval()

            cached_assets = {
                "tokenizer": tokenizer,
                "model": model,
                "device": device,
            }
            self._text_transformer_assets[model_type] = cached_assets

            if model_type == "distilbert":
                self._distilbert_tokenizer = tokenizer
                self._distilbert_model = model
                self._distilbert_device = device

            logger.info("Loaded %s text transformer assets from %s", model_type, model_dir)
            return tokenizer, model, device
        except Exception as e:
            raise RuntimeError(f"Failed to load {model_type} assets from {model_dir}: {e}") from e

    def _predict_transformer_text_batch(
        self,
        texts: list[str],
        model_type: str,
        source_type: Literal["email", "sms", "text"] = "text",
        batch_size: int = _DISTILBERT_BATCH_SIZE,
    ) -> dict[str, Any]:
        if not texts:
            return {
                "predictions": [],
                "labels": [],
                "confidence_scores": [],
                "prob_fraud_scores": [],
                "prob_legitimate_scores": [],
                "uncertain_flags": [],
                "model_used": f"{model_type}_{source_type}",
            }

        tokenizer, model, device = self._load_text_transformer_assets(model_type)
        normalized_texts = [clean_text_notebook_style(str(text)) for text in texts]

        predictions: list[int] = []
        labels: list[str] = []
        confidence_scores: list[float] = []
        prob_fraud_scores: list[float] = []
        prob_legitimate_scores: list[float] = []

        with torch.no_grad():
            for start_idx in range(0, len(normalized_texts), batch_size):
                batch_texts = normalized_texts[start_idx : start_idx + batch_size]
                inputs = tokenizer(
                    batch_texts,
                    padding="max_length",
                    truncation=True,
                    max_length=self._DISTILBERT_MAX_LENGTH,
                    return_tensors="pt",
                )
                inputs = {key: val.to(device) for key, val in inputs.items()}
                outputs = model(**inputs)
                logits = outputs.logits
                probs = torch.softmax(logits, dim=-1)

                batch_predictions = torch.argmax(logits, dim=-1).detach().cpu().numpy().astype(int)
                probs_np = probs.detach().cpu().numpy()
                batch_prob_legitimate = probs_np[:, 0]
                batch_prob_fraud = probs_np[:, 1]

                for idx, prediction in enumerate(batch_predictions):
                    prediction_int = int(prediction)
                    prob_legitimate = float(batch_prob_legitimate[idx])
                    prob_fraud = float(batch_prob_fraud[idx])
                    confidence = prob_fraud if prediction_int == 1 else prob_legitimate

                    predictions.append(prediction_int)
                    labels.append("Fraud" if prediction_int == 1 else "Legitimate")
                    confidence_scores.append(round(confidence, 6))
                    prob_fraud_scores.append(round(prob_fraud, 6))
                    prob_legitimate_scores.append(round(prob_legitimate, 6))

        uncertain_flags = [
            bool(max(fraud, legit) < 0.6)
            for fraud, legit in zip(prob_fraud_scores, prob_legitimate_scores, strict=False)
        ]

        return {
            "predictions": predictions,
            "labels": labels,
            "confidence_scores": confidence_scores,
            "prob_fraud_scores": prob_fraud_scores,
            "prob_legitimate_scores": prob_legitimate_scores,
            "uncertain_flags": uncertain_flags,
            "model_used": f"{model_type}_{source_type}",
        }

    def _leet_normalize(self, text: str) -> str:
        mapping = str.maketrans(
            {
                "0": "o",
                "1": "l",
                "3": "e",
                "4": "a",
                "5": "s",
                "7": "t",
                "8": "b",
            }
        )
        return text.translate(mapping)

    def _strip_common_phish_prefixes(self, domain: str) -> str:
        prefixes = [
            "login-",
            "secure-",
            "verify-",
            "account-",
            "update-",
            "auth-",
            "web-",
            "online-",
            "signin-",
            "my-",
        ]
        changed = True
        result = domain
        while changed:
            changed = False
            for prefix in prefixes:
                if result.startswith(prefix):
                    result = result[len(prefix) :]
                    changed = True
        return result

    def _clean_tld_swaps_for_domain(self, stripped: str) -> list[str]:
        swaps: list[str] = []
        if stripped.endswith(".com.vn"):
            swaps.append(stripped[:-7] + ".vn")
        elif stripped.endswith(".vn"):
            swaps.append(stripped[:-3] + ".com.vn")
        elif stripped.endswith(".com"):
            swaps.append(stripped[:-4] + ".net")
        elif stripped.endswith(".net"):
            swaps.append(stripped[:-4] + ".com")
        return swaps

    def _generate_domain_variants(self, src_norm: str) -> set[str]:
        variants: set[str] = {src_norm}
        leet_variant = self._leet_normalize(src_norm)
        variants.add(leet_variant)

        stripped = self._strip_common_phish_prefixes(src_norm)
        variants.add(stripped)
        variants.add(self._leet_normalize(stripped))

        for item in self._clean_tld_swaps_for_domain(stripped):
            variants.add(item)
            variants.add(self._leet_normalize(item))

        return {variant for variant in variants if variant}

    def _find_top_k_similar_domains(
        self,
        src_url: str,
        top_k: int = _DISTILBERT_TOP_SIMILAR_K,
        length_window: int = _DISTILBERT_USI_LENGTH_WINDOW,
        candidate_limit: int | None = _DISTILBERT_USI_CANDIDATE_LIMIT,
        rescue_prefix_len: int = 6,
        rescue_cap: int = 2000,
    ) -> list[tuple[str, float]]:
        """Notebook-aligned improved top-k domain retrieval for URL similarity search."""
        if not self._domain_index_by_first_len and not self._domain_index_by_len:
            return []

        src_norm = preprocess_url_for_similarity(src_url)
        if not src_norm:
            return []

        src_len = len(src_norm)
        first_char = src_norm[0]

        candidates: list[str] = []
        for target_len in range(max(1, src_len - length_window), src_len + length_window + 1):
            candidates.extend(self._domain_index_by_first_len.get((first_char, target_len), []))

        if not candidates:
            for target_len in range(max(1, src_len - length_window), src_len + length_window + 1):
                candidates.extend(self._domain_index_by_len.get(target_len, []))

        if not candidates:
            return []

        dedup_candidates = list(dict.fromkeys(candidates))
        candidate_set = set(dedup_candidates)

        if candidate_limit is not None and len(dedup_candidates) > candidate_limit:
            scored_pool = dedup_candidates[:candidate_limit]
        else:
            scored_pool = list(dedup_candidates)

        rescued: list[str] = []
        if candidate_limit is not None and len(dedup_candidates) > candidate_limit and rescue_cap > 0:
            tail = dedup_candidates[candidate_limit:]
            prefix = src_norm[: min(max(1, rescue_prefix_len), len(src_norm))]
            rescued = [domain for domain in tail if domain.startswith(prefix)]
            if not rescued and len(prefix) > 3:
                short_prefix = src_norm[:3]
                rescued = [domain for domain in tail if domain.startswith(short_prefix)]
            rescued = rescued[:rescue_cap]

        variants = self._generate_domain_variants(src_norm)
        variant_hits: list[str] = []
        for variant in variants:
            if variant in candidate_set:
                variant_hits.append(variant)
                continue

            same_len_bucket = self._domain_index_by_len.get(len(variant), [])
            if variant in same_len_bucket:
                variant_hits.append(variant)

        if rescued or variant_hits:
            scored_pool = list(dict.fromkeys(scored_pool + rescued + variant_hits))

        score_src_forms = [
            src_norm,
            self._leet_normalize(src_norm),
            self._strip_common_phish_prefixes(src_norm),
            self._leet_normalize(self._strip_common_phish_prefixes(src_norm)),
        ]
        score_src_forms = [item for item in dict.fromkeys(score_src_forms) if item]

        variant_hit_set = set(variant_hits)
        scored: list[tuple[str, float]] = []
        for domain in scored_pool:
            score = calculate_url_similarity_index(src_norm, domain)
            if domain in variant_hit_set:
                for src_form in score_src_forms:
                    alt_score = calculate_url_similarity_index(src_form, domain)
                    score = max(score, alt_score)
            scored.append((domain, score))

        scored.sort(key=lambda item: item[1], reverse=True)
        return scored[:top_k]

    def _find_best_url_similarity_index(
        self, src_url: str, length_window: int = 5, candidate_limit: int = 6000
    ) -> float:
        """
        Compare source URL to top domains and return the highest USI found.
        Uses pre-built domain indexes for practical performance.
        """
        top_matches = self._find_top_k_similar_domains(
            src_url,
            top_k=1,
            length_window=length_window,
            candidate_limit=candidate_limit,
        )
        return top_matches[0][1] if top_matches else 0.0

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
        full = url

        # Strip port from domain for length calc
        domain_clean = domain.split(":")[0]

        # TLD extraction
        parts = domain_clean.split(".")
        tld = parts[-1] if len(parts) > 1 else ""
        subdomains = parts[:-2] if len(parts) > 2 else []

        # Obfuscation chars: %, @, hex sequences
        obf_chars = len(re.findall(r"%[0-9a-fA-F]{2}|@", full))
        obf_ratio = obf_chars / max(len(full), 1)

        letters = sum(1 for c in full if c.isalpha())
        digits = sum(1 for c in full if c.isdigit())
        special = sum(1 for c in full if not c.isalnum() and c not in "/:.-_?=&#%@")

        features = [
            len(full),  # URLLength
            len(domain_clean),  # DomainLength
            1 if re.match(r"^\d{1,3}(\.\d{1,3}){3}$", domain_clean) else 0,  # IsDomainsIP
            letters / max(len(full), 1),  # CharContinuationRate
            len(tld),  # TLDLength
            len(subdomains),  # NoOfSubDomain
            1 if obf_chars > 0 else 0,  # HasObfuscation
            obf_chars,  # NoOfObfuscatedChar
            obf_ratio,  # ObfuscationRatio
            letters,  # NoOfLettersInURL
            letters / max(len(full), 1),  # LetterRatioInURL
            digits,  # NoOfDegitsInURL
            digits / max(len(full), 1),  # DegitRatioInURL
            full.count("="),  # NoOfEqualsInURL
            full.count("?"),  # NoOfQMarkInURL
            full.count("&"),  # NoOfAmpersandInURL
            special,  # NoOfOtherSpecialCharsInURL
            special / max(len(full), 1),  # SpacialCharRatioInURL
            1 if parsed.scheme == "https" else 0,  # IsHTTPS
            # Page-level features — default to 0 (not fetched)
            0,  # LineOfCode
            0,  # LargestLineLength
            0,  # HasTitle
            0,  # HasFavicon
            0,  # Robots
            0,  # IsResponsive
            0,  # NoOfURLRedirect
            0,  # NoOfSelfRedirect
            0,  # HasDescription
            0,  # NoOfPopup
            0,  # NoOfiFrame
            0,  # HasExternalFormSubmit
            0,  # HasSocialNet
            0,  # HasSubmitButton
            0,  # HasHiddenFields
            0,  # HasPasswordField
            1 if "bank" in full.lower() else 0,  # Bank
            1 if "pay" in full.lower() else 0,  # Pay
            1 if "crypto" in full.lower() or "bitcoin" in full.lower() else 0,  # Crypto
            0,  # HasCopyrightInfo
            0,  # NoOfImage
            0,  # NoOfCSS
            0,  # NoOfJS
            0,  # NoOfSelfRef
            0,  # NoOfEmptyRef
            0,  # NoOfExternalRef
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
        features.append(
            1 if any(word in text.lower() for word in ["urgent", "verify", "suspended", "confirm", "click"]) else 0
        )
        features.append(len([w for w in text.split() if len(w) > 10]))
        features.append(text.count("@"))
        features.append(sum(1 for c in text if c in "-_."))
        while len(features) < 30:
            features.append(0)
        return features[:30]

    def _temperature_scale_probabilities(self, probabilities: np.ndarray, temperature: float) -> np.ndarray:
        """Apply temperature scaling to reduce overconfident probability outputs."""
        if temperature <= 1.0:
            return probabilities.astype(float)

        eps = 1e-6
        clipped = np.clip(probabilities.astype(float), eps, 1.0 - eps)
        logits = np.log(clipped / (1.0 - clipped))
        scaled_logits = logits / float(temperature)
        return 1.0 / (1.0 + np.exp(-scaled_logits))

    def _load_email_random_forest_bundle(self) -> dict[str, Any]:
        cache_key = "email_random_forest_bundle"
        cached = self._fallback_models.get(cache_key)
        if isinstance(cached, dict) and "model" in cached and "vectorizer" in cached:
            return cached

        if not self._email_random_forest_model_path.exists() or not self._email_random_forest_vectorizer_path.exists():
            raise FileNotFoundError(
                "ASM2 email Random Forest artifacts not found. Expected files: "
                f"{self._email_random_forest_model_path} and {self._email_random_forest_vectorizer_path}."
            )

        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            with open(self._email_random_forest_model_path, "rb") as model_file:
                rf_model = pickle.load(model_file)
            with open(self._email_random_forest_vectorizer_path, "rb") as vectorizer_file:
                rf_vectorizer = pickle.load(vectorizer_file)

        bundle = {
            "model": rf_model,
            "vectorizer": rf_vectorizer,
            "threshold": 0.5,
            "model_used": "email_random_forest_dataset2",
        }
        self._fallback_models[cache_key] = bundle
        return bundle

    def predict_csv(
        self,
        df: pd.DataFrame,
        model_type: ModelType = "random_forest",
        threshold_override: float | None = None,
        use_bundle_threshold: bool = True,
    ) -> dict[str, Any]:
        def _normalize_col(name: str) -> str:
            return "".join(ch for ch in str(name).strip().lower() if ch.isalnum())

        normalized_col_map = {_normalize_col(col): col for col in df.columns}
        canonical_credit_card_keys = ["time"] + [f"v{i}" for i in range(1, 29)] + ["amount"]

        # Keep model selection deterministic to avoid "different model_type, same artifact" behavior.
        csv_model_candidates = {
            "xgboost": ["credit_card_1"],
            "lightgbm": ["credit_card_2"],
            "random_forest": ["credit_card_2"],
        }

        model_candidates = csv_model_candidates.get(model_type)
        if not model_candidates:
            raise ValueError(
                "Unsupported model_type for credit-card CSV inference. Supported values: xgboost, lightgbm."
            )
        threshold = 0.5
        model = None
        model_name = None
        for candidate_name in model_candidates:
            try:
                model = self.registry.load_model(candidate_name)
                model_name = candidate_name
                break
            except FileNotFoundError:
                logger.warning("Model %s not found, trying next candidate", candidate_name)
                continue
            except Exception as exc:
                if isinstance(exc, ModuleNotFoundError) or "No module named" in str(exc):
                    raise RuntimeError(
                        f"Model artifact '{candidate_name}' requires missing dependency: {exc}. "
                        "Please install backend dependencies and restart server."
                    ) from exc
                logger.warning("Model %s failed to load (%s), trying next candidate", candidate_name, exc)
                continue

        if model is None:
            raise RuntimeError(
                "No usable model artifact found for credit-card inference and selected model_type "
                f"'{model_type}'. Checked: {', '.join(model_candidates)}."
            )

        if isinstance(model, dict) and "model" in model:
            if use_bundle_threshold:
                threshold = float(model.get("threshold", 0.5))
            model = model["model"]

        if threshold_override is not None:
            threshold = float(threshold_override)

        def _encode_series_to_numeric(series: pd.Series) -> pd.Series:
            numeric = pd.to_numeric(series, errors="coerce")
            if numeric.notna().sum() > 0:
                return numeric

            hashed = pd.util.hash_pandas_object(series.astype(str), index=False)
            return (hashed.astype("uint64") % 1_000_000).astype(float)

        X_input: Any

        # Path A: canonical 30-feature model input
        if model_name == "credit_card_1":
            missing_canonical_features = [key for key in canonical_credit_card_keys if key not in normalized_col_map]
            if missing_canonical_features:
                raise ValueError(
                    "CSV schema mismatch for credit-card XGBoost model (credit_card_1). "
                    f"Missing canonical features: {missing_canonical_features}. "
                    "Expected 30-feature schema: Time, V1..V28, Amount."
                )

            expected_credit_card_columns = [normalized_col_map[key] for key in canonical_credit_card_keys]

            feature_df = df[expected_credit_card_columns].copy()
            for column in feature_df.columns:
                feature_df[column] = _encode_series_to_numeric(feature_df[column])

            X = feature_df.fillna(0.0).astype(float).values
            if X.shape[1] < 30:
                padding = np.zeros((X.shape[0], 30 - X.shape[1]))
                X = np.hstack([X, padding])
            X = X[:, :30]
            X_input = X

        # Path B: IEEE-style wide model input (LightGBM from notebook)
        else:
            model_feature_names = list(getattr(model, "feature_name_", []) or [])
            if not model_feature_names:
                n_features = int(getattr(model, "n_features_in_", 30))
                feature_cols = [
                    col
                    for col in df.columns
                    if _normalize_col(col)
                    not in {"id", "class", "label", "isfraud", "fraud", "target", "actual", "transactionid"}
                ]
                feature_cols = feature_cols[:n_features]
                min_required_features = max(10, int(n_features * 0.3))
                if len(feature_cols) < min_required_features:
                    raise ValueError(
                        "CSV schema mismatch for credit-card wide-feature model. "
                        f"Found {len(feature_cols)} usable columns but model expects {n_features}."
                    )
                feature_df = df[feature_cols].copy()
                for column in feature_df.columns:
                    feature_df[column] = _encode_series_to_numeric(feature_df[column])
                X = feature_df.fillna(-999.0).astype(float).values
                if X.shape[1] < n_features:
                    padding = np.full((X.shape[0], n_features - X.shape[1]), -999.0)
                    X = np.hstack([X, padding])
                X = X[:, :n_features]
                X_input = X
            else:
                aligned_data: dict[str, Any] = {}
                matched_feature_count = 0
                missing_feature_names: list[str] = []
                for feature_name in model_feature_names:
                    source_column = feature_name
                    if source_column not in df.columns:
                        source_column = normalized_col_map.get(_normalize_col(feature_name), "")

                    if source_column and source_column in df.columns:
                        aligned_data[feature_name] = _encode_series_to_numeric(df[source_column])
                        matched_feature_count += 1
                    else:
                        aligned_data[feature_name] = pd.Series(-999.0, index=df.index)
                        missing_feature_names.append(str(feature_name))

                min_required_matches = max(50, int(len(model_feature_names) * 0.3))
                if matched_feature_count < min_required_matches:
                    raise ValueError(
                        "CSV schema mismatch for credit-card LightGBM model (credit_card_2). "
                        f"Matched {matched_feature_count}/{len(model_feature_names)} required features; "
                        f"missing sample: {missing_feature_names[:25]}."
                    )

                aligned_df = pd.DataFrame(aligned_data, index=df.index)

                # Keep feature names so LightGBM does not warn about invalid feature names.
                X_input = aligned_df.fillna(-999.0).astype(float)

        if hasattr(model, "predict_proba"):
            prob_fraud_raw = np.asarray(model.predict_proba(X_input)[:, 1], dtype=float)
            predictions = (prob_fraud_raw >= threshold).astype(int)
            prob_fraud_for_confidence = self._temperature_scale_probabilities(
                prob_fraud_raw,
                self._CREDIT_CARD_CONFIDENCE_TEMPERATURE,
            )
        else:
            predictions = np.asarray(model.predict(X_input), dtype=int)
            prob_fraud_raw = predictions.astype(float)
            prob_fraud_for_confidence = prob_fraud_raw

        labels = ["Fraud" if p == 1 else "Legitimate" for p in predictions]
        prob_fraud_scores = prob_fraud_raw.astype(float).tolist()
        prob_legitimate_scores = (1.0 - prob_fraud_raw).astype(float).tolist()
        prob_legitimate = 1.0 - prob_fraud_for_confidence
        confidence_scores = (
            np.where(predictions == 1, prob_fraud_for_confidence, prob_legitimate).astype(float).tolist()
        )
        uncertain_flags = [
            bool(max(fraud, legit) < 0.6)
            for fraud, legit in zip(prob_fraud_for_confidence.tolist(), prob_legitimate.tolist(), strict=False)
        ]

        fraud_count = int(sum(predictions))
        total_count = len(predictions)

        return {
            "predictions": predictions.tolist(),
            "labels": labels,
            "prob_fraud_scores": prob_fraud_scores,
            "prob_legitimate_scores": prob_legitimate_scores,
            "confidence_scores": confidence_scores,
            "uncertain_flags": uncertain_flags,
            "model_used": model_name,
            "summary_statistics": {
                "total_count": total_count,
                "fraud_count": fraud_count,
                "fraud_percentage": round(fraud_count / total_count * 100, 2) if total_count > 0 else 0,
                "average_confidence": round(float(np.mean(confidence_scores)), 3),
                "uncertain_count": sum(uncertain_flags),
            },
            "top_risk_items": [],
        }

    # Feature names expected by PhishDataset notebook models (raw URL lexical features)
    _PHISHDATASET_URL_FEATURE_NAMES = [
        "url_length",
        "domain_length",
        "path_length",
        "query_length",
        "num_dots",
        "num_hyphens",
        "num_underscores",
        "num_slashes",
        "num_at",
        "num_question",
        "num_equals",
        "num_ampersand",
        "num_percent",
        "num_digits",
        "num_subdomains",
        "has_https",
        "has_http",
        "has_ip",
        "has_port",
        "has_double_slash",
        "has_suspicious",
        "has_shortener",
        "tld_length",
        "sld_length",
        "path_depth",
        "num_fragments",
        "url_entropy",
        "domain_entropy",
        "digit_ratio",
        "letter_ratio",
    ]

    # Feature names expected by PhiUSIILPhishingURL models
    _URL_FEATURE_NAMES = [
        "URLLength",
        "DomainLength",
        "IsDomainIP",
        "CharContinuationRate",
        "TLDLength",
        "NoOfSubDomain",
        "HasObfuscation",
        "NoOfObfuscatedChar",
        "ObfuscationRatio",
        "NoOfLettersInURL",
        "LetterRatioInURL",
        "NoOfDegitsInURL",
        "DegitRatioInURL",
        "NoOfEqualsInURL",
        "NoOfQMarkInURL",
        "NoOfAmpersandInURL",
        "NoOfOtherSpecialCharsInURL",
        "SpacialCharRatioInURL",
        "IsHTTPS",
        "LineOfCode",
        "LargestLineLength",
        "HasTitle",
        "HasFavicon",
        "Robots",
        "IsResponsive",
        "NoOfURLRedirect",
        "NoOfSelfRedirect",
        "HasDescription",
        "NoOfPopup",
        "NoOfiFrame",
        "HasExternalFormSubmit",
        "HasSocialNet",
        "HasSubmitButton",
        "HasHiddenFields",
        "HasPasswordField",
        "Bank",
        "Pay",
        "Crypto",
        "HasCopyrightInfo",
        "NoOfImage",
        "NoOfCSS",
        "NoOfJS",
        "NoOfSelfRef",
        "NoOfEmptyRef",
        "NoOfExternalRef",
    ]

    def predict_url(self, url: str, model_type: str = "xgboost") -> dict[str, Any]:
        """
        Predict if URL is phishing.

        Args:
            url: URL to analyze
            model_type: One of 'xgboost', 'random_forest', or 'distilbert'

        Returns:
            Dictionary with predictions and metadata
        """
        url_normalized = clean_text(url)
        if not url_normalized:
            raise ValueError("URL cannot be empty")

        logger.info(f"Model type requested: {model_type}")

        if model_type == "distilbert":
            return self._predict_url_distilbert(url_normalized)
        # Default behavior for xgboost and random_forest
        return self._predict_url_tree_models(url_normalized, model_type)

    def _extract_distilbert_features(self, url: str) -> tuple[float, float, float, float, list[tuple[str, float]]]:
        """Extract the 4 features needed for DistilBERT: URLSimilarityIndex, IsHTTPS, URLCharProb, CharContinuationRate."""
        top_similar_domains = self._find_top_k_similar_domains(
            url,
            top_k=self._DISTILBERT_TOP_SIMILAR_K,
            length_window=self._DISTILBERT_USI_LENGTH_WINDOW,
            candidate_limit=self._DISTILBERT_USI_CANDIDATE_LIMIT,
        )
        url_similarity_index = top_similar_domains[0][1] if top_similar_domains else 0.0
        https_flag = float(1 if is_https(url) else 0)
        url_char_prob = calculate_url_char_prob(url, self._url_char_prob_model)
        char_continuation_rate = calculate_char_continuation_rate(url)

        return url_similarity_index, https_flag, url_char_prob, char_continuation_rate, top_similar_domains

    def _build_distilbert_text_input(
        self,
        url: str,
        url_similarity_index: float,
        https_flag: float,
        url_char_prob: float,
        continuation_rate: float,
    ) -> str:
        # Match notebook-style URL preprocessing used by CSV URL pipeline.
        url_text_clean = clean_text_notebook_style(url)
        return (
            url_text_clean
            + " URLSimilarityIndex="
            + str(url_similarity_index)
            + " IsHTTPS="
            + str(https_flag)
            + " URLCharProb="
            + str(url_char_prob)
            + " CharContinuationRate="
            + str(continuation_rate)
        )

    def _predict_url_distilbert(self, url: str) -> dict[str, Any]:
        """Predict URL using DistilBERT transformer model."""
        if not TRANSFORMERS_AVAILABLE:
            logger.error("transformers library not available for DistilBERT")
            raise RuntimeError("DistilBERT model requires transformers library. Please install it.")

        try:
            if self._distilbert_tokenizer is None or self._distilbert_model is None or self._distilbert_device is None:
                self._load_distilbert_assets()

            if self._distilbert_tokenizer is None or self._distilbert_model is None or self._distilbert_device is None:
                raise RuntimeError(f"DistilBERT assets are not available in {self._distilbert_model_dir}")

            # Extract the 4 features for DistilBERT
            (
                url_similarity_index,
                https_flag,
                url_char_prob,
                char_continuation_rate,
                top_similar_domains,
            ) = self._extract_distilbert_features(url)

            # Log the URL before using the model
            logger.info(f"DistilBERT URL input: {url}")
            logger.info(
                "DistilBERT extracted features - URLSimilarityIndex: %.6f, IsHTTPS: %s, URLCharProb: %.6f, CharContinuationRate: %.6f",
                url_similarity_index,
                int(https_flag),
                url_char_prob,
                char_continuation_rate,
            )

            # Build model input string exactly like notebook evaluation path.
            url_with_features = self._build_distilbert_text_input(
                url=url,
                url_similarity_index=url_similarity_index,
                https_flag=https_flag,
                url_char_prob=url_char_prob,
                continuation_rate=char_continuation_rate,
            )

            inputs = self._distilbert_tokenizer(
                url_with_features,
                padding="max_length",
                truncation=True,
                max_length=self._DISTILBERT_MAX_LENGTH,
                return_tensors="pt",
            )
            inputs = {key: val.to(self._distilbert_device) for key, val in inputs.items()}

            # Inference
            with torch.no_grad():
                outputs = self._distilbert_model(**inputs)
                logits = outputs.logits
                probs = torch.softmax(logits, dim=-1)

            # Extract prediction
            prediction = 1 - int(torch.argmax(logits, dim=-1).item())
            prob_legitimate = 1 - float(probs[0, 0].item())
            prob_fraud = 1 - float(probs[0, 1].item())
            confidence = prob_fraud if prediction == 1 else prob_legitimate

            label = "Fraud" if prediction == 1 else "Legitimate"
            uncertain = bool(max(prob_fraud, prob_legitimate) < 0.6)
            preferred_scheme = "https" if int(https_flag) == 1 else "http"

            top_similar_urls = [
                {
                    "similar_url": domain
                    if str(domain).startswith(("http://", "https://"))
                    else f"{preferred_scheme}://{domain}",
                    "URLSimilarityIndex": round(score, 6),
                }
                for domain, score in top_similar_domains
            ]

            features = {
                "URLSimilarityIndex": round(url_similarity_index, 6),
                "IsHTTPS": int(https_flag),
                "URLCharProb": round(url_char_prob, 6),
                "CharContinuationRate": round(char_continuation_rate, 6),
                "top_similar_urls": top_similar_urls,
            }

            logger.info(f"DistilBERT prediction: {label} (confidence: {confidence:.6f})")

            return {
                "predictions": [prediction],
                "labels": [label],
                "confidence_scores": [round(confidence, 6)],
                "prob_fraud": round(prob_fraud, 6),
                "prob_legitimate": round(prob_legitimate, 6),
                "phishing_probability": round(prob_fraud, 6),
                "uncertain_flags": [uncertain],
                "model_used": "distilbert",
                "features": features,
                "top_similar_urls": top_similar_urls,
                "original_data": {"features": features},
            }
        except Exception as e:
            logger.error(f"DistilBERT prediction failed: {e}")
            raise RuntimeError(f"DistilBERT model inference failed: {e!s}")

    def predict_url_csv_distilbert(
        self,
        df: pd.DataFrame,
        url_column: str = "URL",
        batch_size: int = _DISTILBERT_BATCH_SIZE,
    ) -> dict[str, Any]:
        """Run batched DistilBERT inference for URL CSV data with engineered features."""
        if not TRANSFORMERS_AVAILABLE:
            raise RuntimeError("DistilBERT model requires transformers library. Please install it.")

        required_columns = [
            url_column,
            "URLSimilarityIndex",
            "IsHTTPS",
            "URLCharProb",
            "CharContinuationRate",
        ]
        missing_columns = [col for col in required_columns if col not in df.columns]
        if missing_columns:
            raise ValueError("Missing required columns for DistilBERT URL CSV: " + ", ".join(missing_columns))

        if self._distilbert_tokenizer is None or self._distilbert_model is None or self._distilbert_device is None:
            self._load_distilbert_assets()

        if self._distilbert_tokenizer is None or self._distilbert_model is None or self._distilbert_device is None:
            raise RuntimeError(f"DistilBERT assets are not available in {self._distilbert_model_dir}")

        df_work = df.copy()
        df_work[url_column] = df_work[url_column].astype(str).fillna("")

        for col in ["URLSimilarityIndex", "IsHTTPS", "URLCharProb", "CharContinuationRate"]:
            df_work[col] = pd.to_numeric(df_work[col], errors="coerce")

        if df_work[["URLSimilarityIndex", "IsHTTPS", "URLCharProb", "CharContinuationRate"]].isnull().any().any():
            raise ValueError(
                "Feature columns contain non-numeric or missing values: "
                "URLSimilarityIndex, IsHTTPS, URLCharProb, CharContinuationRate"
            )

        # Match notebook URL preprocessing: clean URL text, then append feature tokens as raw strings.
        url_text = df_work[url_column].apply(clean_text_notebook_style)
        texts = (
            url_text
            + " URLSimilarityIndex="
            + df_work["URLSimilarityIndex"].astype(str)
            + " IsHTTPS="
            + df_work["IsHTTPS"].astype(str)
            + " URLCharProb="
            + df_work["URLCharProb"].astype(str)
            + " CharContinuationRate="
            + df_work["CharContinuationRate"].astype(str)
        ).tolist()

        predictions: list[int] = []
        labels: list[str] = []
        confidence_scores: list[float] = []
        prob_fraud_scores: list[float] = []
        prob_legitimate_scores: list[float] = []

        with torch.no_grad():
            for start_idx in range(0, len(texts), batch_size):
                batch_texts = texts[start_idx : start_idx + batch_size]
                inputs = self._distilbert_tokenizer(
                    batch_texts,
                    padding=True,
                    truncation=True,
                    max_length=self._DISTILBERT_MAX_LENGTH,
                    return_tensors="pt",
                )
                inputs = {key: val.to(self._distilbert_device) for key, val in inputs.items()}
                outputs = self._distilbert_model(**inputs)
                logits = outputs.logits
                probs = torch.softmax(logits, dim=-1)

                batch_argmax = torch.argmax(logits, dim=-1).detach().cpu().numpy()
                batch_predictions = (1 - batch_argmax).astype(int)

                probs_np = probs.detach().cpu().numpy()
                batch_prob_legitimate = 1 - probs_np[:, 0]
                batch_prob_fraud = 1 - probs_np[:, 1]

                for idx, prediction in enumerate(batch_predictions):
                    prediction_int = int(prediction)
                    prob_legitimate = float(batch_prob_legitimate[idx])
                    prob_fraud = float(batch_prob_fraud[idx])
                    confidence = prob_fraud if prediction_int == 1 else prob_legitimate

                    predictions.append(prediction_int)
                    labels.append("Fraud" if prediction_int == 1 else "Legitimate")
                    confidence_scores.append(round(confidence, 6))
                    prob_fraud_scores.append(round(prob_fraud, 6))
                    prob_legitimate_scores.append(round(prob_legitimate, 6))

        uncertain_flags = [
            bool(max(fraud, legit) < 0.6)
            for fraud, legit in zip(prob_fraud_scores, prob_legitimate_scores, strict=False)
        ]

        return {
            "predictions": predictions,
            "labels": labels,
            "confidence_scores": confidence_scores,
            "prob_fraud_scores": prob_fraud_scores,
            "prob_legitimate_scores": prob_legitimate_scores,
            "uncertain_flags": uncertain_flags,
            "model_used": "distilbert",
        }

    def predict_distilbert_text_csv_batch(
        self,
        texts: list[str],
        source_type: Literal["email", "sms", "text"] = "text",
        batch_size: int = _DISTILBERT_BATCH_SIZE,
    ) -> dict[str, Any]:
        """Run batched DistilBERT inference for text inputs aligned with notebook preprocessing."""
        return self._predict_transformer_text_batch(
            texts=texts,
            model_type="distilbert",
            source_type=source_type,
            batch_size=batch_size,
        )

    def _load_phishing_url_csv_tree_model(self, model_type: str, schema_variant: str):
        model_candidates = {
            "phishdataset_raw": {
                "random_forest": ["PhishDataset_balanced_random_forest"],
                "xgboost": ["PhishDataset_balanced_xgboost"],
            },
            "phiusiil_features": {
                "random_forest": ["PhiUSIILPhishingURL_random_forest"],
                "xgboost": ["PhiUSIILPhishingURL_xgboost"],
            },
        }

        candidates = model_candidates.get(schema_variant, {}).get(model_type, [])
        for model_name in candidates:
            try:
                model = self.registry.load_model(model_name)
                return model, model_name
            except FileNotFoundError:
                logger.warning("Phishing URL CSV model not found: %s", model_name)
                continue

        raise FileNotFoundError(
            f"No trained model artifact found for schema '{schema_variant}' and model_type '{model_type}'"
        )

    def _resolve_stratified_test_size(self, labels: pd.Series, requested_test_size: float = 0.2) -> float | None:
        """Return a valid stratified test-size ratio, or None when stratification is not feasible."""
        if labels.empty:
            return None

        class_counts = labels.value_counts()
        n_samples = int(labels.shape[0])
        n_classes = int(class_counts.shape[0])

        if n_classes < 2:
            return None
        if int(class_counts.min()) < 2:
            return None

        requested = min(max(float(requested_test_size), 0.05), 0.95)
        n_test_requested = math.ceil(n_samples * requested)

        min_test = n_classes
        max_test = n_samples - n_classes
        if max_test < min_test:
            return None

        n_test = min(max(n_test_requested, min_test), max_test)
        return n_test / n_samples

    def benchmark_phishdataset_url_tree_model(
        self,
        df: pd.DataFrame,
        model_type: Literal["random_forest", "xgboost"],
        url_column: str = "URLs",
        label_column: str = "Labels",
        requested_test_size: float = 0.2,
    ) -> dict[str, Any]:
        """Train/evaluate using notebook-like PhishDataset settings and return full-row predictions."""
        from sklearn.metrics import (
            accuracy_score,
            confusion_matrix,
            f1_score,
            precision_score,
            recall_score,
            roc_auc_score,
        )
        from sklearn.model_selection import train_test_split

        if url_column not in df.columns:
            raise ValueError(f"Missing URL column '{url_column}' for PhishDataset benchmarking")
        if label_column not in df.columns:
            raise ValueError(f"Missing label column '{label_column}' for PhishDataset benchmarking")

        df_work = df[[url_column, label_column]].copy()
        if df_work.empty:
            return {
                "predictions": [],
                "prob_fraud_scores": [],
                "confidence_scores": [],
                "metrics": {
                    "accuracy": 0.0,
                    "precision": 0.0,
                    "recall": 0.0,
                    "f1_score": 0.0,
                    "auc_score": None,
                },
                "confusion_matrix": {"tn": 0, "fp": 0, "fn": 0, "tp": 0},
                "model_used": f"notebook_retrained_{model_type}",
                "evaluation_mode": "holdout_split",
                "evaluation_rows": 0,
            }

        labels_numeric = pd.to_numeric(df_work[label_column], errors="coerce")
        invalid_labels = labels_numeric.isna() | (~labels_numeric.isin([0, 1]))
        if invalid_labels.any():
            invalid_indices = labels_numeric.index[invalid_labels].tolist()[:5]
            raise ValueError(
                f"PhishDataset labels must be binary values 0/1. Invalid row indices sample: {invalid_indices}"
            )

        labels = labels_numeric.astype(int)
        urls = df_work[url_column].fillna("").astype(str)
        feature_rows = [_extract_phishdataset_url_features(url) for url in urls.tolist()]
        features = pd.DataFrame(feature_rows, index=df_work.index)
        features = features[self._PHISHDATASET_URL_FEATURE_NAMES]

        test_size = self._resolve_stratified_test_size(labels, requested_test_size=requested_test_size)

        def _extract_fraud_probabilities(model_instance, feature_matrix: pd.DataFrame) -> np.ndarray:
            if hasattr(model_instance, "predict_proba"):
                probabilities = model_instance.predict_proba(feature_matrix)
                classes = [int(value) for value in list(getattr(model_instance, "classes_", []))]
                if 1 in classes:
                    fraud_index = classes.index(1)
                elif probabilities.shape[1] > 1:
                    fraud_index = 1
                else:
                    fraud_index = 0
                return probabilities[:, fraud_index].astype(float)

            raw_preds = model_instance.predict(feature_matrix)
            return np.array(raw_preds, dtype=float)

        if test_size is None:
            logger.warning(
                "Stratified holdout split is not feasible for PhishDataset benchmarking; "
                "falling back to existing artifact inference path"
            )
            fallback_result = self.predict_url_csv_tree_models(
                df=df_work[[url_column]],
                model_type=model_type,
                schema_variant="phishdataset_raw",
                url_column=url_column,
            )

            y_true_full = labels.to_numpy(dtype=int)
            y_pred_full = np.array(fallback_result["predictions"], dtype=int)
            y_prob_full = np.array(fallback_result["prob_fraud_scores"], dtype=float)

            accuracy = float(accuracy_score(y_true_full, y_pred_full)) if len(y_true_full) > 0 else 0.0
            precision = (
                float(precision_score(y_true_full, y_pred_full, zero_division=0)) if len(y_true_full) > 0 else 0.0
            )
            recall = float(recall_score(y_true_full, y_pred_full, zero_division=0)) if len(y_true_full) > 0 else 0.0
            f1 = float(f1_score(y_true_full, y_pred_full, zero_division=0)) if len(y_true_full) > 0 else 0.0

            auc_score = None
            if len(np.unique(y_true_full)) == 2:
                try:
                    auc_score = float(roc_auc_score(y_true_full, y_prob_full))
                except Exception:
                    auc_score = None

            if len(y_true_full) > 0:
                tn, fp, fn, tp = confusion_matrix(y_true_full, y_pred_full, labels=[0, 1]).ravel()
            else:
                tn = fp = fn = tp = 0

            confidence_scores = np.where(y_pred_full == 1, y_prob_full, 1.0 - y_prob_full)
            return {
                "predictions": y_pred_full.astype(int).tolist(),
                "prob_fraud_scores": [float(value) for value in y_prob_full.tolist()],
                "confidence_scores": [float(value) for value in confidence_scores.tolist()],
                "metrics": {
                    "accuracy": accuracy,
                    "precision": precision,
                    "recall": recall,
                    "f1_score": f1,
                    "auc_score": auc_score,
                },
                "confusion_matrix": {
                    "tn": int(tn),
                    "fp": int(fp),
                    "fn": int(fn),
                    "tp": int(tp),
                },
                "model_used": str(fallback_result.get("model_used", f"fallback_{model_type}")),
                "evaluation_mode": "full_dataset_fallback",
                "evaluation_rows": len(y_true_full),
            }

        X_train, X_eval, y_train, y_eval = train_test_split(
            features,
            labels,
            test_size=test_size,
            random_state=42,
            stratify=labels,
        )

        if model_type == "random_forest":
            model = RandomForestClassifier(n_estimators=100, random_state=42, n_jobs=-1)
        else:
            negative_count = int((y_train == 0).sum())
            positive_count = int((y_train == 1).sum())
            scale_pos_weight = (negative_count / positive_count) if positive_count > 0 else 1.0
            model = xgb.XGBClassifier(
                n_estimators=100,
                random_state=42,
                n_jobs=-1,
                scale_pos_weight=scale_pos_weight,
                eval_metric="logloss",
                use_label_encoder=False,
            )

        model.fit(X_train, y_train)

        y_pred_eval = np.array(model.predict(X_eval), dtype=int)
        y_prob_eval = _extract_fraud_probabilities(model, X_eval)

        accuracy = float(accuracy_score(y_eval, y_pred_eval))
        precision = float(precision_score(y_eval, y_pred_eval, zero_division=0))
        recall = float(recall_score(y_eval, y_pred_eval, zero_division=0))
        f1 = float(f1_score(y_eval, y_pred_eval, zero_division=0))

        auc_score = None
        if len(np.unique(y_eval)) == 2:
            try:
                auc_score = float(roc_auc_score(y_eval, y_prob_eval))
            except Exception:
                auc_score = None

        tn, fp, fn, tp = confusion_matrix(y_eval, y_pred_eval, labels=[0, 1]).ravel()

        y_pred_full = np.array(model.predict(features), dtype=int)
        y_prob_full = _extract_fraud_probabilities(model, features)
        confidence_scores = np.where(y_pred_full == 1, y_prob_full, 1.0 - y_prob_full)

        return {
            "predictions": y_pred_full.astype(int).tolist(),
            "prob_fraud_scores": [float(value) for value in y_prob_full.tolist()],
            "confidence_scores": [float(value) for value in confidence_scores.tolist()],
            "metrics": {
                "accuracy": accuracy,
                "precision": precision,
                "recall": recall,
                "f1_score": f1,
                "auc_score": auc_score,
            },
            "confusion_matrix": {
                "tn": int(tn),
                "fp": int(fp),
                "fn": int(fn),
                "tp": int(tp),
            },
            "model_used": f"notebook_retrained_{model_type}",
            "evaluation_mode": "holdout_split",
            "evaluation_rows": len(y_eval),
        }

    def predict_url_csv_tree_models(
        self,
        df: pd.DataFrame,
        model_type: Literal["random_forest", "xgboost"],
        schema_variant: Literal["phishdataset_raw", "phiusiil_features"],
        url_column: str = "URL",
    ) -> dict[str, Any]:
        """Run phishing URL CSV inference for Random Forest/XGBoost across both notebook schemas."""
        model, resolved_model_name = self._load_phishing_url_csv_tree_model(model_type, schema_variant)

        if schema_variant == "phishdataset_raw":
            if url_column not in df.columns:
                raise ValueError(f"Missing URL column '{url_column}' for raw URL CSV inference")

            urls = df[url_column].astype(str).fillna("")
            feature_rows = [_extract_phishdataset_url_features(url) for url in urls.tolist()]
            features = pd.DataFrame(feature_rows, index=df.index)
            features = features[self._PHISHDATASET_URL_FEATURE_NAMES]
        else:
            missing_columns = [column for column in self._URL_FEATURE_NAMES if column not in df.columns]
            if missing_columns:
                raise ValueError(
                    "CSV schema mismatch for PhiUSIIL URL models. Missing required columns: "
                    + ", ".join(missing_columns)
                )

            features = df[self._URL_FEATURE_NAMES].copy()
            for column in self._URL_FEATURE_NAMES:
                features[column] = pd.to_numeric(features[column], errors="coerce")

            if features.isnull().any().any():
                raise ValueError("PhiUSIIL feature columns contain non-numeric or missing values required by the model")

        raw_predictions = model.predict(features)

        if hasattr(model, "predict_proba"):
            probabilities = model.predict_proba(features)
            classes = [int(value) for value in list(getattr(model, "classes_", []))]

            fraud_class = 0 if schema_variant == "phiusiil_features" else 1

            if fraud_class in classes:
                fraud_index = classes.index(fraud_class)
                prob_fraud_scores = probabilities[:, fraud_index].astype(float)
            elif probabilities.shape[1] > 1:
                prob_fraud_scores = probabilities[:, 1].astype(float)
            else:
                prob_fraud_scores = probabilities[:, 0].astype(float)
        else:
            prob_fraud_scores = np.array(raw_predictions, dtype=float)

        if schema_variant == "phiusiil_features":
            predictions = np.array([0 if int(value) == 1 else 1 for value in raw_predictions], dtype=int)
        else:
            predictions = np.array([int(value) for value in raw_predictions], dtype=int)

        prob_legitimate_scores = 1.0 - prob_fraud_scores
        confidence_scores = np.where(predictions == 1, prob_fraud_scores, prob_legitimate_scores)
        labels = ["Fraud" if prediction == 1 else "Legitimate" for prediction in predictions.tolist()]
        uncertain_flags = [
            bool(max(fraud, legit) < 0.6)
            for fraud, legit in zip(prob_fraud_scores, prob_legitimate_scores, strict=False)
        ]

        return {
            "predictions": predictions.astype(int).tolist(),
            "labels": labels,
            "confidence_scores": [round(float(value), 6) for value in confidence_scores.tolist()],
            "prob_fraud_scores": [round(float(value), 6) for value in prob_fraud_scores.tolist()],
            "prob_legitimate_scores": [round(float(value), 6) for value in prob_legitimate_scores.tolist()],
            "uncertain_flags": uncertain_flags,
            "model_used": resolved_model_name,
            "schema_variant": schema_variant,
        }

    def _predict_url_tree_models(self, url: str, preferred_model: str = "xgboost") -> dict[str, Any]:
        """Predict URL using tree-based models (XGBoost or Random Forest)."""
        # Log the URL before using the model
        logger.info(f"Tree model URL input: {url}")

        # Determine model loading order
        if preferred_model == "random_forest":
            model_order = ["PhiUSIILPhishingURL_random_forest", "PhiUSIILPhishingURL_xgboost"]
        else:  # xgboost is default
            model_order = ["PhiUSIILPhishingURL_xgboost", "PhiUSIILPhishingURL_random_forest"]

        model = None
        loaded_model_name = None

        for model_name in model_order:
            try:
                model = self.registry.load_model(model_name)
                loaded_model_name = model_name
                logger.info(f"URL prediction using model: {loaded_model_name}")
                break
            except FileNotFoundError:
                logger.debug(f"Model not found: {model_name}, trying next variant")
                continue
        else:
            logger.warning("No URL phishing model found, using fallback random_forest")
            model = self._get_fallback_model("random_forest")
            loaded_model_name = "fallback_random_forest"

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
            "model_used": loaded_model_name,
            "original_data": {"features": {"url_length": len(url), "has_https": url.startswith("https")}},
        }

    def predict_text(
        self,
        text: str,
        text_type: Literal["text", "email", "sms"] = "text",
        model_type: str | None = None,
    ) -> dict[str, Any]:
        _ = text_type
        if model_type not in {None, "distilbert"}:
            raise ValueError("Only DistilBERT is supported for single text prediction")

        result = self.predict_distilbert_text_csv_batch([text], source_type="text")
        suspicious_keywords: list[str] = []
        if result["predictions"] and result["predictions"][0] == 1:
            keyword_list = ["urgent", "verify", "suspended", "confirm", "click", "password", "bank", "account"]
            suspicious_keywords = [kw for kw in keyword_list if kw in text.lower()]

        result["suspicious_keywords"] = suspicious_keywords
        return result

    def predict_email_csv_batch(self, texts: list[str], model_type: str = "tfidf") -> dict[str, Any]:
        """Run vectorized phishing-email inference for a batch of texts."""
        if model_type not in {"random_forest", "tfidf", "distilbert"}:
            raise ValueError(
                "Unsupported model_type for phishing_email CSV inference. "
                "Supported values: random_forest, tfidf, distilbert."
            )

        if not texts:
            return {
                "predictions": [],
                "labels": [],
                "confidence_scores": [],
                "prob_fraud_scores": [],
                "prob_legitimate_scores": [],
                "uncertain_flags": [],
                "model_used": f"email_{model_type}",
            }

        normalized_texts = [str(text) for text in texts]

        if model_type == "distilbert":
            return self.predict_distilbert_text_csv_batch(
                normalized_texts,
                source_type="email",
            )

        threshold = 0.5
        if model_type == "random_forest":
            email_bundle = self._load_email_random_forest_bundle()
            model = email_bundle["model"]
            vectorizer = email_bundle["vectorizer"]
            threshold_candidate = email_bundle.get("threshold")
            if isinstance(threshold_candidate, (int, float)):
                threshold = float(threshold_candidate)
            features = vectorizer.transform(normalized_texts)
            model_used = str(email_bundle.get("model_used", "email_random_forest_dataset2"))
        else:
            try:
                email_bundle = self.registry.load_model("email")
            except FileNotFoundError:
                logger.warning("Model email not found, using fallback for CSV email inference")
                email_bundle = None

            if isinstance(email_bundle, dict) and "vectorizer" in email_bundle and "model" in email_bundle:
                vectorizer = email_bundle["vectorizer"]
                model = email_bundle["model"]
                threshold_candidate = email_bundle.get("threshold")
                if isinstance(threshold_candidate, (int, float)):
                    threshold = float(threshold_candidate)
                features = vectorizer.transform(normalized_texts)
                model_used = "email_tfidf"
            else:
                model = email_bundle if email_bundle is not None else self._get_fallback_model("logistic_regression")
                feature_rows = [self._extract_text_features(text) for text in normalized_texts]
                features = np.array(feature_rows)
                model_used = "fallback_logistic_regression_email"

        if hasattr(model, "predict_proba"):
            fraud_probs = model.predict_proba(features)[:, 1].astype(float)
            predictions = (fraud_probs >= threshold).astype(int)
        else:
            predictions = np.array(model.predict(features), dtype=int)
            fraud_probs = predictions.astype(float)

        legit_probs = 1.0 - fraud_probs
        confidence_scores = np.where(predictions == 1, fraud_probs, legit_probs)
        labels = ["Fraud" if prediction == 1 else "Legitimate" for prediction in predictions.tolist()]
        uncertain_flags = [
            bool(max(fraud, legit) < 0.6) for fraud, legit in zip(fraud_probs, legit_probs, strict=False)
        ]

        return {
            "predictions": predictions.astype(int).tolist(),
            "labels": labels,
            "confidence_scores": [round(float(value), 6) for value in confidence_scores.tolist()],
            "prob_fraud_scores": [round(float(value), 6) for value in fraud_probs.tolist()],
            "prob_legitimate_scores": [round(float(value), 6) for value in legit_probs.tolist()],
            "uncertain_flags": uncertain_flags,
            "model_used": model_used,
        }

    def predict_sms_csv_batch(self, texts: list[str], model_type: str = "distilbert") -> dict[str, Any]:
        """Run phishing-SMS inference for a batch of texts."""
        if model_type not in {"distilbert", "tinybert", "electra_small_discriminator"}:
            raise ValueError(
                "Unsupported model_type for phishing_sms CSV inference. "
                "Supported values: distilbert, tinybert, electra_small_discriminator."
            )

        normalized_texts = [str(text) for text in texts]
        return self._predict_transformer_text_batch(
            texts=normalized_texts,
            model_type=model_type,
            source_type="sms",
        )


_service: PredictionService | None = None


def get_prediction_service() -> PredictionService:
    global _service
    if _service is None:
        _service = PredictionService()
    return _service
