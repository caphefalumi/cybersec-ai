import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { D1Database } from '@cloudflare/workers-types';
import { createWorkersAI } from 'workers-ai-provider';
import { generateText, streamText, tool } from 'ai';

type Env = {
  AI: Fetcher;
  DB: D1Database;
  AVATARS: R2Bucket;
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
  user_id: string | null;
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
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization'],
  exposeHeaders: ['Content-Length'],
  maxAge: 86400,
}));

app.options('*', (c) => {
  return new Response(null, { status: 204 });
});

app.get('/health', (c) => {
  return c.json({
    status: 'healthy',
    service: 'cybersecurity-worker',
    version: '2.0.0',
    timestamp: new Date().toISOString(),
  });
});

// ── Constants ───────────────────────────────────────────────────────────────────────

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_SIZE = 2 * 1024 * 1024;
const MAX_PREDICTIONS = 100;
const JWT_SECRET = 'cybersec-super-secret-key-2026';

import { sign, verify } from 'hono/jwt';

// ── Auth Endpoints ─────────────────────────────────────────────────────────────

app.post('/api/auth/google', async (c) => {
  try {
    const { token } = await c.req.json();
    if (!token) return c.json({ error: 'Missing token' }, 400);

    const payloadBase64 = token.split('.')[1];
    // atob() is Latin-1 only; decode as UTF-8 to handle Vietnamese and other multi-byte chars
    const base64 = payloadBase64.replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const payload = JSON.parse(new TextDecoder('utf-8').decode(bytes));
    
    const userId = payload.sub;
    const email = payload.email;
    const name = payload.name;
    const googlePicture = payload.picture; // original Google CDN URL
    
    if (!userId || !email) {
      return c.json({ error: 'Invalid token payload' }, 400);
    }

    // Helper: upload a URL to R2, returns the /api/profile/avatar/ path
    const uploadToR2 = async (srcUrl: string): Promise<string | null> => {
      try {
        const picRes = await fetch(srcUrl);
        if (!picRes.ok) return null;
        const picData = await picRes.arrayBuffer();
        const contentType = picRes.headers.get('content-type') || 'image/jpeg';
        const ext = contentType.split('/')[1]?.split(';')[0] || 'jpg';
        const fileName = `avatar-${userId}-${Date.now()}.${ext}`;
        const key = `avatars/${fileName}`;
        await c.env.AVATARS.put(key, picData, {
          httpMetadata: { contentType },
          customMetadata: { userId }
        });
        return `/api/profile/avatar/${fileName}`;
      } catch (e) {
        console.error('Avatar upload failed', e);
        return null;
      }
    };
    
    let user: any = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(userId).first();
    let avatarUrl: string = '';
    
    if (!user) {
      // New user — upload Google picture to R2
      avatarUrl = (googlePicture ? await uploadToR2(googlePicture) : null) ?? googlePicture ?? '';
      await c.env.DB.prepare(
        `INSERT INTO users (id, email, name, avatar_url) VALUES (?, ?, ?, ?)`
      ).bind(userId, email, name, avatarUrl).run();
      user = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(userId).first();
    } else {
      // Existing user — always use DB avatar_url
      avatarUrl = (user as any).avatar_url || '';
      // Migrate: if it's still a Google URL, upload to R2 and update DB
      if (avatarUrl && !avatarUrl.startsWith('/api/')) {
        const r2Url = await uploadToR2(avatarUrl);
        if (r2Url) {
          avatarUrl = r2Url;
          await c.env.DB.prepare('UPDATE users SET avatar_url = ? WHERE id = ?')
            .bind(avatarUrl, userId).run();
          user = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(userId).first();
        }
      }
    }
    
    const exp = Math.floor(Date.now() / 1000) + 2 * 24 * 60 * 60; // 2 days
    const systemToken = await sign({
      sub: userId,
      user_id: userId,
      email,
      name,
      picture: avatarUrl, // always /api/profile/avatar/... path
      exp
    }, JWT_SECRET, 'HS256');
    
    return c.json({ success: true, user, token: systemToken });
  } catch (error: any) {
    return c.json({ error: error.message }, 500);

  }
});

// ── Profile Picture Endpoints ─────────────────────────────────────────────────────

app.post('/api/profile/avatar', async (c) => {
  try {
    const authHeader = c.req.header('authorization') || '';
    
    if (!authHeader.startsWith('Bearer ')) {
      return c.json({ error: 'Missing or invalid authorization header' }, 401);
    }
    
    const token = authHeader.substring(7);
    let userId: string;
    try {
      const payload = await verify(token, JWT_SECRET, 'HS256');
      userId = (payload.sub || payload.user_id || 'anonymous') as string;
    } catch {
      return c.json({ error: 'Invalid or expired token' }, 401);
    }
    
    // Parse multipart/form-data sent by the frontend
    const formData = await c.req.formData();
    const file = formData.get('avatar') as File | null;

    if (!file) {
      return c.json({ error: 'No avatar file provided (expected field name: avatar)' }, 400);
    }

    if (file.size > MAX_SIZE) {
      return c.json({ error: 'File too large. Maximum size is 2MB' }, 400);
    }

    const mimeType = file.type.split(';')[0].trim().toLowerCase();

    if (!ALLOWED_TYPES.includes(mimeType)) {
      return c.json({ error: `Invalid file type: ${mimeType}. Allowed: JPEG, PNG, WebP, GIF` }, 400);
    }
    
    const ext = mimeType.split('/')[1] || 'png';
    const fileName = `avatar-${userId}-${Date.now()}.${ext}`;
    const key = `avatars/${fileName}`;
    
    const body = await file.arrayBuffer();

    await c.env.AVATARS.put(key, body, {
      httpMetadata: {
        contentType: mimeType,
      },
      customMetadata: {
        userId,
        uploadedAt: new Date().toISOString(),
      }
    });

    // Update avatar_url in users table
    try {
      await c.env.DB.prepare('UPDATE users SET avatar_url = ? WHERE id = ?')
        .bind(`/api/profile/avatar/${fileName}`, userId)
        .run();
    } catch (e) {
      console.error('Failed to update avatar_url in DB:', e);
    }
    
    const avatarUrl = `/api/profile/avatar/${fileName}`;
    
    return c.json({
      success: true,
      avatarUrl,
      key,
    }, 201);
    
  } catch (error: any) {
    console.error('Avatar upload error:', error);
    return c.json({ error: error.message }, 500);
  }
});

app.get('/api/profile/avatar/:filename', async (c) => {
  try {
    const filename = c.req.param('filename');
    const key = `avatars/${filename}`;
    
    const object = await c.env.AVATARS.get(key);
    
    if (!object) {
      return c.json({ error: 'Avatar not found' }, 404);
    }
    
    const headers = new Headers();
    headers.set('Content-Type', object.httpMetadata?.contentType || 'image/jpeg');
    headers.set('Cache-Control', 'public, max-age=31536000');
    headers.set('ETag', object.etag || '');
    
    return new Response(object.body, { headers });
    
  } catch (error: any) {
    console.error('Avatar fetch error:', error);
    return c.json({ error: error.message }, 500);
  }
});

app.delete('/api/profile/avatar', async (c) => {
  try {
    const authHeader = c.req.header('authorization') || '';
    
    if (!authHeader.startsWith('Bearer ')) {
      return c.json({ error: 'Missing or invalid authorization header' }, 401);
    }
    
    const token = authHeader.substring(7);
    let userId: string;
    try {
      const payload = await verify(token, JWT_SECRET, 'HS256');
      userId = (payload.sub || payload.user_id || 'anonymous') as string;
    } catch {
      return c.json({ error: 'Invalid or expired token' }, 401);
    }
    
    const prefix = `avatars/avatar-${userId}-`;
    const objects = await c.env.AVATARS.list({ prefix });
    
    for (const obj of objects.objects) {
      await c.env.AVATARS.delete(obj.key);
    }
    
    return c.json({ success: true, deleted: objects.objects.length });
    
  } catch (error: any) {
    console.error('Avatar delete error:', error);
    return c.json({ error: error.message }, 500);
  }
});

app.get('/api/predictions', async (c) => {
  const page = Math.max(1, parseInt(c.req.query('page') || '1'));
  const limit = Math.min(100, Math.max(1, parseInt(c.req.query('limit') || '20')));
  const inputType = c.req.query('input_type');
  const startDate = c.req.query('start_date');
  const endDate = c.req.query('end_date');
  const offset = (page - 1) * limit;

  // Auth: get user_id from JWT
  let user_id: string | null = null;
  const authHeader = c.req.header('authorization') || '';
  if (authHeader.startsWith('Bearer ')) {
    try {
      const payload = await verify(authHeader.substring(7), JWT_SECRET, 'HS256');
      user_id = (payload.sub || payload.user_id) as string | null;
    } catch {}
  }

  let query = 'SELECT * FROM predictions WHERE 1=1';
  const params: (string | number)[] = [];

  if (user_id) {
    query += ' AND user_id = ?';
    params.push(user_id);
  }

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

  const authHeader = c.req.header('authorization') || '';
  let user_id: string | null = null;
  if (authHeader.startsWith('Bearer ')) {
    try {
      const payload = await verify(authHeader.substring(7), JWT_SECRET, 'HS256');
      user_id = (payload.sub || payload.user_id) as string | null;
    } catch {}
  }

  const row = await c.env.DB.prepare(
    'SELECT * FROM predictions WHERE id = ?'
  ).bind(id).first() as PredictionRow | null;

  if (!row) {
    return c.json({ error: `Prediction '${id}' not found`, status_code: 404 }, 404);
  }

  if (user_id && row.user_id !== user_id) {
    return c.json({ error: 'Not authorized', status_code: 403 }, 403);
  }

  return c.json(deserialize(row));
});

app.post('/api/predictions', async (c) => {
  const authHeader = c.req.header('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    return c.json({ error: 'Missing authorization', status_code: 401 }, 401);
  }

  let user_id: string;
  try {
    const payload = await verify(authHeader.substring(7), JWT_SECRET, 'HS256');
    user_id = (payload.sub || payload.user_id) as string;
  } catch {
    return c.json({ error: 'Invalid or expired token', status_code: 401 }, 401);
  }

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
    `INSERT INTO predictions (id, user_id, timestamp, input_type, model_used, result_summary, metadata, confidence_avg, uncertain_count)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    id,
    user_id,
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

  const authHeader = c.req.header('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    return c.json({ error: 'Missing authorization', status_code: 401 }, 401);
  }

  let user_id: string;
  try {
    const payload = await verify(authHeader.substring(7), JWT_SECRET, 'HS256');
    user_id = (payload.sub || payload.user_id) as string;
  } catch {
    return c.json({ error: 'Invalid or expired token', status_code: 401 }, 401);
  }

  const existing = await c.env.DB.prepare(
    'SELECT id, user_id FROM predictions WHERE id = ?'
  ).bind(id).first() as { id: string; user_id: string | null } | null;

  if (!existing) {
    return c.json({ error: `Prediction '${id}' not found`, status_code: 404 }, 404);
  }

  if (existing.user_id !== user_id) {
    return c.json({ error: 'Not authorized', status_code: 403 }, 403);
  }

  await c.env.DB.prepare('DELETE FROM predictions WHERE id = ?').bind(id).run();

  return new Response(null, { status: 204 });
});

app.delete('/api/predictions', async (c) => {
  const authHeader = c.req.header('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    return c.json({ error: 'Missing authorization', status_code: 401 }, 401);
  }

  let user_id: string;
  try {
    const payload = await verify(authHeader.substring(7), JWT_SECRET, 'HS256');
    user_id = (payload.sub || payload.user_id) as string;
  } catch {
    return c.json({ error: 'Invalid or expired token', status_code: 401 }, 401);
  }

  const result = await c.env.DB.prepare('DELETE FROM predictions WHERE user_id = ?').bind(user_id).run();

  return c.json({ success: true, deleted: result.meta?.changes ?? 0 });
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

// ── Prediction Endpoints ─────────────────────────────────────────────────────

const PREDICTION_PROMPT = `You are a cybersecurity AI model that analyzes URLs, emails, and SMS messages for phishing and fraud.

You must respond with ONLY a valid JSON object in this exact format:

{
  "prediction": 0 or 1,
  "label": "Safe" or "Phishing" or "Fraud" or "Legitimate",
  "confidence_score": 0.0-1.0,
  "is_uncertain": true/false,
  "risk_level": "low" or "medium" or "high",
  "analysis": "Brief explanation of your decision"
}

Analysis guidelines:
- prediction: 0 = safe/legitimate, 1 = phishing/fraud
- confidence_score: Your confidence in the prediction (0.0 to 1.0)
- is_uncertain: true if confidence < 0.6
- risk_level: "low" (confidence < 0.4), "medium" (0.4-0.7), "high" (> 0.7)
- analysis: 1-2 sentences explaining key indicators

For URLs, check:
- IP addresses in domain, suspicious keywords (login, verify, secure), URL shorteners, misspellings, excessive subdomains

For text/email/SMS, check:
- Urgency tactics, requests for credentials, suspicious links, poor grammar, generic greetings, too-good-to-be-true offers

Be decisive and provide clear risk assessment.`;

app.post('/api/predict/url', async (c) => {
  try {
    const body = await c.req.json();
    const url = body.url || '';
    const model_type = body.model_type || 'xgboost';
    
    if (!url) {
      return c.json({ error: 'Missing URL' }, 400);
    }
    
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      return c.json({ error: 'URL must start with http:// or https://' }, 400);
    }
    
    const env = c.env;
    const workersai = createWorkersAI({ binding: env.AI as any });
    
    const result = await generateText({
      model: workersai('@cf/nvidia/nemotron-3-120b-a12b') as any,
      system: PREDICTION_PROMPT,
      messages: [{ role: 'user', content: `Analyze this URL for phishing using ${model_type} model approach: ${url}` }]
    });
    
    let parsed;
    try {
      parsed = JSON.parse(result.text);
    } catch {
      // Fallback if AI doesn't return valid JSON
      parsed = {
        prediction: 0,
        label: 'Unknown',
        confidence_score: 0.5,
        is_uncertain: true,
        risk_level: 'medium',
        analysis: 'Unable to analyze URL'
      };
    }
    
    return c.json({
      status: 'success',
      url: url,
      prediction: parsed.prediction,
      label: parsed.label,
      confidence_score: parsed.confidence_score,
      is_uncertain: parsed.is_uncertain,
      risk_level: parsed.risk_level,
      risk_indicators: { analysis: parsed.analysis },
      model_used: model_type
    });
  } catch (error: any) {
    console.error('URL prediction error:', error);
    return c.json({ error: error.message }, 500);
  }
});

app.post('/api/predict/text', async (c) => {
  try {
    const body = await c.req.json();
    const text = body.text || '';
    const input_type = body.input_type || 'email';
    
    if (!text) {
      return c.json({ error: 'Missing text' }, 400);
    }
    
    if (text.length < 10) {
      return c.json({ error: 'Text too short (min 10 characters)' }, 400);
    }
    
    const env = c.env;
    const workersai = createWorkersAI({ binding: env.AI as any });
    
    const result = await generateText({
      model: workersai('@cf/nvidia/nemotron-3-120b-a12b') as any,
      system: PREDICTION_PROMPT,
      messages: [{ role: 'user', content: `Analyze this ${input_type} for phishing/fraud:\n\n${text}` }]
    });
    
    let parsed;
    try {
      parsed = JSON.parse(result.text);
    } catch {
      // Fallback if AI doesn't return valid JSON
      parsed = {
        prediction: 0,
        label: 'Unknown',
        confidence_score: 0.5,
        is_uncertain: true,
        risk_level: 'medium',
        analysis: 'Unable to analyze text',
        suspicious_keywords: []
      };
    }
    
    const text_display = text.length > 200 ? text.substring(0, 200) + '...' : text;
    
    return c.json({
      status: 'success',
      text: text_display,
      input_type: input_type,
      prediction: parsed.prediction,
      label: parsed.label,
      confidence_score: parsed.confidence_score,
      is_uncertain: parsed.is_uncertain,
      suspicious_keywords: parsed.suspicious_keywords || []
    });
  } catch (error: any) {
    console.error('Text prediction error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// ── AI Chatbot ───────────────────────────────────────────────────────────────

const CYBERSECURITY_PROMPT = `You are a cybersecurity expert helping users identify phishing, fraud, and security threats.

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

Keep responses concise and practical.`;

const TOOL_DEFINITIONS = [
  {
    name: "analyze_url",
    description: "Analyze a URL to determine if it's a phishing attempt or malicious. Use when user provides a URL to check or asks about URL safety.",
    parameters: {
      type: "object",
      properties: {
        url: { type: "string", description: "The URL to analyze" }
      },
      required: ["url"]
    }
  },
  {
    name: "analyze_text",
    description: "Analyze text content (email, SMS, message) for phishing or fraud indicators. Use when user provides text to check or asks about message safety.",
    parameters: {
      type: "object",
      properties: {
        text: { type: "string", description: "The text content to analyze" },
        text_type: { type: "string", description: "Type of text: 'email' or 'sms'", enum: ["email", "sms"] }
      },
      required: ["text"]
    }
  },
];

// URL feature extraction (simplified for Workers - no ML model loading)
function extractUrlFeatures(url: string): number[] {
  const urlLower = url.toLowerCase();
  const hasIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(url.split('/')[2] || '') ? 1 : 0;
  const https = url.startsWith('https') ? 1 : 0;
  const length = url.length;
  const domainLength = (url.split('/')[2] || '').length;
  const hasSuspicious = (urlLower.includes('login') || urlLower.includes('verify') || urlLower.includes('secure') || urlLower.includes('account')) ? 1 : 0;
  const hasIpPattern = /\d{3,}/.test(url) ? 1 : 0;
  
  return [
    length, domainLength, hasIp, length / 100, 3, 1, hasSuspicious, 1, 0.01,
    length * 0.5, 0.5, length * 0.1, 0.1, 2, 3, 1, 5, 0.01, https,
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, hasSuspicious,
    0, 0, 0, 0, 0, 0, 0, 0, hasIpPattern
  ];
}

// Text feature extraction (simplified for Workers - no ML model loading)
function extractTextFeatures(text: string): number[] {
  const upperCount = (text.match(/[A-Z]/g) || []).length;
  const digitCount = (text.match(/\d/g) || []).length;
  const specialCount = (text.match(/[!@#$%^&*]/g) || []).length;
  const suspiciousWords = ['urgent', 'verify', 'suspended', 'confirm', 'click', 'password', 'bank', 'account', 'limited'];
  const hasSuspicious = suspiciousWords.some(w => text.toLowerCase().includes(w)) ? 1 : 0;
  
  return [
    text.length, text.split(/\s+/).length, upperCount / Math.max(text.length, 1),
    digitCount, specialCount, text.length > 100 ? 1 : 0, hasSuspicious, 0, 0, 0
  ];
}

function analyzeUrl(url: string): object {
  const features = extractUrlFeatures(url);
  const urlLower = url.toLowerCase();
  
  // Simple heuristic-based detection
  const suspiciousPatterns = [
    /login|verify|secure|account|password|update/i,
    /\d{5,}/,
    /[a-z]{10,}/,
    /http:/,
    /bit\.ly|goo\.gl|tinyurl/i
  ];
  
  let score = 0;
  for (const pattern of suspiciousPatterns) {
    if (pattern.test(url)) score += 0.2;
  }
  
  // Check for IP address in URL
  if (/^\d{1,3}(\.\d{1,3}){3}/.test(url.split('/')[2] || '')) score += 0.3;
  
  // Check for excessive dots in domain
  const domain = url.split('/')[2] || '';
  if ((domain.match(/\./g) || []).length > 3) score += 0.2;
  
  const isPhishing = score > 0.3;
  const confidence = Math.min(0.95, Math.max(0.5, score));
  const risk = confidence > 0.8 ? 'high' : confidence > 0.5 ? 'medium' : 'low';
  
  return {
    url,
    is_phishing: isPhishing,
    risk_level: risk,
    confidence: confidence,
    analysis: `This URL is classified as ${isPhishing ? 'Phishing' : 'Safe'} with ${(confidence * 100).toFixed(1)}% confidence based on pattern analysis.`
  };
}

function analyzeText(text: string, textType: string = 'email'): object {
  const features = extractTextFeatures(text);
  const textLower = text.toLowerCase();
  
  // Suspicious keywords detection
  const suspiciousKeywords: string[] = [];
  const keywordWeights: Record<string, number> = {
    'urgent': 0.15, 'verify': 0.15, 'suspended': 0.2, 'confirm': 0.1,
    'click here': 0.15, 'password': 0.1, 'bank': 0.1, 'account': 0.1,
    'limited': 0.15, 'unauthorized': 0.15, 'breach': 0.2,
    'immediately': 0.1, 'act now': 0.15, 'free gift': 0.2, 'winner': 0.2,
    'lottery': 0.25, 'inheritance': 0.2, 'prince': 0.2, 'bitcoin': 0.15
  };
  
  let score = 0;
  for (const [keyword, weight] of Object.entries(keywordWeights)) {
    if (textLower.includes(keyword)) {
      score += weight;
      suspiciousKeywords.push(keyword);
    }
  }
  
  // Check for excessive punctuation
  if ((text.match(/!/g) || []).length > 2) score += 0.1;
  if ((text.match(/\?/g) || []).length > 2) score += 0.1;
  
  // Check for ALL CAPS words
  const allCapsWords = text.match(/\b[A-Z]{3,}\b/g) || [];
  if (allCapsWords.length > 2) score += 0.1;
  
  const isPhishing = score > 0.3;
  const confidence = Math.min(0.95, Math.max(0.5, score));
  const risk = confidence > 0.8 ? 'high' : confidence > 0.5 ? 'medium' : 'low';
  
  return {
    text_type: textType,
    is_phishing: isPhishing,
    risk_level: risk,
    confidence: confidence,
    suspicious_keywords: suspiciousKeywords.slice(0, 5),
    analysis: `This ${textType} is classified as ${isPhishing ? 'Phishing' : 'Legitimate'} with ${(confidence * 100).toFixed(1)}% confidence.${suspiciousKeywords.length > 0 ? ` Found suspicious keywords: ${suspiciousKeywords.join(', ')}` : ''}`
  };
}

app.post('/api/chatbot/stream', async (c) => {
  try {
    const body = await c.req.json();
    const userMessage = body.message || '';
    
    if (!userMessage.trim()) {
      return c.json({ error: 'Empty message' }, 400);
    }
    
    const env = c.env;
    const workersai = createWorkersAI({ binding: env.AI as any });
    
    // Detect if this is URL or text analysis request
    const hasUrl = /https?:\/\/[^\s]+/i.test(userMessage);
    const hasTextAnalysisKeywords = userMessage.toLowerCase().includes('email') || 
                                     userMessage.toLowerCase().includes('sms') || 
                                     userMessage.toLowerCase().includes('message') ||
                                     userMessage.toLowerCase().includes('check this');
    const isGeneralQuestion = userMessage.toLowerCase().includes('how') || 
                              userMessage.toLowerCase().includes('what') || 
                              userMessage.toLowerCase().includes('tips') || 
                              userMessage.toLowerCase().includes('best practice') || 
                              userMessage.toLowerCase().includes('identify');
    
    // Determine if we need structured analysis
    const needsAnalysis = (hasUrl || (hasTextAnalysisKeywords && !isGeneralQuestion)) && userMessage.length > 10;
    
    let systemPrompt = CYBERSECURITY_PROMPT;
    if (needsAnalysis) {
      if (hasUrl) {
        const urlMatch = userMessage.match(/https?:\/\/[^\s]+/i);
        systemPrompt += `\n\nThe user is asking you to analyze this URL: ${urlMatch?.[0]}. You MUST respond with a JSON object containing tool_results and response fields as specified above.`;
      } else {
        systemPrompt += `\n\nThe user is asking you to analyze text/email/SMS content. You MUST respond with a JSON object containing tool_results and response fields as specified above.`;
      }
    }
    
    const result = await streamText({
      model: workersai('@cf/nvidia/nemotron-3-120b-a12b') as any,
      system: systemPrompt,
      messages: [{ role: 'user', content: userMessage }],
    });
    
    // Convert AI SDK stream to SSE format
    const stream = result.toTextStreamResponse();
    const reader = stream.body?.getReader();
    
    if (!reader) {
      return c.json({ error: 'Failed to create stream' }, 500);
    }
    
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    
    const readableStream = new ReadableStream({
      async start(controller) {
        try {
          let fullResponse = '';
          while (true) {
            const { done, value } = await reader.read();
            if (done) {
              // Try to parse as JSON if it's an analysis response
              let finalData;
              try {
                const parsed = JSON.parse(fullResponse);
                if (parsed.tool_results && parsed.response) {
                  // AI returned structured analysis
                  finalData = JSON.stringify({
                    response: parsed.response,
                    tool_results: parsed.tool_results,
                    sources: [],
                    done: true
                  });
                } else {
                  // Regular response
                  finalData = JSON.stringify({
                    response: fullResponse,
                    tool_results: [],
                    sources: [],
                    done: true
                  });
                }
              } catch {
                // Not JSON, treat as regular text
                finalData = JSON.stringify({
                  response: fullResponse,
                  tool_results: [],
                  sources: [],
                  done: true
                });
              }
              
              controller.enqueue(encoder.encode(`data: ${finalData}\n\n`));
              controller.close();
              break;
            }
            
            const chunk = decoder.decode(value, { stream: true });
            fullResponse += chunk;
            
            // Send chunk as SSE
            const chunkData = JSON.stringify({ response: chunk, done: false });
            controller.enqueue(encoder.encode(`data: ${chunkData}\n\n`));
          }
        } catch (error) {
          controller.error(error);
        }
      }
    });
    
    return new Response(readableStream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive'
      }
    });
  } catch (error: any) {
    console.error('Chatbot stream error:', error);
    return c.json({ error: error.message }, 500);
  }
});

app.post('/api/chatbot', async (c) => {
  try {
    const body = await c.req.json();
    const userMessage = body.message || '';
    
    if (!userMessage.trim()) {
      return c.json({ error: 'Empty message' }, 400);
    }
    
    const env = c.env;
    const workersai = createWorkersAI({ binding: env.AI as any });
    
    // Detect if this is URL or text analysis request
    const hasUrl = /https?:\/\/[^\s]+/i.test(userMessage);
    const hasTextAnalysisKeywords = userMessage.toLowerCase().includes('email') || 
                                     userMessage.toLowerCase().includes('sms') || 
                                     userMessage.toLowerCase().includes('message') ||
                                     userMessage.toLowerCase().includes('check this');
    const isGeneralQuestion = userMessage.toLowerCase().includes('how') || 
                              userMessage.toLowerCase().includes('what') || 
                              userMessage.toLowerCase().includes('tips') || 
                              userMessage.toLowerCase().includes('best practice') || 
                              userMessage.toLowerCase().includes('identify');
    
    // Determine if we need structured analysis
    const needsAnalysis = (hasUrl || (hasTextAnalysisKeywords && !isGeneralQuestion)) && userMessage.length > 10;
    
    let systemPrompt = CYBERSECURITY_PROMPT;
    if (needsAnalysis) {
      if (hasUrl) {
        const urlMatch = userMessage.match(/https?:\/\/[^\s]+/i);
        systemPrompt += `\n\nThe user is asking you to analyze this URL: ${urlMatch?.[0]}. You MUST respond with a JSON object containing tool_results and response fields as specified above.`;
      } else {
        systemPrompt += `\n\nThe user is asking you to analyze text/email/SMS content. You MUST respond with a JSON object containing tool_results and response fields as specified above.`;
      }
    }
    
    const result = await generateText({
      model: workersai('@cf/nvidia/nemotron-3-120b-a12b') as any,
      system: systemPrompt,
      messages: [{ role: 'user', content: userMessage }]
    });
    
    let responseText = result.text;
    let toolResults = [];
    
    // Try to parse as JSON if it's an analysis response
    try {
      const parsed = JSON.parse(responseText);
      if (parsed.tool_results && parsed.response) {
        // AI returned structured analysis
        toolResults = parsed.tool_results;
        responseText = parsed.response;
      }
    } catch {
      // Not JSON, treat as regular text response
    }
    
    return c.json({
      response: responseText,
      tool_results: toolResults,
      sources: []
    });
  } catch (error: any) {
    console.error('Chatbot error:', error);
    return c.json({ error: error.message }, 500);
  }
});

export default app;
