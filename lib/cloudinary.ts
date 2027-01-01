export async function uploadToCloudinary(file: File | Blob) {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME || 'iiu9xncx';
  const preset = process.env.CLOUDINARY_UPLOAD_PRESET || 'novi_uploads';

  const fd = new FormData();
  fd.append('file', file);
  fd.append('upload_preset', preset);

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`,
    {
      method: 'POST',
      body: fd,
    }
  );

  if (!res.ok) {
    throw new Error(`Cloudinary upload failed (${res.status})`);
  }

  return (await res.json()) as {
    secure_url: string;
    public_id: string;
    resource_type: string;
  };
}