import { useState, useEffect } from "react";
import { getPredictions, deletePrediction } from "../services/api";
import ErrorMessage from "../components/ErrorMessage";
import LoadingSpinner from "../components/LoadingSpinner";

type HistoryRow = {
  id: string;
  input_type: "url" | "text" | "csv" | string;
  input_value?: string;
  model_used?: string;
  timestamp?: string;
  created_at?: string;
  result_summary?: Record<string, unknown> | string | null;
  metadata?: Record<string, unknown> | string | null;
};

function safeObject(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }

  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return {};
    }
  }

  return {};
}

function toNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function toInteger(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) ? value : null;
}

function toStringValue(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function chooseFullText(preferred: string | null, fallback: string | null): string | null {
  if (preferred && !preferred.trim().endsWith("...")) {
    return preferred;
  }
  return fallback ?? preferred;
}

function deriveInputValue(
  item: HistoryRow,
  summary: Record<string, unknown>,
  metadata: Record<string, unknown>,
): string {
  const itemInput = toStringValue(item.input_value);

  if (item.input_type === "url") {
    const url = toStringValue(metadata.url) ?? toStringValue(summary.url) ?? itemInput;
    return url ?? "URL not available";
  }

  if (item.input_type === "text") {
    const metadataText = toStringValue(metadata.text);
    const summaryText = toStringValue(summary.text);
    const fallbackText =
      metadataText ??
      itemInput ??
      toStringValue(summary.text_preview) ??
      toStringValue(metadata.text_preview);
    const text = chooseFullText(summaryText, fallbackText) ?? fallbackText;
    return text ?? "Text not available";
  }

  if (item.input_type === "csv") {
    const filename =
      toStringValue(summary.filename) ??
      toStringValue((item.metadata as Record<string, unknown>)?.filename);
    return filename ?? "CSV file";
  }

  return "N/A";
}

function deriveRiskLevel(
  summary: Record<string, unknown>,
  confidence: number | null,
  prediction: number | null,
): string {
  const explicit = toStringValue(summary.risk_level);
  if (explicit) {
    return explicit;
  }

  if (prediction === 1) {
    if (confidence !== null) {
      if (confidence >= 0.8) return "high";
      if (confidence >= 0.6) return "medium";
      return "low";
    }
    return "medium";
  }

  if (prediction === 0) {
    return "low";
  }

  return "unknown";
}

function getTaskTypeLabel(taskType: string | unknown): string {
  const taskMap: Record<string, string> = {
    credit_card: "Credit Card Fraud",
    phishing_url: "Phishing URL",
    phishing_email: "Phishing Email",
    phishing_sms: "Phishing SMS",
  };
  const key = String(taskType ?? "").toLowerCase();
  return (
    taskMap[key] ??
    (key ? key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "Unknown")
  );
}

function getModelLabel(modelType: string | unknown): string {
  const modelMap: Record<string, string> = {
    random_forest: "Random Forest",
    xgboost: "XGBoost",
    tfidf: "TF-IDF",
    distilbert: "DistilBERT",
    knn: "KNN",
    logistic_regression: "Logistic Regression",
  };
  const key = String(modelType ?? "").toLowerCase();
  return (
    modelMap[key] ??
    (key ? key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "Unknown")
  );
}

function HistoryPage() {
  const [predictions, setPredictions] = useState<HistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [filterType, setFilterType] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadData() {
      setLoading(true);
      setError("");

      try {
        const data = await getPredictions(page, 20, filterType || null);
        if (!cancelled) {
          const items = Array.isArray(data)
            ? (data as HistoryRow[])
            : Array.isArray(data?.predictions)
              ? (data.predictions as HistoryRow[])
              : [];
          setPredictions(items);
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError((err as Error).message || "Failed to load predictions");
          setLoading(false);
        }
      }
    }

    loadData();

    return () => {
      cancelled = true;
    };
  }, [page, filterType]);

  const handleDelete = async (id: string) => {
    try {
      await deletePrediction(id);
      setPredictions(predictions.filter((p) => p.id !== id));
    } catch (err) {
      setError((err as Error).message || "Failed to delete prediction");
    }
  };

  if (loading) return <LoadingSpinner />;
  if (error) return <ErrorMessage message={error} />;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="mb-8">
        <h1 className="text-3xl md:text-4xl font-bold text-text font-heading">History</h1>
        <p className="text-text-muted mt-1">View your past scan results</p>
      </div>

      {/* Filter Bar */}
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <label htmlFor="history-filter" className="text-sm font-semibold text-text">
          Filter by type:
        </label>
        <select
          id="history-filter"
          value={filterType}
          onChange={(e) => {
            setFilterType(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 border-2 border-sky-200 rounded-lg bg-surface text-text text-sm focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer"
        >
          <option value="">All types</option>
          <option value="url">URL</option>
          <option value="text">Text</option>
          <option value="csv">CSV Upload</option>
        </select>
        <span className="text-sm text-text-muted">
          {predictions.length > 0 &&
            `Showing ${predictions.length} result${predictions.length !== 1 ? "s" : ""}`}
        </span>
      </div>

      <div className="bg-white rounded-2xl p-6 shadow-card">
        {predictions.length === 0 ? (
          <p className="text-text-muted">
            {filterType
              ? "No predictions found for this filter."
              : "No predictions yet. Start by analyzing URLs, texts, or uploading CSV files."}
          </p>
        ) : (
          <div className="space-y-4">
            {predictions.map((item) => {
              const summary = safeObject(item.result_summary);
              const metadata = safeObject(item.metadata);
              const isCsv = item.input_type === "csv";

              const label = toStringValue(summary.label) ?? "Unknown";
              const prediction = toInteger(summary.prediction);
              const confidenceRaw = toNumber(summary.confidence);
              const confidencePct =
                confidenceRaw !== null ? `${(confidenceRaw * 100).toFixed(1)}%` : "N/A";
              const riskLevel = deriveRiskLevel(summary, confidenceRaw, prediction);
              const inputValue = deriveInputValue(item, summary, metadata);

              // CSV-specific fields
              const csvFilename =
                toStringValue(summary.filename) ?? toStringValue(metadata.filename) ?? "CSV file";
              const csvTaskType =
                toStringValue(metadata.task_type) ?? toStringValue(summary.task_type) ?? "";
              const csvModelUsed = item.model_used ?? "unknown";
              const csvTotalRows = toNumber(summary.total_rows ?? metadata.total_rows);
              const csvAccuracy = toNumber(summary.accuracy ?? metadata.accuracy);
              const csvF1Score = toNumber(summary.f1_score ?? metadata.f1_score);
              const csvPrecision = toNumber(metadata.precision);
              const csvRecall = toNumber(metadata.recall);

              // URL/Text-specific fields
              let probFraud = toNumber(metadata.prob_fraud);
              let probLegitimate = toNumber(metadata.prob_legitimate);

              if (probFraud === null && confidenceRaw !== null && prediction !== null) {
                probFraud = prediction === 1 ? confidenceRaw : 1 - confidenceRaw;
              }

              if (probLegitimate === null && probFraud !== null) {
                probLegitimate = 1 - probFraud;
              }

              const createdAt = item.timestamp ?? item.created_at ?? "Unknown time";

              return (
                <div key={item.id} className="border border-sky-100 rounded-xl p-4">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1">
                      {/* Header: type badge + model */}
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold uppercase tracking-wide ${
                            isCsv
                              ? "bg-purple-100 text-purple-700"
                              : item.input_type === "url"
                                ? "bg-blue-100 text-blue-700"
                                : "bg-green-100 text-green-700"
                          }`}
                        >
                          {isCsv ? "CSV" : item.input_type.toUpperCase()}
                        </span>
                        <span className="text-xs text-text-muted">
                          {getModelLabel(csvModelUsed)}
                        </span>
                        {isCsv && csvTaskType && (
                          <>
                            <span className="text-text-muted text-xs">·</span>
                            <span className="text-xs text-text-muted">
                              {getTaskTypeLabel(csvTaskType)}
                            </span>
                          </>
                        )}
                      </div>

                      {/* Input value / filename */}
                      <p className="text-sm text-text break-all font-medium">
                        {isCsv ? (
                          <span className="flex items-start gap-1">
                            <span className="text-purple-500">📄</span>
                            <span className="whitespace-pre-wrap wrap-break-word">
                              {csvFilename}
                            </span>
                          </span>
                        ) : (
                          <span
                            className={`block whitespace-pre-wrap ${item.input_type === "url" ? "break-all" : "wrap-break-word"}`}
                            title={inputValue}
                          >
                            {inputValue}
                          </span>
                        )}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="self-start text-xs px-3 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 shrink-0"
                    >
                      Delete
                    </button>
                  </div>

                  {/* Metrics Grid */}
                  {isCsv ? (
                    /* CSV Metrics */
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4 text-sm">
                      {csvTotalRows !== null && (
                        <div className="p-3 rounded-lg bg-purple-50 border border-purple-100">
                          <p className="text-xs text-purple-600 font-medium uppercase tracking-wide">
                            Total Rows
                          </p>
                          <p className="font-bold text-purple-800 text-lg mt-0.5">
                            {csvTotalRows.toLocaleString()}
                          </p>
                        </div>
                      )}
                      {csvAccuracy !== null && (
                        <div className="p-3 rounded-lg bg-purple-50 border border-purple-100">
                          <p className="text-xs text-purple-600 font-medium uppercase tracking-wide">
                            Accuracy
                          </p>
                          <p className="font-bold text-purple-800 text-lg mt-0.5">
                            {(csvAccuracy * 100).toFixed(2)}%
                          </p>
                        </div>
                      )}
                      {csvF1Score !== null && (
                        <div className="p-3 rounded-lg bg-purple-50 border border-purple-100">
                          <p className="text-xs text-purple-600 font-medium uppercase tracking-wide">
                            F1-Score
                          </p>
                          <p className="font-bold text-purple-800 text-lg mt-0.5">
                            {(csvF1Score * 100).toFixed(2)}%
                          </p>
                        </div>
                      )}
                      {csvPrecision !== null && (
                        <div className="p-3 rounded-lg bg-purple-50 border border-purple-100">
                          <p className="text-xs text-purple-600 font-medium uppercase tracking-wide">
                            Precision
                          </p>
                          <p className="font-bold text-purple-800 text-lg mt-0.5">
                            {(csvPrecision * 100).toFixed(2)}%
                          </p>
                        </div>
                      )}
                      {csvRecall !== null && (
                        <div className="p-3 rounded-lg bg-purple-50 border border-purple-100">
                          <p className="text-xs text-purple-600 font-medium uppercase tracking-wide">
                            Recall
                          </p>
                          <p className="font-bold text-purple-800 text-lg mt-0.5">
                            {(csvRecall * 100).toFixed(2)}%
                          </p>
                        </div>
                      )}
                    </div>
                  ) : (
                    /* URL / Text Metrics */
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mt-4 text-sm">
                      <div>
                        <p className="text-xs text-text-muted">Label</p>
                        <p className="font-semibold text-text">{label}</p>
                      </div>
                      <div>
                        <p className="text-xs text-text-muted">Confidence</p>
                        <p className="font-semibold text-text">{confidencePct}</p>
                      </div>
                      <div>
                        <p className="text-xs text-text-muted">Risk</p>
                        <p
                          className={`font-semibold capitalize ${
                            riskLevel === "high"
                              ? "text-red-600"
                              : riskLevel === "medium"
                                ? "text-yellow-600"
                                : riskLevel === "low"
                                  ? "text-green-600"
                                  : "text-text"
                          }`}
                        >
                          {riskLevel}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-text-muted">Prob. Fraud</p>
                        <p className="font-semibold text-text">
                          {probFraud !== null ? probFraud.toFixed(4) : "N/A"}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-text-muted">Prob. Legit</p>
                        <p className="font-semibold text-text">
                          {probLegitimate !== null ? probLegitimate.toFixed(4) : "N/A"}
                        </p>
                      </div>
                    </div>
                  )}

                  <p className="text-xs text-text-muted mt-3">{createdAt}</p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Pagination */}
      {predictions.length > 0 && (
        <div className="mt-6 flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="px-4 py-2 text-sm rounded-lg border border-sky-200 text-text hover:border-primary disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            Previous
          </button>
          <span className="text-sm text-text-muted">Page {page}</span>
          <button
            type="button"
            onClick={() => setPage((p) => p + 1)}
            disabled={predictions.length < 20}
            className="px-4 py-2 text-sm rounded-lg border border-sky-200 text-text hover:border-primary disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}

export default HistoryPage;
