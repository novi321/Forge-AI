'use client';

import { useState } from 'react';

export default function ExamHub() {
  const [topic, setTopic] = useState('Calculus');
  const [code, setCode] = useState('AST 201');
  const [loading, setLoading] = useState(false);
  const [questions, setQuestions] = useState<any[]>([]);

  async function fetchExam() {
    setLoading(true);
    try {
      const res = await fetch('/api/exam/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic, code, count: 3 }),
      });
      const data = await res.json();
      setQuestions(data.questions || []);
    } catch (e) {
      alert('Failed to generate exam');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{ padding: 20, maxWidth: 760, margin: '0 auto', color: '#f4f4f6' }}>
      <h1 style={{ fontSize: 24, marginBottom: 12 }}>Forge Exam Hub</h1>

      <div style={{ background: '#17171b', padding: 14, borderRadius: 12, marginBottom: 16 }}>
        <input
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="Topic"
          style={{ width: '100%', padding: 10, marginBottom: 8, borderRadius: 8, border: '1px solid #333', background: '#202026', color: '#fff' }}
        />
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Unit Code"
          style={{ width: '100%', padding: 10, marginBottom: 12, borderRadius: 8, border: '1px solid #333', background: '#202026', color: '#fff' }}
        />
        <button
          onClick={fetchExam}
          disabled={loading}
          style={{ width: '100%', padding: 12, borderRadius: 10, background: '#60a5fa', color: '#0b1220', fontWeight: 700 }}
        >
          {loading ? 'Fetching paper…' : 'Fetch Exam'}
        </button>
      </div>

      {questions.map((q, i) => (
        <div key={i} style={{ background: '#17171b', padding: 16, borderRadius: 12, marginBottom: 12 }}>
          <h3 style={{ marginBottom: 6 }}>Q{i + 1} · {q.t} ({q.m}m)</h3>
          <p style={{ marginBottom: 8 }}>{q.p}</p>
          <textarea
            placeholder="Write your answer…"
            style={{ width: '100%', minHeight: 90, padding: 10, borderRadius: 8, border: '1px solid #333', background: '#202026', color: '#fff' }}
          />
        </div>
      ))}
    </main>
  );
}