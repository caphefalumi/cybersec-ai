import type { PredictionRow, Prediction } from "../types";

export function tryParse<T>(str: string): T {
  try {
    return JSON.parse(str) as T;
  } catch {
    throw new Error(`Failed to parse JSON: ${str.slice(0, 100)}`);
  }
}

export function safeTryParse<T>(str: string, fallback: T): T {
  try {
    return JSON.parse(str) as unknown as T;
  } catch {
    return fallback;
  }
}

export function deserializePrediction(row: PredictionRow): Prediction {
  // D1 stores JSON payloads as text; convert to objects so route handlers can
  // read nested fields without repetitive parse guards.
  return {
    ...row,
    result_summary: safeTryParse(row.result_summary, {}),
    metadata: row.metadata ? safeTryParse(row.metadata, null) : null,
  };
}

/**
 * Read a string field from a record, returning null if absent or not a string.
 */
export function readStringField(
  source: Record<string, unknown> | undefined,
  key: string,
): string | null {
  if (!source) return null;
  const value = source[key];
  return typeof value === "string" ? value : null;
}

/**
 * Normalise a string key for deduplication lookups.
 * Trims, lowercases, and returns null for empty strings.
 */
export function normalizeKeyValue(value: string | null): string | null {
  if (!value) return null;
  const normalized = value.trim().toLowerCase();
  return normalized.length > 0 ? normalized : null;
}

/**
 * Check whether a D1 constraint error is a UNIQUE violation.
 */
export function isUniqueConstraintError(error: unknown): boolean {
  if (error instanceof Error) {
    return error.message.includes("SQLITE_CONSTRAINT_UNIQUE");
  }
  return false;
}
