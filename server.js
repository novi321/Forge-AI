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

app.get('/api/download', async (req, res) => {
  try {
    const rawUrl = String(req.query.url || '');
    const safeName = String(req.query.name || 'Study_Material.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
    if (!/^https?:\/\//i.test(rawUrl)) {
      return res.status(400).send('Invalid file URL.');
    }
    const upstream = await fetch(rawUrl);
    if (!upstream.ok) {
      return res.status(502).send('Failed to fetch remote file.');
    }
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    res.send(buf);
  } catch {
    res.status(500).send('Download error.');
  }
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Forge Exam Hub running on http://localhost:${PORT}`);
});
