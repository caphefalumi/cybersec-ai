import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000',
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
});

const workerApi = axios.create({
  baseURL: import.meta.env.VITE_WORKER_URL || 'https://cybersec-backend.toandang13.workers.dev',
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
});

function handleResponseError(error) {
  if (error.response) {
    if (error.response.status === 401) {
      window.location.href = '/login';
      throw new Error('Session expired. Please sign in again.');
    }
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

api.interceptors.response.use((r) => r, handleResponseError);
workerApi.interceptors.response.use((r) => r, handleResponseError);

export const uploadCSV = async (file, modelType = 'random_forest') => {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('model_type', modelType);
  
  const response = await workerApi.post('/api/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  
  return response.data;
};

export const predictURL = async (url, modelType = 'xgboost') => {
  const response = await workerApi.post('/api/predict/url', { url, model_type: modelType });
  return response.data;
};

export const predictText = async (text, inputType = 'email') => {
  const response = await workerApi.post('/api/predict/text', {
    text,
    input_type: inputType,
  });
  return response.data;
};

export const getPredictions = async (page = 1, limit = 20, inputType = null, startDate = null, endDate = null) => {
  const params = { page, limit };
  if (inputType) params.input_type = inputType;
  if (startDate) params.start_date = startDate;
  if (endDate) params.end_date = endDate;

  const response = await workerApi.get('/api/predictions', { params });
  return response.data;
};

export const getPredictionById = async (id) => {
  const response = await workerApi.get(`/api/predictions/${id}`);
  return response.data;
};

export const deletePrediction = async (id) => {
  const response = await workerApi.delete(`/api/predictions/${id}`);
  return response.data;
};

export const sendChatMessage = async (message, history = []) => {
  const response = await workerApi.post('/api/chatbot', {
    message,
    history,
  });
  return response.data;
};

export const streamChatMessage = async (message, onChunk, onDone) => {
  const response = await fetch(`${import.meta.env.VITE_WORKER_URL || 'https://cybersec-history-worker.dangduytoan13l.workers.dev'}/api/chatbot/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, history: [] }),
  });
  
  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status}`);
  }
  
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    
    buffer += decoder.decode(value, { stream: true });
    
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    
    for (const line of lines) {
      if (line.startsWith('data: ')) {
        try {
          const data = JSON.parse(line.slice(6));
          if (data.done) {
            if (onDone) onDone(data);
          } else if (data.response) {
            if (onChunk) onChunk(data.response);
          }
        } catch (e) {
          // Skip malformed JSON
        }
      }
    }
  }
  
  if (buffer.startsWith('data: ')) {
    try {
      const data = JSON.parse(buffer.slice(6));
      if (onDone) onDone(data);
    } catch (e) {
      // Skip malformed JSON
    }
  }
};

export default api;
