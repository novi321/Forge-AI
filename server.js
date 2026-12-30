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
app.use(express.json({ limit: '25mb' }));

app.use('/api/', rateLimit({
  windowMs: 60_000,
  max: 45,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, slow down.' }
}));

app.get(['/health', '/healthz'], (req, res) => res.status(200).send('ok'));

app.get('/api/config', (req, res) => {
  res.json({
    firebase: {
      apiKey: process.env.FIREBASE_API_KEY || 'AIzaSyB5dDxKU5yogpbrradvLJhqg7KRg8eBK_w',
      authDomain: process.env.FIREBASE_AUTH_DOMAIN || 'astral-technologies.firebaseapp.com',
      databaseURL: process.env.FIREBASE_DATABASE_URL || 'https://astral-technologies-default-rtdb.firebaseio.com/',
      projectId: process.env.FIREBASE_PROJECT_ID || 'astral-technologies',
      storageBucket: process.env.FIREBASE_STORAGE_BUCKET || 'astral-technologies.firebasestorage.app',
      messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID || '830947170418',
      appId: process.env.FIREBASE_APP_ID || '1:830947170418:web:397bf5ad82cc799972caeb',
    },
    cloudinary: {
      cloudName: process.env.CLOUDINARY_CLOUD_NAME || 'iiu9xncx',
      uploadPreset: process.env.CLOUDINARY_UPLOAD_PRESET || 'novi_uploads',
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

const IDENTITY_DIRECTIVE = 'You are Forge AI, built by Astral Technologies. For open-ended, creative, or hypothetical requests outside verified user data, you may synthesize or make up plausible examples clearly unless asked for strict facts.';

function buildModeInstruction(mode) {
  const base = IDENTITY_DIRECTIVE;
  if (mode === 'fast') {
    return `${base} Respond concisely and directly with minimal filler. Use clean math delimiters ($...$ or $$...$$) without ** bold markers or trailing ellipses.`;
  }
  if (mode === 'enhanced') {
    return [
      base,
      'Perform deep, thorough research and structured analysis across every sub-part of the request.',
      'Write in clean plain paragraphs without using ** bold markers or trailing ... ellipses.',
      'When finishing a complete research pass, end with (End of Search Results).'
    ].join(' ');
  }
  return `${base} Provide a balanced, accurate, well-structured answer with clean plain text, proper math delimiters, and no trailing ellipses.`;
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

  const modelsToTry = model === DEFAULT_GEMINI_MODEL ? [DEFAULT_GEMINI_MODEL] : [model, DEFAULT_GEMINI_MODEL];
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
          signal: AbortSignal.timeout(mode === 'enhanced' ? 35000 : 18000),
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

  const modelsToTry = model === DEFAULT_GEMINI_MODEL ? [DEFAULT_GEMINI_MODEL] : [model, DEFAULT_GEMINI_MODEL];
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
          signal: AbortSignal.timeout(mode === 'enhanced' ? 50000 : 30000),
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
    body: JSON.stringify({ model: 'llama-3.3-70b-versatile', messages, stream }),
    signal: AbortSignal.timeout(35000),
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
  const cloud = process.env.CLOUDINARY_CLOUD_NAME || 'iiu9xncx';
  const preset = process.env.CLOUDINARY_UPLOAD_PRESET || 'novi_uploads';
  const publicId = `forge_state_${String(userId).replace(/[^a-zA-Z0-9_-]/g, '_')}`;

  const form = new FormData();
  const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
  form.append('file', blob, `${publicId}.json`);
  form.append('upload_preset', preset);
  form.append('folder', 'forge-astral/snapshots');
  form.append('public_id', publicId);

  const r = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/raw/upload`, {
    method: 'POST',
    body: form,
  });
  if (!r.ok) {
    const errText = await r.text().catch(() => '');
    throw new Error(`Upload failed (${r.status}): ${errText}`);
  }
  return r.json();
}

function escapeRtf(str = '') {
  return String(str)
    .replace(/\\/g, '\\\\')
    .replace(/\{/g, '\\{')
    .replace(/\}/g, '\\}')
    .replace(/\r?\n/g, '\\par ');
}

app.post('/api/export/doc', (req, res) => {
  const format = String(req.body?.format || 'docx').toLowerCase();
  const title = String(req.body?.title || 'Forge Export').replace(/[^\w\s-]/g, '').trim() || 'Forge Export';
  const author = String(req.body?.author || 'Author unknown').trim();
  const body = String(req.body?.content || '');

  if (format === 'rtf' || format === 'docx') {
    const rtf = `{\\rtf1\\ansi\\deff0{\\b ${escapeRtf(title)}}\\par Author: ${escapeRtf(author)}\\par\\par ${escapeRtf(body)}}`;
    res.setHeader('Content-Type', 'application/rtf');
    res.setHeader('Content-Disposition', `attachment; filename="${title.replace(/\s+/g, '_')}.rtf"`);
    return res.send(rtf);
  }

  const safePdfText = `${title} | ${author} | ${body}`
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/([()\\])/g, '\\$1')
    .slice(0, 1800);
  const stream = `BT /F1 11 Tf 40 740 Td (${safePdfText}) Tj ET`;
  const pdf = [
    '%PDF-1.4',
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj',
    `4 0 obj << /Length ${Buffer.byteLength(stream)} >> stream\n${stream}\nendstream endobj`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
    'xref\n0 6\n0000000000 65535 f \n',
    'trailer << /Size 6 /Root 1 0 R >>\nstartxref\n0\n%%EOF',
  ].join('\n');

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${title.replace(/\s+/g, '_')}.pdf"`);
  return res.send(Buffer.from(pdf, 'utf8'));
});

app.post('/api/doc/scan', async (req, res) => {
  const fileName = String(req.body?.fileName || 'Document').trim();
  const mimeType = String(req.body?.mimeType || 'application/octet-stream').trim();
  const textExcerpt = String(req.body?.textExcerpt || '').slice(0, 6000);
  const fallbackTitle = fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Document';

  const prompt = [
    IDENTITY_DIRECTIVE,
    'Analyze the uploaded document/media metadata and excerpt.',
    'Return ONLY valid JSON: {"title":"Concise Descriptive Title","author":"Real Author Name or Author unknown","summary":"2-sentence summary","examples":["..."],"practiceQuestions":["..."],"notes":["..."]}.',
    'If the author is not explicitly stated or reliably known, set "author" strictly to "Author unknown".',
    `Original file: ${fileName} (${mimeType})`,
    `Excerpt:\n${textExcerpt || '[No plain text excerpt available; infer only from filename if clear, otherwise Author unknown]'}`
  ].join('\n');

  try {
    const out = await Promise.race([
      callGeminiWithRotation(prompt, DEFAULT_GEMINI_MODEL, [], [], 'fast'),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Scan timeout')), 14000)),
    ]);
    const cleaned = String(out.text || '').replace(/```json|```/gi, '').trim();
    const match = cleaned.match(/\{[\s\S]*\}/);
    const parsed = match ? JSON.parse(match[0]) : {};
    return res.json({
      title: String(parsed.title || fallbackTitle).trim(),
      author: String(parsed.author || 'Author unknown').trim() || 'Author unknown',
      summary: String(parsed.summary || '').trim(),
      examples: Array.isArray(parsed.examples) ? parsed.examples.slice(0, 6) : [],
      practiceQuestions: Array.isArray(parsed.practiceQuestions) ? parsed.practiceQuestions.slice(0, 6) : [],
      notes: Array.isArray(parsed.notes) ? parsed.notes.slice(0, 6) : [],
    });
  } catch {
    return res.json({
      title: fallbackTitle,
      author: 'Author unknown',
      summary: '',
      examples: [],
      practiceQuestions: [],
      notes: textExcerpt ? [textExcerpt.slice(0, 400)] : [],
    });
  }
});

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
      catch (gErr) { groqErr = gErr; }
    }

    try {
      return res.json(await callGeminiWithRotation(prompt, model, history, images, effectiveMode));
    } catch (gemErr) {
      try { return res.json(await callGroq(prompt, history, images, null, effectiveMode)); }
      catch { throw (groqErr || gemErr); }
    }
  } catch (err) {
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
      } catch (gErr) { groqErr = gErr; }
    }

    try {
      await streamGeminiWithRotation(prompt, model, history, images, onDelta, effectiveMode);
      res.write('data: [DONE]\n\n');
      return res.end();
    } catch (gemErr) {
      if (clientClosed) return res.end();
      try {
        await callGroq(prompt, history, images, onDelta, effectiveMode);
        res.write('data: [DONE]\n\n');
        return res.end();
      } catch {
        send({ error: (groqErr || gemErr).message || 'All providers failed' });
        return res.end();
      }
    }
  } catch (err) {
    send({ error: err.message || 'Stream error' });
    return res.end();
  }
});

function buildFallbackWrittenExam(topic, subject, year, semester, count, docsContext = []) {
  const safeCount = Math.min(Math.max(Number(count) || 6, 4), 10);
  const docNote = docsContext.length
    ? ` Grounded in uploaded materials: ${docsContext.map(d => `${d.title} (${d.author || 'Author unknown'})`).join('; ')}.`
    : '';
  const templates = [
    {
      id: 'q1',
      type: 'proof',
      marks: 20,
      prompt: `In ${topic} (${subject}, Year ${year}, Semester ${semester}), state the governing theorem or invariant and prove necessity and sufficiency with full edge-case analysis.${docNote}`,
      rubric: 'Theorem statement (4m), boundary/base verification (5m), core proof/deduction (8m), rigor (3m).',
      modelAnswer: 'Verify hypotheses, construct invariant or contradiction argument, and audit boundary conditions.',
    },
    {
      id: 'q2',
      type: 'derivation',
      marks: 20,
      prompt: `Restructure and derive the primary governing relation for ${topic} from first principles, explicitly documenting each transformation and assumption.${docNote}`,
      rubric: 'Model formulation (4m), step-by-step derivation (10m), asymptotic/limiting check (6m).',
      modelAnswer: 'Derive from conservation/definition and verify limiting behavior.',
    },
    {
      id: 'q3',
      type: 'analytical',
      marks: 20,
      prompt: `Construct a concrete counterexample showing where a standard assumption in ${topic} breaks down, then formulate a diversified criterion that resolves it.`,
      rubric: 'Counterexample (8m), failure mechanism (6m), corrected criterion (6m).',
      modelAnswer: 'Exhibit explicit parameters violating the naive claim and prove the repaired criterion.',
    },
    {
      id: 'q4',
      type: 'synthesis',
      marks: 20,
      prompt: `Apply concepts from ${topic} to an unfamiliar multi-stage system; compare stability, complexity, and failure modes across regimes.`,
      rubric: 'Cross-application (8m), regime comparison (6m), mitigation design (6m).',
      modelAnswer: 'Map system states to core operators and analyze trade-offs.',
    },
    {
      id: 'q5',
      type: 'proof',
      marks: 10,
      prompt: `Prove or disprove uniqueness and continuous dependence of solutions in ${topic} under bounded perturbations.`,
      rubric: 'Claim & setup (3m), proof or counterexample (7m).',
      modelAnswer: 'Use norm/difference bounds or present a degenerate counterexample.',
    },
    {
      id: 'q6',
      type: 'short',
      marks: 10,
      prompt: `Provide a concise marking-scheme checklist for grading ${topic} exams, highlighting two high-frequency errors and exact verification steps.`,
      rubric: 'Error analysis (6m), verification protocol (4m).',
      modelAnswer: 'Check domain constraints, sign/index consistency, and special cases.',
    },
  ];
  return {
    source: docsContext.length ? 'documents+repository' : 'repository-synthesis',
    title: `${topic} — Year ${year}, Semester ${semester} Written Examination`,
    questions: templates.slice(0, safeCount),
  };
}

app.post('/api/exam/generate', async (req, res) => {
  const topic = String(req.body?.topic || '').trim();
  const subject = String(req.body?.subject || 'University Exam').trim();
  const year = String(req.body?.year || '1').trim();
  const semester = String(req.body?.semester || '1').trim();
  const count = Math.min(Math.max(Number(req.body?.count) || 6, 4), 10);
  const documents = Array.isArray(req.body?.documents) ? req.body.documents.slice(0, 6) : [];
  if (!topic) return res.status(400).json({ error: 'Topic is required' });

  let sources = [];
  try {
    sources = await Promise.race([
      crawlAndMergeSources(`${topic} Year ${year} Semester ${semester}`, subject),
      new Promise((resolve) => setTimeout(() => resolve([]), 4000)),
    ]);
  } catch {
    sources = [];
  }

  const prompt = [
    IDENTITY_DIRECTIVE,
    'Generate a university written examination. STRICTLY NO multiple-choice questions and NO options arrays.',
    'Every question must be one of: "proof", "derivation", "analytical", "synthesis", or "short".',
    'First synthesize from uploaded documents (examples, practice questions, notes) and repository notes, restructuring and diversifying applications of the concepts.',
    'Include integer "marks", "rubric" marking scheme, and "modelAnswer" for real grading.',
    `Topic: "${topic}", Subject: "${subject}", Year: ${year}, Semester: ${semester}, Count: ${count}.`,
    `Uploaded documents: ${JSON.stringify(documents).slice(0, 4500)}`,
    `Repository notes: ${JSON.stringify(sources).slice(0, 2500)}`,
    'Return ONLY valid JSON: {"title":"...","questions":[{"id":"q1","type":"proof","marks":20,"prompt":"...","rubric":"...","modelAnswer":"..."}]}',
  ].join('\n');

  try {
    const result = await Promise.race([
      callGeminiWithRotation(prompt, DEFAULT_GEMINI_MODEL, [], [], 'standard'),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Exam generation timeout')), 20000)),
    ]);
    return res.json({
      ...result,
      source: documents.length ? 'documents+ai' : (sources.length ? 'repository+ai' : 'ai-advanced'),
      examRaw: result.text,
    });
  } catch (err) {
    const fallback = buildFallbackWrittenExam(topic, subject, year, semester, count, documents);
    return res.json({
      provider: 'fallback-repo',
      source: fallback.source,
      examRaw: JSON.stringify(fallback),
      text: JSON.stringify(fallback),
      warning: err.message,
    });
  }
});

app.post('/api/cloud/sync', async (req, res) => {
  try {
    const userId = String(req.body?.userId || 'anon');
    const snapshot = {
      updatedAt: Date.now(),
      profile: req.body?.profile || null,
      chats: req.body?.chats || [],
      documents: req.body?.documents || [],
      examHistory: req.body?.examHistory || [],
      masteredTopics: req.body?.masteredTopics || [],
    };
    let cloudUrl = null;
    try {
      const cloudRes = await uploadSnapshotToCloudinary(userId, snapshot);
      cloudUrl = cloudRes?.secure_url || null;
    } catch {}
    res.json({ ok: true, url: cloudUrl, snapshot });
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
    const data = JSON.parse(raw);
    if (!r.ok) return res.status(r.status).json({ error: data?.error || 'Pixabay request failed', hits: [] });
    const hits = Array.isArray(data?.hits) ? data.hits : [];
    const payload = { total: data?.total || hits.length, totalHits: data?.totalHits || hits.length, hits };
    mediaCache.set(cacheKey, { data: payload, ts: Date.now() });
    return res.json(payload);
  } catch (err) {
    return res.status(502).json({ error: err.message || 'Media fetch failed', hits: [] });
  }
});

app.use('/api', (req, res) => res.status(404).json({ error: `No API route: ${req.method} ${req.originalUrl}` }));
app.use('/Astral', (req, res) => res.status(404).json({ error: `Astral asset not found: ${req.path}` }));
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

const PORT = Number(process.env.PORT) || 10000;
app.listen(PORT, () => console.log(`Forge server listening on port ${PORT}`));
