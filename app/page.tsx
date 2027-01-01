import Link from 'next/link';

export default function Home() {
  return (
    <main style={{ padding: 24, minHeight: '100dvh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16 }}>
      <h1 style={{ fontSize: 28, fontWeight: 700 }}>Forge AI</h1>
      <p style={{ color: '#9ca3af' }}>Astral Technologies</p>

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
        <Link
          href="/exam"
          style={{ padding: '12px 20px', borderRadius: 12, background: '#60a5fa', color: '#0b1220', fontWeight: 700, textDecoration: 'none' }}
        >
          Open Forge Exam Hub
        </Link>
      </div>
    </main>
  );
}