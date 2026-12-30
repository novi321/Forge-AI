const LK = 'fm_c';
const QK = 'fm_q';
const MK = 'fm_m';
const PK = 'fm_profile';
const DK = 'fm_docs';
const PG = '<svg viewBox="0 0 32 32" width="18" height="18" fill="none" stroke="#60a5fa" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4v3M7 11l9-4 9 4M10 11v4h12v-4M6 19l10-4 10 4M9 19v8h14v-8M14 27v-4h4v4"/></svg>';

const SVG_COPY = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
const SVG_EDIT = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
const SVG_EXPAND = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>';
const SVG_EXPORT = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/></svg>';
const SVG_PDF = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#f87171" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 15h8"/></svg>';
const SVG_DOCX = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#60a5fa" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h5"/></svg>';

let _sr = 0;
const scB = () => {
  if (_sr) return;
  _sr = requestAnimationFrame(() => {
    const m = $('sc');
    if (m) m.scrollTop = m.scrollHeight;
    _sr = 0;
  });
};

const $ = (id) => document.getElementById(id);
const rd = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } };
const wr = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cleanText = (s) => String(s || '')
  .replace(/\*\*([^*]+)\*\*/g, '$1')
  .replace(/\.{3,}\s*$/gm, '.')
  .replace(/\n{3,}/g, '\n\n')
  .trim();
const tt = (m) => {
  const t = $('tt');
  if (!t) return;
  t.textContent = m;
  t.classList.add('show');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('show'), 2200);
};
const resizeIn = (el) => {
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 140) + 'px';
};

let cs = rd(LK, []);
let ac = null;
let md = rd(MK, 'Auto');
let profile = rd(PK, null);
let docs = rd(DK, []);
let ag = '';
let fs = [];
let ab = null;
let busy = 0;
let sq = 0;
let pop = null;
let A = {};
let Q = {};
let holdId = null;
let multi = 0;
let sel = new Set();

function ringHtml(pct, label = '') {
  const p = Math.max(0, Math.min(100, Number(pct) || 0));
  const r = 18;
  const circ = 2 * Math.PI * r;
  const offset = circ - (p / 100) * circ;
  return `
    <span class="forge-ring" style="display:inline-flex;align-items:center;gap:8px">
      <svg width="44" height="44" viewBox="0 0 44 44">
        <circle cx="22" cy="22" r="${r}" fill="none" stroke="rgba(148,163,184,.25)" stroke-width="4"/>
        <circle cx="22" cy="22" r="${r}" fill="none" stroke="#60a5fa" stroke-width="4" stroke-linecap="round"
          stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}" transform="rotate(-90 22 22)"/>
        <text x="22" y="26" text-anchor="middle" fill="#e2e8f0" font-size="10.5" font-weight="700">${p}%</text>
      </svg>
      ${label ? `<span style="font-size:12px;color:#cbd5e1">${esc(label)}</span>` : ''}
    </span>
  `;
}

function downloadDocAsPdf(docItem, pctEl) {
  let pct = 0;
  const iv = setInterval(() => {
    pct = Math.min(100, pct + 25);
    if (pctEl) pctEl.innerHTML = ringHtml(pct, 'PDF');
    if (pct >= 100) clearInterval(iv);
  }, 80);

  const body = esc(docItem.notes?.join('\n') || docItem.summary || docItem.title);
  const win = window.open('', '_blank', 'noopener');
  if (win) {
    win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(docItem.title)}</title><style>body{font-family:system-ui,sans-serif;padding:32px;line-height:1.6;max-width:760px;margin:auto;white-space:pre-wrap;}</style></head><body><h2>${esc(docItem.title)}</h2><p>Author: ${esc(docItem.author || 'Author unknown')}</p><hr>${body}</body></html>`);
    win.document.close();
    win.focus();
    win.print();
  }
}

function downloadDocAsDocx(docItem, pctEl) {
  let pct = 0;
  const iv = setInterval(() => {
    pct = Math.min(100, pct + 25);
    if (pctEl) pctEl.innerHTML = ringHtml(pct, 'DOCX');
    if (pct >= 100) clearInterval(iv);
  }, 80);

  const content = `<h2>${esc(docItem.title)}</h2><p><b>Author:</b> ${esc(docItem.author || 'Author unknown')}</p><p>${esc(docItem.summary || '')}</p><pre>${esc((docItem.notes || []).join('\n'))}</pre>`;
  const blob = new Blob([`<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>${content}</body></html>`], { type: 'application/msword' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${(docItem.title || 'document').replace(/[^a-z0-9]+/gi, '_').toLowerCase()}.doc`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function renderHomeDocsShelf() {
  const hero = $('hero');
  if (!hero) return;
  let shelf = $('fm-docShelf');
  if (!shelf) {
    shelf = document.createElement('div');
    shelf.id = 'fm-docShelf';
    shelf.style.cssText = 'width:100%;max-width:720px;margin-top:16px;display:flex;flex-direction:column;gap:8px';
    hero.appendChild(shelf);
  }

  const dropZoneHtml = `
    <div id="fm-dropZone" style="border:1.5px dashed rgba(96,165,250,.55);border-radius:14px;padding:12px 14px;text-align:center;background:rgba(15,23,42,.45);cursor:pointer">
      <div style="font-size:13px;font-weight:600;color:#e2e8f0">Drag &amp; drop Documents or Videos here (or tap to browse)</div>
      <div style="font-size:11.5px;color:#94a3b8;margin-top:2px">AI scans, renames by content, attributes author (or Author unknown), and backs up to Cloudinary</div>
      <div id="fm-uploadProgress" style="margin-top:8px"></div>
    </div>
  `;

  const cardsHtml = docs.map((d, i) => {
    const isVideo = /^video\//i.test(d.mimeType || '') || /\.(mp4|mov|webm|mkv)$/i.test(d.url || '');
    return `
      <div style="border:1px solid rgba(148,163,184,.22);border-radius:12px;padding:10px 12px;background:rgba(15,23,42,.65);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
        <div style="min-width:0;flex:1;text-align:left">
          <div style="font-weight:700;font-size:13.5px;color:#f8fafc">${esc(d.title)}</div>
          <div style="font-size:11.5px;color:#94a3b8">Author: ${esc(d.author || 'Author unknown')} · ${esc(d.status || 'Scanned')}</div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
          <span id="fm-dlRing-${i}"></span>
          ${d.url ? `<a href="${esc(d.url)}" download="${esc(d.title)}" target="_blank" rel="noopener" style="font-size:12px;padding:5px 9px;border-radius:8px;background:#1e293b;color:#93c5fd;text-decoration:none">${isVideo ? 'Download Video' : 'Cloudinary File'}</a>` : ''}
          <button type="button" data-pdf-doc="${i}" style="font-size:12px;padding:5px 9px;border-radius:8px;border:0;background:#334155;color:#fff;cursor:pointer">PDF</button>
          <button type="button" data-docx-doc="${i}" style="font-size:12px;padding:5px 9px;border-radius:8px;border:0;background:#2563eb;color:#fff;cursor:pointer">DOCX</button>
        </div>
      </div>
    `;
  }).join('');

  shelf.innerHTML = dropZoneHtml + cardsHtml;

  const dz = $('fm-dropZone');
  dz?.addEventListener('click', () => $('fp')?.click());
  dz?.addEventListener('dragover', (e) => { e.preventDefault(); dz.style.borderColor = '#38bdf8'; });
  dz?.addEventListener('dragleave', () => { dz.style.borderColor = 'rgba(96,165,250,.55)'; });
  dz?.addEventListener('drop', (e) => {
    e.preventDefault();
    dz.style.borderColor = 'rgba(96,165,250,.55)';
    if (e.dataTransfer?.files?.length) {
      tab('home');
      pf(e.dataTransfer.files);
    }
  });

  shelf.querySelectorAll('[data-pdf-doc]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.pdfDoc);
      downloadDocAsPdf(docs[idx], $(`fm-dlRing-${idx}`));
    });
  });
  shelf.querySelectorAll('[data-docx-doc]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.docxDoc);
      downloadDocAsDocx(docs[idx], $(`fm-dlRing-${idx}`));
    });
  });
}

function applyProfileBadge() {
  const sub = document.querySelector('#hero span[style*="var(--f3)"]');
  if (!sub) return;
  if (profile?.name) {
    const avatar = profile.photo
      ? `<img src="${esc(profile.photo)}" alt="${esc(profile.name)}" style="width:22px;height:22px;border-radius:999px;object-fit:cover;vertical-align:middle;margin-right:6px">`
      : '';
    sub.innerHTML = `${avatar}${esc(profile.name)} · Forge · Astral Technologies`;
  } else {
    sub.textContent = 'Forge · Astral Technologies';
  }
}

function detectClientAutoMode(prompt = '') {
  const q = String(prompt || '').trim();
  const deep = /(deep research|comprehensive|exhaustive|prove|derive|architecture|compare|audit|full guide)/i.test(q);
  if (deep || q.length > 420) return 'enhanced';
  if (q.length < 85 && !/\b(explain|why|how|code|exam|math)\b/i.test(q)) return 'fast';
  return 'standard';
}

function sm(m) {
  md = ['Auto', 'Fast', 'Standard', 'Enhanced'].includes(m) ? m : 'Auto';
  wr(MK, md);
  if ($('ml')) $('ml').textContent = md;
  ['A', 'F', 'S', 'E'].forEach((k) => $(`c${k}`)?.classList.toggle('hidden', md[0] !== k));
  $('mn')?.classList.add('hidden');
  $('mp')?.classList.remove('open');
}
sm(md);

const toggleMenu = (e) => { e.stopPropagation(); const o = !$('mn').classList.toggle('hidden'); $('mp')?.classList.toggle('open', o); };
const toggleGallery = (e) => { e.stopPropagation(); $('gm').classList.toggle('hidden'); };
const sa = (a) => { ag = a; rt(); $('in').focus(); };

function rt() {
  const t = $('tr');
  const p = [];
  if (ag) p.push(`<span class="chip">${esc(ag)} <button type="button" onclick="ag='';rt()">×</button></span>`);
  fs.forEach((f, i) => p.push(`<span class="chip">${esc(f.n)} <button type="button" onclick="fs.splice(${i},1);rt()">×</button></span>`));
  t.innerHTML = p.join('');
  t.classList.toggle('hidden', !p.length);
}

async function pf(ls) {
  for (const f of ls || []) {
    const isImage = /^image\//i.test(f.type);
    const isVideo = /^video\//i.test(f.type);
    let textExcerpt = '';
    let imgBase64 = '';

    if (isImage) {
      imgBase64 = await new Promise((r) => {
        const x = new FileReader();
        x.onload = () => r(String(x.result || '').split(',')[1] || '');
        x.onerror = () => r('');
        x.readAsDataURL(f);
      });
      if (imgBase64) fs.push({ n: f.name, mt: f.type, img: imgBase64 });
    } else if (!isVideo && f.size < 2e6) {
      textExcerpt = (await f.text().catch(() => '')).slice(0, 16000);
      fs.push({ n: f.name, tx: textExcerpt });
    }

    const progEl = $('fm-uploadProgress');
    if (progEl) progEl.innerHTML = ringHtml(0, `Uploading ${f.name}`);

    let cloudUrl = '';
    try {
      const up = await window.ForgeSync?.uploadCloudinaryFile?.(f, 'forge-astral/uploads', (pct) => {
        if (progEl) progEl.innerHTML = ringHtml(pct, `Uploading ${f.name}`);
      });
      cloudUrl = up?.url || '';
    } catch (err) {
      tt(err?.message || 'Upload error');
    }

    if (progEl) progEl.innerHTML = ringHtml(100, `AI scanning ${f.name}`);

    let scan = { title: f.name.replace(/\.[^.]+$/, ''), author: 'Author unknown', summary: '', examples: [], practiceQuestions: [], notes: [] };
    try {
      const sr = await fetch('/api/doc/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName: f.name, mimeType: f.type || 'application/octet-stream', textExcerpt }),
      });
      if (sr.ok) scan = await sr.json();
    } catch {}

    const docRecord = {
      id: `doc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      originalName: f.name,
      title: scan.title || f.name,
      author: scan.author || 'Author unknown',
      summary: scan.summary || '',
      examples: scan.examples || [],
      practiceQuestions: scan.practiceQuestions || [],
      notes: scan.notes || (textExcerpt ? [textExcerpt.slice(0, 1200)] : []),
      mimeType: f.type || 'application/octet-stream',
      url: cloudUrl,
      status: 'AI Scanned',
      uploadedAt: Date.now(),
    };

    docs.unshift(docRecord);
    docs = docs.slice(0, 30);
    wr(DK, docs);
    renderHomeDocsShelf();
    if (progEl) progEl.innerHTML = '';

    window.ForgeSync?.saveAll?.({
      profile,
      chats: cs,
      documents: docs,
      examHistory: rd('astral_history', []),
      masteredTopics: rd('astral_mastered', []),
    }).catch(() => {});
  }
  rt();
}

async function fetchPixabayImages(query, targetTurnId = null) {
  const q = String(query || '').trim() || 'science';
  const r = await fetch(`/api/media?q=${encodeURIComponent(q)}`);
  const data = await r.json().catch(() => ({ hits: [] }));
  const hits = Array.isArray(data?.hits) ? data.hits : [];
  if (!r.ok || !hits.length) {
    tt(data?.error || 'No Pixabay images found');
    return [];
  }
  if (targetTurnId) {
    const box = $(`m${targetTurnId}`);
    if (box) {
      box.className = 'media-grid';
      box.innerHTML = hits.slice(0, 4).map((h) => `<img src="${esc(h.webformatURL || h.previewURL)}" alt="${esc(h.tags || q)}" loading="lazy">`).join('');
    }
  }
  return hits;
}

const gc = () => {
  let c = cs.find((x) => x.id === ac);
  if (!c) {
    c = { id: 'c' + Date.now().toString(36), t: 'New chat', m: [] };
    cs.unshift(c);
    ac = c.id;
    wr(LK, cs);
  }
  return c;
};

function tab(t) {
  document.querySelectorAll('#fnav button[data-t]').forEach((b) => b.classList.toggle('on', b.dataset.t === t));
  $('chats').classList.toggle('hidden', t !== 'chats');
  $('feed').classList.toggle('hidden', t !== 'home');
  $('dock').classList.toggle('hidden', t !== 'home');
  $('hero').classList.toggle('hidden', t !== 'home' || !document.body.classList.contains('empty'));
  if (t === 'home') renderHomeDocsShelf();
  if (t === 'chats') { exitDel(); rc(); }
}

const fresh = () => {
  ac = null;
  $('feed').innerHTML = '';
  document.body.classList.add('empty');
  tab('home');
};

function oc(id) {
  if (multi) { togSel(id); return; }
  const c = cs.find((x) => x.id === id);
  if (!c) return;
  ac = id;
  $('feed').innerHTML = '';
  document.body.classList.remove('empty');
  tab('home');
  let u = '';
  c.m.forEach((x, i) => {
    const d = document.createElement('div');
    d.className = 'turn';
    d.dataset.msgIndex = String(i);
    if (x.r === 'u') { u = x.x; d.innerHTML = `<div class="ub">${esc(x.x)}</div>`; }
    else {
      const k = `h_${id}_${i}`;
      A[k] = x.x; Q[k] = u;
      d.innerHTML = `<div class="rp">${fmt(x.x)}</div><div class="acts">${actsHtml(k, i)}</div>`;
    }
    $('feed').appendChild(d);
  });
  ts($('feed'), true);
  scB();
}

const openDel = (id) => { holdId = id; sel = new Set([id]); $('delBar').classList.remove('hidden'); $('dOne').classList.remove('hidden'); $('dMulti').classList.remove('hidden'); $('dSel').classList.add('hidden'); rc(); };
const enterMulti = () => { multi = 1; $('dOne').classList.add('hidden'); $('dMulti').classList.add('hidden'); $('dSel').classList.remove('hidden'); updSel(); rc(); };
const togSel = (id) => { sel.has(id) ? sel.delete(id) : sel.add(id); updSel(); rc(); };
const updSel = () => { $('dSel').textContent = `Delete Selected (${sel.size})`; };
const delOne = () => { if (!holdId) return; cs = cs.filter((x) => x.id !== holdId); if (ac === holdId) ac = null; wr(LK, cs); tt('Deleted'); exitDel(); rc(); };
const delSel = () => { if (!sel.size) return; cs = cs.filter((x) => !sel.has(x.id)); if (ac && sel.has(ac)) ac = null; wr(LK, cs); tt(`Deleted ${sel.size}`); exitDel(); rc(); };
const exitDel = () => { holdId = null; multi = 0; sel.clear(); $('delBar').classList.add('hidden'); rc(); };

const rc = () => {
  $('cl').innerHTML = cs.map((c) => `<div class="crow ${sel.has(c.id) ? 'sel' : ''}" data-cid="${esc(c.id)}">
      <div class="row" style="min-width:0;flex:1">
        ${multi ? `<span class="chk">${sel.has(c.id) ? '✓' : ''}</span>` : ''}
        <div style="min-width:0">
          <div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(c.t)}</div>
          <div style="font-size:11.5px;color:var(--f3)">${c.m.length} msgs</div>
        </div>
      </div>
    </div>`).join('') || '<span style="color:var(--f3)">No chats yet.</span>';
};

window.switchCodeCardTab = (cardId, mode) => {
  const card = $(cardId);
  if (!card) return;
  const codePane = card.querySelector('[data-pane="code"]');
  const prevPane = card.querySelector('[data-pane="preview"]');
  card.querySelectorAll('.cb-tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === mode));
  if (mode === 'preview' && prevPane) {
    codePane.classList.add('hidden');
    prevPane.classList.remove('hidden');
    const frame = prevPane.querySelector('iframe');
    const raw = codePane.querySelector('pre')?.textContent || '';
    if (frame && !frame.dataset.loaded) {
      const url = URL.createObjectURL(new Blob([raw], { type: 'text/html;charset=utf-8' }));
      frame.src = url;
      frame.dataset.loaded = '1';
    }
  } else {
    prevPane?.classList.add('hidden');
    codePane?.classList.remove('hidden');
  }
};

window.openHtmlBlobPreview = (cardId) => {
  const raw = $(cardId)?.querySelector('[data-pane="code"] pre')?.textContent || '';
  const url = URL.createObjectURL(new Blob([raw], { type: 'text/html;charset=utf-8' }));
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

window.toggleCodeCardExpand = (cardId) => {
  $(cardId)?.querySelectorAll('.cb-pane').forEach((p) => p.classList.toggle('expanded'));
};

function renderCodeBlock(lang, rawCode) {
  const norm = String(lang || 'code').trim().toLowerCase();
  const cardId = `cb_${Math.random().toString(36).slice(2, 8)}`;
  const preId = `pre_${Math.random().toString(36).slice(2, 8)}`;
  const isHtml = norm === 'html' || norm === 'htm';
  const leftControls = isHtml
    ? `<div class="cb-tabs"><button type="button" class="cb-tab active" data-tab="code" onclick="switchCodeCardTab('${cardId}','code')">Code</button><button type="button" class="cb-tab" data-tab="preview" onclick="switchCodeCardTab('${cardId}','preview')">Preview</button></div>`
    : `<span style="font-size:12px;font-weight:600;color:#cbd5e1">${esc(norm || 'code')}</span>`;
  const expandAction = isHtml
    ? `<button type="button" class="cb-icon-btn" title="Open Blob Preview" onclick="openHtmlBlobPreview('${cardId}')">${SVG_EXPAND}</button>`
    : `<button type="button" class="cb-icon-btn" title="Expand" onclick="toggleCodeCardExpand('${cardId}')">${SVG_EXPAND}</button>`;
  const previewPane = isHtml ? `<div class="cb-pane hidden" data-pane="preview"><iframe class="cb-preview-frame" sandbox="allow-scripts"></iframe></div>` : '';
  return `<div class="cb-card" id="${cardId}"><div class="cb-bar">${leftControls}<div class="cb-tools"><button type="button" class="cb-icon-btn" title="Copy" onclick="navigator.clipboard?.writeText($('${preId}').textContent).then(()=>tt('Copied'))">${SVG_COPY}</button>${expandAction}</div></div><div class="cb-pane" data-pane="code"><pre id="${preId}">${esc(rawCode)}</pre></div>${previewPane}</div>`;
}

function fmt(s) {
  const C = [], M = [];
  let t = cleanText(s).replace(/```([\w+-]*)\n?([\s\S]*?)```/g, (_, l, c) => `@@C${C.push([l || 'code', c.trim()]) - 1}@@`);
  if (window.ForgeMath?.extractMath) t = window.ForgeMath.extractMath(t, M);
  else t = t.replace(/\$\$([\s\S]+?)\$\$/g, (_, e) => `@@M${M.push([1, e]) - 1}@@`).replace(/\\\[([\s\S]+?)\\\]/g, (_, e) => `@@M${M.push([1, e]) - 1}@@`).replace(/\$([^$\n]+?)\$/g, (_, e) => `@@M${M.push([0, e]) - 1}@@`);
  t = esc(t).replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/^###?\s+(.+)$/gm, '$1').replace(/\n/g, '<br>');
  t = t.replace(/@@C(\d+)@@/g, (_, i) => renderCodeBlock(C[i][0], C[i][1]));
  if (window.ForgeMath?.restoreMath) t = window.ForgeMath.restoreMath(t, M, esc);
  else t = t.replace(/@@M(\d+)@@/g, (_, i) => M[i][0] ? `\\[${esc(M[i][1])}\\]` : `\\(${esc(M[i][1])}\\)`);
  return t;
}

window.toggleExportMenu = (menuId) => {
  document.querySelectorAll('.export-menu').forEach((el) => { if (el.id !== menuId) el.classList.add('hidden'); });
  $(menuId)?.classList.toggle('hidden');
};
window.exportReplyDocx = (replyId) => {
  const text = cleanText(A[replyId] || '');
  const blob = new Blob([`<!DOCTYPE html><html><body>${text.split('\n\n').map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('')}</body></html>`], { type: 'application/msword' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = `forge-reply-${replyId}.doc`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  $(`exp_${replyId}`)?.classList.add('hidden');
};
window.exportReplyPdf = (replyId) => {
  const text = cleanText(A[replyId] || '');
  const win = window.open('', '_blank', 'noopener');
  if (!win) return;
  win.document.write(`<!DOCTYPE html><html><body style="font-family:system-ui,sans-serif;padding:32px;white-space:pre-wrap">${esc(text)}</body></html>`);
  win.document.close(); win.focus(); win.print();
  $(`exp_${replyId}`)?.classList.add('hidden');
};
window.doShare = (id) => {
  const text = A[id] || '';
  if (navigator.share) return navigator.share({ text }).catch(() => {});
  navigator.clipboard?.writeText(text).then(() => tt('Copied')).catch(() => {});
};

const actsHtml = (id, msgIndex = -1) => `
  <button type="button" class="ab" title="Copy" onclick="navigator.clipboard?.writeText(A['${id}']||'').then(()=>tt('Copied'))">${SVG_COPY}</button>
  <button type="button" class="ab" title="Retry" onclick="go(Q['${id}'], '${id}', ${msgIndex})"><svg class="ic" viewBox="0 0 24 24"><path d="M23 4v6h-6M20.5 15a9 9 0 1 1-2.1-9.4L23 10"/></svg></button>
  <div class="export-wrap">
    <button type="button" class="ab" title="Export" onclick="event.stopPropagation();toggleExportMenu('exp_${id}')">${SVG_EXPORT}</button>
    <div class="export-menu hidden" id="exp_${id}">
      <button type="button" class="export-item" onclick="exportReplyPdf('${id}')">${SVG_PDF}<span>Export to PDF</span></button>
      <button type="button" class="export-item" onclick="exportReplyDocx('${id}')">${SVG_DOCX}<span>Export to Word/DOCX</span></button>
    </div>
  </div>
  <button type="button" class="ab" title="Share" onclick="doShare('${id}')"><svg class="ic" viewBox="0 0 24 24"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg></button>`;

function waitForMathJax(cb, tries = 30) {
  if (window.MathJax?.typesetPromise) return cb();
  if (tries <= 0) return;
  setTimeout(() => waitForMathJax(cb, tries - 1), 100);
}
const ts = (el, immediate = false) => {
  if (window.ForgeMath?.typesetMath) return window.ForgeMath.typesetMath(el, { immediate });
  waitForMathJax(() => window.MathJax?.typesetPromise?.([el]).catch(() => {}));
};
const net = (e) => !navigator.onLine || /failed to fetch|networkerror|load failed/i.test(String(e?.message || e || ''));
const sB = (o) => {
  busy = o;
  const b = $('sb');
  if (!b) return;
  b.classList.toggle('stop', !!o);
  b.innerHTML = o ? '<svg class="ic" viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none"/></svg>' : '<svg class="ic" viewBox="0 0 24 24"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
};

async function ask(p, cb, sig) {
  const requestedMode = (p.mode || 'auto').toLowerCase();
  const effectiveMode = requestedMode === 'auto' ? detectClientAutoMode(p.prompt) : requestedMode;
  const body = { prompt: p.prompt, history: p.history || [], images: p.images || [], mode: requestedMode, model: 'gemini-3.5-flash-lite', preferGroq: effectiveMode === 'fast' };

  const res = await fetch('/api/chat/stream', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: sig });
  if (!res.ok || !res.body) {
    const res2 = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: sig });
    const data = await res2.json();
    const text = cleanText(data?.text ?? data?.reply ?? '');
    cb?.(text);
    return text;
  }

  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '', full = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split('\n');
    buf = lines.pop() || '';
    for (const l of lines) {
      if (!l.startsWith('data: ')) continue;
      const raw = l.slice(6).trim();
      if (!raw || raw === '[DONE]') continue;
      try {
        const e = JSON.parse(raw);
        if (e.error) throw new Error(e.error);
        if (e.delta) { full += e.delta; cb?.(cleanText(full)); }
      } catch {}
    }
  }
  return cleanText(full);
}

async function go(ov, retryTurnId = null, retryMsgIndex = -1) {
  if (busy) return;
  const i = $('in');
  const tx = (ov ?? i.value).trim();
  if (!tx && !fs.length) return;
  const isRetry = Boolean(retryTurnId);
  if (!isRetry && ov === undefined) { i.value = ''; i.style.height = 'auto'; }
  document.body.classList.remove('empty');
  $('hero')?.classList.add('hidden');

  const c = gc();
  const ca = ag, pf2 = fs.slice();
  const u = tx || 'Analyze attached files';
  const history = c.m.slice(-8).map((x) => ({ role: x.r === 'u' ? 'user' : 'assistant', text: x.x }));
  const pr = (ca ? `[Agent: ${ca}] ` : '') + u + pf2.filter((f) => f.tx).map((f) => `\n[${f.n}]\n${f.tx}`).join('');
  const im = pf2.filter((f) => f.img).map((f) => ({ mimeType: f.mt, data: f.img }));

  if (!isRetry) { ag = ''; fs = []; rt(); c.m.push({ r: 'u', x: u }); if (c.t === 'New chat') c.t = u.slice(0, 36); wr(LK, cs); }

  const id = retryTurnId || `t${++sq}`;
  Q[id] = u; A[id] = '';
  let d = isRetry ? $('feed').querySelector(`[data-turn-id="${id}"]`) : null;
  if (!d) { d = document.createElement('div'); d.className = 'turn'; d.dataset.turnId = id; $('feed').appendChild(d); }
  d.innerHTML = `<div class="ub">${esc(u)}</div><div class="pl pop-load" id="l${id}"><span class="pr"></span>${PG}</div><div class="rp hidden" id="r${id}"></div><div id="m${id}"></div><div class="acts hidden" id="a${id}"></div>`;
  scB();

  ab = new AbortController();
  sB(1);
  try {
    const an = await ask({ prompt: pr, history, images: im, mode: md.toLowerCase() }, (s) => {
      const r = $(`r${id}`); r.classList.remove('hidden'); r.innerHTML = fmt(s); ts(r, false); scB();
    }, ab.signal);
    $(`l${id}`)?.remove();
    const r = $(`r${id}`); r.classList.remove('hidden'); r.innerHTML = fmt(an); ts(r, true); A[id] = an;
    const msgIdx = isRetry && retryMsgIndex >= 0 ? retryMsgIndex : c.m.length;
    const a = $(`a${id}`); a.classList.remove('hidden'); a.innerHTML = actsHtml(id, msgIdx);
    if (isRetry && retryMsgIndex >= 0 && c.m[retryMsgIndex]?.r === 'a') c.m[retryMsgIndex] = { r: 'a', x: an.slice(0, 4000) };
    else c.m.push({ r: 'a', x: an.slice(0, 4000) });
    wr(LK, cs);
    window.ForgeSync?.saveAll?.({ profile, chats: cs, documents: docs, examHistory: rd('astral_history', []), masteredTopics: rd('astral_mastered', []) }).catch(() => {});
  } catch (e) {
    $(`l${id}`)?.remove();
    const r = $(`r${id}`); r.classList.remove('hidden');
    if (e?.name === 'AbortError') r.textContent = 'Stopped.';
    else if (net(e)) { const q = rd(QK, []); q.push(u); wr(QK, q.slice(-10)); r.innerHTML = '<span style="color:#fcd34d">Waiting for internet.</span>'; }
    else r.innerHTML = `<span style="color:var(--er)">Failed: ${esc(e?.message || 'try again')}</span>`;
  } finally { ab = null; sB(0); scB(); }
}

let _astralLoaded = false, _astralLoading = null;
async function _loadAstral() {
  if (_astralLoaded) return;
  if (_astralLoading) return _astralLoading;
  _astralLoading = (async () => {
    if (!document.querySelector('link[data-astral]')) {
      const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = './Astral/astral.css'; css.dataset.astral = '1'; document.head.appendChild(css);
    }
    const r = await fetch('./Astral/hub.html');
    if (!r.ok) throw new Error(`hub.html ${r.status}`);
    $('examHubMount').innerHTML = await r.text();
    if (!document.querySelector('script[data-astral]')) {
      await new Promise((resolve, reject) => {
        const sc = document.createElement('script'); sc.type = 'module'; sc.src = './Astral/astral.js'; sc.dataset.astral = '1'; sc.onload = resolve; sc.onerror = () => reject(new Error('astral.js failed to load')); document.body.appendChild(sc);
      });
    }
    for (let i = 0; i < 20 && !window.ForgeExam; i++) await new Promise((r2) => setTimeout(r2, 100));
    if (!window.ForgeExam) throw new Error('ForgeExam global missing');
    _astralLoaded = true;
  })();
  try { await _astralLoading; } finally { _astralLoading = null; }
}

async function openExamHub() {
  try {
    if (!_astralLoaded) tt('Loading Exam Hub...');
    await _loadAstral();
    window.ForgeExam?.open?.();
  } catch (e) {
    tt('Exam Hub failed to load');
  }
}

function dp() { if (pop) { pop.remove(); pop = null; } }
function sp(b) {
  dp();
  const k = b.cloneNode(true); k.querySelectorAll('.pop').forEach((x) => x.remove());
  const tx = (k.innerText || k.textContent || '').trim();
  if (!tx) return;
  const p = document.createElement('div'); p.className = 'pop';
  p.innerHTML = `<button type="button" class="pop-btn" data-a="e">${SVG_EDIT}<span>Edit</span></button><button type="button" class="pop-btn" data-a="c">${SVG_COPY}<span>Copy</span></button>`;
  p.onclick = (e) => {
    e.stopPropagation();
    const a = e.target.closest('button')?.dataset.a;
    if (a === 'c') navigator.clipboard?.writeText(tx).then(() => tt('Copied')).catch(() => {});
    if (a === 'e') { const i = $('in'); i.value = tx; resizeIn(i); i.focus(); }
    dp();
  };
  b.appendChild(p); pop = p;
}

document.addEventListener('click', (e) => {
  const hub = document.getElementById('examHub');
  if (hub && !hub.hidden) return;
  const cr = e.target.closest?.('.crow');
  if (cr) oc(cr.dataset.cid);
  if (!e.target.closest?.('#mn') && !e.target.closest?.('#mp')) { $('mn')?.classList.add('hidden'); $('mp')?.classList.remove('open'); }
  if (!e.target.closest?.('#gm') && !e.target.closest?.('#fnav button:last-child')) $('gm')?.classList.add('hidden');
  if (!e.target.closest?.('.export-wrap')) document.querySelectorAll('.export-menu').forEach((el) => el.classList.add('hidden'));
  if (pop && !e.target.closest?.('.pop')) dp();
});

document.addEventListener('dragover', (e) => e.preventDefault());
document.addEventListener('drop', (e) => {
  const hub = document.getElementById('examHub');
  if (hub && !hub.hidden) return;
  if (e.dataTransfer?.files?.length) {
    e.preventDefault();
    tab('home');
    pf(e.dataTransfer.files);
  }
});

(function () {
  const s = 'I am Forge AI built by Astral Technologies';
  const el = $('twt');
  let i = 0, d = 0;
  const tk = () => {
    if (!el) return;
    el.textContent = s.slice(0, i);
    if (!d && i < s.length) { i++; setTimeout(tk, 75); }
    else if (!d) { d = 1; setTimeout(tk, 1800); }
    else if (i > 0) { i--; setTimeout(tk, 38); }
    else { d = 0; setTimeout(tk, 500); }
  };
  tk();
})();

applyProfileBadge();
renderHomeDocsShelf();

let _cs = null, _cf = 'environment';
async function openCam() {
  if (!navigator.mediaDevices?.getUserMedia) { $('cp').click(); return; }
  try {
    if (_cs) _cs.getTracks().forEach((t) => t.stop());
    _cs = await navigator.mediaDevices.getUserMedia({ video: { facingMode: _cf }, audio: false });
    $('camVid').srcObject = _cs; $('camOv').classList.remove('hidden');
  } catch { $('cp').click(); }
}
function closeCam() { if (_cs) { _cs.getTracks().forEach((t) => t.stop()); _cs = null; } $('camVid').srcObject = null; $('camOv').classList.add('hidden'); }
function flipCam() { _cf = _cf === 'environment' ? 'user' : 'environment'; openCam(); }
function snapCam() {
  const v = $('camVid'); if (!v.videoWidth) return;
  const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
  c.getContext('2d').drawImage(v, 0, 0);
  fs.push({ n: 'photo-' + Date.now().toString(36) + '.jpg', mt: 'image/jpeg', img: c.toDataURL('image/jpeg', 0.85).split(',')[1] });
  rt(); closeCam(); tt('Photo captured');
}

window.openExamHub = openExamHub;
window.fetchPixabayImages = fetchPixabayImages;
window.askForgeAI = ask;
window.fmtForge = fmt;
