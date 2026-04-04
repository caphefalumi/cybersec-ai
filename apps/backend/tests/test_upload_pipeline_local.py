from io import BytesIO
import time

from fastapi.testclient import TestClient

from app.main import app


def test_csv_upload_async_echo_pipeline_local() -> None:
    client = TestClient(app)

    csv_content = "id,amount,label\n1,10.5,0\n2,33.2,1\n3,0.5,0\n"
    files = {
        "file": ("local-pipeline.csv", BytesIO(csv_content.encode("utf-8")), "text/csv")
    }
    data = {
        "task_type": "credit_card",
        "model_type": "xgboost",
        "rows_to_predict": "all",
    }

    upload_response = client.post("/api/upload", data=data, files=files)
    assert upload_response.status_code == 202

    payload = upload_response.json()
    assert payload["status"] == "queued"
    assert payload["job_id"]

    job_id = payload["job_id"]

    status_payload = None
    for _ in range(20):
        status_response = client.get(f"/api/upload/jobs/{job_id}")
        assert status_response.status_code == 200
        status_payload = status_response.json()

        if status_payload["status"] in {"completed", "failed"}:
            break
        time.sleep(0.1)

    assert status_payload is not None
    assert status_payload["status"] == "completed", status_payload

    result_response = client.get(f"/api/upload/jobs/{job_id}/result")
    assert result_response.status_code == 200

    result_payload = result_response.json()
    assert result_payload["status"] == "success"
    assert result_payload["mode"] == "mock_upload"

    assert result_payload["column_names"] == ["id", "amount", "label"]
    assert result_payload["rows_available"] == 3
    assert result_payload["rows_predicted"] == 3

    assert "echo_rows" in result_payload
    assert len(result_payload["echo_rows"]) == 3
    assert result_payload["echo_rows"][0]["id"] == 1
    assert result_payload["echo_rows"][0]["amount"] == 10.5
    assert result_payload["echo_rows"][0]["label"] == 0

    assert result_payload["prediction_frame_total_rows"] == 3
    assert len(result_payload["prediction_frame"]) == 3
