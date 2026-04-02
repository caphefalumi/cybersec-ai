import DoughnutChart from './charts/DoughnutChart';
import {
  ShieldCheckIcon,
  ExclamationTriangleIcon,
  ExclamationCircleIcon,
  QuestionMarkCircleIcon,
  ChartBarIcon
} from '@heroicons/react/24/outline';

interface RiskIndicators {
  [key: string]: unknown;
}

interface SummaryStatistics {
  [key: string]: unknown;
}

interface PredictionResultData {
  label: string;
  confidence_score: number;
  url?: string;
  model_used?: string;
  elapsed_time?: number;
  is_uncertain?: boolean;
  risk_level?: string;
  risk_indicators?: RiskIndicators;
  suspicious_keywords?: string[];
  summary_statistics?: SummaryStatistics;
}

interface PredictionResultProps {
  result: PredictionResultData;
  type: string;
}

function PredictionResult({ result, type }: PredictionResultProps) {
  if (!result) return null;

  const getPredictionConfig = (label: string) => {
    if (label === 'Safe' || label === 'Legitimate') {
      return {
        isSafe: true,
        displayLabel: type === 'url' ? 'Legitimate' : label,
        Icon: ShieldCheckIcon,
        iconBg: 'bg-success/10',
        iconColor: 'text-success',
        cardBg: 'bg-success/5 border-success/20',
        textColor: 'text-success',
        progressColor: 'bg-success',
        badgeBg: 'bg-success/10 text-success border-success/20',
      };
    }
    if (label === 'Phishing' || label === 'Fraud') {
      return {
        isSafe: false,
        displayLabel: label,
        Icon: ExclamationTriangleIcon,
        iconBg: 'bg-danger/10',
        iconColor: 'text-danger',
        cardBg: 'bg-danger/5 border-danger/20',
        textColor: 'text-danger',
        progressColor: 'bg-danger',
        badgeBg: 'bg-danger/10 text-danger border-danger/20',
      };
    }
    return {
      isSafe: null,
      displayLabel: label,
      Icon: QuestionMarkCircleIcon,
      iconBg: 'bg-primary/10',
      iconColor: 'text-primary',
      cardBg: 'bg-surface border-sky-100',
      textColor: 'text-text',
      progressColor: 'bg-primary',
      badgeBg: 'bg-primary/10 text-primary border-primary/20',
    };
  };

  const getRiskConfig = (level: string) => {
    const configs: Record<string, { bg: string; Icon: typeof ShieldCheckIcon }> = {
      low: { bg: 'bg-success/10 border-success/20 text-success', Icon: ShieldCheckIcon },
      medium: { bg: 'bg-warning/10 border-warning/20 text-warning', Icon: ExclamationTriangleIcon },
      high: { bg: 'bg-danger/10 border-danger/20 text-danger', Icon: ExclamationCircleIcon },
    };
    return configs[level] || configs.low;
  };

  const config = getPredictionConfig(result.label);
  const confidence = result.confidence_score * 100;
  const confidenceColor = confidence >= 80 ? 'bg-success' : confidence >= 50 ? 'bg-warning' : 'bg-danger';
  const hasElapsedTime = typeof result.elapsed_time === 'number' && Number.isFinite(result.elapsed_time);
  const hasModelUsed = Boolean(result.model_used);

  return (
    <div className="bg-surface rounded-2xl p-6 md:p-8 shadow-card border border-sky-100">
      { /* Header */ }
      <div className="flex items-center gap-4 mb-6">
        <div className={`w-14 h-14 rounded-xl flex items-center justify-center ${config.iconBg}`}>
          <config.Icon className={`w-8 h-8 ${config.iconColor}`} aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-2xl font-bold text-text">Analysis Result</h2>
          <p className="text-sm text-text-muted mt-0.5">AI-powered detection</p>
        </div>
      </div>

      { /* Prediction + Confidence */ }
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        <div className={`p-5 rounded-xl border ${config.cardBg}`}>
          <p className="text-xs font-semibold text-text-muted uppercase tracking-wide mb-2">Prediction</p>
          <p className={`text-3xl font-bold ${config.textColor}`}>{config.displayLabel}</p>
          <span className={`inline-flex items-center gap-1 mt-2 px-2.5 py-1 rounded-full text-xs font-semibold border ${config.badgeBg}`}>
            <config.Icon className="w-3.5 h-3.5" aria-hidden="true" />
            {config.isSafe === true ? 'Safe' : config.isSafe === false ? 'Threat Detected' : 'Unknown'}
          </span>
        </div>

        <div className="p-5 rounded-xl bg-surface border border-sky-100">
          <p className="text-xs font-semibold text-text-muted uppercase tracking-wide mb-2">Confidence Score</p>
          <p className="text-3xl font-bold text-text mb-3">{confidence.toFixed(1)}%</p>
          <div className="h-2 bg-sky-100 rounded-full overflow-hidden" role="progressbar" aria-valuenow={confidence} aria-valuemin={0} aria-valuemax={100}>
            <div className={`h-full rounded-full transition-all duration-500 ${confidenceColor}`} style={{ width: `${confidence}%` }} />
          </div>
        </div>
      </div>

      { /* Chart */ }
      <div className="mb-6 bg-background rounded-xl border border-sky-100 p-6">
        <h3 className="text-base font-semibold text-text mb-4 flex items-center gap-2">
          <ChartBarIcon className="w-5 h-5 text-primary" aria-hidden="true" />
          Confidence Analysis
        </h3>
        <DoughnutChart confidence={result.confidence_score} label={result.label} />
      </div>

      { /* URL Display */ }
      {type === 'url' && result.url && (
        <div className="mb-6 p-4 bg-gray-50 border border-gray-200 rounded-xl">
          <p className="text-xs font-semibold text-text-muted uppercase tracking-wide mb-2">URL Verified</p>
          <p className="text-sm text-text font-mono break-all">{result.url}</p>
        </div>
      )}

      { /* Model Information */ }
      {(hasModelUsed || hasElapsedTime) && (
        <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-xl">
          <div className={`grid gap-4 ${hasModelUsed && hasElapsedTime ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {hasModelUsed && (
              <div>
                <p className="text-xs font-semibold text-blue-600 uppercase tracking-wide">Model Used</p>
                <p className="text-sm font-semibold text-blue-900 mt-1">
                  {result.model_used === 'PhiUSIILPhishingURL_xgboost' && 'XGBoost'}
                  {result.model_used === 'PhiUSIILPhishingURL_random_forest' && 'Random Forest'}
                  {result.model_used === 'fallback_random_forest' && 'Random Forest (Fallback)'}
                  {result.model_used === 'distilbert' && 'DistilBERT'}
                  {!['PhiUSIILPhishingURL_xgboost', 'PhiUSIILPhishingURL_random_forest', 'fallback_random_forest', 'distilbert'].includes(result.model_used || '') && result.model_used}
                </p>
              </div>
            )}
            {hasElapsedTime && (
              <div>
                <p className="text-xs font-semibold text-blue-600 uppercase tracking-wide">Analysis Time</p>
                <p className="text-sm font-semibold text-blue-900 mt-1">{(result.elapsed_time as number).toFixed(1)}s</p>
              </div>
            )}
          </div>
        </div>
      )}

      { /* Uncertain warning */ }
      {result.is_uncertain && (
        <div className="mb-6 p-4 bg-warning/5 border border-warning/20 rounded-xl flex items-start gap-3" role="alert">
          <ExclamationTriangleIcon className="w-5 h-5 text-warning shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-warning text-sm">Low Confidence</p>
            <p className="text-sm text-text-muted mt-0.5">This prediction has low confidence. Manual review recommended.</p>
          </div>
        </div>
      )}

      { /* Risk Level */ }
      {type === 'url' && result.risk_level && (() => {
        const riskConfig = getRiskConfig(result.risk_level);
        const RiskIcon = riskConfig.Icon;
        return (
          <div className="mb-6">
            <p className="text-xs font-semibold text-text-muted uppercase tracking-wide mb-2">Risk Level</p>
            <span className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-sm font-semibold ${riskConfig.bg}`}>
              <RiskIcon className="w-4 h-4" aria-hidden="true" />
              {result.risk_level.charAt(0).toUpperCase() + result.risk_level.slice(1)} Risk
            </span>
          </div>
        );
      })()}

      { /* Risk Indicators */ }
      {type === 'url' && result.risk_indicators && (
        <div className="mb-6">
          <p className="text-xs font-semibold text-text-muted uppercase tracking-wide mb-2">Risk Indicators</p>
          <div className="p-4 bg-background rounded-xl border border-sky-100">
            <pre className="text-xs text-text overflow-x-auto font-mono">{JSON.stringify(result.risk_indicators, null, 2)}</pre>
          </div>
        </div>
      )}

      { /* Suspicious Keywords */ }
      {type === 'text' && result.suspicious_keywords && result.suspicious_keywords.length > 0 && (
        <div className="mb-6">
          <p className="text-xs font-semibold text-text-muted uppercase tracking-wide mb-2">Suspicious Keywords</p>
          <div className="flex flex-wrap gap-2">
            {result.suspicious_keywords.map((keyword, i) => (
              <span key={i} className="px-3 py-1 bg-danger/10 text-danger rounded-lg text-sm font-medium border border-danger/20">
                {keyword}
              </span>
            ))}
          </div>
        </div>
      )}

      { /* Summary Statistics */ }
      {result.summary_statistics && (
        <div>
          <p className="text-xs font-semibold text-text-muted uppercase tracking-wide mb-2">Summary Statistics</p>
          <div className="p-4 bg-background rounded-xl border border-sky-100">
            <pre className="text-xs text-text overflow-x-auto font-mono">{JSON.stringify(result.summary_statistics, null, 2)}</pre>
          </div>
        </div>
      )}
    </div>
  );
}

export default PredictionResult;
