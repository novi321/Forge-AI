'use client';

import { useEffect } from 'react';

export default function ForgeMain() {
  useEffect(() => {
    // Load MathJax dynamically
    (window as any).MathJax = {
      tex: { inlineMath: [['\\(', '\\)'], ['$', '$']], displayMath: [['\\[', '\\]'], ['$$', '$$']] },
      svg: { fontCache: 'global' },
    };
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-svg.js';
    script.async = true;
    document.head.appendChild(script);

    // --- Your original logic ---
    const LK = 'fm_c', QK = 'fm_q', PG = '<svg viewBox="0 0 32 32" width="18" height="18" fill="none" stroke="#60a5fa" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4v3M7 11l9-4 9 4M10 11v4h12v-4M6 19l10-4 10 4M9 19v8h14v-8M14 27v-4h4v4"/></svg>';
    let _sr = 0;
    const scB = () => { if (_sr) return; _sr = requestAnimationFrame(() => { const m = document.getElementById('sc'); if (m) m.scrollTop = m.scrollHeight; _sr = 0; }); };
    const $ = (i: string) => document.getElementById(i);
    const rd = (k: string, d: any) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch { return d; } };
    const wr = (k: string, v: any) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
    const esc = (s: any) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
    const tt = (m: string) => { const t = $('tt'); if (!t) return; t.textContent = m; t.classList.add('show'); clearTimeout((t as any)._h); (t as any)._h = setTimeout(() => t.classList.remove('show'), 1800); };

    let cs = rd(LK, []);
    let ac: string | null = null;
    let md = 'Auto';
    let ag = '';
    let fs: any[] = [];
    let ab: AbortController | null = null;
    let busy = 0;
    let sq = 0;
    let pop: HTMLElement | null = null;
    const A: Record<string, string> = {};
    const Q: Record<string, string> = {};
    let holdId: string | null = null;
    let multi = 0;
    let sel = new Set<string>();

    const sm = (m: string) => { md = m; const ml = $('ml'); if (ml) ml.textContent = m; ['A', 'F', 'S', 'E'].forEach((x, idx) => { const map = ['Auto', 'Fast', 'Standard', 'Enhanced']; $(`c${x}`)?.classList.toggle('hidden', m !== map[idx]); }); $('mn')?.classList.add('hidden'); $('mp')?.classList.remove('open'); };
    const sa = (a: string) => {
      if (a === 'Forge Exam Hub') { window.location.href = '/exam'; return; }
      ag = a; rt(); $('in')?.focus();
    };
    const rt = () => { const t = $('tr'); if (!t) return; const p: string[] = []; if (ag) p.push(`<span class="chip">${esc(ag)} <button onclick="window.__forge_clearAg()">×</button></span>`); fs.forEach((f, i) => p.push(`<span class="chip">${esc(f.n)} <button onclick="window.__forge_remFile(${i})">×</button></span>`)); t.innerHTML = p.join(''); t.classList.toggle('hidden', !p.length); };
    (window as any).__forge_clearAg = () => { ag = ''; rt(); };
    (window as any).__forge_remFile = (i: number) => { fs.splice(i, 1); rt(); };

    const pf = async (ls: FileList | null) => {
      for (const f of Array.from(ls || [])) {
        if (/^image\//i.test(f.type)) {
          const d = await new Promise<string>(r => { const x = new FileReader(); x.onload = () => r(String(x.result).split(',')[1] || ''); x.readAsDataURL(f); });
          fs.push({ n: f.name, mt: f.type, img: d });
        } else if (f.size < 2e6) {
          fs.push({ n: f.name, tx: (await f.text().catch(() => '')).slice(0, 16000) });
        }
      }
      rt();
    };
    (window as any).__forge_pf = pf;

    const gc = () => { let c = cs.find((x: any) => x.id === ac); if (!c) { c = { id: 'c' + Date.now().toString(36), t: 'New chat', m: [] }; cs.unshift(c); ac = c.id; wr(LK, cs); } return c; };
    const tab = (t: string) => {
      document.querySelectorAll('nav button[data-t]').forEach(b => b.classList.toggle('on', (b as HTMLElement).dataset.t === t));
      $('chats')?.classList.toggle('hidden', t !== 'chats');
      $('feed')?.classList.toggle('hidden', t !== 'home');
      $('dock')?.classList.toggle('hidden', t !== 'home');
      $('hero')?.classList.toggle('hidden', t !== 'home' || !document.body.classList.contains('empty'));
      if (t === 'chats') { exitDel(); rc(); }
    };
    (window as any).__forge_tab = tab;

    const fresh = () => { ac = null; const f = $('feed'); if (f) f.innerHTML = ''; document.body.classList.add('empty'); tab('home'); };
    (window as any).__forge_fresh = fresh;

    const oc = (id: string) => {
      if (multi) { togSel(id); return; }
      const c = cs.find((x: any) => x.id === id); if (!c) return;
      ac = id; const f = $('feed'); if (f) f.innerHTML = ''; document.body.classList.remove('empty'); tab('home');
      c.m.forEach((x: any) => {
        const d = document.createElement('div'); d.className = 'turn';
        d.innerHTML = x.r === 'u' ? `<div class="ub">${esc(x.x)}</div>` : `<div class="rp">${fmt(x.x)}</div>`;
        f?.appendChild(d);
      });
      ts($('feed')); scB();
    };
    (window as any).__forge_oc = oc;

    const openDel = (id: string) => { holdId = id; sel = new Set([id]); $('delBar')?.classList.remove('hidden'); $('dOne')?.classList.remove('hidden'); $('dMulti')?.classList.remove('hidden'); $('dSel')?.classList.add('hidden'); rc(); };
    const enterMulti = () => { multi = 1; $('dOne')?.classList.add('hidden'); $('dMulti')?.classList.add('hidden'); $('dSel')?.classList.remove('hidden'); updSel(); rc(); };
    const togSel = (id: string) => { sel.has(id) ? sel.delete(id) : sel.add(id); updSel(); rc(); };
    const updSel = () => { const el = $('dSel'); if (el) el.textContent = `Delete Selected (${sel.size})`; };
    const delOne = () => { if (!holdId) return; cs = cs.filter((x: any) => x.id !== holdId); if (ac === holdId) ac = null; wr(LK, cs); tt('Deleted'); exitDel(); rc(); };
    const delSel = () => { if (!sel.size) return; cs = cs.filter((x: any) => !sel.has(x.id)); if (ac && sel.has(ac)) ac = null; wr(LK, cs); tt(`Deleted ${sel.size}`); exitDel(); rc(); };
    const exitDel = () => { holdId = null; multi = 0; sel.clear(); $('delBar')?.classList.add('hidden'); rc(); };
    (window as any).__forge_delOne = delOne; (window as any).__forge_enterMulti = enterMulti; (window as any).__forge_delSel = delSel; (window as any).__forge_exitDel = exitDel;

    const rc = () => {
      const cl = $('cl'); if (!cl) return;
      cl.innerHTML = cs.map((c: any) => `<div class="crow ${sel.has(c.id) ? 'sel' : ''}" data-cid="${c.id}"><div class="row" style="min-width:0;flex:1">${multi ? `<span class="chk">${sel.has(c.id) ? '✓' : ''}</span>` : ''}<div style="min-width:0"><div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(c.t)}</div><div style="font-size:11.5px;color:var(--f3)">${c.m.length} msgs</div></div></div></div>`).join('') || '<span style="color:var(--f3)">No chats yet.</span>';
    };

    function fmt(s: string) {
      const C: any[] = [], M: any[] = [];
      let t = String(s || '')
        .replace(/```([\w+-]*)\n?([\s\S]*?)```/g, (_, l, c) => `@@C${C.push([l || 'code', c.trim()]) - 1}@@`)
        .replace(/\$\$([\s\S]+?)\$\$/g, (_, e) => `@@M${M.push([1, e]) - 1}@@`)
        .replace(/\\\[([\s\S]+?)\\\]/g, (_, e) => `@@M${M.push([1, e]) - 1}@@`);
      t = esc(t)
        .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
        .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
        .replace(/`([^`]+)`/g, '<code>$1</code>')
        .replace(/^###?\s+(.+)$/gm, '<b>$1</b>')
        .replace(/\n/g, '<br>');
      return t
        .replace(/@@C(\d+)@@/g, (_, i) => { const id = 'k' + Math.random().toString(36).slice(2, 7); return `<div class="cb"><div class="ch"><span>${esc(C[i][0])}</span><button onclick="navigator.clipboard?.writeText(document.getElementById('${id}')?.textContent||'').then(()=>window.__forge_tt('Copied'))">Copy</button></div><pre id="${id}">${esc(C[i][1])}</pre></div>`; })
        .replace(/@@M(\d+)@@/g, (_, i) => M[i][0] ? `\\[${M[i][1]}\\]` : `\\(${M[i][1]}\\)`);
    }
    const ts = (e: any) => { const mj = (window as any).MathJax; if (mj?.typesetPromise) mj.typesetPromise([e]).catch(() => {}); };
    const net = (e: any) => !navigator.onLine || /failed to fetch|networkerror|load failed/i.test(String(e?.message || e || ''));
    const sB = (o: any) => { busy = o ? 1 : 0; const b = $('sb'); if (!b) return; b.classList.toggle('stop', !!o); b.innerHTML = o ? '<svg class="ic" viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none"/></svg>' : '<svg class="ic" viewBox="0 0 24 24"><path d="M12 19V5M5 12l7-7 7 7"/></svg>'; };

    // 🔥 CONNECTED TO RENDER BACKEND (/api/chat)
    async function ask(p: any, cb: (s: string) => void, sig?: AbortSignal) {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: p.message,
          history: p.history,
          images: p.images,
          mode: p.mode,
        }),
        signal: sig,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Chat failed');
      const text = data.text || 'No response';
      cb(text);
      return text;
    }

    async function go(ov?: string) {
      const i = $('in') as HTMLTextAreaElement | null;
      if (!i) return;
      const tx = (ov ?? i.value).trim();
      if (!tx && !fs.length) return;
      if (ov === undefined) { i.value = ''; i.style.height = 'auto'; }
      document.body.classList.remove('empty'); $('hero')?.classList.add('hidden');
      const c = gc(), ca = ag, pf2 = fs.slice(), u = tx || 'Analyze attached files',
        pr = (ca ? `[Agent: ${ca}] ` : '') + u + pf2.filter(f => f.tx).map(f => `\n[${f.n}]\n${f.tx}`).join(''),
        im = pf2.filter(f => f.img).map(f => ({ mimeType: f.mt, data: f.img }));
      ag = ''; fs = []; rt(); c.m.push({ r: 'u', x: u }); if (c.t === 'New chat') c.t = u.slice(0, 36); wr(LK, cs);
      const id = 't' + (++sq), d = document.createElement('div'); d.className = 'turn';
      d.innerHTML = `<div class="ub">${esc(u)}</div><div class="pl pop-load" id="l${id}"><span class="pr"></span>${PG}</div><div class="rp hidden" id="r${id}"></div><div class="acts hidden" id="a${id}"></div>`;
      $('feed')?.appendChild(d); scB(); ab = new AbortController(); sB(1);
      try {
        const an = await ask(
          { message: pr, prompt: pr, history: c.m.slice(-8, -1).map((x: any) => ({ role: x.r === 'u' ? 'user' : 'assistant', text: x.x })), images: im, mode: md.toLowerCase(), enableSearch: md !== 'Fast' },
          s => { const r = $('r' + id); if (r) { r.classList.remove('hidden'); r.innerHTML = fmt(s); scB(); } },
          ab.signal
        );
        $('l' + id)?.remove(); const r = $('r' + id); if (r) { r.classList.remove('hidden'); r.innerHTML = fmt(an); ts(r); }
        A[id] = an; Q[id] = u;
        const a = $('a' + id);
        if (a) {
          a.classList.remove('hidden');
          a.innerHTML = `<button class="ab" onclick="navigator.clipboard?.writeText(A['${id}']).then(()=>window.__forge_tt('Copied'))"><svg class="ic" viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button><button class="ab" onclick="window.__forge_go(Q['${id}'])"><svg class="ic" viewBox="0 0 24 24"><path d="M23 4v6h-6M20.5 15a9 9 0 1 1-2.1-9.4L23 10"/></svg></button><button class="ab" onclick="navigator.share?navigator.share({text:A['${id}']}):navigator.clipboard?.writeText(A['${id}']).then(()=>window.__forge_tt('Copied'))"><svg class="ic" viewBox="0 0 24 24"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg></button>`;
        }
        c.m.push({ r: 'a', x: an.slice(0, 4000) }); wr(LK, cs);
      } catch (e: any) {
        $('l' + id)?.remove(); const r = $('r' + id); if (!r) return; r.classList.remove('hidden');
        if (e?.name === 'AbortError') r.textContent = 'Stopped.';
        else if (net(e)) { const q = rd(QK, []); q.push(u); wr(QK, q.slice(-10)); r.innerHTML = '<span style="color:#fcd34d">Waiting for internet…</span>'; }
        else r.innerHTML = `<span style="color:var(--er)">${esc(e?.message || 'Failed, try again.')}</span>`;
      } finally { ab = null; sB(0); scB(); }
    }
    (window as any).__forge_go = go;

    const fq = async () => { if (!navigator.onLine || busy) return; const q = rd(QK, []); if (!q.length) return; const x = q.shift(); wr(QK, q); await go(x); if (rd(QK, []).length && navigator.onLine) setTimeout(fq, 800); };
    window.addEventListener('online', () => setTimeout(fq, 500)); setTimeout(fq, 1800);

    function dp() { if (pop) { pop.remove(); pop = null; } }
    function sp(b: HTMLElement) {
      dp(); const k = b.cloneNode(true) as HTMLElement; k.querySelectorAll('.pop').forEach(x => x.remove());
      const tx = (k.innerText || k.textContent || '').trim(); if (!tx) return;
      const p = document.createElement('div'); p.className = 'pop';
      p.innerHTML = '<button data-a="e"><svg class="ic" style="width:13px;height:13px" viewBox="0 0 24 24"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>Edit</button><button data-a="c"><svg class="ic" style="width:13px;height:13px" viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>Copy</button>';
      p.onclick = e => {
        e.stopPropagation(); const a = (e.target as HTMLElement).closest('button')?.dataset.a;
        if (a === 'c') navigator.clipboard?.writeText(tx).then(() => tt('Copied'));
        if (a === 'e') { const i = $('in') as HTMLTextAreaElement; if (i) { i.value = tx; i.focus(); } }
        dp();
      };
      b.appendChild(p); pop = p;
    }

    let pt: any = null, ct: any = null, moved = 0, longFired = 0, sx = 0, sy = 0;
    const onTS = (e: TouchEvent) => {
      moved = 0; longFired = 0; const t = e.target as HTMLElement;
      const b = t.closest?.('.ub'), cr = t.closest?.('.crow');
      if ((!b && !cr) || t.closest('.pop')) return;
      sx = e.touches[0].clientX; sy = e.touches[0].clientY; clearTimeout(pt); clearTimeout(ct);
      if (b) pt = setTimeout(() => { longFired = 1; sp(b as HTMLElement); }, 450);
      if (cr) ct = setTimeout(() => { longFired = 1; openDel((cr as HTMLElement).dataset.cid!); }, 450);
    };
    const onTM = (e: TouchEvent) => { if (Math.hypot(e.touches[0].clientX - sx, e.touches[0].clientY - sy) > 12) { moved = 1; clearTimeout(pt); clearTimeout(ct); } };
    const onTE = () => { clearTimeout(pt); clearTimeout(ct); };
    const onCM = (e: MouseEvent) => { const t = e.target as HTMLElement; const b = t.closest?.('.ub'), cr = t.closest?.('.crow'); if (b) { e.preventDefault(); sp(b as HTMLElement); } else if (cr) { e.preventDefault(); openDel((cr as HTMLElement).dataset.cid!); } };
    const onClick = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      const cr = t.closest?.('.crow');
      if (cr && !longFired) oc((cr as HTMLElement).dataset.cid!);
      longFired = 0;
      if (!t.closest?.('#mn') && !t.closest?.('#mp')) { $('mn')?.classList.add('hidden'); $('mp')?.classList.remove('open'); }
      if (!t.closest?.('#gm')) $('gm')?.classList.add('hidden');
      if (pop && !t.closest?.('.pop')) dp();
    };
    document.addEventListener('touchstart', onTS, { passive: true });
    document.addEventListener('touchmove', onTM, { passive: true });
    document.addEventListener('touchend', onTE, { passive: true });
    document.addEventListener('contextmenu', onCM);
    document.addEventListener('click', onClick);

    // Typewriter
    const s = 'I am Forge AI built by Novin', el = $('twt');
    let i = 0, d = 0, alive = true;
    const tk = () => {
      if (!alive || !el) return; el.textContent = s.slice(0, i);
      if (!d && i < s.length) { i++; setTimeout(tk, 75); }
      else if (!d) { d = 1; setTimeout(tk, 1800); }
      else if (i > 0) { i--; setTimeout(tk, 38); }
      else { d = 0; setTimeout(tk, 500); }
    };
    tk();

    // Camera
    let _cs: MediaStream | null = null, _cf = 'environment';
    const openCam = async () => {
      if (!navigator.mediaDevices?.getUserMedia) { ($('cp') as HTMLInputElement)?.click(); return; }
      try {
        if (_cs) _cs.getTracks().forEach(t => t.stop());
        _cs = await navigator.mediaDevices.getUserMedia({ video: { facingMode: _cf }, audio: false });
        const vid = $('camVid') as HTMLVideoElement; if (vid) vid.srcObject = _cs;
        $('camOv')?.classList.remove('hidden');
      } catch { ($('cp') as HTMLInputElement)?.click(); }
    };
    const closeCam = () => { if (_cs) { _cs.getTracks().forEach(t => t.stop()); _cs = null; } const vid = $('camVid') as HTMLVideoElement; if (vid) vid.srcObject = null; $('camOv')?.classList.add('hidden'); };
    const flipCam = () => { _cf = _cf === 'environment' ? 'user' : 'environment'; openCam(); };
    const snapCam = () => {
      const v = $('camVid') as HTMLVideoElement; if (!v || !v.videoWidth) return;
      const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
      c.getContext('2d')?.drawImage(v, 0, 0);
      const b64 = c.toDataURL('image/jpeg', .85).split(',')[1];
      tab('home'); fs.push({ n: 'photo-' + Date.now().toString(36) + '.jpg', mt: 'image/jpeg', img: b64 }); rt(); closeCam(); tt('Photo captured');
    };

    (window as any).__forge_openCam = openCam;
    (window as any).__forge_closeCam = closeCam;
    (window as any).__forge_flipCam = flipCam;
    (window as any).__forge_snapCam = snapCam;
    (window as any).__forge_tt = tt;

    return () => {
      alive = false;
      document.removeEventListener('touchstart', onTS);
      document.removeEventListener('touchmove', onTM);
      document.removeEventListener('touchend', onTE);
      document.removeEventListener('contextmenu', onCM);
      document.removeEventListener('click', onClick);
    };
  }, []);

  return (
    <>
      <style jsx global>{`
        :root{--b0:#101012;--b1:#17171b;--b2:#202026;--f1:#f4f4f6;--f2:#b4b4bd;--f3:#7c7c88;--ln:rgba(255,255,255,.09);--ac:#60a5fa;--ok:#34d399;--er:#fca5a5}
        *{box-sizing:border-box;margin:0;padding:0;-webkit-tap-highlight-color:transparent}
        html,body{height:100dvh;width:100%;background:var(--b0);color:var(--f1);font:14px/1.5 Inter,system-ui,sans-serif;overflow:hidden;display:flex;flex-direction:column}
        button{font:inherit;color:inherit;background:none;border:none;cursor:pointer}.hidden{display:none!important}
        .ic{width:18px;height:18px;stroke:currentColor;fill:none;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
        header{height:48px;padding:0 14px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--ln);flex-shrink:0}
        .brand,.row{display:flex;align-items:center;gap:7px}.brand{font-weight:700;font-size:15.5px}
        main{flex:1;width:100%;overflow-y:auto;padding:14px;display:flex;flex-direction:column;align-items:center}
        .wrap{width:100%;max-width:820px;display:flex;flex-direction:column;gap:12px}
        #hero{margin:auto 0;width:100%;max-width:680px;text-align:center;display:flex;flex-direction:column;gap:11px;align-items:center;padding:16px 0}
        body:not(.empty) #hero{display:none}#hero h1{font:400 clamp(26px,5vw,38px) Georgia,serif}
        .tw{font:500 13.5px ui-monospace,monospace;color:var(--ac);min-height:20px}.tw .cur{display:inline-block;animation:bl .8s steps(1) infinite}@keyframes bl{50%{opacity:0}}
        .ag{width:100%;max-width:620px;background:var(--b1);border:1px solid var(--ln);border-radius:14px;padding:10px;display:grid;grid-template-columns:repeat(5,1fr);gap:6px}
        .at{display:flex;flex-direction:column;align-items:center;gap:5px;padding:10px 4px;border-radius:10px;font-size:12px;color:var(--f2)}.at:hover{background:var(--b2);color:var(--f1)}
        @media(max-width:520px){.ag{grid-template-columns:repeat(3,1fr)}}
        .turn{display:flex;flex-direction:column;gap:8px}
        .ub{align-self:flex-end;max-width:86%;background:var(--b2);border:1px solid var(--ln);padding:10px 14px;border-radius:15px 15px 4px 15px;position:relative;user-select:none;-webkit-user-select:none;white-space:pre-wrap;word-break:break-word;cursor:pointer}
        .rp{align-self:flex-start;width:100%;max-width:96%;background:var(--b1);border:1px solid var(--ln);border-radius:14px;padding:13px 15px;color:#ececef;line-height:1.6;overflow-wrap:anywhere}
        .rp a{color:var(--ac)}.rp code{font:12.5px ui-monospace,monospace;background:rgba(255,255,255,.07);padding:1px 4px;border-radius:4px}
        .cb{margin:8px 0;border:1px solid var(--ln);border-radius:10px;overflow:hidden;background:#0b0b0f}
        .ch{display:flex;justify-content:space-between;padding:5px 9px;background:#14141a;font:11px ui-monospace,monospace;color:var(--f2)}
        .cb pre{margin:0;padding:10px;overflow-x:auto;font:12.5px/1.45 ui-monospace,monospace;color:#e2e8f0}
        .pl{width:34px;height:34px;position:relative;display:grid;place-items:center}
        .pr{position:absolute;inset:0;border-radius:50%;border:2px solid rgba(96,165,250,.22);border-top-color:#60a5fa;animation:sp .85s linear infinite}
        @keyframes sp{to{transform:rotate(360deg)}}
        .acts{display:flex;gap:4px}.ab{width:28px;height:28px;border-radius:7px;display:grid;place-items:center;color:var(--f3)}.ab:hover{background:var(--b2);color:var(--f1)}
        .pop{position:absolute;top:-40px;right:4px;display:inline-flex;gap:3px;padding:3px 5px;border-radius:99px;background:#23232a;border:1px solid rgba(255,255,255,.16);z-index:50}
        .pop button{display:inline-flex;align-items:center;gap:4px;padding:4px 9px;border-radius:99px;font-size:12px}.pop button:hover{background:rgba(255,255,255,.1)}
        .dock{flex-shrink:0;width:100%;padding:8px 12px 6px;display:flex;flex-direction:column;align-items:center;position:relative}
        .cbox{width:100%;max-width:820px;background:var(--b1);border:1px solid rgba(255,255,255,.14);border-radius:16px;padding:9px 11px;display:flex;flex-direction:column;gap:7px}
        #in{width:100%;min-height:24px;max-height:130px;resize:none;background:0;border:0;outline:0;color:var(--f1);font:inherit}
        .chip{font-size:11px;padding:2px 8px;border-radius:99px;background:rgba(96,165,250,.15);color:#bfdbfe}
        .pill{padding:4px 10px;border-radius:99px;background:var(--b2);border:1px solid var(--ln);font-size:12px}
        .pill.er{color:var(--er);border-color:rgba(252,165,165,.35)}
        .cbtn{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;background:var(--b2);color:var(--f2)}
        .menu{position:absolute;bottom:76px;left:max(14px,calc(50% - 360px));width:200px;background:#1a1a20;border:1px solid rgba(255,255,255,.14);border-radius:11px;padding:5px;z-index:40}
        .menu button{width:100%;text-align:left;padding:7px 9px;border-radius:7px;display:flex;justify-content:space-between;font-size:13px}.menu button:hover{background:var(--b2)}
        .send{width:32px;height:32px;border-radius:50%;background:#fff;color:#111;display:grid;place-items:center}.send.stop{background:#ef4444;color:#fff}
        nav{height:60px;width:100%;display:flex;justify-content:space-between;align-items:center;gap:0;border-top:1px solid var(--ln);flex-shrink:0;background:var(--b0);padding:0 18px env(safe-area-inset-bottom)}
        nav button{display:flex;flex-direction:column;align-items:center;gap:2px;padding:5px 18px;border-radius:12px;font-size:11px;color:var(--f3);transition:.14s}
        nav button.on{background:var(--b2);color:var(--f1)}
        .crow{display:flex;justify-content:space-between;align-items:center;padding:12px 14px;background:var(--b1);border:1px solid var(--ln);border-radius:12px;gap:10px;user-select:none;-webkit-user-select:none;cursor:pointer;position:relative}
        .crow.sel{border-color:var(--ac);background:rgba(96,165,250,.1)}
        .chk{width:18px;height:18px;border-radius:50%;border:1.8px solid var(--f3);display:grid;place-items:center;flex-shrink:0;font-size:11px}
        .crow.sel .chk{background:var(--ac);border-color:var(--ac);color:#0b1220;font-weight:700}
        .cpop{display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding:8px 12px;background:#1a1a22;border:1px solid rgba(255,255,255,.14);border-radius:12px}
        .toast{position:fixed;top:56px;left:50%;transform:translateX(-50%);background:#24242b;padding:7px 14px;border-radius:99px;font-size:12.5px;opacity:0;pointer-events:none;transition:.16s;z-index:90}.toast.show{opacity:1}
        .at .ic{width:24px;height:24px;stroke-width:1.9}
        .at{font-size:12.5px;padding:12px 6px;gap:7px}
        nav{height:60px;justify-content:space-between;gap:0;padding:0 18px env(safe-area-inset-bottom)}
        nav button{font-size:11.5px;gap:3px;padding:6px 12px;min-width:60px}
        nav button .ic{width:22px;height:22px;stroke-width:2}
        .cbtn .ic,.send .ic{width:20px;height:20px}
        .cbtn,.send{width:36px;height:36px}
        .pl.hero-pg{width:64px;height:64px;margin-bottom:4px}
        .pl.hero-pg svg{width:34px;height:34px}
        .pl.hero-pg .pr{border-width:2.5px}
        .pl.pop-load{width:40px;height:40px;animation:popIn .22s cubic-bezier(.2,.9,.3,1.2) both}
        .pl.pop-load svg{width:22px;height:22px}
        .pl.pop-load .pr{border-width:2.5px}
        @keyframes popIn{from{opacity:0;transform:scale(.6)}to{opacity:1;transform:scale(1)}}
        main{-webkit-overflow-scrolling:touch;overscroll-behavior:contain;scroll-behavior:smooth}
        .turn{contain:layout style;will-change:transform,opacity}
        .pl{contain:layout style;transform:translateZ(0)}
        .pr{position:absolute;inset:0;border-radius:50%;border:0 !important;padding:2.5px;background:conic-gradient(#60a5fa,#a78bfa,#34d399,#fbbf24,#f472b6,#60a5fa);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;will-change:transform;transform:translateZ(0);animation:sp .85s linear infinite !important}
        .pl.hero-pg .pr{padding:3px}
        .pl.pop-load{will-change:transform,opacity;transform:translateZ(0)}
        .pop{will-change:transform,opacity;transform:translateZ(0)}
        .at,nav button,.cbtn,.send,.pill,.crow{transition:transform .12s ease,background-color .14s ease,border-color .14s ease}
        .at:active,nav button:active,.cbtn:active,.send:active,.pill:active{transform:scale(.95)}
        .gmenu{position:fixed;bottom:68px;right:14px;width:185px;background:#1a1a20;border:1px solid rgba(255,255,255,.14);border-radius:12px;padding:6px;z-index:60;box-shadow:0 10px 28px rgba(0,0,0,.5)}
        .gmenu button{width:100%;display:flex;align-items:center;gap:9px;padding:9px 10px;border-radius:8px;font-size:13.5px;color:var(--f1)}.gmenu button:hover{background:var(--b2)}
        .cam{position:fixed;inset:0;z-index:100;background:#000;display:flex;flex-direction:column}
        .cam video{flex:1;width:100%;object-fit:cover;background:#000}
        .cam-bar{display:flex;justify-content:space-around;align-items:center;padding:16px 24px calc(16px + env(safe-area-inset-bottom));background:#0a0a0d}
        .shutter{width:64px;height:64px;border-radius:50%;background:#fff;border:4px solid #60a5fa;transition:transform .1s}.shutter:active{transform:scale(.9)}
        .cbox{width:100%;max-width:820px;background:linear-gradient(180deg,#1b1b22 0%,#141419 100%);border:1px solid rgba(255,255,255,.12);border-radius:22px;padding:12px 14px 10px;display:flex;flex-direction:column;gap:10px;box-shadow:0 10px 32px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.07);transition:border-color .18s ease,box-shadow .18s ease}
        .cbox:focus-within{border-color:rgba(96,165,250,.45);box-shadow:0 0 0 1px rgba(96,165,250,.22),0 14px 36px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.09)}
        #in{width:100%;min-height:26px;max-height:140px;resize:none;background:0;border:0;outline:0;color:var(--f1);font:inherit;font-size:14px;line-height:1.5;padding:2px 2px 0}
        #in::placeholder{color:#868694}
        .mpill{display:inline-flex;align-items:center;gap:5px;padding:6px 11px;border-radius:99px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.11);font-size:12.5px;font-weight:500;color:#e4e4ea;transition:background .15s,border-color .15s}
        .mpill:hover{background:rgba(255,255,255,.1);border-color:rgba(255,255,255,.2)}
        .mpill svg{width:14px;height:14px;stroke:currentColor;fill:none;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round;transition:transform .18s ease}
        .mpill.open svg{transform:rotate(180deg)}
        .menu{position:absolute;bottom:86px;left:max(14px,calc(50% - 390px));width:210px;background:#1a1a22;border:1px solid rgba(255,255,255,.14);border-radius:14px;padding:6px;z-index:50;box-shadow:0 16px 40px rgba(0,0,0,.6)}
        .menu button{width:100%;text-align:left;padding:9px 11px;border-radius:9px;display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:500;color:var(--f1)}
        .menu button:hover{background:rgba(255,255,255,.08)}
        .send{width:36px;height:36px;border-radius:50%;background:linear-gradient(180deg,#ffffff 0%,#e5e7eb 100%);color:#0f1014;display:grid;place-items:center;box-shadow:0 2px 10px rgba(255,255,255,.18);transition:transform .12s,box-shadow .15s}
        .send:hover{box-shadow:0 4px 14px rgba(255,255,255,.26)}
        .send.stop{background:linear-gradient(180deg,#f87171,#dc2626);color:#fff;box-shadow:0 2px 10px rgba(239,68,68,.35)}
        nav{padding:0 10px env(safe-area-inset-bottom) !important}
        nav button{min-width:56px !important;padding:6px 8px !important}
        nav button.mid-new{color:#0f1014;background:linear-gradient(180deg,#60a5fa,#3b82f6);border-radius:14px;padding:7px 14px !important;box-shadow:0 4px 14px rgba(59,130,246,.35)}
        nav button.mid-new .ic{stroke:#0f1014;stroke-width:2.2}
        nav button.mid-new:hover{filter:brightness(1.08)}
      `}</style>

      <main id="sc">
        <section id="hero">
          <div className="pl hero-pg"><span className="pr"></span><svg viewBox="0 0 32 32" width="34" height="34" fill="none" stroke="#60a5fa" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M16 4v3M7 11l9-4 9 4M10 11v4h12v-4M6 19l10-4 10 4M9 19v8h14v-8M14 27v-4h4v4"/></svg></div>
          <div className="tw"><span id="twt"></span><span className="cur">_</span></div>
          <h1>What can I help with?</h1>
          <span style={{ fontSize: 12, color: 'var(--f3)' }}>Forge · Astral Technologies</span>
          <div className="ag">
            <button className="at" onClick={() => sa('AI Sheets')}><svg className="ic" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/></svg>AI Sheets</button>
            <button className="at" onClick={() => sa('Slides')}><svg className="ic" viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="14" rx="2"/><path d="M8 21h8M12 18v3"/></svg>Slides</button>
            <button className="at" onClick={() => sa('Docs')}><svg className="ic" viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>Docs</button>
            <button className="at" onClick={() => sa('Research')}><svg className="ic" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>Research</button>
            <button className="at" onClick={() => sa('Forge Exam Hub')}><svg className="ic" viewBox="0 0 24 24"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>Forge Exam Hub</button>
          </div>
        </section>

        <section className="wrap" id="feed"></section>

        <section className="wrap hidden" id="chats">
          <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <b>Chats</b>
            <span style={{ fontSize: 11.5, color: 'var(--f3)' }} id="chHint">Hold a chat to delete</span>
          </div>
          <div className="cpop hidden" id="delBar">
            <button className="pill er" id="dOne" onClick={() => (window as any).__forge_delOne()}>Delete</button>
            <button className="pill" id="dMulti" onClick={() => (window as any).__forge_enterMulti()}>Select Multiple</button>
            <button className="pill er hidden" id="dSel" onClick={() => (window as any).__forge_delSel()}>Delete Selected (0)</button>
            <button className="pill" onClick={() => (window as any).__forge_exitDel()}>Cancel</button>
          </div>
          <div id="cl" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}></div>
        </section>
      </main>

      <div className="dock" id="dock">
        <div className="menu hidden" id="mn">
          <button onClick={() => sm('Auto')}>Auto<span id="cA" style={{ color: 'var(--ok)' }}>✓</span></button>
          <button onClick={() => sm('Fast')}>Fast<span id="cF" className="hidden" style={{ color: 'var(--ok)' }}>✓</span></button>
          <button onClick={() => sm('Standard')}>Standard<span id="cS" className="hidden" style={{ color: 'var(--ok)' }}>✓</span></button>
          <button onClick={() => sm('Enhanced')}>Enhanced<span id="cE" className="hidden" style={{ color: 'var(--ok)' }}>✓</span></button>
        </div>
        <div className="cbox">
          <div className="row hidden" id="tr" style={{ flexWrap: 'wrap' }}></div>
          <textarea id="in" rows={1} placeholder="Message Forge..." onInput={e => { const t = e.currentTarget; t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 130) + 'px'; }} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); (window as any).__forge_go(); } }}></textarea>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <div className="row">
              <button className="mpill" id="mp" onClick={e => { e.stopPropagation(); const mn = document.getElementById('mn'); const o = !mn?.classList.toggle('hidden'); e.currentTarget.classList.toggle('open', o); }}><span id="ml">Auto</span><svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg></button>
            </div>
            <button className="send" id="sb" onClick={() => (window as any).__forge_go()}><svg className="ic" viewBox="0 0 24 24"><path d="M12 19V5M5 12l7-7 7 7"/></svg></button>
          </div>
        </div>
      </div>

      <input type="file" id="fp" multiple className="hidden" onChange={e => { tab('home'); (window as any).__forge_pf(e.target.files); e.target.value = ''; }} />
      <input type="file" id="gp" accept="image/*" multiple className="hidden" onChange={e => { tab('home'); (window as any).__forge_pf(e.target.files); e.target.value = ''; }} />
      <input type="file" id="cp" accept="image/*" capture="environment" className="hidden" onChange={e => { tab('home'); (window as any).__forge_pf(e.target.files); e.target.value = ''; }} />

      <div className="gmenu hidden" id="gm">
        <button onClick={() => { document.getElementById('gm')?.classList.add('hidden'); (window as any).__forge_openCam(); }}><svg className="ic" viewBox="0 0 24 24"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>Camera</button>
        <button onClick={() => { document.getElementById('gm')?.classList.add('hidden'); document.getElementById('gp')?.click(); }}><svg className="ic" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>Album</button>
      </div>

      <nav>
        <button className="on" data-t="home" onClick={() => tab('home')}><svg className="ic" viewBox="0 0 24 24"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/></svg>Home</button>
        <button data-t="chats" onClick={() => tab('chats')}><svg className="ic" viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>Chats</button>
        <button className="mid-new" onClick={() => fresh()} title="New Chat"><svg className="ic" viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg></button>
        <button onClick={() => document.getElementById('fp')?.click()}><svg className="ic" viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>Files</button>
        <button onClick={e => { e.stopPropagation(); document.getElementById('gm')?.classList.toggle('hidden'); }}><svg className="ic" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>Gallery</button>
      </nav>

      <div className="cam hidden" id="camOv">
        <video id="camVid" autoPlay playsInline muted></video>
        <div className="cam-bar">
          <button className="pill" onClick={() => (window as any).__forge_closeCam()}>Close</button>
          <button className="shutter" onClick={() => (window as any).__forge_snapCam()} aria-label="Capture"></button>
          <button className="pill" onClick={() => (window as any).__forge_flipCam()}>Flip</button>
        </div>
      </div>

      <div className="toast" id="tt"></div>
    </>
  );
}