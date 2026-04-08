import DoughnutChart from "./charts/DoughnutChart";
import {
  ShieldCheckIcon,
  ExclamationTriangleIcon,
  ExclamationCircleIcon,
  QuestionMarkCircleIcon,
  ChartBarIcon,
} from "@heroicons/react/24/outline";

interface RiskIndicators {
  [key: string]: unknown;
}

interface SummaryStatistics {
  [key: string]: unknown;
}

interface SimilarURLMatch {
  similar_url: string;
  URLSimilarityIndex: number;
}

interface PredictionResultData {
  label: string;
  confidence_score: number;
  is_phishing?: boolean;
  confidence?: number;
  model_type?: string;
  url?: string;
  model_used?: string;
  elapsed_time?: number;
  is_uncertain?: boolean;
  risk_level?: string;
  risk_indicators?: RiskIndicators;
  top_similar_urls?: SimilarURLMatch[];
  suspicious_keywords?: string[];
  summary_statistics?: SummaryStatistics;
}

function parseTopSimilarURLs(value: unknown, preferredScheme: "http" | "https"): SimilarURLMatch[] {
  if (!Array.isArray(value)) return [];

  const withScheme = (url: string): string => {
    if (/^https?:\/\//i.test(url)) return url;
    return `${preferredScheme}://${url}`;
  };

  return value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const row = item as Record<string, unknown>;
      const similarUrl = row.similar_url;
      const usi = row.URLSimilarityIndex;

      if (typeof similarUrl !== "string") return null;
      if (typeof usi !== "number" || !Number.isFinite(usi)) return null;

      return {
        similar_url: withScheme(similarUrl),
        URLSimilarityIndex: usi,
      };
    })
    .filter((item): item is SimilarURLMatch => item !== null);
}

function formatRiskNumber(value: number, decimals: number = 6): string {
  return value.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function formatModelUsedLabel(modelUsed?: string): string {
  if (!modelUsed) return "";

  const modelLabels: Record<string, string> = {
    PhiUSIILPhishingURL_xgboost: "XGBoost",
    xgboost: "XGBoost",
    PhiUSIILPhishingURL_random_forest: "Random Forest",
    random_forest: "Random Forest",
    fallback_random_forest: "Random Forest (Fallback)",
    distilbert: "DistilBERT",
    distilbert_sms: "DistilBERT",
    distilbert_email: "DistilBERT",
    tinybert_sms: "TinyBERT",
    tinybert: "TinyBERT",
    electra_small_discriminator_sms: "ELECTRA Small",
    electra_small_discriminator: "ELECTRA Small",
    tfidf: "TF-IDF",
  };

  return modelLabels[modelUsed] || modelUsed;
}

interface PredictionResultProps {
  result: PredictionResultData;
  type: string;
}

function PredictionResult({ result, type }: PredictionResultProps) {
  if (!result) return null;

  const normalizedLabel =
    typeof result.label === "string" && result.label.length > 0
      ? result.label
      : result.is_phishing === true
        ? "Phishing"
        : result.is_phishing === false
          ? "Legitimate"
          : "Unknown";

  const normalizedConfidenceScore =
    typeof result.confidence_score === "number" && Number.isFinite(result.confidence_score)
      ? result.confidence_score
      : typeof result.confidence === "number" && Number.isFinite(result.confidence)
        ? result.confidence
        : 0;

  const normalizedModelUsed =
    typeof result.model_used === "string" && result.model_used.length > 0
      ? result.model_used
      : result.model_type;

  const getPredictionConfig = (label: string) => {
    if (label === "Safe" || label === "Legitimate") {
      return {
        isSafe: true,
        displayLabel: type === "url" ? "Legitimate" : label,
        Icon: ShieldCheckIcon,
        iconBg: "bg-success/10",
        iconColor: "text-success",
        cardBg: "bg-success/5 border-success/20",
        textColor: "text-success",
        progressColor: "bg-success",
        badgeBg: "bg-success/10 text-success border-success/20",
      };
    }
    if (label === "Phishing" || label === "Fraud") {
      return {
        isSafe: false,
        displayLabel: label,
        Icon: ExclamationTriangleIcon,
        iconBg: "bg-danger/10",
        iconColor: "text-danger",
        cardBg: "bg-danger/5 border-danger/20",
        textColor: "text-danger",
        progressColor: "bg-danger",
        badgeBg: "bg-danger/10 text-danger border-danger/20",
      };
    }
    return {
      isSafe: null,
      displayLabel: label,
      Icon: QuestionMarkCircleIcon,
      iconBg: "bg-primary/10",
      iconColor: "text-primary",
      cardBg: "bg-surface border-sky-100",
      textColor: "text-text",
      progressColor: "bg-primary",
      badgeBg: "bg-primary/10 text-primary border-primary/20",
    };
  };

  const getRiskConfig = (level: string) => {
    const configs: Record<string, { bg: string; Icon: typeof ShieldCheckIcon }> = {
      low: { bg: "bg-success/10 border-success/20 text-success", Icon: ShieldCheckIcon },
      medium: { bg: "bg-warning/10 border-warning/20 text-warning", Icon: ExclamationTriangleIcon },
      high: { bg: "bg-danger/10 border-danger/20 text-danger", Icon: ExclamationCircleIcon },
    };
    return configs[level] || configs.low;
  };

  const config = getPredictionConfig(normalizedLabel);
  const confidence = normalizedConfidenceScore * 100;
  const confidenceColor =
    confidence >= 80 ? "bg-success" : confidence >= 50 ? "bg-warning" : "bg-danger";
  const hasElapsedTime =
    typeof result.elapsed_time === "number" && Number.isFinite(result.elapsed_time);
  const hasModelUsed = Boolean(normalizedModelUsed);
  const riskIndicatorsWithOptionalTop = result.risk_indicators as
    | (RiskIndicators & { top_similar_urls?: unknown })
    | undefined;
  const preferredScheme: "http" | "https" =
    typeof result.url === "string" && result.url.toLowerCase().startsWith("http://")
      ? "http"
      : "https";
  const topSimilarURLs = parseTopSimilarURLs(
    result.top_similar_urls ?? riskIndicatorsWithOptionalTop?.top_similar_urls,
    preferredScheme,
  );
  const urlSimilarityIndex =
    typeof riskIndicatorsWithOptionalTop?.URLSimilarityIndex === "number"
      ? riskIndicatorsWithOptionalTop.URLSimilarityIndex
      : null;
  const isHttpsValue =
    typeof riskIndicatorsWithOptionalTop?.IsHTTPS === "number"
      ? riskIndicatorsWithOptionalTop.IsHTTPS
      : null;
  const urlCharProb =
    typeof riskIndicatorsWithOptionalTop?.URLCharProb === "number"
      ? riskIndicatorsWithOptionalTop.URLCharProb
      : null;
  const charContinuationRate =
    typeof riskIndicatorsWithOptionalTop?.CharContinuationRate === "number"
      ? riskIndicatorsWithOptionalTop.CharContinuationRate
      : null;
  const hasRiskCards = [urlSimilarityIndex, isHttpsValue, urlCharProb, charContinuationRate].some(
    (value) => value !== null,
  );
    const isDistilBertModel =
    typeof normalizedModelUsed === 'string'
    && normalizedModelUsed.toLowerCase().includes('distilbert');

  return (
    <div className="bg-surface rounded-2xl p-6 md:p-8 shadow-card border border-sky-100">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <div className={`w-14 h-14 rounded-xl flex items-center justify-center ${config.iconBg}`}>
          <config.Icon className={`w-8 h-8 ${config.iconColor}`} aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-2xl font-bold text-text">Analysis Result</h2>
          <p className="text-sm text-text-muted mt-0.5">AI-powered detection</p>
        </div>
      </div>

      {/* Prediction + Confidence */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        <div className={`p-5 rounded-xl border ${config.cardBg}`}>
          <p className="text-xs font-semibold text-text-muted uppercase tracking-wide mb-2">
            Prediction
          </p>
          <p className={`text-3xl font-bold ${config.textColor}`}>{config.displayLabel}</p>
          <span
            className={`inline-flex items-center gap-1 mt-2 px-2.5 py-1 rounded-full text-xs font-semibold border ${config.badgeBg}`}
          >
            <config.Icon className="w-3.5 h-3.5" aria-hidden="true" />
            {config.isSafe === true
              ? "Safe"
              : config.isSafe === false
                ? "Threat Detected"
                : "Unknown"}
          </span>
        </div>

        <div className="p-5 rounded-xl bg-surface border border-sky-100">
          <p className="text-xs font-semibold text-text-muted uppercase tracking-wide mb-2">
            Confidence Score
          </p>
          <p className="text-3xl font-bold text-text mb-3">{confidence.toFixed(1)}%</p>
          <div
            className="h-2 bg-sky-100 rounded-full overflow-hidden"
            role="progressbar"
            aria-valuenow={confidence}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className={`h-full rounded-full transition-all duration-500 ${confidenceColor}`}
              style={{ width: `${confidence}%` }}
            />
          </div>
        </div>
      </div>

      {/* Chart */}
      <div className="mb-6 bg-background rounded-xl border border-sky-100 p-6">
        <h3 className="text-base font-semibold text-text mb-4 flex items-center gap-2">
          <ChartBarIcon className="w-5 h-5 text-primary" aria-hidden="true" />
          Confidence Analysis
        </h3>
        <DoughnutChart confidence={normalizedConfidenceScore} label={normalizedLabel} />
      </div>

      {/* URL Display */}
      {type === "url" && result.url && (
        <div className="mb-6 p-4 bg-gray-50 border border-gray-200 rounded-xl">
          <p className="text-xs font-semibold text-text-muted uppercase tracking-wide mb-2">
            URL Verified
          </p>
          <p className="text-sm text-text font-mono break-all">{result.url}</p>
        </div>
      )}

      {type === "url" && topSimilarURLs.length > 0 && (
        <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-xl">
          <p className="text-xs font-semibold text-amber-700 uppercase tracking-wide mb-2">
            Top 5 Similar URLs (USI)
          </p>
          <p className="text-xs text-amber-800 mb-3">
            Similarity candidates are processed and indexed from the Domcop Top 10 Million Websites
            list.
          </p>
          <div className="space-y-2">
            {topSimilarURLs.slice(0, 5).map((item, index) => (
              <div
                key={`${item.similar_url}-${index}`}
                className="grid grid-cols-[2rem,1fr,6.5rem] gap-3 text-xs bg-white border border-amber-100 rounded-lg px-3 py-2"
              >
                <span className="font-semibold text-amber-700">#{index + 1}</span>
                <span className="font-mono text-text break-all">{item.similar_url}</span>
                <span className="font-semibold text-right text-amber-800">
                  {item.URLSimilarityIndex.toFixed(6)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Model Information */}
      {(hasModelUsed || hasElapsedTime) && (
        <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-xl">
          <div
            className={`grid gap-4 ${hasModelUsed && hasElapsedTime ? "grid-cols-2" : "grid-cols-1"}`}
          >
            {hasModelUsed && (
              <div>
                <p className="text-xs font-semibold text-blue-600 uppercase tracking-wide">
                  Model Used
                </p>
                <p className="text-sm font-semibold text-blue-900 mt-1">
                  {formatModelUsedLabel(normalizedModelUsed)}
                </p>
              </div>
            )}
            {hasElapsedTime && (
              <div>
                <p className="text-xs font-semibold text-blue-600 uppercase tracking-wide">
                  Analysis Time
                </p>
                <p className="text-sm font-semibold text-blue-900 mt-1">
                  {(result.elapsed_time as number).toFixed(1)}s
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Uncertain warning */}
      {result.is_uncertain && (
        <div
          className="mb-6 p-4 bg-warning/5 border border-warning/20 rounded-xl flex items-start gap-3"
          role="alert"
        >
          <ExclamationTriangleIcon className="w-5 h-5 text-warning shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-warning text-sm">Low Confidence</p>
            <p className="text-sm text-text-muted mt-0.5">
              This prediction has low confidence. Manual review recommended.
            </p>
          </div>
        </div>
      )}

      {/* Risk Level */}
      {type === "url" &&
        result.risk_level &&
        (() => {
          const riskConfig = getRiskConfig(result.risk_level);
          const RiskIcon = riskConfig.Icon;
          return (
            <div className="mb-6">
              <p className="text-xs font-semibold text-text-muted uppercase tracking-wide mb-2">
                Risk Level
              </p>
              <span
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-sm font-semibold ${riskConfig.bg}`}
              >
                <RiskIcon className="w-4 h-4" aria-hidden="true" />
                {result.risk_level.charAt(0).toUpperCase() + result.risk_level.slice(1)} Risk
              </span>
            </div>
          );
        })()}

      { /* Risk Indicators */ }
      {type === 'url' && result.risk_indicators && isDistilBertModel && (
        <div className="mb-6">
          <p className="text-xs font-semibold text-text-muted uppercase tracking-wide mb-2">
            Risk Indicators
          </p>
          <div className="p-4 bg-linear-to-br from-cyan-50 to-blue-50 rounded-xl border border-cyan-100">
            <p className="text-xs text-slate-700 mb-4 leading-relaxed">
              Indicator methodology follows the URL feature-engineering framework described by
              Prasad and Chandra (2024, January) (https://doi.org/10.1016/j.cose.2023.103545).
            </p>

            {hasRiskCards ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {urlSimilarityIndex !== null && (
                  <div className="rounded-lg border border-cyan-200 bg-white/80 p-3">
                    <p className="text-[11px] uppercase tracking-wide text-cyan-700 font-semibold">
                      URL Similarity Index
                    </p>
                    <p className="text-xl font-bold text-slate-900 mt-1">
                      {formatRiskNumber(urlSimilarityIndex, 4)}
                    </p>
                    <div className="mt-2 h-1.5 w-full rounded-full bg-cyan-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-cyan-500"
                        style={{ width: `${Math.max(0, Math.min(100, urlSimilarityIndex))}%` }}
                      />
                    </div>
                  </div>
                )}

                {isHttpsValue !== null && (
                  <div className="rounded-lg border border-emerald-200 bg-white/80 p-3">
                    <p className="text-[11px] uppercase tracking-wide text-emerald-700 font-semibold">
                      HTTPS Signal
                    </p>
                    <p className="text-xl font-bold text-slate-900 mt-1">
                      {isHttpsValue >= 1 ? "Secure (HTTPS)" : "Not HTTPS"}
                    </p>
                    <p className="text-xs text-slate-600 mt-1">
                      Numeric value: {isHttpsValue.toFixed(0)}
                    </p>
                  </div>
                )}

                {urlCharProb !== null && (
                  <div className="rounded-lg border border-indigo-200 bg-white/80 p-3">
                    <p className="text-[11px] uppercase tracking-wide text-indigo-700 font-semibold">
                      URL Character Probability
                    </p>
                    <p className="text-xl font-bold text-slate-900 mt-1">
                      {formatRiskNumber(urlCharProb)}
                    </p>
                    <p className="text-xs text-slate-600 mt-1">
                      Character-distribution likelihood score
                    </p>
                  </div>
                )}

                {charContinuationRate !== null && (
                  <div className="rounded-lg border border-fuchsia-200 bg-white/80 p-3">
                    <p className="text-[11px] uppercase tracking-wide text-fuchsia-700 font-semibold">
                      Char Continuation Rate
                    </p>
                    <p className="text-xl font-bold text-slate-900 mt-1">
                      {formatRiskNumber(charContinuationRate)}
                    </p>
                    <p className="text-xs text-slate-600 mt-1">
                      Longest alpha, digit, and symbol sequence density
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-lg border border-slate-200 bg-white/80 p-3 text-sm text-slate-700">
                No structured risk indicators were returned for this prediction.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Suspicious Keywords */}
      {type === "text" && result.suspicious_keywords && result.suspicious_keywords.length > 0 && (
        <div className="mb-6">
          <p className="text-xs font-semibold text-text-muted uppercase tracking-wide mb-2">
            Suspicious Keywords
          </p>
          <div className="flex flex-wrap gap-2">
            {result.suspicious_keywords.map((keyword, i) => (
              <span
                key={i}
                className="px-3 py-1 bg-danger/10 text-danger rounded-lg text-sm font-medium border border-danger/20"
              >
                {keyword}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Summary Statistics */}
      {result.summary_statistics && (
        <div>
          <p className="text-xs font-semibold text-text-muted uppercase tracking-wide mb-2">
            Summary Statistics
          </p>
          <div className="p-4 bg-background rounded-xl border border-sky-100">
            <pre className="text-xs text-text overflow-x-auto font-mono">
              {JSON.stringify(result.summary_statistics, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

export default PredictionResult;
