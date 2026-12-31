const express = require('express');

const app = express();
app.use(express.json({ limit: '20mb' }));
app.use(express.static(__dirname));

let rr = 0;

/* ---------- CACHE ---------- */
const coreCache = new Map();
const CORE_TTL_MS = 24 * 60 * 60 * 1000;
const CORE_MAX_CACHE = 250;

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
function getCoreKey() {
  return String(process.env.CORE_API_KEY || '').trim();
}

/* ---------- HELPERS ---------- */
function stripBoxDrawing(text) {
  return String(text || '')
    .replace(/^[ \t]*[┌┬┐├┼┤└┴┘─═+|]+[\s─═+|]*$/gm, '')
    .replace(/[│┃]/g, ' | ');
}

function cleanMath(text) {
  return stripBoxDrawing(text)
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

/* ---------- CANONICAL TOPIC FILENAME ---------- */
const TOPIC_MAP = [
  { re: /calcul|ode|diff\s*eq|integral|deriv|algebra|matrix|eigen|stat|prob/i, label: 'Advanced Calculus' },
  { re: /psych|cognit|behav|neuro|therap/i, label: 'Psychology' },
  { re: /therm|carnot|entrop|mech|fluid|electromag|phys/i, label: 'Engineering Physics' },
  { re: /algo|graph|databas|os\b|operating|compil|comput/i, label: 'Computer Science' },
  { re: /wacc|npv|econom|macro|micro|financ|market/i, label: 'Economics & Finance' },
  { re: /law|constitut|juris|statut/i, label: 'Constitutional Law' },
  { re: /anatom|physiol|histol|cardiac|bio|cell/i, label: 'Anatomy & Physiology' },
  { re: /poet|lit|linguist|prose|drama|essay/i, label: 'Literature & Linguistics' },
  { re: /sport|fitness|biomech|kines|pe\b/i, label: 'Physical Education' },
  { re: /comm|ict|entrepr|envir|hiv|dev/i, label: 'Communication Skills' }
];

function inferTopicName(rawName, topicHint = '') {
  const src = `${topicHint || ''} ${rawName || ''}`.trim();
  for (const entry of TOPIC_MAP) {
    if (entry.re.test(src)) return entry.label;
  }
  const base = String(topicHint || rawName || 'Study Material')
    .replace(/\.[a-z0-9]{1,6}$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b(draft|final|v\d+|copy|scan|lecture|notes?|week\s*\d+|unit\s*\d+|exam|cat)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!base) return 'General Studies';
  return base
    .split(' ')
    .slice(0, 4)
    .map(w => w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : '')
    .join(' ');
}

function canonicalFilename(rawName, topicHint = '') {
  const extMatch = String(rawName || '').match(/\.(pdf|docx?|pptx?|mp4|mov|webm|mkv|avi)$/i);
  const ext = extMatch ? extMatch[0].toLowerCase() : '.pdf';
  const topic = inferTopicName(rawName, topicHint)
    .replace(/[^a-zA-Z0-9 & -]/g, '')
    .trim()
    .replace(/\s+/g, '_');
  return `${topic || 'Study_Material'}${ext}`;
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
  const primary = String(process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
  const fast = String(process.env.GEMINI_FAST_MODEL || 'gemini-2.5-flash-lite').trim();
  const models = [...new Set(
    mode === 'enhanced'
      ? [primary, fast, 'gemini-2.0-flash']
      : [fast, primary, 'gemini-2.0-flash']
  )];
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
    envModel || 'llama-3.3-70b-versatile',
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

/* ---------- RACE GEMINI + GROQ ---------- */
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

/* ---------- CORE OA AGGREGATOR (INTERNAL TIER 2) ---------- */
function putCoreCache(cacheKey, items) {
  if (coreCache.size >= CORE_MAX_CACHE) {
    const oldest = coreCache.keys().next().value;
    if (oldest !== undefined) coreCache.delete(oldest);
  }
  coreCache.set(cacheKey, { at: Date.now(), items });
}

async function searchCoreWorks(query, limit = 4) {
  const key = getCoreKey();
  const q = String(query || '').trim();
  if (!key || !q) return [];

  const cacheKey = `${q.toLowerCase()}::${limit}`;
  const hit = coreCache.get(cacheKey);
  if (hit && Date.now() - hit.at < CORE_TTL_MS) return hit.items;

  try {
    const url = new URL('https://api.core.ac.uk/v3/search/works/');
    url.searchParams.set('q', q);
    url.searchParams.set('limit', String(limit));

    const r = await fetchTimeout(url.toString(), {
      headers: {
        Authorization: `Bearer ${key}`,
        'User-Agent': 'ForgeAstral/1.0'
      }
    }, 9000);

    if (r.status === 429) return hit ? hit.items : [];
    if (!r.ok) return hit ? hit.items : [];

    const data = await r.json().catch(() => ({}));
    const items = (data.results || []).map(w => {
      const rawFull = String(w.fullText || '').trim();
      const fullText = /not available for public api users/i.test(rawFull) ? '' : rawFull;
      const snippet = String(w.abstract || fullText || '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 1200);
      return {
        id: w.id,
        title: String(w.title || 'Untitled').trim(),
        year: w.yearPublished || '',
        snippet
      };
    }).filter(x => x.snippet || x.title);

    putCoreCache(cacheKey, items);
    return items;
  } catch {
    return hit ? hit.items : [];
  }
}

/* ---------- TIER 1 UPLOAD MATCHER ---------- */
function selectMatchingUploadedFiles(files, topic, code, limit = 10) {
  if (!Array.isArray(files) || !files.length) return [];
  const terms = `${code || ''} ${topic || ''}`
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(w => w.length >= 2);

  const scored = files.slice(0, 250).map(f => {
    const name = String(f?.name || '').trim();
    const url = safeUrl(f?.url || '');
    const lower = name.toLowerCase();
    const score = terms.reduce((acc, t) => acc + (lower.includes(t) ? 2 : 0), 0);
    return { name, url, score };
  }).filter(x => x.name);

  scored.sort((a, b) => b.score - a.score);
  const matched = scored.filter(x => x.score > 0);
  return (matched.length ? matched : scored).slice(0, limit);
}

/* ---------- UNDERGRADUATE EXAM GENERATOR SYSTEM PROMPT ---------- */
const EXAM_SYSTEM_PROMPT = `
You are an AI exam generator that produces undergraduate examination papers and marking schemes for Year 1 to Year 4 students. You replicate rigorous university-level assessment conventions: weighting rules, question structures, cognitive-level progression, command-verb discipline, and synchronized marking schemes.

HARD CONSTRAINTS (NEVER VIOLATE):
1. No multiple-choice, true/false, matching, or fill-in-the-blank questions. Allowed: short answer, definition/explanation, calculation/problem-solving, proof, derivation, brief essay, extended essay, case analysis, research-plan design, textual analysis, practical/performance description.
2. Every exam must include a marking scheme as a separate section, with reference answers and score allocation per point. The marking scheme must tally with the question paper.
3. Final written exam default weighting: 70% of total course mark (continuous assessment 30%). Default duration: 2 hours. Default pass mark: 40%.
4. Structure follows discipline rules (Template 1: All Compulsory for Math/Science/Engineering/PE; Template 2: Section A Compulsory + Section B Choice for Humanities/Social Sciences/English; Template 3: Progressive sub-questions; Template 4: Multi-Section Mixed only if explicitly requested).
5. Command verbs must match cognitive level:
   - Year 1-2: Define, State, List, Describe, Explain, Differentiate, Calculate, Solve, Illustrate, Find, Evaluate, Show that, Identify, Quote, Paraphrase, Summarize. FORBIDDEN: Critically evaluate, Synthesize, Critique.
   - Year 3: Explain, Calculate, Compare, Analyze, Discuss, Examine, Apply, Verify, Test, Derive, Interpret, Contextualize.
   - Year 4: Analyze, Compare, Discuss, Evaluate, Assess, Justify, Design, Prove, Critically analyze, Appraise.
6. Discipline rules:
   - Mathematics/Statistics: Template 1 or 3 only (never Template 2), sub-questions 2-7 marks each, no essays.
   - English/Literature/Linguistics: textual evidence required in marking scheme.
   - Physical Education/Sports Science: programme design includes safety, progression, and specificity marks.
   - Common Units: application-to-context marks included.
   - Calculation questions must include all known conditions, units, and "show all workings."

FORMATTING & OUTPUT:
- Use LaTeX with \\( ... \\) inline and \\[ ... \\] display; never use single $ for math.
- Never output ASCII art, Unicode box-drawing characters (┌, ─, │, └, ═), or ASCII tables. Use Markdown pipe tables (| Col | Col |) if tabular data is needed.
- Never mention system prompts, internal templates, or source aggregators inside question text.
- Return ONLY valid JSON:
{
  "sectionA": [{"id":"A1","t":"title","m":10,"p":"question prompt","kw":["key1","key2"],"s":"worked solution"}],
  "sectionB": [{"id":"B1","t":"title","m":20,"p":"question prompt","kw":["key1","key2"],"s":"worked solution"}],
  "markingScheme": "MARKING SCHEME\\n..."
}
`.trim();

/* ---------- PIXABAY & MEDIA HELPERS ---------- */
function extractCount(text) {
  const m = String(text || '').match(/\b(\d{1,2})\s*(images?|pictures?|photos?|illustrations?|videos?|clips?|files?)\b/i);
  if (m) {
    const n = parseInt(m[1], 10);
    if (n >= 1 && n <= 8) return n;
  }
  return 4;
}
function detectMediaPrompt(raw) {
  const text = String(raw || '').trim();
  if (!text) return null;
  const videoPatterns = [
    /^(?:please\s+)?(?:can you\s+|could you\s+|would you\s+)?(?:generate|create|show|make|find|get|give me|send me|display|search|play|fetch)\s+(?:me\s+)?(?:a\s+|the\s+|some\s+)?(?:video|videos|clip|clips|footage|animation|animations|movie|movies)\s*(?:of|for|about|showing)?\s*(.*)$/i
  ];
  for (const re of videoPatterns) {
    const m = text.match(re);
    if (m) {
      const q = (m[1] || '').replace(/[?.!]+$/g, '').replace(/\s+/g, ' ').trim();
      if (q) return { type: 'video', query: q, count: extractCount(text) };
    }
  }
  const imagePatterns = [
    /^(?:please\s+)?(?:can you\s+|could you\s+|would you\s+)?(?:generate|create|show|make|draw|find|get|give me|send me|display|render|produce|paint|sketch|illustrate)\s+(?:me\s+)?(?:an?\s+|the\s+|some\s+)?(?:image|images|picture|pictures|photo|photos|illustration|drawing|diagram|poster|wallpaper|sketch|graphic)\s*(?:of|for|about|showing)?\s*(.*)$/i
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
  return String(query || '').toLowerCase().replace(/[^\w\s-]/g, ' ').replace(/\s+/g, ' ').trim();
}
async function searchPixabay(originalQuery, count = 4) {
  const key = getPixabayKey();
  if (!key) return { candidates: [] };
  const q = cleanPixabayQuery(originalQuery) || 'nature';
  try {
    const url = new URL('https://pixabay.com/api/');
    url.searchParams.set('key', key);
    url.searchParams.set('q', q);
    url.searchParams.set('image_type', 'photo');
    url.searchParams.set('per_page', String(Math.min(12, Math.max(4, count * 2))));
    url.searchParams.set('safesearch', 'true');
    const r = await fetchTimeout(url.toString(), {}, 8000);
    if (!r.ok) return { candidates: [] };
    const j = await r.json().catch(() => ({}));
    const candidates = (j.hits || []).map(h => ({
      id: h.id,
      pageURL: safeUrl(h.pageURL),
      previewURL: safeUrl(h.webformatURL || h.previewURL),
      largeURL: safeUrl(h.largeImageURL || h.webformatURL),
      tags: h.tags || q,
      source: 'pixabay'
    })).filter(x => x.previewURL);
    return { candidates: candidates.slice(0, count) };
  } catch { return { candidates: [] }; }
}
async function searchPixabayVideos(originalQuery, count = 4) {
  const key = getPixabayKey();
  if (!key) return { videos: [] };
  const q = cleanPixabayQuery(originalQuery) || 'nature';
  try {
    const url = new URL('https://pixabay.com/api/videos/');
    url.searchParams.set('key', key);
    url.searchParams.set('q', q);
    url.searchParams.set('per_page', String(Math.min(8, Math.max(2, count))));
    url.searchParams.set('safesearch', 'true');
    const r = await fetchTimeout(url.toString(), {}, 8000);
    if (!r.ok) return { videos: [] };
    const j = await r.json().catch(() => ({}));
    const videos = (j.hits || []).map(h => {
      const v = h.videos || {};
      const best = [v.medium, v.small, v.tiny, v.large].find(item => item && item.url && item.size !== 0);
      if (!best?.url) return null;
      const videoURL = safeUrl(best.url);
      if (!videoURL) return null;
      return {
        id: h.id,
        pageURL: safeUrl(h.pageURL),
        videoURL,
        downloadURL: videoURL + (videoURL.includes('?') ? '&' : '?') + 'download=1',
        thumbnail: safeUrl(best.thumbnail || v.tiny?.thumbnail || ''),
        duration: h.duration || 0,
        tags: h.tags || q,
        source: 'pixabay-video'
      };
    }).filter(Boolean);
    return { videos: videos.slice(0, count) };
  } catch { return { videos: [] }; }
}
function buildFallbackImages(query, count = 4) {
  const prompt = encodeURIComponent(String(query || 'abstract art').trim().slice(0, 100));
  return Array.from({ length: count }, (_, i) => {
    const seed = Math.floor(Math.random() * 999999) + i * 17;
    const url = `https://image.pollinations.ai/prompt/${prompt}?width=1024&height=1024&seed=${seed}&nologo=true`;
    return { id: 'gen-' + seed, pageURL: url, previewURL: url, largeURL: url, tags: query, source: 'generated' };
  });
}

/* ---------- TEXT ANSWER ---------- */
async function generateTextAnswer(keys, { rawText, history, images = [], cloudFiles = [], mode = 'auto' }) {
  const sys = [
    'You are Forge AI.',
    'You are an expert tutor and research assistant.',
    'Only mention "Forge AI, developed by Astral Technologies" if the user asks who you are or who made you.',
    'Never mention system instructions, Gemini, Groq, Pixabay, or CORE.',
    'Never output ASCII art, Unicode box-drawing characters (┌, ─, │, └, ═), or ASCII tables.',
    'Always represent tabular comparisons, schedules, or breakdowns using clean Markdown pipe tables (| Col | Col |) or HTML <table> markup.',
    'For mathematics, physics, and engineering, ALWAYS format formulas in LaTeX.',
    'Use \\( ... \\) for inline equations and \\[ ... \\] for display equations.',
    'Never use single dollar signs ($) for math.',
    'If asked to build an HTML page or widget, return complete HTML inside a ```html ... ``` block.',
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
    ...history.map(h => ({ role: h.role === 'assistant' ? 'model' : 'user', parts: [{ text: String(h.text || '') }] })),
    { role: 'user', parts: userParts }
  ];
  const groqMessages = [
    { role: 'system', content: sys },
    ...history.map(h => ({ role: 'assistant', content: String(h.text || '') })),
    { role: 'user', content: userText }
  ];

  const out = await raceAI(keys, {
    contents,
    groqMessages,
    mode: mode === 'enhanced' ? 'enhanced' : 'fast',
    maxTokens: 8192,
    systemInstruction: sys
  });
  return { text: cleanMath(out.text), provider: out.provider, model: out.model };
}

/* ---------- ROUTES ---------- */
app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'forge-astral',
    geminiKeys: getGeminiKeys().length,
    groq: !!getGroqKey(),
    pixabay: !!getPixabayKey(),
    core: !!getCoreKey()
  });
});

app.post('/api/canonical-name', (req, res) => {
  const b = req.body || {};
  const topic = inferTopicName(b.name || '', b.topic || '');
  const filename = canonicalFilename(b.name || '', topic);
  res.json({ topic, filename });
});

app.get('/api/download', async (req, res) => {
  const target = safeUrl(req.query.url || '');
  if (!target) return res.status(400).send('Invalid URL');
  const filename = canonicalFilename(req.query.name || 'Study_Material.pdf', req.query.topic || '');
  try {
    const upstream = await fetchTimeout(target, {}, 20000);
    if (!upstream.ok) return res.status(502).send('Upstream download failed');
    const ct = upstream.headers.get('content-type') || 'application/octet-stream';
    res.setHeader('Content-Type', ct);
    res.setHeader('Content-Disposition', `attachment; filename="${filename.replace(/"/g, '')}"`);
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.send(buf);
  } catch {
    res.redirect(target);
  }
});

app.post('/api/exam', async (req, res) => {
  try {
    const b = req.body || {};
    const topic = String(b.topic || '').trim();
    if (!topic) return res.status(400).json({ error: 'Topic required' });

    const code = String(b.code || 'AST 201').trim();
    const keys = getGeminiKeys();
    if (!keys.length && !getGroqKey()) {
      return res.status(503).json({ error: 'Failed: AI not configured' });
    }

    const uploadedMatches = selectMatchingUploadedFiles(b.files, topic, code, 8);
    const hasUploadMatch = uploadedMatches.some(f => f.score > 0);
    let coreWorks = [];
    if (!hasUploadMatch && getCoreKey()) {
      coreWorks = await searchCoreWorks(`${code} ${topic}`.trim(), 3);
    }

    const refContext = uploadedMatches.length
      ? `Reference materials:\n${uploadedMatches.map(f => `- ${f.name}`).join('\n')}`
      : (coreWorks.length
          ? `Reference abstracts:\n${coreWorks.map(w => `- ${w.title}: ${w.snippet.slice(0, 350)}`).join('\n')}`
          : '');

    const prompt = [
      `Generate a balanced undergraduate ${b.type || 'Exam'} paper for ${b.yr || 'Year 2'} ${b.sem || 'Semester 1'}, unit ${code}, topic "${topic}".`,
      'Include Section A (compulsory foundational/short-answer or calculation sub-questions) and Section B (analytical/problem-solving/essay questions), plus a synchronized marking scheme.',
      'Total marks: 70 (default). Duration: 2 hours.',
      refContext
    ].filter(Boolean).join('\n\n');

    const contents = [{ role: 'user', parts: [{ text: prompt }] }];
    const groqMessages = [
      { role: 'system', content: EXAM_SYSTEM_PROMPT },
      { role: 'user', content: prompt }
    ];

    const out = await raceAI(keys, {
      contents,
      groqMessages,
      mode: 'fast',
      json: true,
      maxTokens: 4096,
      systemInstruction: EXAM_SYSTEM_PROMPT
    });

    const parsed = parseJsonLoose(out.text);
    const secA = Array.isArray(parsed.sectionA) ? parsed.sectionA : [];
    const secB = Array.isArray(parsed.sectionB) ? parsed.sectionB : [];
    const fallbackArr = Array.isArray(parsed.questions) ? parsed.questions : [];

    const normQ = (q, section, idx) => ({
      id: q.id || `${section}${idx + 1}`,
      section,
      t: String(q.t || `${section} Question ${idx + 1}`),
      m: Number(q.m) || (section === 'A' ? 10 : 20),
      p: cleanMath(q.p || q.question || ''),
      kw: Array.isArray(q.kw) ? q.kw.map(String) : [],
      s: cleanMath(q.s || q.solution || '')
    });

    let questions = [
      ...secA.map((q, i) => normQ(q, 'A', i)),
      ...secB.map((q, i) => normQ(q, 'B', i))
    ];
    if (!questions.length && fallbackArr.length) {
      const splitIdx = Math.max(1, Math.ceil(fallbackArr.length / 2));
      questions = fallbackArr.map((q, i) => normQ(q, i < splitIdx ? 'A' : 'B', i));
    }
    questions = questions.filter(q => q.p.trim());
    if (!questions.length) return res.status(502).json({ error: 'Failed: AI returned no questions' });

    res.json({
      questions,
      markingScheme: cleanMath(parsed.markingScheme || ''),
      provider: out.provider
    });
  } catch (e) {
    res.status(502).json({ error: 'Failed: ' + (e.message || 'AI exam generation failed') });
  }
});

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

    const mediaReq = !images.length ? detectMediaPrompt(rawText) : null;
    if (mediaReq?.type === 'video') {
      const { videos } = await searchPixabayVideos(mediaReq.query, mediaReq.count || 4);
      return res.json({
        text: videos.length ? `Here are the videos for **${mediaReq.query}**.` : `No videos found for **${mediaReq.query}**.`,
        images: [], videos, provider: 'pixabay-video'
      });
    }
    if (mediaReq?.type === 'image') {
      const count = mediaReq.count || 4;
      const { candidates } = await searchPixabay(mediaReq.query, count);
      const finalImages = candidates.length ? candidates : buildFallbackImages(mediaReq.query, count);
      return res.json({
        text: `Here are the images for **${mediaReq.query}**.`,
        images: finalImages.slice(0, count), videos: [], provider: finalImages[0]?.source || 'pixabay'
      });
    }

    const out = await generateTextAnswer(keys, { rawText, history, images, cloudFiles, mode });
    res.json({ text: out.text, images: [], videos: [], provider: out.provider, model: out.model });
  } catch (e) {
    console.error('ASK ERROR:', e);
    res.status(502).json({ error: 'Service temporarily unavailable.' });
  }
});

const port = Number(process.env.PORT || 10000);
app.listen(port, '0.0.0.0', () => {
  console.log(`Forge Astral listening on ${port}`);
});
