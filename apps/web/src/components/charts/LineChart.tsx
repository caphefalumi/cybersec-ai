import { Line } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend
);

interface ChartData {
  labels: string[];
  values: number[];
  colors?: string[];
}

function LineChart({ data, title = 'Confidence Score Distribution' }: { data: ChartData; title?: string }) {
  const chartData = {
    labels: data.labels || [],
    datasets: [
      {
        label: 'Confidence Score',
        data: data.values || [],
        borderColor: '#0369A1',
        backgroundColor: 'rgba(3,105,161,0.08)',
        tension: 0.4,
        fill: true,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: true,
        position: 'top',
      },
      title: {
        display: true,
        text: title,
        font: {
          size: 16,
          weight: 'bold',
        },
      },
      tooltip: {
        callbacks: {
          label: function(context: { parsed: { y: number } }) {
            return `Confidence: ${context.parsed.y.toFixed(3)}`;
          },
        },
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        max: 1,
        ticks: {
          callback: function(value: number | string) {
            return Number(value).toFixed(2);
          },
        },
      },
    },
    animation: {
      duration: 750,
      easing: 'easeInOutQuart',
    },
  };

  return (
    <div className="w-full h-64 md:h-80">
      <Line data={chartData} options={options} />
    </div>
  );
}

export default LineChart;
