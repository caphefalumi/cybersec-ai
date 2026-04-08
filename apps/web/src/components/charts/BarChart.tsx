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

interface ChartData {
  labels: string[];
  values: number[];
  colors?: string[];
}

function BarChart({
  data,
  title = "Fraud Distribution",
  multiColor = false,
}: {
  data: ChartData;
  title?: string;
  multiColor?: boolean;
}) {
  const getBackgroundColors = () => {
    if (multiColor && data.values) {
      // Design system gradient: danger → warning → success
      return data.values.map((_, idx) => {
        const colors = [
          "rgba(239,68,68,0.8)",
          "rgba(245,158,11,0.8)",
          "rgba(234,179,8,0.8)",
          "rgba(132,204,22,0.8)",
          "rgba(34,197,94,0.8)",
        ];
        return colors[idx] || "rgba(100,116,139,0.8)";
      });
    }
    return ["rgba(34,197,94,0.8)", "rgba(239,68,68,0.8)"];
  };

  const getBorderColors = () => {
    if (multiColor && data.values) {
      return data.values.map((_, idx) => {
        const colors = ["#EF4444", "#F59E0B", "#EAB308", "#84CC16", "#22C55E"];
        return colors[idx] || "#64748B";
      });
    }
    return ["#22C55E", "#EF4444"];
  };

  const chartData = {
    labels: data.labels || ["Legitimate", "Fraud"],
    datasets: [
      {
        label: "Count",
        data: data.values || [0, 0],
        backgroundColor: getBackgroundColors(),
        borderColor: getBorderColors(),
        borderWidth: 1,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: false,
      },
      title: {
        display: true,
        text: title,
        font: {
          size: 16,
          weight: "bold",
        },
      },
      tooltip: {
        callbacks: {
          label: function (context: {
            dataset: { label?: string; data: number[] };
            parsed: { y: number };
          }) {
            const label = context.dataset.label || "";
            const value = context.parsed.y;
            const total = context.dataset.data.reduce((a, b) => a + b, 0);
            const percentage = total > 0 ? ((value / total) * 100).toFixed(1) : 0;
            return `${label}: ${value} (${percentage}%)`;
          },
        },
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        ticks: {
          precision: 0,
        },
      },
    },
  };

  return (
    <div className="w-full h-64 md:h-80">
      <Bar data={chartData} options={options} />
    </div>
  );
}

export default BarChart;
