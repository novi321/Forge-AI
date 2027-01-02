'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

export default function ExamHubPage() {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);

    // Prevent body scroll conflicts from main chat page
    document.body.classList.remove('empty');
    const origOverflow = document.body.style.overflow;
    document.body.style.overflow = 'auto';

    // ---- ALL ORIGINAL EXAM HUB LOGIC ----
    const $ = (id: string) => document.getElementById(id);
    const esc = (s: any) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
    const CHK_SVG = '<svg class="ico" style="width:13px;height:13px" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>';
    const X_SVG = '<svg class="ico" viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
    const LS = {
      g: (k: string, d: any) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; } },
      s: (k: string, v: any) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
      d: (k: string) => localStorage.removeItem(k),
    };
    const THEMES = [{ id: 'parchment', n: 'Parchment' }, { id: 'dark', n: 'Dark' }, { id: 'midnight', n: 'Midnight' }, { id: 'forest', n: 'Forest' }];
    const ACC_KEY = 'fg3_acc', allAccounts = () => LS.g(ACC_KEY, {}), saveAccounts = (a: any) => LS.s(ACC_KEY, a), normPhone = (p: any) => String(p || '').replace(/[^\d+]/g, '');

    function jumpToTap(ta: HTMLTextAreaElement, e: any) {
      if (e.type === 'click' && (ta.selectionStart !== ta.selectionEnd)) return;
      const r = ta.getBoundingClientRect(), cs = getComputedStyle(ta);
      const lh = parseFloat(cs.lineHeight) || 27, pt = parseFloat(cs.paddingTop) || 0, pl = parseFloat(cs.paddingLeft) || 0;
      const pr = parseFloat(cs.paddingRight) || 0;
      const x = Math.max(0, (e.clientX ?? (e.touches?.[0]?.clientX || 0)) - r.left - pl + ta.scrollLeft);
      const y = Math.max(0, (e.clientY ?? (e.touches?.[0]?.clientY || 0)) - r.top - pt + ta.scrollTop);
      const probe = document.createElement('canvas').getContext('2d');
      if (!probe) return;
      probe.font = cs.font; const cw = probe.measureText('M').width || 8.4;
      const maxCols = Math.max(1, Math.floor((ta.clientWidth - pl - pr) / cw));
      const row = Math.floor(y / lh), col = Math.min(maxCols, Math.round(x / cw));
      const lines = ta.value.split('\n');
      while (lines.length <= row) lines.push('');
      while (lines[row].length < col) lines[row] += ' ';
      const next = lines.join('\n');
      if (next !== ta.value) { ta.value = next; ta.dispatchEvent(new Event('input', { bubbles: true })); }
      let pos = 0; for (let i = 0; i < row; i++) pos += lines[i].length + 1; pos += col;
      requestAnimationFrame(() => { ta.focus(); ta.setSelectionRange(pos, pos); });
    }
    function bindNavigable(ta: HTMLTextAreaElement) { ta.addEventListener('click', e => jumpToTap(ta, e)); }
    const syncFsKb = () => {
      const fs = $('fsTa') as HTMLTextAreaElement | null;
      if (!fs || !window.visualViewport) return;
      const inset = Math.max(0, window.innerHeight - visualViewport.height - visualViewport.offsetTop);
      fs.style.paddingBottom = `calc(24px + env(safe-area-inset-bottom) + ${inset}px)`;
    };
    if (window.visualViewport) {
      visualViewport.addEventListener('resize', syncFsKb);
      visualViewport.addEventListener('scroll', syncFsKb);
    }

    function buildQs(topic: string, n: number) {
      const t = (topic || '').toLowerCase();
      const pool = /calc|ode|math/.test(t)
        ? [
            { t: 'Integration', m: 20, p: 'Evaluate ∫(3x²−4x+5)dx.', kw: ['x³', '2x²', '5x'], s: 'x³−2x²+5x+C' },
            { t: 'ODE', m: 25, p: 'Solve y″−5y′+6y=0,y(0)=3.', kw: ['r=2', 'r=3', '2e'], s: 'y=2e²ˣ+e³ˣ' },
            { t: 'Eigen', m: 20, p: 'State det(A−λI)=0.', kw: ['det', 'av'], s: 'Av=λv' },
          ]
        : [
            { t: `Core ${topic}`, m: 20, p: `Define ${topic}.`, kw: ['define'], s: 'Core principles.' },
            { t: 'Critique', m: 25, p: `Evaluate ${topic}.`, kw: ['strength'], s: 'Pros & cons.' },
            { t: 'Design', m: 20, p: `Apply ${topic}.`, kw: ['step'], s: 'Phased plan.' },
          ];
      return pool.slice(0, n).map((q, i) => ({ ...q, id: `Q${i + 1}`, ans: '' }));
    }

    let S: any = {
      prof: null,
      theme: LS.g('fg2_th', 'parchment'),
      packs: [], rev: [], bm: [], res: [], multi: [], chat: [], gpa: [],
      fac: 'All', rFlt: 'all', act: null, actLob: null, exInt: null, lobInt: null, files: [],
    };
    let tId: any;

    const saveUser = () => {
      if (!S.prof) return;
      const a = allAccounts();
      a[S.prof.phone] = { prof: S.prof, packs: S.packs, rev: S.rev, bm: S.bm, res: S.res, multi: S.multi, chat: S.chat, gpa: S.gpa, files: S.files };
      saveAccounts(a);
    };
    const save = () => { LS.s('fg2_th', S.theme); saveUser(); };
    const toast = (m: string) => {
      const e = $('toast'); if (!e) return;
      e.textContent = m; e.hidden = false;
      clearTimeout(tId); tId = setTimeout(() => { e.hidden = true; }, 2400);
    };
    const cycleTheme = () => {
      const n = THEMES[(THEMES.findIndex(t => t.id === S.theme) + 1) % THEMES.length];
      S.theme = n.id; document.documentElement.dataset.theme = n.id; save(); toast('Theme: ' + n.n);
      if (!$('v-settings')?.hidden) renderThemes();
    };
    const authMode = (m: string) => {
      const reg = $('auth-reg'), log = $('auth-log'), asReg = $('as-reg'), asLog = $('as-log');
      if (reg) reg.hidden = m !== 'reg';
      if (log) log.hidden = m !== 'log';
      asReg?.classList.toggle('on', m === 'reg');
      asLog?.classList.toggle('on', m === 'log');
    };
    function createAccount() {
      const n = ($('aName') as HTMLInputElement)?.value.trim(), r = ($('aReg') as HTMLInputElement)?.value.trim(), c = ($('aCourse') as HTMLInputElement)?.value.trim(), p = normPhone(($('aPhone') as HTMLInputElement)?.value);
      if (!n || !r || !c || !p) return toast('Fill all fields.');
      const a = allAccounts(); if (a[p]) return toast('Phone exists.');
      a[p] = { prof: { name: n, reg: r, prog: c, phone: p, uni: 'UNIVERSITY OF ASTRAL', init: n.split(' ').map((x: string) => x[0]).join('').slice(0, 2).toUpperCase() }, packs: [], rev: [], bm: [], res: [], multi: [], chat: [], gpa: [], files: [] };
      saveAccounts(a); loadUser(p); enterApp();
    }
    function loginAccount() {
      const p = normPhone(($('lPhone') as HTMLInputElement)?.value);
      if (!allAccounts()[p]) return toast('No account.');
      loadUser(p); enterApp();
    }
    function loadUser(p: string) {
      const a = allAccounts()[p]; if (!a) return;
      Object.assign(S, { prof: a.prof, packs: a.packs || [], rev: a.rev || [], bm: a.bm || [], res: a.res || [], multi: a.multi || [], chat: a.chat || [], gpa: a.gpa || [], files: a.files || [] });
      LS.s('fg3_last', p);
    }
    function enterApp() {
      const auth = $('authScreen'); if (auth) auth.hidden = true;
      ['appHdr', 'bnav', 'appMain'].forEach(id => { const el = $(id); if (el) el.hidden = false; });
      renderHome(); renderPacks(); tab('home');
    }
    function logout() {
      saveUser(); LS.d('fg3_last'); S.prof = null;
      ['appMain', 'appHdr', 'bnav'].forEach(id => { const el = $(id); if (el) el.hidden = true; });
      const auth = $('authScreen'); if (auth) auth.hidden = false;
      authMode('log');
    }
    function tab(t: string) {
      ['home', 'hall', 'tutor', 'multi', 'packs', 'settings'].forEach(k => { const el = $('v-' + k); if (el) el.hidden = k !== t; });
      document.querySelectorAll('#bnav button').forEach(b => b.classList.toggle('on', (b as HTMLElement).dataset.t === t));
      const map: any = { home: renderHome, tutor: renderTutor, multi: renderMulti, packs: renderPacks, settings: () => { tv('prof'); renderProf(); } };
      map[t]?.();
    }
    const hv = (v: string) => {
      ['new', 'paper', 'res'].forEach(k => { const el = $('hp-' + k); if (el) el.hidden = k !== v; $('hs-' + k)?.classList.toggle('on', k === v); });
      if (v === 'res') renderRes($('hp-res'));
    };
    const mv = (v: string) => {
      ['pub', 'lob'].forEach(k => { const el = $('mp-' + k); if (el) el.hidden = k !== v; $('ms-' + k)?.classList.toggle('on', k === v); });
      if (v === 'lob') renderLobby();
    };
    const tv = (v: string) => {
      ['prof', 'acad', 'theme', 'data'].forEach(k => { const el = $('tp-' + k); if (el) el.hidden = k !== v; });
      document.querySelectorAll('#tSeg button').forEach(b => b.classList.toggle('on', (b as HTMLElement).dataset.tv === v));
      if (v === 'acad') { renderGpa(); renderCert(); }
      if (v === 'theme') renderThemes();
    };
    function handleFiles(fl: FileList | null) {
      [...(fl || [])].forEach(f => S.files.push({ n: f.name, s: (f.size / 1048576).toFixed(1) }));
      const fi = $('fileInp') as HTMLInputElement; if (fi) fi.value = '';
      renderFiles(); save();
    }
    const renderFiles = () => {
      const el = $('fileList'); if (!el) return;
      el.innerHTML = S.files.map((f: any, i: number) => `<div class="file-row"><div><strong class="sm">${esc(f.n)}</strong><div class="xs mut">${f.s} MB</div></div><button class="btn bs" style="color:var(--red)" onclick="window.__ex_spliceFile(${i})" aria-label="Remove">${X_SVG}</button></div>`).join('');
    };
    ['dragover', 'dragleave', 'drop'].forEach(ev => $('dropzone')?.addEventListener(ev, e => {
      e.preventDefault(); $('dropzone')?.classList.toggle('drag', ev === 'dragover');
      if (ev === 'drop') handleFiles((e as DragEvent).dataTransfer?.files || null);
    }));
    function renderHome() {
      if (!S.prof) return;
      const u = $('hUni'); if (u) u.textContent = S.prof.uni;
      const av = $('hAv'); if (av) av.textContent = S.prof.init;
      const hi = $('homeHi'); if (hi) hi.textContent = S.prof.name;
      const hm = $('homeMeta'); if (hm) hm.textContent = `${S.prof.reg} · ${S.prof.prog}`;
      const tot = S.packs.reduce((a: number, p: any) => a + p.topics.length, 0), pct = tot ? Math.round(S.rev.length / tot * 100) : 0;
      const hp = $('hPct'); if (hp) hp.textContent = pct + '%';
      const hb = $('hBar'); if (hb) hb.style.width = pct + '%';
      const ke = $('kEx'); if (ke) ke.textContent = String(S.res.length);
      const ka = $('kAvg'); if (ka) ka.textContent = S.res.length ? Math.round(S.res.reduce((a: number, r: any) => a + r.pct, 0) / S.res.length) + '%' : '—';
      const kl = $('kLob'); if (kl) kl.textContent = String(S.multi.length);
      const ku = $('kUsr'); if (ku) ku.textContent = String(Math.max(1, S.multi.reduce((a: number, m: any) => a + m.peers.length, 0)));
      const hr = $('homeRes');
      if (hr) hr.innerHTML = S.files.slice(0, 4).map((f: any) => `<div class="file-row"><strong class="sm">${esc(f.n)}</strong><span class="xs mut">${f.s} MB</span></div>`).join('') || '<p class="xs mut">No files.</p>';
      renderFiles();
    }

    // 🔥 Connected to /api/exam/generate with fallback
    async function fetchExam() {
      const topic = ($('exTopic') as HTMLInputElement)?.value.trim() || 'Calculus';
      const code = ($('exCode') as HTMLInputElement)?.value.trim() || 'AST 201';
      const exForm = $('exForm'), exLoad = $('exLoad');
      if (exForm) exForm.hidden = true;
      if (exLoad) {
        exLoad.hidden = false;
        exLoad.innerHTML = '<div class="circ"><svg viewBox="0 0 84 84"><circle class="bgc" cx="42" cy="42" r="34"/><circle class="fgc" cx="42" cy="42" r="34" stroke-dasharray="213.6" stroke-dashoffset="213.6" id="circF"/></svg><span id="circT">0%</span></div><h3>Fetching paper…</h3>';
      }
      let p = 0;
      const iv = setInterval(() => {
        p += 5;
        const cf = $('circF'); if (cf) cf.style.strokeDashoffset = String(213.6 * (1 - p / 100));
        const ct = $('circT'); if (ct) ct.textContent = p + '%';
        if (p >= 100) {
          clearInterval(iv);
          if (exLoad) exLoad.hidden = true;
          if (exForm) exForm.hidden = false;
          launchExam({ topic, code });
        }
      }, 35);

      try {
        const res = await fetch('/api/exam/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ topic, code, count: 3 }),
        });
        const data = await res.json();
        if (data.questions?.length) {
          S.aiQuestions = data.questions;
        }
      } catch {}
    }

    function launchExam(o: any = {}) {
      const topic = (o.topic || ($('exTopic') as HTMLInputElement)?.value || 'Calculus').trim(), mins = 75;
      const qs = S.aiQuestions && S.aiQuestions.length
        ? S.aiQuestions.map((q: any, i: number) => ({ ...q, id: `Q${i + 1}`, ans: '' }))
        : buildQs(topic, 3);
      S.aiQuestions = null;
      S.act = {
        topic, code: o.code || 'AST 201',
        type: ($('exType') as HTMLSelectElement)?.value,
        sem: ($('exSem') as HTMLSelectElement)?.value,
        yr: ($('exYr') as HTMLSelectElement)?.value,
        dur: mins, rem: mins * 60, isRet: !!o.isRet, qs, done: false,
      };
      clearInterval(S.exInt);
      S.exInt = setInterval(() => {
        if (!S.act || S.act.done) return;
        S.act.rem = Math.max(0, S.act.rem - 1);
        const e = $('tPill');
        if (e) {
          e.textContent = `${String(Math.floor(S.act.rem / 60)).padStart(2, '0')}:${String(S.act.rem % 60).padStart(2, '0')}`;
          e.classList.toggle('urg', S.act.rem <= 300);
        }
        if (!S.act.rem) submitExam();
      }, 1000);
      tab('hall'); hv('paper'); renderPaper();
    }

    function renderPaper() {
      const ex = S.act; const hp = $('hp-paper'); if (!hp) return;
      if (!ex) { hp.innerHTML = '<div class="card">No active exam.</div>'; return; }
      const mm = String(Math.floor(ex.rem / 60)).padStart(2, '0'), ss = String(ex.rem % 60).padStart(2, '0');
      hp.innerHTML = `<div class="exbar no-print"><span class="tmr" id="tPill">${mm}:${ss}</span><div class="row"><button class="btn bs" style="background:rgba(255,255,255,.15);color:#fff" onclick="window.print()">Print</button><button class="btn bs pri" onclick="window.__ex_submitExam()">Submit</button></div></div><div class="stack"><article class="sheet"><div class="shdr"><h2>${esc(S.prof.uni)}</h2><div>${esc(ex.code)} — ${esc(ex.topic)}</div><div class="smeta"><div><b>Candidate:</b> ${esc(S.prof.name)}</div><div><b>Reg:</b> ${esc(S.prof.reg)}</div></div></div>${ex.qs.map((q: any) => `<div class="qb"><div class="qh"><h3>${q.id} ${esc(q.t)}</h3><span>[${q.m}m]</span></div><p class="qp">${esc(q.p)}</p><textarea class="qa" data-qid="${q.id}" placeholder="Tap any line or spot to start writing..." oninput="window.__ex_setAns('${q.id}',this.value)">${esc(q.ans)}</textarea><div class="row no-print" style="margin-top:6px"><button class="btn bs" onclick="window.__ex_openFullComposer('${q.id}')">Fullscreen</button><label class="cam-btn"><svg class="ico" viewBox="0 0 24 24"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg><span>Camera</span><input type="file" accept="image/*" capture="environment" hidden onchange="window.__ex_snapAns('${q.id}',this)"></label></div>${q.img ? `<img src="${q.img}" style="max-height:110px;margin-top:6px">` : ''}</div>`).join('')}<footer class="sftr"><span>— END —</span><span>Page 1/1</span></footer></article></div>`;
      document.querySelectorAll('.qa[data-qid]').forEach(ta => {
        const q = ex.qs.find((x: any) => x.id === (ta as HTMLElement).dataset.qid);
        if (q) (ta as HTMLTextAreaElement).value = q.ans || '';
        bindNavigable(ta as HTMLTextAreaElement);
      });
    }
    const setAns = (id: string, v: string) => { const q = S.act?.qs.find((x: any) => x.id === id); if (q) q.ans = v; };
    function openFullComposer(id: string) {
      const q = S.act?.qs.find((x: any) => x.id === id); if (!q) return;
      document.body.style.overflow = 'hidden';
      document.body.insertAdjacentHTML('beforeend', `<textarea class="qa full" id="fsTa" placeholder="Tap any line or spot to start writing..."></textarea><button class="exit-fs" onclick="window.__ex_closeFs()" aria-label="Close">${X_SVG}</button>`);
      const fs = $('fsTa') as HTMLTextAreaElement; fs.value = q.ans || ''; bindNavigable(fs); syncFsKb(); fs.focus();
      fs.oninput = e => { q.ans = (e.target as HTMLTextAreaElement).value; const t = document.querySelector(`.qa[data-qid="${id}"]`) as HTMLTextAreaElement; if (t) t.value = (e.target as HTMLTextAreaElement).value; };
    }
    const closeFs = () => { $('fsTa')?.remove(); document.querySelector('.exit-fs')?.remove(); document.body.style.overflow = ''; };

    // 🔥 Camera snap now uses /api/ocr (Gemini Vision) to extract text!
    async function snapAns(id: string, inp: HTMLInputElement) {
      const f = inp.files?.[0], q = S.act?.qs.find((x: any) => x.id === id);
      if (!f || !q) return;
      const r = new FileReader();
      r.onload = async e => {
        const dataUrl = String(e.target?.result || '');
        q.img = dataUrl;
        renderPaper();
        try {
          const b64 = dataUrl.split(',')[1];
          const res = await fetch('/api/ocr', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ imageBase64: b64, mimeType: f.type || 'image/jpeg' }),
          });
          const data = await res.json();
          if (data.text) {
            q.ans = (q.ans ? q.ans + '\n' : '') + data.text;
            renderPaper();
            toast('OCR extracted text!');
          }
        } catch {}
      };
      r.readAsDataURL(f);
    }

    async function submitExam() {
      const ex = S.act; if (!ex || ex.done) return;
      ex.done = true; clearInterval(S.exInt);
      let sc = 0, mx = 0;
      const qs = ex.qs.map((q: any) => {
        mx += q.m;
        const t = (q.ans || '').toLowerCase();
        const hits = (q.kw || []).filter((k: string) => t.includes(k.toLowerCase())).length;
        const aw = t.trim() ? Math.max(1, Math.round(q.m * (hits / Math.max(1, (q.kw || []).length)))) : 0;
        sc += aw;
        return { ...q, aw };
      });
      const pct = Math.round(sc / mx * 100), gr = pct >= 70 ? 'A' : pct >= 60 ? 'B' : pct >= 50 ? 'C' : pct >= 40 ? 'D' : 'F';
      const r = { id: 'r' + Date.now(), title: ex.topic, code: ex.code, date: new Date().toISOString(), isRet: ex.isRet, score: sc, max: mx, pct, gr, qs };
      S.res.unshift(r); S.act = null; save(); viewScript(r.id);
    }
    function viewScript(id: string) {
      const r = S.res.find((x: any) => x.id === id); if (!r) return;
      tab('hall'); hv('paper');
      const hp = $('hp-paper'); if (!hp) return;
      hp.innerHTML = `<div class="card btw no-print"><button class="btn bs" onclick="window.__ex_hv('res')"><svg class="ico" viewBox="0 0 24 24"><path d="M19 12H5M12 19l-7-7 7-7"/></svg><span>Results</span></button><div class="row"><button class="btn bs" onclick="window.print()">PDF</button><button class="btn bs pri" onclick="window.__ex_launchExam({topic:'${esc(r.title)}',code:'${esc(r.code)}',isRet:true})">Retake</button></div></div><div class="stack"><article class="sheet"><div class="shdr"><h2>${esc(r.title)}</h2><div>${r.score}/${r.max} (${r.pct}%) · Grade ${r.gr}</div></div>${r.qs.map((q: any) => `<div class="qb"><h3>${q.id} ${esc(q.t)} (${q.aw}/${q.m})</h3><div class="qans">${esc(q.ans || '—')}</div><div class="qsol">${esc(q.s)}</div></div>`).join('')}</article></div>`;
    }
    function renderRes(el: HTMLElement | null) {
      if (!el) return;
      const list = S.res.filter((r: any) => S.rFlt === 'all' || r.isRet);
      el.innerHTML = `<div class="flts"><button class="fp ${S.rFlt === 'all' ? 'on' : ''}" onclick="window.__ex_setRFlt('all')">All (${S.res.length})</button><button class="fp ${S.rFlt === 'ret' ? 'on' : ''}" onclick="window.__ex_setRFlt('ret')">Retakes</button></div>` + (list.map((r: any) => `<div class="card btw"><div><strong>${esc(r.title)}</strong><div class="xs mut">${r.pct}% · ${r.gr}</div></div><button class="btn bs dk" onclick="window.__ex_viewScript('${r.id}')">View</button></div>`).join('') || '<div class="card">No results.</div>');
    }

    const openTutor = (pre?: string) => { tab('tutor'); if (pre) { const ti = $('tIn') as HTMLTextAreaElement; if (ti) ti.value = pre; sendTutor(); } };
    function renderTutor() {
      const wrap = $('tWrap'); if (!wrap) return;
      wrap.innerHTML = S.chat.length
        ? S.chat.map((m: any) => `<div class="tm ${m.r}"><div class="tb">${m.r === 'u' ? esc(m.t) : m.h}</div></div>`).join('')
        : `<div class="g2">${['Solve y″−5y′+6y=0', 'WACC 60M/40M', 'Cardiac Output 72×70', 'Carnot 600K/300K'].map(q => `<button class="stbtn" onclick="window.__ex_openTutor('${q}')">${q}</button>`).join('')}</div>`;
      const tm = $('tMsgs'); if (tm) tm.scrollTop = 1e9;
    }

    // 🔥 Connected to /api/chat
    async function sendTutor() {
      const ti = $('tIn') as HTMLTextAreaElement | null; if (!ti) return;
      const t = ti.value.trim(); if (!t) return;
      ti.value = '';
      S.chat.push({ r: 'u', t });
      renderTutor();
      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: t, history: S.chat.slice(-6, -1).map((x: any) => ({ role: x.r === 'u' ? 'user' : 'assistant', text: x.t || '' })) }),
        });
        const data = await res.json();
        S.chat.push({ r: 'f', h: esc(data.text || 'No response') });
      } catch {
        S.chat.push({ r: 'f', h: 'Failed to reach Mr Forge.' });
      }
      save(); renderTutor();
    }
    const clrTutor = () => { S.chat = []; save(); renderTutor(); };
    const expTutor = () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([S.chat.map((m: any) => m.t || (m.h || '').replace(/<[^>]+>/g, '')).join('\n')], { type: 'text/plain' }));
      a.download = 'tutor.txt'; a.click();
    };
    function snapTutorPhoto(inp: HTMLInputElement) {
      const f = inp.files?.[0]; if (!f) return;
      S.chat.push({ r: 'u', t: `[Photo: ${f.name}]` }, { r: 'f', h: 'Photo received.' });
      save(); renderTutor(); inp.value = '';
    }

    // 🔥 Multi-player via /api/lobby (Firebase RT)
    async function publishMulti() {
      const t = ($('muTopic') as HTMLInputElement)?.value.trim(), d = ($('muDate') as HTMLInputElement)?.value, tm = ($('muTime') as HTMLInputElement)?.value;
      if (!t || !d || !tm) return toast('Fill fields.');
      const code = Math.random().toString(36).slice(2, 8).toUpperCase();
      S.multi.unshift({ code, host: S.prof.name, topic: t, dt: `${d}T${tm}`, peers: [S.prof.name] });
      S.actLob = code; save(); renderMulti(); mv('lob');
      try {
        await fetch('/api/lobby', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'create', code, topic: t, peer: S.prof.name }) });
      } catch {}
    }
    async function joinByCode() {
      const c = ($('joinCode') as HTMLInputElement)?.value.trim().toUpperCase();
      const m = S.multi.find((x: any) => x.code === c); if (!m) return toast('Not found.');
      if (!m.peers.includes(S.prof.name)) m.peers.push(S.prof.name);
      S.actLob = c; save(); mv('lob');
      try {
        await fetch('/api/lobby', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'join', code: c, peer: S.prof.name }) });
      } catch {}
    }
    function renderMulti() {
      const md = $('muDate') as HTMLInputElement; if (md && !md.value) md.value = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
      const pl = $('pubList'); if (!pl) return;
      pl.innerHTML = S.multi.map((m: any) => `<div class="card btw"><div><span class="bdg am">${m.code}</span><strong> ${esc(m.topic)}</strong></div><button class="btn bs pri" onclick="window.__ex_openLobby('${m.code}')">Lobby</button></div>`).join('');
    }
    function renderLobby() {
      clearInterval(S.lobInt);
      const m = S.multi.find((x: any) => x.code === S.actLob) || S.multi[0]; if (!m) return;
      const ml = $('mp-lob'); if (!ml) return;
      ml.innerHTML = `<div class="card"><h2>${esc(m.topic)}</h2><div class="lobby-code">${m.code}</div><div class="lobby-tmr" id="lobTmr">--</div><button class="btn pri full" id="lobGo" disabled onclick="window.__ex_launchFromLobby('${esc(m.topic)}','${m.code}')">Enter Exam Hall</button></div>`;
      const tick = () => {
        const d = new Date(m.dt).getTime() - Date.now(), r = d <= 0;
        const lt = $('lobTmr'); if (lt) lt.textContent = r ? 'READY' : `${Math.floor(d / 60000)}m`;
        const lg = $('lobGo') as HTMLButtonElement | null; if (lg) { lg.disabled = !r; lg.style.opacity = r ? '1' : '.5'; }
      };
      tick(); S.lobInt = setInterval(tick, 1000);
    }

    function addPack() {
      const t = prompt('Pack title:'); if (!t) return;
      const f = prompt('Faculty / category:') || 'General';
      const raw = prompt('Topics (comma-separated):') || '';
      const topics = raw.split(',').map(x => x.trim()).filter(Boolean);
      S.packs.unshift({ id: 'p' + Date.now(), f, t, topics });
      save(); renderPacks(); renderHome();
    }
    function addTopic(pid: string) {
      const t = prompt('New topic:'); if (!t) return;
      const p = S.packs.find((x: any) => x.id === pid);
      if (p && !p.topics.includes(t.trim())) { p.topics.push(t.trim()); save(); renderPacks(); renderHome(); }
    }
    function delPack(pid: string) { S.packs = S.packs.filter((x: any) => x.id !== pid); S.fac = 'All'; save(); renderPacks(); renderHome(); }
    function renderPacks() {
      const bdg = $('pkBdg'); if (bdg) bdg.textContent = `${S.rev.length} Mastered`;
      const facs = [...new Set(S.packs.map((p: any) => p.f))];
      if (S.fac !== 'All' && !facs.includes(S.fac)) S.fac = 'All';
      const flts = $('pkFlts');
      if (flts) flts.innerHTML = ['All', ...facs].map((f: any) => `<button class="fp ${S.fac === f ? 'on' : ''}" onclick="window.__ex_setFac('${esc(f)}')">${esc(f)}</button>`).join('');
      const q = ($('pkQ') as HTMLInputElement)?.value.toLowerCase() || '';
      const plist = $('pkList');
      if (plist) {
        plist.innerHTML = S.packs.filter((p: any) => S.fac === 'All' || p.f === S.fac).map((p: any) => `<div class="card"><div class="btw"><div><span class="bdg sd">${esc(p.f)}</span><h3>${esc(p.t)}</h3></div><div class="row"><button class="btn bs" onclick="window.__ex_addTopic('${p.id}')">+ Topic</button><button class="btn bs" style="color:var(--red)" onclick="window.__ex_delPack('${p.id}')" aria-label="Delete pack">${X_SVG}</button></div></div><div class="chips">${p.topics.filter((t: string) => !q || t.toLowerCase().includes(q)).map((t: string) => { const d = S.rev.includes(t); return `<button class="pill ${d ? 'done' : ''}" onclick="window.__ex_togRev('${esc(t)}')">${d ? CHK_SVG : ''}<span>${esc(t)}</span></button>`; }).join('') || '<span class="xs mut">No topics yet.</span>'}</div></div>`).join('') || '<div class="card"><p class="xs mut">No study packs yet. Tap + Pack to create one.</p></div>';
      }
      const bml = $('bmList');
      if (bml) {
        bml.innerHTML = S.bm.map((n: any) => `<div class="file-row"><div><strong>${esc(n.t)}</strong><div class="xs mut">${esc(n.b)}</div></div><button class="btn bs" onclick="window.__ex_delBm('${n.id}')" aria-label="Delete note">${X_SVG}</button></div>`).join('');
      }
    }
    const togRev = (t: string) => { const i = S.rev.indexOf(t); i >= 0 ? S.rev.splice(i, 1) : S.rev.push(t); save(); renderPacks(); renderHome(); };
    const addBookmark = () => { const t = prompt('Title:'); if (t) { S.bm.unshift({ id: 'b' + Date.now(), t, b: prompt('Note:') || '' }); save(); renderPacks(); } };
    function renderProf() {
      if (!S.prof) return;
      [($('pN') as HTMLInputElement), ($('pR') as HTMLInputElement), ($('pCourse') as HTMLInputElement), ($('pPhone') as HTMLInputElement), ($('pU') as HTMLInputElement)].forEach((el, idx) => {
        if (el) el.value = [S.prof.name, S.prof.reg, S.prof.prog, S.prof.phone, S.prof.uni][idx];
      });
    }
    function saveProf() {
      const np = normPhone(($('pPhone') as HTMLInputElement)?.value), op = S.prof.phone;
      if (np && np !== op) {
        const a = allAccounts(); if (a[np]) return toast('Phone used.');
        a[np] = a[op] || {}; delete a[op]; saveAccounts(a); S.prof.phone = np; LS.s('fg3_last', np);
      }
      S.prof = { ...S.prof, name: ($('pN') as HTMLInputElement)?.value.trim() || S.prof.name, reg: ($('pR') as HTMLInputElement)?.value.trim(), prog: ($('pCourse') as HTMLInputElement)?.value.trim(), uni: ($('pU') as HTMLInputElement)?.value.trim() || S.prof.uni };
      save(); renderHome(); toast('Saved.');
    }
    function renderGpa() {
      let p = 0, c = 0; S.gpa.forEach((x: any) => { p += x.g * x.cr; c += x.cr; });
      const gv = $('gpaVal'); if (gv) gv.textContent = `CGPA: ${c ? (p / c).toFixed(2) : '0.00'}`;
      const gt = $('gpaTbl'); if (gt) gt.innerHTML = '<tr><th>Unit</th><th>Cr</th><th>Pt</th></tr>' + S.gpa.map((x: any) => `<tr><td>${esc(x.c)}</td><td>${x.cr}</td><td>${x.g}</td></tr>`).join('');
    }
    const addGpa = () => { const c = ($('gC') as HTMLInputElement)?.value.trim(); if (!c) return; S.gpa.push({ c, cr: +($('gCr') as HTMLInputElement)?.value || 3, g: +($('gG') as HTMLSelectElement)?.value }); ($('gC') as HTMLInputElement).value = ''; save(); renderGpa(); };
    const renderCert = () => {
      const cc = $('certCnt'); if (cc) cc.textContent = `${S.res.length} Exams`;
      const cl = $('certList'); if (cl) cl.innerHTML = S.res.map((r: any) => `<div class="file-row"><strong>${esc(r.title)}</strong><span>${r.pct}% · ${r.gr}</span></div>`).join('');
    };
    const renderThemes = () => {
      const tl = $('themeList'); if (!tl) return;
      tl.innerHTML = THEMES.map(t => `<button class="pill ${S.theme === t.id ? 'done' : ''}" onclick="window.__ex_setTheme('${t.id}')">${t.n}</button>`).join('');
    };
    const exportBackup = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(allAccounts()[S.prof.phone], null, 2)], { type: 'application/json' })); a.download = 'forge.json'; a.click(); };
    const resetAll = () => { if (confirm('Reset?')) { const a = allAccounts(); delete a[S.prof.phone]; saveAccounts(a); LS.d('fg3_last'); location.reload(); } };

    // Expose all handlers globally for inline JSX onClicks
    Object.assign(window as any, {
      __ex_authMode: authMode, __ex_createAccount: createAccount, __ex_loginAccount: loginAccount,
      __ex_logout: logout, __ex_tab: tab, __ex_hv: hv, __ex_mv: mv, __ex_tv: tv, __ex_cycleTheme: cycleTheme,
      __ex_handleFiles: handleFiles, __ex_fetchExam: fetchExam, __ex_launchExam: launchExam, __ex_submitExam: submitExam,
      __ex_setAns: setAns, __ex_openFullComposer: openFullComposer, __ex_closeFs: closeFs, __ex_snapAns: snapAns,
      __ex_viewScript: viewScript, __ex_setRFlt: (f: string) => { S.rFlt = f; renderRes($('hp-res')); },
      __ex_openTutor: openTutor, __ex_sendTutor: sendTutor, __ex_clrTutor: clrTutor, __ex_expTutor: expTutor,
      __ex_snapTutorPhoto: snapTutorPhoto, __ex_publishMulti: publishMulti, __ex_joinByCode: joinByCode,
      __ex_openLobby: (c: string) => { S.actLob = c; mv('lob'); }, __ex_launchFromLobby: (topic: string, code: string) => launchExam({ topic, code }),
      __ex_addPack: addPack, __ex_addTopic: addTopic, __ex_delPack: delPack, __ex_togRev: togRev,
      __ex_setFac: (f: string) => { S.fac = f; renderPacks(); }, __ex_delBm: (id: string) => { S.bm = S.bm.filter((x: any) => x.id !== id); save(); renderPacks(); },
      __ex_addBookmark: addBookmark, __ex_saveProf: saveProf, __ex_addGpa: addGpa, __ex_setTheme: (t: string) => { S.theme = t; document.documentElement.dataset.theme = t; save(); renderThemes(); },
      __ex_exportBackup: exportBackup, __ex_resetAll: resetAll, __ex_spliceFile: (i: number) => { S.files.splice(i, 1); save(); renderFiles(); renderHome(); },
    });

    document.documentElement.dataset.theme = S.theme;
    const lastPhone = LS.g('fg3_last', null);
    if (lastPhone && allAccounts()[lastPhone]) { loadUser(lastPhone); enterApp(); }

    return () => {
      if (window.visualViewport) {
        visualViewport.removeEventListener('resize', syncFsKb);
        visualViewport.removeEventListener('scroll', syncFsKb);
      }
      document.body.style.overflow = origOverflow;
    };
  }, []);

  if (!mounted) return null;

  return (
    <>
      <style jsx global>{`
        :root{--bg:#FAF6EE;--bg2:#F1EADF;--card:#FFF;--soft:#FCF9F3;--bdr:#E6DCCB;--bdr2:#D4C5AE;--txt:#2C241B;--mut:#6F6253;--acc:#C87D28;--acc2:#A36116;--accs:#FCF1E2;--accb:#EBCDA6;--chip:#F3ECE0;--gbg:#E6F4EC;--grn:#1C6D46;--rbg:#FCEAE8;--red:#A93226;--ibg:#ECEAFE;--ind:#4638A8;--bbg:#E8F1FC;--blu:#215DA4;--sh:0 4px 16px rgba(44,36,27,.06);--sh2:0 12px 32px rgba(44,36,27,.13);--r:15px;--hdr:56px;--nav:64px}
        [data-theme="dark"]{--bg:#151412;--bg2:#1E1C19;--card:#23201C;--soft:#2B2722;--bdr:#3A342D;--bdr2:#4C443B;--txt:#F3ECE1;--mut:#B2A594;--acc:#DF9136;--acc2:#F0A349;--accs:#352718;--accb:#614222;--chip:#2E2923;--gbg:#193428;--grn:#76D1A2;--rbg:#3D2020;--red:#F0968C;--ibg:#272447;--ind:#AFA6F5;--bbg:#1D2E46;--blu:#8BB9F0;--sh:0 6px 22px rgba(0,0,0,.38)}
        [data-theme="midnight"]{--bg:#0F1117;--bg2:#171A22;--card:#1E222D;--soft:#252A37;--bdr:#333A4A;--bdr2:#444D60;--txt:#E8ECF4;--mut:#9AA3B5;--acc:#6C8CFF;--acc2:#8AA4FF;--accs:#1E2745;--accb:#3A4A7A;--chip:#2A3040;--gbg:#1A3A2E;--grn:#6FD3A4;--rbg:#3A2028;--red:#F0949A;--ibg:#2A2548;--ind:#B0A6F7;--bbg:#1C2E48;--blu:#8BB9F0;--sh:0 6px 22px rgba(0,0,0,.45)}
        [data-theme="forest"]{--bg:#F4F7F1;--bg2:#E8EFE3;--card:#FFF;--soft:#F6FAF4;--bdr:#D6E2CE;--bdr2:#BCCBAF;--txt:#1F2A1B;--mut:#5F6D57;--acc:#3D7A3A;--acc2:#2E5F2B;--accs:#E7F4E4;--accb:#B8DBB3;--chip:#EAF1E5;--gbg:#DDF0DC;--grn:#1C6D46;--rbg:#FBE9E7;--red:#A93226;--ibg:#E8EAF8;--ind:#4638A8;--bbg:#E3EFF8;--blu:#215DA4;--sh:0 4px 16px rgba(31,42,27,.07);--sh2:0 12px 32px rgba(31,42,27,.15)}
        *{box-sizing:border-box;margin:0;padding:0;-webkit-tap-highlight-color:transparent}
        html,body{height:100%;overflow-x:hidden}
        body{font:14px/1.55 "DM Sans",sans-serif;background:var(--bg);color:var(--txt);overflow-y:auto;padding:var(--hdr) 0 calc(var(--nav) + 22px + env(safe-area-inset-bottom))}
        h1,h2,h3{font-family:"Source Serif 4",serif;line-height:1.25}.ui{font-family:"Plus Jakarta Sans",sans-serif;letter-spacing:-.02em}
        button,input,select,textarea{font:inherit;color:inherit}button{cursor:pointer;border:0;background:none;transition:.15s}button:active{transform:scale(.97)}
        input,select,textarea{width:100%;padding:10px 12px;border-radius:11px;border:1px solid var(--bdr);background:var(--card);color:var(--txt);outline:none}
        input:focus,select:focus,textarea:focus{border-color:var(--acc);box-shadow:0 0 0 3px var(--accs)}textarea{resize:vertical;min-height:76px}
        [hidden]{display:none!important}.mut{color:var(--mut)}.sm{font-size:12.5px}.xs{font-size:11px}
        .ico{width:16px;height:16px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
        .hdr{position:fixed;inset:0 0 auto;height:var(--hdr);z-index:40;background:color-mix(in srgb,var(--card) 94%,transparent);backdrop-filter:blur(12px);border-bottom:1px solid var(--bdr);display:flex;align-items:center;justify-content:space-between;padding:0 12px;gap:8px}
        .brand{display:flex;align-items:center;gap:8px;text-align:left}.mark{width:34px;height:34px;border-radius:10px;background:var(--accs);border:1px solid var(--accb);color:var(--acc);display:grid;place-items:center;flex:none}
        .bname{font-family:"Plus Jakarta Sans",sans-serif;font-weight:800;font-size:14.5px;line-height:1.1}.bname span{color:var(--acc)}.bsub{font-size:9px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--mut)}
        .ibtn,.av{width:33px;height:33px;border-radius:50%;display:grid;place-items:center;flex:none}.ibtn{background:var(--soft);border:1px solid var(--bdr)}
        .av{background:#2C241B;color:#fff;font-family:"Plus Jakarta Sans",sans-serif;font-weight:800;font-size:11px}[data-theme="dark"] .av,[data-theme="midnight"] .av{background:var(--acc)}
        .bnav{position:fixed;inset:auto 0 0;z-index:42;height:calc(var(--nav) + env(safe-area-inset-bottom));padding-bottom:env(safe-area-inset-bottom);background:color-mix(in srgb,var(--card) 96%,transparent);backdrop-filter:blur(14px);border-top:1px solid var(--bdr);display:grid;grid-template-columns:repeat(6,1fr)}
        .bnav button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-family:"Plus Jakarta Sans",sans-serif;font-size:10px;font-weight:600;color:var(--mut)}.bnav button.on{color:var(--acc);font-weight:700}
        .bnav svg{width:19px;height:19px;stroke:currentColor;fill:none;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
        main{max-width:860px;margin:0 auto;padding:14px}.card{background:var(--card);border:1px solid var(--bdr);border-radius:var(--r);padding:15px;margin-bottom:12px;box-shadow:var(--sh)}
        .hero{background:linear-gradient(135deg,#2C241B,#6B4116 62%,#C87D28);color:#fff;border-radius:18px;padding:18px;margin-bottom:12px;box-shadow:var(--sh2)}
        .ey{font-family:"Plus Jakarta Sans",sans-serif;font-size:10px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--acc);margin-bottom:3px}.hero .ey{color:#F6D5A7}
        .row,.btw{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.btw{justify-content:space-between}
        .g2{display:grid;grid-template-columns:1fr 1fr;gap:10px}.g3{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.kg{display:grid;grid-template-columns:repeat(2,1fr);gap:10px;margin-bottom:12px}
        @media(max-width:520px){.g2,.g3{grid-template-columns:1fr}}@media(min-width:640px){.kg{grid-template-columns:repeat(4,1fr)}}
        .btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:9px 14px;border-radius:11px;font-family:"Plus Jakarta Sans",sans-serif;font-weight:700;font-size:12.5px;border:1px solid var(--bdr);background:var(--soft)}
        .btn.pri{background:var(--acc);border-color:var(--acc);color:#fff}.btn.dk{background:#2C241B;border-color:#2C241B;color:#fff}.btn.bs{padding:6px 10px;font-size:12px;border-radius:9px}.btn.full{width:100%}
        .bdg{display:inline-flex;font-family:"Plus Jakarta Sans",sans-serif;font-size:10.5px;font-weight:700;padding:2px 8px;border-radius:99px;background:var(--bbg);color:var(--blu);white-space:nowrap}
        .bdg.am{background:var(--accs);color:var(--acc2);border:1px solid var(--accb)}.bdg.gr{background:var(--gbg);color:var(--grn)}.bdg.rt{background:var(--ibg);color:var(--ind)}.bdg.sd{background:var(--chip);color:var(--mut)}
        .track{height:6px;background:rgba(255,255,255,.22);border-radius:99px;overflow:hidden;margin-top:6px}.fill{height:100%;background:#F8CB77;border-radius:99px;transition:width .3s}
        .chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.pill{display:inline-flex;align-items:center;gap:5px;padding:6px 11px;border-radius:99px;font-size:12px;font-weight:600;background:var(--chip);border:1px solid var(--bdr)}.pill.done{background:var(--gbg);color:var(--grn);border-color:transparent}
        .flts{display:flex;gap:6px;overflow-x:auto;padding-bottom:6px;scrollbar-width:none;margin-bottom:10px}.fp{flex:none;padding:6px 12px;border-radius:99px;font-size:12px;font-weight:700;background:var(--card);border:1px solid var(--bdr);color:var(--mut)}.fp.on{background:var(--acc);border-color:var(--acc);color:#fff}
        .seg{display:inline-flex;background:var(--bg2);border:1px solid var(--bdr);border-radius:99px;padding:3px;gap:3px;margin-bottom:12px;flex-wrap:wrap}.seg button{padding:6px 13px;border-radius:99px;font-size:12px;font-weight:700;color:var(--mut)}.seg button.on{background:var(--card);color:var(--txt);box-shadow:0 2px 6px rgba(0,0,0,.08)}
        .dropzone{border:2px dashed var(--bdr2);border-radius:14px;padding:22px;text-align:center;background:var(--soft);cursor:pointer}.dropzone.drag{border-color:var(--acc);background:var(--accs)}.file-row{display:flex;align-items:center;justify-content:space-between;padding:7px 0;border-bottom:1px solid var(--bdr);gap:8px}
        .exbar{position:sticky;top:calc(var(--hdr) + 8px);z-index:28;background:#2C241B;color:#fff;border-radius:13px;padding:9px 12px;margin-bottom:14px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;box-shadow:var(--sh2)}
        .tmr{font-family:"Plus Jakarta Sans",sans-serif;font-weight:800;font-size:15px;font-variant-numeric:tabular-nums;padding:3px 10px;border-radius:8px;background:rgba(255,255,255,.15);color:#FDE2A8}.tmr.urg{background:#A93226;color:#fff}
        .stack{display:flex;flex-direction:column;gap:20px;align-items:center}.sheet{position:relative;width:100%;max-width:740px;min-height:760px;background:#fff;color:#1D1A16;border:1px solid #D8CFC2;border-radius:4px;box-shadow:0 10px 28px rgba(44,36,27,.12);padding:24px 20px 58px}
        @media(min-width:680px){.sheet{padding:34px 38px 62px}}.shdr{border:2px solid #2C241B;padding:12px;text-align:center;margin-bottom:16px}
        .smeta{display:grid;grid-template-columns:1fr 1fr;gap:4px 12px;text-align:left;border-top:1px solid #2C241B;border-bottom:1px solid #2C241B;padding:6px 4px;margin:8px 0 6px;font-size:11.5px}
        .srun{display:flex;justify-content:space-between;font-size:10px;font-weight:700;text-transform:uppercase;color:#625648;border-bottom:1px solid #D6CCC0;padding-bottom:6px;margin-bottom:14px}
        .qb{margin-bottom:18px}.qh{display:flex;justify-content:space-between;gap:8px;margin-bottom:5px}.qp{font-family:"Source Serif 4",serif;font-size:13.5px;margin-bottom:8px}
        .qa{display:block;width:100%;min-height:190px;border:1.5px solid #9A8D7B;border-radius:5px;padding:0 12px;background-color:#fff;background-image:repeating-linear-gradient(to bottom,transparent 0,transparent 25px,#7E705E 25px,#7E705E 27px);background-attachment:local;background-origin:content-box;background-clip:content-box;font:14px/27px monospace;color:#181410;user-select:text;-webkit-user-select:text;touch-action:manipulation;cursor:text}
        .qa.full{position:fixed;inset:0;z-index:90;width:100%;height:100dvh;min-height:0;border:0;border-radius:0;padding:calc(54px + env(safe-area-inset-top)) 20px calc(24px + env(safe-area-inset-bottom));font:16px/27px monospace;background-color:#fff;background-image:repeating-linear-gradient(to bottom,transparent 0,transparent 25px,#7E705E 25px,#7E705E 27px);background-attachment:local;background-origin:content-box;background-clip:content-box;overflow-y:auto;overscroll-behavior:contain}
        .exit-fs{position:fixed;top:calc(12px + env(safe-area-inset-top));right:calc(12px + env(safe-area-inset-right));z-index:95;width:36px;height:36px;border-radius:50%;background:#2C241B;color:#fff;display:grid;place-items:center;box-shadow:0 4px 12px rgba(0,0,0,.22)}
        .cam-btn{display:inline-flex;align-items:center;gap:5px;padding:6px 10px;border-radius:9px;background:var(--accs);border:1px solid var(--accb);color:var(--acc2);font-family:"Plus Jakarta Sans",sans-serif;font-size:11.5px;font-weight:700;cursor:pointer}
        .qans,.qsol{margin-top:7px;padding:8px 11px;border-radius:6px;font-size:12.5px;white-space:pre-wrap}.qans{background:#F9F8F6;border:1px dashed #CBC3B6}.qsol{background:#F1F8F4;border-left:3px solid #1C6D46;color:#183326}
        .sftr{position:absolute;left:20px;right:20px;bottom:14px;border-top:1px solid #D6CCC0;padding-top:7px;display:flex;justify-content:space-between;font-size:10.5px;font-weight:700;color:#625648}@media(min-width:680px){.sftr{left:38px;right:38px;bottom:16px}}
        .lobby-code{font-family:"Plus Jakarta Sans",sans-serif;font-size:28px;font-weight:800;letter-spacing:.14em;color:var(--acc);text-align:center;padding:10px;background:var(--accs);border:1.5px dashed var(--accb);border-radius:12px;margin:8px 0}.lobby-tmr{font-family:"Plus Jakarta Sans",sans-serif;font-size:26px;font-weight:800;text-align:center;margin:6px 0}
        #tutorScreen{position:fixed;inset:0;height:100dvh;z-index:100;display:flex;flex-direction:column;background:var(--bg)}.thdr{height:54px;background:var(--card);border-bottom:1px solid var(--bdr);display:flex;align-items:center;justify-content:space-between;padding:0 12px}
        #tMsgs{flex:1;min-height:0;overflow-y:auto;padding:16px 14px 22px}.twrap{max-width:740px;margin:0 auto;display:flex;flex-direction:column;gap:12px}
        .tm{display:flex;gap:8px}.tm.u{justify-content:flex-end}.tb{max-width:86%;padding:10px 14px;border-radius:14px;font-size:14px}.tm.u .tb{background:var(--acc);color:#fff;white-space:pre-wrap}.tm.f .tb{background:var(--card);border:1px solid var(--bdr)}
        .tcomp{background:var(--card);border-top:1px solid var(--bdr);padding:8px 12px calc(10px + env(safe-area-inset-bottom))}.cbox{max-width:740px;margin:0 auto;display:flex;align-items:flex-end;gap:8px;background:var(--soft);border:1.5px solid var(--bdr2);border-radius:16px;padding:5px 7px 5px 10px}
        .cbox textarea{flex:1;border:0;background:transparent;padding:6px 4px;min-height:24px;max-height:120px;resize:none;box-shadow:none!important}.sbtn{width:35px;height:35px;border-radius:10px;background:var(--acc);color:#fff;display:grid;place-items:center;flex:none}.stbtn{padding:10px 12px;border-radius:11px;border:1px solid var(--bdr);background:var(--card);text-align:left;font-size:12.5px}
        .mbg{position:fixed;inset:0;z-index:120;background:rgba(20,16,12,.55);display:grid;place-items:center;padding:14px}.mdl{background:var(--card);border:1px solid var(--bdr);border-radius:18px;width:min(620px,100%);max-height:86dvh;overflow-y:auto;padding:18px}
        .toast{position:fixed;left:50%;bottom:calc(var(--nav) + 14px);transform:translateX(-50%);background:#2C241B;color:#fff;padding:8px 16px;border-radius:99px;font-size:12.5px;font-weight:600;z-index:150;white-space:nowrap}
        .spin{width:38px;height:38px;border-radius:50%;border:4px solid var(--accs);border-top-color:var(--acc);margin:0 auto 12px;animation:sp .8s linear infinite}@keyframes sp{to{transform:rotate(360deg)}}
        .tbl{width:100%;border-collapse:collapse;font-size:12.5px}.tbl th,.tbl td{padding:7px 6px;border-bottom:1px solid var(--bdr);text-align:left}.tbl th{font-size:10.5px;text-transform:uppercase;color:var(--mut)}
        .circ{position:relative;width:84px;height:84px;margin:0 auto 10px}.circ svg{width:100%;height:100%;transform:rotate(-90deg)}.circ circle{fill:none;stroke-width:7}.circ .bgc{stroke:var(--bg2)}.circ .fgc{stroke:var(--acc);stroke-linecap:round;transition:stroke-dashoffset .3s}.circ span{position:absolute;inset:0;display:grid;place-items:center;font-family:"Plus Jakarta Sans",sans-serif;font-weight:800;font-size:16px}
        .auth{position:fixed;inset:0;z-index:200;background:var(--bg);display:grid;place-items:center;padding:18px;overflow-y:auto}.auth-card{background:var(--card);border:1px solid var(--bdr);border-radius:20px;padding:24px;width:min(420px,100%);box-shadow:var(--sh2)}
        @media print{@page{margin:12mm}body{padding:0!important;background:#fff!important}.hdr,.bnav,.exbar,.no-print,.toast,.mbg,#tutorScreen,.auth{display:none!important}main{max-width:none;padding:0}.sheet{max-width:none;min-height:262mm;box-shadow:none;border:0;page-break-after:always}.sheet:last-child{page-break-after:auto}}
      `}</style>

      <div className="auth" id="authScreen">
        <div className="auth-card">
          <h1 style={{ textAlign: 'center' }}>FORGE <span style={{ color: 'var(--acc)' }}>EXAM</span> Hub</h1>
          <div className="seg" style={{ width: '100%', justifyContent: 'center', marginTop: 12 }}>
            <button id="as-reg" className="on" onClick={() => (window as any).__ex_authMode('reg')}>Create Account</button>
            <button id="as-log" onClick={() => (window as any).__ex_authMode('log')}>Log In</button>
          </div>
          <div id="auth-reg">
            <div className="g2" style={{ marginBottom: 8 }}>
              <input id="aName" placeholder="Full Name" />
              <input id="aReg" placeholder="Reg Number" />
            </div>
            <input id="aCourse" placeholder="Course" style={{ marginBottom: 8 }} />
            <input id="aPhone" placeholder="Phone" inputMode="tel" style={{ marginBottom: 10 }} />
            <button className="btn pri full" onClick={() => (window as any).__ex_createAccount()}>Create Account</button>
          </div>
          <div id="auth-log" hidden>
            <input id="lPhone" placeholder="Phone" inputMode="tel" style={{ marginBottom: 10 }} />
            <button className="btn pri full" onClick={() => (window as any).__ex_loginAccount()}>Log In</button>
          </div>
        </div>
      </div>

      <header className="hdr" id="appHdr" hidden>
        <button className="brand" onClick={() => (window as any).__ex_tab('home')}>
          <span>
            <div className="bname">FORGE <span>EXAM</span> Hub</div>
            <div className="bsub" id="hUni">University of Astral</div>
          </span>
        </button>
        <div className="row">
          <button className="ibtn" onClick={() => (window as any).__ex_cycleTheme()} aria-label="Theme">
            <svg className="ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>
          </button>
          <button className="av" id="hAv" onClick={() => (window as any).__ex_tab('settings')}>NO</button>
        </div>
      </header>

      <main id="appMain" hidden>
        <section id="v-home">
          <div className="hero">
            <div className="btw">
              <div>
                <div className="ey">UNIVERSITY OF ASTRAL</div>
                <h1 id="homeHi">—</h1>
                <div className="xs" id="homeMeta">—</div>
              </div>
              <div className="row">
                <button className="btn bs" style={{ background: 'rgba(255,255,255,.16)', color: '#fff' }} onClick={() => (window as any).__ex_openTutor()}>Tutor</button>
                <button className="btn bs pri" onClick={() => { (window as any).__ex_tab('hall'); (window as any).__ex_hv('new'); }}>Start Exam</button>
              </div>
            </div>
            <div style={{ marginTop: 12 }}>
              <div className="btw xs"><span>Mastery</span><span id="hPct">0%</span></div>
              <div className="track"><div className="fill" id="hBar" style={{ width: '0%' }}></div></div>
            </div>
          </div>

          <div className="kg">
            <div className="card" style={{ margin: 0, padding: 12 }}><div className="xs mut">Exams</div><div className="ui" id="kEx">0</div></div>
            <div className="card" style={{ margin: 0, padding: 12 }}><div className="xs mut">Avg</div><div className="ui" id="kAvg">—</div></div>
            <div className="card" style={{ margin: 0, padding: 12 }}><div className="xs mut">Lobbies</div><div className="ui" id="kLob">0</div></div>
            <div className="card" style={{ margin: 0, padding: 12 }}><div className="xs mut">Users</div><div className="ui" id="kUsr">1</div></div>
          </div>

          <div className="card">
            <div className="btw" style={{ marginBottom: 8 }}><h3>Upload Material</h3><span className="bdg sd">Docs &amp; Videos</span></div>
            <div className="dropzone" id="dropzone" onClick={() => (document.getElementById('fileInp') as HTMLInputElement)?.click()}>
              <div className="sm" style={{ fontWeight: 700 }}>Drop or tap to upload</div>
              <input type="file" id="fileInp" accept="video/*,.pdf,.doc,.docx,.ppt,.pptx" multiple hidden onChange={e => (window as any).__ex_handleFiles(e.target.files)} />
            </div>
            <div id="fileList"></div>
          </div>

          <div className="card">
            <div className="btw" style={{ marginBottom: 6 }}>
              <h3>Recent Files</h3>
              <button className="btn bs" onClick={() => { (window as any).__ex_tab('hall'); (window as any).__ex_hv('res'); }}>Results</button>
            </div>
            <div id="homeRes"></div>
          </div>
        </section>

        <section id="v-hall" hidden>
          <h1 style={{ marginBottom: 10 }}>Exam Hall</h1>
          <div className="seg">
            <button id="hs-new" className="on" onClick={() => (window as any).__ex_hv('new')}>New Exam</button>
            <button id="hs-paper" onClick={() => (window as any).__ex_hv('paper')}>Exam Paper</button>
            <button id="hs-res" onClick={() => (window as any).__ex_hv('res')}>Results</button>
          </div>
          <div id="hp-new">
            <div className="card" id="exForm">
              <div className="g2" style={{ marginBottom: 10 }}>
                <select id="exType"><option>Exam</option><option>CAT</option></select>
                <select id="exSem"><option>Semester 1</option><option>Semester 2</option></select>
              </div>
              <div className="g2" style={{ marginBottom: 10 }}>
                <select id="exYr"><option>Year 1</option><option>Year 2</option><option>Year 3</option><option>Year 4</option></select>
                <input id="exCode" placeholder="Unit Code" />
              </div>
              <input id="exTopic" placeholder="Topic" style={{ marginBottom: 12 }} />
              <button className="btn pri full" onClick={() => (window as any).__ex_fetchExam()}>Fetch Exam</button>
            </div>
            <div className="card" id="exLoad" hidden style={{ textAlign: 'center', padding: 40 }}></div>
          </div>
          <div id="hp-paper" hidden></div>
          <div id="hp-res" hidden></div>
        </section>

        <section id="v-tutor" hidden>
          <div id="tutorScreen">
            <header className="thdr">
              <div className="row">
                <button className="ibtn" onClick={() => (window as any).__ex_tab('home')} aria-label="Back">
                  <svg className="ico" viewBox="0 0 24 24"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
                </button>
                <strong>Mr Forge</strong>
              </div>
              <div className="row">
                <button className="btn bs" onClick={() => (window as any).__ex_expTutor()}>Export</button>
                <button className="btn bs" onClick={() => (window as any).__ex_clrTutor()}>Clear</button>
              </div>
            </header>
            <div id="tMsgs"><div className="twrap" id="tWrap"></div></div>
            <div className="tcomp">
              <div className="cbox">
                <label className="cam-btn" aria-label="Camera">
                  <svg className="ico" viewBox="0 0 24 24"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
                  <input type="file" accept="image/*" capture="environment" hidden onChange={e => (window as any).__ex_snapTutorPhoto(e.target)} />
                </label>
                <textarea id="tIn" rows={1} placeholder="Ask Mr Forge..." onInput={e => { const t = e.currentTarget; t.style.height = 'auto'; t.style.height = Math.min(120, t.scrollHeight) + 'px'; }} />
                <button className="sbtn" onClick={() => (window as any).__ex_sendTutor()} aria-label="Send">
                  <svg className="ico" viewBox="0 0 24 24"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
                </button>
              </div>
            </div>
          </div>
        </section>

        <section id="v-multi" hidden>
          <h1 style={{ marginBottom: 10 }}>Main Hall</h1>
          <div className="seg">
            <button id="ms-pub" className="on" onClick={() => (window as any).__ex_mv('pub')}>Publish &amp; Join</button>
            <button id="ms-lob" onClick={() => (window as any).__ex_mv('lob')}>Waiting Lobby</button>
          </div>
          <div id="mp-pub">
            <div className="card">
              <input id="muTopic" placeholder="Topic" style={{ marginBottom: 8 }} />
              <div className="g2" style={{ marginBottom: 8 }}>
                <input type="date" id="muDate" />
                <input type="time" id="muTime" defaultValue="10:00" />
              </div>
              <button className="btn pri full" onClick={() => (window as any).__ex_publishMulti()}>Publish Exam</button>
            </div>
            <div className="card">
              <div className="row">
                <input id="joinCode" placeholder="6-char code" style={{ flex: 1, textTransform: 'uppercase' }} />
                <button className="btn dk" onClick={() => (window as any).__ex_joinByCode()}>Join</button>
              </div>
            </div>
            <div id="pubList"></div>
          </div>
          <div id="mp-lob" hidden></div>
        </section>

        <section id="v-packs" hidden>
          <div className="btw" style={{ marginBottom: 10 }}>
            <h1>Study Packs</h1>
            <div className="row">
              <span className="bdg gr" id="pkBdg">0 Mastered</span>
              <button className="btn bs pri" onClick={() => (window as any).__ex_addPack()}>+ Pack</button>
            </div>
          </div>
          <input id="pkQ" placeholder="Search topics..." style={{ marginBottom: 10 }} onInput={() => (window as any).__ex_setFac((window as any).__ex_fac || 'All')} />
          <div className="flts" id="pkFlts"></div>
          <div id="pkList"></div>
          <div className="card">
            <div className="btw" style={{ marginBottom: 6 }}>
              <h3>Saved Notes</h3>
              <button className="btn bs pri" onClick={() => (window as any).__ex_addBookmark()}>+ Add</button>
            </div>
            <div id="bmList"></div>
          </div>
        </section>

        <section id="v-settings" hidden>
          <h1 style={{ marginBottom: 10 }}>Settings</h1>
          <div className="seg" id="tSeg">
            <button data-tv="prof" className="on" onClick={() => (window as any).__ex_tv('prof')}>Profile</button>
            <button data-tv="acad" onClick={() => (window as any).__ex_tv('acad')}>Academic</button>
            <button data-tv="theme" onClick={() => (window as any).__ex_tv('theme')}>Themes</button>
            <button data-tv="data" onClick={() => (window as any).__ex_tv('data')}>Data</button>
          </div>
          <div id="tp-prof">
            <div className="card">
              <div className="g2" style={{ marginBottom: 8 }}>
                <input id="pN" placeholder="Name" /><input id="pR" placeholder="Reg No" />
              </div>
              <div className="g2" style={{ marginBottom: 8 }}>
                <input id="pCourse" placeholder="Course" /><input id="pPhone" placeholder="Phone" />
              </div>
              <input id="pU" placeholder="University" style={{ marginBottom: 10 }} />
              <button className="btn pri full" onClick={() => (window as any).__ex_saveProf()}>Save</button>
            </div>
            <div className="card"><button className="btn full" style={{ color: 'var(--red)' }} onClick={() => (window as any).__ex_logout()}>Log Out</button></div>
          </div>
          <div id="tp-acad" hidden>
            <div className="card">
              <div className="btw" style={{ marginBottom: 8 }}><h3>GPA</h3><span className="bdg gr" id="gpaVal">CGPA: 0.00</span></div>
              <div className="g3" style={{ marginBottom: 8 }}>
                <input id="gC" placeholder="Unit" /><input id="gCr" type="number" min="1" max="6" defaultValue="3" />
                <select id="gG">
                  <option value="4">A</option><option value="3.5">B+</option><option value="3">B</option>
                  <option value="2.5">C+</option><option value="2">C</option><option value="1">D</option><option value="0">F</option>
                </select>
              </div>
              <button className="btn pri full" onClick={() => (window as any).__ex_addGpa()}>Add Course</button>
              <table className="tbl" id="gpaTbl" style={{ marginTop: 10 }}></table>
            </div>
            <div className="card">
              <div className="btw"><h3>Certificates</h3><span className="bdg am" id="certCnt">0 Exams</span></div>
              <div id="certList"></div>
            </div>
          </div>
          <div id="tp-theme" hidden><div className="card"><div className="chips" id="themeList"></div></div></div>
          <div id="tp-data" hidden>
            <div className="card btw">
              <button className="btn bs" onClick={() => window.print()}>Print</button>
              <button className="btn bs" onClick={() => (window as any).__ex_exportBackup()}>Export JSON</button>
              <button className="btn bs" style={{ color: 'var(--red)' }} onClick={() => (window as any).__ex_resetAll()}>Reset</button>
            </div>
          </div>
        </section>
      </main>

      <nav className="bnav" id="bnav" hidden>
        <button data-t="home" className="on" onClick={() => (window as any).__ex_tab('home')}><svg viewBox="0 0 24 24"><path d="M3 9.5L12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/></svg><span>Home</span></button>
        <button data-t="hall" onClick={() => (window as any).__ex_tab('hall')}><svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg><span>Hall</span></button>
        <button data-t="tutor" onClick={() => (window as any).__ex_tab('tutor')}><svg viewBox="0 0 24 24"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/></svg><span>Tutor</span></button>
        <button data-t="multi" onClick={() => (window as any).__ex_tab('multi')}><svg viewBox="0 0 24 24"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/></svg><span>Lobby</span></button>
        <button data-t="packs" onClick={() => (window as any).__ex_tab('packs')}><svg viewBox="0 0 24 24"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg><span>Packs</span></button>
        <button data-t="settings" onClick={() => (window as any).__ex_tab('settings')}><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2"/></svg><span>Settings</span></button>
      </nav>

      <div className="mbg" id="mbg" hidden onClick={e => { if (e.target === e.currentTarget) e.currentTarget.hidden = true; }}><div className="mdl" id="mdl"></div></div>
      <div className="toast" id="toast" hidden></div>
    </>
  );
}