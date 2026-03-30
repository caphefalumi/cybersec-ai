import { useState, useEffect } from 'react';
import { predictText } from '../services/api';

function TextInputForm({ onSuccess, initialInputType = 'email' }) {
  const [text, setText] = useState('');
  const [inputType, setInputType] = useState(initialInputType);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (initialInputType && (initialInputType === 'email' || initialInputType === 'sms')) {
      setInputType(initialInputType);
    }
  }, [initialInputType]);

  const updateURLParam = (type) => {
    const url = new URL(window.location.href);
    url.searchParams.set('type', type);
    window.history.pushState({}, '', url.toString());
  };

  const handleInputTypeChange = (type) => {
    setInputType(type);
    updateURLParam(type);
  };

  const charCount = text.length;
  const minChars = 10;
  const isValid = charCount >= minChars;

  const handleTextChange = (e) => {
    setText(e.target.value);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!text.trim()) {
      setError('Please enter text to analyze');
      return;
    }

    if (!isValid) {
      setError(`Text must be at least ${minChars} characters`);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const result = await predictText(text, inputType);
      setLoading(false);
      
      if (onSuccess) {
        onSuccess(result);
      }
      
      setText('');
    } catch (err) {
      setLoading(false);
      setError(err.message || 'Failed to analyze text');
    }
  };

  const getCharCountStyles = () => {
    if (charCount === 0) return 'text-gray-500';
    if (charCount < minChars) return 'text-amber-700';
    return 'text-green-700';
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className="mb-8">
        <label className="block text-base font-semibold text-gray-800 mb-3">
          Text Type
        </label>
        <div className="flex gap-4">
          <button
            type="button"
            onClick={() => handleInputTypeChange('email')}
            disabled={loading}
            className={`flex-1 flex items-center justify-center gap-3 px-5 py-4 text-lg rounded-xl border-2 transition-all duration-200 cursor-pointer font-medium ${
              inputType === 'email'
                ? 'bg-cyan-50 border-primary text-primary'
                : 'bg-white border-gray-200 text-gray-700 hover:border-gray-300 hover:bg-gray-50'
            } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2`}
          >
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
            Email
          </button>
          <button
            type="button"
            onClick={() => handleInputTypeChange('sms')}
            disabled={loading}
            className={`flex-1 flex items-center justify-center gap-3 px-5 py-4 text-lg rounded-xl border-2 transition-all duration-200 cursor-pointer font-medium ${
              inputType === 'sms'
                ? 'bg-red-50 border-red-400 text-red-700'
                : 'bg-white border-gray-200 text-gray-700 hover:border-gray-300 hover:bg-gray-50'
            } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2`}
          >
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
            </svg>
            SMS
          </button>
        </div>
      </div>

      <div className="mb-8">
        <label htmlFor="text-input" className="block text-base font-semibold text-gray-800 mb-3">
          Enter Text Content
        </label>
        <textarea
          id="text-input"
          value={text}
          onChange={handleTextChange}
          placeholder={inputType === 'email' ? "Paste email content to analyze for phishing..." : "Enter SMS message to check for fraud..."}
          disabled={loading}
          rows={8}
          className="block w-full px-5 py-5 text-lg border-2 border-gray-200 rounded-xl bg-white text-gray-800 placeholder-gray-400 focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/30 transition-all resize-none hover:border-gray-300"
        />
        
        <div className={`mt-4 flex items-center justify-between text-base font-medium ${getCharCountStyles()}`}>
          <span>{charCount} characters</span>
          <span className={charCount >= minChars ? 'text-green-700 font-semibold' : ''}>
            {charCount < minChars ? `${minChars - charCount} more needed` : 'Minimum met ✓'}
          </span>
        </div>
        
        <div className="mt-4">
          <div className="h-3 bg-gray-200 rounded-full overflow-hidden">
            <div 
              className={`h-full rounded-full transition-all duration-300 ${
                charCount >= minChars ? 'bg-green-500' : 'bg-amber-500'
              }`}
              style={{ width: `${Math.min((charCount / minChars) * 100, 100)}%` }}
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="mb-8 p-5 bg-red-50 border border-red-200 rounded-xl">
          <div className="flex items-center gap-3">
            <svg className="w-6 h-6 text-red-600 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <p className="text-lg text-red-800 font-medium">{error}</p>
          </div>
        </div>
      )}

      <button
        type="submit"
        disabled={!isValid || loading}
        className="w-full flex items-center justify-center gap-3 px-8 py-5 text-xl bg-primary text-white font-semibold rounded-xl hover:bg-cyan-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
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
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
            </svg>
            Analyze Text
          </>
        )}
      </button>
    </form>
  );
}

export default TextInputForm;
