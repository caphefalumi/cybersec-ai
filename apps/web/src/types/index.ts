// =====================
// API Response Types
// =====================

export interface PredictionResult {
  is_phishing: boolean;
  confidence: number;
  model_type: string;
  elapsed_time?: number;
  risk_level?: 'low' | 'medium' | 'high';
  analysis?: string;
  suspicious_keywords?: string[];
}

export interface UploadResponse {
  predictions: PredictionResult[];
  total: number;
}

// =====================
// Chatbot Types
// =====================

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  toolResults?: ToolResult[];
}

export interface ToolResult {
  tool: 'analyze_url' | 'analyze_text';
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
  input_type: 'url' | 'text' | 'sms';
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

export type ModelType = 'random_forest' | 'xgboost' | 'logistic_regression' | 'distilbert';
export type InputType = 'email' | 'sms' | 'url';
export type RiskLevel = 'low' | 'medium' | 'high';