import { useState, type FormEvent, type ChangeEvent } from "react";
import { predictText } from "../services/api";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import ErrorMessage from "./ErrorMessage";
import type { PredictionResult } from "../types";

interface Props {
  onSuccess?: (result: PredictionResult) => void;
  onError?: (error: Error) => void;
}

const TextInputForm: React.FC<Props> = ({ onSuccess }) => {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const minChars = 10;
  const charCount = text.length;
  const isValid = charCount >= minChars;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) {
      setError("Please enter text to analyze");
      return;
    }
    if (!isValid) {
      setError(`Text must be at least ${minChars} characters`);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const result = await predictText(text);
      setLoading(false);
      if (onSuccess) onSuccess(result);
      setText("");
    } catch (err) {
      setLoading(false);
      setError(err instanceof Error ? err.message : "Failed to analyze text");
    }
  };

  const progressPct = Math.min((charCount / minChars) * 100, 100);

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Textarea */}
      <div>
        <label htmlFor="text-input" className="block text-sm font-semibold text-text mb-2">
          Enter Email or SMS Content
        </label>
        <textarea
          id="text-input"
          value={text}
          onChange={(e: ChangeEvent<HTMLTextAreaElement>) => {
            setText(e.target.value);
            setError("");
          }}
          placeholder="Paste message content to analyze for phishing..."
          disabled={loading}
          rows={7}
          aria-label="Enter text content to analyze"
          aria-describedby="char-count-hint"
          className="block w-full px-4 py-3 border-2 border-sky-200 rounded-xl bg-surface text-text placeholder-text-muted focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all duration-200 resize-none hover:border-primary/50 disabled:opacity-60 disabled:cursor-not-allowed"
        />
        <div id="char-count-hint" className="mt-2 flex items-center justify-between text-xs">
          <span
            className={
              charCount < minChars && charCount > 0 ? "text-warning font-medium" : "text-text-muted"
            }
          >
            {charCount} characters
          </span>
          <span className={isValid ? "text-success font-medium" : "text-text-muted"}>
            {isValid ? "Minimum met" : `${minChars - charCount} more needed`}
          </span>
        </div>
        <div className="mt-1 h-1.5 bg-sky-100 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${isValid ? "bg-success" : "bg-warning"}`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {error && <ErrorMessage message={error} />}

      {/* Submit */}
      <button
        type="submit"
        disabled={!isValid || loading}
        className="w-full flex items-center justify-center gap-3 px-6 py-4 bg-green-500 text-white font-semibold rounded-xl hover:bg-green-600 hover:shadow-lg hover:scale-[1.02] active:scale-[0.98] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed disabled:hover:scale-100 disabled:hover:shadow-none transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500 focus-visible:ring-offset-2 min-h-14"
      >
        {loading ? (
          <>
            <div
              className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"
              role="status"
              aria-label="Analyzing"
            ></div>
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
