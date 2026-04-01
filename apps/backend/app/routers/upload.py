import logging
import time
import uuid
import os
import httpx
from fastapi import Request
from fastapi.responses import JSONResponse

logger = logging.getLogger(__name__)

WORKER_URL = os.environ.get("WORKER_URL", "https://cybersec-history-worker.dangduytoan13l.workers.dev")


async def save_to_worker(input_type: str, model_used: str, result_summary: dict, metadata: dict = None):
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            await client.post(
                f"{WORKER_URL}/api/predictions",
                json={
                    "id": str(uuid.uuid4()),
                    "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ"),
                    "input_type": input_type,
                    "model_used": model_used,
                    "result_summary": result_summary,
                    "metadata": metadata,
                }
            )
    except Exception as e:
        logger.warning(f"Failed to save to worker (non-fatal): {e}")


async def upload_csv(request: Request) -> JSONResponse:
    try:
        content_type = request.headers.get("content-type", "")
        
        if "multipart/form-data" not in content_type.lower():
            return JSONResponse(
                status_code=400,
                content={"error": "Content-Type must be multipart/form-data"}
            )
        
        try:
            form = await request.form()
            file = form.get("file")
            model_type = form.get("model_type", "random_forest")
        except Exception:
            return JSONResponse(
                status_code=400,
                content={"error": "Invalid form data"}
            )
        
        if not file:
            return JSONResponse(status_code=400, content={"error": "Missing file"})
        
        if model_type not in ["random_forest", "xgboost"]:
            return JSONResponse(
                status_code=422,
                content={"error": "model_type must be 'random_forest' or 'xgboost'" }
            )
        
        try:
            from ..services.prediction import get_prediction_service
            import pandas as pd
            import io
            
            contents = await file.read()
            df = pd.read_csv(io.BytesIO(contents))
            logger.info(f"Parsed {file.filename} file successfully")
            logger.info(f"CSV columns: {df.columns.tolist()}")
            logger.info(f"CSV shape: {df.shape}")
        except ImportError:
            logger.warning("pandas not available, returning fallback response")
            return JSONResponse(content={
                "status": "success",
                "filename": file.filename,
                "model_type": model_type,
                "predictions": [],
                "labels": [],
                "confidence_scores": [],
                "uncertain_flags": [],
                "summary_statistics": {"total": 0, "fraud": 0, "safe": 0},
                "top_risk_items": [],
                "note": "ML models not loaded - deployment may need model files",
            })
        except Exception as e:
            return JSONResponse(
                status_code=400,
                content={"error": f"Failed to parse CSV: {str(e)}"}
            )
        
        if df.empty:
            return JSONResponse(status_code=400, content={"error": "CSV file is empty"})
        
        try:
            service = get_prediction_service()
            results = service.predict_csv(df, model_type=model_type)
        except Exception as e:
            logger.error(f"Prediction failed: {e}")
            return JSONResponse(
                status_code=500,
                content={"error": f"Prediction failed: {str(e)}"}
            )
        
        summary = results.get("summary_statistics", {})
        result_summary = {
            "filename": file.filename,
            "total": summary.get("total", 0),
            "fraud": summary.get("fraud", 0),
            "safe": summary.get("safe", 0),
        }
        metadata = {
            "predictions": results.get("predictions", []),
            "labels": results.get("labels", []),
            "confidence_scores": results.get("confidence_scores", []),
            "uncertain_flags": results.get("uncertain_flags", []),
            "top_risk_items": results.get("top_risk_items", []),
        }
        
        await save_to_worker("csv", model_type, result_summary, metadata)
        
        return JSONResponse(content={
            "status": "success",
            "filename": file.filename,
            "model_type": model_type,
            "predictions": results["predictions"],
            "labels": results["labels"],
            "confidence_scores": results["confidence_scores"],
            "uncertain_flags": results["uncertain_flags"],
            "summary_statistics": results["summary_statistics"],
            "top_risk_items": results["top_risk_items"],
        })
    except Exception as e:
        logger.error(f"Upload error: {e}")
        return JSONResponse(status_code=500, content={"error": str(e)})
