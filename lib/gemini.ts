import { Groq } from 'groq-sdk';

const KEYS = (process.env.GEMINI_KEYS || '')
  .split(',')
  .map((k) => k.trim())
  .filter(Boolean);

let keyIndex = 0;

export async function callGemini(payload: any) {
  if (KEYS.length > 0) {
    for (let attempt = 0; attempt < KEYS.length; attempt++) {
      const key = KEYS[keyIndex++ % KEYS.length];
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${key}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );

      if (res.ok) return res.json();

      // Rate limit or overloaded → try next Gemini key
      if (res.status === 429 || res.status === 503) continue;

      throw new Error(`Gemini error (${res.status}): ${await res.text()}`);
    }
  }

  // Fallback → Groq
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