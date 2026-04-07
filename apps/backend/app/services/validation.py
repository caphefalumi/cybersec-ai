"""
Validation schemas for API requests.
"""
from pydantic import BaseModel, Field, field_validator
from typing import Literal


class URLInput(BaseModel):
    url: str = Field(..., description="URL to analyze")
    model_type: Literal["xgboost", "random_forest", "distilbert"] = Field(
        default="xgboost",
        description="Model type to use for prediction"
    )
    
    @field_validator("url")
    @classmethod
    def validate_url(cls, v: str) -> str:
        if not v.startswith(("http://", "https://")):
            raise ValueError("URL must start with http:// or https://")
        if len(v) > 2048:
            raise ValueError("URL too long (max 2048 characters)")
        return v


class TextInput(BaseModel):
    text: str = Field(..., min_length=10, description="Text content to analyze")
    input_type: Literal["email", "sms"] = Field(default="email", description="Type of text input")
    model_type: Literal[
        "random_forest",
        "tfidf",
        "distilbert",
        "tinybert",
        "electra_small_discriminator",
    ] | None = Field(default=None, description="Optional model type to use for prediction")

    @field_validator("text")
    @classmethod
    def sanitize_text(cls, v: str) -> str:
        v = v.strip()
        suspicious_patterns = ["<script", "javascript:", "onerror=", "onclick="]
        for pattern in suspicious_patterns:
            if pattern.lower() in v.lower():
                raise ValueError(f"Suspicious pattern detected: {pattern}")
        return v

    @field_validator("model_type")
    @classmethod
    def validate_model_type(cls, value, info):
        if value is None:
            return value

        input_type = info.data.get("input_type")
        allowed_models = {
            "email": {"random_forest", "tfidf", "distilbert"},
            "sms": {"distilbert", "tinybert", "electra_small_discriminator"},
        }

        if input_type in allowed_models and value not in allowed_models[input_type]:
            raise ValueError(f"Model '{value}' is not supported for input_type '{input_type}'")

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
