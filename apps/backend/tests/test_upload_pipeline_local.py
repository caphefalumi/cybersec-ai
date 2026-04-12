from io import BytesIO
import time
from unittest.mock import patch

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


def test_csv_upload_async_phishing_email_distilbert_pipeline_local() -> None:
    client = TestClient(app)

    csv_content = "\n".join([
        "Email Text,Email Type",
        '"Dear user, verify your account immediately.",phishing',
        '"Weekly report has been shared in the workspace.",legitimate',
        '"Your mailbox will be suspended unless you confirm now.",phishing',
        '"Reminder: team standup at 9 AM tomorrow.",legitimate',
    ])
    files = {
        "file": ("phishing-email-distilbert.csv", BytesIO(csv_content.encode("utf-8")), "text/csv")
    }
    data = {
        "task_type": "phishing_email",
        "model_type": "distilbert",
        "rows_to_predict": "all",
    }

    class _FakeEmailDistilBertService:
        def predict_email_csv_batch(self, texts: list[str], model_type: str = "tfidf"):
            assert model_type == "distilbert"

            predictions = [
                1 if any(keyword in text.lower() for keyword in ["verify", "suspended", "confirm", "account"]) else 0
                for text in texts
            ]
            prob_fraud_scores = [0.9 if pred == 1 else 0.1 for pred in predictions]
            prob_legitimate_scores = [1.0 - score for score in prob_fraud_scores]
            confidence_scores = [max(fraud, legit) for fraud, legit in zip(prob_fraud_scores, prob_legitimate_scores)]

            return {
                "predictions": predictions,
                "labels": ["Fraud" if pred == 1 else "Legitimate" for pred in predictions],
                "confidence_scores": confidence_scores,
                "prob_fraud_scores": prob_fraud_scores,
                "prob_legitimate_scores": prob_legitimate_scores,
                "uncertain_flags": [False for _ in predictions],
                "model_used": "distilbert_email",
            }

    with patch("app.services.prediction.get_prediction_service", return_value=_FakeEmailDistilBertService()):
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
        assert result_payload["model_type"] == "distilbert"
        assert result_payload["rows_available"] == 4
        assert result_payload["rows_predicted"] == 4

        assert "metrics" in result_payload
        assert set(result_payload["metrics"].keys()) == {"accuracy", "precision", "recall", "f1_score", "auc_score"}

        assert "confusion_matrix" in result_payload
        assert result_payload["confusion_matrix"]["labels"] == ["Legitimate", "Fraud"]

        assert "prediction_frame" in result_payload
        assert len(result_payload["prediction_frame"]) == 4


def test_csv_upload_async_phishing_sms_distilbert_pipeline_local() -> None:
    client = TestClient(app)

    csv_content = "\n".join([
        "Message,Type",
        '"Hey, are we still meeting at 6pm?",ham',
        '"URGENT: verify your bank account immediately",spam',
        '"Security alert: confirm OTP to avoid account block",smishing',
        '"Lunch order closes in 15 minutes",ham',
    ])
    files = {
        "file": ("phishing-sms-distilbert.csv", BytesIO(csv_content.encode("utf-8")), "text/csv")
    }
    data = {
        "task_type": "phishing_sms",
        "model_type": "distilbert",
        "rows_to_predict": "all",
    }

    class _FakeSmsDistilBertService:
        def predict_sms_csv_batch(self, texts: list[str], model_type: str = "distilbert"):
            assert model_type == "distilbert"

            predictions = [
                1 if any(keyword in text.lower() for keyword in ["verify", "confirm", "urgent", "bank", "otp"]) else 0
                for text in texts
            ]
            prob_fraud_scores = [0.88 if pred == 1 else 0.12 for pred in predictions]
            prob_legitimate_scores = [1.0 - score for score in prob_fraud_scores]
            confidence_scores = [max(fraud, legit) for fraud, legit in zip(prob_fraud_scores, prob_legitimate_scores)]

            return {
                "predictions": predictions,
                "labels": ["Fraud" if pred == 1 else "Legitimate" for pred in predictions],
                "confidence_scores": confidence_scores,
                "prob_fraud_scores": prob_fraud_scores,
                "prob_legitimate_scores": prob_legitimate_scores,
                "uncertain_flags": [False for _ in predictions],
                "model_used": "distilbert_sms",
            }

    with patch("app.services.prediction.get_prediction_service", return_value=_FakeSmsDistilBertService()):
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
        assert result_payload["task_type"] == "phishing_sms"
        assert result_payload["model_type"] == "distilbert"
        assert result_payload["rows_available"] == 4
        assert result_payload["rows_predicted"] == 4
        assert result_payload["label_column_used"] == "Type"

        assert "metrics" in result_payload
        assert set(result_payload["metrics"].keys()) == {"accuracy", "precision", "recall", "f1_score", "auc_score"}

        assert "confusion_matrix" in result_payload
        assert result_payload["confusion_matrix"]["labels"] == ["Legitimate", "Fraud"]

        assert "prediction_frame" in result_payload
        assert len(result_payload["prediction_frame"]) == 4


def test_csv_upload_phishing_sms_rejects_unsupported_model_type() -> None:
    client = TestClient(app)

    csv_content = "TEXT,LABEL\nhello world,ham\n"
    files = {
        "file": ("sms-invalid-model.csv", BytesIO(csv_content.encode("utf-8")), "text/csv")
    }
    data = {
        "task_type": "phishing_sms",
        "model_type": "invalid_model_xyz",
        "rows_to_predict": "all",
    }

    upload_response = client.post("/api/upload", data=data, files=files)
    assert upload_response.status_code == 422

    payload = upload_response.json()
    assert payload["error"] == "Invalid model_type for selected task_type"
    assert payload["task_type"] == "phishing_sms"
    assert set(payload["allowed_model_types"]) == {"distilbert", "electra_small_discriminator", "tinybert"}


def test_csv_upload_async_phishing_email_random_forest_pipeline_local() -> None:
    client = TestClient(app)

    csv_content = "\n".join(
        [
            "Email Text,Email Type",
            '"Please verify your account now.",phishing',
            '"Meeting moved to 3 PM.",legitimate',
            '"Urgent action required: reset password.",phishing',
            '"Lunch with team tomorrow.",legitimate',
        ]
    )
    files = {
        "file": ("phishing-email-rf.csv", BytesIO(csv_content.encode("utf-8")), "text/csv")
    }
    data = {
        "task_type": "phishing_email",
        "model_type": "random_forest",
        "rows_to_predict": "all",
    }

    class _FakeEmailRandomForestService:
        def predict_email_csv_batch(self, texts: list[str], model_type: str = "tfidf"):
            assert model_type == "random_forest"

            predictions = [
                1 if any(keyword in text.lower() for keyword in ["verify", "urgent", "reset", "account"]) else 0
                for text in texts
            ]
            prob_fraud_scores = [0.87 if pred == 1 else 0.13 for pred in predictions]
            prob_legitimate_scores = [1.0 - score for score in prob_fraud_scores]
            confidence_scores = [max(fraud, legit) for fraud, legit in zip(prob_fraud_scores, prob_legitimate_scores)]

            return {
                "predictions": predictions,
                "labels": ["Fraud" if pred == 1 else "Legitimate" for pred in predictions],
                "confidence_scores": confidence_scores,
                "prob_fraud_scores": prob_fraud_scores,
                "prob_legitimate_scores": prob_legitimate_scores,
                "uncertain_flags": [False for _ in predictions],
                "model_used": "email_random_forest_dataset2",
            }

    with patch("app.services.prediction.get_prediction_service", return_value=_FakeEmailRandomForestService()):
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
        assert result_payload["model_type"] == "random_forest"
        assert result_payload["model_used"] == "email_random_forest_dataset2"
        assert result_payload["rows_available"] == 4
        assert result_payload["rows_predicted"] == 4

        assert "metrics" in result_payload
        assert set(result_payload["metrics"].keys()) == {"accuracy", "precision", "recall", "f1_score", "auc_score"}

        assert "confusion_matrix" in result_payload
        assert result_payload["confusion_matrix"]["labels"] == ["Legitimate", "Fraud"]

        assert "bar_chart" in result_payload
        assert result_payload["bar_chart"]["labels"] == ["Legitimate", "Fraud"]

        assert "prediction_frame" in result_payload
        assert len(result_payload["prediction_frame"]) == 4


def test_csv_upload_phishing_email_rejects_unsupported_model_type() -> None:
    client = TestClient(app)

    csv_content = "Email Text,Email Type\n\"hello\",legitimate\n"
    files = {
        "file": ("email-invalid-model.csv", BytesIO(csv_content.encode("utf-8")), "text/csv")
    }
    data = {
        "task_type": "phishing_email",
        "model_type": "invalid_model_xyz",
        "rows_to_predict": "all",
    }

    upload_response = client.post("/api/upload", data=data, files=files)
    assert upload_response.status_code == 422

    payload = upload_response.json()
    assert payload["error"] == "Invalid model_type for selected task_type"
    assert payload["task_type"] == "phishing_email"
    assert set(payload["allowed_model_types"]) == {"distilbert", "random_forest", "tfidf"}


def test_csv_upload_async_credit_card_multi_model_pipeline_local() -> None:
    client = TestClient(app)

    csv_content = "\n".join(
        [
            "id,amount,label",
            "1,10.5,0",
            "2,33.2,1",
            "3,0.5,0",
            "4,50.1,1",
        ]
    )
    files = {
        "file": ("credit-card-multi-model.csv", BytesIO(csv_content.encode("utf-8")), "text/csv")
    }
    data = {
        "task_type": "credit_card",
        "model_types": "xgboost,lightgbm",
        "rows_to_predict": "all",
    }

    class _FakeCreditCardRoutingService:
        def predict_csv(self, df, model_type="xgboost", threshold_override=None, use_bundle_threshold=True):
            _ = threshold_override
            _ = use_bundle_threshold

            row_count = len(df)
            if model_type == "xgboost":
                predictions = [0 for _ in range(row_count)]
                confidence_scores = [0.71 for _ in range(row_count)]
                prob_fraud_scores = [0.29 for _ in range(row_count)]
                model_used = "credit_card_1"
            elif model_type == "lightgbm":
                predictions = [1 for _ in range(row_count)]
                confidence_scores = [0.83 for _ in range(row_count)]
                prob_fraud_scores = [0.83 for _ in range(row_count)]
                model_used = "credit_card_2"
            else:
                raise ValueError(f"Unexpected model_type: {model_type}")

            return {
                "predictions": predictions,
                "labels": ["Fraud" if value == 1 else "Legitimate" for value in predictions],
                "confidence_scores": confidence_scores,
                "prob_fraud_scores": prob_fraud_scores,
                "prob_legitimate_scores": [1.0 - score for score in prob_fraud_scores],
                "uncertain_flags": [False for _ in predictions],
                "model_used": model_used,
            }

    with patch("app.services.prediction.get_prediction_service", return_value=_FakeCreditCardRoutingService()):
        upload_response = client.post("/api/upload", data=data, files=files)
        assert upload_response.status_code == 202

        payload = upload_response.json()
        assert payload["status"] == "queued"
        assert payload["job_id"]
        assert set(payload["model_types"]) == {"xgboost", "lightgbm"}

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
        assert result_payload["mode"] == "multi_model_prediction"
        assert result_payload["task_type"] == "credit_card"
        assert set(result_payload["model_types"]) == {"xgboost", "lightgbm"}

        model_results = result_payload["model_results"]
        assert set(model_results.keys()) == {"xgboost", "lightgbm"}

        for model_type in ["xgboost", "lightgbm"]:
            model_result = model_results[model_type]
            assert model_result["status"] == "success"
            assert model_result["mode"] == "task_specific_prediction"
            assert model_result["task_type"] == "credit_card"
            assert model_result["rows_available"] == 4
            assert model_result["rows_predicted"] == 4
            assert "metrics" in model_result
            assert "confusion_matrix" in model_result
            assert "bar_chart" in model_result
            assert "prediction_frame" in model_result

        assert model_results["xgboost"].get("model_used") == "credit_card_1"
        assert model_results["lightgbm"].get("model_used") == "credit_card_2"


def test_csv_upload_async_credit_card_cr_line_endings_pipeline_local() -> None:
    client = TestClient(app)

    csv_content = "id,amount,label\r1,10.5,0\r2,33.2,1\r3,0.5,0\r"
    files = {
        "file": ("credit-card-cr-line-endings.csv", BytesIO(csv_content.encode("utf-8")), "text/csv")
    }
    data = {
        "task_type": "credit_card",
        "model_type": "xgboost",
        "rows_to_predict": "all",
    }

    class _FakeCreditCardService:
        def predict_csv(self, df, model_type="xgboost", threshold_override=None, use_bundle_threshold=True):
            _ = model_type
            _ = threshold_override
            _ = use_bundle_threshold

            row_count = len(df)
            predictions = [0 for _ in range(row_count)]

            return {
                "predictions": predictions,
                "labels": ["Legitimate" for _ in predictions],
                "confidence_scores": [0.73 for _ in predictions],
                "prob_fraud_scores": [0.27 for _ in predictions],
                "prob_legitimate_scores": [0.73 for _ in predictions],
                "uncertain_flags": [False for _ in predictions],
                "model_used": "credit_card_1",
            }

    with patch("app.services.prediction.get_prediction_service", return_value=_FakeCreditCardService()):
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
        assert result_payload["task_type"] == "credit_card"
        assert result_payload["rows_available"] == 3
        assert result_payload["rows_predicted"] == 3
        assert len(result_payload["prediction_frame"]) == 3


def test_csv_upload_async_credit_card_auc_uses_prob_fraud_scores() -> None:
    client = TestClient(app)

    csv_content = "\n".join(
        [
            "id,amount,label",
            "1,10.5,0",
            "2,33.2,1",
            "3,0.5,0",
            "4,50.1,1",
        ]
    )
    files = {
        "file": ("credit-card-auc-regression.csv", BytesIO(csv_content.encode("utf-8")), "text/csv")
    }
    data = {
        "task_type": "credit_card",
        "model_type": "xgboost",
        "rows_to_predict": "all",
    }

    class _FakeCreditCardAucService:
        def predict_csv(self, df, model_type="xgboost", threshold_override=None, use_bundle_threshold=True):
            _ = model_type
            _ = threshold_override
            _ = use_bundle_threshold

            row_count = len(df)
            base_predictions = [0, 1, 0, 1]
            base_prob_fraud_scores = [0.05, 0.95, 0.10, 0.90]

            predictions = [base_predictions[idx % len(base_predictions)] for idx in range(row_count)]
            prob_fraud_scores = [base_prob_fraud_scores[idx % len(base_prob_fraud_scores)] for idx in range(row_count)]

            # Deliberately make confidence non-discriminative to prove AUC uses prob_fraud_scores.
            confidence_scores = [0.99 for _ in range(row_count)]

            return {
                "predictions": predictions,
                "labels": ["Fraud" if value == 1 else "Legitimate" for value in predictions],
                "confidence_scores": confidence_scores,
                "prob_fraud_scores": prob_fraud_scores,
                "prob_legitimate_scores": [1.0 - score for score in prob_fraud_scores],
                "uncertain_flags": [False for _ in predictions],
                "model_used": "credit_card_1",
            }

    with patch("app.services.prediction.get_prediction_service", return_value=_FakeCreditCardAucService()):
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
        assert result_payload["task_type"] == "credit_card"

        metrics = result_payload["metrics"]
        assert metrics["accuracy"] == 1.0
        assert metrics["precision"] == 1.0
        assert metrics["recall"] == 1.0
        assert metrics["f1_score"] == 1.0
        assert metrics["auc_score"] == 1.0


def test_csv_upload_async_credit_card_prediction_frame_prioritizes_incorrect_rows_when_truncated() -> None:
    client = TestClient(app)

    csv_content = "\n".join(
        [
            "id,amount,label",
            "1,10.5,0",
            "2,33.2,0",
            "3,0.5,1",
            "4,50.1,1",
        ]
    )
    files = {
        "file": ("credit-card-truncated-frame.csv", BytesIO(csv_content.encode("utf-8")), "text/csv")
    }
    data = {
        "task_type": "credit_card",
        "model_type": "xgboost",
        "rows_to_predict": "all",
    }

    class _FakeCreditCardOrderingService:
        def predict_csv(self, df, model_type="xgboost", threshold_override=None, use_bundle_threshold=True):
            _ = model_type
            _ = threshold_override
            _ = use_bundle_threshold

            row_count = len(df)
            base_predictions = [0, 0, 0, 0]
            base_prob_fraud_scores = [0.11, 0.22, 0.33, 0.44]
            base_confidence_scores = [0.89, 0.78, 0.67, 0.56]

            predictions = [base_predictions[idx % len(base_predictions)] for idx in range(row_count)]
            prob_fraud_scores = [base_prob_fraud_scores[idx % len(base_prob_fraud_scores)] for idx in range(row_count)]
            confidence_scores = [base_confidence_scores[idx % len(base_confidence_scores)] for idx in range(row_count)]

            return {
                "predictions": predictions,
                "labels": ["Fraud" if value == 1 else "Legitimate" for value in predictions],
                "confidence_scores": confidence_scores,
                "prob_fraud_scores": prob_fraud_scores,
                "prob_legitimate_scores": [1.0 - score for score in prob_fraud_scores],
                "uncertain_flags": [False for _ in predictions],
                "model_used": "credit_card_1",
            }

    with (
        patch("app.routers.upload.MAX_RESPONSE_TABLE_ROWS", 2),
        patch("app.services.prediction.get_prediction_service", return_value=_FakeCreditCardOrderingService()),
    ):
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
        assert result_payload["task_type"] == "credit_card"
        assert result_payload["rows_predicted"] == 4

        prediction_frame = result_payload["prediction_frame"]
        assert len(prediction_frame) == 2
        assert result_payload["prediction_frame_truncated"] is True
        assert result_payload["filter_counts"]["incorrect"] == 2

        assert all(row["Actual"] == "Fraud" for row in prediction_frame)
        assert all(row["is_correct"] is False for row in prediction_frame)
