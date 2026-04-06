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
    assert result_payload["mode"] == "task_specific_prediction"

    assert result_payload["column_names"] == ["id", "amount", "label"]
    assert result_payload["rows_available"] == 3
    assert result_payload["rows_predicted"] == 3

    assert "metrics" in result_payload
    assert "confusion_matrix" in result_payload
    assert result_payload["confusion_matrix"]["labels"] == ["Legitimate", "Fraud"]

    assert result_payload["prediction_frame_total_rows"] == 3
    assert len(result_payload["prediction_frame"]) == 3


def test_csv_upload_async_phishing_url_random_forest_pipeline_local() -> None:
    client = TestClient(app)

    csv_content = "\n".join([
        "URLs,Labels",
        "https://www.google.com,0",
        "https://www.wikipedia.org,0",
        "http://secure-login-paypal.verify-account.example.com/signin,1",
        "http://bank-update-confirm.example.net/reset?token=abc123,1",
    ])
    files = {
        "file": ("phishing-url.csv", BytesIO(csv_content.encode("utf-8")), "text/csv")
    }
    data = {
        "task_type": "phishing_url",
        "model_type": "random_forest",
        "rows_to_predict": "all",
    }

    upload_response = client.post("/api/upload", data=data, files=files)
    assert upload_response.status_code == 202

    payload = upload_response.json()
    assert payload["status"] == "queued"
    assert payload["job_id"]

    job_id = payload["job_id"]

    status_payload = None
    for _ in range(40):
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
    assert result_payload["mode"] == "task_specific_prediction"
    assert result_payload["task_type"] == "phishing_url"
    assert result_payload["model_type"] == "random_forest"
    assert result_payload["rows_available"] == 4
    assert result_payload["rows_predicted"] == 4

    assert "metrics" in result_payload
    assert set(result_payload["metrics"].keys()) == {"accuracy", "precision", "recall", "f1_score", "auc_score"}

    assert "confusion_matrix" in result_payload
    assert result_payload["confusion_matrix"]["labels"] == ["Legitimate", "Fraud"]

    assert "prediction_frame" in result_payload
    assert len(result_payload["prediction_frame"]) == 4


def test_csv_upload_async_phishing_email_pipeline_local() -> None:
    client = TestClient(app)

    csv_content = "\n".join([
        "Email Text,Email Type",
        '"Dear user, your account has been suspended. Click verify now.",phishing',
        '"Team update: sprint review moved to Friday 2pm.",legitimate',
        '"Security notice: verify password to avoid lock.",phishing',
        '"Lunch menu this week is published on the intranet.",legitimate',
    ])
    files = {
        "file": ("phishing-email.csv", BytesIO(csv_content.encode("utf-8")), "text/csv")
    }
    data = {
        "task_type": "phishing_email",
        "model_type": "tfidf",
        "rows_to_predict": "all",
    }

    upload_response = client.post("/api/upload", data=data, files=files)
    assert upload_response.status_code == 202

    payload = upload_response.json()
    assert payload["status"] == "queued"
    assert payload["job_id"]

    job_id = payload["job_id"]

    status_payload = None
    for _ in range(40):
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
    assert result_payload["mode"] == "task_specific_prediction"
    assert result_payload["task_type"] == "phishing_email"
    assert result_payload["model_type"] == "tfidf"
    assert result_payload["rows_available"] == 4
    assert result_payload["rows_predicted"] == 4

    assert "metrics" in result_payload
    assert set(result_payload["metrics"].keys()) == {"accuracy", "precision", "recall", "f1_score", "auc_score"}

    assert "confusion_matrix" in result_payload
    assert result_payload["confusion_matrix"]["labels"] == ["Legitimate", "Fraud"]

    assert "prediction_frame" in result_payload
    assert len(result_payload["prediction_frame"]) == 4
