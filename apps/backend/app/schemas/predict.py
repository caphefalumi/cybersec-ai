from pydantic import BaseModel


class URLPredictResponse(BaseModel):
    status: str
    url: str
    prediction: int
    label: str
    confidence_score: float
    prob_fraud: float | None
    prob_legitimate: float | None
    is_uncertain: bool
    risk_level: str
    risk_indicators: dict
    top_similar_urls: list
    model_used: str
    elapsed_time: float
    features: dict


class TextPredictResponse(BaseModel):
    status: str
    text: str
    input_type: str
    prediction: int
    label: str
    confidence_score: float
    is_uncertain: bool
    suspicious_keywords: list
    elapsed_time: float
