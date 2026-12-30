const LK = 'fm_c';
const QK = 'fm_q';
const MK = 'fm_m';
const PG = '<svg viewBox="0 0 32 32" width="18" height="18" fill="none" stroke="#60a5fa" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4v3M7 11l9-4 9 4M10 11v4h12v-4M6 19l10-4 10 4M9 19v8h14v-8M14 27v-4h4v4"/></svg>';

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

function sm(m) {
  md = ['Auto', 'Fast', 'Standard', 'Enhanced'].includes(m) ? m : 'Auto';
  wr(MK, md);
  $('ml').textContent = md;
  ['A', 'F', 'S', 'E'].forEach((k) => $('c' + k).classList.toggle('hidden', md[0] !== k));
  $('mn').classList.add('hidden');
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
      const k = 'h_' + id + '_' + i;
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

window.openHtmlBlobPreview = (preId) => {
  const code = $(preId)?.textContent || '';
  const blob = new Blob([code], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

function renderCodeBlock(lang, rawCode) {
  const norm = String(lang || 'code').trim().toLowerCase();
  const id = 'k' + Math.random().toString(36).slice(2, 7);
  const isHtml = norm === 'html' || norm === 'htm';
  const label = isHtml ? 'html [Code]' : esc(norm || 'code');
  const previewBtn = isHtml
    ? `<button type="button" onclick="openHtmlBlobPreview('${id}')">Preview</button>`
    : '';
  return `<div class="cb" data-lang="${esc(norm)}"><div class="ch"><span>${label}</span><span class="cb-actions">${previewBtn}<button type="button" onclick="navigator.clipboard?.writeText($('${id}').textContent).then(()=>tt('Copied'))">Copy</button></span></div><pre id="${id}">${esc(rawCode)}</pre></div>`;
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

window.doShare = (id) => {
  const text = A[id] || '';
  if (navigator.share) return navigator.share({ text }).catch(() => {});
  if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => tt('Copied')).catch(() => {});
};

const actsHtml = (id, msgIndex = -1) => `
  <button type="button" class="ab" onclick="navigator.clipboard?.writeText(A['${id}']||'').then(()=>tt('Copied'))">
    <svg class="ic" viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
  </button>
  <button type="button" class="ab" onclick="go(Q['${id}'], '${id}', ${msgIndex})">
    <svg class="ic" viewBox="0 0 24 24"><path d="M23 4v6h-6M20.5 15a9 9 0 1 1-2.1-9.4L23 10"/></svg>
  </button>
  <button type="button" class="ab" onclick="doShare('${id}')">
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
  const body = {
    prompt: p.prompt,
    history: p.history || [],
    images: p.images || [],
    model: MODEL_MAP[p.mode] || MODEL_MAP.auto,
    preferGroq: p.mode === 'fast',
  };

  let timeoutId;
  let combinedSig = sig;
  if (typeof AbortSignal.any === 'function') {
    combinedSig = AbortSignal.any([sig, AbortSignal.timeout(90000)]);
  } else {
    timeoutId = setTimeout(() => { try { sig?.abort?.(); } catch {} }, 90000);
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
      const errText = await res.text().catch(() => '');
      let detail = errText;
      try { detail = JSON.parse(errText)?.error || errText; } catch {}
      console.warn('Stream failed, trying /api/chat:', res.status, detail);
      const res2 = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: combinedSig,
      });
      if (!res2.ok) {
        const t2 = await res2.text().catch(() => '');
        let d2 = t2;
        try { d2 = JSON.parse(t2)?.error || t2; } catch {}
        throw new Error(`HTTP ${res2.status} (stream+chat) ${d2}`);
      }
      const data = await res2.json();
      const text = cleanText(data?.text ?? data?.reply ?? data?.message ?? '');
      cb?.(text);
      return text;
    }

    if (!res.body || !res.body.getReader) {
      const txt = cleanText(await res.text());
      cb?.(txt);
      return txt;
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
  $('hero').classList.add('hidden');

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

  const id = retryTurnId || ('t' + ++sq);
  Q[id] = u;
  A[id] = '';

  let d = isRetry ? $('feed').querySelector(`[data-turn-id="${id}"]`) : null;
  if (!d) {
    d = document.createElement('div');
    d.className = 'turn';
    d.dataset.turnId = id;
    d.innerHTML = `<div class="ub">${esc(u)}</div><div class="pl pop-load" id="l${id}"><span class="pr"></span>${PG}</div><div class="rp hidden" id="r${id}"></div><div class="acts hidden" id="a${id}"></div>`;
    $('feed').appendChild(d);
  } else {
    d.innerHTML = `<div class="ub">${esc(u)}</div><div class="pl pop-load" id="l${id}"><span class="pr"></span>${PG}</div><div class="rp hidden" id="r${id}"></div><div class="acts hidden" id="a${id}"></div>`;
  }
  scB();

  ab = new AbortController();
  sB(1);
  try {
    const an = await ask(
      { message: pr, prompt: pr, history, images: im, mode: md.toLowerCase() },
      (s) => {
        const r = $('r' + id);
        r.classList.remove('hidden');
        r.innerHTML = fmt(s);
        ts(r, false);
        scB();
      },
      ab.signal
    );
    $('l' + id)?.remove();
    const r = $('r' + id);
    r.classList.remove('hidden');
    r.innerHTML = fmt(an);
    ts(r, true);
    A[id] = an;
    const msgIdx = isRetry && retryMsgIndex >= 0 ? retryMsgIndex : c.m.length;
    const a = $('a' + id);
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
    $('l' + id)?.remove();
    const r = $('r' + id);
    r.classList.remove('hidden');
    if (e?.name === 'AbortError') {
      r.textContent = 'Stopped.';
    } else if (net(e)) {
      const q = rd(QK, []);
      q.push(u);
      wr(QK, q.slice(-10));
      r.innerHTML = '<span style="color:#fcd34d">Waiting for internet.</span>';
    } else {
      console.error('ask error:', e);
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
  p.innerHTML = '<button type="button" data-a="e">Edit</button><button type="button" data-a="c">Copy</button>';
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
    $('mn').classList.add('hidden');
    $('mp')?.classList.remove('open');
  }
  if (!e.target.closest?.('#gm') && !e.target.closest?.('#fnav button:last-child')) {
    $('gm').classList.add('hidden');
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
window.askForgeAI = ask;
window.fmtForge = fmt;
