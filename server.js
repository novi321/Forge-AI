import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import rateLimit from 'express-rate-limit';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '10mb' }));

// ---------- Rate limiting (protect your 7 Gemini keys) ----------
app.use('/api/', rateLimit({
  windowMs: 60_000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, slow down.' }
}));

// ---------- Health checks FIRST (never shadowed) ----------
app.get(['/health', '/healthz'], (req, res) => {
  res.status(200).send('ok');
});

// ---------- Static assets ----------
app.use(express.static(path.join(__dirname, 'public')));

// ---------- Gemini key pool (TRUE round-robin) ----------
let geminiIndex = 0;

function parseGeminiKeys() {
  return (process.env.GEMINI_KEYS || '')
    .split(',')
    .map(k => k.trim())
    .filter(k => /^[A-Za-z0-9_-]{30,}$/.test(k)); // basic sanity check
}

async function callGeminiWithRotation(prompt, model = 'gemini-3.5-flash-lite') {
  const keys = parseGeminiKeys();
  if (!keys.length) throw new Error('No GEMINI_KEYS configured');

  const n = keys.length;
  let lastError = null;

  for (let attempt = 0; attempt < n; attempt++) {
    const i = (geminiIndex + attempt) % n;
    const key = keys[i];
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

    let res;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': key,
        },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
        }),
        signal: AbortSignal.timeout(20000), // 20s per key — never hang
      });
    } catch (netErr) {
      lastError = new Error(`Gemini key #${i + 1} network error: ${netErr.message}`);
      continue; // try next key
    }

    if (res.ok) {
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
      geminiIndex = (i + 1) % n; // advance round-robin pointer
      return { provider: 'gemini', keyIndex: i, text };
    }

    const errBody = await res.text().catch(() => '');
    let detail = errBody;
    try { detail = JSON.parse(errBody)?.error?.message || errBody; } catch {}
    lastError = new Error(`Gemini key #${i + 1} failed (${res.status}): ${detail}`);

    // Retryable statuses — try the next key
    if ([401, 403, 408, 429, 500, 502, 503, 504].includes(res.status)) {
      continue;
    }
    // Non-retryable (e.g. 400 bad model) — fail fast
    throw lastError;
  }

  throw lastError || new Error('All Gemini keys failed');
}

// ---------- Groq fallback ----------
async function callGroqFallback(prompt) {
  const apiKey = (process.env.GROQ_API_KEY || '').trim();
  if (!apiKey) throw new Error('No GROQ_API_KEY configured');

  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      messages: [{ role: 'user', content: prompt }],
    }),
    signal: AbortSignal.timeout(20000),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`Groq fallback failed (${res.status}): ${errBody}`);
  }

  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content || '';
  return { provider: 'groq', text };
}

// ---------- /api/chat ----------
const ALLOWED_MODELS = new Set([
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-2.5-flash',
  'gemini-2.0-flash-lite',
]);

app.post('/api/chat', async (req, res) => {
  try {
    const prompt = (req.body?.prompt || req.body?.message || '').trim();
    if (!prompt) return res.status(400).json({ error: 'Prompt is required' });

    const requested = (req.body?.model || '').trim();
    const model = ALLOWED_MODELS.has(requested) ? requested : 'gemini-3.5-flash-lite';

    try {
      const result = await callGeminiWithRotation(prompt, model);
      return res.json(result);
    } catch (geminiErr) {
      console.warn('Gemini pool exhausted:', geminiErr.message);
      try {
        const fallback = await callGroqFallback(prompt);
        return res.json(fallback);
      } catch (groqErr) {
        console.error('Groq fallback also failed:', groqErr.message);
        throw geminiErr; // surface the real cause
      }
    }
  } catch (err) {
    console.error('Chat error:', err);
    return res.status(502).json({ error: err.message || 'Upstream AI error' });
  }
});

// ---------- /api/media (Pixabay, with 1h cache) ----------
const mediaCache = new Map(); // q -> { data, ts }
const MEDIA_TTL = 3600_000;

app.get('/api/media', async (req, res) => {
  const key = (process.env.PIXABAY_API_KEY || '').trim();
  const q = (req.query.q || 'science').toString().trim().slice(0, 80);

  if (!key) return res.status(500).json({ error: 'PIXABAY_API_KEY not configured' });

  const cached = mediaCache.get(q);
  if (cached && Date.now() - cached.ts < MEDIA_TTL) {
    return res.json(cached.data);
  }

  try {
    const url = `https://pixabay.com/api/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}&image_type=photo&per_page=10`;
    const r = await fetch(url, { signal: AbortSignal.timeout(15000) });

    const ct = r.headers.get('content-type') || '';
    if (!ct.includes('application/json')) {
      return res.status(502).json({ error: 'Pixabay returned non-JSON' });
    }

    const data = await r.json();
    if (r.ok) mediaCache.set(q, { data, ts: Date.now() });
    return res.status(r.status).json(data);
  } catch (err) {
    return res.status(502).json({ error: err.message || 'Media fetch failed' });
  }
});

// ---------- API 404 guard (MUST come before SPA fallback) ----------
app.use('/api', (req, res) => {
  res.status(404).json({ error: `No API route: ${req.method} ${req.originalUrl}` });
});

// ---------- SPA fallback LAST (Express 5 compatible) ----------
app.get('/{*splat}', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ---------- Body-too-large error handler ----------
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Body too large (max 10MB)' });
  }
  next(err);
});

const PORT = Number(process.env.PORT) || 10000;
app.listen(PORT, () => {
  console.log(`Forge server listening on port ${PORT}`);
});