import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '10mb' }));

// Health checks first (so static middleware and catch-alls never shadow them)
app.get(['/health', '/healthz'], (req, res) => {
  res.status(200).send('ok');
});

// Serve static assets (public/, public/Astral/)
app.use(express.static(path.join(__dirname, 'public')));

function parseGeminiKeys() {
  return (process.env.GEMINI_KEYS || '')
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);
}

async function callGeminiWithRotation(prompt, model = 'gemini-3.5-flash-lite') {
  const keys = parseGeminiKeys();
  if (!keys.length) {
    throw new Error('No GEMINI_KEYS configured');
  }

  let lastError = null;
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i];
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
      }),
    });

    if (res.ok) {
      const data = await res.json();
      const text =
        data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
      return { provider: 'gemini', keyIndex: i, text };
    }

    const errBody = await res.text().catch(() => '');
    lastError = new Error(`Gemini key #${i + 1} failed (${res.status}): ${errBody}`);

    if (![401, 403, 429, 500, 503].includes(res.status)) {
      throw lastError;
    }
  }

  throw lastError || new Error('All Gemini keys failed');
}

async function callGroqFallback(prompt) {
  const apiKey = (process.env.GROQ_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('No GROQ_API_KEY configured');
  }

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
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`Groq fallback failed (${res.status}): ${errBody}`);
  }

  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content || '';
  return { provider: 'groq', text };
}

app.post('/api/chat', async (req, res) => {
  try {
    const prompt = (req.body?.prompt || req.body?.message || '').trim();
    const model = (req.body?.model || 'gemini-3.5-flash-lite').trim();

    if (!prompt) {
      return res.status(400).json({ error: 'Prompt is required' });
    }

    try {
      const result = await callGeminiWithRotation(prompt, model);
      return res.json(result);
    } catch (geminiErr) {
      console.warn('Gemini pool exhausted, trying Groq fallback:', geminiErr.message);
      const fallback = await callGroqFallback(prompt);
      return res.json(fallback);
    }
  } catch (err) {
    console.error('Chat error:', err);
    return res.status(502).json({ error: err.message || 'Upstream AI error' });
  }
});

app.get('/api/media', async (req, res) => {
  const key = (process.env.PIXABAY_API_KEY || '').trim();
  const q = (req.query.q || 'science').toString().trim();

  if (!key) {
    return res.status(500).json({ error: 'PIXABAY_API_KEY not configured' });
  }

  try {
    const url = `https://pixabay.com/api/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}&image_type=photo&per_page=10`;
    const r = await fetch(url);
    const data = await r.json();
    return res.status(r.status).json(data);
  } catch (err) {
    return res.status(502).json({ error: err.message || 'Media fetch failed' });
  }
});

// SPA fallback last (Express 5 compatible)
app.get('/{*splat}', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const PORT = Number(process.env.PORT) || 10000;
app.listen(PORT, () => {
  console.log(`Forge server listening on port ${PORT}`);
});
