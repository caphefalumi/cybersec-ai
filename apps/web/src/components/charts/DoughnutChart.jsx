import { Doughnut } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  ArcElement,
  Tooltip,
  Legend,
} from 'chart.js';

ChartJS.register(ArcElement, Tooltip, Legend);

function DoughnutChart({ confidence, label, type = 'url' }) {
  const isPhishing = label === 'Phishing' || label === 'Fraud' || label === 'Not Legit';
  const confidencePercent = (confidence * 100).toFixed(1);
  
  const chartData = {
    labels: [label, 'Uncertainty'],
    datasets: [
      {
        data: [confidence * 100, (1 - confidence) * 100],
        backgroundColor: [
          isPhishing ? 'rgba(239, 68, 68, 0.8)' : 'rgba(34, 197, 94, 0.8)',
          'rgba(229, 231, 235, 0.5)',
        ],
        borderColor: [
          isPhishing ? 'rgba(239, 68, 68, 1)' : 'rgba(34, 197, 94, 1)',
          'rgba(229, 231, 235, 1)',
        ],
        borderWidth: 2,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '70%',
    plugins: {
      legend: {
        display: false,
      },
      tooltip: {
        callbacks: {
          label: function(context) {
            return `${context.label}: ${context.parsed.toFixed(1)}%`;
          },
        },
      },
    },
  };

  return (
    <div className="relative w-full h-48">
      <Doughnut data={chartData} options={options} />
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
        <p className={`text-4xl font-bold ${isPhishing ? 'text-red-600' : 'text-green-600'}`}>
          {confidencePercent}%
        </p>
        <p className="text-sm text-gray-600 mt-1">Confidence</p>
      </div>
    </div>
  );
}

export default DoughnutChart;
