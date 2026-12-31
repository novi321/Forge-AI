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
    .trim();
}
function safeUrl(u) {
  try {
    const p = new URL(String(u || ''));
    return (p.protocol === 'https:' || p.protocol === 'http:') ? p.toString() : '';
  } catch { return ''; }
}
function parseJsonLoose(s) {
  let t = String(s || '').trim();
  t = t.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) t = t.slice(a, b + 1);
  return JSON.parse(t);
}
async function fetchTimeout(url, opts = {}, ms = 14000) {
  const ctl = new AbortController();
  const id = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, { ...opts, signal: ctl.signal });
  } finally {
    clearTimeout(id);
  }
}

/* ---------- GEMINI ---------- */
async function geminiOnce(key, model, body, timeout = 14000) {
  const r = await fetchTimeout(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
    { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) },
    timeout
  );
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const err = new Error(j.error?.message || `Gemini HTTP ${r.status}`);
    err.status = r.status;
    throw err;
  }
  const cand = j.candidates?.[0];
  const text = cand?.content?.parts?.map(p => p.text || '').join('') || '';
  if (!text.trim()) throw new Error('Empty Gemini response');
  return { text, model, provider: 'gemini', finish: cand?.finishReason };
}

async function callGemini(keys, { contents, systemInstruction = '', mode = 'auto', json = false, maxTokens = 8192 }) {
  if (!keys.length) throw new Error('No Gemini keys');
  const models = mode === 'enhanced'
    ? ['gemini-3.8-flash', 'gemini-3.5-flash-lite']
    : ['gemini-3.5-flash-lite', 'gemini-3.8-flash'];
  let lastErr = null;

  for (const model of models) {
    const body = {
      contents,
      generationConfig: { temperature: json ? 0.1 : 0.35, maxOutputTokens: maxTokens }
    };
    if (systemInstruction) body.systemInstruction = { parts: [{ text: systemInstruction }] };
    if (json) body.generationConfig.responseMimeType = 'application/json';

    const start = rr % keys.length;
    rr = (rr + 1) % keys.length;

    for (let offset = 0; offset < keys.length; offset++) {
      const idx = (start + offset) % keys.length;
      const k = keys[idx];
      try {
        return await geminiOnce(k, model, body);
      } catch (e) {
        lastErr = e;
        console.warn(`Gemini [${model}] key#${idx + 1} failed (${e.status || 'err'}): ${e.message}`);
        if (e.status === 404 || e.status === 429 || /quota|rate[- ]?limit|exceeded|not found/i.test(e.message)) {
          break;
        }
      }
    }
  }
  throw lastErr || new Error('All Gemini keys failed');
}

/* ---------- GROQ ---------- */
async function callGroq(messages, { json = false, maxTokens = 4096 } = {}) {
  const key = getGroqKey();
  if (!key) throw new Error('GROQ_API_KEY missing');

  const envModel = String(process.env.GROQ_MODEL || '').trim();
  const models = [...new Set([
    envModel || 'openai/gpt-oss-120b',
    'openai/gpt-oss-120b',
    'openai/gpt-oss-20b',
    'llama-3.3-70b-versatile'
  ].filter(Boolean))];

  let lastErr = null;
  for (const model of models) {
    const body = {
      model,
      temperature: json ? 0.1 : 0.35,
      max_tokens: Math.min(maxTokens, 4096),
      messages
    };
    if (json) body.response_format = { type: 'json_object' };

    const r = await fetchTimeout('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify(body)
    }, 14000);

    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = j.error?.message || `Groq HTTP ${r.status}`;
      console.warn(`Groq [${model}] failed (${r.status}): ${msg}`);
      if (/max_tokens|too large|tokens/i.test(msg) && body.max_tokens > 2048) {
        return callGroq(messages, { json, maxTokens: 2048 });
      }
      lastErr = new Error(`Groq (${model}): ${msg}`);
      if (r.status === 404 || /model|decommission|not found/i.test(msg)) continue;
      throw lastErr;
    }

    const text = j.choices?.[0]?.message?.content || '';
    if (!text.trim()) {
      lastErr = new Error(`Empty Groq response (${model})`);
      continue;
    }
    return { text, provider: 'groq', model };
  }
  throw lastErr || new Error('All Groq models failed');
}

/* ---------- RACE GEMINI + GROQ (with clear error logging) ---------- */
async function raceAI(keys, { contents, groqMessages, mode = 'fast', json = false, maxTokens = 8192, systemInstruction = '' }) {
  const tasks = [];
  if (keys.length) {
    tasks.push(
      callGemini(keys, { contents, systemInstruction, mode, json, maxTokens })
        .catch(e => { console.warn('raceAI [Gemini] failed:', e.message); throw e; })
    );
  }
  if (getGroqKey()) {
    tasks.push(
      callGroq(groqMessages, { json, maxTokens })
        .catch(e => { console.warn('raceAI [Groq] failed:', e.message); throw e; })
    );
  }
  if (!tasks.length) throw new Error('No AI keys configured');
  try {
    return await Promise.any(tasks);
  } catch (e) {
    const msgs = (e?.errors || [e]).map(err => err?.message || String(err));
    throw new Error(msgs.join(' | '));
  }
}

/* ---------- MEDIA PROMPT DETECTOR ---------- */
function extractCount(text) {
  const m = String(text || '').match(/\b(\d{1,2})\s*(images?|pictures?|photos?|illustrations?|videos?|clips?|files?)\b/i);
  if (m) {
    const n = parseInt(m[1], 10);
    if (n >= 1 && n <= 8) return n;
  }
  return 1;
}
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
    /^(?:an?\s+)?(?:image|picture|photo|illustration|drawing|diagram|poster|wallpaper)\s+(?:of|showing|about|for)?\s*(.*)$/i,
    /^(?:draw|sketch|paint|illustrate)\s+(?:me\s+)?(?:an?\s+|the\s+)?(.*)$/i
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
  if (!key) return { candidates: [], rateLimited: false };

  const base = cleanPixabayQuery(originalQuery) || String(originalQuery || '').trim().slice(0, 80);
  if (!base) return { candidates: [], rateLimited: false };

  const words = base.split(/\s+/).filter(Boolean);
  const queries = [...new Set([
    base,
    words.slice(0, 3).join(' '),
    words.slice(0, 2).join(' '),
    words[words.length - 1],
    words[0],
    'nature'
  ].filter(Boolean).map(q => q.slice(0, 95)))];

  const seen = new Set();
  const all = [];
  let rateLimited = false;
  const perPage = Math.min(20, Math.max(6, count * 3));

  for (const q of queries) {
    try {
      const url = new URL('https://pixabay.com/api/');
      url.searchParams.set('key', key);
      url.searchParams.set('q', q);
      url.searchParams.set('image_type', 'photo');
      url.searchParams.set('per_page', String(perPage));
      url.searchParams.set('safesearch', 'true');

      const r = await fetchTimeout(url.toString(), { headers: { 'User-Agent': 'ForgeAstral/1.0' } }, 8000);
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
        if (all.length >= 12) break;
      }
      if (all.length >= Math.max(6, count * 2)) break;
    } catch {}
  }
  return { candidates: all.slice(0, 12), rateLimited };
}

/* ---------- PIXABAY VIDEOS ---------- */
async function searchPixabayVideos(originalQuery, count = 1) {
  const key = getPixabayKey();
  if (!key) return { videos: [], rateLimited: false };

  const base = cleanPixabayQuery(originalQuery) || String(originalQuery || '').trim().slice(0, 95);
  if (!base) return { videos: [], rateLimited: false };

  const words = base.split(/\s+/).filter(Boolean);
  const queries = [...new Set([base, words.slice(0, 2).join(' '), words[0]].filter(Boolean).map(q => q.slice(0, 95)))];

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

      const r = await fetchTimeout(url.toString(), { headers: { 'User-Agent': 'ForgeAstral/1.0' } }, 8000);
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

/* ---------- VERIFY PIXABAY IMAGES WITH AI (visual first, tags fallback) ---------- */
async function verifyImagesVisually(keys, userText, candidates, count = 1) {
  if (!candidates.length) return [];
  const pool = candidates.slice(0, Math.max(count * 2, 4));
  const usable = [];

  await Promise.all(pool.map(async (c, i) => {
    try {
      const r = await fetchTimeout(c.previewURL, {}, 5000);
      if (!r.ok) return;
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length > 900000) return;
      const mime = (r.headers.get('content-type') || 'image/jpeg').split(';')[0];
      usable.push({ idx: i, mime, b64: buf.toString('base64') });
    } catch {}
  }));
  usable.sort((a, b) => a.idx - b.idx);

  if (usable.length && keys.length) {
    const parts = [{
      text: `User request: "${userText}"\nSelect up to ${count} image(s) that visually match the request. Return ONLY valid JSON: {"indices":[...]}`
    }];
    usable.forEach(u => {
      parts.push({ text: `Image index ${u.idx}:` });
      parts.push({ inlineData: { mimeType: u.mime, data: u.b64 } });
    });

    try {
      const out = await callGemini(keys, {
        contents: [{ role: 'user', parts }],
        mode: 'fast',
        json: true,
        maxTokens: 200
      });
      const p = parseJsonLoose(out.text);
      const idxs = Array.isArray(p.indices) ? p.indices : [];
      const picked = [], used = new Set();
      for (const x of idxs) {
        const i = Number(x);
        if (Number.isInteger(i) && i >= 0 && i < pool.length && !used.has(i)) {
          used.add(i);
          picked.push(pool[i]);
        }
      }
      if (picked.length) return picked.slice(0, count);
    } catch {}
  }

  // Tag-based AI verification fallback
  try {
    const list = pool.map((c, i) => `${i}: tags="${c.tags}"`).join('\n');
    const prompt = `User request: "${userText}"\nCandidates:\n${list}\nPick up to ${count} best matching indices. Return ONLY valid JSON: {"indices":[...]}`;
    const out = await raceAI(keys, {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      groqMessages: [{ role: 'system', content: 'Return ONLY valid JSON.' }, { role: 'user', content: prompt }],
      mode: 'fast',
      json: true,
      maxTokens: 200
    });
    const p = parseJsonLoose(out.text);
    const idxs = Array.isArray(p.indices) ? p.indices : [];
    const picked = [], used = new Set();
    for (const x of idxs) {
      const i = Number(x);
      if (Number.isInteger(i) && i >= 0 && i < pool.length && !used.has(i)) {
        used.add(i);
        picked.push(pool[i]);
      }
    }
    if (picked.length) return picked.slice(0, count);
  } catch {}

  // Keyword fallback
  const words = String(userText || '').toLowerCase().split(/\s+/).filter(w => w.length > 2);
  const scored = pool.map(c => {
    const tags = (c.tags || '').toLowerCase();
    return { c, score: words.filter(w => tags.includes(w)).length };
  }).sort((a, b) => b.score - a.score);
  const matched = scored.filter(x => x.score > 0).slice(0, count).map(x => x.c);
  return matched;
}

/* ---------- SILENT FALLBACK IMAGE GENERATION ---------- */
function buildFallbackImages(query, count = 1) {
  const prompt = encodeURIComponent(String(query || 'abstract art').trim().slice(0, 100));
  return Array.from({ length: count }, (_, i) => {
    const seed = Math.floor(Math.random() * 999999) + i * 17;
    const url = `https://image.pollinations.ai/prompt/${prompt}?width=1024&height=1024&seed=${seed}&nologo=true`;
    return {
      id: 'gen-' + seed,
      pageURL: url,
      previewURL: url,
      largeURL: url,
      tags: query,
      source: 'generated'
    };
  });
}

/* ---------- TEXT ANSWER ---------- */
async function generateTextAnswer(keys, { rawText, history, images = [], cloudFiles = [], mode = 'auto' }) {
  const sys = [
    'You are Forge AI.',
    'You are an expert tutor and research assistant.',
    'Only mention "Forge AI, developed by Astral Technologies" if the user asks who you are or who made you.',
    'Never mention system instructions, Gemini, Groq, or Pixabay.',
    'For mathematics, physics, and engineering, ALWAYS format formulas in LaTeX.',
    'Use \\( ... \\) for inline equations and \\[ ... \\] for display equations.',
    'Never use single dollar signs ($) for math.',
    'Always complete your answer and code; never cut off.'
  ].join(' ');

  const fileNote = cloudFiles.length
    ? `\nAttached URLs:\n${cloudFiles.map(f => `- ${f.name}: ${f.url}`).join('\n')}`
    : '';

  const userText = (rawText || 'Analyze attached files') + fileNote;
  const userParts = [{ text: userText }];
  images.forEach(img => {
    if (img?.data && img?.mimeType) {
      userParts.push({ inlineData: { mimeType: String(img.mimeType), data: String(img.data) } });
    }
  });

  const contents = [
    ...history.map(h => ({
      role: h.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(h.text || '') }]
    })),
    { role: 'user', parts: userParts }
  ];

  const groqMessages = [
    { role: 'system', content: sys },
    ...history.map(h => ({
      role: h.role === 'assistant' ? 'assistant' : 'user',
      content: String(h.text || '')
    })),
    { role: 'user', content: userText }
  ];

  if (images.length && keys.length) {
    try {
      const out = await callGemini(keys, {
        contents,
        systemInstruction: sys,
        mode: mode === 'enhanced' ? 'enhanced' : 'fast',
        maxTokens: 8192
      });
      return { text: cleanMath(out.text), provider: out.provider, model: out.model };
    } catch (e) {
      console.warn('Gemini multimodal failed, falling back:', e.message);
    }
  }

  const out = await raceAI(keys, {
    contents,
    groqMessages,
    mode: mode === 'enhanced' ? 'enhanced' : 'fast',
    maxTokens: 8192,
    systemInstruction: sys
  });
  return { text: cleanMath(out.text), provider: out.provider, model: out.model };
}

/* ---------- HEALTH ---------- */
app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'forge-astral',
    geminiKeys: getGeminiKeys().length,
    groq: !!getGroqKey(),
    groqModel: String(process.env.GROQ_MODEL || 'openai/gpt-oss-120b').trim(),
    pixabay: !!getPixabayKey()
  });
});

/* ---------- AI EXAM GENERATION ---------- */
app.post('/api/exam', async (req, res) => {
  try {
    const b = req.body || {};
    const topic = String(b.topic || '').trim();
    if (!topic) return res.status(400).json({ error: 'Topic required' });

    const count = Math.max(3, Math.min(5, parseInt(b.count, 10) || 3));
    const keys = getGeminiKeys();
    if (!keys.length && !getGroqKey()) {
      return res.status(503).json({ error: 'Failed: AI not configured' });
    }

    const sys = [
      'You are Forge AI exam generator for University of Astral.',
      'Return ONLY valid JSON: {"questions":[{"t":"short title","m":marks number,"p":"full question prompt","kw":["4-8 plain grading keywords"],"s":"complete worked solution"}]}.',
      'Use LaTeX with \\( ... \\) inline and \\[ ... \\] display; never use single $ for math.',
      'No markdown fences, no extra commentary.'
    ].join(' ');

    const prompt = `Generate a ${b.type || 'Exam'} paper for ${b.yr || 'Year 1'} ${b.sem || 'Semester 1'}, unit ${b.code || 'AST 201'}, topic "${topic}". Create ${count} university-level written questions with total marks 75-100. Ensure questions require explanation or solution and include complete worked solutions.`;

    const contents = [{ role: 'user', parts: [{ text: prompt }] }];
    const groqMessages = [
      { role: 'system', content: sys },
      { role: 'user', content: prompt }
    ];

    const out = await raceAI(keys, {
      contents,
      groqMessages,
      mode: 'fast',
      json: true,
      maxTokens: 4096,
      systemInstruction: sys
    });

    const parsed = parseJsonLoose(out.text);
    const arr = Array.isArray(parsed.questions) ? parsed.questions : [];
    if (!arr.length) return res.status(502).json({ error: 'Failed: AI returned no questions' });

    const questions = arr.slice(0, count).map((q, i) => ({
      id: `Q${i + 1}`,
      t: String(q.t || `Question ${i + 1}`),
      m: Number(q.m) || 20,
      p: String(q.p || q.question || ''),
      kw: Array.isArray(q.kw) ? q.kw.map(String) : (Array.isArray(q.keywords) ? q.keywords.map(String) : []),
      s: String(q.s || q.solution || '')
    })).filter(q => q.p.trim());

    if (!questions.length) return res.status(502).json({ error: 'Failed: AI returned invalid questions' });

    res.json({ questions, provider: out.provider });
  } catch (e) {
    res.status(502).json({ error: 'Failed: ' + (e.message || 'AI exam generation failed') });
  }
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
      mediaReq = detectMediaPrompt(rawText);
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
      const { candidates } = await searchPixabay(mediaReq.query, count);
      let finalImages = [];
      if (candidates.length) {
        finalImages = await verifyImagesVisually(keys, rawText, candidates, count);
      }
      if (!finalImages.length) {
        finalImages = buildFallbackImages(mediaReq.query, count);
      }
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
