const LK = 'fm_c';
const QK = 'fm_q';
const MK = 'fm_m';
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
  t._h = setTimeout(() => t.classList.remove('show'), 1800);
};
const resizeIn = (el) => {
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 140) + 'px';
};

let cs = rd(LK, []);
let ac = null;
let md = rd(MK, 'Auto');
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

const toggleMenu = (e) => {
  e.stopPropagation();
  const o = !$('mn').classList.toggle('hidden');
  $('mp')?.classList.toggle('open', o);
};
const toggleGallery = (e) => {
  e.stopPropagation();
  $('gm').classList.toggle('hidden');
};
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
    if (/^image\//i.test(f.type)) {
      const d = await new Promise((r) => {
        const x = new FileReader();
        x.onload = () => r(String(x.result || '').split(',')[1] || '');
        x.onerror = () => r('');
        x.readAsDataURL(f);
      });
      if (d) fs.push({ n: f.name, mt: f.type, img: d });
    } else if (f.size < 2e6) {
      fs.push({ n: f.name, tx: (await f.text().catch(() => '')).slice(0, 16000) });
    }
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
      box.innerHTML = hits.slice(0, 4).map((h) => (
        `<img src="${esc(h.webformatURL || h.previewURL)}" alt="${esc(h.tags || q)}" loading="lazy">`
      )).join('');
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
    if (x.r === 'u') {
      u = x.x;
      d.innerHTML = `<div class="ub">${esc(x.x)}</div>`;
    } else {
      const k = `h_${id}_${i}`;
      A[k] = x.x;
      Q[k] = u;
      d.innerHTML = `<div class="rp">${fmt(x.x)}</div><div class="acts">${actsHtml(k, i)}</div>`;
    }
    $('feed').appendChild(d);
  });
  ts($('feed'), true);
  scB();
}

const openDel = (id) => {
  holdId = id;
  sel = new Set([id]);
  $('delBar').classList.remove('hidden');
  $('dOne').classList.remove('hidden');
  $('dMulti').classList.remove('hidden');
  $('dSel').classList.add('hidden');
  rc();
};
const enterMulti = () => {
  multi = 1;
  $('dOne').classList.add('hidden');
  $('dMulti').classList.add('hidden');
  $('dSel').classList.remove('hidden');
  updSel();
  rc();
};
const togSel = (id) => { sel.has(id) ? sel.delete(id) : sel.add(id); updSel(); rc(); };
const updSel = () => { $('dSel').textContent = `Delete Selected (${sel.size})`; };
const delOne = () => {
  if (!holdId) return;
  cs = cs.filter((x) => x.id !== holdId);
  if (ac === holdId) ac = null;
  wr(LK, cs);
  tt('Deleted');
  exitDel();
  rc();
};
const delSel = () => {
  if (!sel.size) return;
  cs = cs.filter((x) => !sel.has(x.id));
  if (ac && sel.has(ac)) ac = null;
  wr(LK, cs);
  tt(`Deleted ${sel.size}`);
  exitDel();
  rc();
};
const exitDel = () => {
  holdId = null; multi = 0; sel.clear();
  $('delBar').classList.add('hidden');
  rc();
};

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
  const tabs = card.querySelectorAll('.cb-tab');
  tabs.forEach((b) => b.classList.toggle('active', b.dataset.tab === mode));

  if (mode === 'preview' && prevPane) {
    codePane.classList.add('hidden');
    prevPane.classList.remove('hidden');
    const frame = prevPane.querySelector('iframe');
    const raw = codePane.querySelector('pre')?.textContent || '';
    if (frame && !frame.dataset.loaded) {
      const blob = new Blob([raw], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      frame.src = url;
      frame.dataset.loaded = '1';
      frame.dataset.blobUrl = url;
    }
  } else {
    prevPane?.classList.add('hidden');
    codePane?.classList.remove('hidden');
  }
};

window.openHtmlBlobPreview = (cardId) => {
  const card = $(cardId);
  const raw = card?.querySelector('[data-pane="code"] pre')?.textContent || '';
  const blob = new Blob([raw], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

window.toggleCodeCardExpand = (cardId) => {
  const card = $(cardId);
  card?.querySelectorAll('.cb-pane').forEach((p) => p.classList.toggle('expanded'));
};

function renderCodeBlock(lang, rawCode) {
  const norm = String(lang || 'code').trim().toLowerCase();
  const cardId = `cb_${Math.random().toString(36).slice(2, 8)}`;
  const preId = `pre_${Math.random().toString(36).slice(2, 8)}`;
  const isHtml = norm === 'html' || norm === 'htm';

  const leftControls = isHtml
    ? `<div class="cb-tabs">
         <button type="button" class="cb-tab active" data-tab="code" onclick="switchCodeCardTab('${cardId}','code')">Code</button>
         <button type="button" class="cb-tab" data-tab="preview" onclick="switchCodeCardTab('${cardId}','preview')">Preview</button>
       </div>`
    : `<span style="font-size:12px;font-weight:600;color:#cbd5e1">${esc(norm || 'code')}</span>`;

  const expandAction = isHtml
    ? `<button type="button" class="cb-icon-btn" title="Open Blob Preview" onclick="openHtmlBlobPreview('${cardId}')">${SVG_EXPAND}</button>`
    : `<button type="button" class="cb-icon-btn" title="Expand" onclick="toggleCodeCardExpand('${cardId}')">${SVG_EXPAND}</button>`;

  const previewPane = isHtml
    ? `<div class="cb-pane hidden" data-pane="preview"><iframe class="cb-preview-frame" sandbox="allow-scripts"></iframe></div>`
    : '';

  return `<div class="cb-card" id="${cardId}">
    <div class="cb-bar">
      ${leftControls}
      <div class="cb-tools">
        <button type="button" class="cb-icon-btn" title="Copy" onclick="navigator.clipboard?.writeText($('${preId}').textContent).then(()=>tt('Copied'))">${SVG_COPY}</button>
        ${expandAction}
      </div>
    </div>
    <div class="cb-pane" data-pane="code"><pre id="${preId}">${esc(rawCode)}</pre></div>
    ${previewPane}
  </div>`;
}

function fmt(s) {
  const C = [];
  const M = [];
  let t = cleanText(s).replace(/```([\w+-]*)\n?([\s\S]*?)```/g, (_, l, c) => `@@C${C.push([l || 'code', c.trim()]) - 1}@@`);

  if (window.ForgeMath?.extractMath) {
    t = window.ForgeMath.extractMath(t, M);
  } else {
    t = t
      .replace(/\$\$([\s\S]+?)\$\$/g, (_, e) => `@@M${M.push([1, e]) - 1}@@`)
      .replace(/\\\[([\s\S]+?)\\\]/g, (_, e) => `@@M${M.push([1, e]) - 1}@@`)
      .replace(/\$([^$\n]+?)\$/g, (_, e) => `@@M${M.push([0, e]) - 1}@@`);
  }

  t = esc(t)
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/^###?\s+(.+)$/gm, '$1')
    .replace(/\n/g, '<br>');

  t = t.replace(/@@C(\d+)@@/g, (_, i) => renderCodeBlock(C[i][0], C[i][1]));

  if (window.ForgeMath?.restoreMath) {
    t = window.ForgeMath.restoreMath(t, M, esc);
  } else {
    t = t.replace(/@@M(\d+)@@/g, (_, i) => M[i][0] ? `\\[${esc(M[i][1])}\\]` : `\\(${esc(M[i][1])}\\)`);
  }
  return t;
}

window.toggleExportMenu = (menuId) => {
  document.querySelectorAll('.export-menu').forEach((el) => {
    if (el.id !== menuId) el.classList.add('hidden');
  });
  $(menuId)?.classList.toggle('hidden');
};

window.exportReplyDocx = (replyId) => {
  const text = cleanText(A[replyId] || '');
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Forge Reply</title></head><body>${text.split('\n\n').map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('')}</body></html>`;
  const blob = new Blob([html], { type: 'application/msword' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `forge-reply-${replyId}.doc`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  $(`exp_${replyId}`)?.classList.add('hidden');
};

window.exportReplyPdf = (replyId) => {
  const text = cleanText(A[replyId] || '');
  const win = window.open('', '_blank', 'noopener');
  if (!win) return;
  win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Forge PDF</title><style>body{font-family:system-ui,sans-serif;padding:32px;line-height:1.6;color:#111;max-width:760px;margin:auto;white-space:pre-wrap;}</style></head><body>${esc(text)}</body></html>`);
  win.document.close();
  win.focus();
  win.print();
  $(`exp_${replyId}`)?.classList.add('hidden');
};

window.doShare = (id) => {
  const text = A[id] || '';
  if (navigator.share) return navigator.share({ text }).catch(() => {});
  if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => tt('Copied')).catch(() => {});
};

const actsHtml = (id, msgIndex = -1) => `
  <button type="button" class="ab" title="Copy" onclick="navigator.clipboard?.writeText(A['${id}']||'').then(()=>tt('Copied'))">${SVG_COPY}</button>
  <button type="button" class="ab" title="Retry" onclick="go(Q['${id}'], '${id}', ${msgIndex})">
    <svg class="ic" viewBox="0 0 24 24"><path d="M23 4v6h-6M20.5 15a9 9 0 1 1-2.1-9.4L23 10"/></svg>
  </button>
  <div class="export-wrap">
    <button type="button" class="ab" title="Export" onclick="event.stopPropagation();toggleExportMenu('exp_${id}')">${SVG_EXPORT}</button>
    <div class="export-menu hidden" id="exp_${id}">
      <button type="button" class="export-item" onclick="exportReplyPdf('${id}')">${SVG_PDF}<span>Export to PDF</span></button>
      <button type="button" class="export-item" onclick="exportReplyDocx('${id}')">${SVG_DOCX}<span>Export to Word/DOCX</span></button>
    </div>
  </div>
  <button type="button" class="ab" title="Share" onclick="doShare('${id}')">
    <svg class="ic" viewBox="0 0 24 24"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>
  </button>`;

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
  b.innerHTML = o
    ? '<svg class="ic" viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none"/></svg>'
    : '<svg class="ic" viewBox="0 0 24 24"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
};

const MODEL_MAP = {
  auto: 'gemini-3.5-flash-lite',
  fast: 'gemini-3.5-flash-lite',
  standard: 'gemini-3.5-flash-lite',
  enhanced: 'gemini-3.5-flash-lite',
};

async function ask(p, cb, sig) {
  const requestedMode = (p.mode || 'auto').toLowerCase();
  const effectiveMode = requestedMode === 'auto' ? detectClientAutoMode(p.prompt) : requestedMode;

  const body = {
    prompt: p.prompt,
    history: p.history || [],
    images: p.images || [],
    mode: requestedMode,
    model: MODEL_MAP[effectiveMode] || MODEL_MAP.standard,
    preferGroq: effectiveMode === 'fast',
  };

  let timeoutId;
  let combinedSig = sig;
  if (typeof AbortSignal.any === 'function') {
    combinedSig = AbortSignal.any([sig, AbortSignal.timeout(120000)]);
  } else {
    timeoutId = setTimeout(() => { try { sig?.abort?.(); } catch {} }, 120000);
  }

  try {
    let res;
    try {
      res = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: combinedSig,
      });
    } catch (e) {
      throw new Error(`Network: ${e?.message || e}`);
    }

    if (!res.ok) {
      const res2 = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: combinedSig,
      });
      if (!res2.ok) {
        const t2 = await res2.text().catch(() => '');
        throw new Error(`HTTP ${res2.status} ${t2}`);
      }
      const data = await res2.json();
      const text = cleanText(data?.text ?? data?.reply ?? data?.message ?? '');
      cb?.(text);
      return text;
    }

    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    let full = '';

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
        let e;
        try { e = JSON.parse(raw); } catch { continue; }
        if (e.error) throw new Error(e.error);
        if (e.delta) { full += e.delta; cb?.(cleanText(full)); }
      }
    }

    if (effectiveMode === 'enhanced' && full && !/\(End of Search Results\)/i.test(full)) {
      const contRes = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...body,
          mode: 'enhanced',
          history: [...body.history, { role: 'user', text: p.prompt }, { role: 'assistant', text: full.slice(-3000) }],
          prompt: 'Continue the deep research and finish the remaining sections cleanly, ending with (End of Search Results).',
        }),
        signal: combinedSig,
      });
      if (contRes.ok) {
        const contData = await contRes.json().catch(() => ({}));
        const extra = cleanText(contData?.text || '');
        if (extra) {
          full = `${full}\n\n${extra}`;
          cb?.(cleanText(full));
        }
      }
    }

    if (!full) throw new Error('Empty stream from server');
    return cleanText(full);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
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
  const ca = ag;
  const pf2 = fs.slice();
  const u = tx || 'Analyze attached files';
  const history = c.m.slice(-8).map((x) => ({ role: x.r === 'u' ? 'user' : 'assistant', text: x.x }));
  const pr = (ca ? `[Agent: ${ca}] ` : '') + u + pf2.filter((f) => f.tx).map((f) => `\n[${f.n}]\n${f.tx}`).join('');
  const im = pf2.filter((f) => f.img).map((f) => ({ mimeType: f.mt, data: f.img }));

  if (!isRetry) {
    ag = ''; fs = []; rt();
    c.m.push({ r: 'u', x: u });
    if (c.t === 'New chat') c.t = u.slice(0, 36);
    wr(LK, cs);
  }

  const id = retryTurnId || `t${++sq}`;
  Q[id] = u;
  A[id] = '';

  let d = isRetry ? $('feed').querySelector(`[data-turn-id="${id}"]`) : null;
  if (!d) {
    d = document.createElement('div');
    d.className = 'turn';
    d.dataset.turnId = id;
    $('feed').appendChild(d);
  }
  d.innerHTML = `<div class="ub">${esc(u)}</div><div class="pl pop-load" id="l${id}"><span class="pr"></span>${PG}</div><div class="rp hidden" id="r${id}"></div><div id="m${id}"></div><div class="acts hidden" id="a${id}"></div>`;
  scB();

  if (/^(image|photo|pixabay|picture)s?\s*:/i.test(u) || /\b(show|find|fetch)\s+(pixabay\s+)?(images|photos)\b/i.test(u)) {
    fetchPixabayImages(u.replace(/^(image|photo|pixabay|picture)s?\s*:/i, ''), id).catch(() => {});
  }

  ab = new AbortController();
  sB(1);
  try {
    const an = await ask(
      { message: pr, prompt: pr, history, images: im, mode: md.toLowerCase() },
      (s) => {
        const r = $(`r${id}`);
        r.classList.remove('hidden');
        r.innerHTML = fmt(s);
        ts(r, false);
        scB();
      },
      ab.signal
    );
    $(`l${id}`)?.remove();
    const r = $(`r${id}`);
    r.classList.remove('hidden');
    r.innerHTML = fmt(an);
    ts(r, true);
    A[id] = an;
    const msgIdx = isRetry && retryMsgIndex >= 0 ? retryMsgIndex : c.m.length;
    const a = $(`a${id}`);
    a.classList.remove('hidden');
    a.innerHTML = actsHtml(id, msgIdx);
    if (isRetry && retryMsgIndex >= 0 && c.m[retryMsgIndex]?.r === 'a') {
      c.m[retryMsgIndex] = { r: 'a', x: an.slice(0, 4000) };
    } else {
      c.m.push({ r: 'a', x: an.slice(0, 4000) });
    }
    wr(LK, cs);
    window.ForgeSync?.saveAll?.({
      chats: cs,
      examHistory: rd('astral_history', []),
      masteredTopics: rd('astral_mastered', []),
    }).catch(() => {});
  } catch (e) {
    $(`l${id}`)?.remove();
    const r = $(`r${id}`);
    r.classList.remove('hidden');
    if (e?.name === 'AbortError') {
      r.textContent = 'Stopped.';
    } else if (net(e)) {
      const q = rd(QK, []);
      q.push(u);
      wr(QK, q.slice(-10));
      r.innerHTML = '<span style="color:#fcd34d">Waiting for internet.</span>';
    } else {
      r.innerHTML = `<span style="color:var(--er)">Failed: ${esc(e?.message || 'try again')}</span>`;
    }
  } finally {
    ab = null; sB(0); scB();
  }
}

let _astralLoaded = false;
let _astralLoading = null;

async function _loadAstral() {
  if (_astralLoaded) return;
  if (_astralLoading) return _astralLoading;

  _astralLoading = (async () => {
    if (!document.querySelector('link[data-astral]')) {
      const css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = './Astral/astral.css';
      css.dataset.astral = '1';
      document.head.appendChild(css);
    }

    const r = await fetch('./Astral/hub.html');
    if (!r.ok) throw new Error(`hub.html ${r.status}`);
    const html = await r.text();
    if (/<!doctype|<html/i.test(html.slice(0, 200))) {
      throw new Error('hub.html returned HTML doc (check server static /Astral mount)');
    }
    $('examHubMount').innerHTML = html;

    if (!document.querySelector('script[data-astral]')) {
      await new Promise((resolve, reject) => {
        const sc = document.createElement('script');
        sc.type = 'module';
        sc.src = './Astral/astral.js';
        sc.dataset.astral = '1';
        sc.onload = resolve;
        sc.onerror = () => reject(new Error('astral.js failed to load'));
        document.body.appendChild(sc);
      });
    }

    for (let i = 0; i < 20 && !window.ForgeExam; i++) {
      await new Promise((r2) => setTimeout(r2, 100));
    }
    if (!window.ForgeExam) throw new Error('ForgeExam global missing');

    _astralLoaded = true;
  })();

  try {
    await _astralLoading;
  } finally {
    _astralLoading = null;
  }
}

async function openExamHub() {
  try {
    if (!_astralLoaded) tt('Loading Exam Hub...');
    await _loadAstral();
    window.ForgeExam?.open?.();
  } catch (e) {
    console.error('Exam Hub load failed:', e);
    tt('Exam Hub failed to load');
  }
}

function dp() { if (pop) { pop.remove(); pop = null; } }
function sp(b) {
  dp();
  const k = b.cloneNode(true);
  k.querySelectorAll('.pop').forEach((x) => x.remove());
  const tx = (k.innerText || k.textContent || '').trim();
  if (!tx) return;
  const p = document.createElement('div');
  p.className = 'pop';
  p.innerHTML = `<button type="button" class="pop-btn" data-a="e">${SVG_EDIT}<span>Edit</span></button><button type="button" class="pop-btn" data-a="c">${SVG_COPY}<span>Copy</span></button>`;
  p.onclick = (e) => {
    e.stopPropagation();
    const a = e.target.closest('button')?.dataset.a;
    if (a === 'c') navigator.clipboard?.writeText(tx).then(() => tt('Copied')).catch(() => {});
    if (a === 'e') { const i = $('in'); i.value = tx; resizeIn(i); i.focus(); }
    dp();
  };
  b.appendChild(p);
  pop = p;
}

let pt = null, ct = null, longFired = 0, sx = 0, sy = 0;

document.addEventListener('touchstart', (e) => {
  const hub = document.getElementById('examHub');
  if (hub && !hub.hidden) return;
  longFired = 0;
  const b = e.target.closest?.('.ub');
  const cr = e.target.closest?.('.crow');
  if ((!b && !cr) || e.target.closest('.pop')) return;
  sx = e.touches[0].clientX; sy = e.touches[0].clientY;
  clearTimeout(pt); clearTimeout(ct);
  if (b) pt = setTimeout(() => { longFired = 1; sp(b); }, 450);
  if (cr) ct = setTimeout(() => { longFired = 1; openDel(cr.dataset.cid); }, 450);
}, { passive: true });

document.addEventListener('touchmove', (e) => {
  if (Math.hypot(e.touches[0].clientX - sx, e.touches[0].clientY - sy) > 12) {
    clearTimeout(pt); clearTimeout(ct);
  }
}, { passive: true });

document.addEventListener('touchend', () => { clearTimeout(pt); clearTimeout(ct); });

document.addEventListener('contextmenu', (e) => {
  const hub = document.getElementById('examHub');
  if (hub && !hub.hidden) return;
  const b = e.target.closest?.('.ub');
  const cr = e.target.closest?.('.crow');
  if (b) { e.preventDefault(); sp(b); }
  else if (cr) { e.preventDefault(); openDel(cr.dataset.cid); }
});

document.addEventListener('click', (e) => {
  const hub = document.getElementById('examHub');
  if (hub && !hub.hidden) return;
  const cr = e.target.closest?.('.crow');
  if (cr && !longFired) oc(cr.dataset.cid);
  longFired = 0;
  if (!e.target.closest?.('#mn') && !e.target.closest?.('#mp')) {
    $('mn')?.classList.add('hidden');
    $('mp')?.classList.remove('open');
  }
  if (!e.target.closest?.('#gm') && !e.target.closest?.('#fnav button:last-child')) {
    $('gm')?.classList.add('hidden');
  }
  if (!e.target.closest?.('.export-wrap')) {
    document.querySelectorAll('.export-menu').forEach((el) => el.classList.add('hidden'));
  }
  if (pop && !e.target.closest?.('.pop')) dp();
});

document.addEventListener('keydown', (e) => {
  const hub = document.getElementById('examHub');
  if (e.key === 'Escape' && hub && !hub.hidden) {
    if (!document.getElementById('ex-tutorScreen')?.hidden) window.ForgeExam?.closeTutor?.();
    else if (!document.getElementById('ex-mbg')?.hidden) document.getElementById('ex-mbg').hidden = true;
    else window.ForgeExam?.close?.();
  }
});

(function () {
  const s = 'I am Forge AI built by Novin';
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

let _cs = null, _cf = 'environment';
async function openCam() {
  if (!navigator.mediaDevices?.getUserMedia) { $('cp').click(); return; }
  try {
    if (_cs) _cs.getTracks().forEach((t) => t.stop());
    _cs = await navigator.mediaDevices.getUserMedia({ video: { facingMode: _cf }, audio: false });
    $('camVid').srcObject = _cs;
    $('camOv').classList.remove('hidden');
  } catch { $('cp').click(); }
}
function closeCam() {
  if (_cs) { _cs.getTracks().forEach((t) => t.stop()); _cs = null; }
  $('camVid').srcObject = null;
  $('camOv').classList.add('hidden');
}
function flipCam() { _cf = _cf === 'environment' ? 'user' : 'environment'; openCam(); }
function snapCam() {
  const v = $('camVid');
  if (!v.videoWidth) return;
  const c = document.createElement('canvas');
  const maxDim = 1600;
  let w = v.videoWidth, h = v.videoHeight;
  if (w > maxDim) { h = Math.round(h * maxDim / w); w = maxDim; }
  c.width = w; c.height = h;
  c.getContext('2d').drawImage(v, 0, 0, w, h);
  fs.push({ n: 'photo-' + Date.now().toString(36) + '.jpg', mt: 'image/jpeg', img: c.toDataURL('image/jpeg', 0.85).split(',')[1] });
  rt();
  closeCam();
  tt('Photo captured');
}

window.openExamHub = openExamHub;
window.fetchPixabayImages = fetchPixabayImages;
window.askForgeAI = ask;
window.fmtForge = fmt;
