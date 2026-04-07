import type { D1Database } from "@cloudflare/workers-types";

/**
 * Cloudflare Workers environment bindings.
 * These types must match the bindings defined in wrangler.toml.
 */
export interface Env {
  AI: Ai;
  DB: D1Database;
  AVATARS: R2Bucket;
}

// ── Request / Response types ───────────────────────────────────────────────────

export interface PredictionBody {
  id: string;
  timestamp?: string;
  input_type: "csv" | "url" | "text";
  model_used: string;
  result_summary: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  confidence_avg?: number;
  uncertain_count?: number;
}

export interface PredictionRow {
  id: string;
  user_id: string | null;
  timestamp: string;
  input_type: string;
  model_used: string;
  result_summary: string;
  metadata: string | null;
  confidence_avg: number | null;
  uncertain_count: number | null;
  created_at: string;
}

export interface Prediction {
  id: string;
  user_id: string | null;
  timestamp: string;
  input_type: string;
  model_used: string;
  result_summary: Record<string, unknown>;
  metadata: Record<string, unknown> | null;
  confidence_avg: number | null;
  uncertain_count: number | null;
  created_at: string;
}

export interface ExistingLookupRow {
  id: string;
}

// ── Auth types ────────────────────────────────────────────────────────────────

export interface JwtPayload {
  sub: string;
  user_id?: string;
  email?: string;
  name?: string;
  picture?: string;
  exp?: number;
}

// ── Chatbot types ─────────────────────────────────────────────────────────────

export interface ChatMessage {
  role: "user" | "assistant" | "system";
  content: string;
}

export interface ChatRequest {
  message: string;
}

export interface ChatResponse {
  response: string;
  tool_results: ToolResult[];
  sources: string[];
}

export interface ToolResult {
  tool: string;
  result: UrlAnalysisResult | TextAnalysisResult;
}

export interface UrlAnalysisResult {
  url: string;
  is_phishing: boolean;
  risk_level: "low" | "medium" | "high";
  confidence: number;
  analysis: string;
}

export interface TextAnalysisResult {
  text_type: "email" | "sms";
  is_phishing: boolean;
  risk_level: "low" | "medium" | "high";
  confidence: number;
  suspicious_keywords: string[];
  analysis: string;
}

// ── User types ───────────────────────────────────────────────────────────────

export interface UserRow {
  id: string;
  email: string;
  name: string;
  avatar_url: string | null;
  created_at?: string;
}
