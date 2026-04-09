interface ChatAnalysisResultProps {
  toolResults: {
    tool: string;
    result: {
      url?: string;
      text_type?: string;
      is_phishing?: boolean;
      risk_level?: string;
      confidence?: number;
      analysis?: string;
      suspicious_keywords?: string[];
    };
  }[];
}

const getRiskColor = (risk: string | undefined): string => {
  if (!risk) return "bg-gray-100 text-gray-700";
  const lowerRisk = risk.toLowerCase();
  if (lowerRisk.includes("high") || lowerRisk.includes("critical") || lowerRisk === "danger") {
    return "bg-red-100 text-red-800";
  }
  if (lowerRisk.includes("medium") || lowerRisk === "warning") {
    return "bg-amber-100 text-amber-800";
  }
  if (lowerRisk.includes("low") || lowerRisk === "safe") {
    return "bg-green-100 text-green-800";
  }
  return "bg-gray-100 text-gray-700";
};

const getConfidenceColor = (confidence: number | undefined): string => {
  if (confidence === undefined) return "text-gray-600";
  const normalized = confidence > 1 ? confidence / 100 : confidence;
  if (normalized >= 0.8) return "text-red-600";
  if (normalized >= 0.5) return "text-amber-600";
  return "text-green-600";
};

const toPercent = (confidence: number | undefined): number | null => {
  if (confidence === undefined || Number.isNaN(confidence)) return null;
  const normalized = confidence > 1 ? confidence / 100 : confidence;
  return Math.round(Math.min(Math.max(normalized, 0), 1) * 100);
};

export default function ChatAnalysisResult({ toolResults }: ChatAnalysisResultProps) {
  if (!Array.isArray(toolResults) || toolResults.length === 0) {
    return null;
  }

  return (
    <div className="mb-4 space-y-3">
      {toolResults.map((item, idx) => {
        const { tool, result } = item;
        const {
          url,
          text_type: textType,
          is_phishing: isPhishing,
          risk_level: riskLevel,
          confidence,
          analysis,
          suspicious_keywords: suspiciousKeywords,
        } = result;
        const confidencePercent = toPercent(confidence);

        return (
          <div
            key={`${tool}-${idx}`}
            className="bg-white border border-gray-200 rounded-lg shadow-sm overflow-hidden"
          >
            <div className="bg-gray-50 px-4 py-2 border-b border-gray-200">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-blue-500" />
                <span className="text-xs font-medium text-gray-600 uppercase tracking-wide">
                  {tool} Analysis
                </span>
              </div>
            </div>

            <div className="p-4 space-y-3">
              {url && (
                <div className="space-y-1">
                  <span className="text-xs font-semibold text-gray-500 uppercase">URL</span>
                  <p className="text-sm text-blue-600 break-all font-mono bg-blue-50 px-2 py-1 rounded">
                    {url}
                  </p>
                </div>
              )}

              {textType && (
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-gray-500 uppercase">Type</span>
                  <span className="text-sm font-medium text-gray-800">{textType}</span>
                </div>
              )}

              {isPhishing !== undefined && (
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-gray-500 uppercase">Verdict</span>
                  <span
                    className={`px-2 py-0.5 rounded text-xs font-semibold ${
                      isPhishing ? "bg-red-100 text-red-800" : "bg-green-100 text-green-800"
                    }`}
                  >
                    {isPhishing ? "PHISHING" : "SAFE"}
                  </span>
                </div>
              )}

              {riskLevel && (
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-gray-500 uppercase">Risk Level</span>
                  <span
                    className={`px-2 py-0.5 rounded text-xs font-semibold ${getRiskColor(riskLevel)}`}
                  >
                    {riskLevel.toUpperCase()}
                  </span>
                </div>
              )}

              {confidencePercent !== null && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-gray-500 uppercase">
                      Confidence
                    </span>
                    <span className={`text-sm font-bold ${getConfidenceColor(confidence)}`}>
                      {confidencePercent}%
                    </span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-1.5">
                    <div
                      className={`h-1.5 rounded-full transition-all ${
                        confidencePercent >= 80
                          ? "bg-red-500"
                          : confidencePercent >= 50
                            ? "bg-amber-500"
                            : "bg-green-500"
                      }`}
                      style={{ width: `${confidencePercent}%` }}
                    />
                  </div>
                </div>
              )}

              {analysis && (
                <div className="space-y-1">
                  <span className="text-xs font-semibold text-gray-500 uppercase">Analysis</span>
                  <p className="text-sm text-gray-700 leading-relaxed">{analysis}</p>
                </div>
              )}

              {suspiciousKeywords && suspiciousKeywords.length > 0 && (
                <div className="space-y-2">
                  <span className="text-xs font-semibold text-gray-500 uppercase">
                    Suspicious Keywords ({suspiciousKeywords.length})
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {suspiciousKeywords.map((keyword, keywordIndex) => (
                      <span
                        key={`${keyword}-${keywordIndex}`}
                        className="px-2 py-0.5 bg-amber-50 text-amber-800 text-xs font-medium rounded border border-amber-200"
                      >
                        {keyword}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
