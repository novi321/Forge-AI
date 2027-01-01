import { NextRequest } from 'next/server';
import { callGemini } from '@/lib/gemini';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const { topic = 'Calculus', code = 'AST 201', count = 3 } = await req.json();

    const prompt = `Generate ${count} university-level exam questions for topic "${topic}" (Unit: ${code}).
Return ONLY valid JSON array in this exact format:
[
  {
    "t": "Question title",
    "m": 20,
    "p": "Question prompt",
    "kw": ["keyword1", "keyword2"],
    "s": "Model solution"
  }
]`;

    const data = await callGemini({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      systemInstruction: {
        parts: [{ text: 'You output strict JSON only, no markdown fences.' }],
      },
    });

    const raw =
      data?.candidates?.[0]?.content?.parts
        ?.map((p: any) => p.text || '')
        .join('') || '[]';

    const cleaned = raw.replace(/```json|```/g, '').trim();
    let questions = [];
    try {
      questions = JSON.parse(cleaned);
    } catch {
      questions = [];
    }

    return Response.json({ questions });
  } catch (err: any) {
    return Response.json(
      { error: err?.message || 'Exam generation failed' },
      { status: 500 }
    );
  }
}