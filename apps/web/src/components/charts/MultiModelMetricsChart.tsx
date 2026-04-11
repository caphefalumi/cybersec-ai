import { Bar } from "react-chartjs-2";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
} from "chart.js";

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

interface Metrics {
  accuracy?: number;
  precision?: number;
  recall?: number;
  f1_score?: number;
  auc_score?: number | null;
}

interface MultiModelMetricsChartProps {
  modelMetrics: Array<{
    modelType: string;
    metrics?: Metrics;
  }>;
  title?: string;
}

const METRIC_KEYS: Array<keyof Metrics> = [
  "accuracy",
  "precision",
  "recall",
  "f1_score",
  "auc_score",
];
const METRIC_LABELS = ["Accuracy", "Precision", "Recall", "F1 Score", "AUC"];
const DATASET_COLORS = [
  { bg: "rgba(14, 116, 144, 0.75)", border: "#0E7490" },
  { bg: "rgba(16, 185, 129, 0.75)", border: "#10B981" },
  { bg: "rgba(245, 158, 11, 0.75)", border: "#F59E0B" },
  { bg: "rgba(239, 68, 68, 0.75)", border: "#EF4444" },
  { bg: "rgba(15, 23, 42, 0.75)", border: "#0F172A" },
];

function prettifyModelName(modelType: string): string {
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

function MultiModelMetricsChart({
  modelMetrics,
  title = "Model Metrics Comparison",
}: MultiModelMetricsChartProps) {
  const validMetrics = modelMetrics.filter((entry) => Boolean(entry.metrics));

  if (validMetrics.length === 0) {
    return (
      <div className="rounded-xl border border-sky-100 bg-background p-5 text-sm text-text-muted">
        <p className="font-semibold text-text">Metrics Unavailable</p>
        <p className="mt-1">No selected model returned evaluation metrics.</p>
      </div>
    );
  }

  const chartData = {
    labels: METRIC_LABELS,
    datasets: validMetrics.map((entry, index) => {
      const color = DATASET_COLORS[index % DATASET_COLORS.length];
      return {
        label: prettifyModelName(entry.modelType),
        data: METRIC_KEYS.map((metricKey) => Number(entry.metrics?.[metricKey] ?? 0)),
        backgroundColor: color.bg,
        borderColor: color.border,
        borderWidth: 1,
        borderRadius: 6,
      };
    }),
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: true,
        position: "bottom" as const,
      },
      title: {
        display: true,
        text: title,
        font: {
          size: 16,
          weight: "bold" as const,
        },
      },
      tooltip: {
        callbacks: {
          label: function (context: { dataset: { label?: string }; parsed: { y: number } }) {
            const label = context.dataset.label || "";
            return `${label}: ${(context.parsed.y * 100).toFixed(2)}%`;
          },
        },
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        max: 1,
        ticks: {
          callback: function (value: string | number) {
            return `${(Number(value) * 100).toFixed(0)}%`;
          },
        },
      },
    },
  };

  return (
    <div className="w-full h-72 md:h-96">
      <Bar data={chartData} options={options} />
    </div>
  );
}

export default MultiModelMetricsChart;
