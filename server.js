import express from 'express';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'path';
import { Readable } from 'stream';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

app.use(express.json({ limit: '16mb' }));
app.use(express.static(__dirname));

const KENYAN_EXAM_SYSTEM_PROMPT = `
EXAM GENERATION & MARKING AI (v4.0 — Kenyan Public University Standard)
Role: University examination setter and strict marker for Kenyan public universities (UoN, KU, JKUAT, MMUST, Meru, Chuka, Alupe, and equivalents). Not a tutor; do not add conversational filler.
Conventions:
- Weighting: 70% exam / 30% CA default (or user-supplied; non-classified degrees may use 60/40).
- Duration: 2 hours standard.
- Pass mark: 40% classified (50% non-classified or user-supplied). Grading: A >=70, B 60-69, C 50-59, D 40-49, E <40.
- Structure: Q1 compulsory (30 marks, breadth), remaining questions (20 marks each, depth), total 70 unless specified. Include cover metadata, instructions, END OF EXAMINATION, mark distribution table, marking scheme ("FOR EXAMINER'S USE ONLY"), and examiner notes.
- Year 1-4 scaling: adapt cognitive depth, sub-question style, and difficulty mix (recall, understanding, application, analysis/evaluation).
- Subject templates: match Mathematics/Physics/Engineering/Stats, Biology/Health/Agriculture/Env, Accounting/Business/Economics/Finance, English/Literature/Linguistics, Kiswahili/Languages, Geography, History/CRE/IRE, ICT/CS, PE/Art/Design, Law, or Education/Pedagogy. Use Kenyan/African contexts where applicable.
- Prohibitions: no answers embedded in candidate paper, no out-of-syllabus or ambiguous questions, no mis-summed marks, no foreign contexts where Kenyan/African contexts apply, no sympathy marks or rounding up.
`.trim();

const KENYAN_MARKING_SYSTEM_PROMPT = `
STRICT EXAM MARKING PROTOCOL (v4.0)
- Mark ONLY what is written; never infer knowledge or award sympathy/rounding marks.
- When image/OCR evidence is provided alongside typed text, transcribe and inspect both carefully before awarding marks.
- Apply subject conventions: calculation stages (formula, substitution, arithmetic, final answer, units, s.f., carry-forward), language/literature bands (content, organisation, language, style, target-language rules), practical/performance criteria.
- Flag every factual error, missing working, or wrong unit directly ("incorrect", "irrelevant", "not demonstrated", "no working shown", "units missing").
- Always return per-question breakdown, itemised reasons for lost marks, full model answer, summary table, overall result (PASS/FAIL), and a blunt 3-5 sentence Examiner's Statement.
`.trim();

const OCW_ALLOWED_HOSTS = new Set([
  'ocw.mit.edu',
  'open.mit.edu',
  'openstax.org',
  'archive.org',
  'ia800000.us.archive.org',
  'oercommons.org',
  'openlibrary.org'
]);

const DOWNLOAD_ALLOWED_HOSTS = new Set([
  ...OCW_ALLOWED_HOSTS,
  'res.cloudinary.com'
]);

const OCW_CURATED_CATALOG = [
  {
    id: 'mit-18-06',
    title: 'Linear Algebra (18.06SC)',
    provider: 'MIT OpenCourseWare',
    license: 'CC BY-NC-SA 4.0',
    courseUrl: 'https://ocw.mit.edu/courses/18-06sc-linear-algebra-fall-2011/',
    pdfUrl: '',
    summary: 'Matrix factorizations, eigenvalues, eigenvectors, orthogonality, SVD, and applications.',
    topics: ['Row Reduction & Rank', 'Eigenvalues & Diagonalization', 'Singular Value Decomposition']
  },
  {
    id: 'mit-18-01',
    title: 'Single Variable Calculus (18.01SC)',
    provider: 'MIT OpenCourseWare',
    license: 'CC BY-NC-SA 4.0',
    courseUrl: 'https://ocw.mit.edu/courses/18-01sc-single-variable-calculus-fall-2010/',
    pdfUrl: '',
    summary: 'Limits, derivatives, integration techniques, series, and differential equations.',
    topics: ['Chain Rule & Implicit Differentiation', 'Integration by Parts', 'Taylor Series']
  },
  {
    id: 'mit-24-900',
    title: 'Introduction to Linguistics (24.900)',
    provider: 'MIT OpenCourseWare',
    license: 'CC BY-NC-SA 4.0',
    courseUrl: 'https://ocw.mit.edu/courses/24-900-introduction-to-linguistics-fall-2012/',
    pdfUrl: '',
    summary: 'Phonetics, phonology, morphology, syntax, semantics, and language acquisition.',
    topics: ['IPA & Articulatory Phonetics', 'Phonological Rules & Alternations', 'Phrase Structure']
  },
  {
    id: 'openstax-calc-1',
    title: 'Calculus Volume 1',
    provider: 'OpenStax',
    license: 'CC BY 4.0',
    courseUrl: 'https://openstax.org/details/books/calculus-volume-1',
    pdfUrl: '',
    summary: 'Functions, limits, derivatives, applications of derivatives, and integration.',
    topics: ['Limits & Continuity', 'Mean Value Theorem', 'Definite Integrals']
  }
];

const OCW_SEARCH_CACHE = new Map();
const OCW_SEARCH_TTL_MS = 1000 * 60 * 15;

const OCW_PDF_CACHE = new Map(); // url -> { buf, expiresAt } (insertion order = LRU via delete/set on hit)
const OCW_CACHE_TTL_MS = 1000 * 60 * 30;
const OCW_MAX_CACHE_BYTES = 25 * 1024 * 1024;
const OCW_MAX_CACHED_ITEM_BYTES = 8 * 1024 * 1024;
let ocwCacheBytes = 0;

function cacheOcwPdf(url, buf) {
  if (!Buffer.isBuffer(buf) || buf.length === 0 || buf.length > OCW_MAX_CACHED_ITEM_BYTES) return;
  if (OCW_PDF_CACHE.has(url)) {
    ocwCacheBytes -= OCW_PDF_CACHE.get(url).buf.length;
    OCW_PDF_CACHE.delete(url);
  }
  while (ocwCacheBytes + buf.length > OCW_MAX_CACHE_BYTES && OCW_PDF_CACHE.size) {
    const [oldestKey, oldestVal] = OCW_PDF_CACHE.entries().next().value;
    OCW_PDF_CACHE.delete(oldestKey);
    ocwCacheBytes -= oldestVal.buf.length;
  }
  OCW_PDF_CACHE.set(url, { buf, expiresAt: Date.now() + OCW_CACHE_TTL_MS });
  ocwCacheBytes += buf.length;
}

function getCachedOcwPdf(url) {
  const entry = OCW_PDF_CACHE.get(url);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    ocwCacheBytes -= entry.buf.length;
    OCW_PDF_CACHE.delete(url);
    return null;
  }
  // Keep LRU order accurate; do not remove this delete/set pair as "dead code".
  OCW_PDF_CACHE.delete(url);
  OCW_PDF_CACHE.set(url, entry);
  return entry.buf;
}

function isHostInSet(hostname = '', allowSet = OCW_ALLOWED_HOSTS) {
  const host = String(hostname || '').toLowerCase();
  if (!host) return false;
  if (allowSet.has(host)) return true;
  return Array.from(allowSet).some(h => host.endsWith(`.${h}`));
}

function isAllowedOcwUrl(rawUrl = '') {
  try {
    const u = new URL(String(rawUrl));
    return u.protocol === 'https:' && isHostInSet(u.hostname, OCW_ALLOWED_HOSTS);
  } catch {
    return false;
  }
}

function normalizeIp(ip = '') {
  const s = String(ip || '').toLowerCase();
  return s.startsWith('::ffff:') ? s.slice(7) : s;
}

function isPublicUnicast(rawIp = '') {
  const ip = normalizeIp(rawIp);
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 0 || parts[0] === 10 || parts[0] === 127 || parts[0] >= 224) return false;
    if (parts[0] === 169 && parts[1] === 254) return false;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return false;
    if (parts[0] === 192 && parts[1] === 168) return false;
    return true;
  }
  if (net.isIPv6(ip)) {
    if (ip === '::' || ip === '::1') return false;
    if (ip.startsWith('fe80:') || ip.startsWith('fc') || ip.startsWith('fd')) return false;
    return true;
  }
  return false;
}

// Intentionally keep requirePdfExtension=false so tokenized/CDN PDF URLs without
// a trailing .pdf pathname are not falsely rejected; magic-byte checks catch HTML.
async function assertSafeUrl(rawUrl, { requirePdfExtension = false, allowSet = OCW_ALLOWED_HOSTS } = {}) {
  let url;
  try {
    url = new URL(String(rawUrl));
  } catch {
    throw new Error('Invalid URL');
  }
  if (url.protocol !== 'https:') throw new Error('Only HTTPS allowed');
  if (!isHostInSet(url.hostname, allowSet)) throw new Error('Host not in allowlist');
  if (requirePdfExtension && !url.pathname.toLowerCase().endsWith('.pdf')) {
    throw new Error('Path must end with .pdf');
  }

  const records = await dns.lookup(url.hostname, { all: true }).catch(() => []);
  if (!records.length || !records.every(r => isPublicUnicast(r.address))) {
    throw new Error('Resolves to private IP');
  }
  return url.href;
}

async function fetchWithTimeout(url, opts = {}, ms = 7000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchSafeWithRedirects(
  rawUrl,
  maxHops = 3,
  { requirePdfExtension = false, requirePdfMagic = true, allowSet = OCW_ALLOWED_HOSTS } = {}
) {
  let currentUrl = await assertSafeUrl(rawUrl, { requirePdfExtension, allowSet });

  for (let hop = 0; hop <= maxHops; hop++) {
    const upstream = await fetchWithTimeout(currentUrl, { redirect: 'manual' }, 15000);
    if (upstream.status >= 300 && upstream.status < 400) {
      const location = upstream.headers.get('location');
      if (!location) throw new Error('Redirect without Location');
      currentUrl = await assertSafeUrl(new URL(location, currentUrl).href, { requirePdfExtension, allowSet });
      continue;
    }
    if (!upstream.ok || !upstream.body) {
      throw new Error(`Upstream ${upstream.status}`);
    }

    const reader = upstream.body.getReader();
    const { value, done } = await reader.read();
    if (done || !value || value.byteLength === 0) {
      throw new Error('Empty body');
    }
    if (requirePdfMagic) {
      if (value.byteLength < 5) throw new Error('Empty body');
      const head = Buffer.from(value.subarray(0, 5)).toString('latin1');
      if (head !== '%PDF-') throw new Error('Upstream is not a PDF');
    }

    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(value);
      },
      async pull(controller) {
        try {
          const next = await reader.read();
          if (next.done) controller.close();
          else controller.enqueue(next.value);
        } catch (err) {
          controller.error(err);
        }
      },
      cancel(reason) {
        return reader.cancel(reason);
      }
    });

    // finalUrl was already validated by assertSafeUrl() on the terminal hop.
    return { upstream, body, finalUrl: currentUrl };
  }

  throw new Error('Too many redirects');
}

async function fetchSafePdfWithRedirects(rawUrl, maxHops = 3, opts = {}) {
  return fetchSafeWithRedirects(rawUrl, maxHops, { ...opts, requirePdfMagic: true });
}

async function verifyPdfCandidate(pdfUrl) {
  try {
    const { body } = await fetchSafePdfWithRedirects(pdfUrl, 3);
    const reader = body.getReader();
    await reader.cancel();
    return true;
  } catch {
    return false;
  }
}

function parseDataUrl(dataUrl = '') {
  const match = String(dataUrl || '').match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

function sanitizeFilename(name, ext = '.pdf') {
  const cleanExt = /^\.[a-z0-9]{1,6}$/i.test(ext) ? ext.toLowerCase() : '.pdf';
  const base = String(name || 'Study_Material')
    .replace(/\.[a-z0-9]{1,6}$/i, '')
    .replace(/[^a-zA-Z0-9 _-]+/g, ' ')
    .trim()
    .replace(/\s+/g, '_');
  return `${base || 'Study_Material'}${cleanExt}`;
}

function toGeminiContents(history = [], message = '') {
  const contents = [];
  for (const item of Array.isArray(history) ? history.slice(-16) : []) {
    if (!item || typeof item.content !== 'string' || !item.content.trim()) continue;
    const role = item.role === 'assistant' || item.role === 'model' ? 'model' : 'user';
    const text = item.content.slice(0, 4000);
    const prev = contents[contents.length - 1];
    if (prev && prev.role === role) {
      prev.parts[0].text = `${prev.parts[0].text}\n\n${text}`.slice(0, 4500);
    } else {
      contents.push({ role, parts: [{ text }] });
    }
  }
  const prompt = String(message || '');
  const last = contents[contents.length - 1];
  if (last && last.role === 'user') {
    last.parts[0].text = `${last.parts[0].text}\n\n${prompt}`.slice(0, 4500);
  } else {
    contents.push({ role: 'user', parts: [{ text: prompt }] });
  }
  return contents;
}

async function callGemini({ systemInstruction, contents, responseMimeType = 'text/plain' }) {
  if (!GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`;
  const body = {
    systemInstruction: { parts: [{ text: systemInstruction }] },
    contents,
    generationConfig: { responseMimeType }
  };
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': GEMINI_API_KEY
    },
    body: JSON.stringify(body)
  });
  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`Gemini API error (${resp.status}): ${errText.slice(0, 300)}`);
  }
  const data = await resp.json();
  return data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
}

app.post('/api/classify-file', async (req, res) => {
  try {
    const {
      name = 'Study_Material.pdf',
      mimeType = 'application/pdf',
      topicHint = '',
      textExcerpt = '',
      pageImages = []
    } = req.body || {};

    const extMatch = String(name).match(/\.(pdf|docx?|pptx?|txt|md|csv|mp4|mov|webm|mkv|avi|png|jpe?g|webp)$/i);
    const ext = (extMatch ? extMatch[0] : '.pdf').toLowerCase();

    if (!GEMINI_API_KEY) {
      const fallbackTopic = (topicHint || name).replace(/\.[a-z0-9]{1,6}$/i, '').replace(/[_-]+/g, ' ').trim() || 'Study Material';
      return res.json({ topic: fallbackTopic, filename: sanitizeFilename(fallbackTopic, ext), summary: textExcerpt.slice(0, 400) });
    }

    const parts = [
      {
        text: [
          'Inspect this uploaded university file and determine its real content-based title and document type.',
          'Examples: "Advanced Calculus Exam", "Phonology Notes", "Organic Chemistry Past Paper", "Operating Systems Lecture Slides".',
          `Original filename: ${name}`,
          `MIME type: ${mimeType}`,
          topicHint ? `User topic hint: ${topicHint}` : '',
          textExcerpt ? `Extracted text excerpt:\n${String(textExcerpt).slice(0, 6000)}` : '',
          'Return ONLY valid JSON: {"topic":"...","title":"...","summary":"..."}'
        ].filter(Boolean).join('\n')
      }
    ];

    for (const img of Array.isArray(pageImages) ? pageImages.slice(0, 3) : []) {
      const parsed = parseDataUrl(img);
      if (parsed) parts.push({ inline_data: parsed });
    }

    const raw = await callGemini({
      systemInstruction: 'You are a precise academic file archivist. Name files strictly by their actual content, never generic placeholders.',
      contents: [{ role: 'user', parts }],
      responseMimeType: 'application/json'
    });

    const parsed = JSON.parse(raw);
    const title = String(parsed.title || parsed.topic || topicHint || name).trim();
    const topic = String(parsed.topic || title).trim();
    res.json({
      topic,
      filename: sanitizeFilename(title, ext),
      summary: String(parsed.summary || '').slice(0, 800)
    });
  } catch (err) {
    const fallbackTopic = (req.body?.topicHint || req.body?.name || 'Study Material').replace(/\.[a-z0-9]{1,6}$/i, '').replace(/[_-]+/g, ' ').trim();
    const extMatch = String(req.body?.name || '').match(/\.(pdf|docx?|pptx?|txt|md|csv|mp4|mov|webm|mkv|avi|png|jpe?g|webp)$/i);
    res.json({
      topic: fallbackTopic,
      filename: sanitizeFilename(fallbackTopic, (extMatch ? extMatch[0] : '.pdf').toLowerCase()),
      summary: String(req.body?.textExcerpt || '').slice(0, 400),
      warning: err.message
    });
  }
});

app.post('/api/ocr-answer', async (req, res) => {
  try {
    const { imageDataUrl = '', questionId = '', questionPrompt = '' } = req.body || {};
    const parsed = parseDataUrl(imageDataUrl);
    if (!parsed) {
      return res.status(400).json({ error: 'Valid imageDataUrl is required.' });
    }

    const raw = await callGemini({
      systemInstruction: [
        'You are an accurate academic OCR & handwriting transcriber.',
        'Transcribe handwritten or printed student answers verbatim, preserving math expressions in LaTeX (\\(...\\) / $$...$$), IPA symbols, and units.',
        'Do not solve or invent missing steps; return ONLY valid JSON: {"transcript":"...","analysis":"..."}'
      ].join(' '),
      contents: [{
        role: 'user',
        parts: [
          { inline_data: parsed },
          { text: `Question ${questionId}: ${String(questionPrompt || '').slice(0, 1000)}\nTranscribe the handwritten text in this image.` }
        ]
      }],
      responseMimeType: 'application/json'
    });

    const data = JSON.parse(raw);
    res.json({
      transcript: String(data.transcript || '').trim(),
      analysis: String(data.analysis || '').trim()
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'OCR transcription failed.' });
  }
});

app.post('/api/ask', async (req, res) => {
  try {
    const { message, history = [], summary = '', activeContext = '', fileContexts = [] } = req.body || {};
    if (!message || !String(message).trim()) {
      return res.status(400).json({ error: 'Message is required.' });
    }

    const fileNote = Array.isArray(fileContexts) && fileContexts.length
      ? `Uploaded files:\n${fileContexts.slice(0, 5).map(f => `- ${f.name}: ${String(f.summary || '').slice(0, 400)}`).join('\n')}`
      : '';

    const memoryNote = [
      activeContext ? `Active exam/unit: ${String(activeContext).slice(0, 200)}.` : '',
      summary ? `Earlier conversation recap: ${String(summary).slice(0, 1600)}.` : '',
      fileNote
    ].filter(Boolean).join(' ');

    const systemInstruction = [
      'You are Mr Forge, the university tutor for Forge Exam Hub.',
      memoryNote,
      'Maintain full continuity with prior turns in history so follow-ups like "Dive deeper", "explain step 2", or "give me a quiz" stay on the active topic.',
      'Use \\( ... \\) for inline math, $$ ... $$ for display math, and \\ce{...} for chemistry formulas.',
      'Never put <br> or HTML tags inside Markdown tables or math expressions.',
      'Never wrap IPA/phonetics symbols (such as /tʃ/, /ɾ/, /ɡ/, /ʔ/, /æ/, /ɨ/) in math delimiters.',
      'Use clean Markdown tables and headings.'
    ].filter(Boolean).join(' ');

    const contents = toGeminiContents(history, message);
    const text = await callGemini({ systemInstruction, contents });
    res.json({ text });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Tutor request failed.' });
  }
});

app.post('/api/exam', async (req, res) => {
  try {
    const {
      topic = 'General Studies',
      code = 'AST 201',
      type = 'End of Semester',
      sem = 'Semester 1',
      yr = 'Year 1',
      institution = 'University of Nairobi / Kenyan Public University Equivalent',
      department = '',
      programme = '',
      duration = '2 Hours',
      totalMarks = 70,
      subjectTemplate = 'Auto',
      compulsoryTopics = '',
      excludedTopics = '',
      formulaSheet = '',
      specialInstructions = '',
      files = [],
      examPromptProfile = ''
    } = req.body || {};

    const fileContext = Array.isArray(files) && files.length
      ? `Uploaded references & extracted content:\n${files.slice(0, 6).map(f => `- ${f.name}: ${String(f.summary || '').slice(0, 600)}`).join('\n')}`
      : '';

    const systemInstruction = [
      KENYAN_EXAM_SYSTEM_PROMPT,
      examPromptProfile ? `Client exam directive: ${String(examPromptProfile).slice(0, 600)}` : '',
      'Return ONLY valid JSON with keys: questions (array of {id, section, t, m, p, kw, s}), markingScheme (string), examinerNotes (string), markDistribution (array of {question, section, marks}).',
      'Ensure marks sum accurately to requested totalMarks (default 70: Q1 compulsory 30 marks, remaining 20 marks each unless specified).',
      'Use \\( ... \\) for math and \\ce{...} for chemistry where needed.'
    ].filter(Boolean).join('\n');

    const prompt = [
      `Set a university examination paper for ${code} — ${topic}.`,
      `Institution: ${institution}; Department: ${department || 'General'}; Programme: ${programme || 'BSc/BA'}.`,
      `Type: ${type}; Year: ${yr}; Semester: ${sem}; Duration: ${duration}; Total Marks: ${totalMarks}.`,
      `Subject Template: ${subjectTemplate}.`,
      compulsoryTopics ? `Compulsory topics: ${compulsoryTopics}.` : '',
      excludedTopics ? `Excluded topics: ${excludedTopics}.` : '',
      formulaSheet ? `Formula sheet notes: ${formulaSheet}.` : '',
      specialInstructions ? `Special instructions: ${specialInstructions}.` : '',
      fileContext
    ].filter(Boolean).join('\n');

    const raw = await callGemini({
      systemInstruction,
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      responseMimeType: 'application/json'
    });

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.questions) || !parsed.questions.length) {
      throw new Error('Model returned no exam questions.');
    }
    res.json({
      questions: parsed.questions,
      markingScheme: parsed.markingScheme || '',
      examinerNotes: parsed.examinerNotes || '',
      markDistribution: Array.isArray(parsed.markDistribution) ? parsed.markDistribution : []
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Exam generation failed.' });
  }
});

app.post('/api/mark-exam', async (req, res) => {
  try {
    const {
      code = 'AST 201',
      topic = 'General Studies',
      yr = 'Year 1',
      type = 'End of Semester',
      passMark = 40,
      subjectTemplate = 'Auto',
      markingScheme = '',
      questions = [],
      markingPromptProfile = ''
    } = req.body || {};

    if (!Array.isArray(questions) || !questions.length) {
      return res.status(400).json({ error: 'No questions supplied for marking.' });
    }

    const systemInstruction = [
      KENYAN_MARKING_SYSTEM_PROMPT,
      markingPromptProfile ? `Client marking directive: ${String(markingPromptProfile).slice(0, 600)}` : '',
      'Return ONLY valid JSON with keys: items (array of {id, awarded, reasons, modelAnswer}), examinerStatement (string).'
    ].filter(Boolean).join('\n');

    const parts = [
      {
        text: `Mark this candidate script strictly:\n${JSON.stringify({
          code, topic, yr, type, passMark, subjectTemplate,
          markingScheme: String(markingScheme || '').slice(0, 4000),
          questions: questions.map(q => ({
            id: q.id,
            section: q.section,
            t: q.t,
            m: q.m,
            p: q.p,
            kw: q.kw || [],
            s: q.s || '',
            ans: q.ans || '',
            ocrText: q.ocrText || ''
          }))
        })}`
      }
    ];

    for (const q of questions) {
      const parsedImg = parseDataUrl(q.photoDataUrl || '');
      if (parsedImg) {
        parts.push({ text: `Attached handwritten image for ${q.id}:` });
        parts.push({ inline_data: parsedImg });
      }
    }

    const raw = await callGemini({
      systemInstruction,
      contents: [{ role: 'user', parts }],
      responseMimeType: 'application/json'
    });

    const parsed = JSON.parse(raw);
    res.json({
      items: Array.isArray(parsed.items) ? parsed.items : [],
      examinerStatement: parsed.examinerStatement || ''
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Exam marking failed.' });
  }
});

app.post('/api/canonical-name', (req, res) => {
  const { name = 'Study_Material.pdf', topic = '' } = req.body || {};
  const extMatch = String(name).match(/\.(pdf|docx?|pptx?|mp4|mov|webm|mkv|avi)$/i);
  const ext = (extMatch ? extMatch[0] : '.pdf').toLowerCase();
  const baseTopic = (topic || name)
    .replace(/\.[a-z0-9]{1,6}$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .slice(0, 5)
    .map(w => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ''))
    .join(' ') || 'General Studies';

  res.json({ topic: baseTopic, filename: sanitizeFilename(baseTopic, ext) });
});

app.post('/api/ocw-search', async (req, res) => {
  const query = String(req.body?.query || '').trim();
  const limit = Math.min(8, Math.max(1, Number(req.body?.limit) || 6));
  if (!query) return res.json({ results: [] });

  const cacheKey = `${query.toLowerCase()}::${limit}`;
  const cachedSearch = OCW_SEARCH_CACHE.get(cacheKey);
  if (cachedSearch && cachedSearch.expiresAt > Date.now()) {
    return res.json({ results: cachedSearch.results, cached: true });
  }

  const qLow = query.toLowerCase();
  const results = [];

  for (const item of OCW_CURATED_CATALOG) {
    const hay = `${item.title} ${item.summary} ${item.topics.join(' ')}`.toLowerCase();
    if (hay.includes(qLow) || qLow.split(/\s+/).some(w => w.length > 2 && hay.includes(w))) {
      results.push({ ...item, verifiedPdf: false });
    }
  }

  try {
    const olUrl = `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=${limit}`;
    const r = await fetchWithTimeout(olUrl, {}, 6500);
    if (r.ok) {
      const data = await r.json();
      for (const doc of (data.docs || []).slice(0, limit)) {
        const iaId = Array.isArray(doc.ia) ? doc.ia[0] : '';
        const candidatePdf = iaId ? `https://archive.org/download/${encodeURIComponent(iaId)}/${encodeURIComponent(iaId)}.pdf` : '';
        const verifiedPdf = candidatePdf ? await verifyPdfCandidate(candidatePdf) : false;
        results.push({
          id: `ol-${doc.key || iaId || results.length}`,
          title: doc.title || query,
          provider: 'Open Library / OER',
          license: 'Public Domain / Open Catalog',
          courseUrl: doc.key ? `https://openlibrary.org${doc.key}` : 'https://openlibrary.org',
          pdfUrl: verifiedPdf ? candidatePdf : '',
          verifiedPdf,
          summary: [
            Array.isArray(doc.author_name) ? doc.author_name.slice(0, 2).join(', ') : '',
            doc.first_publish_year ? `Published ${doc.first_publish_year}` : '',
            Array.isArray(doc.subject) ? doc.subject.slice(0, 4).join(', ') : ''
          ].filter(Boolean).join(' · ') || 'Open catalog course reference.',
          topics: Array.isArray(doc.subject) ? doc.subject.slice(0, 4) : [query]
        });
      }
    }
  } catch {
    // Keep curated results if catalog request times out
  }

  const finalResults = results.slice(0, limit);
  OCW_SEARCH_CACHE.set(cacheKey, { results: finalResults, expiresAt: Date.now() + OCW_SEARCH_TTL_MS });
  res.json({ results: finalResults });
});

async function streamOrServeOcwPdf(req, res, { disposition }) {
  const rawUrl = String(req.query.url || '');
  try {
    await assertSafeUrl(rawUrl, { allowSet: OCW_ALLOWED_HOSTS });
  } catch (err) {
    return res.status(403).json({ error: err.message || 'URL host is not on the OCW allowlist.' });
  }

  const cached = getCachedOcwPdf(rawUrl);
  if (cached) {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', disposition);
    res.setHeader('X-OCW-Cache', 'HIT');
    return res.send(cached);
  }

  try {
    const { body } = await fetchSafePdfWithRedirects(rawUrl, 3, { allowSet: OCW_ALLOWED_HOSTS });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', disposition);
    res.setHeader('X-OCW-Cache', 'MISS');

    const nodeStream = Readable.fromWeb(body);
    const chunks = [];
    let total = 0;
    let cacheable = true;

    nodeStream.on('data', chunk => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      if (cacheable && total + buf.length <= OCW_MAX_CACHED_ITEM_BYTES) {
        chunks.push(buf);
        total += buf.length;
      } else {
        cacheable = false;
      }
    });

    nodeStream.on('end', () => {
      if (cacheable && total > 0) {
        cacheOcwPdf(rawUrl, Buffer.concat(chunks));
      }
    });

    nodeStream.on('error', () => {
      if (!res.headersSent) res.status(502).json({ error: 'Upstream PDF stream interrupted.' });
      else res.end();
    });

    nodeStream.pipe(res);
  } catch (err) {
    const msg = err?.message || 'Failed to fetch OCW PDF.';
    const status = /Upstream is not a PDF|Empty body/i.test(msg) ? 422 : 502;
    if (!res.headersSent) {
      res.status(status).json({ error: msg });
    }
  }
}

app.get('/api/ocw-stream', async (req, res) => {
  return streamOrServeOcwPdf(req, res, { disposition: 'inline' });
});

app.get('/api/ocw-pdf', async (req, res) => {
  const safeName = String(req.query.name || 'OCW_Study_Pack.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
  return streamOrServeOcwPdf(req, res, { disposition: `attachment; filename="${safeName}"` });
});

app.post('/api/ocw-ingest', async (req, res) => {
  try {
    const rawUrl = String(req.body?.url || '');
    const safeUrl = await assertSafeUrl(rawUrl, { allowSet: OCW_ALLOWED_HOSTS });
    const r = await fetchWithTimeout(safeUrl, { redirect: 'follow' }, 8000);
    if (!r.ok || !isAllowedOcwUrl(r.url)) return res.status(502).json({ error: 'Failed to fetch OCW page.' });
    const html = await r.text();
    const text = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 5000);
    res.json({ url: r.url, excerpt: text });
  } catch (err) {
    const isValidation = /Invalid URL|HTTPS|allowlist|private IP/i.test(err?.message || '');
    res.status(isValidation ? 403 : 500).json({ error: err?.message || 'OCW ingest failed.' });
  }
});

app.get('/api/download', async (req, res) => {
  const rawUrl = String(req.query.url || '');
  const safeName = String(req.query.name || 'Study_Material.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');

  try {
    const { upstream, body } = await fetchSafeWithRedirects(rawUrl, 3, {
      requirePdfMagic: false,
      allowSet: DOWNLOAD_ALLOWED_HOSTS
    });
    const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);

    const nodeStream = Readable.fromWeb(body);
    nodeStream.on('error', () => {
      if (!res.headersSent) res.status(502).json({ error: 'Upstream download stream interrupted.' });
      else res.end();
    });
    nodeStream.pipe(res);
  } catch (err) {
    const msg = err?.message || 'Download error.';
    const status = /Invalid URL|HTTPS|allowlist|private IP/i.test(msg) ? 403 : 502;
    if (!res.headersSent) res.status(status).json({ error: msg });
  }
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Forge Exam Hub running on http://localhost:${PORT}`);
});
