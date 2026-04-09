import { useEffect, useMemo, useState } from "react";
import CSVUploadForm from "../components/CSVUploadForm";
import ModelMetrics from "../components/ModelMetrics";
import ErrorMessage from "../components/ErrorMessage";
import SuccessMessage from "../components/SuccessMessage";
import LoadingSpinner from "../components/LoadingSpinner";
import BarChart from "../components/charts/BarChart";
import PieChart from "../components/charts/PieChart";
import ExportButton from "../components/ExportButton";
import {
  getUploadJobResult,
  getUploadJobStatus,
  type UploadJobStatusResponse,
} from "../services/api";
import type { UploadResponse } from "../types";

type PredictionFilter = "all" | "correct" | "incorrect";
type VisualizationTab = "metrics" | "distribution" | "confusion" | "frame";
const PREDICTION_FRAME_PAGE_SIZE = 50;
const POLL_INTERVAL_MS = 5000; // Poll every 5 seconds for responsive progress display
const RATE_LIMIT_POLL_INTERVAL_MS = 10000;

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
  const [predictionPage, setPredictionPage] = useState<number>(1);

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

  const availableTabs = useMemo(() => {
    const tabs: Array<{ key: VisualizationTab; label: string }> = [];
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
  }, [result]);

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
    setPredictionPage(1);
  }, [result?.job_id, result?.filename]);

  const filteredPredictionFrame = useMemo(() => {
    const rows = result?.prediction_frame || [];
    if (predictionFilter === "correct") {
      return rows.filter((row) => row.Actual !== "Unknown" && row.is_correct);
    }
    if (predictionFilter === "incorrect") {
      return rows.filter((row) => row.Actual !== "Unknown" && !row.is_correct);
    }
    return rows;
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
    const normalizedModelName = rawModelName
      .replace(/_/g, " ")
      .replace(/\b\w/g, (char) => char.toUpperCase());
    return `${normalizedModelName} Prediction Distribution`;
  }, [result?.model_type]);

  const pieDistributionChartTitle = `${distributionBaseTitle} Pie Chart`;
  const barDistributionChartTitle = `${distributionBaseTitle} Bar Chart`;

  const formatDisplayUrl = (url: string): string => {
    if (!isUrlTask || !showDomainOnly) {
      return url;
    }
    return url.replace(/^https?:\/\/(www\.)?/i, "");
  };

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
                    result.mode === "task_specific_prediction"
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
                  <p className="text-xs text-text-muted uppercase tracking-wide">Model</p>
                  <p className="font-semibold text-text mt-1">{result.model_type || "N/A"}</p>
                </div>
                <div className="p-4 rounded-xl bg-background border border-sky-100">
                  <p className="text-xs text-text-muted uppercase tracking-wide">Rows</p>
                  <p className="font-semibold text-text mt-1">
                    {result.rows_predicted ??
                      result.data_shape?.rows ??
                      result.prediction_frame_total_rows ??
                      0}
                  </p>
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
                  (result.metrics ? (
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

                {activeTab === "distribution" && result.bar_chart && (
                  <div className="space-y-8">
                    <h2 className="text-xl font-bold text-text mb-4">{distributionBaseTitle}</h2>
                    <PieChart
                      data={{
                        labels: result.bar_chart.labels,
                        values: result.bar_chart.values,
                      }}
                      title={pieDistributionChartTitle}
                    />

                    <BarChart
                      data={{
                        labels: result.bar_chart.labels,
                        values: result.bar_chart.values,
                      }}
                      title={barDistributionChartTitle}
                    />
                  </div>
                )}

                {activeTab === "confusion" &&
                  (result.confusion_matrix ? (
                    <div>
                      <h2 className="text-xl font-bold text-text mb-4">Confusion Matrix</h2>
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm border border-sky-100 rounded-xl overflow-hidden">
                          <thead className="bg-background">
                            <tr>
                              <th className="px-4 py-3 text-left font-semibold text-text">
                                Actual \ Predicted
                              </th>
                              <th className="px-4 py-3 text-left font-semibold text-text">
                                Legitimate
                              </th>
                              <th className="px-4 py-3 text-left font-semibold text-text">Fraud</th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr className="border-t border-sky-100">
                              <td className="px-4 py-3 font-medium text-text">Legitimate</td>
                              <td className="px-4 py-3 text-text">
                                {result.confusion_matrix.matrix[0]?.[0] ?? 0}
                              </td>
                              <td className="px-4 py-3 text-text">
                                {result.confusion_matrix.matrix[0]?.[1] ?? 0}
                              </td>
                            </tr>
                            <tr className="border-t border-sky-100">
                              <td className="px-4 py-3 font-medium text-text">Fraud</td>
                              <td className="px-4 py-3 text-text">
                                {result.confusion_matrix.matrix[1]?.[0] ?? 0}
                              </td>
                              <td className="px-4 py-3 text-text">
                                {result.confusion_matrix.matrix[1]?.[1] ?? 0}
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
                        </div>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-sm border border-sky-100 rounded-xl overflow-hidden">
                          <thead className="bg-background">
                            <tr>
                              <th className="px-4 py-3 text-left font-semibold text-text">
                                {firstColumnLabel}
                              </th>
                              <th className="px-4 py-3 text-left font-semibold text-text">
                                Predict
                              </th>
                              <th className="px-4 py-3 text-left font-semibold text-text">
                                Actual
                              </th>
                              <th className="px-4 py-3 text-left font-semibold text-text">
                                Correct
                              </th>
                              <th className="px-4 py-3 text-left font-semibold text-text">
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
                                  className="px-4 py-3 text-text max-w-72 truncate"
                                  title={formatDisplayUrl(row.URL)}
                                >
                                  {formatDisplayUrl(row.URL)}
                                </td>
                                <td className="px-4 py-3 text-text">{row.Predict}</td>
                                <td className="px-4 py-3 text-text">{row.Actual}</td>
                                <td className="px-4 py-3 text-text">
                                  {row.Actual === "Unknown" ? "N/A" : row.is_correct ? "Yes" : "No"}
                                </td>
                                <td className="px-4 py-3 text-text">
                                  {(row.confidence_score * 100).toFixed(2)}%
                                </td>
                              </tr>
                            ))}
                            {pagedPredictionFrame.length === 0 && (
                              <tr className="border-t border-sky-100">
                                <td className="px-4 py-4 text-text-muted" colSpan={5}>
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
                              setPredictionPage((page) => Math.min(predictionTotalPages, page + 1))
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
                          Backend returned a truncated table: {result.prediction_frame.length} rows
                          out of{" "}
                          {result.prediction_frame_total_rows || result.prediction_frame.length}{" "}
                          total rows.
                        </p>
                      )}
                    </div>
                  )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default UploadPage;
