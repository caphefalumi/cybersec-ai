import { useState } from 'react';
import CSVUploadForm from '../components/CSVUploadForm';
import PredictionResult from '../components/PredictionResult';
import BarChart from '../components/charts/BarChart';
import PieChart from '../components/charts/PieChart';
import LineChart from '../components/charts/LineChart';
import ExportButton from '../components/ExportButton';

function UploadPage() {
  const [result, setResult] = useState(null);

  const handleSuccess = (data) => {
    setResult(data);
  };

  // Prepare confidence distribution data
  const getConfidenceDistribution = () => {
    if (!result?.confidence_scores) return null;
    
    const bins = [0, 0.2, 0.4, 0.6, 0.8, 1.0];
    const counts = new Array(bins.length - 1).fill(0);
    
    result.confidence_scores.forEach(score => {
      for (let i = 0; i < bins.length - 1; i++) {
        if (score >= bins[i] && score < bins[i + 1]) {
          counts[i]++;
          break;
        }
        if (score === 1.0 && i === bins.length - 2) {
          counts[i]++;
        }
      }
    });
    
    return {
      labels: ['0-20%', '20-40%', '40-60%', '60-80%', '80-100%'],
      values: counts
    };
  };

  // Prepare risk level distribution
  const getRiskDistribution = () => {
    if (!result?.labels) return null;
    
    const legitimate = result.labels.filter(l => l === 'Legitimate').length;
    const fraud = result.labels.filter(l => l === 'Fraud').length;
    
    return {
      labels: ['Legitimate', 'Fraud'],
      values: [legitimate, fraud]
    };
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-8">
        <div>
          <h1 className="text-3xl md:text-4xl font-bold text-text font-heading">
            CSV Upload
          </h1>
          <p className="text-text-muted mt-1">
            Batch fraud detection analysis
          </p>
        </div>
        {result && <ExportButton data={result} filename="fraud_detection_results" />}
      </div>
      
      <div className="max-w-3xl mx-auto">
        <div className="bg-white rounded-2xl p-8 md:p-12 shadow-card">
          <CSVUploadForm onSuccess={handleSuccess} />
        </div>
      </div>
      
      {result && (
        <>
          <div className="max-w-3xl mx-auto mt-8">
            <div className="bg-white rounded-2xl p-6 mb-6 shadow-card">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center text-white">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                  </svg>
                </div>
                <h2 className="text-xl font-semibold text-text font-heading">
                  Summary Statistics
                </h2>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="p-4 bg-gray-50 rounded-xl">
                  <p className="text-sm text-text-muted">Total Records</p>
                  <p className="text-2xl font-bold text-text">
                    {result.summary_statistics?.total_count || 0}
                  </p>
                </div>
                <div className="p-4 bg-red-50 rounded-xl">
                  <p className="text-sm text-red-600">Fraud Detected</p>
                  <p className="text-2xl font-bold text-red-600">
                    {result.summary_statistics?.fraud_count || 0}
                    <span className="text-sm font-normal text-red-700 ml-1">
                      ({result.summary_statistics?.fraud_percentage?.toFixed(1) || 0}%)
                    </span>
                  </p>
                </div>
                <div className="p-4 bg-blue-50 rounded-xl">
                  <p className="text-sm text-blue-600">Avg Confidence</p>
                  <p className="text-2xl font-bold text-blue-600">
                    {((result.summary_statistics?.average_confidence || 0) * 100).toFixed(1)}%
                  </p>
                </div>
                <div className="p-4 bg-amber-50 rounded-xl">
                  <p className="text-sm text-amber-600">Uncertain</p>
                  <p className="text-2xl font-bold text-amber-600">
                    {result.summary_statistics?.uncertain_count || 0}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="max-w-7xl mx-auto mt-8 grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl p-6 shadow-card">
              <PieChart
                data={getRiskDistribution()}
                title="Fraud vs Legitimate Distribution"
              />
            </div>
            
            <div className="bg-white rounded-2xl p-6 shadow-card">
              <BarChart
                data={getRiskDistribution()}
                title="Detection Results"
              />
            </div>
            
            <div className="bg-white rounded-2xl p-6 shadow-card lg:col-span-2">
              <BarChart
                data={getConfidenceDistribution()}
                title="Confidence Score Distribution"
                multiColor={true}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default UploadPage;
