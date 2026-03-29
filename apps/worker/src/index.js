/**
 * Cybersecurity AI - Prediction History Worker
 *
 * Cloudflare Worker that handles prediction history CRUD using D1 (SQLite).
 * Endpoints:
 *   GET    /api/predictions          - paginated list with optional filters
 *   GET    /api/predictions/:id      - single record
 *   POST   /api/predictions          - create record
 *   DELETE /api/predictions/:id      - delete record
 *   GET    /health                   - health check
 */

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function error(message, status = 400) {
  return json({ error: message, status_code: status, timestamp: new Date().toISOString() }, status);
}

/** Parse route: returns { route, id } */
function parseRoute(pathname) {
  const base = '/api/predictions';
  if (pathname === base || pathname === base + '/') return { route: 'list', id: null };
  const match = pathname.match(/^\/api\/predictions\/([^/]+)$/);
  if (match) return { route: 'item', id: match[1] };
  return { route: null, id: null };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method.toUpperCase();

    // CORS preflight
    if (method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    // Health check
    if (pathname === '/health') {
      return json({ status: 'healthy', service: 'history-worker', timestamp: new Date().toISOString() });
    }

    const { route, id } = parseRoute(pathname);
    if (!route) return error('Not found', 404);

    try {
      // ── GET /api/predictions ──────────────────────────────────────────────
      if (route === 'list' && method === 'GET') {
        const page = Math.max(1, parseInt(url.searchParams.get('page') || '1'));
        const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit') || '20')));
        const inputType = url.searchParams.get('input_type');
        const startDate = url.searchParams.get('start_date');
        const endDate = url.searchParams.get('end_date');
        const offset = (page - 1) * limit;

        let query = 'SELECT * FROM predictions WHERE 1=1';
        const params = [];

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

        const { results } = await env.DB.prepare(query).bind(...params).all();
        const records = results.map(deserialize);
        return json(records);
      }

      // ── GET /api/predictions/:id ──────────────────────────────────────────
      if (route === 'item' && method === 'GET') {
        const row = await env.DB.prepare(
          'SELECT * FROM predictions WHERE id = ?'
        ).bind(id).first();

        if (!row) return error(`Prediction '${id}' not found`, 404);
        return json(deserialize(row));
      }

      // ── POST /api/predictions ─────────────────────────────────────────────
      if (route === 'list' && method === 'POST') {
        let body;
        try {
          body = await request.json();
        } catch {
          return error('Invalid JSON body');
        }

        const { id, timestamp, input_type, model_used, result_summary, metadata, confidence_avg, uncertain_count } = body;

        if (!id || !input_type || !model_used || !result_summary) {
          return error('Missing required fields: id, input_type, model_used, result_summary');
        }
        if (!['csv', 'url', 'text'].includes(input_type)) {
          return error('input_type must be csv, url, or text');
        }

        const ts = timestamp || new Date().toISOString();

        await env.DB.prepare(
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

        // Keep only latest 100 records
        await env.DB.prepare(
          `DELETE FROM predictions WHERE id NOT IN (
             SELECT id FROM predictions ORDER BY timestamp DESC LIMIT 100
           )`
        ).run();

        const created = await env.DB.prepare(
          'SELECT * FROM predictions WHERE id = ?'
        ).bind(id).first();

        return json(deserialize(created), 201);
      }

      // ── DELETE /api/predictions/:id ───────────────────────────────────────
      if (route === 'item' && method === 'DELETE') {
        const existing = await env.DB.prepare(
          'SELECT id FROM predictions WHERE id = ?'
        ).bind(id).first();

        if (!existing) return error(`Prediction '${id}' not found`, 404);

        await env.DB.prepare('DELETE FROM predictions WHERE id = ?').bind(id).run();
        return new Response(null, { status: 204, headers: CORS_HEADERS });
      }

      return error('Method not allowed', 405);
    } catch (err) {
      console.error('Worker error:', err);
      return error('Internal server error', 500);
    }
  },
};

/** Parse JSON columns back from D1 row */
function deserialize(row) {
  return {
    ...row,
    result_summary: tryParse(row.result_summary),
    metadata: row.metadata ? tryParse(row.metadata) : null,
  };
}

function tryParse(str) {
  try { return JSON.parse(str); } catch { return str; }
}
