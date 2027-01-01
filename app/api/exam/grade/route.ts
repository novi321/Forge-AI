import { NextRequest } from 'next/server';
import { callGemini } from '@/lib/gemini';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const { topic, questions = [] } = await req.json();

    const prompt = `Grade these exam answers for topic "${topic}".
Questions & student answers:
${JSON.stringify(questions)}

Return ONLY valid JSON array:
[
  { "id": "Q1", "score": 15, "max": 20, "feedback": "Short feedback" }
]`;

    const data = await callGemini({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      systemInstruction: {
        parts: [{ text: 'You output strict JSON only, no markdown.' }],
      },
    });

    const raw =
      data?.candidates?.[0]?.content?.parts
        ?.map((p: any) => p.text || '')
        .join('') || '[]';

    const cleaned = raw.replace(/```json|```/g, '').trim();
    let grades = [];
    try {
      grades = JSON.parse(cleaned);
    } catch {
      grades = [];
    }

    return Response.json({ grades });
  } catch (err: any) {
    return Response.json(
      { error: err?.message || 'Grading failed' },
      { status: 500 }
    );
  }
}