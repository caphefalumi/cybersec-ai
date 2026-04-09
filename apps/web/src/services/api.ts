import axios, { type AxiosInstance, type AxiosError, type AxiosResponse } from "axios";
import type { PredictionResult, UploadResponse } from "../types";

const DEFAULT_API_TIMEOUT_MS = 120000;
const UPLOAD_REQUEST_TIMEOUT_MS = 900000;
const UPLOAD_JOB_STATUS_TIMEOUT_MS = 15000;
const UPLOAD_JOB_RESULT_TIMEOUT_MS = 900000;

export const api: AxiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:3000",
  timeout: DEFAULT_API_TIMEOUT_MS,
  headers: { "Content-Type": "application/json" },
});

export const workerApi: AxiosInstance = axios.create({
  baseURL:
    import.meta.env.VITE_WORKER_URL || "https://cybersec-history-worker.dangduytoan13l.workers.dev",
  timeout: DEFAULT_API_TIMEOUT_MS,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem("google_jwt");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

workerApi.interceptors.request.use((config) => {
  const token = sessionStorage.getItem("google_jwt");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

function handleResponseError(
  error: AxiosError<{ error?: string; detail?: string; message?: string }>,
) {
  if (error.code === "ECONNABORTED") {
    throw new Error("Request timed out while waiting for server response. Please wait and retry.");
  }

  if (error.response) {
    if (error.response.status === 401) {
      window.location.href = "/login";
      throw new Error("Session expired. Please sign in again.");
    }
    if (error.response.status === 429) {
      const retryAfter = error.response.headers["retry-after"] || "60";
      throw new Error(`Rate limit exceeded. Please try again in ${retryAfter} seconds.`);
    }
    if (error.response.status === 413) {
      throw new Error("File size exceeds maximum limit (700MB).");
    }
    if (error.response.status === 503) {
      throw new Error("Service is currently unavailable. Please try again later.");
    }
    throw new Error(
      error.response.data?.error ||
        error.response.data?.detail ||
        error.response.data?.message ||
        "An error occurred",
    );
  } else if (error.request) {
    throw new Error("No response from server. Please check your connection.");
  }
  throw new Error(error.message);
}

api.interceptors.response.use((r: AxiosResponse) => r, handleResponseError);
workerApi.interceptors.response.use((r: AxiosResponse) => r, handleResponseError);

export const uploadCSV = async (
  file: File,
  taskType: string,
  modelTypes: string[] | string,
  rowsToPredict: "5000" | "10000" | "100000" | "all" = "all",
): Promise<UploadResponse> => {
  const normalizedModelTypes = Array.isArray(modelTypes)
    ? modelTypes.filter((modelType) => modelType.trim().length > 0)
    : [modelTypes].filter((modelType) => modelType.trim().length > 0);

  if (normalizedModelTypes.length === 0) {
    throw new Error("Please select at least one model type.");
  }

  const formData = new FormData();
  formData.append("file", file);
  formData.append("task_type", taskType);
  formData.append("model_type", normalizedModelTypes[0]);
  normalizedModelTypes.forEach((modelType) => {
    formData.append("model_types", modelType);
  });
  formData.append("rows_to_predict", rowsToPredict);

  const response = await api.post("/api/upload", formData, {
    timeout: UPLOAD_REQUEST_TIMEOUT_MS,
    headers: { "Content-Type": "multipart/form-data" },
  });

  return response.data;
};

export interface UploadJobStatusResponse {
  job_id: string;
  status: "queued" | "processing" | "completed" | "failed";
  filename?: string;
  task_type?: string;
  model_type?: string;
  model_types?: string[];
  rows_to_predict_requested?: "5000" | "10000" | "100000" | "all";
  progress?: {
    rows_total?: number | null;
    rows_available?: number | null;
    rows_processed?: number;
    batches_total?: number | null;
    batches_processed?: number;
  };
  current_model_type?: string;
  models_completed?: number;
  models_total?: number;
  error?: string | null;
  created_at?: string;
  updated_at?: string;
  completed_at?: string;
}

export const getUploadJobStatus = async (jobId: string): Promise<UploadJobStatusResponse> => {
  const response = await api.get(`/api/upload/jobs/${jobId}`, {
    timeout: UPLOAD_JOB_STATUS_TIMEOUT_MS,
    params: { _ts: Date.now() },
  });
  return response.data;
};

export const getUploadJobResult = async (jobId: string): Promise<UploadResponse> => {
  const response = await api.get(`/api/upload/jobs/${jobId}/result`, {
    timeout: UPLOAD_JOB_RESULT_TIMEOUT_MS,
  });
  const data: UploadResponse = response.data;

  const modelResults = data.model_results ? Object.values(data.model_results) : [];
  const firstMetrics = data.metrics || modelResults.find((result) => result.metrics)?.metrics;
  const firstPredictionFrameRows =
    data.prediction_frame_total_rows ||
    modelResults.find((result) => typeof result.prediction_frame_total_rows === "number")
      ?.prediction_frame_total_rows ||
    0;
  const modelUsedLabel = data.model_types?.join(", ") || data.model_type || "unknown";

  try {
    const id = crypto.randomUUID();
    await workerApi.post("/api/predictions", {
      id,
      timestamp: new Date().toISOString(),
      input_type: "csv",
      model_used: modelUsedLabel,
      result_summary: {
        total_rows: firstPredictionFrameRows,
        accuracy: firstMetrics?.accuracy,
        f1_score: firstMetrics?.f1_score,
      },
      metadata: {
        filename: data.filename,
        task_type: data.task_type,
        model_types: data.model_types,
      },
      confidence_avg: null,
    });
  } catch (error) {
    console.error("Failed to save CSV prediction to history", error);
  }

  return data;
};

export const predictURL = async (
  url: string,
  modelType: string = "xgboost",
): Promise<PredictionResult> => {
  const response = await api.post("/api/predict/url", { url, model_type: modelType });
  const result: PredictionResult = response.data;

  try {
    const id = crypto.randomUUID();
    await workerApi.post("/api/predictions", {
      id,
      timestamp: new Date().toISOString(),
      input_type: "url",
      model_used: result.model_type || modelType,
      result_summary: {
        prediction: result.prediction,
        confidence: result.confidence,
        is_phishing: result.is_phishing,
        risk_level: result.risk_level,
      },
      metadata: {
        url,
        prob_fraud: result.prob_fraud,
        prob_legitimate: result.prob_legitimate,
        analysis: result.analysis,
      },
      confidence_avg: result.confidence,
      uncertain_count: result.is_uncertain ? 1 : 0,
    });
  } catch (error) {
    console.error("Failed to save URL prediction to history", error);
  }

  return result;
};

export const predictText = async (text: string): Promise<PredictionResult> => {
  const response = await api.post("/api/predict/text", { text });
  const result: PredictionResult = response.data;

  try {
    const id = crypto.randomUUID();
    await workerApi.post("/api/predictions", {
      id,
      timestamp: new Date().toISOString(),
      input_type: "text",
      model_used: result.model_used || result.model_type || "distilbert",
      result_summary: {
        prediction: result.prediction,
        confidence: result.confidence ?? result.confidence_score,
        is_phishing: result.is_phishing,
        risk_level: result.risk_level,
      },
      metadata: {
        text,
        text_preview: text.substring(0, 80),
        prob_fraud: result.prob_fraud,
        prob_legitimate: result.prob_legitimate,
        analysis: result.analysis,
      },
      confidence_avg: result.confidence,
      uncertain_count: result.is_uncertain ? 1 : 0,
    });
  } catch (error) {
    console.error("Failed to save Text prediction to history", error);
  }

  return result;
};

export const getPredictions = async (
  page: number = 1,
  limit: number = 20,
  inputType?: string | null,
  startDate?: string | null,
  endDate?: string | null,
) => {
  const params: Record<string, number | string> = { page, limit };
  if (inputType) params.input_type = inputType;
  if (startDate) params.start_date = startDate;
  if (endDate) params.end_date = endDate;

  const response = await workerApi.get("/api/predictions", { params });
  return response.data;
};

export const getPredictionById = async (id: string) => {
  const response = await workerApi.get(`/api/predictions/${id}`);
  return response.data;
};

export const deletePrediction = async (id: string) => {
  const response = await workerApi.delete(`/api/predictions/${id}`);
  return response.data;
};

export const clearAllPredictions = async (): Promise<{ success: boolean; deleted: number }> => {
  const response = await workerApi.delete("/api/predictions");
  return response.data;
};

interface StreamData {
  done?: boolean;
  response?: string;
}

export const streamChatMessage = async (
  message: string,
  onChunk?: (chunk: string) => void,
  onDone?: (data: StreamData) => void,
) => {
  const token = sessionStorage.getItem("google_jwt");
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const response = await fetch(
    `${import.meta.env.VITE_WORKER_URL || "https://cybersec-history-worker.dangduytoan13l.workers.dev"}/api/chatbot/stream`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({ message, history: [] }),
    },
  );

  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split("\n");
    buffer = lines.pop() || "";

    for (const line of lines) {
      if (line.startsWith("data: ")) {
        try {
          const data = JSON.parse(line.slice(6));
          if (data.done) {
            if (onDone) onDone(data);
          } else if (data.response) {
            if (onChunk) onChunk(data.response);
          }
        } catch {
          // ignore parse errors
        }
      }
    }
  }

  if (buffer.startsWith("data: ")) {
    try {
      const data = JSON.parse(buffer.slice(6));
      if (onDone) onDone(data);
    } catch {
      // ignore parse errors
    }
  }
};

export default api;

// ── Profile Picture ─────────────────────────────────────────────────────────────

const WORKER_URL =
  import.meta.env.VITE_WORKER_URL || "https://cybersec-history-worker.dangduytoan13l.workers.dev";

export interface AvatarUploadResponse {
  success: boolean;
  avatarUrl: string;
  key: string;
}

export const uploadProfilePicture = async (
  file: File,
  accessToken: string,
): Promise<AvatarUploadResponse> => {
  const formData = new FormData();
  formData.append("avatar", file);

  const response = await fetch(`${WORKER_URL}/api/profile/avatar`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    body: formData,
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || "Failed to upload profile picture");
  }

  return response.json();
};

export const deleteProfilePicture = async (accessToken: string): Promise<void> => {
  const response = await fetch(`${WORKER_URL}/api/profile/avatar`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || "Failed to delete profile picture");
  }
};

export const getProfilePictureUrl = (filename: string): string => {
  return `${WORKER_URL}/api/profile/avatar/${filename}`;
};

export const checkBackendHealth = async (): Promise<{ status: string; service: string }> => {
  try {
    const response = await api.get("/health");
    return response.data;
  } catch {
    return { status: "unhealthy", service: "backend" };
  }
};

export const checkWorkerHealth = async (): Promise<{ status: string; service: string }> => {
  try {
    const response = await workerApi.get("/health");
    return response.data;
  } catch {
    return { status: "unhealthy", service: "worker" };
  }
};
