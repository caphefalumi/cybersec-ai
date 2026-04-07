from pydantic import BaseModel


class UploadJobResponse(BaseModel):
    status: str
    job_id: str
    filename: str | None
    task_type: str | None
    model_type: str | None
    rows_to_predict_requested: str | None
    file_size_bytes: int | None
    progress: dict | None
    status_url: str
    result_url: str


class UploadStatusResponse(BaseModel):
    job_id: str
    status: str
    filename: str | None
    task_type: str | None
    model_type: str | None
    rows_to_predict_requested: str | None
    progress: dict | None
    error: str | None
    created_at: str | None
    updated_at: str | None
    completed_at: str | None
