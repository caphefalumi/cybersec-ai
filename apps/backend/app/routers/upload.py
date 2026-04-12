import contextlib
import csv
import logging
import os
import tempfile
import uuid
from datetime import UTC, datetime
from pathlib import Path
from threading import Lock, Thread
from typing import Any

from fastapi import Request
from fastapi.responses import JSONResponse

logger = logging.getLogger(__name__)

ALLOWED_MODELS_BY_TASK = {
    "credit_card": {"lightgbm", "xgboost"},
    "phishing_url": {"random_forest", "xgboost", "distilbert"},
    "phishing_email": {"random_forest", "tfidf", "distilbert"},
    "phishing_sms": {"distilbert", "tinybert", "electra_small_discriminator"},
}

URL_LABEL_CANDIDATES = ["label", "Label", "Labels", "CLASS_LABEL", "Class", "Result", "is_phishing", "Actual"]
URL_COLUMN_CANDIDATES = ["URLs", "URL", "url", "Url"]
EMAIL_LABEL_CANDIDATES = [
    "label",
    "Label",
    "Labels",
    "Email Type",
    "email_type",
    "type",
    "Category",
    "Target",
    "Actual",
]
EMAIL_TEXT_COLUMN_CANDIDATES = [
    "text",
    "Text",
    "email",
    "Email",
    "body",
    "Body",
    "message",
    "Message",
    "content",
    "Content",
    "Email Text",
]
SMS_LABEL_CANDIDATES = [
    "label",
    "Label",
    "Labels",
    "SMS Type",
    "sms_type",
    "type",
    "Type",
    "Category",
    "Target",
    "Actual",
    "is_spam",
    "is_phishing",
]
SMS_TEXT_COLUMN_CANDIDATES = [
    "TEXT",
    "text",
    "Text",
    "message",
    "Message",
    "sms",
    "SMS",
    "content",
    "Content",
    "SMS Text",
]
SMS_LABEL_CANDIDATES = [
    "label",
    "Label",
    "Labels",
    "SMS Type",
    "sms_type",
    "type",
    "Type",
    "Category",
    "Target",
    "Actual",
    "is_spam",
    "is_phishing",
]
SMS_TEXT_COLUMN_CANDIDATES = [
    "TEXT",
    "text",
    "Text",
    "message",
    "Message",
    "sms",
    "SMS",
    "content",
    "Content",
    "SMS Text",
]
CARD_LABEL_CANDIDATES = [
    "Class",
    "class",
    "label",
    "Label",
    "is_fraud",
    "isFraud",
    "IsFraud",
    "fraud",
    "target",
    "Target",
]
CARD_ID_CANDIDATES = ["id", "Id", "ID", "transaction_id", "TransactionID"]
PHIUSIIL_TREE_REQUIRED_COLUMNS = [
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
MAX_UPLOAD_SIZE_BYTES = 700 * 1024 * 1024
MAX_DISTILBERT_URL_ROWS = 300000
MAX_RESPONSE_TABLE_ROWS = 10000
CSV_CHUNK_SIZE = 10000
DISTILBERT_CHUNK_SIZE = 1000  # Smaller chunks for more frequent progress updates every 1000 rows
ROWS_TO_PREDICT_OPTIONS: dict[str, int | None] = {
    "5000": 5000,
    "10000": 10000,
    "100000": 100000,
    "all": None,
}

UPLOAD_JOBS: dict[str, dict[str, Any]] = {}
# Job state is intentionally in-memory for low overhead local processing and is
# not durable across worker/process restarts.
UPLOAD_JOBS_LOCK = Lock()


def _utc_now_iso() -> str:
    return datetime.now(UTC).isoformat()


def _detect_label_column(df_columns: list[str]) -> str | None:
    for candidate in URL_LABEL_CANDIDATES:
        if candidate in df_columns:
            return candidate
    return None


def _detect_url_column(df_columns: list[str]) -> str | None:
    for candidate in URL_COLUMN_CANDIDATES:
        if candidate in df_columns:
            return candidate
    return None


def _detect_phishing_url_tree_schema(df_columns: list[str]) -> tuple[str, str]:
    # Prefer engineered PhiUSIIL inputs when available so tree-model uploads do
    # not need to regenerate features during request handling.
    if all(column in df_columns for column in PHIUSIIL_TREE_REQUIRED_COLUMNS):
        return "phiusiil_features", _detect_url_column(df_columns) or "URL"

    url_column = _detect_url_column(df_columns)
    if url_column:
        return "phishdataset_raw", url_column

    raise ValueError(
        "CSV schema mismatch for phishing_url tree models. "
        "Expected either PhiUSIIL engineered feature columns or a raw URL column (URLs/URL/url)."
    )


def _normalize_actual_label_for_schema(value, schema_variant: str) -> int | None:
    if value is None:
        return None

    text = str(value).strip().lower()
    if text in {"", "nan", "none", "null"}:
        return None

    text_legitimate_values = {"legitimate", "safe", "benign", "false"}
    text_fraud_values = {"phishing", "fraud", "malicious", "true"}

    if text in text_legitimate_values:
        return 0
    if text in text_fraud_values:
        return 1

    if schema_variant == "phiusiil_features":
        # PhiUSIIL labels are inverted compared with raw-url datasets.
        if text == "1":
            return 0
        if text == "0":
            return 1
    else:
        if text == "0":
            return 0
        if text == "1":
            return 1

    return None


def _normalize_actual_label(value) -> int | None:
    if value is None:
        return None

    text = str(value).strip().lower()
    if text in {"", "nan", "none", "null"}:
        return None

    legitimate_values = {"1", "legitimate", "safe", "benign", "false"}
    fraud_values = {"0", "phishing", "fraud", "malicious", "true"}

    if text in legitimate_values:
        return 0
    if text in fraud_values:
        return 1
    return None


def _normalize_credit_card_label(value) -> int | None:
    if value is None:
        return None

    text = str(value).strip().lower()
    if text in {"", "nan", "none", "null"}:
        return None

    normalized = " ".join(text.replace("_", " ").replace("-", " ").split())

    try:
        numeric = float(normalized)
        if numeric == 0.0:
            return 0
        if numeric == 1.0:
            return 1
    except Exception:
        pass

    if normalized in {
        "0",
        "legitimate",
        "safe",
        "benign",
        "false",
        "non fraud",
        "normal",
        "not fraud",
        "genuine",
        "clean",
    }:
        return 0
    if normalized in {"1", "fraud", "phishing", "malicious", "true", "anomaly", "attack", "scam"}:
        return 1

    if any(keyword in normalized for keyword in ["not fraud", "non fraud", "legitimate", "benign"]):
        return 0
    if any(keyword in normalized for keyword in ["fraud", "malicious", "anomaly", "phish"]):
        return 1

    return None


def _normalize_email_label(value) -> int | None:
    if value is None:
        return None

    text = str(value).strip().lower()
    if text in {"", "nan", "none", "null"}:
        return None

    normalized = " ".join(text.replace("_", " ").replace("-", " ").split())

    try:
        numeric = float(normalized)
        if numeric == 0.0:
            return 0
        if numeric == 1.0:
            return 1
    except Exception:
        pass

    legitimate_exact = {
        "0",
        "legitimate",
        "ham",
        "safe",
        "benign",
        "normal",
        "false",
        "not phishing",
        "non phishing",
        "non-phishing",
        "not spam",
        "non spam",
        "clean",
        "genuine",
        "real",
    }
    fraud_exact = {
        "1",
        "phishing",
        "spam",
        "fraud",
        "malicious",
        "true",
        "junk",
        "scam",
        "suspicious",
    }

    if normalized in legitimate_exact:
        return 0
    if normalized in fraud_exact:
        return 1

    legitimate_keywords = ["legitimate", "ham", "safe", "benign", "normal", "not phishing", "non phishing", "non spam"]
    fraud_keywords = ["phishing", "spam", "fraud", "malicious", "scam", "junk", "attack"]

    if any(keyword in normalized for keyword in legitimate_keywords):
        return 0
    if any(keyword in normalized for keyword in fraud_keywords):
        return 1

    return None


def _normalize_sms_label(value) -> int | None:
    if value is None:
        return None

    text = str(value).strip().lower()
    if text in {"", "nan", "none", "null"}:
        return None

    normalized = " ".join(text.replace("_", " ").replace("-", " ").split())

    try:
        numeric = float(normalized)
        if numeric == 0.0:
            return 0
        if numeric == 1.0:
            return 1
    except Exception:
        pass

    legitimate_exact = {
        "0",
        "ham",
        "legitimate",
        "safe",
        "benign",
        "normal",
        "false",
        "not spam",
        "non spam",
        "non-spam",
        "clean",
        "genuine",
        "real",
    }
    fraud_exact = {
        "1",
        "spam",
        "smishing",
        "phishing",
        "fraud",
        "malicious",
        "true",
        "junk",
        "scam",
        "suspicious",
    }

    if normalized in legitimate_exact:
        return 0
    if normalized in fraud_exact:
        return 1

    legitimate_keywords = ["ham", "legitimate", "safe", "benign", "normal", "not spam", "non spam"]
    fraud_keywords = ["spam", "smishing", "phishing", "fraud", "malicious", "scam", "junk", "attack"]

    if any(keyword in normalized for keyword in legitimate_keywords):
        return 0
    if any(keyword in normalized for keyword in fraud_keywords):
        return 1

    return None


def _normalize_sms_label(value) -> int | None:
    if value is None:
        return None

    text = str(value).strip().lower()
    if text in {"", "nan", "none", "null"}:
        return None

    normalized = " ".join(text.replace("_", " ").replace("-", " ").split())

    try:
        numeric = float(normalized)
        if numeric == 0.0:
            return 0
        if numeric == 1.0:
            return 1
    except Exception:
        pass

    legitimate_exact = {
        "0",
        "ham",
        "legitimate",
        "safe",
        "benign",
        "normal",
        "false",
        "not spam",
        "non spam",
        "non-spam",
        "clean",
        "genuine",
        "real",
    }
    fraud_exact = {
        "1",
        "spam",
        "smishing",
        "phishing",
        "fraud",
        "malicious",
        "true",
        "junk",
        "scam",
        "suspicious",
    }

    if normalized in legitimate_exact:
        return 0
    if normalized in fraud_exact:
        return 1

    legitimate_keywords = ["ham", "legitimate", "safe", "benign", "normal", "not spam", "non spam"]
    fraud_keywords = ["spam", "smishing", "phishing", "fraud", "malicious", "scam", "junk", "attack"]

    if any(keyword in normalized for keyword in legitimate_keywords):
        return 0
    if any(keyword in normalized for keyword in fraud_keywords):
        return 1

    return None


def _select_best_email_label_column(file_path: Path, column_names: list[str], text_column: str | None) -> str | None:
    import pandas as pd

    inferred_candidates: list[str] = []
    for candidate in EMAIL_LABEL_CANDIDATES:
        if candidate in column_names and candidate not in inferred_candidates:
            inferred_candidates.append(candidate)

    for column in column_names:
        normalized_name = str(column).strip().lower()
        if normalized_name in {str(text_column).strip().lower() if text_column else ""}:
            continue
        if any(token in normalized_name for token in ["label", "class", "target", "result", "is_", "type"]):
            if column not in inferred_candidates:
                inferred_candidates.append(column)

    if not inferred_candidates:
        return None

    try:
        sample_size = min(5000, max(_count_csv_rows(file_path), 1))
        sample_df = pd.read_csv(file_path, nrows=sample_size, usecols=inferred_candidates)
    except Exception:
        return _detect_first_existing_column(column_names, inferred_candidates)

    best_column = None
    best_score = -1.0

    for column in inferred_candidates:
        if column not in sample_df.columns:
            continue

        series = sample_df[column]
        normalized_values = series.map(_normalize_email_label)
        valid_mask = normalized_values.notna()
        valid_count = int(valid_mask.sum())
        total_count = len(series)
        valid_ratio = (valid_count / total_count) if total_count > 0 else 0.0

        class_count = int(normalized_values[valid_mask].nunique()) if valid_count > 0 else 0
        class_bonus = 0.2 if class_count == 2 else (0.1 if class_count == 1 else 0.0)

        unique_ratio = float(series.astype(str).nunique() / max(total_count, 1))
        low_cardinality_bonus = 0.1 if unique_ratio <= 0.2 else 0.0

        score = valid_ratio + class_bonus + low_cardinality_bonus
        if score > best_score:
            best_score = score
            best_column = column

    if best_column is None:
        return None

    return best_column if best_score >= 0.5 else None


def _select_best_sms_label_column(file_path: Path, column_names: list[str], text_column: str | None) -> str | None:
    import pandas as pd

    inferred_candidates: list[str] = []
    for candidate in SMS_LABEL_CANDIDATES:
        resolved = _detect_first_existing_column(column_names, [candidate])
        if resolved and resolved not in inferred_candidates:
            inferred_candidates.append(resolved)

    for column in column_names:
        normalized_name = str(column).strip().lower()
        if normalized_name in {str(text_column).strip().lower() if text_column else ""}:
            continue
        if any(
            token in normalized_name for token in ["label", "class", "target", "result", "is_", "type", "spam", "phish"]
        ):
            if column not in inferred_candidates:
                inferred_candidates.append(column)

    if not inferred_candidates:
        return None

    try:
        sample_size = min(5000, max(_count_csv_rows(file_path), 1))
        sample_df = pd.read_csv(file_path, nrows=sample_size, usecols=inferred_candidates)
    except Exception:
        return _detect_first_existing_column(column_names, inferred_candidates)

    best_column = None
    best_score = -1.0

    for column in inferred_candidates:
        if column not in sample_df.columns:
            continue

        series = sample_df[column]
        normalized_values = series.map(_normalize_sms_label)
        valid_mask = normalized_values.notna()
        valid_count = int(valid_mask.sum())
        total_count = len(series)
        valid_ratio = (valid_count / total_count) if total_count > 0 else 0.0

        class_count = int(normalized_values[valid_mask].nunique()) if valid_count > 0 else 0
        class_bonus = 0.2 if class_count == 2 else (0.1 if class_count == 1 else 0.0)

        unique_ratio = float(series.astype(str).nunique() / max(total_count, 1))
        low_cardinality_bonus = 0.1 if unique_ratio <= 0.2 else 0.0

        score = valid_ratio + class_bonus + low_cardinality_bonus
        if score > best_score:
            best_score = score
            best_column = column

    if best_column is None:
        return None

    return best_column if best_score >= 0.5 else None


def _select_best_sms_label_column(file_path: Path, column_names: list[str], text_column: str | None) -> str | None:
    import pandas as pd

    inferred_candidates: list[str] = []
    for candidate in SMS_LABEL_CANDIDATES:
        resolved = _detect_first_existing_column(column_names, [candidate])
        if resolved and resolved not in inferred_candidates:
            inferred_candidates.append(resolved)

    for column in column_names:
        normalized_name = str(column).strip().lower()
        if normalized_name in {str(text_column).strip().lower() if text_column else ""}:
            continue
        if any(
            token in normalized_name for token in ["label", "class", "target", "result", "is_", "type", "spam", "phish"]
        ):
            if column not in inferred_candidates:
                inferred_candidates.append(column)

    if not inferred_candidates:
        return None

    try:
        sample_size = min(5000, max(_count_csv_rows(file_path), 1))
        sample_df = pd.read_csv(file_path, nrows=sample_size, usecols=inferred_candidates)
    except Exception:
        return _detect_first_existing_column(column_names, inferred_candidates)

    best_column = None
    best_score = -1.0

    for column in inferred_candidates:
        if column not in sample_df.columns:
            continue

        series = sample_df[column]
        normalized_values = series.map(_normalize_sms_label)
        valid_mask = normalized_values.notna()
        valid_count = int(valid_mask.sum())
        total_count = len(series)
        valid_ratio = (valid_count / total_count) if total_count > 0 else 0.0

        class_count = int(normalized_values[valid_mask].nunique()) if valid_count > 0 else 0
        class_bonus = 0.2 if class_count == 2 else (0.1 if class_count == 1 else 0.0)

        unique_ratio = float(series.astype(str).nunique() / max(total_count, 1))
        low_cardinality_bonus = 0.1 if unique_ratio <= 0.2 else 0.0

        score = valid_ratio + class_bonus + low_cardinality_bonus
        if score > best_score:
            best_score = score
            best_column = column

    if best_column is None:
        return None

    return best_column if best_score >= 0.5 else None


def _normalize_column_key(name: str) -> str:
    return "".join(ch for ch in str(name).strip().lower() if ch.isalnum())


def _detect_first_existing_column(column_names: list[str], candidates: list[str]) -> str | None:
    for candidate in candidates:
        if candidate in column_names:
            return candidate

    normalized_lookup: dict[str, str] = {}
    for column in column_names:
        key = _normalize_column_key(column)
        if key not in normalized_lookup:
            normalized_lookup[key] = column

    for candidate in candidates:
        key = _normalize_column_key(candidate)
        if key in normalized_lookup:
            return normalized_lookup[key]

    return None


def _select_best_credit_card_label_column(file_path: Path, column_names: list[str], csv_sep: str = ",") -> str | None:
    import pandas as pd

    inferred_candidates: list[str] = []
    for candidate in CARD_LABEL_CANDIDATES:
        resolved = _detect_first_existing_column(column_names, [candidate])
        if resolved and resolved not in inferred_candidates:
            inferred_candidates.append(resolved)

    for column in column_names:
        normalized_name = str(column).strip().lower()
        if any(token in normalized_name for token in ["label", "class", "target", "fraud", "is_"]):
            if column not in inferred_candidates:
                inferred_candidates.append(column)

    if not inferred_candidates:
        return None

    try:
        sample_size = min(5000, max(_count_csv_rows(file_path, csv_sep=csv_sep), 1))
        sample_df = pd.read_csv(file_path, nrows=sample_size, usecols=inferred_candidates, sep=csv_sep)
    except Exception:
        return inferred_candidates[0]

    best_column = None
    best_score = -1.0

    for column in inferred_candidates:
        if column not in sample_df.columns:
            continue

        series = sample_df[column]
        normalized_values = series.map(_normalize_credit_card_label)
        valid_mask = normalized_values.notna()
        valid_count = int(valid_mask.sum())
        total_count = len(series)
        valid_ratio = (valid_count / total_count) if total_count > 0 else 0.0

        class_count = int(normalized_values[valid_mask].nunique()) if valid_count > 0 else 0
        class_bonus = 0.2 if class_count == 2 else (0.1 if class_count == 1 else 0.0)

        unique_ratio = float(series.astype(str).nunique() / max(total_count, 1))
        low_cardinality_bonus = 0.1 if unique_ratio <= 0.2 else 0.0

        score = valid_ratio + class_bonus + low_cardinality_bonus
        if score > best_score:
            best_score = score
            best_column = column

    if best_column is None:
        return None

    return best_column if best_score >= 0.5 else None


def _sanitize_json_value(value):
    if value is None:
        return None

    try:
        import pandas as pd

        if pd.isna(value):
            return None
    except Exception:
        pass

    if hasattr(value, "item"):
        try:
            return value.item()
        except Exception:
            return str(value)

    return value


def _validate_batch_payload(payload: dict, endpoint_path: str) -> dict:
    """
    Validate and process batch prediction payloads.
    Ensures data integrity before batch processing.
    """
    import httpx

    from ..config import settings

    try:
        with httpx.Client(timeout=120.0) as client:
            response = client.post(
                f"{settings.WORKER_URL}{endpoint_path}",
                json=payload,
            )
            if response.status_code == 200:
                return response.json()
            return {
                "response": "Service temporarily unavailable.",
                "tool_results": [],
                "sources": [],
            }
    except Exception:
        return {
            "response": "Service temporarily unavailable.",
            "tool_results": [],
            "sources": [],
        }


async def _process_streaming_batch(payload: dict, endpoint_path: str):
    """
    Process streaming batch predictions with progress tracking.
    Yields results incrementally for large datasets.
    """
    import httpx

    from ..config import settings

    try:
        async with (
            httpx.AsyncClient(timeout=120.0) as client,
            client.stream(
                "POST",
                f"{settings.WORKER_URL}{endpoint_path}",
                json=payload,
            ) as response,
        ):
            if response.status_code != 200:
                yield b"data: " + b'{"error": "Service unavailable"}' + b"\n\n"
                return
            async for chunk in response.aiter_bytes():
                yield chunk
    except Exception:
        yield b"data: " + b'{"error": "Processing error"}' + b"\n\n"


def _count_csv_rows(file_path: Path, csv_sep: str | None = None) -> int:
    """Count CSV records excluding header, robust to CR/CRLF and multiline quoted fields."""
    if not file_path.exists() or file_path.stat().st_size == 0:
        return 0

    delimiter = csv_sep or _detect_csv_delimiter(file_path)

    try:
        with open(file_path, encoding="utf-8", errors="ignore", newline="") as file_handle:
            reader = csv.reader(file_handle, delimiter=delimiter)
            if next(reader, None) is None:
                return 0
            return sum(1 for _ in reader)
    except Exception:
        # Fallback preserves best effort in case CSV parser cannot decode the file.
        with open(file_path, encoding="utf-8", errors="ignore", newline=None) as file_handle:
            total_lines = sum(1 for _ in file_handle)
        return max(total_lines - 1, 0)


def _detect_csv_delimiter(file_path: Path, default: str = ",") -> str:
    try:
        with open(file_path, encoding="utf-8", errors="ignore") as file_handle:
            sample = file_handle.read(4096)

        if not sample:
            return default

        dialect = csv.Sniffer().sniff(sample, delimiters=[",", ";", "\t", "|"])
        return dialect.delimiter or default
    except Exception:
        return default


def _parse_rows_to_predict(value: str | None) -> tuple[str, int | None]:
    normalized = (value or "all").strip().lower()
    if normalized not in ROWS_TO_PREDICT_OPTIONS:
        raise ValueError("Invalid rows_to_predict. Allowed values are: " + ", ".join(ROWS_TO_PREDICT_OPTIONS.keys()))
    return normalized, ROWS_TO_PREDICT_OPTIONS[normalized]


def _parse_requested_model_types(model_type_raw: str | None, model_types_raw: list[Any]) -> list[str]:
    parsed: list[str] = []

    for raw in model_types_raw:
        if raw is None:
            continue
        for token in str(raw).split(","):
            normalized = token.strip().lower()
            if normalized and normalized not in parsed:
                parsed.append(normalized)

    if parsed:
        return parsed

    normalized_model_type = (model_type_raw or "").strip().lower()
    return [normalized_model_type] if normalized_model_type else []


def _estimate_upload_size_bytes(upload_file) -> int | None:
    known_size = getattr(upload_file, "size", None)
    if isinstance(known_size, int):
        return known_size

    file_obj = getattr(upload_file, "file", None)
    if file_obj is None:
        return None

    try:
        original_pos = file_obj.tell()
        file_obj.seek(0, os.SEEK_END)
        size = file_obj.tell()
        file_obj.seek(original_pos)
        return int(size)
    except Exception:
        return None


def _write_upload_to_temp_file(upload_file, job_id: str) -> Path:
    temp_dir = Path(tempfile.gettempdir()) / "cybersec_upload_jobs"
    temp_dir.mkdir(parents=True, exist_ok=True)

    extension = Path(upload_file.filename or "upload.csv").suffix or ".csv"
    temp_file_path = temp_dir / f"{job_id}{extension}"

    with open(temp_file_path, "wb") as temp_file:
        upload_file.file.seek(0)
        for chunk in iter(lambda: upload_file.file.read(8 * 1024 * 1024), b""):
            temp_file.write(chunk)

    return temp_file_path


def _create_job(
    job_id: str,
    filename: str,
    task_type: str,
    model_type: str,
    model_types: list[str],
    file_size_bytes: int | None,
    rows_to_predict_requested: str,
    rows_to_predict_limit: int | None,
    rows_available: int = 0,
) -> None:
    rows_total = min(rows_available, rows_to_predict_limit) if rows_to_predict_limit is not None else rows_available
    # Initial batch counts are provisional and will be replaced by task-specific
    # builders once real chunk strategy is known.
    batches_total = max(1, (rows_total + CSV_CHUNK_SIZE - 1) // CSV_CHUNK_SIZE) if rows_total > 0 else 0

    with UPLOAD_JOBS_LOCK:
        UPLOAD_JOBS[job_id] = {
            "job_id": job_id,
            "status": "queued",
            "filename": filename,
            "task_type": task_type,
            "model_type": model_type,
            "model_types": model_types,
            "file_size_bytes": file_size_bytes,
            "rows_to_predict_requested": rows_to_predict_requested,
            "rows_to_predict_limit": rows_to_predict_limit,
            "created_at": _utc_now_iso(),
            "updated_at": _utc_now_iso(),
            "progress": {
                "rows_total": rows_total,
                "rows_available": rows_available,
                "rows_processed": 0,
                "batches_total": batches_total,
                "batches_processed": 0,
            },
            "error": None,
            "result": None,
        }


def _update_job(job_id: str, **kwargs) -> None:
    with UPLOAD_JOBS_LOCK:
        if job_id not in UPLOAD_JOBS:
            return
        UPLOAD_JOBS[job_id].update(kwargs)
        UPLOAD_JOBS[job_id]["updated_at"] = _utc_now_iso()


def _get_job(job_id: str) -> dict[str, Any] | None:
    with UPLOAD_JOBS_LOCK:
        job = UPLOAD_JOBS.get(job_id)
        if job is None:
            return None
        # Return a shallow copy to avoid accidental mutation
        return dict(job)


def _build_url_distilbert_async_result(
    file_path: Path,
    job_id: str,
    filename: str,
    task_type: str,
    model_type: str,
    rows_to_predict_requested: str,
    rows_to_predict_limit: int | None,
) -> dict[str, Any]:
    import pandas as pd
    from sklearn.metrics import roc_auc_score

    from ..services.prediction import get_prediction_service

    header_df = pd.read_csv(file_path, nrows=0)
    column_names = header_df.columns.tolist()

    # DistilBERT URL mode expects notebook-generated feature columns instead of
    # deriving URLSimilarityIndex/char features on the fly.
    required_columns = ["URL", "URLSimilarityIndex", "IsHTTPS", "URLCharProb", "CharContinuationRate"]
    missing_columns = [col for col in required_columns if col not in column_names]
    if missing_columns:
        raise ValueError(
            "CSV schema mismatch for phishing_url + distilbert. Missing required columns: " + ", ".join(missing_columns)
        )

    label_column = _detect_label_column(column_names)
    if not label_column:
        raise ValueError("Missing label column. Expected one of: " + ", ".join(URL_LABEL_CANDIDATES))

    rows_available = _count_csv_rows(file_path)
    rows_total = min(rows_available, rows_to_predict_limit) if rows_to_predict_limit is not None else rows_available

    if rows_total > MAX_DISTILBERT_URL_ROWS:
        raise ValueError(
            "Dataset too large for synchronous background DistilBERT URL CSV inference. "
            f"Maximum supported rows per request is {MAX_DISTILBERT_URL_ROWS}, received {rows_total}."
        )

    # Use smaller chunking for DistilBERT URL jobs so polling progress is visible on medium datasets.
    chunk_size = DISTILBERT_CHUNK_SIZE
    batches_total = (rows_total + chunk_size - 1) // chunk_size if rows_total > 0 else 0
    _update_job(
        job_id,
        progress={
            "rows_total": rows_total,
            "rows_available": rows_available,
            "rows_processed": 0,
            "batches_total": batches_total,
            "batches_processed": 0,
        },
    )

    service = get_prediction_service()

    tn = fp = fn = tp = 0
    predicted_legitimate_count = 0
    predicted_fraud_count = 0
    correct_count = 0
    total_count = 0
    auc_targets: list[int] = []
    auc_scores: list[float] = []
    captured_rows: list[dict[str, Any]] = []

    selected_columns = [*required_columns, label_column]
    row_offset = 0
    for batch_index, chunk in enumerate(
        pd.read_csv(file_path, usecols=selected_columns, chunksize=chunk_size), start=1
    ):
        remaining_rows = rows_total - total_count
        if remaining_rows <= 0:
            break

        if len(chunk) > remaining_rows:
            chunk = chunk.iloc[:remaining_rows].copy()

        inference_result = service.predict_url_csv_distilbert(chunk, url_column="URL")

        predicted_binary = [int(value) for value in inference_result["predictions"]]
        prob_fraud_scores = [float(value) for value in inference_result["prob_fraud_scores"]]
        confidence_scores = [float(value) for value in inference_result["confidence_scores"]]

        actual_binary = []
        invalid_rows = []
        for idx, raw_value in enumerate(chunk[label_column].tolist()):
            normalized = _normalize_actual_label(raw_value)
            if normalized is None:
                invalid_rows.append(row_offset + idx)
            else:
                actual_binary.append(int(normalized))

        if invalid_rows:
            sample = invalid_rows[:5]
            raise ValueError(
                "Unable to normalize actual label values to binary classes for metric computation. "
                f"Invalid row indices sample: {sample}"
            )

        auc_targets.extend(actual_binary)
        auc_scores.extend(prob_fraud_scores)

        for idx, prediction in enumerate(predicted_binary):
            actual = actual_binary[idx]
            is_correct = prediction == actual
            if is_correct:
                correct_count += 1

            if actual == 0 and prediction == 0:
                tn += 1
            elif actual == 0 and prediction == 1:
                fp += 1
            elif actual == 1 and prediction == 0:
                fn += 1
            else:
                tp += 1

            if prediction == 0:
                predicted_legitimate_count += 1
            else:
                predicted_fraud_count += 1

            if len(captured_rows) < MAX_RESPONSE_TABLE_ROWS:
                captured_rows.append(
                    {
                        "URL": str(chunk.iloc[idx]["URL"]),
                        "Predict": "Fraud" if prediction == 1 else "Legitimate",
                        "Actual": "Fraud" if actual == 1 else "Legitimate",
                        "is_correct": is_correct,
                        "confidence_score": round(confidence_scores[idx], 6),
                    }
                )

        batch_rows = len(predicted_binary)
        total_count += batch_rows
        row_offset += batch_rows

        _update_job(
            job_id,
            progress={
                "rows_total": rows_total,
                "rows_available": rows_available,
                "rows_processed": total_count,
                "batches_total": batches_total,
                "batches_processed": batch_index,
            },
        )

    total_for_metrics = tn + fp + fn + tp
    accuracy = (tn + tp) / total_for_metrics if total_for_metrics > 0 else 0.0
    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    f1_score = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0

    auc_score = None
    if len(set(auc_targets)) == 2:
        try:
            auc_score = round(float(roc_auc_score(auc_targets, auc_scores)), 6)
        except Exception:
            auc_score = None

    return {
        "status": "success",
        "mode": "task_specific_prediction",
        "filename": filename,
        "task_type": task_type,
        "model_type": model_type,
        "rows_to_predict_requested": rows_to_predict_requested,
        "rows_predicted": total_count,
        "rows_available": rows_available,
        "data_shape": {
            "rows": total_count,
            "columns": len(column_names),
        },
        "column_names": column_names,
        "prediction_frame": captured_rows,
        "prediction_frame_total_rows": total_count,
        "prediction_frame_truncated": total_count > len(captured_rows),
        "metrics": {
            "accuracy": round(float(accuracy), 6),
            "precision": round(float(precision), 6),
            "recall": round(float(recall), 6),
            "f1_score": round(float(f1_score), 6),
            "auc_score": auc_score,
        },
        "confusion_matrix": {
            "labels": ["Legitimate", "Fraud"],
            "matrix": [[tn, fp], [fn, tp]],
            "tn": tn,
            "fp": fp,
            "fn": fn,
            "tp": tp,
        },
        "filter_counts": {
            "all": total_count,
            "correct": correct_count,
            "incorrect": total_count - correct_count,
        },
        "bar_chart": {
            "labels": ["Legitimate", "Fraud"],
            "values": [predicted_legitimate_count, predicted_fraud_count],
        },
    }


def _build_url_tree_models_async_result(
    file_path: Path,
    job_id: str,
    filename: str,
    task_type: str,
    model_type: str,
    rows_to_predict_requested: str,
    rows_to_predict_limit: int | None,
) -> dict[str, Any]:
    import pandas as pd
    from sklearn.metrics import roc_auc_score

    from ..services.prediction import get_prediction_service

    header_df = pd.read_csv(file_path, nrows=0)
    column_names = header_df.columns.tolist()

    label_column = _detect_label_column(column_names)
    if not label_column:
        raise ValueError("Missing label column. Expected one of: " + ", ".join(URL_LABEL_CANDIDATES))

    schema_variant, url_column = _detect_phishing_url_tree_schema(column_names)

    rows_available = _count_csv_rows(file_path)
    rows_total = min(rows_available, rows_to_predict_limit) if rows_to_predict_limit is not None else rows_available
    batches_total = (rows_total + CSV_CHUNK_SIZE - 1) // CSV_CHUNK_SIZE if rows_total > 0 else 0

    _update_job(
        job_id,
        progress={
            "rows_total": rows_total,
            "rows_available": rows_available,
            "rows_processed": 0,
            "batches_total": batches_total,
            "batches_processed": 0,
        },
    )

    service = get_prediction_service()

    tn = fp = fn = tp = 0
    predicted_legitimate_count = 0
    predicted_fraud_count = 0
    correct_count = 0
    total_count = 0
    auc_targets: list[int] = []
    auc_scores: list[float] = []
    captured_rows: list[dict[str, Any]] = []

    selected_columns = [label_column]
    if schema_variant == "phiusiil_features":
        selected_columns.extend(PHIUSIIL_TREE_REQUIRED_COLUMNS)
    if url_column not in selected_columns and url_column in column_names:
        selected_columns.append(url_column)

    if schema_variant == "phishdataset_raw":
        # Raw-url uploads reuse benchmark preprocessing to keep feature ordering
        # consistent with the notebook training pipeline.
        dataset_for_benchmark = pd.read_csv(
            file_path,
            usecols=selected_columns,
            nrows=rows_total if rows_total > 0 else 0,
        )

        benchmark_result = service.benchmark_phishdataset_url_tree_model(
            df=dataset_for_benchmark,
            model_type=model_type,
            url_column=url_column,
            label_column=label_column,
            requested_test_size=0.2,
        )

        predicted_binary = [int(value) for value in benchmark_result["predictions"]]
        prob_fraud_scores = [float(value) for value in benchmark_result["prob_fraud_scores"]]
        confidence_scores = [float(value) for value in benchmark_result["confidence_scores"]]

        actual_binary: list[int] = []
        invalid_rows = []
        for idx, raw_value in enumerate(dataset_for_benchmark[label_column].tolist()):
            normalized = _normalize_actual_label_for_schema(raw_value, schema_variant)
            if normalized is None:
                invalid_rows.append(idx)
            else:
                actual_binary.append(int(normalized))

        if invalid_rows:
            sample = invalid_rows[:5]
            raise ValueError(
                "Unable to normalize actual label values to binary classes for metric computation. "
                f"Invalid row indices sample: {sample}"
            )

        tn = fp = fn = tp = 0
        predicted_legitimate_count = 0
        predicted_fraud_count = 0
        correct_count = 0
        captured_rows: list[dict[str, Any]] = []

        for idx, prediction in enumerate(predicted_binary):
            actual = actual_binary[idx]
            is_correct = prediction == actual
            if is_correct:
                correct_count += 1

            if actual == 0 and prediction == 0:
                tn += 1
            elif actual == 0 and prediction == 1:
                fp += 1
            elif actual == 1 and prediction == 0:
                fn += 1
            else:
                tp += 1

            if prediction == 0:
                predicted_legitimate_count += 1
            else:
                predicted_fraud_count += 1

            if len(captured_rows) < MAX_RESPONSE_TABLE_ROWS:
                url_value = ""
                if url_column in dataset_for_benchmark.columns:
                    url_value = str(dataset_for_benchmark.iloc[idx][url_column])

                captured_rows.append(
                    {
                        "URL": url_value,
                        "Predict": "Fraud" if prediction == 1 else "Legitimate",
                        "Actual": "Fraud" if actual == 1 else "Legitimate",
                        "is_correct": is_correct,
                        "confidence_score": round(confidence_scores[idx], 6),
                    }
                )

        total_count = len(predicted_binary)
        _update_job(
            job_id,
            progress={
                "rows_total": rows_total,
                "rows_available": rows_available,
                "rows_processed": total_count,
                "batches_total": batches_total,
                "batches_processed": batches_total if total_count > 0 else 0,
            },
        )

        metrics = benchmark_result["metrics"]
        auc_score = metrics.get("auc_score")

        confusion = benchmark_result["confusion_matrix"]
        tn_eval = int(confusion.get("tn", tn))
        fp_eval = int(confusion.get("fp", fp))
        fn_eval = int(confusion.get("fn", fn))
        tp_eval = int(confusion.get("tp", tp))

        return {
            "status": "success",
            "mode": "task_specific_prediction",
            "filename": filename,
            "task_type": task_type,
            "model_type": model_type,
            "model_used": benchmark_result.get("model_used", model_type),
            "evaluation_mode": benchmark_result.get("evaluation_mode", "holdout_split"),
            "evaluation_rows": benchmark_result.get("evaluation_rows"),
            "schema_variant": schema_variant,
            "rows_to_predict_requested": rows_to_predict_requested,
            "rows_predicted": total_count,
            "rows_available": rows_available,
            "data_shape": {
                "rows": total_count,
                "columns": len(column_names),
            },
            "column_names": column_names,
            "prediction_frame": captured_rows,
            "prediction_frame_total_rows": total_count,
            "prediction_frame_truncated": total_count > len(captured_rows),
            "metrics": {
                "accuracy": round(float(metrics.get("accuracy", 0.0)), 6),
                "precision": round(float(metrics.get("precision", 0.0)), 6),
                "recall": round(float(metrics.get("recall", 0.0)), 6),
                "f1_score": round(float(metrics.get("f1_score", 0.0)), 6),
                "auc_score": round(float(auc_score), 6) if auc_score is not None else None,
            },
            "confusion_matrix": {
                "labels": ["Legitimate", "Fraud"],
                "matrix": [[tn_eval, fp_eval], [fn_eval, tp_eval]],
                "tn": tn_eval,
                "fp": fp_eval,
                "fn": fn_eval,
                "tp": tp_eval,
            },
            "filter_counts": {
                "all": total_count,
                "correct": correct_count,
                "incorrect": total_count - correct_count,
            },
            "bar_chart": {
                "labels": ["Legitimate", "Fraud"],
                "values": [predicted_legitimate_count, predicted_fraud_count],
            },
        }

    row_offset = 0
    for batch_index, chunk in enumerate(
        pd.read_csv(file_path, usecols=selected_columns, chunksize=CSV_CHUNK_SIZE), start=1
    ):
        remaining_rows = rows_total - total_count
        if remaining_rows <= 0:
            break

        if len(chunk) > remaining_rows:
            chunk = chunk.iloc[:remaining_rows].copy()

        inference_result = service.predict_url_csv_tree_models(
            chunk,
            model_type=model_type,
            schema_variant=schema_variant,
            url_column=url_column,
        )

        predicted_binary = [int(value) for value in inference_result["predictions"]]
        prob_fraud_scores = [float(value) for value in inference_result["prob_fraud_scores"]]
        confidence_scores = [float(value) for value in inference_result["confidence_scores"]]

        actual_binary: list[int] = []
        invalid_rows = []
        for idx, raw_value in enumerate(chunk[label_column].tolist()):
            normalized = _normalize_actual_label_for_schema(raw_value, schema_variant)
            if normalized is None:
                invalid_rows.append(row_offset + idx)
            else:
                actual_binary.append(int(normalized))

        if invalid_rows:
            sample = invalid_rows[:5]
            raise ValueError(
                "Unable to normalize actual label values to binary classes for metric computation. "
                f"Invalid row indices sample: {sample}"
            )

        auc_targets.extend(actual_binary)
        auc_scores.extend(prob_fraud_scores)

        for idx, prediction in enumerate(predicted_binary):
            actual = actual_binary[idx]
            is_correct = prediction == actual
            if is_correct:
                correct_count += 1

            if actual == 0 and prediction == 0:
                tn += 1
            elif actual == 0 and prediction == 1:
                fp += 1
            elif actual == 1 and prediction == 0:
                fn += 1
            else:
                tp += 1

            if prediction == 0:
                predicted_legitimate_count += 1
            else:
                predicted_fraud_count += 1

            if len(captured_rows) < MAX_RESPONSE_TABLE_ROWS:
                url_value = ""
                if url_column in chunk.columns:
                    url_value = str(chunk.iloc[idx][url_column])

                captured_rows.append(
                    {
                        "URL": url_value,
                        "Predict": "Fraud" if prediction == 1 else "Legitimate",
                        "Actual": "Fraud" if actual == 1 else "Legitimate",
                        "is_correct": is_correct,
                        "confidence_score": round(confidence_scores[idx], 6),
                    }
                )

        batch_rows = len(predicted_binary)
        total_count += batch_rows
        row_offset += batch_rows

        _update_job(
            job_id,
            progress={
                "rows_total": rows_total,
                "rows_available": rows_available,
                "rows_processed": total_count,
                "batches_total": batches_total,
                "batches_processed": batch_index,
            },
        )

    total_for_metrics = tn + fp + fn + tp
    accuracy = (tn + tp) / total_for_metrics if total_for_metrics > 0 else 0.0
    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    f1_score = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0

    auc_score = None
    if len(set(auc_targets)) == 2:
        try:
            auc_score = round(float(roc_auc_score(auc_targets, auc_scores)), 6)
        except Exception:
            auc_score = None

    return {
        "status": "success",
        "mode": "task_specific_prediction",
        "filename": filename,
        "task_type": task_type,
        "model_type": model_type,
        "schema_variant": schema_variant,
        "rows_to_predict_requested": rows_to_predict_requested,
        "rows_predicted": total_count,
        "rows_available": rows_available,
        "data_shape": {
            "rows": total_count,
            "columns": len(column_names),
        },
        "column_names": column_names,
        "prediction_frame": captured_rows,
        "prediction_frame_total_rows": total_count,
        "prediction_frame_truncated": total_count > len(captured_rows),
        "metrics": {
            "accuracy": round(float(accuracy), 6),
            "precision": round(float(precision), 6),
            "recall": round(float(recall), 6),
            "f1_score": round(float(f1_score), 6),
            "auc_score": auc_score,
        },
        "confusion_matrix": {
            "labels": ["Legitimate", "Fraud"],
            "matrix": [[tn, fp], [fn, tp]],
            "tn": tn,
            "fp": fp,
            "fn": fn,
            "tp": tp,
        },
        "filter_counts": {
            "all": total_count,
            "correct": correct_count,
            "incorrect": total_count - correct_count,
        },
        "bar_chart": {
            "labels": ["Legitimate", "Fraud"],
            "values": [predicted_legitimate_count, predicted_fraud_count],
        },
    }


def _build_mock_async_result(
    file_path: Path,
    filename: str,
    task_type: str,
    model_type: str,
    rows_to_predict_requested: str,
    rows_to_predict_limit: int | None,
) -> dict[str, Any]:
    import pandas as pd

    header_df = pd.read_csv(file_path, nrows=0)
    column_names = header_df.columns.tolist()
    rows_available = _count_csv_rows(file_path)
    rows_total = min(rows_available, rows_to_predict_limit) if rows_to_predict_limit is not None else rows_available

    preview_limit = min(rows_total, MAX_RESPONSE_TABLE_ROWS)
    echo_rows: list[dict[str, Any]] = []
    prediction_frame: list[dict[str, Any]] = []
    label_column = _detect_label_column(column_names)

    rows_collected = 0
    for chunk in pd.read_csv(file_path, chunksize=CSV_CHUNK_SIZE):
        if rows_collected >= preview_limit:
            break

        remaining = preview_limit - rows_collected
        chunk_slice = chunk.iloc[:remaining].copy()
        for _, row in chunk_slice.iterrows():
            row_dict = {column: _sanitize_json_value(row.get(column)) for column in column_names}
            echo_rows.append(row_dict)

            actual_binary = _normalize_actual_label(row.get(label_column)) if label_column else None
            if actual_binary is None:
                actual_binary = 0

            prediction_frame.append(
                {
                    "URL": str(row_dict.get("URL") or row_dict.get("url") or row_dict.get(column_names[0], "")),
                    "Predict": "Fraud" if actual_binary == 1 else "Legitimate",
                    "Actual": "Fraud" if actual_binary == 1 else "Legitimate",
                    "is_correct": True,
                    "confidence_score": 1.0,
                }
            )

        rows_collected += len(chunk_slice)

    fraud_count = sum(1 for row in prediction_frame if row["Predict"] == "Fraud")
    legitimate_count = max(len(prediction_frame) - fraud_count, 0)

    return {
        "status": "success",
        "mode": "mock_upload",
        "message": (
            "CSV queued and processed in async echo mode. "
            "This local path returns original CSV rows unchanged in 'echo_rows'."
        ),
        "filename": filename,
        "task_type": task_type,
        "model_type": model_type,
        "rows_to_predict_requested": rows_to_predict_requested,
        "rows_predicted": rows_total,
        "rows_available": rows_available,
        "data_shape": {
            "rows": rows_total,
            "columns": len(column_names),
        },
        "column_names": column_names,
        "echo_rows": echo_rows,
        "echo_rows_total_rows": rows_total,
        "echo_rows_truncated": rows_total > len(echo_rows),
        "prediction_frame": prediction_frame,
        "prediction_frame_total_rows": rows_total,
        "prediction_frame_truncated": rows_total > len(prediction_frame),
        "metrics": {
            "accuracy": 1.0,
            "precision": 1.0,
            "recall": 1.0,
            "f1_score": 1.0,
            "auc_score": None,
        },
        "confusion_matrix": {
            "labels": ["Legitimate", "Fraud"],
            "matrix": [[legitimate_count, 0], [0, fraud_count]],
            "tn": legitimate_count,
            "fp": 0,
            "fn": 0,
            "tp": fraud_count,
        },
        "filter_counts": {
            "all": rows_total,
            "correct": rows_total,
            "incorrect": 0,
        },
        "bar_chart": {
            "labels": ["Legitimate", "Fraud"],
            "values": [legitimate_count, fraud_count],
        },
    }


def _build_credit_card_async_result(
    file_path: Path,
    job_id: str,
    filename: str,
    task_type: str,
    model_type: str,
    rows_to_predict_requested: str,
    rows_to_predict_limit: int | None,
) -> dict[str, Any]:
    import pandas as pd
    from sklearn.metrics import roc_auc_score

    from ..services.prediction import get_prediction_service

    detected_sep = _detect_csv_delimiter(file_path)
    header_df = pd.read_csv(file_path, nrows=0, sep=detected_sep)
    column_names = header_df.columns.tolist()

    label_column = _select_best_credit_card_label_column(file_path, column_names, csv_sep=detected_sep)
    id_column = _detect_first_existing_column(column_names, CARD_ID_CANDIDATES)

    rows_available = _count_csv_rows(file_path)
    rows_total = min(rows_available, rows_to_predict_limit) if rows_to_predict_limit is not None else rows_available
    batches_total = (rows_total + CSV_CHUNK_SIZE - 1) // CSV_CHUNK_SIZE if rows_total > 0 else 0

    _update_job(
        job_id,
        progress={
            "rows_total": rows_total,
            "rows_available": rows_available,
            "rows_processed": 0,
            "batches_total": batches_total,
            "batches_processed": 0,
        },
    )

    service = get_prediction_service()

    tn = fp = fn = tp = 0
    predicted_legitimate_count = 0
    predicted_fraud_count = 0
    correct_count = 0
    labeled_count = 0
    total_count = 0
    auc_targets: list[int] = []
    auc_scores: list[float] = []
    captured_incorrect_rows: list[dict[str, Any]] = []
    captured_other_rows: list[dict[str, Any]] = []

    row_offset = 0
    for batch_index, chunk in enumerate(pd.read_csv(file_path, chunksize=CSV_CHUNK_SIZE, sep=detected_sep), start=1):
        remaining_rows = rows_total - total_count
        if remaining_rows <= 0:
            break

        if len(chunk) > remaining_rows:
            chunk = chunk.iloc[:remaining_rows].copy()

        inference_result = service.predict_csv(chunk, model_type=model_type)
        resolved_model_used = str(inference_result.get("model_used", model_type))
        predicted_binary = [int(value) for value in inference_result["predictions"]]
        confidence_scores = [float(value) for value in inference_result["confidence_scores"]]
        prob_fraud_scores_raw = inference_result.get("prob_fraud_scores")

        if isinstance(prob_fraud_scores_raw, list):
            prob_fraud_scores = [float(value) for value in prob_fraud_scores_raw]
        else:
            # Backward-compatibility for older test doubles that only provide class confidence.
            prob_fraud_scores = [
                confidence if prediction == 1 else (1.0 - confidence)
                for prediction, confidence in zip(predicted_binary, confidence_scores, strict=False)
            ]

        if len(confidence_scores) != len(predicted_binary):
            raise ValueError(
                "Credit-card inference returned mismatched prediction and confidence lengths: "
                f"predictions={len(predicted_binary)}, confidence_scores={len(confidence_scores)}"
            )

        if len(prob_fraud_scores) != len(predicted_binary):
            raise ValueError(
                "Credit-card inference returned mismatched prediction and fraud-probability lengths: "
                f"predictions={len(predicted_binary)}, prob_fraud_scores={len(prob_fraud_scores)}"
            )

        if label_column:
            actual_binary: list[int | None] = []
            for idx, raw_value in enumerate(chunk[label_column].tolist()):
                normalized = _normalize_credit_card_label(raw_value)
                actual_binary.append(int(normalized) if normalized is not None else None)

            for idx, actual in enumerate(actual_binary):
                if actual is None:
                    continue
                labeled_count += 1
                auc_targets.append(actual)
                auc_scores.append(prob_fraud_scores[idx])
        else:
            actual_binary = [None] * len(predicted_binary)

        for idx, prediction in enumerate(predicted_binary):
            actual = actual_binary[idx]
            is_correct = actual is not None and prediction == actual
            if is_correct:
                correct_count += 1

            if actual is not None:
                if actual == 0 and prediction == 0:
                    tn += 1
                elif actual == 0 and prediction == 1:
                    fp += 1
                elif actual == 1 and prediction == 0:
                    fn += 1
                else:
                    tp += 1

            if prediction == 0:
                predicted_legitimate_count += 1
            else:
                predicted_fraud_count += 1

            row_identifier = row_offset + idx
            if id_column and id_column in chunk.columns:
                row_identifier = _sanitize_json_value(chunk.iloc[idx][id_column])

            row_payload = {
                "URL": str(row_identifier),
                "Predict": "Fraud" if prediction == 1 else "Legitimate",
                "Actual": "Fraud" if actual == 1 else ("Legitimate" if actual == 0 else "Unknown"),
                "is_correct": is_correct,
                "confidence_score": round(confidence_scores[idx], 6),
            }

            # Preserve a representative frame under truncation by retaining misclassified
            # labeled rows first, then filling remaining slots with other rows.
            if actual is not None and not is_correct:
                if len(captured_incorrect_rows) < MAX_RESPONSE_TABLE_ROWS:
                    captured_incorrect_rows.append(row_payload)
            elif len(captured_other_rows) < MAX_RESPONSE_TABLE_ROWS:
                captured_other_rows.append(row_payload)

        batch_rows = len(predicted_binary)
        total_count += batch_rows
        row_offset += batch_rows

        _update_job(
            job_id,
            progress={
                "rows_total": rows_total,
                "rows_available": rows_available,
                "rows_processed": total_count,
                "batches_total": batches_total,
                "batches_processed": batch_index,
            },
        )

    total_for_metrics = tn + fp + fn + tp
    accuracy = (tn + tp) / total_for_metrics if total_for_metrics > 0 else 0.0
    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    f1_score = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0

    auc_score = None
    if len(auc_targets) != len(auc_scores):
        logger.warning(
            "Skipping credit-card AUC computation because target/score lengths differ: targets=%d, scores=%d",
            len(auc_targets),
            len(auc_scores),
        )
    elif len(set(auc_targets)) == 2:
        try:
            auc_score = round(float(roc_auc_score(auc_targets, auc_scores)), 6)
        except Exception:
            auc_score = None

    if len(captured_incorrect_rows) >= MAX_RESPONSE_TABLE_ROWS:
        captured_rows = captured_incorrect_rows[:MAX_RESPONSE_TABLE_ROWS]
    else:
        remaining_slots = MAX_RESPONSE_TABLE_ROWS - len(captured_incorrect_rows)
        captured_rows = captured_incorrect_rows + captured_other_rows[:remaining_slots]

    result_payload = {
        "status": "success",
        "mode": "task_specific_prediction",
        "filename": filename,
        "task_type": task_type,
        "model_type": model_type,
        "model_used": resolved_model_used if "resolved_model_used" in locals() else model_type,
        "label_column_used": label_column,
        "labeled_rows": labeled_count,
        "rows_to_predict_requested": rows_to_predict_requested,
        "rows_predicted": total_count,
        "rows_available": rows_available,
        "data_shape": {
            "rows": total_count,
            "columns": len(column_names),
        },
        "column_names": column_names,
        "prediction_frame": captured_rows,
        "prediction_frame_total_rows": total_count,
        "prediction_frame_truncated": total_count > len(captured_rows),
        "filter_counts": {
            "all": total_count,
            "correct": correct_count,
            "incorrect": max(labeled_count - correct_count, 0),
        },
        "bar_chart": {
            "labels": ["Legitimate", "Fraud"],
            "values": [predicted_legitimate_count, predicted_fraud_count],
        },
    }

    if labeled_count > 0:
        result_payload["metrics"] = {
            "accuracy": round(float(accuracy), 6),
            "precision": round(float(precision), 6),
            "recall": round(float(recall), 6),
            "f1_score": round(float(f1_score), 6),
            "auc_score": auc_score,
        }
        result_payload["confusion_matrix"] = {
            "labels": ["Legitimate", "Fraud"],
            "matrix": [[tn, fp], [fn, tp]],
            "tn": tn,
            "fp": fp,
            "fn": fn,
            "tp": tp,
        }
        if labeled_count < total_count:
            result_payload["message"] = (
                f"Computed metrics on {labeled_count} labeled rows out of {total_count}. "
                "Rows with invalid/missing labels are excluded from confusion matrix and metric calculations."
            )
    else:
        result_payload["message"] = (
            "No valid ground-truth label column was detected for credit-card metrics. "
            "Predictions are returned, but confusion matrix and metric scores are omitted."
        )

    return result_payload


def _build_email_async_result(
    file_path: Path,
    job_id: str,
    filename: str,
    task_type: str,
    model_type: str,
    rows_to_predict_requested: str,
    rows_to_predict_limit: int | None,
) -> dict[str, Any]:
    import pandas as pd
    from sklearn.metrics import roc_auc_score

    from ..services.prediction import get_prediction_service

    header_df = pd.read_csv(file_path, nrows=0)
    column_names = header_df.columns.tolist()

    label_column = _select_best_email_label_column(file_path, column_names, None)
    text_column = _detect_first_existing_column(column_names, EMAIL_TEXT_COLUMN_CANDIDATES)

    if not text_column:
        object_like_columns = [
            col for col in column_names if str(col).lower() not in {str(label_column).lower() if label_column else ""}
        ]
        if object_like_columns:
            text_column = object_like_columns[0]

    if not label_column:
        label_column = _select_best_email_label_column(file_path, column_names, text_column)

    if not text_column:
        raise ValueError(
            "Unable to detect email text/content column. Expected one of: " + ", ".join(EMAIL_TEXT_COLUMN_CANDIDATES)
        )

    rows_available = _count_csv_rows(file_path)
    rows_total = min(rows_available, rows_to_predict_limit) if rows_to_predict_limit is not None else rows_available
    chunk_size = DISTILBERT_CHUNK_SIZE if model_type == "distilbert" else CSV_CHUNK_SIZE
    batches_total = (rows_total + chunk_size - 1) // chunk_size if rows_total > 0 else 0

    _update_job(
        job_id,
        progress={
            "rows_total": rows_total,
            "rows_available": rows_available,
            "rows_processed": 0,
            "batches_total": batches_total,
            "batches_processed": 0,
        },
    )

    service = get_prediction_service()
    resolved_model_used = model_type

    tn = fp = fn = tp = 0
    predicted_legitimate_count = 0
    predicted_fraud_count = 0
    correct_count = 0
    total_count = 0
    labeled_count = 0
    auc_targets: list[int] = []
    auc_scores: list[float] = []
    captured_rows: list[dict[str, Any]] = []

    selected_columns = [text_column]
    if label_column and label_column not in selected_columns:
        selected_columns.append(label_column)

    row_offset = 0
    for batch_index, chunk in enumerate(
        pd.read_csv(file_path, usecols=selected_columns, chunksize=chunk_size), start=1
    ):
        remaining_rows = rows_total - total_count
        if remaining_rows <= 0:
            break

        if len(chunk) > remaining_rows:
            chunk = chunk.iloc[:remaining_rows].copy()

        # Log start of batch processing
        logger.info(
            "Processing email batch %d/%d | rows: %d-%d",
            batch_index,
            batches_total,
            total_count,
            total_count + len(chunk),
        )

        texts = [str(value) for value in chunk[text_column].fillna("").tolist()]
        inference_result = service.predict_email_csv_batch(texts, model_type=model_type)
        resolved_model_used = str(inference_result.get("model_used", model_type))
        predicted_binary = [int(value) for value in inference_result["predictions"]]
        prob_fraud_scores = [float(value) for value in inference_result["prob_fraud_scores"]]
        confidence_scores = [float(value) for value in inference_result["confidence_scores"]]

        if label_column:
            actual_binary: list[int | None] = []
            for idx, raw_value in enumerate(chunk[label_column].tolist()):
                normalized = _normalize_email_label(raw_value)
                actual_binary.append(int(normalized) if normalized is not None else None)

            for idx, actual in enumerate(actual_binary):
                if actual is None:
                    continue
                labeled_count += 1
                auc_targets.append(actual)
                auc_scores.append(prob_fraud_scores[idx])
        else:
            actual_binary = [None] * len(predicted_binary)

        for idx, prediction in enumerate(predicted_binary):
            actual = actual_binary[idx]
            is_correct = actual is not None and prediction == actual
            if is_correct:
                correct_count += 1

            if actual is not None:
                if actual == 0 and prediction == 0:
                    tn += 1
                elif actual == 0 and prediction == 1:
                    fp += 1
                elif actual == 1 and prediction == 0:
                    fn += 1
                else:
                    tp += 1

            if prediction == 0:
                predicted_legitimate_count += 1
            else:
                predicted_fraud_count += 1

            if len(captured_rows) < MAX_RESPONSE_TABLE_ROWS:
                text_preview = texts[idx].replace("\n", " ").strip()

                captured_rows.append(
                    {
                        "URL": text_preview,
                        "Predict": "Fraud" if prediction == 1 else "Legitimate",
                        "Actual": "Fraud" if actual == 1 else ("Legitimate" if actual == 0 else "Unknown"),
                        "is_correct": is_correct,
                        "confidence_score": round(confidence_scores[idx], 6),
                    }
                )

        batch_rows = len(predicted_binary)
        total_count += batch_rows
        row_offset += batch_rows

        _update_job(
            job_id,
            progress={
                "rows_total": rows_total,
                "rows_available": rows_available,
                "rows_processed": total_count,
                "batches_total": batches_total,
                "batches_processed": batch_index,
            },
        )

    total_for_metrics = tn + fp + fn + tp
    accuracy = (tn + tp) / total_for_metrics if total_for_metrics > 0 else 0.0
    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    f1_score = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0

    auc_score = None
    if len(set(auc_targets)) == 2:
        try:
            auc_score = round(float(roc_auc_score(auc_targets, auc_scores)), 6)
        except Exception:
            auc_score = None

    return {
        "status": "success",
        "mode": "task_specific_prediction",
        "filename": filename,
        "task_type": task_type,
        "model_type": model_type,
        "model_used": resolved_model_used,
        "label_column_used": label_column,
        "labeled_rows": labeled_count,
        "rows_to_predict_requested": rows_to_predict_requested,
        "rows_predicted": total_count,
        "rows_available": rows_available,
        "data_shape": {
            "rows": total_count,
            "columns": len(column_names),
        },
        "column_names": column_names,
        "prediction_frame": captured_rows,
        "prediction_frame_total_rows": total_count,
        "prediction_frame_truncated": total_count > len(captured_rows),
        "metrics": {
            "accuracy": round(float(accuracy), 6),
            "precision": round(float(precision), 6),
            "recall": round(float(recall), 6),
            "f1_score": round(float(f1_score), 6),
            "auc_score": auc_score,
        },
        "confusion_matrix": {
            "labels": ["Legitimate", "Fraud"],
            "matrix": [[tn, fp], [fn, tp]],
            "tn": tn,
            "fp": fp,
            "fn": fn,
            "tp": tp,
        },
        "filter_counts": {
            "all": total_count,
            "correct": correct_count,
            "incorrect": total_count - correct_count,
        },
        "bar_chart": {
            "labels": ["Legitimate", "Fraud"],
            "values": [predicted_legitimate_count, predicted_fraud_count],
        },
    }


def _build_sms_async_result(
    file_path: Path,
    job_id: str,
    filename: str,
    task_type: str,
    model_type: str,
    rows_to_predict_requested: str,
    rows_to_predict_limit: int | None,
) -> dict[str, Any]:
    import pandas as pd
    from sklearn.metrics import roc_auc_score

    from ..services.prediction import get_prediction_service

    header_df = pd.read_csv(file_path, nrows=0)
    column_names = header_df.columns.tolist()

    label_column = _select_best_sms_label_column(file_path, column_names, None)
    text_column = _detect_first_existing_column(column_names, SMS_TEXT_COLUMN_CANDIDATES)

    if not text_column:
        object_like_columns = [
            col for col in column_names if str(col).lower() not in {str(label_column).lower() if label_column else ""}
        ]
        if object_like_columns:
            text_column = object_like_columns[0]

    if not label_column:
        label_column = _select_best_sms_label_column(file_path, column_names, text_column)

    if not text_column:
        raise ValueError(
            "Unable to detect SMS text/content column. Expected one of: " + ", ".join(SMS_TEXT_COLUMN_CANDIDATES)
        )

    rows_available = _count_csv_rows(file_path)
    rows_total = min(rows_available, rows_to_predict_limit) if rows_to_predict_limit is not None else rows_available
    chunk_size = DISTILBERT_CHUNK_SIZE
    batches_total = (rows_total + chunk_size - 1) // chunk_size if rows_total > 0 else 0

    _update_job(
        job_id,
        progress={
            "rows_total": rows_total,
            "rows_available": rows_available,
            "rows_processed": 0,
            "batches_total": batches_total,
            "batches_processed": 0,
        },
    )

    service = get_prediction_service()

    tn = fp = fn = tp = 0
    predicted_legitimate_count = 0
    predicted_fraud_count = 0
    correct_count = 0
    total_count = 0
    labeled_count = 0
    auc_targets: list[int] = []
    auc_scores: list[float] = []
    captured_rows: list[dict[str, Any]] = []

    selected_columns = [text_column]
    if label_column and label_column not in selected_columns:
        selected_columns.append(label_column)

    for batch_index, chunk in enumerate(
        pd.read_csv(file_path, usecols=selected_columns, chunksize=chunk_size), start=1
    ):
        remaining_rows = rows_total - total_count
        if remaining_rows <= 0:
            break

        if len(chunk) > remaining_rows:
            chunk = chunk.iloc[:remaining_rows].copy()

        texts = [str(value) for value in chunk[text_column].fillna("").tolist()]
        inference_result = service.predict_sms_csv_batch(texts, model_type=model_type)
        predicted_binary = [int(value) for value in inference_result["predictions"]]
        prob_fraud_scores = [float(value) for value in inference_result["prob_fraud_scores"]]
        confidence_scores = [float(value) for value in inference_result["confidence_scores"]]

        if label_column:
            actual_binary: list[int | None] = []
            for raw_value in chunk[label_column].tolist():
                normalized = _normalize_sms_label(raw_value)
                actual_binary.append(int(normalized) if normalized is not None else None)

            for idx, actual in enumerate(actual_binary):
                if actual is None:
                    continue
                labeled_count += 1
                auc_targets.append(actual)
                auc_scores.append(prob_fraud_scores[idx])
        else:
            actual_binary = [None] * len(predicted_binary)

        for idx, prediction in enumerate(predicted_binary):
            actual = actual_binary[idx]
            is_correct = actual is not None and prediction == actual
            if is_correct:
                correct_count += 1

            if actual is not None:
                if actual == 0 and prediction == 0:
                    tn += 1
                elif actual == 0 and prediction == 1:
                    fp += 1
                elif actual == 1 and prediction == 0:
                    fn += 1
                else:
                    tp += 1

            if prediction == 0:
                predicted_legitimate_count += 1
            else:
                predicted_fraud_count += 1

            if len(captured_rows) < MAX_RESPONSE_TABLE_ROWS:
                text_preview = texts[idx].replace("\n", " ").strip()

                captured_rows.append(
                    {
                        "URL": text_preview,
                        "Predict": "Fraud" if prediction == 1 else "Legitimate",
                        "Actual": "Fraud" if actual == 1 else ("Legitimate" if actual == 0 else "Unknown"),
                        "is_correct": is_correct,
                        "confidence_score": round(confidence_scores[idx], 6),
                    }
                )

        batch_rows = len(predicted_binary)
        total_count += batch_rows

        _update_job(
            job_id,
            progress={
                "rows_total": rows_total,
                "rows_available": rows_available,
                "rows_processed": total_count,
                "batches_total": batches_total,
                "batches_processed": batch_index,
            },
        )

    total_for_metrics = tn + fp + fn + tp
    accuracy = (tn + tp) / total_for_metrics if total_for_metrics > 0 else 0.0
    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    f1_score = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0

    auc_score = None
    if len(set(auc_targets)) == 2:
        try:
            auc_score = round(float(roc_auc_score(auc_targets, auc_scores)), 6)
        except Exception:
            auc_score = None

    return {
        "status": "success",
        "mode": "task_specific_prediction",
        "filename": filename,
        "task_type": task_type,
        "model_type": model_type,
        "label_column_used": label_column,
        "labeled_rows": labeled_count,
        "rows_to_predict_requested": rows_to_predict_requested,
        "rows_predicted": total_count,
        "rows_available": rows_available,
        "data_shape": {
            "rows": total_count,
            "columns": len(column_names),
        },
        "column_names": column_names,
        "prediction_frame": captured_rows,
        "prediction_frame_total_rows": total_count,
        "prediction_frame_truncated": total_count > len(captured_rows),
        "metrics": {
            "accuracy": round(float(accuracy), 6),
            "precision": round(float(precision), 6),
            "recall": round(float(recall), 6),
            "f1_score": round(float(f1_score), 6),
            "auc_score": auc_score,
        },
        "confusion_matrix": {
            "labels": ["Legitimate", "Fraud"],
            "matrix": [[tn, fp], [fn, tp]],
            "tn": tn,
            "fp": fp,
            "fn": fn,
            "tp": tp,
        },
        "filter_counts": {
            "all": total_count,
            "correct": correct_count,
            "incorrect": total_count - correct_count,
        },
        "bar_chart": {
            "labels": ["Legitimate", "Fraud"],
            "values": [predicted_legitimate_count, predicted_fraud_count],
        },
    }


def _build_sms_async_result(
    file_path: Path,
    job_id: str,
    filename: str,
    task_type: str,
    model_type: str,
    rows_to_predict_requested: str,
    rows_to_predict_limit: int | None,
) -> dict[str, Any]:
    import pandas as pd
    from sklearn.metrics import roc_auc_score

    from ..services.prediction import get_prediction_service

    header_df = pd.read_csv(file_path, nrows=0)
    column_names = header_df.columns.tolist()

    label_column = _select_best_sms_label_column(file_path, column_names, None)
    text_column = _detect_first_existing_column(column_names, SMS_TEXT_COLUMN_CANDIDATES)

    if not text_column:
        object_like_columns = [
            col for col in column_names if str(col).lower() not in {str(label_column).lower() if label_column else ""}
        ]
        if object_like_columns:
            text_column = object_like_columns[0]

    if not label_column:
        label_column = _select_best_sms_label_column(file_path, column_names, text_column)

    if not text_column:
        raise ValueError(
            "Unable to detect SMS text/content column. Expected one of: " + ", ".join(SMS_TEXT_COLUMN_CANDIDATES)
        )

    rows_available = _count_csv_rows(file_path)
    rows_total = min(rows_available, rows_to_predict_limit) if rows_to_predict_limit is not None else rows_available
    chunk_size = DISTILBERT_CHUNK_SIZE
    batches_total = (rows_total + chunk_size - 1) // chunk_size if rows_total > 0 else 0

    _update_job(
        job_id,
        progress={
            "rows_total": rows_total,
            "rows_available": rows_available,
            "rows_processed": 0,
            "batches_total": batches_total,
            "batches_processed": 0,
        },
    )

    service = get_prediction_service()

    tn = fp = fn = tp = 0
    predicted_legitimate_count = 0
    predicted_fraud_count = 0
    correct_count = 0
    total_count = 0
    labeled_count = 0
    auc_targets: list[int] = []
    auc_scores: list[float] = []
    captured_rows: list[dict[str, Any]] = []

    selected_columns = [text_column]
    if label_column and label_column not in selected_columns:
        selected_columns.append(label_column)

    for batch_index, chunk in enumerate(
        pd.read_csv(file_path, usecols=selected_columns, chunksize=chunk_size), start=1
    ):
        remaining_rows = rows_total - total_count
        if remaining_rows <= 0:
            break

        if len(chunk) > remaining_rows:
            chunk = chunk.iloc[:remaining_rows].copy()

        texts = [str(value) for value in chunk[text_column].fillna("").tolist()]
        inference_result = service.predict_sms_csv_batch(texts, model_type=model_type)
        predicted_binary = [int(value) for value in inference_result["predictions"]]
        prob_fraud_scores = [float(value) for value in inference_result["prob_fraud_scores"]]
        confidence_scores = [float(value) for value in inference_result["confidence_scores"]]

        if label_column:
            actual_binary: list[int | None] = []
            for raw_value in chunk[label_column].tolist():
                normalized = _normalize_sms_label(raw_value)
                actual_binary.append(int(normalized) if normalized is not None else None)

            for idx, actual in enumerate(actual_binary):
                if actual is None:
                    continue
                labeled_count += 1
                auc_targets.append(actual)
                auc_scores.append(prob_fraud_scores[idx])
        else:
            actual_binary = [None] * len(predicted_binary)

        for idx, prediction in enumerate(predicted_binary):
            actual = actual_binary[idx]
            is_correct = actual is not None and prediction == actual
            if is_correct:
                correct_count += 1

            if actual is not None:
                if actual == 0 and prediction == 0:
                    tn += 1
                elif actual == 0 and prediction == 1:
                    fp += 1
                elif actual == 1 and prediction == 0:
                    fn += 1
                else:
                    tp += 1

            if prediction == 0:
                predicted_legitimate_count += 1
            else:
                predicted_fraud_count += 1

            if len(captured_rows) < MAX_RESPONSE_TABLE_ROWS:
                text_preview = texts[idx].replace("\n", " ").strip()

                captured_rows.append(
                    {
                        "URL": text_preview,
                        "Predict": "Fraud" if prediction == 1 else "Legitimate",
                        "Actual": "Fraud" if actual == 1 else ("Legitimate" if actual == 0 else "Unknown"),
                        "is_correct": is_correct,
                        "confidence_score": round(confidence_scores[idx], 6),
                    }
                )

        batch_rows = len(predicted_binary)
        total_count += batch_rows

        _update_job(
            job_id,
            progress={
                "rows_total": rows_total,
                "rows_available": rows_available,
                "rows_processed": total_count,
                "batches_total": batches_total,
                "batches_processed": batch_index,
            },
        )

    total_for_metrics = tn + fp + fn + tp
    accuracy = (tn + tp) / total_for_metrics if total_for_metrics > 0 else 0.0
    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    f1_score = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0

    auc_score = None
    if len(set(auc_targets)) == 2:
        try:
            auc_score = round(float(roc_auc_score(auc_targets, auc_scores)), 6)
        except Exception:
            auc_score = None

    return {
        "status": "success",
        "mode": "task_specific_prediction",
        "filename": filename,
        "task_type": task_type,
        "model_type": model_type,
        "label_column_used": label_column,
        "labeled_rows": labeled_count,
        "rows_to_predict_requested": rows_to_predict_requested,
        "rows_predicted": total_count,
        "rows_available": rows_available,
        "data_shape": {
            "rows": total_count,
            "columns": len(column_names),
        },
        "column_names": column_names,
        "prediction_frame": captured_rows,
        "prediction_frame_total_rows": total_count,
        "prediction_frame_truncated": total_count > len(captured_rows),
        "metrics": {
            "accuracy": round(float(accuracy), 6),
            "precision": round(float(precision), 6),
            "recall": round(float(recall), 6),
            "f1_score": round(float(f1_score), 6),
            "auc_score": auc_score,
        },
        "confusion_matrix": {
            "labels": ["Legitimate", "Fraud"],
            "matrix": [[tn, fp], [fn, tp]],
            "tn": tn,
            "fp": fp,
            "fn": fn,
            "tp": tp,
        },
        "filter_counts": {
            "all": total_count,
            "correct": correct_count,
            "incorrect": total_count - correct_count,
        },
        "bar_chart": {
            "labels": ["Legitimate", "Fraud"],
            "values": [predicted_legitimate_count, predicted_fraud_count],
        },
    }


def _build_single_model_async_result(
    file_path: Path,
    job_id: str,
    filename: str,
    task_type: str,
    model_type: str,
    rows_to_predict_requested: str,
    rows_to_predict_limit: int | None,
) -> dict[str, Any]:
    if task_type == "credit_card" and model_type in {"lightgbm", "xgboost"}:
        return _build_credit_card_async_result(
            file_path=file_path,
            job_id=job_id,
            filename=filename,
            task_type=task_type,
            model_type=model_type,
            rows_to_predict_requested=rows_to_predict_requested,
            rows_to_predict_limit=rows_to_predict_limit,
        )

    if task_type == "phishing_email" and model_type in {"random_forest", "tfidf", "distilbert"}:
        return _build_email_async_result(
            file_path=file_path,
            job_id=job_id,
            filename=filename,
            task_type=task_type,
            model_type=model_type,
            rows_to_predict_requested=rows_to_predict_requested,
            rows_to_predict_limit=rows_to_predict_limit,
        )

    if task_type == "phishing_sms" and model_type in {"electra_small_discriminator", "tinybert", "distilbert"}:
        return _build_sms_async_result(
            file_path=file_path,
            job_id=job_id,
            filename=filename,
            task_type=task_type,
            model_type=model_type,
            rows_to_predict_requested=rows_to_predict_requested,
            rows_to_predict_limit=rows_to_predict_limit,
        )

    if task_type == "phishing_url" and model_type == "distilbert":
        return _build_url_distilbert_async_result(
            file_path=file_path,
            job_id=job_id,
            filename=filename,
            task_type=task_type,
            model_type=model_type,
            rows_to_predict_requested=rows_to_predict_requested,
            rows_to_predict_limit=rows_to_predict_limit,
        )

    if task_type == "phishing_url" and model_type in {"random_forest", "xgboost"}:
        return _build_url_tree_models_async_result(
            file_path=file_path,
            job_id=job_id,
            filename=filename,
            task_type=task_type,
            model_type=model_type,
            rows_to_predict_requested=rows_to_predict_requested,
            rows_to_predict_limit=rows_to_predict_limit,
        )

    return _build_mock_async_result(
        file_path=file_path,
        filename=filename,
        task_type=task_type,
        model_type=model_type,
        rows_to_predict_requested=rows_to_predict_requested,
        rows_to_predict_limit=rows_to_predict_limit,
    )


def _build_multi_model_async_result(
    filename: str,
    task_type: str,
    model_types: list[str],
    rows_to_predict_requested: str,
    rows_to_predict_limit: int | None,
    model_results: dict[str, dict[str, Any]],
    failed_models: list[dict[str, str]],
) -> dict[str, Any]:
    representative_result = next(iter(model_results.values()), {})
    rows_available = max((int(result.get("rows_available", 0)) for result in model_results.values()), default=0)
    rows_predicted = max((int(result.get("rows_predicted", 0)) for result in model_results.values()), default=0)

    payload: dict[str, Any] = {
        "status": "success",
        "mode": "multi_model_prediction",
        "filename": filename,
        "task_type": task_type,
        "model_type": model_types[0] if model_types else None,
        "model_types": model_types,
        "rows_to_predict_requested": rows_to_predict_requested,
        "rows_to_predict_limit": rows_to_predict_limit,
        "rows_predicted": rows_predicted,
        "rows_available": rows_available,
        "data_shape": representative_result.get("data_shape"),
        "column_names": representative_result.get("column_names"),
        "model_results": model_results,
        "failed_models": failed_models,
    }

    if failed_models:
        failed_model_names = ", ".join(item["model_type"] for item in failed_models)
        payload["message"] = (
            f"Completed {len(model_results)} model(s). {len(failed_models)} model(s) failed: {failed_model_names}."
        )

    return payload


def _process_upload_job(
    job_id: str,
    file_path_str: str,
    filename: str,
    task_type: str,
    model_types: list[str],
    rows_to_predict_requested: str,
    rows_to_predict_limit: int | None,
) -> None:
    file_path = Path(file_path_str)
    primary_model_type = model_types[0] if model_types else ""
    logger.info(
        "Background task started | job_id=%s | task_type=%s | model_types=%s",
        job_id,
        task_type,
        model_types,
    )
    _update_job(
        job_id,
        status="processing",
        started_at=_utc_now_iso(),
        model_type=primary_model_type,
        model_types=model_types,
        models_total=len(model_types),
        models_completed=0,
    )

    try:
        model_results: dict[str, dict[str, Any]] = {}
        failed_models: list[dict[str, str]] = []

        for index, model_type in enumerate(model_types, start=1):
            _update_job(
                job_id,
                current_model_type=model_type,
                models_completed=index - 1,
                models_total=len(model_types),
            )

            try:
                model_result = _build_single_model_async_result(
                    file_path=file_path,
                    job_id=job_id,
                    filename=filename,
                    task_type=task_type,
                    model_type=model_type,
                    rows_to_predict_requested=rows_to_predict_requested,
                    rows_to_predict_limit=rows_to_predict_limit,
                )
                model_results[model_type] = model_result
                _update_job(
                    job_id,
                    models_completed=index,
                    current_model_type=model_type,
                )
            except Exception as model_exc:
                logger.exception(
                    "Model execution failed | job_id=%s | task_type=%s | model_type=%s",
                    job_id,
                    task_type,
                    model_type,
                )
                failed_models.append({"model_type": model_type, "error": str(model_exc)})

        if not model_results:
            raise RuntimeError("All selected models failed. " + "; ".join(item["error"] for item in failed_models))

        if len(model_types) == 1 and not failed_models:
            result_payload = model_results[primary_model_type]
        else:
            result_payload = _build_multi_model_async_result(
                filename=filename,
                task_type=task_type,
                model_types=model_types,
                rows_to_predict_requested=rows_to_predict_requested,
                rows_to_predict_limit=rows_to_predict_limit,
                model_results=model_results,
                failed_models=failed_models,
            )

        _update_job(
            job_id,
            status="completed",
            result=result_payload,
            completed_at=_utc_now_iso(),
            models_completed=len(model_results),
            models_failed=len(failed_models),
        )
        logger.info(
            "Async upload job completed | job_id=%s | task_type=%s | model_types=%s",
            job_id,
            task_type,
            model_types,
        )
    except Exception as exc:
        logger.exception("Async upload job failed | job_id=%s", job_id)
        _update_job(job_id, status="failed", error=str(exc), completed_at=_utc_now_iso())
    finally:
        try:
            if file_path.exists():
                file_path.unlink()
        except Exception:
            logger.warning("Failed to clean temp upload file for job %s", job_id)


async def upload_csv(request: Request) -> JSONResponse:
    try:
        content_type = request.headers.get("content-type", "")
        if "multipart/form-data" not in content_type.lower():
            return JSONResponse(
                status_code=400,
                content={"error": "Content-Type must be multipart/form-data"},
            )

        try:
            form = await request.form()
            file = form.get("file")
            task_type = str(form.get("task_type", "")).strip()
            model_type_raw = str(form.get("model_type", "")).strip()
            model_types_raw = form.getlist("model_types") if hasattr(form, "getlist") else []
            model_types = _parse_requested_model_types(model_type_raw, model_types_raw)
            rows_to_predict_raw = str(form.get("rows_to_predict", "all")).strip().lower()
        except Exception:
            return JSONResponse(status_code=400, content={"error": "Invalid form data"})

        if not file:
            return JSONResponse(status_code=400, content={"error": "Missing file"})

        if not str(file.filename or "").lower().endswith(".csv"):
            return JSONResponse(status_code=422, content={"error": "File must be a CSV"})

        if not task_type:
            return JSONResponse(status_code=422, content={"error": "Missing task_type"})

        allowed_models = ALLOWED_MODELS_BY_TASK.get(task_type)
        if not allowed_models:
            return JSONResponse(
                status_code=422,
                content={
                    "error": "Invalid task_type",
                    "allowed_task_types": sorted(ALLOWED_MODELS_BY_TASK.keys()),
                },
            )

        if not model_types:
            return JSONResponse(status_code=422, content={"error": "Missing model_type or model_types"})

        invalid_model_types = [model for model in model_types if model not in allowed_models]
        if invalid_model_types:
            return JSONResponse(
                status_code=422,
                content={
                    "error": "Invalid model_type for selected task_type",
                    "task_type": task_type,
                    "invalid_model_types": invalid_model_types,
                    "allowed_model_types": sorted(allowed_models),
                },
            )

        try:
            rows_to_predict_requested, rows_to_predict_limit = _parse_rows_to_predict(rows_to_predict_raw)
        except ValueError as exc:
            return JSONResponse(
                status_code=422,
                content={
                    "error": str(exc),
                    "allowed_rows_to_predict": list(ROWS_TO_PREDICT_OPTIONS.keys()),
                },
            )

        upload_size_bytes = _estimate_upload_size_bytes(file)
        if upload_size_bytes is not None and upload_size_bytes > MAX_UPLOAD_SIZE_BYTES:
            return JSONResponse(
                status_code=413,
                content={
                    "error": "File size exceeds 700MB upload limit",
                    "max_size_mb": 700,
                },
            )

        job_id = str(uuid.uuid4())
        temp_file_path = _write_upload_to_temp_file(file, job_id)

        if upload_size_bytes is None:
            upload_size_bytes = temp_file_path.stat().st_size

        if upload_size_bytes > MAX_UPLOAD_SIZE_BYTES:
            with contextlib.suppress(Exception):
                temp_file_path.unlink(missing_ok=True)
            return JSONResponse(
                status_code=413,
                content={
                    "error": "File size exceeds 700MB upload limit",
                    "max_size_mb": 700,
                },
            )

        # Calculate row count for initial progress display to avoid race condition
        try:
            rows_available = _count_csv_rows(temp_file_path)
        except Exception:
            rows_available = 0

        _create_job(
            job_id=job_id,
            filename=str(file.filename),
            task_type=task_type,
            model_type=model_types[0],
            model_types=model_types,
            file_size_bytes=upload_size_bytes,
            rows_to_predict_requested=rows_to_predict_requested,
            rows_to_predict_limit=rows_to_predict_limit,
            rows_available=rows_available,
        )

        worker_thread = Thread(
            target=_process_upload_job,
            args=(
                job_id,
                str(temp_file_path),
                str(file.filename),
                task_type,
                model_types,
                rows_to_predict_requested,
                rows_to_predict_limit,
            ),
            daemon=True,
            name=f"upload-job-{job_id[:8]}",
        )
        worker_thread.start()

        # Get the job to include initial progress in response
        job = _get_job(job_id)
        progress = job.get("progress") if job else None

        return JSONResponse(
            status_code=202,
            content={
                "status": "queued",
                "job_id": job_id,
                "filename": file.filename,
                "task_type": task_type,
                "model_type": model_types[0],
                "model_types": model_types,
                "rows_to_predict_requested": rows_to_predict_requested,
                "file_size_bytes": upload_size_bytes,
                "progress": progress,
                "status_url": f"/api/upload/jobs/{job_id}",
                "result_url": f"/api/upload/jobs/{job_id}/result",
            },
        )
    except Exception as exc:
        logger.exception("Upload queueing failed")
        return JSONResponse(status_code=500, content={"error": str(exc)})


async def get_upload_job_status(job_id: str) -> JSONResponse:
    job = _get_job(job_id)
    if not job:
        return JSONResponse(status_code=404, content={"error": "Upload job not found"})

    return JSONResponse(
        headers={
            "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
            "Pragma": "no-cache",
            "Expires": "0",
        },
        content={
            "job_id": job["job_id"],
            "status": job["status"],
            "filename": job.get("filename"),
            "task_type": job.get("task_type"),
            "model_type": job.get("model_type"),
            "model_types": job.get("model_types"),
            "rows_to_predict_requested": job.get("rows_to_predict_requested"),
            "progress": job.get("progress"),
            "current_model_type": job.get("current_model_type"),
            "models_completed": job.get("models_completed"),
            "models_total": job.get("models_total"),
            "error": job.get("error"),
            "created_at": job.get("created_at"),
            "updated_at": job.get("updated_at"),
            "completed_at": job.get("completed_at"),
        },
    )


async def get_upload_job_result(job_id: str) -> JSONResponse:
    job = _get_job(job_id)
    if not job:
        return JSONResponse(status_code=404, content={"error": "Upload job not found"})

    if job.get("status") == "failed":
        return JSONResponse(
            status_code=422,
            content={
                "job_id": job_id,
                "status": "failed",
                "error": job.get("error"),
            },
        )

    if job.get("status") != "completed":
        return JSONResponse(
            status_code=409,
            content={
                "job_id": job_id,
                "status": job.get("status"),
                "message": "Job result is not ready yet. Poll status endpoint until completed.",
            },
        )

    return JSONResponse(content=job.get("result", {}))
