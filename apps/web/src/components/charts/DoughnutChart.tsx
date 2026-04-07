import { Doughnut } from "react-chartjs-2";
import { Chart as ChartJS, ArcElement, Tooltip, Legend } from "chart.js";

ChartJS.register(ArcElement, Tooltip, Legend);

function DoughnutChart({ confidence, label }: { confidence: number; label: string }) {
  const isPhishing = label === "Phishing" || label === "Fraud" || label === "Not Legit";
  const confidenceValue = confidence * 100;
  const confidencePercent = confidenceValue >= 99.95 ? "100" : confidenceValue.toFixed(1);
  // Design system colors: success=#22C55E, danger=#EF4444, surface=#FFFFFF
  const mainColor = isPhishing ? "#EF4444" : "#22C55E";
  const mainColorAlpha = isPhishing ? "rgba(239,68,68,0.85)" : "rgba(34,197,94,0.85)";

  const chartData = {
    labels: [label, "Uncertainty"],
    datasets: [
      {
        data: [confidence * 100, (1 - confidence) * 100],
        backgroundColor: [mainColorAlpha, "rgba(224,242,254,0.6)"],
        borderColor: [mainColor, "#BAE6FD"],
        borderWidth: 2,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: "74%",
    plugins: {
      legend: {
        display: false,
      },
      tooltip: {
        callbacks: {
          label: function (context: { label: string; parsed: number }) {
            return `${context.label}: ${context.parsed.toFixed(1)}%`;
          },
        },
      },
    },
  };

  return (
    <div className="relative w-full h-44 sm:h-52">
      <Doughnut data={chartData} options={options} />
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
        <p
          className={`text-2xl sm:text-3xl font-bold leading-none text-center px-2 ${isPhishing ? "text-danger" : "text-success"}`}
        >
          {confidencePercent}%
        </p>
        <p className="text-xs sm:text-sm text-text-muted mt-1">Confidence</p>
      </div>
    </div>
  );
}

export default DoughnutChart;
