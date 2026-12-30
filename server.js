const express = require('express');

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

/* ---------- CLEAN MATH / LATEX ---------- */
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

/* ---------- IMAGE INTENT + 100-WORD DESCRIPTION LIMIT ---------- */
function extractImageQuery(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;

  // Explicit image commands
  const cmd = raw.match(
    /^(?:please\s+)?(?:can you\s+|could you\s+|would you\s+)?(?:create|generate|show|make|draw|find|get|give me|send me|display|render|produce|paint|sketch|illustrate)\s+(?:me\s+)?(?:an?\s+|some\s+|the\s+)?(?:image|images|picture|pictures|photo|photos|illustration|drawing|diagram|poster|wallpaper|sketch|graphic)\s*(?:of|for|about|showing)?\s*(.*)$/i
  );

  // Direct phrasing: "image of ...", "picture of ...", "photo of ..."
  const direct = raw.match(/^(?:an?\s+)?(?:image|picture|photo|illustration|drawing|diagram|poster|wallpaper)\s+(?:of|showing|about|for)?\s*(.*)$/i);

  let desc = '';
  if (cmd) desc = cmd[1] || '';
  else if (direct) desc = direct[1] || '';

  if (!desc) return null;

  // Limit description to 100 words max
  const words = desc.trim().split(/\s+/).filter(Boolean).slice(0, 100);
  const query = words.join(' ').replace(/[^\w\s\-']/g, ' ').replace(/\s+/g, ' ').trim();
  return query || null;
}

/* ---------- PIXABAY (returns 2 images) ---------- */
async function fetchPixabay(query, count = 2) {
  const key = getPixabayKey();
  if (!key) {
    console.warn('Pixabay: missing API key');
    return [];
  }
  const cleanQuery = String(query || '').trim().slice(0, 100);
  if (!cleanQuery) return [];

  const url = `https://pixabay.com/api/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(cleanQuery)}&image_type=photo&per_page=${count}&safesearch=true&order=popular`;

  try {
    const r = await fetch(url);
    if (!r.ok) {
      const errText = await r.text().catch(() => '');
      console.warn('Pixabay HTTP error:', r.status, errText.slice(0, 200));
      return [];
    }
    const j = await r.json();
    console.log(`Pixabay query "${cleanQuery}" → totalHits: ${j.totalHits || 0}`);
    return (j.hits || []).slice(0, count).map(h => ({
      id: h.id,
      pageURL: h.pageURL,
      previewURL: h.webformatURL,
      largeURL: h.largeImageURL,
      tags: h.tags
    }));
  } catch (e) {
    console.warn('Pixabay fetch failed:', e.message);
    return [];
  }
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
            generationConfig: { temperature: 0.3, maxOutputTokens: 2400 }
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

    /* System instruction (never shown in UI) */
    const sys = [
      'You are Forge AI, developed by Astral Technologies.',
      'Never claim to be another company or model.',
      'You are an expert tutor and research assistant.',
      'For mathematics, physics, and engineering, ALWAYS format formulas in LaTeX.',
      'Use \\[ ... \\] for display equations and \\( ... \\) for inline equations.',
      'Show every step clearly, verify units/signs, and finish with a concise final answer.',
      'When the user asks to create, generate, show, or find an image, do not say you cannot display images — the system attaches matching Pixabay images automatically.'
    ].join(' ');

    /* 1. Detect image request & fetch 2 Pixabay images */
    const imageQuery = extractImageQuery(rawText);
    let pixabayResults = [];
    if (imageQuery) {
      pixabayResults = await fetchPixabay(imageQuery, 2);
    }

    /* 2. Ask Gemini (with system identity as first context) */
    const contents = [
      { role: 'user', parts: [{ text: `[System Instructions]: ${sys}` }] },
      { role: 'model', parts: [{ text: 'Understood. I am Forge AI by Astral Technologies.' }] },
      ...history.map(h => ({
        role: h.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(h.text || '') }]
      })),
      {
        role: 'user',
        parts: [{
          text: imageQuery
            ? `The user asked for an image of: "${imageQuery}". Acknowledge briefly in 1 sentence and say the matching images are shown below.`
            : rawText
        }]
      }
    ];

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

    /* 3. If image request returned nothing from Pixabay, tell user */
    if (imageQuery && !pixabayResults.length) {
      answer = `I couldn't find matching Pixabay images for **"${imageQuery}"**. Try a simpler description.`;
    }

    res.json({
      text: answer,
      provider: out.provider,
      model: out.model,
      images: pixabayResults,
      imageQuery: imageQuery || null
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