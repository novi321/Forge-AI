import { NextRequest } from 'next/server';
import { callGemini } from '@/lib/gemini';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const { imageBase64, mimeType = 'image/jpeg' } = await req.json();

    if (!imageBase64) {
      return Response.json({ error: 'No image provided' }, { status: 400 });
    }

    const data = await callGemini({
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: 'Transcribe all handwritten and printed text in this image accurately. Return plain text only.',
            },
            { inlineData: { mimeType, data: imageBase64 } },
          ],
        },
      ],
    });

    const text =
      data?.candidates?.[0]?.content?.parts
        ?.map((p: any) => p.text || '')
        .join('') || '';

    return Response.json({ text });
  } catch (err: any) {
    return Response.json(
      { error: err?.message || 'OCR failed' },
      { status: 500 }
    );
  }
}