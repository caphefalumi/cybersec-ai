import { useState, useRef, type FormEvent, type ChangeEvent } from "react";
import { uploadCSV } from "../services/api";
import { CloudArrowUpIcon, CheckCircleIcon, ArrowUpTrayIcon } from "@heroicons/react/24/outline";
import ErrorMessage from "./ErrorMessage";
import type { UploadResponse } from "../types";

type TaskType = "credit_card" | "phishing_url" | "phishing_email" | "phishing_sms";
type RowsToPredictOption = "5000" | "10000" | "100000" | "all";

interface ModelOption {
  value: string;
  label: string;
}

interface FileMetadata {
  name: string;
  sizeBytes: number;
}

interface Props {
  onSuccess?: (result: UploadResponse) => void;
  onError?: (error: Error) => void;
}

const TASK_OPTIONS: Array<{ value: TaskType; label: string }> = [
  { value: "credit_card", label: "Detect Credit Card Fraud" },
  { value: "phishing_url", label: "Detect Phishing URL" },
  { value: "phishing_email", label: "Detect Phishing Email" },
  { value: "phishing_sms", label: "Detect Phishing SMS" },
];

// Keep this map aligned with backend ALLOWED_MODELS_BY_TASK so users cannot
// request unsupported task/model combinations from the UI.
const MODEL_OPTIONS_BY_TASK: Record<TaskType, ModelOption[]> = {
  credit_card: [
    { value: "lightgbm", label: "LightGBM" },
    { value: "xgboost", label: "XGBoost" },
  ],
  phishing_url: [
    { value: "random_forest", label: "Random Forest" },
    { value: "xgboost", label: "XGBoost" },
    { value: "distilbert", label: "DistilBERT" },
  ],
  phishing_email: [
    { value: "random_forest", label: "Random Forest" },
    { value: "tfidf", label: "TF-IDF" },
    { value: "distilbert", label: "DistilBERT" },
  ],
  phishing_sms: [
    { value: "distilbert", label: "DistilBERT" },
    { value: "tinybert", label: "TinyBERT" },
    { value: "electra_small_discriminator", label: "ELECTRA Small" },
  ],
};

const CSVUploadForm: React.FC<Props> = ({ onSuccess, onError }) => {
  const [file, setFile] = useState<File | null>(null);
  const [taskType, setTaskType] = useState<TaskType | "">("");
  const [selectedModels, setSelectedModels] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [rowsToPredict, setRowsToPredict] = useState<RowsToPredictOption>("all");
  const [error, setError] = useState("");
  const [fileMetadata, setFileMetadata] = useState<FileMetadata | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const modelOptions = taskType ? MODEL_OPTIONS_BY_TASK[taskType] : [];
  const isDistilBertSelected = selectedModels.includes("distilbert");
  const selectedModelCount = Math.max(selectedModels.length, 1);
  // Estimate is intentionally coarse and scales linearly with model count,
  // because multi-model jobs execute as separate backend passes.
  const estimatedSeconds =
    rowsToPredict === "all" ? null : (Number(rowsToPredict) / 1000) * 15 * selectedModelCount;

  const processFile = (selectedFile: File | undefined) => {
    setError("");
    if (!selectedFile) {
      setFile(null);
      setFileMetadata(null);
      return;
    }
    if (!selectedFile.name.endsWith(".csv")) {
      setError("Please select a CSV file");
      setFile(null);
      setFileMetadata(null);
      return;
    }
    if (selectedFile.size > 700 * 1024 * 1024) {
      setError("File size exceeds 700MB limit");
      setFile(null);
      setFileMetadata(null);
      return;
    }
    setFile(selectedFile);
    setFileMetadata({ name: selectedFile.name, sizeBytes: selectedFile.size });
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!taskType) {
      setError("Please select a task type");
      return;
    }
    if (selectedModels.length === 0) {
      setError("Please select at least one model");
      return;
    }
    if (!file) {
      setError("Please select a file");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const result = await uploadCSV(file, taskType, selectedModels, rowsToPredict);
      setLoading(false);
      if (onSuccess) onSuccess(result);
      setTaskType("");
      setSelectedModels([]);
      setRowsToPredict("all");
      setFile(null);
      setFileMetadata(null);
      (e.target as HTMLFormElement).reset();
    } catch (err) {
      setLoading(false);
      setError(err instanceof Error ? err.message : "Failed to upload file");
      if (err instanceof Error && onError) onError(err);
    }
  };

  const dropzoneClass = isDragging
    ? "border-primary bg-primary/5"
    : file
      ? "border-success bg-success/5"
      : "border-sky-200 hover:border-primary hover:bg-primary/5";

  const toggleModelSelection = (modelValue: string) => {
    setSelectedModels((current) =>
      current.includes(modelValue)
        ? current.filter((model) => model !== modelValue)
        : [...current, modelValue],
    );
  };

  const selectAllModels = () => {
    setSelectedModels(modelOptions.map((option) => option.value));
  };

  const clearModelSelection = () => {
    setSelectedModels([]);
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-2xl mx-auto space-y-6">
      {/* Step 1: Task Type */}
      <div>
        <label htmlFor="task-type" className="block text-sm font-semibold text-text mb-2">
          1. Choose Task
        </label>
        <select
          id="task-type"
          value={taskType}
          onChange={(e: ChangeEvent<HTMLSelectElement>) => {
            const nextTaskType = e.target.value as TaskType | "";
            setTaskType(nextTaskType);
            // Switching task invalidates previously selected models and row
            // assumptions tied to the old task's model set.
            setSelectedModels([]);
            setRowsToPredict("all");
            setError("");
          }}
          disabled={loading}
          aria-label="Select task type"
          className="block w-full px-4 py-3 border-2 border-sky-200 rounded-xl bg-surface text-text focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all duration-200 cursor-pointer hover:border-primary/50 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <option value="">Select task type</option>
          {TASK_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      {/* Step 2: Model Selection */}
      <div>
        <label className="block text-sm font-semibold text-text mb-2">2. Choose Model(s)</label>
        {!taskType ? (
          <p className="text-sm text-text-muted p-4 bg-background border border-sky-100 rounded-xl">
            Select a task first to view available models.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={selectAllModels}
                disabled={loading || modelOptions.length === 0}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-sky-200 text-text hover:border-primary/50 disabled:opacity-50"
              >
                Select All
              </button>
              <button
                type="button"
                onClick={clearModelSelection}
                disabled={loading || selectedModels.length === 0}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-sky-200 text-text hover:border-danger/50 disabled:opacity-50"
              >
                Clear
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {modelOptions.map((option) => {
                const checked = selectedModels.includes(option.value);
                return (
                  <label
                    key={option.value}
                    className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all duration-200 ${checked ? "border-primary bg-primary/5" : "border-sky-200 hover:border-primary/50"}`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleModelSelection(option.value)}
                      disabled={loading}
                      className="w-4 h-4 text-primary border-sky-300 rounded focus:ring-primary/30"
                    />
                    <span className="text-sm font-medium text-text">{option.label}</span>
                  </label>
                );
              })}
            </div>

            <p className="text-xs text-text-muted">
              Selected: {selectedModels.length} / {modelOptions.length}
            </p>
          </div>
        )}
      </div>

      {/* Step 3: Rows to Predict */}
      <div>
        <label htmlFor="rows-to-predict" className="block text-sm font-semibold text-text mb-2">
          3. Choose Number of Rows to Predict
        </label>
        <select
          id="rows-to-predict"
          value={rowsToPredict}
          onChange={(e: ChangeEvent<HTMLSelectElement>) =>
            setRowsToPredict(e.target.value as RowsToPredictOption)
          }
          disabled={loading || !taskType}
          aria-label="Select rows to predict"
          className="block w-full px-4 py-3 border-2 border-sky-200 rounded-xl bg-surface text-text focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all duration-200 cursor-pointer hover:border-primary/50 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <option value="5000">5,000 rows</option>
          <option value="10000">10,000 rows</option>
          <option value="100000">100,000 rows</option>
          <option value="all">All available rows</option>
        </select>
      </div>

      {isDistilBertSelected && (
        <div className="p-4 bg-sky-50 border border-sky-200 rounded-xl">
          <p className="text-xs font-semibold text-sky-600 uppercase tracking-wide">
            Background Detection
          </p>
          <p className="text-sm text-sky-900 mt-1">
            DistilBERT CSV jobs run asynchronously and show live polling progress after upload.
          </p>
        </div>
      )}

      {taskType && selectedModels.length > 0 && (
        <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl">
          <p className="text-xs font-semibold text-blue-600 uppercase tracking-wide">
            Estimated Prediction Time
          </p>
          <p className="text-sm text-blue-900 mt-1">
            {estimatedSeconds === null
              ? "All rows selected. Estimate uses 15 seconds per 1,000 rows per model and depends on total row count."
              : `~${estimatedSeconds.toFixed(0)} seconds for ${selectedModels.length} model(s).`}
          </p>
        </div>
      )}

      {/* File Drop Zone */}
      <div>
        <label className="block text-sm font-semibold text-text mb-2">Select CSV File</label>
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setIsDragging(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            processFile(e.dataTransfer.files[0]);
          }}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          aria-label="Upload CSV file - click or drag and drop"
          onKeyDown={(e) => e.key === "Enter" && fileInputRef.current?.click()}
          className={`relative border-2 border-dashed rounded-2xl p-10 text-center cursor-pointer transition-all duration-200 ${dropzoneClass} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2`}
        >
          <input
            ref={fileInputRef}
            id="csv-file"
            type="file"
            accept=".csv"
            onChange={(e: ChangeEvent<HTMLInputElement>) => processFile(e.target.files?.[0])}
            disabled={loading}
            className="hidden"
            aria-label="CSV file input"
          />
          {file ? (
            <div className="flex flex-col items-center gap-3">
              <CheckCircleIcon className="w-12 h-12 text-success" />
              <p className="text-base font-semibold text-text">{fileMetadata?.name}</p>
              <p className="text-sm text-text-muted">
                {fileMetadata ? formatFileSize(fileMetadata.sizeBytes) : ""}
              </p>
              <p className="text-sm text-success font-medium">Click or drag to replace</p>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <CloudArrowUpIcon className="w-12 h-12 text-text-muted" />
              <p className="text-base font-semibold text-text">Drop your CSV file here</p>
              <p className="text-sm text-text-muted">or click to browse (max 700MB)</p>
            </div>
          )}
        </div>
      </div>

      {error && <ErrorMessage message={error} />}

      {/* Submit */}
      <button
        type="submit"
        disabled={!taskType || selectedModels.length === 0 || !file || loading}
        className="w-full flex items-center justify-center gap-3 px-6 py-4 bg-green-500 text-white font-semibold rounded-xl hover:bg-green-600 hover:shadow-lg hover:scale-[1.02] active:scale-[0.98] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed disabled:hover:scale-100 disabled:hover:shadow-none transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500 focus-visible:ring-offset-2 min-h-14"
      >
        {loading ? (
          <>
            <div
              className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"
              role="status"
              aria-label="Processing"
            ></div>
            Processing...
          </>
        ) : (
          <>
            <ArrowUpTrayIcon className="w-5 h-5" />
            Upload and Analyze
          </>
        )}
      </button>
    </form>
  );
};

export default CSVUploadForm;
