import { useState, useEffect } from 'react';
import { predictURL } from '../services/api';

function URLInputForm({ onSuccess }) {
  const [url, setUrl] = useState('');
  const [selectedModel, setSelectedModel] = useState('xgboost');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isValid, setIsValid] = useState(false);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [startTime, setStartTime] = useState(null);

  useEffect(() => {
    let interval;
    if (loading && startTime) {
      interval = setInterval(() => {
        setElapsedTime(Math.round((Date.now() - startTime) / 100) / 10);
      }, 100);
    }
    return () => clearInterval(interval);
  }, [loading, startTime]);

  const validateURL = (value) => {
    const urlPattern = /^https?:\/\/.+/i;
    return urlPattern.test(value);
  };

  const handleURLChange = (e) => {
    const value = e.target.value;
    setUrl(value);
    setError('');
    
    if (value.trim()) {
      const valid = validateURL(value);
      setIsValid(valid);
      
      if (!valid) {
        setError('URL must start with http:// or https://');
      }
    } else {
      setIsValid(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!url.trim()) {
      setError('Please enter a URL');
      return;
    }

    if (!isValid) {
      setError('Please enter a valid URL');
      return;
    }

    setLoading(true);
    setError('');
    setStartTime(Date.now());
    setElapsedTime(0);

    try {
      const result = await predictURL(url, selectedModel);
      setLoading(false);
      
      if (onSuccess) {
        onSuccess(result);
      }
      
      setUrl('');
      setIsValid(false);
      setElapsedTime(0);
    } catch (err) {
      setLoading(false);
      setError(err.message || 'Failed to analyze URL');
      setElapsedTime(0);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className="mb-8">
        <label htmlFor="url-input" className="block text-base font-medium text-text mb-3">
          Enter URL to Check
        </label>
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-5 flex items-center pointer-events-none">
            <svg className="w-6 h-6 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
            </svg>
          </div>
          <input
            id="url-input"
            type="text"
            value={url}
            onChange={handleURLChange}
            onBlur={() => {
              if (url.trim() && !isValid) {
                setError('URL must start with http:// or https://');
              }
            }}
            placeholder="https://example.com"
            disabled={loading}
            className={`block w-full pl-14 pr-14 py-5 text-lg border-2 rounded-t-xl bg-white text-gray-800 transition-all duration-200 focus:outline-none ${
              url.trim()
                ? isValid
                  ? 'border-green-500 focus:ring-4 focus:ring-green-500/30 focus:border-green-500'
                  : 'border-red-500 focus:ring-4 focus:ring-red-500/30 focus:border-red-500'
                : 'border-gray-200 focus:border-primary focus:ring-4 focus:ring-primary/30 hover:border-gray-300'
            }`}
          />
          {url.trim() && isValid && !loading && (
            <div className="absolute inset-y-0 right-0 pr-5 flex items-center pointer-events-none">
              <svg className="w-6 h-6 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
          )}
          {loading && (
            <div className="absolute inset-y-0 right-0 pr-5 flex items-center pointer-events-none">
              <div className="w-6 h-6 border-3 border-primary border-transparent border-t-primary rounded-full animate-spin"></div>
            </div>
          )}
        </div>
        <div className="mt-4">
          <label htmlFor="model-select" className="block text-base font-medium text-text mb-2">
            Model Selection
          </label>
          <select
            id="model-select"
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value)}
            disabled={loading}
            className="block w-full px-5 py-3 text-base border-2 rounded-xl border-gray-200 bg-white text-gray-800 transition-all duration-200 focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/30 disabled:opacity-50 disabled:cursor-not-allowed hover:border-gray-300 cursor-pointer"
          >
            <option value="xgboost">XGBoost Model</option>
            <option value="random_forest">Random Forest Model</option>
            <option value="distilbert">DistilBERT Model</option>
          </select>
        
        {url.trim() && isValid && (
          <div className="mt-3 flex items-center gap-2 text-base text-green-700 font-medium">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            Valid URL format
          </div>
        )}
      </div>

      {error && (
        <div className="mb-8 p-5 bg-red-50 border border-red-200 rounded-xl">
          <div className="flex items-center gap-3">
            <svg className="w-6 h-6 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <p className="text-lg text-red-700">{error}</p>
          </div>
        </div>
      )}

      {loading && (
        <div className="mb-6 flex items-center justify-center gap-3 p-4 bg-blue-50 rounded-lg">
          <div className="w-5 h-5 border-3 border-primary border-transparent border-t-primary rounded-full animate-spin"></div>
          <span className="text-sm font-medium text-primary animate-pulse">Analyzing... {elapsedTime}s</span>
        </div>
      )}

      <button
        type="submit"
        disabled={!isValid || loading}
        className="w-full mt-8 flex items-center justify-center gap-3 px-8 py-5 text-xl bg-primary text-white font-semibold rounded-xl hover:bg-cyan-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-300 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        {loading ? (
          <>
            <svg className="animate-spin w-6 h-6" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
            </svg>
            Analyzing...
          </>
        ) : (
          <>
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
            Check URL
          </>
        )}
      </button>
      </div>
    </form>
  );
}

export default URLInputForm;
