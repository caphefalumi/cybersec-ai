function ModelMetrics({ metrics }) {
  if (!metrics) return null;

  const metricDefinitions = {
    accuracy: 'Percentage of correct predictions',
    precision: 'Percentage of positive predictions that are correct',
    recall: 'Percentage of actual positives correctly identified',
    f1_score: 'Harmonic mean of precision and recall',
  };

  const getMetricColor = (value) => {
    if (value >= 0.9) return 'text-green-600 dark:text-green-400';
    if (value >= 0.8) return 'text-yellow-700 dark:text-yellow-400';
    return 'text-red-600 dark:text-red-400';
  };

  return (
    <div className="bg-white rounded-2xl p-6 shadow-card">
      <h2 className="text-2xl font-bold mb-4 text-gray-900 dark:text-white">
        Model Performance Metrics
      </h2>

      {metrics.f1_score < 0.8 && (
        <div className="mb-4 p-4 bg-yellow-50 border border-yellow-200 dark:bg-yellow-900/30 dark:border-yellow-700 text-yellow-800 dark:text-yellow-200 rounded-xl">
          <div className="flex items-start gap-3">
            <svg className="w-5 h-5 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <div>
              <p className="font-semibold">Warning: Low F1-Score</p>
              <p className="text-sm mt-1">Model F1-Score is below 0.8. Results may be less reliable.</p>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        {Object.entries(metrics).map(([key, value]) => {
          if (key === 'model_name' || key === 'version' || key === 'training_date') return null;
          
          return (
            <div key={key} className="text-center p-4 bg-gray-50 rounded-xl">
              <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2 capitalize">
                {key.replace('_', ' ')}
              </p>
              <p className={`text-3xl font-bold ${getMetricColor(value)}`}>
                {(value * 100).toFixed(1)}%
              </p>
              <p className="text-xs text-gray-600 dark:text-gray-400 mt-2" title={metricDefinitions[key]}>
                {metricDefinitions[key]?.substring(0, 25)}...
              </p>
            </div>
          );
        })}
      </div>

      {(metrics.model_name || metrics.version || metrics.training_date) && (
        <div className="border-t border-gray-200 dark:border-gray-700 pt-4">
          <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-200 mb-3">Model Information</h3>
          <div className="text-sm text-gray-700 dark:text-gray-300 space-y-2">
            {metrics.model_name && <p><span className="text-gray-600">Name:</span> {metrics.model_name}</p>}
            {metrics.version && <p><span className="text-gray-600">Version:</span> {metrics.version}</p>}
            {metrics.training_date && <p><span className="text-gray-600">Training:</span> {metrics.training_date}</p>}
          </div>
        </div>
      )}
    </div>
  );
}

export default ModelMetrics;
