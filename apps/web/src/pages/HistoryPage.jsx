import { useState, useEffect } from 'react';
import { getPredictions, deletePrediction } from '../services/api';
import ErrorMessage from '../components/ErrorMessage';
import LoadingSpinner from '../components/LoadingSpinner';

function HistoryPage() {
  const [predictions, setPredictions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [filterType, setFilterType] = useState('');

  useEffect(() => {
    let cancelled = false;
    
    async function loadData() {
      setLoading(true);
      setError('');
      
      try {
        const data = await getPredictions(page, 20, filterType || null);
        if (!cancelled) {
          setPredictions(data);
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Failed to load predictions');
          setLoading(false);
        }
      }
    }
    
    loadData();
    
    return () => {
      cancelled = true;
    };
  }, [page, filterType]);

  const handleDelete = async (id) => {
    if (!confirm('Are you sure you want to delete this prediction?')) {
      return;
    }

    try {
      await deletePrediction(id);
      setPredictions(predictions.filter(p => p.id !== id));
    } catch (err) {
      setError(err.message || 'Failed to delete prediction');
    }
  };

  const formatDate = (timestamp) => {
    return new Date(timestamp).toLocaleString();
  };

  const getTypeStyles = (type) => {
    switch (type) {
      case 'csv':
        return 'bg-cyan-100 text-primary border border-cyan-200';
      case 'url':
        return 'bg-red-100 text-red-700 border border-red-200';
      case 'text':
        return 'bg-amber-100 text-amber-800 border border-amber-200';
      default:
        return 'bg-gray-100 text-gray-700 border border-gray-200';
    }
  };

  const renderResult = (pred) => {
    const summary = pred.result_summary || {};
    const meta = pred.metadata || {};
    const inputType = pred.input_type;

    if (inputType === 'url') {
      const isSafe = summary.prediction === 0;
      const confidence = summary.confidence !== undefined 
        ? (summary.confidence * 100).toFixed(0)
        : ((1 - (meta.prob_fraud || 0)) * 100).toFixed(0);
      return (
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`px-2 py-0.5 rounded text-xs font-medium ${
              isSafe ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
            }`}>
              {summary.label || 'Unknown'}
            </span>
            <span className="text-xs text-gray-500">
              {confidence}% conf
            </span>
          </div>
          <div className="text-xs text-gray-500 break-all" title={summary.url}>
            {summary.url || 'N/A'}
          </div>
        </div>
      );
    }

    if (inputType === 'text') {
      const isSafe = summary.prediction === 0;
      const confidence = summary.confidence !== undefined 
        ? (summary.confidence * 100).toFixed(0)
        : ((1 - (meta.prob_fraud || 0)) * 100).toFixed(0);
      return (
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`px-2 py-0.5 rounded text-xs font-medium ${
              isSafe ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
            }`}>
              {summary.label || 'Unknown'}
            </span>
            <span className="text-xs text-gray-500">
              {confidence}% conf
            </span>
          </div>
          <div className="text-xs text-gray-500 break-all">
            {summary.text || summary.input_type || 'Text analysis'}
          </div>
        </div>
      );
    }

    if (inputType === 'csv') {
      return (
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs flex-wrap">
            <span className="font-medium text-gray-700">{summary.total || 0}</span>
            <span className="text-gray-500">total</span>
            {summary.fraud > 0 && (
              <span className="px-1.5 py-0.5 bg-red-100 text-red-700 rounded text-xs">
                {summary.fraud} fraud
              </span>
            )}
            {summary.safe > 0 && (
              <span className="px-1.5 py-0.5 bg-green-100 text-green-700 rounded text-xs">
                {summary.safe} safe
              </span>
            )}
          </div>
          <div className="text-xs text-gray-500 break-all">
            {summary.filename || 'CSV upload'}
          </div>
        </div>
      );
    }

    return <span className="text-xs text-gray-500">-</span>;
  };

  const renderConfidence = (pred) => {
    const meta = pred.metadata || {};
    const summary = pred.result_summary || {};
    const probFraud = meta.prob_fraud;
    const confidence = summary.confidence;
    
    if (confidence !== undefined) {
      const percentage = (confidence * 100).toFixed(0);
      return (
        <div className="flex items-center gap-2">
          <div className="w-16 bg-gray-200 rounded-full h-1.5">
            <div 
              className={`h-1.5 rounded-full ${
                confidence < 0.5 ? 'bg-green-500' : 'bg-red-500'
              }`}
              style={{ width: `${(confidence * 100)}%` }}
            />
          </div>
          <span className="text-xs text-gray-600">{percentage}%</span>
        </div>
      );
    }
    
    if (probFraud !== undefined && probFraud !== null) {
      const safePercent = ((1 - probFraud) * 100).toFixed(0);
      return (
        <div className="flex items-center gap-2">
          <div className="w-16 bg-gray-200 rounded-full h-1.5">
            <div 
              className={`h-1.5 rounded-full ${
                probFraud > 0.5 ? 'bg-red-500' : 'bg-green-500'
              }`}
              style={{ width: `${(Math.max(probFraud, 1 - probFraud) * 100)}%` }}
            />
          </div>
          <span className="text-xs text-gray-600">{safePercent}%</span>
        </div>
      );
    }
    return <span className="text-xs text-gray-400">-</span>;
  };

  return (
    <div className="w-full">
      <div className="mb-6 md:mb-8">
        <h1 className="text-2xl md:text-3xl lg:text-4xl font-bold text-text font-heading">
          Prediction History
        </h1>
        <p className="text-text-muted mt-1 md:mt-2 text-sm md:text-base">
          View and manage your past fraud detection results
        </p>
      </div>

      <div className="mb-4 md:mb-6">
        <div className="flex flex-col sm:flex-row gap-3 md:gap-4">
          <select
            value={filterType}
            onChange={(e) => {
              setFilterType(e.target.value);
              setPage(1);
            }}
            className="px-3 md:px-4 py-2.5 md:py-3 border border-gray-200 rounded-xl bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary cursor-pointer transition-colors hover:border-gray-300 w-full sm:w-auto"
          >
            <option value="">All Types</option>
            <option value="csv">CSV</option>
            <option value="url">URL</option>
            <option value="text">Text</option>
          </select>
        </div>
      </div>

      {error && <ErrorMessage message={error} className="mb-4 md:mb-6" />}

      {loading ? (
        <div className="text-center py-12 md:py-16">
          <LoadingSpinner size="lg" />
          <p className="mt-4 text-text-muted font-medium">Loading predictions...</p>
        </div>
      ) : predictions.length === 0 ? (
        <div className="text-center py-12 md:py-16 bg-white rounded-2xl shadow-card">
          <div className="inline-flex items-center justify-center w-12 md:w-16 h-12 md:h-16 rounded-full bg-gray-100 mb-4">
            <svg className="w-6 md:w-8 h-6 md:h-8 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          </div>
          <p className="text-gray-700 font-medium">No predictions found</p>
          <p className="text-gray-500 text-sm mt-1">Start analyzing URLs, text, or uploading CSVs to see history</p>
        </div>
      ) : (
        <>
          <div className="bg-white rounded-2xl overflow-hidden shadow-card">
            <div className="overflow-x-auto -webkit-overflow-scrolling-touch">
              <table className="min-w-full">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    <th className="px-3 md:px-6 py-3 md:py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                      Time
                    </th>
                    <th className="px-3 md:px-6 py-3 md:py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                      Type
                    </th>
                    <th className="px-3 md:px-6 py-3 md:py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider hidden md:table-cell">
                      Model
                    </th>
                    <th className="px-3 md:px-6 py-3 md:py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider hidden lg:table-cell">
                      Confidence
                    </th>
                    <th className="px-3 md:px-6 py-3 md:py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                      Result
                    </th>
                    <th className="px-3 md:px-6 py-3 md:py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {predictions.map((pred) => (
                    <tr key={pred.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-3 md:px-6 py-3 md:py-4 whitespace-nowrap text-xs md:text-sm text-gray-700">
                        {formatDate(pred.timestamp)}
                      </td>
                      <td className="px-3 md:px-6 py-3 md:py-4 whitespace-nowrap">
                        <span className={`inline-flex items-center px-2 md:px-3 py-1 rounded-lg text-xs font-semibold ${getTypeStyles(pred.input_type)}`}>
                          {pred.input_type.toUpperCase()}
                        </span>
                      </td>
                      <td className="px-3 md:px-6 py-3 md:py-4 whitespace-nowrap text-xs md:text-sm text-gray-700 hidden md:table-cell">
                        {pred.model_used}
                      </td>
                      <td className="px-3 md:px-6 py-3 md:py-4 whitespace-nowrap hidden lg:table-cell">
                        {renderConfidence(pred)}
                      </td>
                      <td className="px-3 md:px-6 py-3 md:py-4 text-xs md:text-sm text-gray-700">
                        {renderResult(pred)}
                      </td>
                      <td className="px-3 md:px-6 py-3 md:py-4 whitespace-nowrap text-xs md:text-sm">
                        <button
                          onClick={() => handleDelete(pred.id)}
                          className="inline-flex items-center gap-1 px-2 md:px-3 py-1.5 text-red-700 font-medium hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                        >
                          <svg className="w-3 md:w-4 h-3 md:h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                          <span className="hidden sm:inline">Delete</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-4 md:mt-6 flex justify-center gap-2 md:gap-3">
            <button
              onClick={() => setPage(Math.max(1, page - 1))}
              disabled={page === 1}
              className="inline-flex items-center gap-1 md:gap-2 px-3 md:px-5 py-2 md:py-2.5 bg-primary text-white font-semibold rounded-xl hover:bg-cyan-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
            >
              <svg className="w-3 md:w-4 h-3 md:h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
              <span className="hidden sm:inline">Prev</span>
            </button>
            <span className="px-3 md:px-5 py-2 md:py-2.5 text-gray-800 font-semibold rounded-xl bg-gray-100 text-sm md:text-base">
              {page}
            </span>
            <button
              onClick={() => setPage(page + 1)}
              disabled={predictions.length < 20}
              className="inline-flex items-center gap-1 md:gap-2 px-3 md:px-5 py-2 md:py-2.5 bg-primary text-white font-semibold rounded-xl hover:bg-cyan-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
            >
              <span className="hidden sm:inline">Next</span>
              <svg className="w-3 md:w-4 h-3 md:h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export default HistoryPage;
