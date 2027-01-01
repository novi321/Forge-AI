import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

app.use(express.json({ limit: '4mb' }));
app.use(express.static(__dirname));

function toGeminiContents(history = [], message = '') {
  const contents = [];
  for (const item of Array.isArray(history) ? history.slice(-10) : []) {
    if (!item || typeof item.content !== 'string' || !item.content.trim()) continue;
    const role = item.role === 'assistant' || item.role === 'model' ? 'model' : 'user';
    contents.push({ role, parts: [{ text: item.content.slice(0, 2000) }] });
  }
  contents.push({ role: 'user', parts: [{ text: String(message || '') }] });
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

app.post('/api/ask', async (req, res) => {
  try {
    const { message, history = [] } = req.body || {};
    if (!message || !String(message).trim()) {
      return res.status(400).json({ error: 'Message is required.' });
    }

    const systemInstruction = [
      'You are Mr Forge, the university tutor for Forge Exam Hub.',
      'Maintain full continuity with prior turns in history so follow-ups like "Dive deeper", "explain step 2", or "give me a quiz" stay on the active topic.',
      'Use \\( ... \\) for inline math, $$ ... $$ for display math, and \\ce{...} for chemistry formulas.',
      'Never wrap IPA/phonetics symbols (such as /tʃ/, /ɾ/, /ɡ/, /ʔ/, /æ/, /ɨ/) in math delimiters.',
      'Use clean Markdown tables and headings.'
    ].join(' ');

    const contents = toGeminiContents(history, message);
    const text = await callGemini({ systemInstruction, contents });
    res.json({ text });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Tutor request failed.' });
  }
});

app.post('/api/exam', async (req, res) => {
  try {
    const { topic = 'General Studies', code = 'AST 201', type = 'CAT', sem = 'Semester 1', yr = 'Year 1', files = [] } = req.body || {};
    const fileContext = Array.isArray(files) && files.length
      ? `Uploaded references: ${files.slice(0, 6).map(f => f.name).join(', ')}.`
      : '';

    const systemInstruction = [
      'You are a university chief examiner.',
      'Return ONLY valid JSON with keys: questions (array of {id, section, t, m, p, kw, s}) and markingScheme (string).',
      'Include Section A (short questions) and Section B (structured/analytical questions).',
      'Use \\( ... \\) for math and \\ce{...} for chemistry where needed.'
    ].join(' ');

    const prompt = `Create a university exam paper for ${code} — ${topic} (${type}, ${sem}, ${yr}). ${fileContext}`;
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
      markingScheme: parsed.markingScheme || ''
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Exam generation failed.' });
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
    .slice(0, 4)
    .map(w => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ''))
    .join(' ') || 'General Studies';

  const filename = `${baseTopic.replace(/[^a-zA-Z0-9 & -]/g, '').trim().replace(/\s+/g, '_')}${ext}`;
  res.json({ topic: baseTopic, filename });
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
