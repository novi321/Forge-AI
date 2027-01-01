import express from 'express';
import path from 'path';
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
  'openstax.org',
  'archive.org',
  'ia800000.us.archive.org',
  'oercommons.org',
  'openlibrary.org'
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
    id: 'mit-6-006',
    title: 'Introduction to Algorithms (6.006)',
    provider: 'MIT OpenCourseWare',
    license: 'CC BY-NC-SA 4.0',
    courseUrl: 'https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/',
    pdfUrl: '',
    summary: 'Asymptotic complexity, recursion, trees, heaps, shortest paths, and dynamic programming.',
    topics: ['Recurrence Relations', 'Graph Traversals', 'Dynamic Programming']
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

const OCW_PDF_CACHE = new Map();
const OCW_CACHE_TTL_MS = 1000 * 60 * 30;
const OCW_MAX_CACHE_BYTES = 25 * 1024 * 1024;
let ocwCacheBytes = 0;

function cacheOcwPdf(url, buf) {
  if (buf.length > 8 * 1024 * 1024) return;
  while (ocwCacheBytes + buf.length > OCW_MAX_CACHE_BYTES && OCW_PDF_CACHE.size) {
    const [oldestKey, oldestVal] = OCW_PDF_CACHE.entries().next().value;
    OCW_PDF_CACHE.delete(oldestKey);
    ocwCacheBytes -= oldestVal.buf.length;
  }
  OCW_PDF_CACHE.set(url, { buf, expiresAt: Date.now() + OCW_CACHE_TTL_MS });
  ocwCacheBytes += buf.length;
}

function isAllowedOcwUrl(rawUrl = '') {
  try {
    const u = new URL(String(rawUrl));
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    if (OCW_ALLOWED_HOSTS.has(host)) return true;
    return Array.from(OCW_ALLOWED_HOSTS).some(h => host.endsWith(`.${h}`));
  } catch {
    return false;
  }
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

async function verifyPdfCandidate(pdfUrl) {
  if (!isAllowedOcwUrl(pdfUrl)) return false;
  try {
    const r = await fetchWithTimeout(pdfUrl, {
      method: 'GET',
      headers: { Range: 'bytes=0-1023' },
      redirect: 'follow'
    }, 5000);
    if (!r.ok || !isAllowedOcwUrl(r.url)) return false;
    const ct = (r.headers.get('content-type') || '').toLowerCase();
    const buf = Buffer.from(await r.arrayBuffer());
    const looksLikePdf = buf.subarray(0, 5).toString('utf8') === '%PDF-';
    return ct.includes('application/pdf') || looksLikePdf;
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
  return `${base \vert{}\vert{} 'Study_Material'}${cleanExt}`;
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
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
  const body = {
    systemInstruction: { parts: [{ text: systemInstruction }] },
    contents,
    generationConfig: { responseMimeType }
  };
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`Gemini API error (${resp.status}):${errText.slice(0, 300)}`);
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
          { text: `Question ${questionId}:${String(questionPrompt || '').slice(0, 1000)}\
