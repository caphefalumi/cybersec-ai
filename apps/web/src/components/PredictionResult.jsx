import DoughnutChart from './charts/DoughnutChart';

function PredictionResult({ result, type }) {
  if (!result) return null;

  const getRiskLevelStyles = (level) => {
    switch (level) {
      case 'low':
        return {
          bg: 'bg-green-50 border-green-200',
          text: 'text-green-800',
          icon: 'text-green-600',
          bgBadge: 'bg-green-100 text-green-800 border-green-200',
        };
      case 'medium':
        return {
          bg: 'bg-amber-50 border-amber-200',
          text: 'text-amber-800',
          icon: 'text-amber-600',
          bgBadge: 'bg-amber-100 text-amber-800 border-amber-200',
        };
      case 'high':
        return {
          bg: 'bg-red-50 border-red-200',
          text: 'text-red-800',
          icon: 'text-red-600',
          bgBadge: 'bg-red-100 text-red-800 border-red-200',
        };
      default:
        return {
          bg: 'bg-gray-50 border-gray-200',
          text: 'text-gray-800',
          icon: 'text-gray-600',
          bgBadge: 'bg-gray-100 text-gray-800 border-gray-200',
        };
    }
  };

  const getPredictionStyles = (label) => {
    if (label === 'Safe' || label === 'Legitimate') {
      return {
        isSafe: true,
        displayLabel: type === 'url' ? 'Legit' : label,
        icon: (
          <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
          </svg>
        ),
        bgCard: 'bg-green-50 border-green-200',
        textCard: 'text-green-800',
        textValue: 'text-green-700',
        progressBar: 'bg-green-500',
      };
    } else if (label === 'Phishing' || label === 'Fraud') {
      return {
        isSafe: false,
        displayLabel: type === 'url' ? 'Phishing' : label,
        icon: (
          <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
        ),
        bgCard: 'bg-red-50 border-red-200',
        textCard: 'text-red-800',
        textValue: 'text-red-700',
        progressBar: 'bg-red-500',
      };
    }
    return {
      isSafe: null,
      icon: (
        <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
      bgCard: 'bg-gray-50 border-gray-200',
      textCard: 'text-gray-800',
      textValue: 'text-gray-700',
      progressBar: 'bg-gray-500',
      displayLabel: label,
    };
  };

  const predictionStyles = getPredictionStyles(result.label);
  const confidence = result.confidence_score * 100;
  const riskStyles = result.risk_level ? getRiskLevelStyles(result.risk_level) : null;

  const getConfidenceColor = () => {
    if (confidence >= 80) return 'bg-green-500';
    if (confidence >= 50) return 'bg-amber-500';
    return 'bg-red-500';
  };

  return (
    <div className="bg-white rounded-2xl p-6 md:p-8 shadow-card">
      <div className="flex items-center gap-4 mb-6">
        <div className={`w-14 h-14 rounded-xl flex items-center justify-center ${predictionStyles.isSafe === true ? 'bg-green-100 text-green-600' : predictionStyles.isSafe === false ? 'bg-red-100 text-red-600' : 'bg-gray-100 text-gray-600'}`}>
          {predictionStyles.icon}
        </div>
        <div>
          <h2 className="text-2xl font-bold text-gray-900 font-heading">
            Analysis Result
          </h2>
          <p className="text-sm text-gray-600 mt-0.5">
            AI-powered detection
          </p>
        </div>
      </div>

      {type === 'url' && result.url && (
        <div className="mb-6 p-4 bg-gray-50 border border-gray-200 rounded-xl">
          <p className="text-xs font-medium text-gray-600 uppercase tracking-wide mb-2">URL Verified</p>
          <p className="text-sm text-gray-800 font-mono break-all">{result.url}</p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        <div className={`p-5 rounded-xl border ${predictionStyles.bgCard}`}>
          <p className="text-sm font-medium text-gray-600 mb-2">Prediction</p>
          <p className={`text-3xl font-bold ${predictionStyles.textValue}`}>
            {predictionStyles.displayLabel}
          </p>
        </div>

        <div className="p-5 rounded-xl bg-gray-50 border border-gray-200">
          <p className="text-sm font-medium text-gray-600 mb-2">Confidence Score</p>
          <div className="flex items-end gap-3">
            <p className="text-3xl font-bold text-gray-900">
              {confidence.toFixed(1)}%
            </p>
            <div className="flex-1 h-2.5 bg-gray-200 rounded-full overflow-hidden mb-2">
              <div 
                className={`h-full rounded-full transition-all duration-500 ${getConfidenceColor()}`}
                style={{ width: `${confidence}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Confidence Visualization Chart */}
      <div className="mb-6 bg-gradient-to-br from-gray-50 to-white rounded-xl border border-gray-200 p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
          <svg className="w-5 h-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
          Confidence Analysis
        </h3>
        <DoughnutChart 
          confidence={result.confidence_score} 
          label={result.label}
          type={type}
        />
      </div>

      {result.is_uncertain && (
        <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-xl">
          <div className="flex items-start gap-3">
            <svg className="w-6 h-6 text-amber-600 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <div>
              <p className="font-semibold text-amber-900">Low Confidence</p>
              <p className="text-sm text-amber-800 mt-0.5">This prediction has low confidence. Manual review recommended.</p>
            </div>
          </div>
        </div>
      )}

      {type === 'url' && result.risk_level && riskStyles && (
        <div className="mb-6">
          <p className="text-sm font-medium text-gray-700 mb-3">Risk Level</p>
          <div className={`inline-flex items-center gap-2.5 px-4 py-2.5 rounded-lg border font-semibold ${riskStyles.bgBadge}`}>
            <svg className={`w-5 h-5 ${riskStyles.icon}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
              {result.risk_level === 'low' && (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              )}
              {result.risk_level === 'medium' && (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              )}
              {result.risk_level === 'high' && (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              )}
            </svg>
            <span className="uppercase text-sm">{result.risk_level} Risk</span>
          </div>
        </div>
      )}

      {(result.model_used || result.elapsed_time) && (
        <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-xl">
          <div className="grid grid-cols-2 gap-4">
            {result.model_used && (
              <div>
                <p className="text-xs font-medium text-blue-600 uppercase tracking-wide">Model Used</p>
                <p className="text-sm font-semibold text-blue-900 mt-1">
                  {result.model_used === 'PhiUSIILPhishingURL_xgboost' && 'XGBoost'}
                  {result.model_used === 'PhiUSIILPhishingURL_random_forest' && 'Random Forest'}
                  {result.model_used === 'fallback_random_forest' && 'Random Forest (Fallback)'}
                  {result.model_used === 'distilbert' && 'DistilBERT'}
                </p>
              </div>
            )}
            {result.elapsed_time && (
              <div>
                <p className="text-xs font-medium text-blue-600 uppercase tracking-wide">Analysis Time</p>
                <p className="text-sm font-semibold text-blue-900 mt-1">{result.elapsed_time}s</p>
              </div>
            )}
          </div>
        </div>
      )}

      {type === 'url' && result.risk_indicators && (
        <div className="mb-6">
          <p className="text-sm font-medium text-gray-700 mb-3">Risk Indicators</p>
          <div className="p-4 bg-gray-50 rounded-xl border border-gray-200">
            <pre className="text-xs text-gray-700 overflow-x-auto font-mono">
              {JSON.stringify(result.risk_indicators, null, 2)}
            </pre>
          </div>
        </div>
      )}

      {type === 'text' && result.suspicious_keywords && result.suspicious_keywords.length > 0 && (
        <div className="mb-6">
          <p className="text-sm font-medium text-gray-700 mb-3">Suspicious Keywords</p>
          <div className="flex flex-wrap gap-2">
            {result.suspicious_keywords.map((keyword, index) => (
              <span
                key={index}
                className="px-3 py-1.5 bg-red-50 text-red-800 rounded-lg text-sm font-medium border border-red-200"
              >
                {keyword}
              </span>
            ))}
          </div>
        </div>
      )}

      {result.summary_statistics && (
        <div className="mt-4">
          <p className="text-sm font-medium text-gray-700 mb-3">Summary Statistics</p>
          <div className="p-4 bg-gray-50 rounded-xl border border-gray-200">
            <pre className="text-xs text-gray-700 overflow-x-auto font-mono">
              {JSON.stringify(result.summary_statistics, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

export default PredictionResult;
