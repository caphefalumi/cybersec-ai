from datetime import datetime, timezone
from typing import Optional, Literal

from pydantic import BaseModel, Field, ConfigDict


class PredictionRecord(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "id": "pred_20240115_123456_abc123",
                "timestamp": "2024-01-15T12:34:56.789Z",
                "input_type": "csv",
                "model_used": "random_forest",
                "result_summary": {
                    "total_count": 100,
                    "fraud_count": 15,
                    "fraud_percentage": 15.0,
                },
            }
        }
    )

    id: str = Field(..., description="Unique identifier for the prediction record")
    timestamp: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        description="UTC timestamp when prediction was created",
    )
    input_type: Literal["csv", "url", "text"] = Field(
        ..., description="Type of input data (csv, url, or text)"
    )
    model_used: str = Field(..., description="Name of the AI model used for prediction")
    result_summary: dict = Field(
        ..., description="Summary of prediction results"
    )
    metadata: Optional[dict] = Field(
        default=None, description="Additional metadata"
    )
    confidence_avg: Optional[float] = Field(
        default=None, description="Average confidence score"
    )
    uncertain_count: Optional[int] = Field(
        default=None, description="Number of predictions flagged as uncertain"
    )


class PredictionHistoryStorage:
    def __init__(self, storage_path: str = "data/prediction_history.json"):
        import json
        import logging
        from pathlib import Path

        self.storage_path = Path(storage_path)
        self._json = json
        self._logger = logging.getLogger(__name__)
        self._ensure_storage_exists()

    def _ensure_storage_exists(self) -> None:
        self.storage_path.parent.mkdir(parents=True, exist_ok=True)
        if not self.storage_path.exists():
            self._write_records([])

    def _read_records(self):
        try:
            with open(self.storage_path, "r", encoding="utf-8") as f:
                return self._json.load(f) or []
        except Exception:
            return []

    def _write_records(self, records):
        with open(self.storage_path, "w", encoding="utf-8") as f:
            self._json.dump(records, f, indent=2, default=str)

    def add_prediction(self, record: PredictionRecord) -> PredictionRecord:
        records = self._read_records()
        record_dict = record.model_dump(mode="json")
        records.insert(0, record_dict)
        if len(records) > 100:
            records = records[:100]
        self._write_records(records)
        return record

    def get_all_predictions(self, limit: int = 100, offset: int = 0):
        records = self._read_records()[offset : offset + limit]
        return [PredictionRecord(**r) for r in records if r]

    def get_prediction_by_id(self, prediction_id: str):
        for r in self._read_records():
            if r.get("id") == prediction_id:
                return PredictionRecord(**r)
        return None

    def delete_prediction(self, prediction_id: str) -> bool:
        records = self._read_records()
        before = len(records)
        records = [r for r in records if r.get("id") != prediction_id]
        if len(records) < before:
            self._write_records(records)
            return True
        return False


_prediction_storage: Optional[PredictionHistoryStorage] = None


def get_prediction_storage() -> PredictionHistoryStorage:
    global _prediction_storage
    if _prediction_storage is None:
        _prediction_storage = PredictionHistoryStorage()
    return _prediction_storage
