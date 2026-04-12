import { Hono } from "hono";
import { verifyAuth } from "../middleware/auth";
import {
  readStringField,
  normalizeKeyValue,
  isUniqueConstraintError,
  deserializePrediction,
} from "../utils";
import { MAX_PREDICTIONS, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from "../config";
import type { Env, PredictionBody, PredictionRow, ExistingLookupRow } from "../types";

const predictions = new Hono<{ Bindings: Env }>();

predictions.get("/", async (c) => {
  const page = Math.max(1, parseInt(c.req.query("page") || "1"));
  const limit = Math.min(
    MAX_PAGE_SIZE,
    Math.max(1, parseInt(c.req.query("limit") || String(DEFAULT_PAGE_SIZE))),
  );
  const inputType = c.req.query("input_type");
  const startDate = c.req.query("start_date");
  const endDate = c.req.query("end_date");
  const offset = (page - 1) * limit;

  // Auth is optional for listing: unauthenticated callers receive no rows,
  // authenticated callers receive only their own records.
  let user_id: string | null = null;
  const authHeader = c.req.header("authorization") || "";
  if (authHeader.startsWith("Bearer ")) {
    try {
      const verified = await verifyAuth(authHeader);
      user_id = verified?.userId ?? null;
    } catch {}
  }

  let query = "SELECT * FROM predictions WHERE 1=1";
  const params: (string | number)[] = [];

  if (user_id) {
    query += " AND user_id = ?";
    params.push(user_id);
  }
  if (inputType) {
    query += " AND input_type = ?";
    params.push(inputType);
  }
  if (startDate) {
    query += " AND timestamp >= ?";
    params.push(startDate);
  }
  if (endDate) {
    query += " AND timestamp <= ?";
    params.push(endDate);
  }

  query += " ORDER BY timestamp DESC LIMIT ? OFFSET ?";
  params.push(limit, offset);

  const { results } = await c.env.DB.prepare(query)
    .bind(...params)
    .all();
  const records = (results as unknown as PredictionRow[]).map(deserializePrediction);

  return c.json(records);
});

predictions.get("/:id", async (c) => {
  const id = c.req.param("id");

  let user_id: string | null = null;
  const authHeader = c.req.header("authorization") || "";
  if (authHeader.startsWith("Bearer ")) {
    try {
      const verified = await verifyAuth(authHeader);
      user_id = verified?.userId ?? null;
    } catch {}
  }

  const row = await c.env.DB.prepare("SELECT * FROM predictions WHERE id = ?")
    .bind(id)
    .first<PredictionRow | null>();

  if (!row) {
    return c.json({ error: `Prediction '${id}' not found`, status_code: 404 }, 404);
  }

  if (user_id && row.user_id !== user_id) {
    return c.json({ error: "Not authorized", status_code: 403 }, 403);
  }

  return c.json(deserializePrediction(row));
});

predictions.post("/", async (c) => {
  const authHeader = c.req.header("authorization") || "";
  const verified = await verifyAuth(authHeader);
  if (!verified) {
    return c.json({ error: "Missing authorization", status_code: 401 }, 401);
  }
  const { userId } = verified;

  let body: PredictionBody;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON body", status_code: 400 }, 400);
  }

  const {
    id,
    timestamp,
    input_type,
    model_used,
    result_summary,
    metadata,
    confidence_avg,
    uncertain_count,
  } = body;

  if (!id || !input_type || !model_used || !result_summary) {
    return c.json(
      {
        error: "Missing required fields: id, input_type, model_used, result_summary",
        status_code: 400,
      },
      400,
    );
  }

  if (!["csv", "url", "text"].includes(input_type)) {
    return c.json({ error: "input_type must be csv, url, or text", status_code: 400 }, 400);
  }

  const ts = timestamp || new Date().toISOString();

  const urlKey =
    input_type === "url"
      ? normalizeKeyValue(
          readStringField(result_summary, "url") ?? readStringField(metadata, "url"),
        )
      : null;
  const textKey =
    input_type === "text"
      ? normalizeKeyValue(
          readStringField(result_summary, "text") ??
            readStringField(result_summary, "text_preview") ??
            readStringField(metadata, "text") ??
            readStringField(metadata, "text_preview"),
        )
      : null;

  const findExisting = async (): Promise<PredictionRow | null> => {
    let existing: ExistingLookupRow | null = null;
    if (input_type === "url" && urlKey) {
      // Check both result_summary and metadata because older writers stored
      // canonical URL in different JSON fields.
      existing = await c.env.DB.prepare(
        `SELECT id FROM predictions WHERE user_id = ? AND input_type = 'url'
         AND LOWER(COALESCE(json_extract(result_summary, '$.url'), json_extract(metadata, '$.url'), '')) = ?
         ORDER BY timestamp DESC LIMIT 1`,
      )
        .bind(userId, urlKey)
        .first<ExistingLookupRow | null>();
    } else if (input_type === "text" && textKey) {
      existing = await c.env.DB.prepare(
        `SELECT id FROM predictions WHERE user_id = ? AND input_type = 'text'
         AND LOWER(COALESCE(
           json_extract(result_summary, '$.text'), json_extract(result_summary, '$.text_preview'),
           json_extract(metadata, '$.text'), json_extract(metadata, '$.text_preview'), ''
         )) = ?
         ORDER BY timestamp DESC LIMIT 1`,
      )
        .bind(userId, textKey)
        .first<ExistingLookupRow | null>();
    }
    if (existing) {
      return c.env.DB.prepare("SELECT * FROM predictions WHERE id = ?")
        .bind(existing.id)
        .first<PredictionRow | null>();
    }
    return null;
  };

  const existingRow = await findExisting();
  if (existingRow) {
    return c.json(deserializePrediction(existingRow), 200);
  }

  try {
    await c.env.DB.prepare(
      `INSERT INTO predictions (id, user_id, timestamp, input_type, model_used, result_summary, metadata, confidence_avg, uncertain_count)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        userId,
        ts,
        input_type,
        model_used,
        JSON.stringify(result_summary),
        metadata ? JSON.stringify(metadata) : null,
        confidence_avg ?? null,
        uncertain_count ?? null,
      )
      .run();
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      // Handle concurrent inserts for the same normalized key by returning the
      // winner row instead of surfacing a duplicate-key error to clients.
      const dup = await findExisting();
      if (dup) return c.json(deserializePrediction(dup), 200);
    }
    throw error;
  }

  // Retention policy is global per table and keeps newest records to cap D1
  // growth without requiring scheduled cleanup.
  await c.env.DB.prepare(
    `DELETE FROM predictions WHERE id NOT IN (
       SELECT id FROM predictions ORDER BY timestamp DESC LIMIT ?
     )`,
  )
    .bind(MAX_PREDICTIONS)
    .run();

  const created = await c.env.DB.prepare("SELECT * FROM predictions WHERE id = ?")
    .bind(id)
    .first<PredictionRow | null>();

  if (!created) {
    return c.json({ error: "Failed to create prediction", status_code: 500 }, 500);
  }

  return c.json(deserializePrediction(created), 201);
});

predictions.delete("/:id", async (c) => {
  const id = c.req.param("id");

  const authHeader = c.req.header("authorization") || "";
  const verified = await verifyAuth(authHeader);
  if (!verified) {
    return c.json({ error: "Missing authorization", status_code: 401 }, 401);
  }
  const { userId } = verified;

  const existing = await c.env.DB.prepare("SELECT id, user_id FROM predictions WHERE id = ?")
    .bind(id)
    .first<{ id: string; user_id: string | null } | null>();

  if (!existing) {
    return c.json({ error: `Prediction '${id}' not found`, status_code: 404 }, 404);
  }

  if (existing.user_id !== userId) {
    return c.json({ error: "Not authorized", status_code: 403 }, 403);
  }

  await c.env.DB.prepare("DELETE FROM predictions WHERE id = ?").bind(id).run();

  return new Response(null, { status: 204 });
});

predictions.delete("/", async (c) => {
  const authHeader = c.req.header("authorization") || "";
  const verified = await verifyAuth(authHeader);
  if (!verified) {
    return c.json({ error: "Missing authorization", status_code: 401 }, 401);
  }
  const { userId } = verified;

  const result = await c.env.DB.prepare("DELETE FROM predictions WHERE user_id = ?")
    .bind(userId)
    .run();

  return c.json({ success: true, deleted: result.meta?.changes ?? 0 });
});

export default predictions;
