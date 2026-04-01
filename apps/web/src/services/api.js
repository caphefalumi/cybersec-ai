import axios from 'axios';

// FastAPI backend — prediction endpoints (ML models)
const api = axios.create({
  baseURL: '',  // Vite proxy forwards /api to http://localhost:8000
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
});

// Cloudflare Worker — history endpoints (D1 database)
const workerApi = axios.create({
  baseURL: import.meta.env.VITE_WORKER_URL || 'http://localhost:8787',
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' },
});

// Shared response error handler
function handleResponseError(error) {
  if (error.response) {
    if (error.response.status === 429) {
      const retryAfter = error.response.headers['retry-after'] || 60;
      throw new Error(`Rate limit exceeded. Please try again in ${retryAfter} seconds.`);
    } else if (error.response.status === 413) {
      throw new Error('File size exceeds maximum limit (10MB).');
    } else if (error.response.status === 503) {
      throw new Error('Service is currently unavailable. Please try again later.');
    }
    throw new Error(error.response.data?.error || error.response.data?.detail || 'An error occurred');
  } else if (error.request) {
    throw new Error('No response from server. Please check your connection.');
  }
  throw new Error(error.message);
}

// Request interceptor for logging
api.interceptors.request.use(
  (config) => { console.log(`API Request: ${config.method?.toUpperCase()} ${config.url}`); return config; },
  (error) => Promise.reject(error)
);
api.interceptors.response.use((r) => r, handleResponseError);

workerApi.interceptors.response.use((r) => r, handleResponseError);

// API methods

/**
 * Upload CSV file for batch fraud detection
 * @param {File} file - CSV file to upload
 * @param {string} modelType - Model type ('random_forest' or 'xgboost')
 * @returns {Promise} API response with predictions
 */
export const uploadCSV = async (file, modelType = 'random_forest') => {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('model_type', modelType);
  
  const response = await api.post('/api/upload', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
    onUploadProgress: (progressEvent) => {
      const { loaded, total } = progressEvent;
      console.log(`Upload progress: ${Math.round((loaded / total) * 100)}%`);
    },
  });
  
  return response.data;
};

/**
 * Predict if URL is phishing
 * @param {string} url - URL to analyze
 * @param {string} modelType - Model type ('xgboost', 'random_forest', or 'distilbert')
 * @returns {Promise} API response with prediction
 */
export const predictURL = async (url, modelType = 'xgboost') => {
  const response = await api.post('/api/predict/url', { url, model_type: modelType });
  return response.data;
};

/**
 * Predict if text is phishing
 * @param {string} text - Text content to analyze
 * @param {string} inputType - Type of text ('sms' or 'email')
 * @returns {Promise} API response with prediction
 */
export const predictText = async (text, inputType = 'email') => {
  const response = await api.post('/api/predict/text', {
    text,
    input_type: inputType,
  });
  return response.data;
};

/**
 * Get paginated prediction history
 */
export const getPredictions = async (page = 1, limit = 20, inputType = null, startDate = null, endDate = null) => {
  const params = { page, limit };
  if (inputType) params.input_type = inputType;
  if (startDate) params.start_date = startDate;
  if (endDate) params.end_date = endDate;

  const response = await workerApi.get('/api/predictions', { params });
  return response.data;
};

/**
 * Get specific prediction by ID
 */
export const getPredictionById = async (id) => {
  const response = await workerApi.get(`/api/predictions/${id}`);
  return response.data;
};

/**
 * Delete prediction by ID
 */
export const deletePrediction = async (id) => {
  const response = await workerApi.delete(`/api/predictions/${id}`);
  return response.data;
};

export default api;
