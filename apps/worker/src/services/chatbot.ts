import type { UrlAnalysisResult, TextAnalysisResult } from "../types";

const SUSPICIOUS_URL_PATTERNS = [
  /login|verify|secure|account|password|update/i,
  /\d{5,}/,
  /[a-z]{10,}/,
  /http:/,
  /bit\.ly|goo\.gl|tinyurl/i,
];

// Weights are heuristic risk contributions used for quick triage, not a
// calibrated probability model.
const KEYWORD_WEIGHTS: Record<string, number> = {
  urgent: 0.15,
  verify: 0.15,
  suspended: 0.2,
  confirm: 0.1,
  "click here": 0.15,
  password: 0.1,
  bank: 0.1,
  account: 0.1,
  limited: 0.15,
  unauthorized: 0.15,
  breach: 0.2,
  immediately: 0.1,
  "act now": 0.15,
  "free gift": 0.2,
  winner: 0.2,
  lottery: 0.25,
  inheritance: 0.2,
  prince: 0.2,
  bitcoin: 0.15,
};

function extractUrlFeatures(url: string): number[] {
  const urlLower = url.toLowerCase();
  const hasIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(url.split("/")[2] || "") ? 1 : 0;
  const https = url.startsWith("https") ? 1 : 0;
  const length = url.length;
  const domainLength = (url.split("/")[2] || "").length;
  const hasSuspicious = SUSPICIOUS_URL_PATTERNS[0].test(urlLower) ? 1 : 0;
  const hasIpPattern = /\d{3,}/.test(url) ? 1 : 0;

  // The fixed-width feature vector shape is kept for compatibility with
  // existing downstream consumers that expect index-based values.
  return [
    length,
    domainLength,
    hasIp,
    length / 100,
    3,
    1,
    hasSuspicious,
    1,
    0.01,
    length * 0.5,
    0.5,
    length * 0.1,
    0.1,
    2,
    3,
    1,
    5,
    0.01,
    https,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    hasSuspicious,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    hasIpPattern,
  ];
}

function extractTextFeatures(text: string): number[] {
  const upperCount = (text.match(/[A-Z]/g) || []).length;
  const digitCount = (text.match(/\d/g) || []).length;
  const specialCount = (text.match(/[!@#$%^&*]/g) || []).length;
  const hasSuspicious = Object.keys(KEYWORD_WEIGHTS).some((w) => text.toLowerCase().includes(w))
    ? 1
    : 0;

  return [
    text.length,
    text.split(/\s+/).length,
    upperCount / Math.max(text.length, 1),
    digitCount,
    specialCount,
    text.length > 100 ? 1 : 0,
    hasSuspicious,
    0,
    0,
    0,
  ];
}

function riskLevel(confidence: number): "low" | "medium" | "high" {
  // Thresholds align with UI buckets to keep wording consistent across routes.
  if (confidence > 0.8) return "high";
  if (confidence > 0.5) return "medium";
  return "low";
}

export function analyzeUrl(url: string): UrlAnalysisResult {
  extractUrlFeatures(url);

  let score = 0;
  for (const pattern of SUSPICIOUS_URL_PATTERNS) {
    if (pattern.test(url)) score += 0.2;
  }

  if (/^\d{1,3}(\.\d{1,3}){3}/.test(url.split("/")[2] || "")) score += 0.3;

  const domain = url.split("/")[2] || "";
  if ((domain.match(/\./g) || []).length > 3) score += 0.2;

  // Score threshold is tuned for conservative warning behavior in chat flows.
  const isPhishing = score > 0.3;
  const confidence = Math.min(0.95, Math.max(0.5, score));

  return {
    url,
    is_phishing: isPhishing,
    risk_level: riskLevel(confidence),
    confidence,
    analysis: `This URL is classified as ${isPhishing ? "Phishing" : "Safe"} with ${(confidence * 100).toFixed(1)}% confidence based on pattern analysis.`,
  };
}

export function analyzeText(text: string, textType: string = "email"): TextAnalysisResult {
  extractTextFeatures(text);
  const textLower = text.toLowerCase();

  const suspiciousKeywords: string[] = [];
  let score = 0;

  for (const [keyword, weight] of Object.entries(KEYWORD_WEIGHTS)) {
    if (textLower.includes(keyword)) {
      score += weight;
      suspiciousKeywords.push(keyword);
    }
  }

  if ((text.match(/!/g) || []).length > 2) score += 0.1;
  if ((text.match(/\?/g) || []).length > 2) score += 0.1;

  const allCapsWords = text.match(/\b[A-Z]{3,}\b/g) || [];
  if (allCapsWords.length > 2) score += 0.1;

  // Text analysis shares the same boundary so URL/text risk labels remain
  // comparable when surfaced in the assistant UI.
  const isPhishing = score > 0.3;
  const confidence = Math.min(0.95, Math.max(0.5, score));

  return {
    text_type: textType as "email" | "sms",
    is_phishing: isPhishing,
    risk_level: riskLevel(confidence),
    confidence,
    suspicious_keywords: suspiciousKeywords.slice(0, 5),
    analysis: `This ${textType} is classified as ${isPhishing ? "Phishing" : "Legitimate"} with ${(confidence * 100).toFixed(1)}% confidence.${suspiciousKeywords.length > 0 ? ` Found suspicious keywords: ${suspiciousKeywords.join(", ")}` : ""}`,
  };
}

export function detectAnalysisIntent(message: string): {
  hasUrl: boolean;
  hasTextAnalysis: boolean;
  isGeneralQuestion: boolean;
  needsAnalysis: boolean;
} {
  const hasUrl = /https?:\/\/[^\s]+/i.test(message);
  const hasTextAnalysisKeywords =
    message.toLowerCase().includes("email") ||
    message.toLowerCase().includes("sms") ||
    message.toLowerCase().includes("message") ||
    message.toLowerCase().includes("check this");
  const isGeneralQuestion =
    message.toLowerCase().includes("how") ||
    message.toLowerCase().includes("what") ||
    message.toLowerCase().includes("tips") ||
    message.toLowerCase().includes("best practice") ||
    message.toLowerCase().includes("identify");
  const needsAnalysis =
    (hasUrl || (hasTextAnalysisKeywords && !isGeneralQuestion)) && message.length > 10;

  return { hasUrl, hasTextAnalysis: hasTextAnalysisKeywords, isGeneralQuestion, needsAnalysis };
}
