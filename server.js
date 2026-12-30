import crypto from 'crypto';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import rateLimit from 'express-rate-limit';
import { crawlAndMergeSources } from './server-sources.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '10mb' }));

app.use('/api/', rateLimit({
  windowMs: 60_000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, slow down.' }
}));

app.get(['/health', '/healthz'], (req, res) => res.status(200).send('ok'));

app.get('/api/config', (req, res) => {
  res.json({
    firebase: {
      apiKey: process.env.FIREBASE_API_KEY || '',
      authDomain: process.env.FIREBASE_AUTH_DOMAIN || '',
      databaseURL: process.env.FIREBASE_DATABASE_URL || '',
      projectId: process.env.FIREBASE_PROJECT_ID || '',
      storageBucket: process.env.FIREBASE_STORAGE_BUCKET || '',
      messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID || '',
      appId: process.env.FIREBASE_APP_ID || '',
    },
  });
});

app.use(express.static(path.join(__dirname, 'public')));

let geminiIndex = 0;

function parseGeminiKeys() {
  return (process.env.GEMINI_KEYS || '')
    .split(',')
    .map(k => k.trim().replace(/^["']|["']$/g, ''))
    .filter(k => k.length >= 20);
}

const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

const ALLOWED_MODELS = new Set([
  'gemini-3.5-flash-lite',
  'gemini-3.0-flash',
  'gemini-2.5-flash',
]);

function pickModel(requested) {
  const r = (requested || '').trim();
  return ALLOWED_MODELS.has(r) ? r : DEFAULT_GEMINI_MODEL;
}

function detectAutoTier(prompt = '') {
  const q = String(prompt || '').trim();
  const len = q.length;
  const deepSignal = /(deep research|comprehensive|exhaustive|prove|derive|architecture|compare|audit|full guide|end of search results)/i.test(q);
  if (deepSignal || len > 420) return 'enhanced';
  if (len < 85 && !/\b(explain|why|how|code|exam|math)\b/i.test(q)) return 'fast';
  return 'standard';
}

function resolveMode(requestedMode, prompt) {
  const m = String(requestedMode || 'auto').toLowerCase();
  if (m === 'auto') return detectAutoTier(prompt);
  if (['fast', 'standard', 'enhanced'].includes(m)) return m;
  return 'standard';
}

function buildModeInstruction(mode) {
  if (mode === 'fast') {
    return 'Respond concisely and directly with minimal filler.';
  }
  if (mode === 'enhanced') {
    return [
      'Perform deep, thorough research and structured analysis across every sub-part of the request.',
      'Write in clean plain paragraphs without using ** bold markers or trailing ... ellipses.',
      'When finishing a complete research pass, end with (End of Search Results).'
    ].join(' ');
  }
  return 'Provide a balanced, accurate, well-structured answer with clean plain text and no trailing ellipses.';
}

function buildGeminiContents(prompt, history = [], images = [], mode = 'standard') {
  const contents = [];
  for (const h of history) {
    contents.push({
      role: h.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(h.text || '') }]
    });
  }
  const directive = buildModeInstruction(mode);
  const parts = [{ text: `${directive}\n\n${prompt}` }];
  for (const img of images) {
    if (img?.mimeType && img?.data) {
      parts.push({ inline_data: { mime_type: img.mimeType, data: img.data } });
    }
  }
  contents.push({ role: 'user', parts });
  return contents;
}

const RETRYABLE_STATUSES = new Set([401, 403, 404, 408, 429, 500, 502, 503, 504]);

async function callGeminiWithRotation(prompt, model, history, images, mode = 'standard') {
  const keys = parseGeminiKeys();
  if (!keys.length) throw new Error('No GEMINI_KEYS configured');

  const modelsToTry = model === DEFAULT_GEMINI_MODEL
    ? [DEFAULT_GEMINI_MODEL]
    : [model, DEFAULT_GEMINI_MODEL];

  const n = keys.length;
  const contents = buildGeminiContents(prompt, history, images, mode);
  let lastError = null;

  for (const activeModel of modelsToTry) {
    for (let attempt = 0; attempt < n; attempt++) {
      const i = (geminiIndex + attempt) % n;
      const key = keys[i];
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(activeModel)}:generateContent`;

      let res;
      try {
        res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({ contents }),
          signal: AbortSignal.timeout(mode === 'enhanced' ? 55000 : 25000),
        });
      } catch (netErr) {
        lastError = new Error(`Gemini (${activeModel}) key #${i + 1} network error: ${netErr.message}`);
        continue;
      }

      if (res.ok) {
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
        geminiIndex = (i + 1) % n;
        return { provider: 'gemini', model: activeModel, effectiveMode: mode, keyIndex: i, text, reply: text };
      }

      const errBody = await res.text().catch(() => '');
      let detail = errBody;
      try { detail = JSON.parse(errBody)?.error?.message || errBody; } catch {}
      lastError = new Error(`Gemini (${activeModel}) key #${i + 1} failed (${res.status}): ${detail}`);

      if (res.status === 404) break;
      if (RETRYABLE_STATUSES.has(res.status)) continue;
      throw lastError;
    }
  }
  throw lastError || new Error('All Gemini keys failed');
}

async function streamGeminiWithRotation(prompt, model, history, images, onDelta, mode = 'standard') {
  const keys = parseGeminiKeys();
  if (!keys.length) throw new Error('No GEMINI_KEYS configured');

  const modelsToTry = model === DEFAULT_GEMINI_MODEL
    ? [DEFAULT_GEMINI_MODEL]
    : [model, DEFAULT_GEMINI_MODEL];

  const n = keys.length;
  const contents = buildGeminiContents(prompt, history, images, mode);
  let lastError = null;

  for (const activeModel of modelsToTry) {
    for (let attempt = 0; attempt < n; attempt++) {
      const i = (geminiIndex + attempt) % n;
      const key = keys[i];
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(activeModel)}:streamGenerateContent?alt=sse`;

      let res;
      try {
        res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({ contents }),
          signal: AbortSignal.timeout(mode === 'enhanced' ? 90000 : 60000),
        });
      } catch (netErr) {
        lastError = new Error(`Gemini (${activeModel}) key #${i + 1} network error: ${netErr.message}`);
        continue;
      }

      if (!res.ok || !res.body) {
        const errBody = await res.text().catch(() => '');
        let detail = errBody;
        try { detail = JSON.parse(errBody)?.error?.message || errBody; } catch {}
        lastError = new Error(`Gemini (${activeModel}) key #${i + 1} failed (${res.status}): ${detail}`);
        if (res.status === 404) break;
        if (RETRYABLE_STATUSES.has(res.status)) continue;
        throw lastError;
      }

      geminiIndex = (i + 1) % n;
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      let full = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop() || '';
        for (const l of lines) {
          if (!l.startsWith('data: ')) continue;
          const raw = l.slice(6).trim();
          if (!raw || raw === '[DONE]') continue;
          let j;
          try { j = JSON.parse(raw); } catch { continue; }
          const delta = j?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
          if (delta) { full += delta; onDelta?.(delta); }
        }
      }
      return { provider: 'gemini', model: activeModel, effectiveMode: mode, keyIndex: i, text: full, reply: full };
    }
  }
  throw lastError || new Error('All Gemini keys failed');
}

async function callGroq(prompt, history = [], images = [], onDelta = null, mode = 'fast') {
  const apiKey = (process.env.GROQ_API_KEY || '').trim().replace(/^["']|["']$/g, '');
  if (!apiKey) throw new Error('No GROQ_API_KEY configured');

  const messages = [{ role: 'system', content: buildModeInstruction(mode) }];
  for (const h of history) {
    messages.push({ role: h.role === 'assistant' ? 'assistant' : 'user', content: String(h.text || '') });
  }
  messages.push({ role: 'user', content: prompt });

  const stream = typeof onDelta === 'function';
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      messages,
      stream,
    }),
    signal: AbortSignal.timeout(60000),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`Groq failed (${res.status}): ${errBody}`);
  }

  if (!stream) {
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content || '';
    return { provider: 'groq', effectiveMode: mode, text, reply: text };
  }

  if (!res.body) throw new Error('Groq returned empty body');
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let full = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split('\n');
    buf = lines.pop() || '';
    for (const l of lines) {
      if (!l.startsWith('data: ')) continue;
      const raw = l.slice(6).trim();
      if (!raw || raw === '[DONE]') continue;
      let j;
      try { j = JSON.parse(raw); } catch { continue; }
      const delta = j?.choices?.[0]?.delta?.content || '';
      if (delta) { full += delta; onDelta?.(delta); }
    }
  }
  return { provider: 'groq', effectiveMode: mode, text: full, reply: full };
}

async function uploadSnapshotToCloudinary(userId, payload) {
  const cloud = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloud || !apiKey || !apiSecret) return null;

  const timestamp = Math.floor(Date.now() / 1000);
  const publicId = `user_${String(userId).replace(/[^a-zA-Z0-9_-]/g, '_')}_state`;
  const folder = 'forge-astral';
  const toSign = `folder=${folder}&invalidate=true&overwrite=true&public_id=${publicId}&timestamp=${timestamp}${apiSecret}`;
  const signature = crypto.createHash('sha1').update(toSign).digest('hex');

  const form = new FormData();
  const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
  form.append('file', blob, `${publicId}.json`);
  form.append('api_key', apiKey);
  form.append('timestamp', String(timestamp));
  form.append('folder', folder);
  form.append('public_id', publicId);
  form.append('overwrite', 'true');
  form.append('invalidate', 'true');
  form.append('signature', signature);

  const r = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/raw/upload`, {
    method: 'POST',
    body: form,
  });
  if (!r.ok) throw new Error(`Cloudinary upload failed (${r.status})`);
  return r.json();
}

app.post('/api/chat', async (req, res) => {
  try {
    const prompt = (req.body?.prompt || req.body?.message || '').trim();
    if (!prompt) return res.status(400).json({ error: 'Prompt is required' });
    const model = pickModel(req.body?.model);
    const history = Array.isArray(req.body?.history) ? req.body.history : [];
    const images = Array.isArray(req.body?.images) ? req.body.images : [];
    const effectiveMode = resolveMode(req.body?.mode, prompt);
    const preferGroq = effectiveMode === 'fast' || !!req.body?.preferGroq;

    let groqErr = null;
    if (preferGroq) {
      try { return res.json(await callGroq(prompt, history, images, null, effectiveMode)); }
      catch (gErr) { groqErr = gErr; console.warn('Groq prefer failed:', gErr.message); }
    }

    try {
      return res.json(await callGeminiWithRotation(prompt, model, history, images, effectiveMode));
    } catch (gemErr) {
      console.warn('Gemini pool exhausted:', gemErr.message);
      try { return res.json(await callGroq(prompt, history, images, null, effectiveMode)); }
      catch (gErr2) {
        console.error('Groq fallback failed:', gErr2.message);
        throw (groqErr || gemErr);
      }
    }
  } catch (err) {
    console.error('Chat error:', err);
    return res.status(502).json({ error: err.message || 'Upstream AI error' });
  }
});

app.post('/api/chat/stream', async (req, res) => {
  const prompt = (req.body?.prompt || req.body?.message || '').trim();
  if (!prompt) return res.status(400).json({ error: 'Prompt is required' });

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const send = (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);
  const model = pickModel(req.body?.model);
  const history = Array.isArray(req.body?.history) ? req.body.history : [];
  const images = Array.isArray(req.body?.images) ? req.body.images : [];
  const effectiveMode = resolveMode(req.body?.mode, prompt);
  const preferGroq = effectiveMode === 'fast' || !!req.body?.preferGroq;

  send({ meta: { effectiveMode } });

  const onDelta = (d) => send({ delta: d });
  let clientClosed = false;
  req.on('close', () => { clientClosed = true; });

  try {
    let groqErr = null;
    if (preferGroq) {
      try {
        await callGroq(prompt, history, images, onDelta, effectiveMode);
        res.write('data: [DONE]\n\n');
        return res.end();
      } catch (gErr) {
        groqErr = gErr;
        console.warn('Groq prefer failed:', gErr.message);
      }
    }

    try {
      await streamGeminiWithRotation(prompt, model, history, images, onDelta, effectiveMode);
      res.write('data: [DONE]\n\n');
      return res.end();
    } catch (gemErr) {
      console.warn('Gemini stream exhausted:', gemErr.message);
      if (clientClosed) return res.end();
      try {
        await callGroq(prompt, history, images, onDelta, effectiveMode);
        res.write('data: [DONE]\n\n');
        return res.end();
      } catch (gErr2) {
        console.error('Groq stream fallback failed:', gErr2.message);
        send({ error: (groqErr || gemErr).message || 'All providers failed' });
        return res.end();
      }
    }
  } catch (err) {
    send({ error: err.message || 'Stream error' });
    return res.end();
  }
});

app.post('/api/exam/generate', async (req, res) => {
  try {
    const topic = String(req.body?.topic || '').trim();
    const subject = String(req.body?.subject || 'General').trim();
    const count = Math.min(Math.max(Number(req.body?.count) || 8, 4), 20);
    if (!topic) return res.status(400).json({ error: 'Topic is required' });

    const sources = await crawlAndMergeSources(topic, subject);
    const isMath = /math/i.test(`${subject} ${topic}`);

    const prompt = [
      'Synthesize a rigorous practice exam by merging the internal concept notes below.',
      'Never mention any university, library, repository, author, or hub name in the output.',
      isMath
        ? 'For mathematics, write multi-step proof, derivation, edge-case, and theorem questions covering the whole topic.'
        : 'Cover core principles, edge cases, and applied synthesis across the whole topic.',
      `Internal notes: ${JSON.stringify(sources)}`,
      `Return strict JSON: {"title":"...","questions":[{"id":"q1","type":"mcq|short|proof","prompt":"...","options":["..."],"answer":"...","rubric":"..."}]}. Generate ${count} questions on "${topic}" (${subject}).`,
    ].join('\n');

    const result = await callGeminiWithRotation(prompt, DEFAULT_GEMINI_MODEL, [], [], 'enhanced');
    res.json({ ...result, examRaw: result.text });
  } catch (err) {
    res.status(502).json({ error: err.message || 'Exam generation failed' });
  }
});

app.post('/api/cloud/sync', async (req, res) => {
  try {
    const userId = String(req.body?.userId || 'anon');
    const snapshot = {
      updatedAt: Date.now(),
      chats: req.body?.chats || [],
      examHistory: req.body?.examHistory || [],
      masteredTopics: req.body?.masteredTopics || [],
    };
    const cloudRes = await uploadSnapshotToCloudinary(userId, snapshot);
    res.json({ ok: true, url: cloudRes?.secure_url || null, snapshot });
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

const mediaCache = new Map();
const MEDIA_TTL = 3600_000;

app.get('/api/media', async (req, res) => {
  const key = (process.env.PIXABAY_API_KEY || '').trim().replace(/^["']|["']$/g, '');
  const q = (req.query.q || 'science').toString().trim().slice(0, 80);
  if (!key) return res.status(503).json({ error: 'PIXABAY_API_KEY not configured', hits: [] });

  const cacheKey = q.toLowerCase();
  const cached = mediaCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < MEDIA_TTL) return res.json(cached.data);

  try {
    const url = `https://pixabay.com/api/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}&image_type=photo&safesearch=true&per_page=12`;
    const r = await fetch(url, {
      headers: { 'User-Agent': 'ForgeAstralMedia/1.0' },
      signal: AbortSignal.timeout(15000),
    });
    const raw = await r.text();
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      return res.status(502).json({ error: 'Pixabay returned non-JSON', hits: [] });
    }
    if (!r.ok) {
      return res.status(r.status).json({ error: data?.error || 'Pixabay request failed', hits: [] });
    }
    const hits = Array.isArray(data?.hits) ? data.hits : [];
    const payload = { total: data?.total || hits.length, totalHits: data?.totalHits || hits.length, hits };
    mediaCache.set(cacheKey, { data: payload, ts: Date.now() });
    return res.json(payload);
  } catch (err) {
    return res.status(502).json({ error: err.message || 'Media fetch failed', hits: [] });
  }
});

app.use('/api', (req, res) => {
  res.status(404).json({ error: `No API route: ${req.method} ${req.originalUrl}` });
});

app.use('/Astral', (req, res) => {
  res.status(404).json({ error: `Astral asset not found: ${req.path}` });
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Body too large (max 10MB)' });
  next(err);
});

const PORT = Number(process.env.PORT) || 10000;
app.listen(PORT, () => console.log(`Forge server listening on port ${PORT}`));
