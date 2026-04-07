import { useState, type FormEvent, type ChangeEvent } from 'react';
import { predictText } from '../services/api';
import {
  EnvelopeIcon,
  ChatBubbleLeftRightIcon,
  MagnifyingGlassIcon
} from '@heroicons/react/24/outline';
import ErrorMessage from './ErrorMessage';
import type { PredictionResult } from '../types';

interface Props {
  onSuccess?: (result: PredictionResult) => void;
  onError?: (error: Error) => void;
  initialInputType?: 'email' | 'sms';
}

const SMS_MODEL_OPTIONS = [
  { value: 'distilbert', label: 'DistilBERT' },
  { value: 'tinybert', label: 'TinyBERT' },
  { value: 'electra_small_discriminator', label: 'ELECTRA Small' },
] as const;

const TextInputForm: React.FC<Props> = ({ onSuccess, initialInputType = 'email' }) => {
  const [text, setText] = useState('');
  const [inputType, setInputType] = useState<'email' | 'sms'>(() => {
    return (initialInputType === 'email' || initialInputType === 'sms') 
      ? initialInputType 
      : 'email';
  });
  const [smsModelType, setSmsModelType] = useState<typeof SMS_MODEL_OPTIONS[number]['value']>('distilbert');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleInputTypeChange = (type: 'email' | 'sms') => {
    setInputType(type);
    const url = new URL(window.location.href);
    url.searchParams.set('type', type);
    window.history.pushState({}, '', url.toString());
  };

  const minChars = 10;
  const charCount = text.length;
  const isValid = charCount >= minChars;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) { setError('Please enter text to analyze'); return; }
    if (!isValid) { setError(`Text must be at least ${minChars} characters`); return; }
    setLoading(true); setError('');
    try {
      const result = await predictText(
        text,
        inputType,
        inputType === 'sms' ? smsModelType : undefined,
      );
      setLoading(false);
      if (onSuccess) onSuccess(result);
      setText('');
    } catch (err) {
      setLoading(false);
      setError(err instanceof Error ? err.message : 'Failed to analyze text');
    }
  };

  const progressPct = Math.min((charCount / minChars) * 100, 100);

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Type Toggle */}
      <div>
        <label className="block text-sm font-semibold text-text mb-2">Text Type</label>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => handleInputTypeChange('email')}
            disabled={loading}
            aria-pressed={inputType === 'email'}
            className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl border-2 transition-all duration-200 cursor-pointer font-medium text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${
              inputType === 'email'
                ? 'bg-primary/10 border-primary text-primary'
                : 'bg-surface border-sky-200 text-text-muted hover:border-primary/50 hover:text-primary'
            } disabled:opacity-60 disabled:cursor-not-allowed`}
          >
            <EnvelopeIcon className="w-5 h-5" />
            Email
          </button>
          <button
            type="button"
            onClick={() => handleInputTypeChange('sms')}
            disabled={loading}
            aria-pressed={inputType === 'sms'}
            className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl border-2 transition-all duration-200 cursor-pointer font-medium text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${
              inputType === 'sms'
                ? 'bg-danger/10 border-danger text-danger'
                : 'bg-surface border-sky-200 text-text-muted hover:border-danger/50 hover:text-danger'
            } disabled:opacity-60 disabled:cursor-not-allowed`}
          >
            <ChatBubbleLeftRightIcon className="w-5 h-5" />
            SMS
          </button>
        </div>
      </div>

      {inputType === 'sms' && (
        <div>
          <label htmlFor="sms-model-type" className="block text-sm font-semibold text-text mb-2">
            SMS Model
          </label>
          <select
            id="sms-model-type"
            value={smsModelType}
            onChange={(e: ChangeEvent<HTMLSelectElement>) => setSmsModelType(e.target.value as typeof SMS_MODEL_OPTIONS[number]['value'])}
            disabled={loading}
            aria-label="Select SMS model type"
            className="block w-full px-4 py-3 border-2 border-sky-200 rounded-xl bg-surface text-text focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all duration-200 cursor-pointer hover:border-primary/50 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {SMS_MODEL_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </div>
      )}

      {/* Textarea */}
      <div>
        <label htmlFor="text-input" className="block text-sm font-semibold text-text mb-2">
          Enter Text Content
        </label>
        <textarea
          id="text-input"
          value={text}
          onChange={(e: ChangeEvent<HTMLTextAreaElement>) => { setText(e.target.value); setError(''); }}
          placeholder={inputType === 'email' ? 'Paste email content to analyze for phishing...' : 'Enter SMS message to check for fraud...'}
          disabled={loading}
          rows={7}
          aria-label={`Enter ${inputType} content to analyze`}
          aria-describedby="char-count-hint"
          className="block w-full px-4 py-3 border-2 border-sky-200 rounded-xl bg-surface text-text placeholder-text-muted focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all duration-200 resize-none hover:border-primary/50 disabled:opacity-60 disabled:cursor-not-allowed"
        />
        <div id="char-count-hint" className="mt-2 flex items-center justify-between text-xs">
          <span className={charCount < minChars && charCount > 0 ? 'text-warning font-medium' : 'text-text-muted'}>
            {charCount} characters
          </span>
          <span className={isValid ? 'text-success font-medium' : 'text-text-muted'}>
            {isValid ? 'Minimum met' : `${minChars - charCount} more needed`}
          </span>
        </div>
        <div className="mt-1 h-1.5 bg-sky-100 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${isValid ? 'bg-success' : 'bg-warning'}`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {error && <ErrorMessage message={error} />}

      {/* Submit */}
      <button
        type="submit"
        disabled={!isValid || loading}
        className="w-full flex items-center justify-center gap-3 px-6 py-4 bg-green-500 text-white font-semibold rounded-xl hover:bg-green-600 hover:shadow-lg hover:scale-[1.02] active:scale-[0.98] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed disabled:hover:scale-100 disabled:hover:shadow-none transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500 focus-visible:ring-offset-2 min-h-[56px]"
      >
        {loading ? (
          <>
            <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" role="status" aria-label="Analyzing"></div>
            Analyzing...
          </>
        ) : (
          <>
            <MagnifyingGlassIcon className="w-5 h-5" />
            Analyze Text
          </>
        )}
      </button>
    </form>
  );
};

export default TextInputForm;
