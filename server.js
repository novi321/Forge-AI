const coreCache = new Map();
const CORE_TTL_MS = 24 * 60 * 60 * 1000;

function getCoreKey() {
  return String(process.env.CORE_API_KEY || '').trim();
}

async function searchCoreWorks(query, limit = 4) {
  const key = getCoreKey();
  const q = String(query || '').trim();
  if (!key || !q) return [];

  const cacheKey = `${q.toLowerCase()}::${limit}`;
  const hit = coreCache.get(cacheKey);
  if (hit && Date.now() - hit.at < CORE_TTL_MS) return hit.items;

  try {
    const url = new URL('https://api.core.ac.uk/v3/search/works/');
    url.searchParams.set('q', q);
    url.searchParams.set('limit', String(limit));

    const r = await fetchTimeout(url.toString(), {
      headers: {
        Authorization: `Bearer ${key}`,
        'User-Agent': 'ForgeAstral/1.0'
      }
    }, 9000);

    if (r.status === 429) {
      console.warn('CORE rate limited (429), falling back');
      return hit ? hit.items : [];
    }
    if (!r.ok) return [];

    const data = await r.json().catch(() => ({}));
    const items = (data.results || []).map(w => ({
      id: w.id,
      title: String(w.title || 'Untitled').trim(),
      year: w.yearPublished || '',
      url: safeUrl(w.downloadUrl || (Array.isArray(w.sourceFulltextUrls) && w.sourceFulltextUrls[0]) || ''),
      snippet: String(w.abstract || w.fullText || '').replace(/\s+/g, ' ').trim().slice(0, 1400)
    })).filter(x => x.snippet || x.title);

    coreCache.set(cacheKey, { at: Date.now(), items });
    return items;
  } catch (e) {
    console.warn('CORE fetch failed:', e.message);
    return hit ? hit.items : [];
  }
}
