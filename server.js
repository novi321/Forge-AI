const express = require('express');
const path = require('path');

const app = express();
app.use(express.json({ limit: '4mb' }));
app.use(express.static(__dirname));

let rr = 0;

/* ---------- KEYS ---------- */
function getGeminiKeys() {
  return String(process.env.GEMINI_KEYS || '')
    .split(',')
    .map(k => k.trim())
    .filter(Boolean);
}
function getGroqKey() {
  return String(process.env.GROQ_API_KEY || '').trim();
}
function getPixabayKey() {
  return String(process.env.PIXABAY_API_KEY || '').trim();
}

/* ---------- MATH / LATEX NORMALIZER ---------- */
function cleanMath(text) {
  return String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/\\\[/g, '$$')
    .replace(/\\\]/g, '$$')
    .replace(/\\\(/g, '$')
    .replace(/\\\)/g, '$')
    .trim();
}

/* ---------- INTENT DETECTOR (TEXT vs IMAGE) ---------- */
function wantsImage(text) {
  const t = text.toLowerCase();
  const imgWords = /\b(image|picture|photo|draw|drawing|illustration|diagram|wallpaper|show me|generate.*image|pixabay|visual|poster|chart|graphic|sketch|render)\b/;
  const mathWords = /\b(solve|integral|derivative|equation|matrix|eigen|theorem|proof|formula|calculate|wacc|carnot|ode|calculus|algebra|geometry|trigonometry|physics|chemistry)\b/;
  if (mathWords.test(t)) return false;
  return imgWords.test(t);
}

/* ---------- PIXABAY ---------- */
async function fetchPixabay(query, count = 2) {
  const key = getPixabayKey();
  if (!key) return [];
  const url = `https://pixabay.com/api/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(query)}&image_type=photo&per_page=${count}&safesearch=true`;
  const r = await fetch(url);
  if (!r.ok) return [];
  const j = await r.json();
  return (j.hits || []).slice(0, count).map(h => ({
    id: h.id,
    pageURL: h.pageURL,
    previewURL: h.webformatURL,
    largeURL: h.largeImageURL,
    tags: h.tags
  }));
}

/* ---------- GEMINI ---------- */
async function callGemini(keys, payload) {
  const model = payload.mode === 'fast' ? 'gemini-2.0-flash' : 'gemini-2.5-flash';
  let lastErr = null;

  for (let i = 0; i < keys.length; i++) {
    const key = keys[(rr++) % keys.length];
    try {
      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            contents: payload.contents,
            generationConfig: {
              temperature: 0.3,
              maxOutputTokens: 2400
            }
          })
        }
      );
      const j = await r.json();
      if (!r.ok) {
        lastErr = new Error(j.error?.message || 'Gemini error');
        continue;
      }
      const text = j.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
      if (text.trim()) return { text, model, provider: 'gemini' };
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('All Gemini keys failed');
}

/* ---------- GROQ ---------- */
async function callGroq(messages) {
  const key = getGroqKey();
  if (!key) throw new Error('GROQ_API_KEY missing');
  const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${key}`
    },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      temperature: 0.3,
      max_tokens: 2000,
      messages
    })
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error?.message || 'Groq error');
  const text = j.choices?.[0]?.message?.content || '';
  return { text, provider: 'groq', model: 'llama-3.3-70b-versatile' };
}

/* ---------- HEALTH ---------- */
app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'forge-astral',
    geminiKeys: getGeminiKeys().length,
    groq: !!getGroqKey(),
    pixabay: !!getPixabayKey()
  });
});

/* ---------- MAIN ASK ---------- */
app.post('/api/ask', async (req, res) => {
  try {
    const body = req.body || {};
    const rawText = String(body.message || body.prompt || '').trim();
    if (!rawText) return res.status(400).json({ error: 'message is required' });

    const mode = String(body.mode || 'auto').toLowerCase();
    const history = Array.isArray(body.history) ? body.history.slice(-8) : [];
    const images = Array.isArray(body.images) ? body.images : [];

    /* 1. Decide text vs image */
    const imageIntent = wantsImage(rawText);
    let pixabayResults = [];
    if (imageIntent) {
      const q = rawText.replace(/^(show me|generate|draw|find|get)\s+(an?\s+)?(image|picture|photo|illustration|diagram)?\s*(of|for|about)?\s*/i, '').trim() || rawText;
      pixabayResults = await fetchPixabay(q, 2);
    }

    /* 2. Build system prompt */
    const sys = [
      'You are Forge AI by Astral Technologies.',
      'You are an expert tutor and research assistant.',
      'For mathematics, physics, and engineering, ALWAYS format formulas in LaTeX.',
      'Use \\[ ... \\] for display equations and \\( ... \\) for inline equations.',
      'Show every step clearly, verify units/signs, and finish with a concise final answer.',
      'If the user asks for an image, describe it briefly and include the returned Pixabay image URLs as markdown.'
    ].join(' ');

    const contents = [
      ...history.map(h => ({
        role: h.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(h.text || '') }]
      })),
      {
        role: 'user',
        parts: [{ text: rawText }]
      }
    ];

    /* 3. Gemini first, Groq fallback */
    const keys = getGeminiKeys();
    let out = null;

    if (keys.length) {
      try {
        out = await callGemini(keys, { contents, mode });
      } catch (e) {
        console.warn('Gemini failed:', e.message);
      }
    }

    if (!out) {
      const msgs = [
        { role: 'system', content: sys },
        ...history.map(h => ({
          role: h.role === 'assistant' ? 'assistant' : 'user',
          content: String(h.text || '')
        })),
        { role: 'user', content: rawText }
      ];
      out = await callGroq(msgs);
    }

    let answer = cleanMath(out.text);

    /* 4. Append Pixabay images if requested */
    if (pixabayResults.length) {
      answer += '\n\n**Images from Pixabay:**\n';
      pixabayResults.forEach((img, i) => {
        answer += `\n${i + 1}. ![${img.tags || 'image'}](${img.previewURL}) — [View](${img.pageURL})`;
      });
    }

    res.json({
      text: answer,
      provider: out.provider,
      model: out.model,
      images: pixabayResults
    });
  } catch (e) {
    console.error('ASK ERROR:', e);
    res.status(502).json({ error: e.message || 'Server error' });
  }
});

/* ---------- START ---------- */
const port = Number(process.env.PORT || 10000);
app.listen(port, '0.0.0.0', () => {
  console.log(`Forge Astral listening on ${port}`);
  console.log(`Gemini keys: ${getGeminiKeys().length}, Groq: ${!!getGroqKey()}, Pixabay: ${!!getPixabayKey()}`);
});