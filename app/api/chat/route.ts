import { NextRequest } from 'next/server';
import { callGemini } from '@/lib/gemini';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const { message, images = [], history = } = await req.json();

    const parts: any[] = [{ text: message || 'Hello' }];
    for (const img of images) {
      if (img?.data && img?.mimeType) {
        parts.push({
          inlineData: { mimeType: img.mimeType, data: img.data },
        });
      }
    }

    const contents = [
      ...history.map((h: any) => ({
        role: h.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: h.text || '' }],
      })),
      { role: 'user', parts },
    ];

    const data = await callGemini({
      contents,
      systemInstruction: {
        parts: [
          {
            text: 'You are Forge AI by Astral Technologies. Help with anything the user needs ,exams, OCR, math, coding, and study.',
          },
        ],
      },
    });

    const text =
      data?.candidates?.[0]?.content?.parts
        ?.map((p: any) => p.text || '')
        .join('') || '';

    return Response.json({ text });
  } catch (err: any) {
    return Response.json(
      { error: err?.message || 'Chat failed' },
      { status: 500 }
    );
  }
}