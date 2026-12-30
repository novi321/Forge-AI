function stripTags(html = '') {
  return String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function crawlAndMergeSources(query, subject = '') {
  const q = `${query || ''} ${subject || ''}`.trim();
  if (!q) return [];

  const sources = [];
  try {
    const wikiUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&utf8=&format=json&srlimit=3`;
    const res = await fetch(wikiUrl, {
      headers: { 'User-Agent': 'ForgeAstralSources/1.0' },
      signal: AbortSignal.timeout(3000),
    });
    if (res.ok) {
      const data = await res.json();
      const hits = Array.isArray(data?.query?.search) ? data.query.search : [];
      for (const h of hits) {
        sources.push({
          source: 'wikipedia',
          title: h.title || q,
          snippet: stripTags(h.snippet || '').slice(0, 320),
        });
      }
    }
  } catch {
    // Keep exam generation resilient when offline or rate-limited.
  }

  return sources.slice(0, 4);
}
