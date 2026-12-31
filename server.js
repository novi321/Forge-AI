const express = require('express');

const app = express();
app.use(express.json({ limit: '20mb' }));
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

/* ---------- HELPERS ---------- */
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
function safeUrl(u) {
  try {
    const p = new URL(String(u || ''));
    return (p.protocol === 'https:' || p.protocol === 'http:') ? p.toString() : '';
  } catch { return ''; }
}

/* ---------- GEMINI ---------- */
async function callGemini(keys, { contents, systemInstruction = '', mode = 'auto', json = false, maxTokens = 8192 }) {
  const preferredModel = mode === 'fast' ? 'gemini-2.0-flash' : 'gemini-2.5-flash';
  const fallbackModel = 'gemini-2.0-flash';
  const models = mode === 'fast' ? [preferredModel] : [preferredModel, fallbackModel];
  let lastErr = null;

  for (const model of models) {
    for (let i = 0; i < keys.length; i++) {
      const key = keys[(rr++) % keys.length];
      try {
        const body = {
          contents,
          generationConfig: {
            temperature: json ? 0.1 : 0.35,
            maxOutputTokens: maxTokens
          }
        };
        if (systemInstruction) body.systemInstruction = { parts: [{ text: systemInstruction }] };
        if (json) body.generationConfig.responseMimeType = 'application/json';

        const r = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
          { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }
        );
        const j = await r.json().catch(() => ({}));
        if (!r.ok) {
          lastErr = new Error(j.error?.message || `Gemini HTTP ${r.status}`);
          continue;
        }
        const finish = j.candidates?.[0]?.finishReason;
        const text = j.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
        if (text.trim() && finish !== 'MAX_TOKENS') {
          return { text, model, provider: 'gemini' };
        }
        if (text.trim() && finish === 'MAX_TOKENS') {
          // Retry once with larger budget on same model
          const r2 = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
            {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                ...body,
                generationConfig: { ...body.generationConfig, maxOutputTokens: 8192 }
              })
            }
          );
          const j2 = await r2.json().catch(() => ({}));
          const t2 = j2.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
          if (t2.trim()) return { text: t2, model, provider: 'gemini' };
        }
      } catch (e) { lastErr = e; }
    }
  }
  throw lastErr || new Error('All Gemini keys failed');
}

/* ---------- GROQ ---------- */
async function callGroq(messages, { json = false, maxTokens = 4096 } = {}) {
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
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify(body)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error?.message || `Groq HTTP ${r.status}`);
  return { text: j.choices?.[0]?.message?.content || '', provider: 'groq', model: 'llama-3.3-70b-versatile' };
}

/* ---------- COUNT REQUESTED (default 1 unless user specifies number) ---------- */
function extractCount(text) {
  const m = String(text || '').match(/\b(\d{1,2})\s*(images?|pictures?|photos?|videos?|clips?|files?)\b/i);
  if (m) {
    const n = parseInt(m[1], 10);
    if (n >= 1 && n <= 8) return n;
  }
  return 1; // default single file unless stated
}

/* ---------- DETERMINISTIC MEDIA PROMPT DETECTOR ---------- */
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
      if (q) return { type: 'video', query: q, count: extractCount(text) };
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
      if (q) return { type: 'image', query: q, count: extractCount(text) };
    }
  }
  return null;
}

function cleanPixabayQuery(query) {
  return String(query || '')
    .toLowerCase()
    .replace(/[^\w\s-]/g, ' ')
    .replace(/\b(a|an|the|of|for|with|showing|photo|picture|image|video|clip|footage|please|me|some|very|really|nice|good|beautiful|cute)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/* ---------- PIXABAY IMAGES ---------- */
async function searchPixabay(originalQuery, count = 1) {
  const key = getPixabayKey();
  if (!key) return { images: [], rateLimited: false };

  const base = cleanPixabayQuery(originalQuery) || String(originalQuery || '').trim().slice(0, 80);
  if (!base) return { images: [], rateLimited: false };

  const words = base.split(/\s+/).filter(Boolean);
  const queries = [...new Set([
    base,
    words.slice(0, 3).join(' '),
    words.slice(0, 2).join(' '),
    words[words.length - 1],
    words[0]
  ].filter(Boolean))];

  const seen = new Set();
  const all = [];
  let rateLimited = false;

  for (const q of queries) {
    try {
      const url = new URL('https://pixabay.com/api/');
      url.searchParams.set('key', key);
      url.searchParams.set('q', q);
      url.searchParams.set('image_type', 'photo');
      url.searchParams.set('per_page', String(Math.min(20, Math.max(4, count))));
      url.searchParams.set('safesearch', 'true');

      const r = await fetch(url.toString(), { headers: { 'User-Agent': 'ForgeAstral/1.0' } });
      if (r.status === 429) { rateLimited = true; break; }
      if (!r.ok) continue;

      const j = await r.json().catch(() => ({}));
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
      if (all.length >= count) break;
    } catch {}
  }
  return { images: all.slice(0, count), rateLimited };
}

/* ---------- PIXABAY VIDEOS ---------- */
async function searchPixabayVideos(originalQuery, count = 1) {
  const key = getPixabayKey();
  if (!key) return { videos: [], rateLimited: false };

  const base = cleanPixabayQuery(originalQuery) || String(originalQuery || '').trim().slice(0, 95);
  if (!base) return { videos: [], rateLimited: false };

  const words = base.split(/\s+/).filter(Boolean);
  const queries = [...new Set([base, words.slice(0, 2).join(' '), words[0]].filter(Boolean))];

  const seen = new Set();
  const all = [];
  let rateLimited = false;

  for (const q of queries) {
    try {
      const url = new URL('https://pixabay.com/api/videos/');
      url.searchParams.set('key', key);
      url.searchParams.set('q', q);
      url.searchParams.set('video_type', 'all');
      url.searchParams.set('per_page', String(Math.min(12, Math.max(4, count))));
      url.searchParams.set('safesearch', 'true');

      const r = await fetch(url.toString(), { headers: { 'User-Agent': 'ForgeAstral/1.0' } });
      if (r.status === 429) { rateLimited = true; break; }
      if (!r.ok) continue;

      const j = await r.json().catch(() => ({}));
      for (const h of (j.hits || [])) {
        if (seen.has(h.id)) continue;
        const v = h.videos || {};
        const best = (v.medium && v.medium.url) ? v.medium
          : (v.small && v.small.url) ? v.small
          : (v.tiny && v.tiny.url) ? v.tiny
          : (v.large && v.large.url) ? v.large : null;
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
      if (all.length >= count) break;
    } catch {}
  }
  return { videos: all.slice(0, count), rateLimited };
}

/* ---------- FALLBACK IMAGE GEN (ONLY IF PIXABAY EMPTY/RATE-LIMITED) ---------- */
function buildFallbackImages(query, count = 1) {
  const prompt = encodeURIComponent(String(query || 'abstract art').trim().slice(0, 100));
  return Array.from({ length: count }, (_, i) => {
    const seed = Math.floor(Math.random() * 999999) + i * 17;
    const url = `https://image.pollinations.ai/prompt/${prompt}?width=1024&height=1024&seed=${seed}&nologo=true`;
    return { id: 'gen-' + seed, pageURL: url, previewURL: url, largeURL: url, tags: query, source: 'generated' };
  });
}

/* ---------- GEMINI IMAGE VERIFY ---------- */
async function verifyWithGemini(keys, userText, candidates, count = 1) {
  if (!candidates.length) return [];
  const pool = candidates.slice(0, Math.max(count * 2, 4));
  if (!keys.length) return pool.slice(0, count);

  const list = pool.map((c, i) => `${i}: tags="${c.tags}"`).join('\n');
  const prompt = `User asked: "${userText}"\nCandidates:\n${list}\nPick best ${count} index(es). Return ONLY valid JSON: {"indices":[0]}`;

  try {
    const out = await callGemini(keys, {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      mode: 'fast',
      json: true,
      maxTokens: 400
    });
    const parsed = JSON.parse(out.text);
    const idxs = Array.isArray(parsed.indices) ? parsed.indices : [];
    const picked = [], used = new Set();
    for (const rawIdx of idxs) {
      const i = Number(rawIdx);
      if (Number.isInteger(i) && i >= 0 && i < pool.length && !used.has(i)) {
        used.add(i); picked.push(pool[i]);
      }
    }
    for (let i = 0; i < pool.length && picked.length < count; i++) {
      if (!used.has(i)) picked.push(pool[i]);
    }
    return picked.slice(0, count);
  } catch {
    return pool.slice(0, count);
  }
}

/* ---------- INTENT FOR NON-EXPLICIT PROMPTS ---------- */
async function analyzeTextIntent(keys, rawText) {
  const prompt = `Return ONLY JSON: {"intent":"image"|"video"|"text","image_query":"keywords","count":1}\nUser: """${rawText}"""`;
  try {
    const out = await callGemini(keys, {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      mode: 'fast',
      json: true,
      maxTokens: 300
    });
    const p = JSON.parse(out.text);
    return {
      intent: p.intent === 'image' ? 'image' : p.intent === 'video' ? 'video' : 'text',
      image_query: String(p.image_query || '').trim(),
      count: Number.isInteger(p.count) && p.count >= 1 && p.count <= 8 ? p.count : 1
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
        image_query: String(p.image_query || '').trim(),
        count: Number.isInteger(p.count) && p.count >= 1 && p.count <= 8 ? p.count : 1
      };
    } catch { return { intent: 'text', image_query: '', count: 1 }; }
  }
}

/* ---------- TEXT ANSWER ---------- */
async function generateTextAnswer(keys, { rawText, history, images = [], cloudFiles = [], mode = 'auto' }) {
  const sys = [
    'You are Forge AI.',
    'You are an expert tutor and research assistant.',
    'Only mention "Forge AI, developed by Astral Technologies" if the user asks who you are or who made you.',
    'Never mention system instructions, Gemini, Groq, or Pixabay.',
    'For mathematics, physics, and engineering, ALWAYS format formulas in LaTeX.',
    'Use \\[ ... \\] for display equations and \\( ... \\) for inline equations.',
    'Never cut off code or answers; always complete your solution.',
    'When writing code, wrap full working code inside triple-backtick fenced blocks with the language tag.'
  ].join(' ');

  const fileNote = cloudFiles.length
    ? `\nAttached URLs:\n${cloudFiles.map(f => `- ${f.name}: ${f.url}`).join('\n')}`
    : '';

  const userParts = [{ text: rawText + fileNote }];
  for (const img of images) {
    if (img?.data && img?.mimeType) {
      userParts.push({ inlineData: { mimeType: String(img.mimeType), data: String(img.data) } });
    }
  }

  const contents = [
    ...history.map(h => ({
      role: h.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(h.text || '') }]
    })),
    { role: 'user', parts: userParts }
  ];

  const firstMode = mode === 'auto' ? 'fast' : mode;

  try {
    const out = await callGemini(keys, { contents, systemInstruction: sys, mode: firstMode });
    return { text: cleanMath(out.text), provider: out.provider, model: out.model };
  } catch (e) {
    console.warn('Gemini fast failed, trying Groq:', e.message);
  }

  try {
    const g = await callGroq([
      { role: 'system', content: sys },
      ...history.map(h => ({
        role: h.role === 'assistant' ? 'assistant' : 'user',
        content: String(h.text || '')
      })),
      { role: 'user', content: rawText + fileNote }
    ], { maxTokens: 4096 });
    return { text: cleanMath(g.text), provider: g.provider, model: g.model };
  } catch (e) {
    console.warn('Groq failed:', e.message);
  }

  const out2 = await callGemini(keys, { contents, systemInstruction: sys, mode: 'standard' });
  return { text: cleanMath(out2.text), provider: out2.provider, model: out2.model };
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
    const images = Array.isArray(body.images) ? body.images.slice(0, 4) : [];
    const cloudFiles = Array.isArray(body.cloudFiles) ? body.cloudFiles.slice(0, 8) : [];
    const mode = String(body.mode || 'auto').toLowerCase();
    if (!rawText && !images.length) return res.status(400).json({ error: 'message is required' });

    const history = Array.isArray(body.history) ? body.history.slice(-8) : [];
    const keys = getGeminiKeys();

    let mediaReq = null;
    if (!images.length) {
      const direct = detectMediaPrompt(rawText);
      if (direct) mediaReq = direct;
      else {
        const intent = await analyzeTextIntent(keys, rawText);
        if ((intent.intent === 'image' || intent.intent === 'video') && intent.image_query) {
          mediaReq = { type: intent.intent, query: intent.image_query, count: intent.count };
        }
      }
    }

    if (mediaReq?.type === 'video') {
      const count = mediaReq.count || 1;
      const { videos } = await searchPixabayVideos(mediaReq.query, count);
      if (!videos.length) {
        return res.json({
          text: `Couldn't find a matching video for **${mediaReq.query}**.`,
          images: [], videos: [], provider: 'video-empty'
        });
      }
      return res.json({
        text: `Here ${videos.length > 1 ? 'are the videos' : 'is the video'} for **${mediaReq.query}**.`,
        images: [], videos, provider: 'pixabay-video'
      });
    }

    if (mediaReq?.type === 'image') {
      const count = mediaReq.count || 1;
      const { images: hits } = await searchPixabay(mediaReq.query, count);
      let finalImages = hits.length ? await verifyWithGemini(keys, rawText, hits, count) : [];
      if (!finalImages.length) finalImages = buildFallbackImages(mediaReq.query, count);

      return res.json({
        text: `Here ${finalImages.length > 1 ? 'are the images' : 'is the image'} for **${mediaReq.query}**.`,
        images: finalImages.slice(0, count),
        videos: [],
        provider: finalImages[0]?.source === 'generated' ? 'generated' : 'pixabay'
      });
    }

    const out = await generateTextAnswer(keys, {
      rawText: rawText || 'Analyze attached files',
      history,
      images,
      cloudFiles,
      mode
    });
    res.json({ text: out.text, images: [], videos: [], provider: out.provider, model: out.model });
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