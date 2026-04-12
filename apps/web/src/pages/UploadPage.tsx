import { useEffect, useMemo, useState } from "react";
import CSVUploadForm from "../components/CSVUploadForm";
import ModelMetrics from "../components/ModelMetrics";
import ErrorMessage from "../components/ErrorMessage";
import SuccessMessage from "../components/SuccessMessage";
import LoadingSpinner from "../components/LoadingSpinner";
import PieChart from "../components/charts/PieChart";
import BarChart from "../components/charts/BarChart";
import MultiModelMetricsChart from "../components/charts/MultiModelMetricsChart";
import ExportButton from "../components/ExportButton";
import {
  getUploadJobResult,
  getUploadJobStatus,
  type UploadJobStatusResponse,
} from "../services/api";
import type { UploadResponse } from "../types";

type PredictionFilter = "all" | "correct" | "incorrect";
type VisualizationTab = "metrics" | "distribution" | "confusion" | "frame";
type PredictionFrameRow = NonNullable<UploadResponse["prediction_frame"]>[number];
type DistributionChartPayload = {
  labels?: string[];
  values?: number[];
};
type ConfusionMatrixPayload = {
  labels?: string[];
  matrix?: number[][];
};

const PREDICTION_FRAME_PAGE_SIZE = 20;
const POLL_INTERVAL_MS = 5000;
const RATE_LIMIT_POLL_INTERVAL_MS = 10000;

function formatModelLabel(modelType: string): string {
  const DISPLAY_NAME_BY_MODEL: Record<string, string> = {
    lightgbm: "LightGBM",
    xgboost: "XGBoost",
    tfidf: "TF-IDF",
    distilbert: "DistilBERT",
    random_forest: "Random Forest",
    electra_small_discriminator: "Electra Small Discriminator",
    tinybert: "TinyBERT",
  };

  const knownDisplayName = DISPLAY_NAME_BY_MODEL[modelType.toLowerCase()];
  if (knownDisplayName) {
    return knownDisplayName;
  }

  return modelType.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

function applyPredictionFilter(rows: PredictionFrameRow[], predictionFilter: PredictionFilter) {
  // "Unknown" actual labels come from unlabeled rows and should not affect
  // correctness-specific views.
  if (predictionFilter === "correct") {
    return rows.filter((row) => row.Actual !== "Unknown" && row.is_correct);
  }
  if (predictionFilter === "incorrect") {
    return rows.filter((row) => row.Actual !== "Unknown" && !row.is_correct);
  }
  return rows;
}

function normalizePredictionLabel(label?: string | null): "Legitimate" | "Fraud" | null {
  if (!label) {
    return null;
  }

  // Different model families return different label vocabularies, so map them
  // to a shared binary label set for charts/tables.
  const normalized = label.trim().toLowerCase();
  if (
    normalized === "legitimate" ||
    normalized === "safe" ||
    normalized === "non-fraud" ||
    normalized === "non fraud"
  ) {
    return "Legitimate";
  }
  if (normalized === "fraud" || normalized === "phishing" || normalized === "malicious") {
    return "Fraud";
  }

  return null;
}

function normalizeDistributionData(chart?: DistributionChartPayload | null) {
  if (!chart) {
    return null;
  }

  const labels = chart.labels || [];
  const values = chart.values || [];

  let legitimateCount = 0;
  let fraudCount = 0;

  labels.forEach((label, index) => {
    const value = Number(values[index] || 0);
    const normalizedLabel = normalizePredictionLabel(label);

    if (normalizedLabel === "Legitimate") {
      legitimateCount += value;
      return;
    }
    if (normalizedLabel === "Fraud") {
      fraudCount += value;
    }
  });

  // Some payloads omit labels but keep a two-value distribution in canonical
  // order [legitimate, fraud].
  if (legitimateCount === 0 && fraudCount === 0 && values.length >= 2) {
    legitimateCount = Number(values[0] || 0);
    fraudCount = Number(values[1] || 0);
  }

  return {
    labels: ["Legitimate", "Fraud"],
    values: [legitimateCount, fraudCount],
  };
}

function normalizeConfusionMatrix(confusion?: ConfusionMatrixPayload | null) {
  if (!confusion?.matrix || confusion.matrix.length === 0) {
    return null;
  }

  // Confusion matrix labels are not guaranteed to be returned in a fixed order.
  const labels = confusion.labels || [];
  const getLabelIndex = (target: "Legitimate" | "Fraud", fallbackIndex: number) => {
    const foundIndex = labels.findIndex((label) => normalizePredictionLabel(label) === target);
    return foundIndex >= 0 ? foundIndex : fallbackIndex;
  };

  const legitimateIndex = getLabelIndex("Legitimate", 0);
  const fraudIndex = getLabelIndex("Fraud", legitimateIndex === 0 ? 1 : 0);

  const getValue = (rowIndex: number, colIndex: number) =>
    Number(confusion.matrix?.[rowIndex]?.[colIndex] || 0);

  return {
    labels: ["Legitimate", "Fraud"],
    matrix: [
      [getValue(legitimateIndex, legitimateIndex), getValue(legitimateIndex, fraudIndex)],
      [getValue(fraudIndex, legitimateIndex), getValue(fraudIndex, fraudIndex)],
    ],
  };
}

function getPredictionBadgeClass(label: string) {
  const normalizedLabel = normalizePredictionLabel(label);
  if (normalizedLabel === "Legitimate") {
    return "inline-flex items-center rounded-md border border-success/20 bg-success/10 px-2.5 py-1 text-xs font-semibold text-success";
  }
  if (normalizedLabel === "Fraud") {
    return "inline-flex items-center rounded-md border border-danger/20 bg-danger/10 px-2.5 py-1 text-xs font-semibold text-danger";
  }
  return "inline-flex items-center rounded-md border border-sky-200 bg-white px-2.5 py-1 text-xs font-semibold text-text";
}

function getCorrectnessBadgeClass(isCorrect: boolean | null) {
  if (isCorrect === null) {
    return "inline-flex items-center rounded-md border border-sky-200 bg-white px-2.5 py-1 text-xs font-semibold text-text-muted";
  }
  if (isCorrect) {
    return "inline-flex items-center rounded-md border border-success/20 bg-success/10 px-2.5 py-1 text-xs font-semibold text-success";
  }
  return "inline-flex items-center rounded-md border border-danger/20 bg-danger/10 px-2.5 py-1 text-xs font-semibold text-danger";
}

function UploadPage() {
  const [result, setResult] = useState<UploadResponse | null>(null);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [jobStatus, setJobStatus] = useState<UploadJobStatusResponse | null>(null);
  const [jobError, setJobError] = useState<string>("");
  const [jobStartedAtMs, setJobStartedAtMs] = useState<number | null>(null);
  const [elapsedTimeSeconds, setElapsedTimeSeconds] = useState<number>(0);
  const [totalAnalysisTimeSeconds, setTotalAnalysisTimeSeconds] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<VisualizationTab>("metrics");
  const [predictionFilter, setPredictionFilter] = useState<PredictionFilter>("all");
  const [showDomainOnly, setShowDomainOnly] = useState<boolean>(false);
  const [showAllFrameText, setShowAllFrameText] = useState<boolean>(false);
  const [predictionPage, setPredictionPage] = useState<number>(1);
  const [selectedFrameModels, setSelectedFrameModels] = useState<string[]>([]);
  const [multiModelPredictionPages, setMultiModelPredictionPages] = useState<
    Record<string, number>
  >({});

  const formatSeconds = (seconds: number): string => {
    if (seconds < 60) {
      return `${seconds.toFixed(1)}s`;
    }
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}m ${remainingSeconds.toFixed(1)}s`;
  };

  const handleUploadSuccess = (data: UploadResponse) => {
    setJobError("");

    if (data.status === "queued" && data.job_id) {
      // Reset prior results immediately so the UI reflects that a new background
      // job has taken ownership of the screen state.
      setResult(null);
      setTotalAnalysisTimeSeconds(null);
      setJobStartedAtMs(Date.now());
      setElapsedTimeSeconds(0);
      setJobStatus({
        job_id: data.job_id,
        status: "queued",
        filename: data.filename,
        task_type: data.task_type,
        model_type: data.model_type,
        model_types: data.model_types,
        rows_to_predict_requested: data.rows_to_predict_requested,
        progress: data.progress,
      });
      setActiveJobId(data.job_id);
      return;
    }

    setResult(data);
    setActiveJobId(null);
    setJobStatus(null);
    setJobStartedAtMs(null);
    setElapsedTimeSeconds(0);
  };

  const handleUploadError = (error: Error) => {
    setJobError(error.message || "Upload failed.");
    setActiveJobId(null);
    setJobStatus(null);
    setJobStartedAtMs(null);
    setElapsedTimeSeconds(0);
  };

  useEffect(() => {
    if (!activeJobId || !jobStartedAtMs) {
      return;
    }

    const intervalId = window.setInterval(() => {
      setElapsedTimeSeconds((Date.now() - jobStartedAtMs) / 1000);
    }, 500);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [activeJobId, jobStartedAtMs]);

  useEffect(() => {
    if (!activeJobId) {
      return;
    }

    let isCancelled = false;
    let timeoutId: number | undefined;

    const poll = async () => {
      try {
        const status = await getUploadJobStatus(activeJobId);
        if (isCancelled) {
          return;
        }

        setJobStatus(status);

        if (status.status === "completed") {
          try {
            const finalResult = await getUploadJobResult(activeJobId);
            if (isCancelled) {
              return;
            }

            setResult(finalResult);
            if (jobStartedAtMs) {
              setTotalAnalysisTimeSeconds((Date.now() - jobStartedAtMs) / 1000);
            }
            setActiveJobId(null);
            return;
          } catch (resultError) {
            if (isCancelled) {
              return;
            }

            const message =
              resultError instanceof Error
                ? resultError.message
                : "Failed to retrieve final result.";
            // Result retrieval can lag status completion briefly, so only stop
            // polling for non-transient failures.
            const isTransientResultError =
              message.includes("timed out") ||
              message.includes("No response from server") ||
              message.includes("Job result is not ready yet");

            if (isTransientResultError) {
              timeoutId = window.setTimeout(poll, POLL_INTERVAL_MS);
              return;
            }

            setJobError(message);
            setActiveJobId(null);
            setJobStartedAtMs(null);
            return;
          }
        }

        if (status.status === "failed") {
          setJobError(status.error || "Background job failed.");
          setActiveJobId(null);
          setJobStartedAtMs(null);
          return;
        }

        timeoutId = window.setTimeout(poll, POLL_INTERVAL_MS);
      } catch (error) {
        if (isCancelled) {
          return;
        }

        const message =
          error instanceof Error ? error.message : "Failed to poll upload job status.";
        // Keep polling through transport/rate-limit turbulence instead of
        // failing the whole job flow.
        const isTransientStatusError =
          message.includes("timed out") ||
          message.includes("No response from server") ||
          message.includes("Rate limit exceeded") ||
          message.includes("Service is currently unavailable");

        if (isTransientStatusError) {
          timeoutId = window.setTimeout(
            poll,
            message.includes("Rate limit exceeded")
              ? RATE_LIMIT_POLL_INTERVAL_MS
              : POLL_INTERVAL_MS,
          );
          return;
        }

        setJobError(message);
        setActiveJobId(null);
        setJobStartedAtMs(null);
      }
    };

    poll();

    return () => {
      // Prevent async poll branches from setting state after unmount or job swap.
      isCancelled = true;
      if (timeoutId) {
        window.clearTimeout(timeoutId);
      }
    };
  }, [activeJobId, jobStartedAtMs]);

  const progressPercent = useMemo(() => {
    const progress = jobStatus?.progress;
    if (!progress) {
      return null;
    }

    if (progress.rows_total && progress.rows_total > 0) {
      return Math.min(
        100,
        Math.round(((progress.rows_processed || 0) / progress.rows_total) * 100),
      );
    }

    if (progress.batches_total && progress.batches_total > 0) {
      return Math.min(
        100,
        Math.round(((progress.batches_processed || 0) / progress.batches_total) * 100),
      );
    }

    return null;
  }, [jobStatus]);

  const isJobActive =
    Boolean(activeJobId) &&
    jobStatus &&
    (jobStatus.status === "queued" || jobStatus.status === "processing");

  const modelResultEntries = useMemo(
    () => Object.entries(result?.model_results || {}),
    [result?.model_results],
  );
  const modelResultKeys = useMemo(
    () => modelResultEntries.map(([modelType]) => modelType),
    [modelResultEntries],
  );
  const modelKeySignature = modelResultKeys.join("|");
  const isMultiModelResult = modelResultEntries.length > 0;

  const availableTabs = useMemo(() => {
    const tabs: Array<{ key: VisualizationTab; label: string }> = [];

    if (isMultiModelResult) {
      if (modelResultEntries.some(([, modelResult]) => Boolean(modelResult.metrics))) {
        tabs.push({ key: "metrics", label: "Metrics" });
      }
      if (modelResultEntries.some(([, modelResult]) => Boolean(modelResult.bar_chart))) {
        tabs.push({ key: "distribution", label: "Distribution" });
      }
      if (modelResultEntries.some(([, modelResult]) => Boolean(modelResult.confusion_matrix))) {
        tabs.push({ key: "confusion", label: "Confusion Matrix" });
      }
      if (
        modelResultEntries.some(
          ([, modelResult]) => (modelResult.prediction_frame?.length || 0) > 0,
        )
      ) {
        tabs.push({ key: "frame", label: "Prediction Frame" });
      }
      return tabs;
    }

    const hasPredictionRows =
      (result?.prediction_frame_total_rows ?? result?.prediction_frame?.length ?? 0) > 0;
    const shouldShowEvalPlaceholders = result?.task_type === "credit_card" && hasPredictionRows;

    if (result?.metrics || shouldShowEvalPlaceholders)
      tabs.push({ key: "metrics", label: "Metrics" });
    if (result?.bar_chart) tabs.push({ key: "distribution", label: "Distribution" });
    if (result?.confusion_matrix || shouldShowEvalPlaceholders)
      tabs.push({ key: "confusion", label: "Confusion Matrix" });
    if (result?.prediction_frame && result.prediction_frame.length > 0)
      tabs.push({ key: "frame", label: "Prediction Frame" });
    return tabs;
  }, [isMultiModelResult, modelResultEntries, result]);

  useEffect(() => {
    if (availableTabs.length === 0) {
      return;
    }
    const currentTabStillAvailable = availableTabs.some((tab) => tab.key === activeTab);
    if (!currentTabStillAvailable) {
      setActiveTab(availableTabs[0].key);
    }
  }, [availableTabs, activeTab]);

  useEffect(() => {
    setPredictionFilter("all");
    setShowDomainOnly(false);
    setShowAllFrameText(false);
    setPredictionPage(1);
    if (isMultiModelResult) {
      setSelectedFrameModels(modelResultKeys);
      setMultiModelPredictionPages(
        modelResultKeys.reduce<Record<string, number>>((accumulator, modelType) => {
          accumulator[modelType] = 1;
          return accumulator;
        }, {}),
      );
    } else {
      setSelectedFrameModels([]);
      setMultiModelPredictionPages({});
    }
  }, [result?.job_id, result?.filename, isMultiModelResult, modelKeySignature]);

  const filteredPredictionFrame = useMemo(() => {
    return applyPredictionFilter(result?.prediction_frame || [], predictionFilter);
  }, [result?.prediction_frame, predictionFilter]);

  const predictionTotalPages = useMemo(
    () => Math.max(1, Math.ceil(filteredPredictionFrame.length / PREDICTION_FRAME_PAGE_SIZE)),
    [filteredPredictionFrame.length],
  );

  useEffect(() => {
    if (predictionPage > predictionTotalPages) {
      setPredictionPage(predictionTotalPages);
    }
  }, [predictionPage, predictionTotalPages]);

  const pagedPredictionFrame = useMemo(() => {
    const startIndex = (predictionPage - 1) * PREDICTION_FRAME_PAGE_SIZE;
    return filteredPredictionFrame.slice(startIndex, startIndex + PREDICTION_FRAME_PAGE_SIZE);
  }, [filteredPredictionFrame, predictionPage]);

  const normalizedTaskType = (result?.task_type || "").toLowerCase();
  const isUrlTask = normalizedTaskType === "phishing_url" || normalizedTaskType === "url";

  const firstColumnLabel = useMemo(() => {
    if (normalizedTaskType === "phishing_email") return "Email";
    if (normalizedTaskType === "phishing_sms") return "SMS";
    if (normalizedTaskType === "credit_card") return "Credit Card";
    return "URL";
  }, [normalizedTaskType]);

  const distributionBaseTitle = useMemo(() => {
    const rawModelName = result?.model_type || "Model";
    return `${formatModelLabel(rawModelName)} Prediction Distribution`;
  }, [result?.model_type]);

  const pieDistributionChartTitle = `${distributionBaseTitle} Pie Chart`;

  const normalizedSingleDistribution = useMemo(
    () => normalizeDistributionData(result?.bar_chart),
    [result?.bar_chart],
  );

  const normalizedSingleConfusion = useMemo(
    () => normalizeConfusionMatrix(result?.confusion_matrix),
    [result?.confusion_matrix],
  );

  const formatDisplayUrl = (url: string): string => {
    if (!isUrlTask || !showDomainOnly) {
      return url;
    }
    return url.replace(/^https?:\/\/(www\.)?/i, "");
  };

  const toggleFrameModel = (modelType: string) => {
    setSelectedFrameModels((current) =>
      current.includes(modelType)
        ? current.filter((entry) => entry !== modelType)
        : [...current, modelType],
    );
  };

  const getMultiModelPage = (modelType: string): number =>
    Math.max(1, multiModelPredictionPages[modelType] || 1);

  const setMultiModelPage = (modelType: string, updater: (currentPage: number) => number) => {
    setMultiModelPredictionPages((current) => {
      const nextPage = Math.max(1, updater(Math.max(1, current[modelType] || 1)));
      return {
        ...current,
        [modelType]: nextPage,
      };
    });
  };

  const selectedModelLabel = useMemo(() => {
    if (!result) {
      return "N/A";
    }
    if (result.model_types && result.model_types.length > 0) {
      return result.model_types.map(formatModelLabel).join(", ");
    }
    if (result.model_type) {
      return formatModelLabel(result.model_type);
    }
    return "N/A";
  }, [result]);

  const displayedRowsCount =
    result?.rows_predicted ??
    result?.data_shape?.rows ??
    result?.prediction_frame_total_rows ??
    (isMultiModelResult
      ? Math.max(...modelResultEntries.map(([, modelResult]) => modelResult.rows_predicted || 0), 0)
      : 0);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="max-w-3xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl md:text-4xl font-bold text-text font-heading">CSV Upload</h1>
          <p className="text-text-muted mt-1">Batch fraud detection analysis</p>
        </div>

        <div className="bg-white rounded-2xl p-8 md:p-12 shadow-card">
          <CSVUploadForm onSuccess={handleUploadSuccess} onError={handleUploadError} />
        </div>

        {jobError && (
          <div className="mt-6">
            <ErrorMessage message={jobError} />
          </div>
        )}

        {isJobActive && (
          <div className="mt-6 bg-white rounded-2xl p-6 md:p-8 shadow-card">
            <div className="flex items-start gap-3">
              <LoadingSpinner
                size="md"
                color="primary"
                label="Processing upload job"
                className="mt-1"
              />
              <div className="flex-1">
                <h2 className="text-xl font-bold text-text">Processing uploaded CSV</h2>
                <p className="text-sm text-text-muted mt-1">Job ID: {jobStatus?.job_id}</p>
                <p className="text-sm text-text-muted">
                  {jobStatus?.status === "queued"
                    ? "Queued for processing..."
                    : "Running model inference in background..."}
                </p>

                {jobStatus?.model_types && jobStatus.model_types.length > 0 && (
                  <p className="text-sm text-text-muted mt-1">
                    Models: {jobStatus.model_types.map(formatModelLabel).join(", ")}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
                  <div className="p-3 rounded-lg bg-background border border-sky-100">
                    <p className="text-xs text-text-muted uppercase tracking-wide">Elapsed Time</p>
                    <p className="text-sm font-semibold text-text mt-1">
                      {formatSeconds(elapsedTimeSeconds)}
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-background border border-sky-100">
                    <p className="text-xs text-text-muted uppercase tracking-wide">
                      Rows to Predict
                    </p>
                    <p className="text-sm font-semibold text-text mt-1">
                      {jobStatus?.rows_to_predict_requested || "all"}
                    </p>
                  </div>
                </div>

                {typeof jobStatus?.models_total === "number" && jobStatus.models_total > 0 && (
                  <div className="mt-3 p-3 rounded-lg bg-background border border-sky-100">
                    <p className="text-xs text-text-muted uppercase tracking-wide">
                      Model Progress
                    </p>
                    <p className="text-sm font-semibold text-text mt-1">
                      {jobStatus.models_completed || 0} / {jobStatus.models_total}
                      {jobStatus.current_model_type
                        ? ` (Current: ${formatModelLabel(jobStatus.current_model_type)})`
                        : ""}
                    </p>
                  </div>
                )}

                {progressPercent !== null && (
                  <div className="mt-4">
                    <div className="flex items-center justify-between text-sm text-text-muted mb-1">
                      <span>Progress</span>
                      <span>{progressPercent}%</span>
                    </div>
                    <div className="h-2 bg-sky-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary rounded-full transition-all duration-300"
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                    {jobStatus?.progress?.rows_total ? (
                      <p className="text-xs text-text-muted mt-1">
                        Rows: {jobStatus.progress.rows_processed || 0}/
                        {jobStatus.progress.rows_total}
                      </p>
                    ) : null}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {result && (
          <div className="mt-8 space-y-6">
            <div className="bg-white rounded-2xl p-6 md:p-8 shadow-card">
              <h2 className="text-xl font-bold text-text mb-4">Analysis Summary</h2>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
                <SuccessMessage
                  message={
                    result.mode === "task_specific_prediction" ||
                    result.mode === "multi_model_prediction"
                      ? "CSV analysis completed"
                      : "CSV upload processed"
                  }
                  description={result.message || "Prediction results are ready."}
                />
                <ExportButton
                  data={
                    result.prediction_frame && result.prediction_frame.length > 0
                      ? (result.prediction_frame as unknown as Record<string, unknown>[])
                      : (result as unknown as Record<string, unknown>)
                  }
                  filename={result.filename || "csv_upload_result"}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="p-4 rounded-xl bg-background border border-sky-100">
                  <p className="text-xs text-text-muted uppercase tracking-wide">Task</p>
                  <p className="font-semibold text-text mt-1">{result.task_type || "N/A"}</p>
                </div>
                <div className="p-4 rounded-xl bg-background border border-sky-100">
                  <p className="text-xs text-text-muted uppercase tracking-wide">Model(s)</p>
                  <p className="font-semibold text-text mt-1">{selectedModelLabel}</p>
                </div>
                <div className="p-4 rounded-xl bg-background border border-sky-100">
                  <p className="text-xs text-text-muted uppercase tracking-wide">Rows</p>
                  <p className="font-semibold text-text mt-1">{displayedRowsCount}</p>
                </div>
                <div className="p-4 rounded-xl bg-background border border-sky-100">
                  <p className="text-xs text-text-muted uppercase tracking-wide">Columns</p>
                  <p className="font-semibold text-text mt-1">
                    {result.data_shape?.columns ?? result.column_names?.length ?? 0}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-background border border-sky-100">
                  <p className="text-xs text-text-muted uppercase tracking-wide">Rows To Predict</p>
                  <p className="font-semibold text-text mt-1">
                    {result.rows_to_predict_requested || "all"}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-background border border-sky-100">
                  <p className="text-xs text-text-muted uppercase tracking-wide">Available Rows</p>
                  <p className="font-semibold text-text mt-1">
                    {result.rows_available ?? result.data_shape?.rows ?? 0}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-background border border-sky-100">
                  <p className="text-xs text-text-muted uppercase tracking-wide">Elapsed Time</p>
                  <p className="font-semibold text-text mt-1">
                    {formatSeconds(totalAnalysisTimeSeconds ?? elapsedTimeSeconds)}
                  </p>
                </div>
                {typeof result.labeled_rows === "number" && (
                  <div className="p-4 rounded-xl bg-background border border-sky-100">
                    <p className="text-xs text-text-muted uppercase tracking-wide">Labeled Rows</p>
                    <p className="font-semibold text-text mt-1">{result.labeled_rows}</p>
                  </div>
                )}
                {result.label_column_used && (
                  <div className="p-4 rounded-xl bg-background border border-sky-100">
                    <p className="text-xs text-text-muted uppercase tracking-wide">Label Column</p>
                    <p className="font-semibold text-text mt-1">{result.label_column_used}</p>
                  </div>
                )}
              </div>

              {result.failed_models && result.failed_models.length > 0 && (
                <div className="mt-4 p-4 rounded-xl border border-warning/30 bg-warning/5">
                  <p className="text-sm font-semibold text-text">Some models failed</p>
                  <ul className="mt-1 text-xs text-text-muted space-y-1">
                    {result.failed_models.map((failedModel) => (
                      <li key={failedModel.model_type}>
                        {formatModelLabel(failedModel.model_type)}: {failedModel.error}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {availableTabs.length > 0 && (
              <div className="bg-white rounded-2xl p-6 md:p-8 shadow-card">
                <div className="mb-5 border-b border-sky-100">
                  <div className="flex flex-wrap gap-2 pb-3">
                    {availableTabs.map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setActiveTab(tab.key)}
                        className={`px-4 py-2 text-sm font-semibold rounded-lg border transition-all duration-200 ${
                          activeTab === tab.key
                            ? "bg-primary text-white border-primary"
                            : "bg-surface text-text border-sky-200 hover:border-primary/50 hover:text-primary"
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {activeTab === "metrics" &&
                  (isMultiModelResult ? (
                    <MultiModelMetricsChart
                      modelMetrics={modelResultEntries.map(([modelType, modelResult]) => ({
                        modelType,
                        metrics: modelResult.metrics,
                      }))}
                    />
                  ) : result.metrics ? (
                    <ModelMetrics metrics={result.metrics} />
                  ) : (
                    <div className="rounded-xl border border-sky-100 bg-background p-5 text-sm text-text-muted">
                      <p className="font-semibold text-text">Metrics Unavailable</p>
                      <p className="mt-1">
                        This file does not include enough valid ground-truth labels for evaluation
                        metrics.
                      </p>
                      {result.message && <p className="mt-2">{result.message}</p>}
                    </div>
                  ))}

                {activeTab === "distribution" &&
                  (isMultiModelResult ? (
                    <div className="space-y-6">
                      {modelResultEntries.map(([modelType, modelResult]) => {
                        const normalizedDistribution = normalizeDistributionData(
                          modelResult.bar_chart,
                        );

                        if (!normalizedDistribution) {
                          return null;
                        }

                        return (
                          <div
                            key={modelType}
                            className="rounded-xl border-2 border-black bg-white p-4"
                          >
                            <h3 className="text-lg font-bold text-text mb-3">
                              {formatModelLabel(modelType)} Distribution
                            </h3>
                            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                              <div className="rounded-xl border border-sky-100 bg-white p-3">
                                <BarChart
                                  data={normalizedDistribution}
                                  title={`${formatModelLabel(modelType)} Prediction Distribution (Bar Chart)`}
                                />
                              </div>
                              <div className="rounded-xl border border-sky-100 bg-white p-3">
                                <PieChart
                                  data={normalizedDistribution}
                                  title={`${formatModelLabel(modelType)} Prediction Distribution (Pie Chart)`}
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    normalizedSingleDistribution && (
                      <div className="space-y-8">
                        <h2 className="text-xl font-bold text-text mb-4">
                          {distributionBaseTitle}
                        </h2>
                        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                          <div className="rounded-xl border border-sky-100 bg-white p-3">
                            <BarChart
                              data={normalizedSingleDistribution}
                              title={`${distributionBaseTitle} Bar Chart`}
                            />
                          </div>
                          <div className="rounded-xl border border-sky-100 bg-white p-3">
                            <PieChart
                              data={normalizedSingleDistribution}
                              title={pieDistributionChartTitle}
                            />
                          </div>
                        </div>
                      </div>
                    )
                  ))}

                {activeTab === "confusion" &&
                  (isMultiModelResult ? (
                    <div className="space-y-6">
                      {modelResultEntries.map(([modelType, modelResult]) => {
                        const normalizedConfusion = normalizeConfusionMatrix(
                          modelResult.confusion_matrix,
                        );

                        if (!normalizedConfusion) {
                          return null;
                        }

                        return (
                          <div
                            key={modelType}
                            className="rounded-xl border border-sky-100 bg-white p-4"
                          >
                            <h3 className="text-lg font-bold text-text mb-3">
                              {formatModelLabel(modelType)} Confusion Matrix
                            </h3>
                            <div className="overflow-x-auto rounded-xl border-2 border-black">
                              <table className="w-full text-sm border-2 border-black rounded-xl overflow-hidden border-collapse">
                                <thead className="bg-white">
                                  <tr>
                                    <th className="px-4 py-3 text-left font-semibold text-text border-2 border-black">
                                      Actual \ Predicted
                                    </th>
                                    <th className="px-4 py-3 text-left font-semibold text-success bg-success/10 border-2 border-black">
                                      Legitimate
                                    </th>
                                    <th className="px-4 py-3 text-left font-semibold text-danger bg-danger/10 border-2 border-black">
                                      Fraud
                                    </th>
                                  </tr>
                                </thead>
                                <tbody>
                                  <tr className="border-t border-sky-100">
                                    <td className="px-4 py-3 font-medium text-success bg-success/10 border-2 border-black">
                                      Legitimate
                                    </td>
                                    <td className="px-4 py-3 text-success bg-success/10 font-semibold border-2 border-black">
                                      {normalizedConfusion.matrix[0]?.[0] ?? 0}
                                    </td>
                                    <td className="px-4 py-3 text-danger bg-danger/10 font-semibold border-2 border-black">
                                      {normalizedConfusion.matrix[0]?.[1] ?? 0}
                                    </td>
                                  </tr>
                                  <tr className="border-t border-sky-100">
                                    <td className="px-4 py-3 font-medium text-danger bg-danger/10 border-2 border-black">
                                      Fraud
                                    </td>
                                    <td className="px-4 py-3 text-danger bg-danger/10 font-semibold border-2 border-black">
                                      {normalizedConfusion.matrix[1]?.[0] ?? 0}
                                    </td>
                                    <td className="px-4 py-3 text-success bg-success/10 font-semibold border-2 border-black">
                                      {normalizedConfusion.matrix[1]?.[1] ?? 0}
                                    </td>
                                  </tr>
                                </tbody>
                              </table>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : normalizedSingleConfusion ? (
                    <div>
                      <h2 className="text-xl font-bold text-text mb-4">Confusion Matrix</h2>
                      <div className="overflow-x-auto rounded-xl border-2 border-black">
                        <table className="w-full text-sm border-2 border-black rounded-xl overflow-hidden border-collapse">
                          <thead className="bg-white">
                            <tr>
                              <th className="px-4 py-3 text-left font-semibold text-text border-2 border-black">
                                Actual \ Predicted
                              </th>
                              <th className="px-4 py-3 text-left font-semibold text-success bg-success/10 border-2 border-black">
                                Legitimate
                              </th>
                              <th className="px-4 py-3 text-left font-semibold text-danger bg-danger/10 border-2 border-black">
                                Fraud
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr className="border-t border-sky-100">
                              <td className="px-4 py-3 font-medium text-success bg-success/10 border-2 border-black">
                                Legitimate
                              </td>
                              <td className="px-4 py-3 text-success bg-success/10 font-semibold border-2 border-black">
                                {normalizedSingleConfusion.matrix[0]?.[0] ?? 0}
                              </td>
                              <td className="px-4 py-3 text-danger bg-danger/10 font-semibold border-2 border-black">
                                {normalizedSingleConfusion.matrix[0]?.[1] ?? 0}
                              </td>
                            </tr>
                            <tr className="border-t border-sky-100">
                              <td className="px-4 py-3 font-medium text-danger bg-danger/10 border-2 border-black">
                                Fraud
                              </td>
                              <td className="px-4 py-3 text-danger bg-danger/10 font-semibold border-2 border-black">
                                {normalizedSingleConfusion.matrix[1]?.[0] ?? 0}
                              </td>
                              <td className="px-4 py-3 text-success bg-success/10 font-semibold border-2 border-black">
                                {normalizedSingleConfusion.matrix[1]?.[1] ?? 0}
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-sky-100 bg-background p-5 text-sm text-text-muted">
                      <p className="font-semibold text-text">Confusion Matrix Unavailable</p>
                      <p className="mt-1">
                        Ground-truth labels were not found in this uploaded file, so confusion
                        matrix cannot be computed.
                      </p>
                      {result.message && <p className="mt-2">{result.message}</p>}
                    </div>
                  ))}

                {activeTab === "frame" &&
                  (isMultiModelResult ? (
                    <div className="space-y-6">
                      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                        <h2 className="text-xl font-bold text-text">Prediction Frames</h2>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setPredictionFilter("all")}
                            className={`px-3 py-1.5 text-sm rounded-lg border ${predictionFilter === "all" ? "bg-primary text-white border-primary" : "bg-surface text-text border-sky-200 hover:border-primary/50"}`}
                          >
                            All
                          </button>
                          <button
                            type="button"
                            onClick={() => setPredictionFilter("correct")}
                            className={`px-3 py-1.5 text-sm rounded-lg border ${predictionFilter === "correct" ? "bg-primary text-white border-primary" : "bg-surface text-text border-sky-200 hover:border-primary/50"}`}
                          >
                            Correct
                          </button>
                          <button
                            type="button"
                            onClick={() => setPredictionFilter("incorrect")}
                            className={`px-3 py-1.5 text-sm rounded-lg border ${predictionFilter === "incorrect" ? "bg-primary text-white border-primary" : "bg-surface text-text border-sky-200 hover:border-primary/50"}`}
                          >
                            Incorrect
                          </button>
                          {isUrlTask && (
                            <button
                              type="button"
                              onClick={() => setShowDomainOnly((value) => !value)}
                              className={`px-3 py-1.5 text-sm rounded-lg border ${showDomainOnly ? "bg-success text-white border-success" : "bg-surface text-text border-sky-200 hover:border-success/50"}`}
                              title="Toggle domain-only URL display"
                            >
                              {showDomainOnly ? "Domain Name: On" : "Domain Name: Off"}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setShowAllFrameText((value) => !value)}
                            className={`px-3 py-1.5 text-sm rounded-lg border ${showAllFrameText ? "bg-primary text-white border-primary" : "bg-surface text-text border-sky-200 hover:border-primary/50"}`}
                            title="Toggle full text display for prediction frame"
                          >
                            {showAllFrameText ? "Show All: On" : "Show All: Off"}
                          </button>
                        </div>
                      </div>

                      <div className="p-4 rounded-xl border border-sky-100 bg-white">
                        <p className="text-sm font-semibold text-text mb-3">Model Output Filters</p>
                        <div className="flex flex-wrap gap-2">
                          {modelResultEntries.map(([modelType, modelResult]) => {
                            const rowCount = modelResult.prediction_frame?.length || 0;
                            const checked = selectedFrameModels.includes(modelType);

                            return (
                              <button
                                key={modelType}
                                type="button"
                                onClick={() => toggleFrameModel(modelType)}
                                disabled={rowCount === 0}
                                className={`inline-flex items-center justify-center px-3 py-2 rounded-lg border text-sm text-center transition-all ${checked ? "border-primary bg-primary/5" : "border-sky-200 bg-white"} ${rowCount === 0 ? "opacity-50 cursor-not-allowed" : "cursor-pointer hover:border-primary/50"}`}
                                aria-pressed={checked}
                              >
                                <span>{formatModelLabel(modelType)}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {selectedFrameModels.length === 0 && (
                        <p className="text-sm text-text-muted">
                          Select at least one model output to view prediction tables.
                        </p>
                      )}

                      {modelResultEntries
                        .filter(([modelType]) => selectedFrameModels.includes(modelType))
                        .map(([modelType, modelResult]) => {
                          const rows = applyPredictionFilter(
                            (modelResult.prediction_frame || []) as PredictionFrameRow[],
                            predictionFilter,
                          );
                          const modelTotalPages = Math.max(
                            1,
                            Math.ceil(rows.length / PREDICTION_FRAME_PAGE_SIZE),
                          );
                          const modelCurrentPage = Math.min(
                            getMultiModelPage(modelType),
                            modelTotalPages,
                          );
                          const startIndex = (modelCurrentPage - 1) * PREDICTION_FRAME_PAGE_SIZE;
                          const pagedRows = rows.slice(
                            startIndex,
                            startIndex + PREDICTION_FRAME_PAGE_SIZE,
                          );

                          return (
                            <div
                              key={modelType}
                              className="rounded-xl border-2 border-sky-100 bg-white p-4"
                            >
                              <h3 className="text-lg font-bold text-text mb-3">
                                {formatModelLabel(modelType)} Prediction Frame
                              </h3>

                              <div className="overflow-x-auto rounded-xl border-2 border-black">
                                <table className="w-full min-w-[630px] table-fixed text-sm border-2 border-black rounded-xl overflow-hidden border-collapse">
                                  <thead className="bg-background">
                                    <tr>
                                      <th className="w-[40%] px-4 py-3 text-left font-semibold text-text border-2 border-black">
                                        {firstColumnLabel}
                                      </th>
                                      <th className="w-[16%] px-4 py-3 text-left font-semibold text-text border-2 border-black">
                                        Predict
                                      </th>
                                      <th className="w-[16%] px-4 py-3 text-left font-semibold text-text border-2 border-black">
                                        Actual
                                      </th>
                                      <th className="w-[12%] px-4 py-3 text-left font-semibold text-text border-2 border-black">
                                        Correct
                                      </th>
                                      <th className="w-[16%] px-4 py-3 text-left font-semibold text-text whitespace-nowrap border-2 border-black">
                                        Confidence
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {pagedRows.map((row, idx) => (
                                      <tr
                                        key={`${modelType}-${row.URL}-${idx}-${modelCurrentPage}`}
                                        className="border-t border-sky-100"
                                      >
                                        <td
                                          className={`px-4 py-3 text-text align-top border-2 border-black ${showAllFrameText ? "whitespace-normal break-all" : "truncate"}`}
                                          title={formatDisplayUrl(row.URL)}
                                        >
                                          {formatDisplayUrl(row.URL)}
                                        </td>
                                        <td className="text-center py-3 text-text border-2 border-black">
                                          <span className={getPredictionBadgeClass(row.Predict)}>
                                            {row.Predict}
                                          </span>
                                        </td>
                                        <td className="text-center py-3 text-text border-2 border-black">
                                          <span className={getPredictionBadgeClass(row.Actual)}>
                                            {row.Actual}
                                          </span>
                                        </td>
                                        <td className="text-center py-3 text-text border-2 border-black">
                                          <span
                                            className={getCorrectnessBadgeClass(
                                              row.Actual === "Unknown" ? null : row.is_correct,
                                            )}
                                          >
                                            {row.Actual === "Unknown"
                                              ? "N/A"
                                              : row.is_correct
                                                ? "Yes"
                                                : "No"}
                                          </span>
                                        </td>
                                        <td className="text-center py-3 text-text whitespace-nowrap border-2 border-black">
                                          {(row.confidence_score * 100).toFixed(2)}%
                                        </td>
                                      </tr>
                                    ))}
                                    {pagedRows.length === 0 && (
                                      <tr className="border-t border-sky-100">
                                        <td
                                          className="px-4 py-4 text-text-muted border-2 border-black"
                                          colSpan={5}
                                        >
                                          No predictions available for this filter.
                                        </td>
                                      </tr>
                                    )}
                                  </tbody>
                                </table>
                              </div>

                              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mt-3">
                                <p className="text-xs text-text-muted">
                                  Showing {rows.length === 0 ? 0 : startIndex + 1}-
                                  {Math.min(startIndex + PREDICTION_FRAME_PAGE_SIZE, rows.length)}{" "}
                                  of {rows.length} filtered rows (page size:{" "}
                                  {PREDICTION_FRAME_PAGE_SIZE}).
                                </p>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setMultiModelPage(modelType, (page) => Math.max(1, page - 1))
                                    }
                                    disabled={modelCurrentPage <= 1}
                                    className="px-3 py-1.5 text-sm rounded-lg border border-sky-200 disabled:opacity-50 disabled:cursor-not-allowed hover:border-primary/50"
                                  >
                                    Previous
                                  </button>
                                  <span className="text-sm text-text-muted">
                                    Page {modelCurrentPage} / {modelTotalPages}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setMultiModelPage(modelType, (page) =>
                                        Math.min(modelTotalPages, page + 1),
                                      )
                                    }
                                    disabled={modelCurrentPage >= modelTotalPages}
                                    className="px-3 py-1.5 text-sm rounded-lg border border-sky-200 disabled:opacity-50 disabled:cursor-not-allowed hover:border-primary/50"
                                  >
                                    Next
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  ) : (
                    result.prediction_frame &&
                    result.prediction_frame.length > 0 && (
                      <div>
                        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-4">
                          <h2 className="text-xl font-bold text-text">Prediction Frame</h2>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setPredictionFilter("all")}
                              className={`px-3 py-1.5 text-sm rounded-lg border ${predictionFilter === "all" ? "bg-primary text-white border-primary" : "bg-surface text-text border-sky-200 hover:border-primary/50"}`}
                            >
                              All
                            </button>
                            <button
                              type="button"
                              onClick={() => setPredictionFilter("correct")}
                              className={`px-3 py-1.5 text-sm rounded-lg border ${predictionFilter === "correct" ? "bg-primary text-white border-primary" : "bg-surface text-text border-sky-200 hover:border-primary/50"}`}
                            >
                              Correct
                            </button>
                            <button
                              type="button"
                              onClick={() => setPredictionFilter("incorrect")}
                              className={`px-3 py-1.5 text-sm rounded-lg border ${predictionFilter === "incorrect" ? "bg-primary text-white border-primary" : "bg-surface text-text border-sky-200 hover:border-primary/50"}`}
                            >
                              Incorrect
                            </button>
                            {isUrlTask && (
                              <button
                                type="button"
                                onClick={() => setShowDomainOnly((value) => !value)}
                                className={`px-3 py-1.5 text-sm rounded-lg border ${showDomainOnly ? "bg-success text-white border-success" : "bg-surface text-text border-sky-200 hover:border-success/50"}`}
                                title="Toggle domain-only URL display"
                              >
                                {showDomainOnly ? "Domain Name: On" : "Domain Name: Off"}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setShowAllFrameText((value) => !value)}
                              className={`px-3 py-1.5 text-sm rounded-lg border ${showAllFrameText ? "bg-primary text-white border-primary" : "bg-surface text-text border-sky-200 hover:border-primary/50"}`}
                              title="Toggle full text display for prediction frame"
                            >
                              {showAllFrameText ? "Show All: On" : "Show All: Off"}
                            </button>
                          </div>
                        </div>

                        <div className="overflow-x-auto rounded-xl border-2 border-black">
                          <table className="w-full min-w-[630px] table-fixed text-sm border-2 border-black rounded-xl overflow-hidden border-collapse">
                            <thead className="bg-background">
                              <tr>
                                <th className="w-[40%] px-4 py-3 text-left font-semibold text-text border-2 border-black">
                                  {firstColumnLabel}
                                </th>
                                <th className="w-[16%] px-4 py-3 text-left font-semibold text-text border-2 border-black">
                                  Predict
                                </th>
                                <th className="w-[16%] px-4 py-3 text-left font-semibold text-text border-2 border-black">
                                  Actual
                                </th>
                                <th className="w-[12%] px-4 py-3 text-left font-semibold text-text border-2 border-black">
                                  Correct
                                </th>
                                <th className="w-[16%] px-4 py-3 text-left font-semibold text-text whitespace-nowrap border-2 border-black">
                                  Confidence
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {pagedPredictionFrame.map((row, idx) => (
                                <tr
                                  key={`${row.URL}-${idx}-${predictionPage}`}
                                  className="border-t border-sky-100"
                                >
                                  <td
                                    className={`text-center py-3 text-text align-top border-2 border-black ${showAllFrameText ? "whitespace-normal break-all" : "truncate"}`}
                                    title={formatDisplayUrl(row.URL)}
                                  >
                                    {formatDisplayUrl(row.URL)}
                                  </td>
                                  <td className="text-center py-3 text-text border-2 border-black">
                                    <span className={getPredictionBadgeClass(row.Predict)}>
                                      {row.Predict}
                                    </span>
                                  </td>
                                  <td className="text-center py-3 text-text border-2 border-black">
                                    <span className={getPredictionBadgeClass(row.Actual)}>
                                      {row.Actual}
                                    </span>
                                  </td>
                                  <td className="text-center py-3 text-text border-2 border-black">
                                    <span
                                      className={getCorrectnessBadgeClass(
                                        row.Actual === "Unknown" ? null : row.is_correct,
                                      )}
                                    >
                                      {row.Actual === "Unknown"
                                        ? "N/A"
                                        : row.is_correct
                                          ? "Yes"
                                          : "No"}
                                    </span>
                                  </td>
                                  <td className="text-center py-3 text-text whitespace-nowrap border-2 border-black">
                                    {(row.confidence_score * 100).toFixed(2)}%
                                  </td>
                                </tr>
                              ))}
                              {pagedPredictionFrame.length === 0 && (
                                <tr className="border-t border-sky-100">
                                  <td
                                    className="px-4 py-4 text-text-muted border-2 border-black"
                                    colSpan={5}
                                  >
                                    No predictions available for this filter.
                                  </td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mt-4">
                          <p className="text-xs text-text-muted">
                            Showing{" "}
                            {filteredPredictionFrame.length === 0
                              ? 0
                              : (predictionPage - 1) * PREDICTION_FRAME_PAGE_SIZE + 1}
                            -
                            {Math.min(
                              predictionPage * PREDICTION_FRAME_PAGE_SIZE,
                              filteredPredictionFrame.length,
                            )}{" "}
                            of {filteredPredictionFrame.length} filtered rows (page size:{" "}
                            {PREDICTION_FRAME_PAGE_SIZE}).
                          </p>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setPredictionPage((page) => Math.max(1, page - 1))}
                              disabled={predictionPage <= 1}
                              className="px-3 py-1.5 text-sm rounded-lg border border-sky-200 disabled:opacity-50 disabled:cursor-not-allowed hover:border-primary/50"
                            >
                              Previous
                            </button>
                            <span className="text-sm text-text-muted">
                              Page {predictionPage} / {predictionTotalPages}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setPredictionPage((page) =>
                                  Math.min(predictionTotalPages, page + 1),
                                )
                              }
                              disabled={predictionPage >= predictionTotalPages}
                              className="px-3 py-1.5 text-sm rounded-lg border border-sky-200 disabled:opacity-50 disabled:cursor-not-allowed hover:border-primary/50"
                            >
                              Next
                            </button>
                          </div>
                        </div>

                        {result.prediction_frame_truncated && (
                          <p className="text-xs text-text-muted mt-3">
                            Backend returned a truncated table: {result.prediction_frame.length}{" "}
                            rows out of{" "}
                            {result.prediction_frame_total_rows || result.prediction_frame.length}{" "}
                            total rows.
                          </p>
                        )}
                      </div>
                    )
                  ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default UploadPage;
