import { useState } from 'react';
import { predictURL } from '../services/api';
import {
  LinkIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
  ShieldCheckIcon
} from '@heroicons/react/24/outline';
import ErrorMessage from './ErrorMessage';

function URLInputForm({ onSuccess }) {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isValid, setIsValid] = useState(false);

  const validateURL = (value) => /^https?:\/\/.+/i.test(value);

  const handleURLChange = (e) => {
    const value = e.target.value;
    setUrl(value);
    setError('');
    if (value.trim()) {
      const valid = validateURL(value);
      setIsValid(valid);
      if (!valid) setError('URL must start with http:// or https://');
    } else {
      setIsValid(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!url.trim()) { setError('Please enter a URL'); return; }
    if (!isValid) { setError('Please enter a valid URL'); return; }
    setLoading(true); setError('');
    try {
      const result = await predictURL(url);
      setLoading(false);
      if (onSuccess) onSuccess(result);
      setUrl(''); setIsValid(false);
    } catch (err) {
      setLoading(false);
      setError(err.message || 'Failed to analyze URL');
    }
  };

  const inputBorderClass = url.trim()
    ? isValid
      ? 'border-success focus:ring-success/20 focus:border-success'
      : 'border-danger focus:ring-danger/20 focus:border-danger'
    : 'border-sky-200 focus:border-primary focus:ring-primary/20 hover:border-primary/50';

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <label htmlFor="url-input" className="block text-sm font-semibold text-text mb-2">
          Enter URL to Check
        </label>
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
            <LinkIcon className="w-5 h-5 text-text-muted" />
          </div>
          <input
            id="url-input"
            type="url"
            value={url}
            onChange={handleURLChange}
            onBlur={() => { if (url.trim() && !isValid) setError('URL must start with http:// or https://'); }}
            placeholder="https://example.com"
            disabled={loading}
            aria-label="Enter URL to analyze"
            aria-describedby={error ? 'url-error' : undefined}
            aria-invalid={!!error}
            className={`block w-full pl-11 pr-11 py-3 border-2 rounded-xl bg-surface text-text placeholder-text-muted focus:outline-none focus:ring-2 transition-all duration-200 disabled:opacity-60 disabled:cursor-not-allowed ${inputBorderClass}`}
          />
          {url.trim() && (
            <div className="absolute inset-y-0 right-0 pr-4 flex items-center pointer-events-none">
              {isValid
                ? <CheckCircleIcon className="w-5 h-5 text-success" />
                : <ExclamationCircleIcon className="w-5 h-5 text-danger" />
              }
            </div>
          )}
        </div>
        {url.trim() && isValid && (
          <p className="mt-2 text-xs text-success font-medium flex items-center gap-1">
            <CheckCircleIcon className="w-4 h-4" />
            Valid URL format
          </p>
        )}
      </div>

      {error && <ErrorMessage message={error} />}

      <button
        type="submit"
        disabled={!isValid || loading}
        className="w-full flex items-center justify-center gap-3 px-6 py-4 bg-cta text-white font-semibold rounded-xl hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cta focus-visible:ring-offset-2"
      >
        {loading ? (
          <>
            <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" role="status" aria-label="Analyzing"></div>
            Analyzing...
          </>
        ) : (
          <>
            <ShieldCheckIcon className="w-5 h-5" />
            Check URL
          </>
        )}
      </button>
    </form>
  );
}

export default URLInputForm;
