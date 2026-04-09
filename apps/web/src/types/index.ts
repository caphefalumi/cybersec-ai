// =====================
// API Response Types
// =====================

export interface PredictionResult {
  status?: string;
  prediction?: number;
  label?: string;
  confidence_score?: number;
  url?: string;
  prob_fraud?: number;
  prob_legitimate?: number;
  is_uncertain?: boolean;
  is_phishing: boolean;
  confidence: number;
  model_type: string;
  model_used?: string;
  elapsed_time?: number;
  risk_level?: "low" | "medium" | "high";
  risk_indicators?: Record<string, unknown>;
  top_similar_urls?: Array<{ similar_url: string; URLSimilarityIndex: number }>;
  analysis?: string;
  suspicious_keywords?: string[];
}

export interface UploadResponse {
  status: "queued" | "success" | "failed" | string;
  job_id?: string;
  status_url?: string;
  result_url?: string;
  file_size_bytes?: number;
  rows_to_predict_requested?: "5000" | "10000" | "100000" | "all";
  rows_predicted?: number;
  rows_available?: number;
  progress?: {
    rows_total?: number | null;
    rows_available?: number | null;
    rows_processed?: number;
    batches_total?: number | null;
    batches_processed?: number;
  };
  mode?: "mock_upload" | "task_specific_prediction" | "multi_model_prediction";
  message?: string;
  filename?: string;
  task_type?: string;
  model_type?: string;
  model_types?: string[];
  model_used?: string;
  label_column_used?: string | null;
  labeled_rows?: number;
  data_shape?: {
    rows: number;
    columns: number;
  };
  column_names?: string[];
  prediction_frame?: Array<{
    URL: string;
    Predict: "Legitimate" | "Fraud";
    Actual: "Legitimate" | "Fraud" | "Unknown";
    is_correct: boolean;
    confidence_score: number;
  }>;
  prediction_frame_total_rows?: number;
  prediction_frame_truncated?: boolean;
  metrics?: {
    accuracy: number;
    precision: number;
    recall: number;
    f1_score: number;
    auc_score: number | null;
  };
  confusion_matrix?: {
    labels: ["Legitimate", "Fraud"];
    matrix: number[][];
    tn: number;
    fp: number;
    fn: number;
    tp: number;
  };
  filter_counts?: {
    all: number;
    correct: number;
    incorrect: number;
  };
  bar_chart?: {
    labels: ["Legitimate", "Fraud"];
    values: number[];
  };
  model_results?: Record<
    string,
    {
      status?: string;
      mode?: "mock_upload" | "task_specific_prediction";
      message?: string;
      filename?: string;
      task_type?: string;
      model_type?: string;
      model_used?: string;
      label_column_used?: string | null;
      labeled_rows?: number;
      rows_to_predict_requested?: "5000" | "10000" | "100000" | "all";
      rows_predicted?: number;
      rows_available?: number;
      data_shape?: {
        rows: number;
        columns: number;
      };
      column_names?: string[];
      prediction_frame?: Array<{
        URL: string;
        Predict: "Legitimate" | "Fraud";
        Actual: "Legitimate" | "Fraud" | "Unknown";
        is_correct: boolean;
        confidence_score: number;
      }>;
      prediction_frame_total_rows?: number;
      prediction_frame_truncated?: boolean;
      metrics?: {
        accuracy: number;
        precision: number;
        recall: number;
        f1_score: number;
        auc_score: number | null;
      };
      confusion_matrix?: {
        labels: ["Legitimate", "Fraud"];
        matrix: number[][];
        tn: number;
        fp: number;
        fn: number;
        tp: number;
      };
      filter_counts?: {
        all: number;
        correct: number;
        incorrect: number;
      };
      bar_chart?: {
        labels: ["Legitimate", "Fraud"];
        values: number[];
      };
    }
  >;
  failed_models?: Array<{ model_type: string; error: string }>;
  predictions?: PredictionResult[];
  total?: number;
}

// =====================
// Chatbot Types
// =====================

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  toolResults?: ToolResult[];
}

export interface ToolResult {
  tool: "analyze_url" | "analyze_text";
  result?: {
    is_phishing?: boolean;
    confidence?: number;
    risk_level?: string;
    analysis?: string;
    suspicious_keywords?: string[];
  };
}

export interface ChatRequest {
  message: string;
  history: ChatMessage[];
}

export interface ChatResponse {
  response: string;
  done: boolean;
  toolResults?: ToolResult[];
}

// =====================
// Prediction History Types
// =====================

export interface PredictionHistoryItem {
  id: string;
  input_type: "url" | "text" | "sms";
  input_value: string;
  is_phishing: boolean;
  confidence: number;
  risk_level: string;
  model_type: string;
  created_at: string;
}

export interface HistoryQueryParams {
  page?: number;
  limit?: number;
  input_type?: string;
  start_date?: string;
  end_date?: string;
}

export interface HistoryResponse {
  predictions: PredictionHistoryItem[];
  total: number;
  page: number;
  limit: number;
}

// =====================
// Component Props Types
// =====================

export interface URLInputFormProps {
  onSuccess?: (result: PredictionResult) => void;
  onError?: (error: Error) => void;
}

export interface TextInputFormProps {
  onSuccess?: (result: PredictionResult) => void;
  onError?: (error: Error) => void;
}

export interface CSVUploadFormProps {
  onSuccess?: (result: UploadResponse) => void;
  onError?: (error: Error) => void;
}

export interface PredictionResultProps {
  result: PredictionResult;
}

export interface ModelMetricsProps {
  accuracy?: number;
  precision?: number;
  recall?: number;
  f1Score?: number;
  modelType?: string;
}

// =====================
// Chart Data Types
// =====================

export interface ChartData {
  labels: string[];
  values: number[];
}

export interface PieChartData extends ChartData {
  colors?: string[];
}

export interface LineChartData {
  labels: string[];
  datasets: {
    label: string;
    data: number[];
    borderColor?: string;
    backgroundColor?: string;
  }[];
}

// =====================
// Export Types
// =====================

export type ModelType =
  | "random_forest"
  | "xgboost"
  | "logistic_regression"
  | "distilbert"
  | "tfidf"
  | "tinybert"
  | "electra_small_discriminator";
export type InputType = "email" | "sms" | "url";
export type RiskLevel = "low" | "medium" | "high";

export interface ApiError {
  error: string;
  status_code?: number;
  message?: string;
}

export interface PaginationInfo {
  page: number;
  limit: number;
  total: number;
  has_more: boolean;
}

export function formatConfidence(score: number): string {
  return `${(score * 100).toFixed(1)}%`;
}

export function getRiskColor(level: string): string {
  switch (level) {
    case "high":
      return "text-red-600";
    case "medium":
      return "text-yellow-600";
    case "low":
      return "text-green-600";
    default:
      return "text-gray-600";
  }
}
