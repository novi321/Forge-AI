import { NextRequest } from 'next/server';

export const runtime = 'nodejs';

function dbUrl(path: string) {
  const base = (process.env.FIREBASE_DATABASE_URL || 'https://astral-technologies-default-rtdb.firebaseio.com').replace(/\/$/, '');
  return `${base}/${path}.json`;
}

export async function GET(req: NextRequest) {
  try {
    const code = req.nextUrl.searchParams.get('code');
    const url = code ? dbUrl(`lobbies/${code}`) : dbUrl('lobbies');
    const res = await fetch(url, { cache: 'no-store' });
    const data = await res.json();
    return Response.json({ data: data || {} });
  } catch (err: any) {
    return Response.json({ error: err?.message || 'Lobby fetch failed' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action, code, peer, topic, ready } = body;

    if (!code) return Response.json({ error: 'Missing code' }, { status: 400 });

    if (action === 'join' && peer) {
      await fetch(dbUrl(`lobbies/${code}/peers/${encodeURIComponent(peer)}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ joinedAt: Date.now(), ready: !!ready }),
      });
    } else if (action === 'ready') {
      await fetch(dbUrl(`lobbies/${code}/peers/${encodeURIComponent(peer)}/ready`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(true),
      });
    } else if (action === 'create') {
      await fetch(dbUrl(`lobbies/${code}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: topic || 'Exam', createdAt: Date.now(), peers: {} }),
      });
    }

    return Response.json({ ok: true });
  } catch (err: any) {
    return Response.json({ error: err?.message || 'Lobby update failed' }, { status: 500 });
  }
}