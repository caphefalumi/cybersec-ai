import { Bar } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend
);

function BarChart({ data, title = 'Fraud Distribution', multiColor = false }) {
  const getBackgroundColors = () => {
    if (multiColor && data.values) {
      // Gradient colors for confidence distribution
      return data.values.map((_, idx) => {
        const colors = [
          'rgba(239, 68, 68, 0.8)',   // red
          'rgba(251, 191, 36, 0.8)',  // amber
          'rgba(234, 179, 8, 0.8)',   // yellow
          'rgba(132, 204, 22, 0.8)',  // lime
          'rgba(34, 197, 94, 0.8)',   // green
        ];
        return colors[idx] || 'rgba(156, 163, 175, 0.8)';
      });
    }
    return [
      'rgba(34, 197, 94, 0.8)',
      'rgba(239, 68, 68, 0.8)',
    ];
  };

  const getBorderColors = () => {
    if (multiColor && data.values) {
      return data.values.map((_, idx) => {
        const colors = [
          'rgba(239, 68, 68, 1)',
          'rgba(251, 191, 36, 1)',
          'rgba(234, 179, 8, 1)',
          'rgba(132, 204, 22, 1)',
          'rgba(34, 197, 94, 1)',
        ];
        return colors[idx] || 'rgba(156, 163, 175, 1)';
      });
    }
    return [
      'rgba(34, 197, 94, 1)',
      'rgba(239, 68, 68, 1)',
    ];
  };

  const chartData = {
    labels: data.labels || ['Legitimate', 'Fraud'],
    datasets: [
      {
        label: 'Count',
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
          weight: 'bold',
        },
      },
      tooltip: {
        callbacks: {
          label: function(context) {
            const label = context.dataset.label || '';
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
