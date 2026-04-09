import { Pie } from "react-chartjs-2";
import {
  Chart as ChartJS,
  ArcElement,
  Tooltip,
  Legend,
  Title,
  type Plugin,
  type ChartOptions,
} from "chart.js";

ChartJS.register(ArcElement, Tooltip, Legend, Title);

const percentageLabelsPlugin: Plugin<"pie"> = {
  id: "percentageLabels",
  afterDatasetsDraw(chart) {
    const dataset = chart.data.datasets[0];
    if (!dataset) {
      return;
    }

    const values = (dataset.data as number[]) || [];
    const total = values.reduce((sum, value) => sum + Number(value || 0), 0);
    if (total <= 0) {
      return;
    }

    const meta = chart.getDatasetMeta(0);
    const { ctx } = chart;

    ctx.save();
    ctx.font = "700 16px 'Segoe UI', sans-serif";
    ctx.fillStyle = "#FFFFFF";
    ctx.strokeStyle = "rgba(15, 23, 42, 0.65)";
    ctx.lineWidth = 3;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    meta.data.forEach((slice, index) => {
      const value = Number(values[index] || 0);
      if (value <= 0 || !chart.getDataVisibility(index)) {
        return;
      }

      const percentage = `${((value / total) * 100).toFixed(1)}%`;
      const props = slice.getProps(
        ["x", "y", "startAngle", "endAngle", "innerRadius", "outerRadius"],
        true,
      );
      const angle = (props.startAngle + props.endAngle) / 2;
      const radius = props.innerRadius + (props.outerRadius - props.innerRadius) * 0.65;
      const x = props.x + Math.cos(angle) * radius;
      const y = props.y + Math.sin(angle) * radius;

      ctx.strokeText(percentage, x, y);
      ctx.fillText(percentage, x, y);
    });

    ctx.restore();
  },
};

interface ChartData {
  labels: string[];
  values: number[];
  colors?: string[];
}

function PieChart({ data, title = "Prediction Breakdown" }: { data: ChartData; title?: string }) {
  const chartData = {
    labels: data.labels || [],
    datasets: [
      {
        data: data.values || [],
        backgroundColor: ["rgba(34,197,94,0.8)", "rgba(239,68,68,0.8)", "rgba(245,158,11,0.8)"],
        borderColor: ["#22C55E", "#EF4444", "#F59E0B"],
        borderWidth: 1,
      },
    ],
  };

  const options: ChartOptions<"pie"> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: true,
        position: "bottom",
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
            label?: string;
            parsed: number;
            dataset: { data: number[] };
          }) {
            const label = context.label || "";
            const value = context.parsed;
            const total = context.dataset.data.reduce((a, b) => a + b, 0);
            const percentage = total > 0 ? ((value / total) * 100).toFixed(1) : 0;
            return `${label}: ${value} (${percentage}%)`;
          },
        },
      },
    },
  };

  return (
    <div className="w-full h-64 md:h-80">
      <Pie data={chartData} options={options} plugins={[percentageLabelsPlugin]} />
    </div>
  );
}

export default PieChart;
