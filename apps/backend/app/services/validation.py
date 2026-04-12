"""
Validation schemas for API requests.
"""

from typing import Literal

from pydantic import BaseModel, Field, field_validator


class URLInput(BaseModel):
    url: str = Field(..., description="URL to analyze")
    model_type: Literal["xgboost", "random_forest", "distilbert"] = Field(
        default="xgboost", description="Model type to use for prediction"
    )

    @field_validator("url")
    @classmethod
    def validate_url(cls, v: str) -> str:
        if not v.startswith(("http://", "https://")):
            raise ValueError("URL must start with http:// or https://")
        # 2048 chars matches the practical browser URL length limit.
        if len(v) > 2048:
            raise ValueError("URL too long (max 2048 characters)")
        return v


class TextInput(BaseModel):
    text: str = Field(..., min_length=10, description="Text content to analyze")
    input_type: Literal["text", "email", "sms"] = Field(
        default="text",
        description="Unified single-text mode. Legacy values 'email' and 'sms' are accepted for compatibility.",
    )
    model_type: Literal["distilbert"] | None = Field(
        default=None,
        description="Optional model override for compatibility. Only 'distilbert' is supported.",
    )

    @field_validator("text")
    @classmethod
    def sanitize_text(cls, v: str) -> str:
        v = v.strip()
        # These patterns indicate attempts to inject HTML/JS through the text
        # analysis endpoint rather than submitting legitimate content.
        suspicious_patterns = ["<script", "javascript:", "onerror=", "onclick="]
        for pattern in suspicious_patterns:
            if pattern.lower() in v.lower():
                raise ValueError(f"Suspicious pattern detected: {pattern}")
        return v

    @field_validator("model_type")
    @classmethod
    def validate_model_type(cls, value, info):
        _ = info
        # Only distilbert is shipped for text inference; validation prevents
        # callers from requesting unavailable model variants.
        if value is not None and value != "distilbert":
            raise ValueError("Only model_type 'distilbert' is supported for text prediction")
        return value


def validate_csv_file_size(file, max_size_mb: int = 700) -> None:
    file.file.seek(0, 2)
    size = file.file.tell()
    file.file.seek(0)
    if size > max_size_mb * 1024 * 1024:
        raise ValueError(f"File too large (max {max_size_mb}MB)")


def validate_csv_extension(filename: str) -> None:
    if not filename.lower().endswith(".csv"):
        raise ValueError("File must be a CSV")
