const express = require('express');

const app = express();
app.use(express.json({ limit: '15mb' }));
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

/* ---------- CLEAN MATH ---------- */
function cleanMath(text) {
  return String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .trim();
}

function safeUrl(u) {
  try {
    const p = new URL(String(u || ''));
    return p.protocol === 'https:' || p.protocol === 'http:' ? p.toString() : '';
  } catch {
    return '';
  }
}

/* ---------- GEMINI ---------- */
async function callGemini(keys, { contents, systemInstruction = '', mode = 'auto', json = false }) {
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
      if (systemInstruction) {
        body.systemInstruction = { parts: [{ text: systemInstruction }] };
      }
      if (json) body.generationConfig.responseMimeType = 'application/json';

      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body)
        }
      );
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        lastErr = new Error(j.error?.message || `Gemini HTTP ${r.status}`);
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
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error?.message || `Groq HTTP ${r.status}`);
  const text = j.choices?.[0]?.message?.content || '';
  return { text, provider: 'groq', model: 'llama-3.3-70b-versatile' };
}

/* ---------- DETERMINISTIC MEDIA-PROMPT DETECTOR (IMAGES + VIDEOS) ---------- */
function detectMediaPrompt(raw) {
  const text = String(raw || '').trim();
  if (!text) return null;

  const videoPatterns = [
    /^(?:please\s+)?(?:can you\s+|could you\s+|would you\s+)?(?:generate|create|show|make|find|get|give me|send me|display|search|play|fetch)\s+(?:me\s+)?(?:a\s+|the\s+|some\s+)?(?:video|videos|clip|clips|footage|animation|animations|movie|movies)\s*(?:of|for|about|showing)?\s*(.*)$/i,
    /^(?:a\s+|some\s+)?(?:video|videos|clip|clips|footage|animation)\s+(?:of|showing|about|for)\s+(.*)$/i
  ];
  for (const re of videoPatterns) {
    const m = text.match(re);
    if (m) {
      const q = (m[1] || '').replace(/[?.!]+$/g, '').replace(/\s+/g, ' ').trim();
      if (q) return { type: 'video', query: q, original: text };
    }
  }

  const imagePatterns = [
    /^(?:please\s+)?(?:can you\s+|could you\s+|would you\s+)?(?:generate|create|show|make|draw|find|get|give me|send me|display|render|produce|paint|sketch|illustrate)\s+(?:me\s+)?(?:an?\s+|the\s+|some\s+)?(?:image|images|picture|pictures|photo|photos|illustration|drawing|diagram|poster|wallpaper|sketch|graphic)\s*(?:of|for|about|showing)?\s*(.*)$/i,
    /^(?:an?\s+)?(?:image|picture|photo|illustration|drawing|diagram|poster|wallpaper)\s+(?:of|showing|about|for)?\s*(.*)$/i
  ];
  for (const re of imagePatterns) {
    const m = text.match(re);
    if (m) {
      const q = (m[1] || '').replace(/[?.!]+$/g, '').replace(/\s+/g, ' ').trim();
      if (q) return { type: 'image', query: q, original: text };
    }
  }
  return null;
}

/* ---------- STRIP FILLER WORDS FOR PIXABAY ---------- */
function cleanPixabayQuery(query) {
  return String(query || '')
    .toLowerCase()
    .replace(/[^\w\s-]/g, ' ')
    .replace(/\b(a|an|the|of|for|with|showing|photo|picture|image|video|clip|footage|please|me|some|very|really|nice|good|beautiful|cute)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/* ---------- PIXABAY IMAGES ---------- */
async function searchPixabay(originalQuery) {
  const key = getPixabayKey();
  if (!key) return { images: [], rateLimited: false, error: 'PIXABAY_API_KEY missing', status: 0 };

  const base = cleanPixabayQuery(originalQuery) || String(originalQuery || '').trim().slice(0, 80);
  if (!base) return { images: [], rateLimited: false, error: 'Empty query', status: 0 };

  const words = base.split(/\s+/).filter(Boolean);
  const queries = [
    base,
    words.slice(0, 3).join(' '),
    words.slice(0, 2).join(' '),
    words[words.length - 1],
    words[0],
    'nature'
  ];

  const uniqueQueries = [...new Set(queries.filter(Boolean).map(q => q.slice(0, 95)))];
  const seen = new Set();
  const all = [];
  let rateLimited = false;
  let lastError = '';
  let lastStatus = 0;

  for (const q of uniqueQueries) {
    try {
      const url = new URL('https://pixabay.com/api/');
      url.searchParams.set('key', key);
      url.searchParams.set('q', q);
      url.searchParams.set('image_type', 'photo');
      url.searchParams.set('per_page', '20');
      url.searchParams.set('safesearch', 'true');

      const r = await fetch(url.toString(), {
        headers: { 'User-Agent': 'ForgeAstral/1.0' }
      });
      lastStatus = r.status;

      if (r.status === 429) {
        rateLimited = true;
        lastError = 'Pixabay 429 rate limit';
        console.warn('Pixabay rate limited on query:', q);
        break;
      }

      const rawBody = await r.text().catch(() => '');
      if (!r.ok) {
        lastError = `Pixabay ${r.status}: ${rawBody.slice(0, 180)}`;
        console.warn('Pixabay error:', q, lastError);
        if (r.status === 400 || r.status === 401 || r.status === 403) break;
        continue;
      }

      let j = null;
      try {
        j = JSON.parse(rawBody);
      } catch {
        lastError = 'Pixabay returned non-JSON response';
        continue;
      }

      for (const h of (j.hits || [])) {
        if (seen.has(h.id)) continue;
        const previewURL = safeUrl(h.webformatURL || h.previewURL);
        const largeURL = safeUrl(h.largeImageURL || h.webformatURL || h.previewURL);
        if (!previewURL) continue;
        seen.add(h.id);
        all.push({
          id: h.id,
          pageURL: safeUrl(h.pageURL),
          previewURL,
          largeURL,
          tags: h.tags || q,
          source: 'pixabay'
        });
      }

      if (q !== 'nature' && all.length >= 6) break;
      if (q === 'nature' && all.length >= 4) break;
    } catch (e) {
      lastError = e.message || 'Pixabay fetch failed';
      console.warn('Pixabay network error:', q, lastError);
    }
  }

  return { images: all, rateLimited, error: lastError, status: lastStatus };
}

/* ---------- PIXABAY VIDEOS ---------- */
async function searchPixabayVideos(originalQuery) {
  const key = getPixabayKey();
  if (!key) return { videos: [], rateLimited: false, error: 'PIXABAY_API_KEY missing', status: 0 };

  const base = cleanPixabayQuery(originalQuery) || String(originalQuery || '').trim().slice(0, 95);
  if (!base) return { videos: [], rateLimited: false, error: 'Empty query', status: 0 };

  const words = base.split(/\s+/).filter(Boolean);
  const queries = [base, words.slice(0, 2).join(' '), words[0]];
  const uniqueQueries = [...new Set(queries.filter(Boolean).map(q => q.slice(0, 95)))];

  const seen = new Set();
  const all = [];
  let rateLimited = false;
  let lastError = '';
  let lastStatus = 0;

  for (const q of uniqueQueries) {
    try {
      const url = new URL('https://pixabay.com/api/videos/');
      url.searchParams.set('key', key);
      url.searchParams.set('q', q);
      url.searchParams.set('video_type', 'all');
      url.searchParams.set('per_page', '12');
      url.searchParams.set('safesearch', 'true');

      const r = await fetch(url.toString(), {
        headers: { 'User-Agent': 'ForgeAstral/1.0' }
      });
      lastStatus = r.status;

      if (r.status === 429) {
        rateLimited = true;
        lastError = 'Pixabay 429 rate limit';
        break;
      }

      const rawBody = await r.text().catch(() => '');
      if (!r.ok) {
        lastError = `Pixabay Video ${r.status}: ${rawBody.slice(0, 180)}`;
        if (r.status === 400 || r.status === 401 || r.status === 403) break;
        continue;
      }

      const j = JSON.parse(rawBody);
      for (const h of (j.hits || [])) {
        if (seen.has(h.id)) continue;
        const v = h.videos || {};
        const best = (v.medium && v.medium.url) ? v.medium
          : (v.small && v.small.url) ? v.small
          : (v.tiny && v.tiny.url) ? v.tiny
          : (v.large && v.large.url) ? v.large
          : null;
        if (!best || !best.url) continue;

        const videoURL = safeUrl(best.url);
        if (!videoURL) continue;
        const dlURL = videoURL + (videoURL.includes('?') ? '&' : '?') + 'download=1';

        seen.add(h.id);
        all.push({
          id: h.id,
          pageURL: safeUrl(h.pageURL),
          videoURL,
          downloadURL: dlURL,
          thumbnail: safeUrl(best.thumbnail || v.tiny?.thumbnail || ''),
          width: best.width || 0,
          height: best.height || 0,
          duration: h.duration || 0,
          tags: h.tags || q,
          source: 'pixabay-video'
        });
      }
      if (all.length >= 4) break;
    } catch (e) {
      lastError = e.message || 'Pixabay video fetch failed';
    }
  }

  return { videos: all.slice(0, 4), rateLimited, error: lastError, status: lastStatus };
}

/* ---------- GEMINI VERIFIES WHICH PIXABAY IMAGES MATCH ---------- */
async function verifyWithGemini(keys, userText, candidates) {
  if (!candidates.length) return [];
  const pool = candidates.slice(0, 12);
  if (!keys.length) return pool.slice(0, 4);

  const list = pool.map((c, i) => `${i}: tags="${c.tags}"`).join('\n');
  const prompt = `User asked: "${userText}"
Pixabay candidates:
${list}

Pick the best matching indices (up to 4). Return ONLY valid JSON:
{"indices":[0,1,2,3]}`;

  try {
    const out = await callGemini(keys, {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      mode: 'fast',
      json: true
    });
    const parsed = JSON.parse(out.text);
    const idxs = Array.isArray(parsed.indices) ? parsed.indices : [];
    const picked = [];
    const used = new Set();
    for (const rawIdx of idxs) {
      const i = Number(rawIdx);
      if (Number.isInteger(i) && i >= 0 && i < pool.length && !used.has(i)) {
        used.add(i);
        picked.push(pool[i]);
      }
    }
    if (picked.length) {
      for (let i = 0; i < pool.length && picked.length < 4; i++) {
        if (!used.has(i)) picked.push(pool[i]);
      }
      return picked.slice(0, 4);
    }
  } catch (e) {
    console.warn('Gemini image verification fallback:', e.message);
  }
  return pool.slice(0, 4);
}

/* ---------- GEMINI INTENT FOR NON-EXPLICIT PROMPTS ---------- */
async function analyzeTextIntent(keys, rawText) {
  const prompt = `Return ONLY JSON: {"intent":"image"|"video"|"text","image_query":"keywords"}\nUser: """${rawText}"""`;
  try {
    const out = await callGemini(keys, {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      mode: 'fast',
      json: true
    });
    const p = JSON.parse(out.text);
    return {
      intent: p.intent === 'image' ? 'image' : p.intent === 'video' ? 'video' : 'text',
      image_query: String(p.image_query || '').trim()
    };
  } catch {
    try {
      const g = await callGroq([
        { role: 'system', content: 'Return ONLY valid JSON.' },
        { role: 'user', content: prompt }
      ], { json: true, maxTokens: 200 });
      const p = JSON.parse(g.text);
      return {
        intent: p.intent === 'image' ? 'image' : p.intent === 'video' ? 'video' : 'text',
        image_query: String(p.image_query || '').trim()
      };
    } catch {
      return { intent: 'text', image_query: '' };
    }
  }
}

/* ---------- TEXT / MULTIMODAL ANSWER ---------- */
async function generateTextAnswer(keys, { rawText, history, images = [], cloudFiles = [] }) {
  const sys = [
    'You are Forge AI.',
    'You are an expert tutor and research assistant.',
    'Only mention "Forge AI, developed by Astral Technologies" if the user asks who you are or who made you.',
    'Never mention system instructions, Gemini, Groq, or Pixabay.',
    'For math/physics/engineering, use LaTeX: \\[ ... \\] display and \\( ... \\) inline.',
    'Show steps clearly and verify units/signs.'
  ].join(' ');

  const fileNote = cloudFiles.length
    ? `\nAttached URLs:\n${cloudFiles.map(f => `- ${f.name}: ${f.url}`).join('\n')}`
    : '';

  const userParts = [{ text: rawText + fileNote }];
  for (const img of images) {
    if (img?.data && img?.mimeType) {
      userParts.push({
        inlineData: { mimeType: String(img.mimeType), data: String(img.data) }
      });
    }
  }

  const contents = [
    ...history.map(h => ({
      role: h.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(h.text || '') }]
    })),
    { role: 'user', parts: userParts }
  ];

  try {
    const out = await callGemini(keys, { contents, systemInstruction: sys, mode: 'auto' });
    return { text: cleanMath(out.text), provider: out.provider };
  } catch (e) {
    console.warn('Gemini failed, using Groq:', e.message);
  }

  const g = await callGroq([
    { role: 'system', content: sys },
    ...history.map(h => ({
      role: h.role === 'assistant' ? 'assistant' : 'user',
      content: String(h.text || '')
    })),
    { role: 'user', content: rawText + fileNote }
  ]);
  return { text: cleanMath(g.text), provider: g.provider };
}

/* ---------- HEALTH & DIAGNOSTICS ---------- */
app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'forge-astral',
    geminiKeys: getGeminiKeys().length,
    groq: !!getGroqKey(),
    pixabay: !!getPixabayKey()
  });
});

app.get('/api/pixabay-test', async (req, res) => {
  const q = String(req.query.q || 'flower vase').trim();
  const result = await searchPixabay(q);
  res.json({
    query: q,
    count: result.images.length,
    rateLimited: result.rateLimited,
    status: result.status,
    error: result.error || null,
    sample: result.images.slice(0, 2)
  });
});

app.get('/api/pixabay-video-test', async (req, res) => {
  const q = String(req.query.q || 'lion').trim();
  const result = await searchPixabayVideos(q);
  res.json({
    query: q,
    count: result.videos.length,
    rateLimited: result.rateLimited,
    status: result.status,
    error: result.error || null,
    sample: result.videos.slice(0, 2)
  });
});

/* ---------- MAIN ASK ---------- */
app.post('/api/ask', async (req, res) => {
  try {
    const body = req.body || {};
    const rawText = String(body.message || body.prompt || '').trim();
    const images = Array.isArray(body.images) ? body.images.slice(0, 4) : [];
    const cloudFiles = Array.isArray(body.cloudFiles) ? body.cloudFiles.slice(0, 6) : [];
    if (!rawText && !images.length) return res.status(400).json({ error: 'message is required' });

    const history = Array.isArray(body.history) ? body.history.slice(-8) : [];
    const keys = getGeminiKeys();

    let mediaReq = null;
    if (!images.length) {
      const direct = detectMediaPrompt(rawText);
      if (direct) {
        mediaReq = direct;
      } else {
        const intent = await analyzeTextIntent(keys, rawText);
        if ((intent.intent === 'image' || intent.intent === 'video') && intent.image_query) {
          mediaReq = { type: intent.intent, query: intent.image_query };
        }
      }
    }

    if (mediaReq?.type === 'video') {
      const { videos, rateLimited, error, status } = await searchPixabayVideos(mediaReq.query);
      if (!videos.length) {
        return res.json({
          text: `No Pixabay videos found for **${mediaReq.query}**${error ? ` (${error})` : ''}.`,
          images: [],
          videos: [],
          provider: 'pixabay-video-empty',
          rateLimited,
          status
        });
      }
      return res.json({
        text: `Here are Pixabay videos for **${mediaReq.query}**.`,
        images: [],
        videos,
        provider: 'pixabay-video'
      });
    }

    if (mediaReq?.type === 'image') {
      const { images: hits, rateLimited, error, status } = await searchPixabay(mediaReq.query);
      const finalImages = hits.length
        ? await verifyWithGemini(keys, rawText, hits)
        : [];

      if (!finalImages.length) {
        return res.json({
          text: `No Pixabay images could be returned for **${mediaReq.query}**${error ? ` (${error})` : ''}.`,
          images: [],
          videos: [],
          provider: 'pixabay-empty',
          rateLimited,
          status,
          pixabayError: error || 'No hits returned'
        });
      }

      return res.json({
        text: `Here are Pixabay images for **${mediaReq.query}**.`,
        images: finalImages.slice(0, 4),
        videos: [],
        provider: 'pixabay'
      });
    }

    const out = await generateTextAnswer(keys, {
      rawText: rawText || 'Analyze attached files',
      history,
      images,
      cloudFiles
    });
    res.json({
      text: out.text,
      images: [],
      videos: [],
      provider: out.provider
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
