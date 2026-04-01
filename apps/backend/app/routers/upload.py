import logging
from fastapi import Request
from fastapi.responses import JSONResponse

logger = logging.getLogger(__name__)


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
