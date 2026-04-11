import { useState, useEffect, type FormEvent, type ChangeEvent } from "react";
import { predictURL } from "../services/api";
import { LinkIcon, CheckCircleIcon, ShieldCheckIcon } from "@heroicons/react/24/outline";
import ErrorMessage from "./ErrorMessage";
import type { PredictionResult } from "../types";

interface Props {
  onSuccess?: (result: PredictionResult & { elapsed_time?: number }) => void;
  onError?: (error: Error) => void;
}

const URLInputForm: React.FC<Props> = ({ onSuccess }) => {
  const [url, setUrl] = useState("");
  const [selectedModel, setSelectedModel] = useState("xgboost");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [isValid, setIsValid] = useState(false);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [startTime, setStartTime] = useState<number | null>(null);
  const [forceEvaluatingStage, setForceEvaluatingStage] = useState(false);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (loading && startTime) {
      interval = setInterval(() => {
        setElapsedTime(Math.round((Date.now() - startTime) / 100) / 10);
      }, 100);
    }
    return () => clearInterval(interval);
  }, [loading, startTime]);

  const validateURL = (value: string): { valid: boolean; error: string } => {
    if (!value.trim()) {
      return { valid: false, error: "URL is required" };
    }

    if (!/^https?:\/\//i.test(value)) {
      return { valid: false, error: "URL must start with http:// or https://" };
    }

    if (!URL.canParse(value)) {
      return { valid: false, error: "Invalid URL format" };
    }

    try {
      const parsedUrl = new URL(value);
      
      if (!parsedUrl.hostname || parsedUrl.hostname.length === 0) {
        return { valid: false, error: "URL must have a valid domain name" };
      }

      const hostname = parsedUrl.hostname;
      const isIP = /^(\d{1,3}\.){3}\d{1,3}$/.test(hostname);
      const isLocalhost = hostname === "localhost" || hostname === "127.0.0.1";
      const hasValidTLD = hostname.includes(".") || isLocalhost || isIP;
      
      if (!hasValidTLD) {
        return { valid: false, error: "URL must have a valid domain (e.g., example.com)" };
      }

      const hostnameRegex = /^[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?)*$/;
      if (!isIP && !isLocalhost && !hostnameRegex.test(hostname)) {
        return { valid: false, error: "URL contains invalid characters in domain name" };
      }

      return { valid: true, error: "" };
    } catch {
      return { valid: false, error: "Invalid URL format" };
    }
  };

  const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  const getDistilBERTStageMessage = () => {
    if (forceEvaluatingStage) return "Evaluating...";
    if (elapsedTime < 2) return "Extracting URL features";
    if (elapsedTime < 12) return "Finding target URL";
    if (elapsedTime < 17) return "Evaluating...";
    return "Reviewing Network Latency";
  };

  const handleURLChange = (e: ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setUrl(value);
    setError("");
    if (value.trim()) {
      const { valid, error } = validateURL(value);
      setIsValid(valid);
      if (!valid) setError(error);
    } else {
      setIsValid(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!url.trim()) {
      setError("Please enter a URL");
      return;
    }
    if (!isValid) {
      setError("Please enter a valid URL");
      return;
    }
    const requestStartedAt = Date.now();
    setLoading(true);
    setError("");
    setStartTime(requestStartedAt);
    setElapsedTime(0);
    setForceEvaluatingStage(false);

    try {
      const result = await predictURL(url, selectedModel);
      const requestElapsedSeconds = (Date.now() - requestStartedAt) / 1000;
      const serverElapsedSeconds =
        typeof result.elapsed_time === "number" ? result.elapsed_time : 0;
      let finalElapsedSeconds = Math.max(requestElapsedSeconds, serverElapsedSeconds);

      if (selectedModel === "distilbert" && requestElapsedSeconds < 1) {
        setForceEvaluatingStage(true);
        await sleep(1000);
        setForceEvaluatingStage(false);
        finalElapsedSeconds = Math.max(finalElapsedSeconds, 1);
      }

      setLoading(false);
      setStartTime(null);
      if (onSuccess) onSuccess({ ...result, elapsed_time: Number(finalElapsedSeconds.toFixed(1)) });
      setUrl("");
      setIsValid(false);
      setElapsedTime(0);
    } catch (err) {
      setLoading(false);
      setStartTime(null);
      setForceEvaluatingStage(false);
      setError(err instanceof Error ? err.message : "Failed to analyze URL");
      setElapsedTime(0);
    }
  };

  const inputBorderClass = url.trim()
    ? isValid
      ? "border-green-500 focus:ring-green-500/30 focus:border-green-500"
      : "border-red-500 focus:ring-red-500/30 focus:border-red-500"
    : "border-sky-200 focus:border-primary focus:ring-primary/30 hover:border-primary/50";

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
            onBlur={() => {
              if (url.trim() && !isValid) {
                const { error } = validateURL(url);
                setError(error);
              }
            }}
            placeholder="https://example.com"
            disabled={loading}
            aria-label="Enter URL to analyze"
            aria-describedby={error ? "url-error" : undefined}
            aria-invalid={!!error}
            className={`block w-full pl-11 pr-11 py-3 border-2 rounded-xl bg-surface text-text placeholder-text-muted focus:outline-none focus:ring-2 transition-all duration-200 disabled:opacity-60 disabled:cursor-not-allowed ${inputBorderClass}`}
          />
          {url.trim() && isValid && !loading && (
            <div className="absolute inset-y-0 right-0 pr-4 flex items-center pointer-events-none">
              <CheckCircleIcon className="w-5 h-5 text-success" />
            </div>
          )}
          {loading && (
            <div className="absolute inset-y-0 right-0 pr-4 flex items-center pointer-events-none">
              <div className="w-5 h-5 border-2 border-primary/30 border-t-primary rounded-full animate-spin"></div>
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

      <div>
        <label htmlFor="model-select" className="block text-sm font-semibold text-text mb-2">
          Model Selection
        </label>
        <select
          id="model-select"
          value={selectedModel}
          onChange={(e) => setSelectedModel(e.target.value)}
          disabled={loading}
          className="block w-full px-3 sm:px-4 py-2.5 sm:py-3 text-sm sm:text-base border-2 border-sky-200 rounded-xl bg-surface text-text focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all duration-200 disabled:opacity-60 disabled:cursor-not-allowed hover:border-primary/50 cursor-pointer"
        >
          <option value="xgboost">XGBoost</option>
          <option value="random_forest">Random Forest</option>
          <option value="distilbert">DistilBERT</option>
        </select>
      </div>

      {error && <ErrorMessage message={error} />}

      {loading && (
        <div className="flex items-center justify-center gap-3 p-4 bg-blue-50 rounded-xl">
          <div className="w-5 h-5 border-2 border-primary/30 border-t-primary rounded-full animate-spin"></div>
          <span className="text-xs sm:text-sm font-medium text-primary animate-pulse text-center leading-relaxed">
            {selectedModel === "distilbert" ? getDistilBERTStageMessage() : "Analyzing..."}{" "}
            {elapsedTime.toFixed(1)}s
          </span>
        </div>
      )}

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
            <ShieldCheckIcon className="w-5 h-5" />
            Check URL
          </>
        )}
      </button>
    </form>
  );
};

export default URLInputForm;
