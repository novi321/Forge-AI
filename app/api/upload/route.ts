import { NextRequest } from 'next/server';
import { uploadToCloudinary } from '@/lib/cloudinary';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const file = form.get('file') as File | null;

    if (!file) {
      return Response.json({ error: 'No file provided' }, { status: 400 });
    }

    const out = await uploadToCloudinary(file);
    return Response.json({
      url: out.secure_url,
      id: out.public_id,
      type: out.resource_type,
    });
  } catch (err: any) {
    return Response.json(
      { error: err?.message || 'Upload failed' },
      { status: 500 }
    );
  }
}