import { ExclamationTriangleIcon } from "@heroicons/react/24/outline";

interface Metrics {
  accuracy?: number;
  precision?: number;
  recall?: number;
  f1_score?: number;
  model_name?: string;
  version?: string;
  training_date?: string;
  [key: string]: string | number | undefined;
}

interface ModelMetricsProps {
  metrics: Metrics;
}

function ModelMetrics({ metrics }: ModelMetricsProps) {
  if (!metrics) return null;

  const hiddenMetricKeys = new Set(["model_name", "version", "training_date"]);
  const primaryMetricOrder = ["accuracy", "precision", "recall", "f1_score"];

  const metricEntries = Object.entries(metrics).filter(([key, value]) => {
    if (hiddenMetricKeys.has(key)) return false;
    return typeof value === "number";
  }) as Array<[string, number]>;

  const aucEntry = metricEntries.find(([key]) => key === "auc_score") ?? null;
  const nonAucEntries = [
    ...primaryMetricOrder
      .map((key) => metricEntries.find(([entryKey]) => entryKey === key))
      .filter((entry): entry is [string, number] => Boolean(entry)),
    ...metricEntries.filter(([key]) => key !== "auc_score" && !primaryMetricOrder.includes(key)),
  ];

  const metricDefs: Record<string, string> = {
    accuracy: "Percentage of correct predictions",
    precision: "Positive predictions that are correct",
    recall: "Actual positives correctly identified",
    f1_score: "Harmonic mean of precision and recall",
    auc_score: "Ability of the model to distinguish between classes",
  };

  const getMetricColor = (value: number): string => {
    if (value >= 0.9) return "text-success";
    if (value >= 0.8) return "text-warning";
    return "text-danger";
  };

  const getBarColor = (value: number): string => {
    if (value >= 0.9) return "bg-success";
    if (value >= 0.8) return "bg-warning";
    return "bg-danger";
  };

  return (
    <div className="bg-surface rounded-2xl p-6 shadow-card border border-sky-100">
      <h2 className="text-xl font-bold text-text mb-4">Model Performance Metrics</h2>

      {metrics.f1_score !== undefined && metrics.f1_score < 0.8 && (
        <div
          className="mb-4 p-4 bg-warning/5 border border-warning/20 rounded-xl flex items-start gap-3"
          role="alert"
        >
          <ExclamationTriangleIcon className="w-5 h-5 text-warning shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-warning text-sm">Low F1-Score</p>
            <p className="text-sm text-text-muted mt-0.5">
              Model F1-Score is below 0.8. Results may be less reliable.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        {Object.entries(metrics).map(([key, value]) => {
          if (["model_name", "version", "training_date"].includes(key)) return null;
          if (typeof value !== "number") return null;
          return (
            <div
              key={key}
              className="p-4 bg-background rounded-xl border border-sky-100 text-center"
            >
              <p className="text-xs font-semibold text-text-muted uppercase tracking-wide mb-2">
                {key.replace("_", " ")}
              </p>
              <p className={`text-2xl font-bold ${getMetricColor(value)}`}>
                {(value * 100).toFixed(1)}%
              </p>
              <div className="mt-2 h-1.5 bg-sky-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${getBarColor(value)}`}
                  style={{ width: `${value * 100}%` }}
                />
              </div>
              <p className="text-xs text-text-muted mt-2" title={metricDefs[key]}>
                {metricDefs[key] || "No description available"}
              </p>
            </div>
          );
        })}
      </div>

      {aucEntry && (
        <div className="mb-6 p-5 bg-background rounded-xl border border-sky-100">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-text-muted uppercase tracking-wide mb-1">
                {aucEntry[0].replace("_", " ")}
              </p>
              <p className={`text-3xl font-bold ${getMetricColor(aucEntry[1])}`}>
                {(aucEntry[1] * 100).toFixed(1)}%
              </p>
              <p className="text-xs text-text-muted mt-2" title={metricDefs[aucEntry[0]]}>
                {metricDefs[aucEntry[0]] || "No description available"}
              </p>
            </div>
            <div className="flex-1">
              <div className="h-3 bg-sky-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${getBarColor(aucEntry[1])}`}
                  style={{ width: `${aucEntry[1] * 100}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {(metrics.model_name || metrics.version || metrics.training_date) && (
        <div className="border-t border-sky-100 pt-4">
          <h3 className="text-sm font-semibold text-text mb-3">Model Information</h3>
          <div className="text-sm text-text-muted space-y-1">
            {metrics.model_name && (
              <p>
                <span className="font-medium text-text">Name:</span> {metrics.model_name}
              </p>
            )}
            {metrics.version && (
              <p>
                <span className="font-medium text-text">Version:</span> {metrics.version}
              </p>
            )}
            {metrics.training_date && (
              <p>
                <span className="font-medium text-text">Training:</span> {metrics.training_date}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default ModelMetrics;
