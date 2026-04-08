/**
 * Application constants and configuration.
 * Centralises values that were previously scattered through the monolithic index.ts.
 */

// ── File upload ───────────────────────────────────────────────────────────────

export const ALLOWED_AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;

export const MAX_AVATAR_SIZE = 2 * 1024 * 1024; // 2 MB

// ── Predictions ───────────────────────────────────────────────────────────────

export const MAX_PREDICTIONS = 100;
export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

// ── Auth ─────────────────────────────────────────────────────────────────────

export const JWT_SECRET = "cybersec-super-secret-key-2026";
export const JWT_EXPIRY_SECONDS = 2 * 24 * 60 * 60; // 2 days

// ── AI Chatbot ───────────────────────────────────────────────────────────────

export const CYBERSECURITY_SYSTEM_PROMPT = `You are a cybersecurity expert helping users identify phishing, fraud, and security threats.

When analyzing URLs or text content, you must respond with ONLY a JSON object in this exact format:

For URL analysis:
{
  "tool_results": [{
    "tool": "analyze_url",
    "result": {
      "url": "the URL",
      "is_phishing": true/false,
      "risk_level": "low/medium/high",
      "confidence": 0.0-1.0,
      "analysis": "Brief explanation of why this URL is suspicious or safe"
    }
  }],
  "response": "User-friendly explanation with security recommendations"
}

For text/email/SMS analysis:
{
  "tool_results": [{
    "tool": "analyze_text",
    "result": {
      "text_type": "email/sms",
      "is_phishing": true/false,
      "risk_level": "low/medium/high",
      "confidence": 0.0-1.0,
      "suspicious_keywords": ["keyword1", "keyword2"],
      "analysis": "Brief explanation of findings"
    }
  }],
  "response": "User-friendly explanation with security recommendations"
}

For general questions, provide clear, actionable guidance using bullet points or tables.

Analysis criteria:
- URLs: Check for IP addresses, suspicious keywords (login, verify, secure), URL shorteners, misspellings, excessive subdomains
- Text: Look for urgency tactics, requests for credentials, suspicious links, poor grammar, generic greetings, too-good-to-be-true offers
- Risk levels: low (0-0.4), medium (0.4-0.7), high (0.7-1.0)

Keep responses concise and practical. Do not use any icons or emojis in your responses.`;

export const AI_MODEL = "@cf/nvidia/nemotron-3-120b-a12b";
