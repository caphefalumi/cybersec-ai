import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { D1Database } from '@cloudflare/workers-types';

type Env = {
  DB: D1Database;
};

type PredictionBody = {
  id: string;
  timestamp?: string;
  input_type: 'csv' | 'url' | 'text';
  model_used: string;
  result_summary: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  confidence_avg?: number;
  uncertain_count?: number;
};

type PredictionRow = {
  id: string;
  timestamp: string;
  input_type: string;
  model_used: string;
  result_summary: string;
  metadata: string | null;
  confidence_avg: number | null;
  uncertain_count: number | null;
  created_at: string;
};

const app = new Hono<{ Bindings: Env }>();

app.use('*', cors({
  origin: '*',
  allowMethods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type'],
}));

app.options('*', (c) => {
  return new Response(null, { status: 204 });
});

app.get('/health', (c) => {
  return c.json({
    status: 'healthy',
    service: 'history-worker',
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/predictions', async (c) => {
  const page = Math.max(1, parseInt(c.req.query('page') || '1'));
  const limit = Math.min(100, Math.max(1, parseInt(c.req.query('limit') || '20')));
  const inputType = c.req.query('input_type');
  const startDate = c.req.query('start_date');
  const endDate = c.req.query('end_date');
  const offset = (page - 1) * limit;

  let query = 'SELECT * FROM predictions WHERE 1=1';
  const params: (string | number)[] = [];

  if (inputType) {
    query += ' AND input_type = ?';
    params.push(inputType);
  }
  if (startDate) {
    query += ' AND timestamp >= ?';
    params.push(startDate);
  }
  if (endDate) {
    query += ' AND timestamp <= ?';
    params.push(endDate);
  }

  query += ' ORDER BY timestamp DESC LIMIT ? OFFSET ?';
  params.push(limit, offset);

  const { results } = await c.env.DB.prepare(query).bind(...params).all();
  const records = (results as PredictionRow[]).map(deserialize);

  return c.json(records);
});

app.get('/api/predictions/:id', async (c) => {
  const id = c.req.param('id');

  const row = await c.env.DB.prepare(
    'SELECT * FROM predictions WHERE id = ?'
  ).bind(id).first() as PredictionRow | null;

  if (!row) {
    return c.json({ error: `Prediction '${id}' not found`, status_code: 404 }, 404);
  }

  return c.json(deserialize(row));
});

app.post('/api/predictions', async (c) => {
  let body: PredictionBody;

  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body', status_code: 400 }, 400);
  }

  const { id, timestamp, input_type, model_used, result_summary, metadata, confidence_avg, uncertain_count } = body;

  if (!id || !input_type || !model_used || !result_summary) {
    return c.json({
      error: 'Missing required fields: id, input_type, model_used, result_summary',
      status_code: 400
    }, 400);
  }

  if (!['csv', 'url', 'text'].includes(input_type)) {
    return c.json({ error: 'input_type must be csv, url, or text', status_code: 400 }, 400);
  }

  const ts = timestamp || new Date().toISOString();

  await c.env.DB.prepare(
    `INSERT INTO predictions (id, timestamp, input_type, model_used, result_summary, metadata, confidence_avg, uncertain_count)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    id,
    ts,
    input_type,
    model_used,
    JSON.stringify(result_summary),
    metadata ? JSON.stringify(metadata) : null,
    confidence_avg ?? null,
    uncertain_count ?? null
  ).run();

  await c.env.DB.prepare(
    `DELETE FROM predictions WHERE id NOT IN (
       SELECT id FROM predictions ORDER BY timestamp DESC LIMIT 100
     )`
  ).run();

  const created = await c.env.DB.prepare(
    'SELECT * FROM predictions WHERE id = ?'
  ).bind(id).first() as PredictionRow | null;

  if (!created) {
    return c.json({ error: 'Failed to create prediction', status_code: 500 }, 500);
  }

  return c.json(deserialize(created), 201);
});

app.delete('/api/predictions/:id', async (c) => {
  const id = c.req.param('id');

  const existing = await c.env.DB.prepare(
    'SELECT id FROM predictions WHERE id = ?'
  ).bind(id).first();

  if (!existing) {
    return c.json({ error: `Prediction '${id}' not found`, status_code: 404 }, 404);
  }

  await c.env.DB.prepare('DELETE FROM predictions WHERE id = ?').bind(id).run();

  return new Response(null, { status: 204 });
});

function deserialize(row: PredictionRow) {
  return {
    ...row,
    result_summary: tryParse(row.result_summary),
    metadata: row.metadata ? tryParse(row.metadata) : null,
  };
}

function tryParse(str: string) {
  try {
    return JSON.parse(str);
  } catch {
    return str;
  }
}

export default app;
