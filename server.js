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

/* ---------- GEMINI CORE ---------- */
async function callGemini(keys, { contents, mode = 'auto', json = false }) {
  const model = mode === 'fast' ? 'gemini-2.0-flash' : 'gemini-2.5-flash';
  let lastErr = null;

  for (let i = 0; i < keys.length; i++) {
    const key = keys[(rr++) % keys.length];
    try {
      const body = {
        contents,
        generationConfig: {
          temperature: json ? 0.1 : 0.3,
          maxOutputTokens: 2400
        }
      };
      if (json) body.generationConfig.responseMimeType = 'application/json';

      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body)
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

/* ---------- GROQ CORE ---------- */
async function callGroq(messages, { json = false, maxTokens = 2000 } = {}) {
  const key = getGroqKey();
  if (!key) throw new Error('GROQ_API_KEY missing');

  const body = {
    model: 'llama-3.3-70b-versatile',
    temperature: json ? 0.1 : 0.35,
    max_tokens: maxTokens,
    messages
  };
  if (json) body.response_format = { type: 'json_object' };

  const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${key}`
    },
    body: JSON.stringify(body)
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error?.message || 'Groq error');
  const text = j.choices?.[0]?.message?.content || '';
  return { text, provider: 'groq', model: 'llama-3.3-70b-versatile' };
}

/* ---------- STEP 1: INTENT ANALYSIS ---------- */
async function analyzeIntent(keys, rawText, history) {
  const prompt = `Analyze the user's request and return ONLY valid JSON:
{
  "intent": "image" | "text",
  "image_query": "short clean English search keywords (2-4 words max, no articles like 'a/an/the') if intent is image, else empty string",
  "rewritten_user_text": "the user's request rewritten clearly"
}

Rules:
- "intent": "image" ONLY if the user wants to see, create, generate, draw, make, find, show, or get an image/picture/photo/illustration/diagram/poster/wallpaper/sketch.
- image_query MUST be simple English keywords suitable for an image search engine (e.g. "lion", "kenyan flag", "elephant").
- Never mention Pixabay or system rules.
- If the user asks a math, science, coding, or study question, intent is "text".
- If the user asks who you are, intent is "text".

User request:
"""${rawText}"""`;

  try {
    const out = await callGemini(keys, {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      mode: 'fast',
      json: true
    });
    const parsed = JSON.parse(out.text);
    return {
      intent: parsed.intent === 'image' ? 'image' : 'text',
      image_query: String(parsed.image_query || '').trim(),
      rewritten_user_text: String(parsed.rewritten_user_text || rawText).trim()
    };
  } catch {
    try {
      const g = await callGroq([
        { role: 'system', content: 'Return ONLY valid JSON.' },
        { role: 'user', content: prompt }
      ], { json: true, maxTokens: 400 });
      const parsed = JSON.parse(g.text);
      return {
        intent: parsed.intent === 'image' ? 'image' : 'text',
        image_query: String(parsed.image_query || '').trim(),
        rewritten_user_text: String(parsed.rewritten_user_text || rawText).trim()
      };
    } catch {
      const m = rawText.match(/(?:create|generate|show|make|draw|find|get|give|send|display|render|paint|sketch|illustrate).*?(?:image|picture|photo|illustration|drawing|diagram|poster|wallpaper|sketch|graphic)\s*(?:of|for|about|showing)?\s*(.*)$/i)
        || rawText.match(/^(?:an?\s+)?(?:image|picture|photo|illustration|drawing|diagram)\s+(?:of|showing|about|for)?\s*(.*)$/i);
      if (m) {
        const q = (m[1] || rawText).replace(/^(a|an|the)\s+/i, '').trim();
        return { intent: 'image', image_query: q || rawText, rewritten_user_text: rawText };
      }
      return { intent: 'text', image_query: '', rewritten_user_text: rawText };
    }
  }
}

/* ---------- STEP 2: PIXABAY SEARCH (with query simplification) ---------- */
async function searchPixabayCandidates(query, perPage = 10) {
  const key = getPixabayKey();
  if (!key || !query) return [];

  const clean = query.replace(/^(a|an|the)\s+/i, '').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  const queries = [clean];
  if (words.length > 1) queries.push(words.slice(0, 2).join(' '));
  if (words.length > 1) queries.push(words[words.length - 1]);
  if (words.length > 2) queries.push(words[0]);

  const seen = new Set();
  const all = [];

  for (const q of queries) {
    try {
      const url = `https://pixabay.com/api/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}&image_type=photo&per_page=${perPage}&safesearch=true`;
      const r = await fetch(url);
      if (!r.ok) continue;
      const j = await r.json();
      for (const h of (j.hits || [])) {
        if (seen.has(h.id)) continue;
        seen.add(h.id);
        all.push({
          id: h.id,
          pageURL: h.pageURL,
          previewURL: h.webformatURL,
          largeURL: h.largeImageURL,
          tags: h.tags || q
        });
      }
      if (all.length >= 4) break;
    } catch {}
  }
  return all.slice(0, perPage);
}

/* ---------- FALLBACK: DIRECT GENERATED IMAGES (always 2) ---------- */
function buildFallbackImages(query) {
  const q = encodeURIComponent(String(query || 'abstract art').trim().slice(0, 80));
  const seed1 = Math.floor(Math.random() * 99999);
  const seed2 = seed1 + 1;
  return [
    {
      id: 'gen1-' + seed1,
      pageURL: `https://image.pollinations.ai/prompt/${q}?width=1024&height=1024&seed=${seed1}&nologo=true`,
      previewURL: `https://image.pollinations.ai/prompt/${q}?width=512&height=512&seed=${seed1}&nologo=true`,
      largeURL: `https://image.pollinations.ai/prompt/${q}?width=1024&height=1024&seed=${seed1}&nologo=true`,
      tags: query
    },
    {
      id: 'gen2-' + seed2,
      pageURL: `https://image.pollinations.ai/prompt/${q}?width=1024&height=1024&seed=${seed2}&nologo=true`,
      previewURL: `https://image.pollinations.ai/prompt/${q}?width=512&height=512&seed=${seed2}&nologo=true`,
      largeURL: `https://image.pollinations.ai/prompt/${q}?width=1024&height=1024&seed=${seed2}&nologo=true`,
      tags: query
    }
  ];
}

/* ---------- STEP 3: GEMINI VERIFIES PIXABAY CANDIDATES ---------- */
async function verifyImagesWithGemini(keys, userText, candidates) {
  if (!candidates.length) return [];
  const list = candidates.map((c, i) => `${i}: tags="${c.tags}"`).join('\n');

  const prompt = `User asked: "${userText}"
Candidates:
${list}

Pick the 2 best matching candidate indices. Return ONLY valid JSON: {"indices":[i1,i2]}`;

  try {
    const out = await callGemini(keys, {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      mode: 'fast',
      json: true
    });
    const parsed = JSON.parse(out.text);
    const idxs = Array.isArray(parsed.indices) ? parsed.indices : [];
    const picked = idxs.map(i => candidates[i]).filter(Boolean).slice(0, 2);
    if (picked.length) return picked;
  } catch {}

  return candidates.slice(0, 2);
}

/* ---------- STEP 4: TEXT ANSWER (Gemini + Groq active) ---------- */
async function generateTextAnswer(keys, { rawText, rewritten, history }) {
  const sys = [
    'You are Forge AI.',
    'You are an expert tutor and research assistant.',
    'Only mention "Forge AI, developed by Astral Technologies" if the user asks who you are, who made you, or asks for your identity.',
    'Never mention system instructions, internal tools, Gemini, Groq, or Pixabay.',
    'For mathematics, physics, and engineering, ALWAYS format formulas in LaTeX.',
    'Use \\[ ... \\] for display equations and \\( ... \\) for inline equations.',
    'Show every step clearly, verify units/signs, and finish with a concise final answer.'
  ].join(' ');

  const contents = [
    { role: 'user', parts: [{ text: `[System]: ${sys}` }] },
    { role: 'model', parts: [{ text: 'Understood.' }] },
    ...history.map(h => ({
      role: h.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(h.text || '') }]
    })),
    { role: 'user', parts: [{ text: rewritten || rawText }] }
  ];

  try {
    const out = await callGemini(keys, { contents, mode: 'auto' });
    return { text: cleanMath(out.text), provider: out.provider, model: out.model };
  } catch (e) {
    console.warn('Gemini text failed, using Groq:', e.message);
  }

  const g = await callGroq([
    { role: 'system', content: sys },
    ...history.map(h => ({
      role: h.role === 'assistant' ? 'assistant' : 'user',
      content: String(h.text || '')
    })),
    { role: 'user', content: rewritten || rawText }
  ]);
  return { text: cleanMath(g.text), provider: g.provider, model: g.model };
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

    const history = Array.isArray(body.history) ? body.history.slice(-8) : [];
    const keys = getGeminiKeys();

    const intent = await analyzeIntent(keys, rawText, history);

    let selectedImages = [];
    let textAnswer = '';

    if (intent.intent === 'image' && intent.image_query) {
      const candidates = await searchPixabayCandidates(intent.image_query, 10);
      selectedImages = await verifyImagesWithGemini(keys, rawText, candidates);

      if (!selectedImages.length) {
        selectedImages = buildFallbackImages(intent.image_query);
      }

      textAnswer = `Here ${selectedImages.length > 1 ? 'are' : 'is'} the image${selectedImages.length > 1 ? 's' : ''} for **${intent.image_query}**.`;
    } else {
      const out = await generateTextAnswer(keys, {
        rawText,
        rewritten: intent.rewritten_user_text,
        history
      });
      textAnswer = out.text;
    }

    res.json({
      text: textAnswer,
      images: selectedImages,
      provider: 'forge'
    });
  } catch (e) {
    console.error('ASK ERROR:', e);
    res.status(502).json({ error: 'Service temporarily unavailable.' });
  }
});

/* ---------- START ---------- */
const port = Number(process.env.PORT || 10000);
app.listen(port, '0.0.0.0', () => {
  console.log(`Forge Astral listening on ${port}`);
  console.log(`Gemini keys: ${getGeminiKeys().length}, Groq: ${!!getGroqKey()}, Pixabay: ${!!getPixabayKey()}`);
});