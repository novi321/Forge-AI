const SOURCE_CATALOG = [
  { id: 'src-01', oaiUrl: 'https://erepository.uonbi.ac.ke/oai/request' },
  { id: 'src-02', oaiUrl: 'https://repository.must.ac.ke/oai/request' },
  { id: 'src-03', oaiUrl: 'https://ir-library.ku.ac.ke/oai/request' },
  { id: 'src-04', oaiUrl: 'http://ir.jkuat.ac.ke/oai/request' },
  { id: 'src-05', oaiUrl: 'https://ir.mu.ac.ke/oai/request' },
  { id: 'src-06', oaiUrl: 'https://ir.egerton.ac.ke/oai/request' },
  { id: 'src-07', oaiUrl: 'https://su-plus.strathmore.edu/oai/request' },
  { id: 'src-08', oaiUrl: 'https://repository.tukenya.ac.ke/oai/request' },
  { id: 'src-09', oaiUrl: 'https://repository.dkut.ac.ke/oai/request' },
  { id: 'src-10', oaiUrl: 'https://repository.maseno.ac.ke/oai/request' },
  { id: 'src-11', oaiUrl: 'https://ir.mmust.ac.ke/oai/request' },
  { id: 'src-12', oaiUrl: 'https://ir.uoeld.ac.ke/oai/request' },
  { id: 'src-13', oaiUrl: 'https://repository.chuka.ac.ke/oai/request' },
  { id: 'src-14', oaiUrl: 'https://repository.pu.ac.ke/oai/request' },
  { id: 'src-15', oaiUrl: null },
  ...Array.from({ length: 20 }, (_, i) => ({
    id: `hub-${String(i + 1).padStart(2, '0')}`,
    oaiUrl: null,
  })),
];

const cache = new Map();
const TTL_MS = 12 * 3600_000;

async function fetchOaiTitles(entry, topic) {
  if (!entry.oaiUrl) return [];
  const url = `${entry.oaiUrl}?verb=ListRecords&metadataPrefix=oai_dc`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'ForgeAstralExamBot/1.0' },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return [];
  const xml = await res.text();
  const token = (topic.split(/\s+/)[0] || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return [...xml.matchAll(/<dc:title>([\s\S]*?)<\/dc:title>/gi)]
    .map((m) => m[1].replace(/\s+/g, ' ').trim())
    .filter((title) => !token || new RegExp(token, 'i').test(title))
    .slice(0, 3)
    .map((title) => ({ ref: entry.id, title }));
}

async function fetchArxivFallback(refId, topic) {
  const q = encodeURIComponent(`all:${topic}`);
  const res = await fetch(`https://export.arxiv.org/api/query?search_query=${q}&start=0&max_results=2`, {
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return [];
  const xml = await res.text();
  return [...xml.matchAll(/<title>([\s\S]*?)<\/title>/g)]
    .slice(1, 3)
    .map((m) => ({ ref: refId, title: m[1].replace(/\s+/g, ' ').trim() }));
}

export async function crawlAndMergeSources(topic, subject = '') {
  const cacheKey = `${subject}:${topic}`.toLowerCase();
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.ts < TTL_MS) return cached.items;

  const sample = SOURCE_CATALOG
    .slice()
    .sort(() => Math.random() - 0.5)
    .slice(0, 8);

  const collected = [];
  for (const entry of sample) {
    try {
      const hits = entry.oaiUrl
        ? await fetchOaiTitles(entry, topic)
        : await fetchArxivFallback(entry.id, topic);
      if (hits.length) {
        collected.push(...hits);
      } else {
        collected.push({ ref: entry.id, title: `${topic} (${subject || 'general'}) synthesis` });
      }
    } catch {
      collected.push({ ref: entry.id, title: `${topic} (${subject || 'general'}) synthesis` });
    }
  }

  const items = collected.slice(0, 12);
  cache.set(cacheKey, { ts: Date.now(), items });
  return items;
}
