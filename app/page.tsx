'use client';

import { useState } from 'react';
import Link from 'next/link';

type Msg = { role: 'user' | 'assistant'; text: string };

export default function Home() {
  const [input, setInput] = useState('');
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);

  async function send() {
    const text = input.trim();
    if (!text || busy) return;
    setInput('');
    const next = [...msgs, { role: 'user' as const, text }];
    setMsgs(next);
    setBusy(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: next.slice(-8, -1),
        }),
      });
      const data = await res.json();
      setMsgs([...next, { role: 'assistant', text: data.text || data.error || 'No response' }]);
    } catch {
      setMsgs([...next, { role: 'assistant', text: 'Network error. Try again.' }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main style={{ height: '100dvh', display: 'flex', flexDirection: 'column', background: '#101012', color: '#f4f4f6' }}>
      <header style={{ padding: '12px 16px', borderBottom: '1px solid rgba(255,255,255,.1)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong>Forge AI</strong>
        <Link href="/exam" style={{ color: '#60a5fa', textDecoration: 'none', fontWeight: 600 }}>Exam Hub →</Link>
      </header>

      <section style={{ flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {msgs.length === 0 && (
          <div style={{ margin: 'auto', textAlign: 'center', color: '#9ca3af' }}>
            <h2 style={{ fontSize: 22, marginBottom: 8 }}>What can I help with?</h2>
            <p>Chat with Mr. Forge or open the Exam Hub.</p>
          </div>
        )}

        {msgs.map((m, i) => (
          <div
            key={i}
            style={{
              alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
              maxWidth: '85%',
              padding: '10px 14px',
              borderRadius: 14,
              background: m.role === 'user' ? '#202026' : '#17171b',
              border: '1px solid rgba(255,255,255,.09)',
              whiteSpace: 'pre-wrap',
            }}
          >
            {m.text}
          </div>
        ))}
        {busy && <div style={{ color: '#60a5fa' }}>Forge is thinking…</div>}
      </section>

      <footer style={{ padding: 12, borderTop: '1px solid rgba(255,255,255,.1)', display: 'flex', gap: 8 }}>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && send()}
          placeholder="Message Forge..."
          style={{ flex: 1, padding: 12, borderRadius: 12, border: '1px solid rgba(255,255,255,.15)', background: '#17171b', color: '#fff' }}
        />
        <button
          onClick={send}
          disabled={busy}
          style={{ padding: '0 18px', borderRadius: 12, background: '#60a5fa', color: '#0b1220', fontWeight: 700 }}
        >
          Send
        </button>
      </footer>
    </main>
  );
}