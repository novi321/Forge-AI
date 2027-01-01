import { Groq } from 'groq-sdk';

const KEYS = (process.env.GEMINI_KEYS || '')
  .split(',')
  .map((k) => k.trim())
  .filter(Boolean);

const MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite'];

let keyIndex = 0;

async function fetchWithTimeout(url: string, body: any, ms = 3000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
  } finally {
    clearTimeout(t);
  }
}

export async function callGemini(payload: any) {
  if (KEYS.length > 0) {
    for (const model of MODELS) {
      let modelMissing = false;

      for (let attempt = 0; attempt < KEYS.length; attempt++) {
        const key = KEYS[keyIndex++ % KEYS.length];
        try {
          const res = await fetchWithTimeout(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,
            payload,
            3000 // 3 seconds max per key
          );

          if (res.ok) return res.json();

          if (res.status === 404) {
            modelMissing = true;
            break;
          }
          if (res.status === 429 || res.status === 503) continue;

          throw new Error(`Gemini error (${res.status}): ${await res.text()}`);
        } catch (e: any) {
          if (e?.name === 'AbortError') continue; // timed out → try next key
          throw e;
        }
      }

      if (modelMissing) continue;
    }
  }

  // Fallback → Groq (give Groq 10s because large answers take longer)
  if (process.env.GROQ_API_KEY) {
    const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
    const text =
      payload?.contents?.[0]?.parts
        ?.map((p: any) => p.text || '')
        .filter(Boolean)
        .join(' ') || '';
    const sys = payload?.systemInstruction?.parts?.[0]?.text || '';

    const chat = await groq.chat.completions.create({
      model: 'llama-3.3-70b-versatile',
      messages: [
        ...(sys ? [{ role: 'system' as const, content: sys }] : []),
        { role: 'user' as const, content: text || 'Hello' },
      ],
    });

    return {
      candidates: [
        {
          content: {
            parts: [{ text: chat.choices[0]?.message?.content || '' }],
          },
        },
      ],
    };
  }

  throw new Error('No AI keys configured');
}