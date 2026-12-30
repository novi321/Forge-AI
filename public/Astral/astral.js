const HISTORY_KEY = 'astral_history';
const MASTERED_KEY = 'astral_mastered';
const PROFILE_KEY = 'astral_profile';
const ACCOUNT_KEY = 'astral_active_account';
const ACCOUNTS_MAP_KEY = 'astral_accounts_by_phone';
const DOCS_KEY = 'fm_docs';
const FC_KEY = 'astral_flashcards';
const GPA_KEY = 'astral_gpa';
const PLAN_KEY = 'astral_plan';
const BM_KEY = 'astral_bookmarks';
const THEME_KEY = 'astral_theme';

function readJson(key, fallback) {
  try { const raw = JSON.parse(localStorage.getItem(key)); return raw ?? fallback; } catch { return fallback; }
}
function writeJson(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}
function esc(s) {
  return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}
function normalizePhoneKey(rawPhone) {
  const digits = String(rawPhone || '').replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.length === 10 && digits.startsWith('0')) return `254${digits.slice(1)}`;
  return digits;
}
function makeLobbyCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i += 1) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}
function parseScheduleMs(dateStr, timeStr) {
  if (!dateStr) return null;
  const ts = Date.parse(`${dateStr}T${(timeStr || '10:00').slice(0, 5)}:00`);
  return Number.isFinite(ts) ? ts : null;
}

function ringSvg(pct, label = '') {
  const p = Math.max(0, Math.min(100, Number(pct) || 0));
  const r = 22;
  const circ = 2 * Math.PI * r;
  const offset = circ - (p / 100) * circ;
  return `
    <div style="display:flex;align-items:center;gap:10px">
      <svg class="ex-ring" width="56" height="56" viewBox="0 0 56 56">
        <circle class="track" cx="28" cy="28" r="${r}" stroke-width="5"/>
        <circle class="fill" cx="28" cy="28" r="${r}" stroke-width="5"
          stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"/>
        <text x="28" y="32" text-anchor="middle" fill="currentColor" font-size="12" font-weight="800">${p}%</text>
      </svg>
      <span>${esc(label)}</span>
    </div>
  `;
}

function formatMathHtml(raw) {
  let text = String(raw || '')
    .replace(/```(?:json|latex|math)?\s*([\s\S]*?)```/gi, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\.{3,}\s*$/gm, '.')
    .replace(/\\\[([\s\S]+?)\\\]/g, (_, m) => `$$${m}$$`)
    .replace(/\\\(([\s\S]+?)\\\)/g, (_, m) => `$${m}$`)
    .trim();
  if (window.ForgeMath?.extractMath && window.ForgeMath?.restoreMath) {
    const M = [];
    const extracted = window.ForgeMath.extractMath(text, M);
    return window.ForgeMath.restoreMath(esc(extracted).replace(/\n/g, '<br>'), M, esc);
  }
  return esc(text).replace(/\n/g, '<br>');
}

const DEFAULT_FLASHCARDS = [
  { q: 'Eigenvalue equation', a: 'Av = lambda v for nonzero vector v' },
  { q: 'Rank-Nullity theorem', a: 'rank(A) + nullity(A) = n' },
  { q: 'Determinant of 2x2 matrix', a: 'ad - bc' },
];

const DEFAULT_TOPICS = [
  { topic: 'Linear Algebra 1', faculty: 'Sciences' },
  { topic: 'Multivariable Calculus', faculty: 'Sciences' },
  { topic: 'Differential Equations', faculty: 'Sciences' },
  { topic: 'Probability and Statistics', faculty: 'Sciences' },
  { topic: 'Data Structures and Algorithms', faculty: 'Computing' },
  { topic: 'Operating Systems', faculty: 'Computing' },
  { topic: 'Database Systems', faculty: 'Computing' },
  { topic: 'Microeconomics', faculty: 'Business' },
];

const state = {
  tab: 'home',
  hallView: 'new',
  multiView: 'pub',
  toolsView: 'fc',
  theme: localStorage.getItem(THEME_KEY) || 'parchment',
  account: readJson(ACCOUNT_KEY, null),
  history: readJson(HISTORY_KEY, []),
  mastered: readJson(MASTERED_KEY, []),
  profile: readJson(PROFILE_KEY, { name: 'Student', initials: 'ST', phone: '', phoneKey: '', reg: '', program: '', uni: 'University of Astral', photo: '' }),
  flashcards: readJson(FC_KEY, DEFAULT_FLASHCARDS),
  fcIndex: 0,
  fcFlipped: false,
  homeFcFlipped: false,
  gpa: readJson(GPA_KEY, []),
  plan: readJson(PLAN_KEY, []),
  bookmarks: readJson(BM_KEY, []),
  lobbies: {},
  joinedCodes: new Set(readJson('astral_joined_codes', [])),
  vibratedCodes: new Set(),
  launchedCodes: new Set(),
  activeLobby: null,
  activeExam: null,
  tutorHistory: [],
  tutorPhoto: null,
  pomoSeconds: 25 * 60,
  pomoPreset: 25,
  pomoTimer: null,
  scheduleTimer: null,
  unsubscribeLobbies: null,
  eventsBound: false,
};

function $(id) { return document.getElementById(id); }

function showNotice(msg) {
  if (typeof window.tt === 'function') window.tt(msg);
  const el = $('ex-toast');
  if (!el) return;
  el.textContent = String(msg || '');
  el.hidden = false;
  clearTimeout(el._timer);
  el._timer = setTimeout(() => { el.hidden = true; }, 2600);
}

async function waitForSync(timeoutMs = 3500) {
  const start = Date.now();
  while (!window.ForgeSync && Date.now() - start < timeoutMs) await new Promise((r) => setTimeout(r, 100));
  return window.ForgeSync || null;
}

function syncCloud() {
  window.ForgeSync?.saveAll?.({
    profile: state.profile,
    chats: readJson('fm_c', []),
    documents: readJson(DOCS_KEY, []),
    examHistory: state.history,
    masteredTopics: state.mastered,
  }).catch(() => {});
}

function compressPhotoFile(file, maxSize = 320) {
  return new Promise((resolve) => {
    if (!file) return resolve('');
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        let w = img.width || maxSize, h = img.height || maxSize;
        if (w > h && w > maxSize) { h = Math.round((h * maxSize) / w); w = maxSize; }
        else if (h > maxSize) { w = Math.round((w * maxSize) / h); h = maxSize; }
        c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(c.toDataURL('image/jpeg', 0.84));
      };
      img.onerror = () => resolve('');
      img.src = String(reader.result || '');
    };
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
}

function hydrateAccount(account) {
  if (!account) return;
  state.account = account;
  state.profile = {
    name: account.name || 'Student',
    initials: account.initials || 'ST',
    phone: account.phone || '',
    phoneKey: account.phoneKey || '',
    reg: account.reg || '',
    program: account.program || '',
    uni: account.uni || 'University of Astral',
    photo: account.photo || '',
  };
  writeJson(ACCOUNT_KEY, account);
  writeJson(PROFILE_KEY, state.profile);
  writeJson('fm_profile', { name: state.profile.name, phone: state.profile.phone, phoneKey: state.profile.phoneKey, photo: state.profile.photo });
  renderProfile();
}

function openExamAuthModal(initialMode = 'login') {
  const bg = $('ex-mbg');
  const mdl = $('ex-mdl');
  if (!bg || !mdl) return;

  let mode = initialMode;
  let photoData = state.profile?.photo || '';

  const renderAuth = () => {
    const isSignup = mode === 'signup';
    mdl.innerHTML = `
      <div class="card" style="max-width:420px;margin:auto;display:flex;flex-direction:column;gap:10px">
        <div class="btw">
          <div>
            <div class="ey">FORGE EXAM IDENTITY</div>
            <h3 style="margin:0">${isSignup ? 'Create Exam Account' : 'Sign In With Phone'}</h3>
          </div>
          <div class="row" style="gap:6px">
            <button type="button" class="btn bs ${!isSignup ? 'pri' : ''}" id="ex-authLoginTab">Log In</button>
            <button type="button" class="btn bs ${isSignup ? 'pri' : ''}" id="ex-authSignupTab">Sign Up</button>
          </div>
        </div>
        <div class="xs mut">Phone number is your permanent ID for grading and certificates.</div>
        <input id="ex-authPhone" type="tel" value="${esc(state.profile?.phone || '')}" placeholder="+254 7XX XXX XXX">
        ${isSignup ? `
          <input id="ex-authName" value="${esc(state.profile?.name && state.profile.name !== 'Student' ? state.profile.name : '')}" placeholder="Full Name (for Certificates)">
          <div class="g2">
            <input id="ex-authReg" value="${esc(state.profile?.reg || '')}" placeholder="Reg No">
            <input id="ex-authProg" value="${esc(state.profile?.program || '')}" placeholder="Program">
          </div>
          <label class="row" style="gap:10px;cursor:pointer;align-items:center">
            <img id="ex-authPrev" src="${esc(photoData)}" alt="" style="width:52px;height:52px;border-radius:999px;object-fit:cover;border:1px solid var(--ex-line,rgba(148,163,184,.35))">
            <span class="btn bs">Upload Photo</span>
            <input type="file" id="ex-authPhoto" accept="image/*" hidden>
          </label>
        ` : ''}
        <div id="ex-authErr" class="xs" style="color:var(--ex-red,#ef4444)"></div>
        <button type="button" class="btn pri full" id="ex-authGo">${isSignup ? 'Create Account' : 'Log In Direct'}</button>
      </div>
    `;
    $('ex-authLoginTab')?.addEventListener('click', () => { mode = 'login'; renderAuth(); });
    $('ex-authSignupTab')?.addEventListener('click', () => { mode = 'signup'; renderAuth(); });
    $('ex-authPhoto')?.addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      photoData = await compressPhotoFile(f);
      if ($('ex-authPrev')) $('ex-authPrev').src = photoData;
    });
    $('ex-authGo')?.addEventListener('click', async () => {
      const phone = ($('ex-authPhone')?.value || '').trim();
      const phoneKey = normalizePhoneKey(phone);
      const errEl = $('ex-authErr');
      if (phoneKey.length < 7) { if (errEl) errEl.textContent = 'Enter a valid phone number.'; return; }
      const sync = await waitForSync();
      if (!isSignup) {
        const remote = sync?.getExamAccountByPhone ? await sync.getExamAccountByPhone(phone).catch(() => null) : null;
        const local = readJson(ACCOUNTS_MAP_KEY, {})[phoneKey] || null;
        const acc = remote || local;
        if (!acc) { if (errEl) errEl.textContent = 'Account not found. Switch to Sign Up.'; return; }
        const map = readJson(ACCOUNTS_MAP_KEY, {}); map[phoneKey] = acc; writeJson(ACCOUNTS_MAP_KEY, map);
        hydrateAccount(acc);
        bg.hidden = true;
        showNotice(`Welcome back, ${acc.name}`);
        return;
      }
      const name = ($('ex-authName')?.value || '').trim();
      if (!name) { if (errEl) errEl.textContent = 'Enter your full name.'; return; }
      if (!photoData) { if (errEl) errEl.textContent = 'Upload a photo for grading and certificates.'; return; }
      const initials = name.split(/\s+/).map((p) => p[0]).join('').slice(0, 3).toUpperCase() || 'ST';
      const saved = sync?.saveExamAccount
        ? await sync.saveExamAccount({ phone, phoneKey, name, initials, photo: photoData, reg: ($('ex-authReg')?.value || '').trim(), program: ($('ex-authProg')?.value || '').trim(), uni: state.profile?.uni || 'University of Astral' })
        : { phone, phoneKey, name, initials, photo: photoData, reg: '', program: '', uni: 'University of Astral' };
      const map = readJson(ACCOUNTS_MAP_KEY, {}); map[phoneKey] = saved; writeJson(ACCOUNTS_MAP_KEY, map);
      hydrateAccount(saved);
      bg.hidden = true;
      showNotice(`Account created for ${saved.phone}`);
    });
  };
  renderAuth();
  bg.hidden = false;
}

export function runExamCountdown(label, onTick) {
  return new Promise((resolve) => {
    let left = 15;
    onTick?.(left, label);
    const timer = setInterval(() => {
      left -= 1;
      onTick?.(Math.max(left, 0), label);
      if (left <= 0) { clearInterval(timer); resolve(); }
    }, 1000);
  });
}

function triggerPreExamVibration(code) {
  try { navigator.vibrate?.([180, 90, 180, 90, 220]); } catch {}
  showNotice(`Exam ${code} starting in 5s`);
}

function startScheduleWatcher() {
  if (state.scheduleTimer) clearInterval(state.scheduleTimer);
  state.scheduleTimer = setInterval(() => {
    const now = Date.now();
    for (const lobby of Object.values(state.lobbies || {})) {
      const code = String(lobby?.code || '').toUpperCase();
      if (!code) continue;
      const isParticipant = Boolean(state.joinedCodes.has(code) || lobby?.hostUid === window.ForgeSync?.uid || lobby?.participants?.[window.ForgeSync?.uid]);
      if (!isParticipant) continue;
      const targetMs = Number(lobby.scheduledAtMs) || parseScheduleMs(lobby.date, lobby.time);
      if (!targetMs) continue;
      const remainingMs = targetMs - now;
      if (remainingMs <= 5500 && remainingMs > 0 && !state.vibratedCodes.has(code)) {
        state.vibratedCodes.add(code);
        triggerPreExamVibration(code);
      }
      if (remainingMs <= 0 && !state.launchedCodes.has(code)) {
        state.launchedCodes.add(code);
        state.activeLobby = lobby;
        if ($('examHub')) $('examHub').hidden = false;
        if ($('ex-exTopic')) $('ex-exTopic').value = lobby.topic || 'Scheduled Exam';
        ForgeExam.tab('hall');
        ForgeExam.hv('new');
        ForgeExam.launchExam(lobby.exam || null);
      }
    }
  }, 1000);
}

function ensureHallYearSemesterControls() {
  const host = $('ex-hp-new')?.querySelector('.card');
  if (!host || $('ex-exYear')) return;
  const row = document.createElement('div');
  row.className = 'g2';
  row.style.marginBottom = '10px';
  row.innerHTML = `
    <select id="ex-exYear"><option value="1">Year 1</option><option value="2">Year 2</option><option value="3">Year 3</option><option value="4">Year 4</option></select>
    <select id="ex-exSem"><option value="1">Semester 1</option><option value="2">Semester 2</option><option value="3">Semester 3</option></select>
  `;
  const btn = host.querySelector('button.btn.pri.full');
  host.insertBefore(row, btn || null);
}

function ensureTutorCameraIcon() {
  const lbl = document.querySelector('#ex-tutorScreen label.cam-btn');
  if (!lbl) return;
  const svg = lbl.querySelector('svg');
  if (svg) {
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '18');
    svg.setAttribute('height', '18');
    svg.style.display = 'block';
  }
}

function renderSavedMaterials() {
  const listEl = $('ex-fileList');
  if (!listEl) return;
  const docs = readJson(DOCS_KEY, []);
  if (!docs.length) {
    listEl.innerHTML = '';
    return;
  }
  listEl.innerHTML = docs.slice(0, 12).map((d) => `
    <div class="ex-file-row">
      <div>
        <div style="font-weight:700;font-size:13px">${esc(d.title)}</div>
        <div class="xs mut">Author: ${esc(d.author || 'Author unknown')}</div>
      </div>
      <div class="row" style="gap:6px">
        ${d.url ? `<a class="btn bs" href="${esc(d.url)}" target="_blank" rel="noopener">Download</a>` : ''}
        <button type="button" class="btn bs" onclick="ForgeExam.downloadMaterial('${esc(d.id)}','pdf')">PDF</button>
        <button type="button" class="btn bs" onclick="ForgeExam.downloadMaterial('${esc(d.id)}','docx')">DOCX</button>
      </div>
    </div>
  `).join('');
}

function applyTheme() {
  if ($('examHub')) $('examHub').dataset.examTheme = state.theme;
  try { localStorage.setItem(THEME_KEY, state.theme); } catch {}
}

function renderProfile() {
  const p = state.profile || {};
  if ($('ex-hUni')) $('ex-hUni').textContent = p.uni || 'University of Astral';
  if ($('ex-hAv')) {
    if (p.photo) $('ex-hAv').innerHTML = `<img src="${esc(p.photo)}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:999px">`;
    else $('ex-hAv').textContent = (p.initials || 'ST').slice(0, 3).toUpperCase();
  }
  if ($('ex-homeHi')) $('ex-homeHi').textContent = p.name || 'Student';
  if ($('ex-homeMeta')) $('ex-homeMeta').textContent = [p.phone, p.reg, p.program].filter(Boolean).join(' · ') || 'Set profile in Tools';
  if ($('ex-pN')) $('ex-pN').value = p.name || '';
  if ($('ex-pI')) $('ex-pI').value = p.initials || 'ST';
  if ($('ex-pR')) $('ex-pR').value = p.reg || '';
  if ($('ex-pPr')) $('ex-pPr').value = p.program || '';
  if ($('ex-pU')) $('ex-pU').value = p.uni || 'University of Astral';
}

function renderStats() {
  const pct = Math.min(100, Math.round((state.mastered.length / DEFAULT_TOPICS.length) * 100));
  if ($('ex-hPct')) $('ex-hPct').textContent = `${pct}%`;
  if ($('ex-hBar')) $('ex-hBar').style.width = `${pct}%`;
  if ($('ex-kCnt')) $('ex-kCnt').textContent = String(state.history.length);
  if ($('ex-kMu')) $('ex-kMu').textContent = String(Object.keys(state.lobbies || {}).length);
  if ($('ex-pkBdg')) $('ex-pkBdg').textContent = `${state.mastered.length} Mastered`;
  const scores = state.history.map((h) => h.scorePct).filter((n) => typeof n === 'number');
  if ($('ex-kAvg')) $('ex-kAvg').textContent = scores.length ? `${Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)}%` : '—';
  if ($('ex-kRet')) $('ex-kRet').textContent = state.history[0]?.topic || '—';
}

function collectUnifiedResults() {
  const multiResults = [];
  for (const lobby of Object.values(state.lobbies || {})) {
    for (const r of Object.values(lobby.results || {})) {
      multiResults.push({ ...r, mode: 'multi', lobbyCode: lobby.code });
    }
  }
  return [...state.history, ...multiResults].sort((a, b) => (b.submittedAt || 0) - (a.submittedAt || 0));
}

function renderResultsView() {
  const el = $('ex-hp-res');
  if (!el) return;
  const rows = collectUnifiedResults();
  if (!rows.length) { el.innerHTML = '<div class="card xs mut">No personal or multi-user exam results yet.</div>'; return; }
  el.innerHTML = rows.map((r, i) => `
    <div class="card">
      <div class="btw" style="gap:8px;flex-wrap:wrap">
        <div>
          <div style="font-weight:700">${esc(r.title || r.topic)} <span class="bdg sd">${esc((r.mode || 'personal').toUpperCase())}${r.lobbyCode ? ` · ${esc(r.lobbyCode)}` : ''}</span></div>
          <div class="xs mut">${esc(r.candidate?.name || state.profile?.name || 'Student')} · Phone: ${esc(r.candidate?.phone || state.profile?.phone || 'N/A')} · Year ${esc(r.year || '1')} Sem ${esc(r.semester || '1')}</div>
        </div>
        <div class="row" style="gap:8px">
          <strong>${r.awarded ?? 0}/${r.totalMarks ?? 100} (${r.scorePct ?? 0}%)</strong>
          <button type="button" class="btn bs pri" data-cert-idx="${i}">Certificate</button>
        </div>
      </div>
    </div>
  `).join('');
}

function openCertificateModal(record) {
  const bg = $('ex-mbg'), mdl = $('ex-mdl');
  if (!bg || !mdl) return;
  const cand = record.candidate || state.profile || {};
  mdl.innerHTML = `
    <div class="card" style="max-width:520px;margin:auto;text-align:center;display:flex;flex-direction:column;gap:10px">
      <div class="ey">UNIVERSITY OF ASTRAL · CERTIFICATE OF ACHIEVEMENT</div>
      ${cand.photo ? `<img src="${esc(cand.photo)}" alt="" style="width:78px;height:78px;border-radius:999px;object-fit:cover;margin:auto;border:2px solid #b45309">` : ''}
      <h2 style="margin:0">${esc(cand.name || 'Student')}</h2>
      <div class="xs mut">Identity Phone: ${esc(cand.phone || 'N/A')} ${cand.reg ? `· Reg: ${esc(cand.reg)}` : ''}</div>
      <div style="font-weight:700">${esc(record.title || record.topic)}</div>
      <div>Score: <strong>${record.awarded ?? 0} / ${record.totalMarks ?? 100} (${record.scorePct ?? 0}%)</strong></div>
      <div class="row" style="justify-content:center;gap:8px">
        <button type="button" class="btn pri" onclick="window.print()">Print Certificate</button>
        <button type="button" class="btn bs" onclick="$('ex-mbg').hidden=true">Close</button>
      </div>
    </div>
  `;
  bg.hidden = false;
}

function renderFlashcards() {
  const cards = state.flashcards.length ? state.flashcards : DEFAULT_FLASHCARDS;
  const cur = cards[((state.fcIndex % cards.length) + cards.length) % cards.length];
  if ($('ex-fcCnt')) $('ex-fcCnt').textContent = `${(state.fcIndex % cards.length) + 1} / ${cards.length}`;
  if ($('ex-fcBox')) $('ex-fcBox').textContent = state.fcFlipped ? cur.a : cur.q;
  if ($('ex-homeFc')) $('ex-homeFc').textContent = state.homeFcFlipped ? cur.a : cur.q;
}

function renderPomo() {
  const m = String(Math.floor(state.pomoSeconds / 60)).padStart(2, '0');
  const s = String(state.pomoSeconds % 60).padStart(2, '0');
  if ($('ex-pTime')) $('ex-pTime').textContent = `${m}:${s}`;
  if ($('ex-pLbl')) $('ex-pLbl').textContent = `${state.pomoPreset} min`;
  if ($('ex-pBtn')) $('ex-pBtn').textContent = state.pomoTimer ? 'Pause' : 'Start';
}

function renderGpa() {
  const tbl = $('ex-gpaTbl');
  if (!tbl) return;
  if (!state.gpa.length) { tbl.innerHTML = '<tr><td class="xs mut">No courses added yet.</td></tr>'; return; }
  let pts = 0, crs = 0;
  tbl.innerHTML = `<thead><tr><th>Code</th><th>Credits</th><th>Points</th><th></th></tr></thead><tbody>${state.gpa.map((g, i) => {
    pts += g.credits * g.grade; crs += g.credits;
    return `<tr><td>${esc(g.code)}</td><td>${g.credits}</td><td>${g.grade.toFixed(1)}</td><td><button type="button" class="btn bs" data-del-gpa="${i}">Remove</button></td></tr>`;
  }).join('')}</tbody>`;
  if ($('ex-gpaVal')) $('ex-gpaVal').textContent = `CGPA: ${crs ? (pts / crs).toFixed(2) : '—'}`;
}

function renderPlan() {
  const el = $('ex-plList');
  if (!el) return;
  el.innerHTML = state.plan.length ? state.plan.map((item, i) => `<div class="btw xs" style="padding:6px 0"><span><strong>${esc(item.day)}</strong> [${esc(item.priority)}] ${esc(item.task)}</span><button type="button" class="btn bs" data-del-plan="${i}">Done</button></div>`).join('') : '<div class="xs mut">No study tasks yet.</div>';
}

function renderBookmarks() {
  const el = $('ex-bmList');
  if (!el) return;
  el.innerHTML = state.bookmarks.length ? state.bookmarks.map((b, i) => `<div class="btw xs" style="padding:6px 0"><span>${esc(b)}</span><button type="button" class="btn bs" data-del-bm="${i}">Remove</button></div>`).join('') : '<div class="xs mut">No saved notes yet.</div>';
}

function renderPacks(filterFaculty = 'All', query = '') {
  const flts = $('ex-pkFlts'), list = $('ex-pkList'), sug = $('ex-pkSug');
  if (!list) return;
  const faculties = ['All', ...new Set(DEFAULT_TOPICS.map((t) => t.faculty))];
  if (flts) flts.innerHTML = faculties.map((f) => `<button type="button" class="btn bs ${f === filterFaculty ? 'pri' : ''}" data-pk-faculty="${esc(f)}">${esc(f)}</button>`).join('');

  const q = String(query || '').trim().toLowerCase();
  const baseTopics = DEFAULT_TOPICS.map((t) => t.topic);
  const aiSuggestions = q
    ? [
      ...baseTopics.filter((t) => t.toLowerCase().includes(q)),
      `${query} — Proofs & Foundations`,
      `${query} — Applied Problem Solving`,
      `${query} — Past Exam Synthesis`,
    ].slice(0, 6)
    : baseTopics.slice(0, 5);

  if (sug) {
    sug.hidden = false;
    sug.innerHTML = aiSuggestions.map((s) => `<button type="button" class="sug-item" data-pick-topic="${esc(s)}">${esc(s)}</button>`).join('');
  }

  const rows = DEFAULT_TOPICS.filter((item) => (filterFaculty === 'All' || item.faculty === filterFaculty) && (!q || item.topic.toLowerCase().includes(q) || q.includes(item.topic.toLowerCase())));
  const displayRows = rows.length ? rows : (q ? [{ topic: query.trim(), faculty: 'Suggested' }] : DEFAULT_TOPICS);

  list.innerHTML = displayRows.map((item) => {
    const isMastered = state.mastered.includes(item.topic);
    return `<div class="card" style="margin-bottom:8px"><div class="btw" style="gap:8px;flex-wrap:wrap"><div><div style="font-weight:700">${esc(item.topic)}</div><div class="xs mut">${esc(item.faculty)}</div></div><div class="row" style="gap:6px;flex-wrap:wrap"><button type="button" class="btn bs pri" data-start-topic="${esc(item.topic)}">Start Exam</button><button type="button" class="btn bs" data-study-topic="${esc(item.topic)}">Study</button><button type="button" class="btn bs" data-master-topic="${esc(item.topic)}">${isMastered ? 'Mastered' : 'Mark as Mastered'}</button></div></div></div>`;
  }).join('');
}

function renderLobbies() {
  const entries = Object.values(state.lobbies || {}).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const html = !entries.length ? '<div class="card xs mut">No scheduled exams.</div>' : entries.map((l) => {
    const names = Object.values(l.participants || {}).map((p) => p.name).filter(Boolean).join(', ') || l.hostName || 'Host';
    return `<div class="card" style="margin-bottom:8px"><div class="btw" style="gap:8px;flex-wrap:wrap"><div><div style="font-weight:700">${esc(l.topic || 'Exam')} — <span>${esc(l.code || '')}</span></div><div class="xs mut">${esc(l.date || '')} ${esc(l.time || '')} · ${esc(names)}</div></div><button type="button" class="btn bs pri" data-join-code="${esc(l.code || '')}">Join Lobby</button></div></div>`;
  }).join('');
  if ($('ex-pubList')) $('ex-pubList').innerHTML = html;
  if ($('ex-mp-lob')) $('ex-mp-lob').innerHTML = html;
  renderStats();
}

async function initLobbySync() {
  const sync = await waitForSync();
  if (!sync?.watchLobbies) { showNotice('Realtime Database not configured'); renderLobbies(); return; }
  state.unsubscribeLobbies?.();
  state.unsubscribeLobbies = sync.watchLobbies((lobbies) => {
    state.lobbies = lobbies || {};
    renderLobbies();
    if (state.hallView === 'res') renderResultsView();
  });
  startScheduleWatcher();
}

function appendTutorBubble(role, text) {
  const wrap = $('ex-tWrap');
  if (!wrap) return null;
  const div = document.createElement('div');
  div.className = `tmsg ${role}`;
  div.innerHTML = formatMathHtml(text);
  wrap.appendChild(div);
  window.MathJax?.typesetPromise?.([div]).catch(() => {});
  const body = document.querySelector('#ex-tutorScreen .tbody');
  if (body) body.scrollTop = body.scrollHeight;
  return div;
}

function parseWrittenExam(rawText, fallbackTitle) {
  const cleaned = String(rawText || '').replace(/```json|```/gi, '').trim();
  const match = cleaned.match(/\{[\s\S]*\}/);
  let parsed = null;
  if (match) { try { parsed = JSON.parse(match[0]); } catch {} }
  const qs = (Array.isArray(parsed?.questions) ? parsed.questions : [])
    .filter((q) => String(q?.type || '').toLowerCase() !== 'mcq')
    .map((q, i) => ({
      id: q.id || `q${i + 1}`,
      type: String(q.type || 'analytical').toLowerCase(),
      marks: Number(q.marks) || 20,
      prompt: String(q.prompt || '').trim(),
      rubric: String(q.rubric || 'Full working, proof rigor, and conclusion required.').trim(),
      modelAnswer: String(q.modelAnswer || '').trim(),
    }))
    .filter((q) => q.prompt);
  return { title: String(parsed?.title || fallbackTitle || 'Written Exam').trim(), questions: qs };
}

function gradeWrittenExam(exam, answers) {
  const qs = exam.questions || [];
  let awarded = 0, totalMarks = 0;
  const breakdown = qs.map((q, i) => {
    const maxMarks = Number(q.marks) || 20;
    totalMarks += maxMarks;
    const ans = String(answers[i] || '').trim();
    const words = ans.split(/\s+/).filter(Boolean).length;
    const hasRigor = /(proof|therefore|since|implies|derive|matrix|theorem|lemma|limit)/i.test(ans);
    const ratio = words >= 35 && hasRigor ? 0.92 : (words >= 18 ? 0.72 : (words >= 6 ? 0.45 : 0));
    const marks = Math.round(maxMarks * ratio);
    awarded += marks;
    return { qid: q.id, marks, maxMarks, rubric: q.rubric, modelAnswer: q.modelAnswer, answer: ans };
  });
  return { awarded, totalMarks, scorePct: totalMarks ? Math.round((awarded / totalMarks) * 100) : 0, breakdown };
}

function renderExamPaper(paperEl, exam) {
  if (!paperEl) return;
  const qs = exam.questions || [];
  paperEl.innerHTML = `
    <div class="card"><h3>${esc(exam.title)}</h3><div class="xs mut">Written Examination · Year ${esc(exam.year || '1')} · Semester ${esc(exam.semester || '1')}</div></div>
    ${qs.map((q, i) => `
      <div class="card">
        <div class="xs mut">Q${i + 1} · ${esc(q.type.toUpperCase())} · ${q.marks} Marks</div>
        <div style="margin:6px 0">${formatMathHtml(q.prompt)}</div>
        <div class="xs mut" style="margin-bottom:6px">Marking Scheme: ${esc(q.rubric)}</div>
        <textarea class="ex-ans" rows="4" placeholder="Write complete derivation or proof..."></textarea>
      </div>
    `).join('')}
    <button type="button" class="btn pri full" onclick="ForgeExam.submitExam()">Submit Exam &amp; Grade</button>
  `;
  window.MathJax?.typesetPromise?.([paperEl]).catch(() => {});
}

function bindEvents() {
  const hub = $('examHub');
  if (!hub || state.eventsBound) return;
  state.eventsBound = true;

  $('ex-muCreate')?.addEventListener('click', () => ForgeExam.publishMulti());

  const dz = $('ex-dropZone');
  const fi = $('ex-fileInput');
  dz?.addEventListener('click', () => fi?.click());
  dz?.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fi?.click(); } });
  dz?.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('is-over'); });
  dz?.addEventListener('dragleave', () => dz.classList.remove('is-over'));
  dz?.addEventListener('drop', (e) => {
    e.preventDefault();
    dz.classList.remove('is-over');
    if (e.dataTransfer?.files?.length) ForgeExam.handleExamFiles(e.dataTransfer.files);
  });
  fi?.addEventListener('change', (e) => {
    if (e.target.files?.length) ForgeExam.handleExamFiles(e.target.files);
    e.target.value = '';
  });

  hub.addEventListener('click', (e) => {
    const target = e.target.closest('button, [data-join-code], [data-start-topic], [data-study-topic], [data-master-topic], [data-pk-faculty], [data-pick-topic], [data-cert-idx], [data-del-gpa], [data-del-plan], [data-del-bm]');
    if (!target || !hub.contains(target)) return;
    if (target.dataset.joinCode) return void ForgeExam.joinByCode(target.dataset.joinCode);
    if (target.dataset.pickTopic) {
      if ($('ex-pkQ')) $('ex-pkQ').value = target.dataset.pickTopic;
      renderPacks('All', target.dataset.pickTopic);
      return;
    }
    if (target.dataset.certIdx != null) {
      const row = collectUnifiedResults()[Number(target.dataset.certIdx)];
      if (row) openCertificateModal(row);
      return;
    }
    if (target.dataset.startTopic) {
      if ($('ex-exTopic')) $('ex-exTopic').value = target.dataset.startTopic;
      ForgeExam.tab('hall'); ForgeExam.hv('new'); ForgeExam.launchExam();
      return;
    }
    if (target.dataset.studyTopic) return void ForgeExam.openTutor(`Teach me ${target.dataset.studyTopic} with proofs and examples.`);
    if (target.dataset.masterTopic) {
      const t = target.dataset.masterTopic;
      if (!state.mastered.includes(t)) { state.mastered.push(t); writeJson(MASTERED_KEY, state.mastered); syncCloud(); }
      renderPacks('All', $('ex-pkQ')?.value || ''); renderStats(); showNotice(`Marked ${t} as mastered`);
      return;
    }
    if (target.dataset.pkFaculty) return void renderPacks(target.dataset.pkFaculty, $('ex-pkQ')?.value || '');
    if (target.dataset.delGpa != null) { state.gpa.splice(Number(target.dataset.delGpa), 1); writeJson(GPA_KEY, state.gpa); renderGpa(); return; }
    if (target.dataset.delPlan != null) { state.plan.splice(Number(target.dataset.delPlan), 1); writeJson(PLAN_KEY, state.plan); renderPlan(); return; }
    if (target.dataset.delBm != null) { state.bookmarks.splice(Number(target.dataset.delBm), 1); writeJson(BM_KEY, state.bookmarks); renderBookmarks(); }
  });

  $('ex-pkQ')?.addEventListener('input', (e) => renderPacks('All', e.target.value));
  $('ex-tIn')?.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ForgeExam.sendTutor(); } });
}

const ForgeExam = {
  open() {
    const hub = $('examHub');
    if (!hub) return;
    hub.hidden = false;
    ensureHallYearSemesterControls();
    ensureTutorCameraIcon();
    applyTheme();
    renderProfile();
    renderFlashcards();
    renderPomo();
    renderGpa();
    renderPlan();
    renderBookmarks();
    renderPacks();
    renderStats();
    bindEvents();
    renderSavedMaterials();
    this.tab(state.tab || 'home');
    initLobbySync();
    if (!state.account?.phoneKey) openExamAuthModal('signup');
  },
  openAuth(mode = 'login') { openExamAuthModal(mode); },
  createLobby() { return this.publishMulti(); },
  close() { if ($('examHub')) $('examHub').hidden = true; },
  toggleTheme() { state.theme = state.theme === 'parchment' ? 'slate' : 'parchment'; applyTheme(); },
  tab(name) {
    state.tab = name || 'home';
    const views = { home: 'ex-v-home', hall: 'ex-v-hall', multi: 'ex-v-multi', packs: 'ex-v-packs', tools: 'ex-v-tools' };
    Object.entries(views).forEach(([k, id]) => { if ($(id)) $(id).hidden = k !== state.tab; });
    document.querySelectorAll('#ex-bnav button[data-t]').forEach((b) => b.classList.toggle('on', b.dataset.t === state.tab));
    if (state.tab === 'home') renderSavedMaterials();
    if (state.tab === 'multi') renderLobbies();
    if (state.tab === 'packs') renderPacks('All', $('ex-pkQ')?.value || '');
  },
  hv(view) {
    state.hallView = view || 'new';
    ['new', 'paper', 'res'].forEach((k) => {
      if ($(`ex-hp-${k}`)) $(`ex-hp-${k}`).hidden = k !== state.hallView;
      $(`ex-hs-${k}`)?.classList.toggle('on', k === state.hallView);
    });
    if (state.hallView === 'res') renderResultsView();
  },
  mv(view) {
    state.multiView = view || 'pub';
    if ($('ex-mp-pub')) $('ex-mp-pub').hidden = state.multiView !== 'pub';
    if ($('ex-mp-lob')) $('ex-mp-lob').hidden = state.multiView !== 'lob';
    $('ex-ms-pub')?.classList.toggle('on', state.multiView === 'pub');
    $('ex-ms-lob')?.classList.toggle('on', state.multiView === 'lob');
    renderLobbies();
  },
  tv(view) {
    state.toolsView = view || 'fc';
    ['fc', 'gpa', 'plan', 'prof'].forEach((k) => { if ($(`ex-tp-${k}`)) $(`ex-tp-${k}`).hidden = k !== state.toolsView; });
    document.querySelectorAll('#ex-tSeg button[data-tv]').forEach((b) => b.classList.toggle('on', b.dataset.tv === state.toolsView));
  },
  openTutor(seed = '') {
    ensureTutorCameraIcon();
    if ($('ex-tutorScreen')) $('ex-tutorScreen').hidden = false;
    if (seed && $('ex-tIn')) { $('ex-tIn').value = seed; this.sendTutor(); }
  },
  closeTutor() { if ($('ex-tutorScreen')) $('ex-tutorScreen').hidden = true; },
  async sendTutor() {
    const inp = $('ex-tIn');
    const prompt = (inp?.value || '').trim();
    if (!prompt && !state.tutorPhoto) return;
    if (inp) inp.value = '';
    const text = prompt || 'Analyze this study photo.';
    appendTutorBubble('user', text);
    const pending = appendTutorBubble('bot', 'Thinking...');
    const images = state.tutorPhoto ? [state.tutorPhoto] : [];
    state.tutorPhoto = null;
    try {
      const res = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: `You are Forge AI, built by Astral Technologies. ${text}`, history: state.tutorHistory.slice(-6), images, mode: 'fast', preferGroq: true }),
      });
      const reader = res.body?.getReader();
      const dec = new TextDecoder();
      let buf = '', full = '';
      if (reader) {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          const lines = buf.split('\n'); buf = lines.pop() || '';
          for (const line of lines) {
            if (!line.startsWith('data: ')) continue;
            const raw = line.slice(6).trim();
            if (!raw || raw === '[DONE]') continue;
            try { const ev = JSON.parse(raw); if (ev.delta) { full += ev.delta; if (pending) pending.innerHTML = formatMathHtml(full); } } catch {}
          }
        }
      }
      if (!full.trim()) {
        const res2 = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: text, mode: 'fast', preferGroq: true }) });
        const d2 = await res2.json();
        full = d2?.text || d2?.reply || '';
      }
      if (pending) { pending.innerHTML = formatMathHtml(full); window.MathJax?.typesetPromise?.([pending]).catch(() => {}); }
      state.tutorHistory.push({ role: 'user', text }, { role: 'assistant', text: full });
    } catch (err) {
      if (pending) pending.textContent = `Error: ${err?.message || 'Tutor failed'}`;
    }
  },
  snapTutorPhoto(input) {
    const f = input?.files?.[0]; if (!f) return;
    compressPhotoFile(f, 1024).then((dataUrl) => { state.tutorPhoto = { mimeType: 'image/jpeg', data: dataUrl.split(',')[1] || '' }; showNotice('Photo attached'); });
  },
  clrTutor() { state.tutorHistory = []; if ($('ex-tWrap')) $('ex-tWrap').innerHTML = ''; },
  expTutor() {
    const blob = new Blob([state.tutorHistory.map((m) => `${m.role}: ${m.text}`).join('\n\n')], { type: 'text/plain' });
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'mr-forge.txt'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  },
  scrollLatest() { const b = document.querySelector('#ex-tutorScreen .tbody'); if (b) b.scrollTop = b.scrollHeight; },
  async handleExamFiles(fileList) {
    const slot = $('ex-ringSlot');
    const docs = readJson(DOCS_KEY, []);

    for (const file of fileList) {
      if (slot) { slot.hidden = false; slot.innerHTML = ringSvg(0, `Uploading ${file.name}`); }
      let url = '';
      try {
        const up = await window.ForgeSync?.uploadCloudinaryFile?.(file, 'forge-astral/exam-materials', (pct) => {
          if (slot) slot.innerHTML = ringSvg(pct, `Uploading ${file.name}`);
        });
        url = up?.url || '';
      } catch (err) {
        showNotice(err?.message || 'Upload failed');
      }

      const textExcerpt = (!/^video\//i.test(file.type) && file.size < 2e6)
        ? (await file.text().catch(() => '')).slice(0, 12000)
        : '';

      let meta = { title: file.name.replace(/\.[^.]+$/, ''), author: 'Author unknown', summary: '', examples: [], practiceQuestions: [], notes: [] };
      try {
        const r = await fetch('/api/doc/scan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fileName: file.name, mimeType: file.type || 'application/octet-stream', textExcerpt }),
        });
        if (r.ok) meta = await r.json();
      } catch {}

      docs.unshift({
        id: `doc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        title: meta.title || file.name,
        author: meta.author || 'Author unknown',
        summary: meta.summary || '',
        examples: meta.examples || [],
        practiceQuestions: meta.practiceQuestions || [],
        notes: meta.notes || [],
        mimeType: file.type || 'application/octet-stream',
        url,
        uploadedAt: Date.now(),
      });
    }

    writeJson(DOCS_KEY, docs.slice(0, 30));
    if (slot) slot.hidden = true;
    syncCloud();
    renderSavedMaterials();
  },
  async downloadMaterial(docId, format) {
    const docs = readJson(DOCS_KEY, []);
    const item = docs.find((d) => d.id === docId);
    if (!item) return;
    const slot = $('ex-ringSlot');
    if (slot) { slot.hidden = false; slot.innerHTML = ringSvg(45, `Preparing ${format.toUpperCase()}`); }
    try {
      const res = await fetch('/api/export/doc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          format,
          title: item.title,
          author: item.author || 'Author unknown',
          content: [item.summary, ...(item.notes || [])].filter(Boolean).join('\n\n'),
        }),
      });
      const blob = await res.blob();
      if (slot) slot.innerHTML = ringSvg(100, 'Done');
      const ext = format === 'pdf' ? 'pdf' : 'rtf';
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(item.title || 'material').replace(/[^a-z0-9]+/gi, '_').toLowerCase()}.${ext}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } finally {
      setTimeout(() => { if (slot) slot.hidden = true; }, 1200);
    }
  },
  async publishMulti() {
    const hostName = ($('ex-muName')?.value || state.profile?.name || 'Student').trim();
    const topic = ($('ex-muTopic')?.value || '').trim();
    const date = ($('ex-muDate')?.value || '').trim();
    const time = ($('ex-muTime')?.value || '10:00').trim();
    if (!topic) return showNotice('Enter an exam topic');
    const sync = await waitForSync();
    if (!sync?.ready) return showNotice('Realtime Database not configured');

    const docs = readJson(DOCS_KEY, []).slice(0, 4);
    const res = await fetch('/api/exam/generate', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic, subject: 'Multi-User Exam', year: '1', semester: '1', count: 6, documents: docs }),
    });
    const d = await res.json().catch(() => ({}));
    const exam = parseWrittenExam(d?.examRaw || d?.text || '', `${topic} Exam`);
    const code = makeLobbyCode();
    const lobby = {
      code, hostName, topic, date, time,
      scheduledAtMs: parseScheduleMs(date, time),
      status: 'waiting', exam,
      participants: { [sync.uid]: { name: hostName, status: 'READY', joinedAt: Date.now() } },
    };
    await sync.publishLobby(lobby);
    state.activeLobby = lobby;
    state.joinedCodes.add(code);
    writeJson('astral_joined_codes', [...state.joinedCodes]);
    if ($('ex-joinCode')) $('ex-joinCode').value = code;
    showNotice(`Published lobby ${code}`);
    startScheduleWatcher();
  },
  async joinByCode(overrideCode = '') {
    const code = String(overrideCode || $('ex-joinCode')?.value || '').trim().toUpperCase();
    const name = ($('ex-joinName')?.value || state.profile?.name || 'Student').trim();
    if (!code) return showNotice('Enter a 6-character code');
    const sync = await waitForSync();
    if (!sync?.ready) return showNotice('Realtime Database not configured');
    const lobby = await sync.joinLobby(code, name);
    if (!lobby) return showNotice('Code not found.');
    state.activeLobby = lobby;
    state.joinedCodes.add(code);
    writeJson('astral_joined_codes', [...state.joinedCodes]);
    this.mv('lob');
    showNotice(`Joined ${code}`);
    startScheduleWatcher();
  },
  async launchExam(presetExam = null) {
    const topic = ($('ex-exTopic')?.value || state.activeLobby?.topic || '').trim();
    const year = $('ex-exYear')?.value || '1';
    const semester = $('ex-exSem')?.value || '1';
    if (!topic && !presetExam) return showNotice('Type a topic first');
    this.hv('paper');
    const paperEl = $('ex-hp-paper');
    if (paperEl) paperEl.innerHTML = `<div class="card" id="ex-cdCard">${ringSvg(0, 'Generating exam')}</div>`;

    let pct = 0;
    const ringIv = setInterval(() => {
      pct = Math.min(95, pct + 7);
      if ($('ex-cdCard')) $('ex-cdCard').innerHTML = ringSvg(pct, 'Generating exam');
    }, 900);

    try {
      let exam = presetExam;
      if (!exam?.questions?.length) {
        const docs = readJson(DOCS_KEY, []).slice(0, 4);
        const res = await fetch('/api/exam/generate', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ topic, subject: 'University Exam', year, semester, count: 6, documents: docs }),
        });
        const d = await res.json().catch(() => ({}));
        exam = parseWrittenExam(d?.examRaw || d?.text || '', `${topic} Exam`);
      }
      clearInterval(ringIv);
      if ($('ex-cdCard')) $('ex-cdCard').innerHTML = ringSvg(100, 'Ready');
      state.activeExam = { topic, year, semester, ...exam };
      renderExamPaper(paperEl, state.activeExam);
    } catch (err) {
      clearInterval(ringIv);
      if (paperEl) paperEl.innerHTML = `<div class="card">Error: ${esc(err?.message || 'Generation failed')}</div>`;
    }
  },
  async submitExam() {
    if (!state.activeExam) return;
    const answers = [...document.querySelectorAll('#ex-hp-paper .ex-ans')].map((el) => el.value || '');
    const graded = gradeWrittenExam(state.activeExam, answers);
    const record = {
      id: `ex_${Date.now().toString(36)}`,
      mode: state.activeLobby?.code ? 'multi' : 'personal',
      lobbyCode: state.activeLobby?.code || '',
      topic: state.activeExam.topic,
      year: state.activeExam.year || '1',
      semester: state.activeExam.semester || '1',
      title: state.activeExam.title,
      candidate: { name: state.profile?.name, phone: state.profile?.phone, photo: state.profile?.photo, reg: state.profile?.reg },
      awarded: graded.awarded,
      totalMarks: graded.totalMarks,
      scorePct: graded.scorePct,
      breakdown: graded.breakdown,
      submittedAt: Date.now(),
    };
    state.history.unshift(record);
    writeJson(HISTORY_KEY, state.history.slice(0, 50));
    if (record.lobbyCode) window.ForgeSync?.submitLobbyResult?.(record.lobbyCode, record).catch(() => {});
    syncCloud();
    renderStats();
    this.hv('res');
    showNotice(`Graded: ${record.awarded}/${record.totalMarks} (${record.scorePct}%)`);
  },
  flipHomeFc() { state.homeFcFlipped = !state.homeFcFlipped; renderFlashcards(); },
  flipFc() { state.fcFlipped = !state.fcFlipped; renderFlashcards(); },
  rateFc() { state.fcIndex += 1; state.fcFlipped = false; renderFlashcards(); },
  addFc() {
    const q = ($('ex-fcQ')?.value || '').trim(), a = ($('ex-fcA')?.value || '').trim();
    if (!q || !a) return;
    state.flashcards.push({ q, a }); writeJson(FC_KEY, state.flashcards); renderFlashcards();
  },
  pSet(m) { clearInterval(state.pomoTimer); state.pomoTimer = null; state.pomoPreset = m; state.pomoSeconds = m * 60; renderPomo(); },
  pToggle() {
    if (state.pomoTimer) { clearInterval(state.pomoTimer); state.pomoTimer = null; renderPomo(); return; }
    state.pomoTimer = setInterval(() => {
      state.pomoSeconds -= 1;
      if (state.pomoSeconds <= 0) { clearInterval(state.pomoTimer); state.pomoTimer = null; state.pomoSeconds = state.pomoPreset * 60; showNotice('Pomodoro complete'); }
      renderPomo();
    }, 1000);
    renderPomo();
  },
  addGpa() {
    const code = ($('ex-gC')?.value || '').trim().toUpperCase();
    const credits = Math.max(1, Number($('ex-gCr')?.value) || 3);
    const grade = Number($('ex-gG')?.value) || 0;
    if (!code) return;
    state.gpa.push({ code, credits, grade }); writeJson(GPA_KEY, state.gpa); renderGpa();
  },
  addPlan() {
    const day = $('ex-plD')?.value || 'Mon', priority = $('ex-plP')?.value || 'Normal', task = ($('ex-plT')?.value || '').trim();
    if (!task) return;
    state.plan.push({ day, priority, task }); writeJson(PLAN_KEY, state.plan); renderPlan();
  },
  saveProf() {
    hydrateAccount({
      ...state.account,
      name: ($('ex-pN')?.value || 'Student').trim(),
      initials: ($('ex-pI')?.value || 'ST').trim().toUpperCase().slice(0, 3),
      reg: ($('ex-pR')?.value || '').trim(),
      program: ($('ex-pPr')?.value || '').trim(),
      uni: ($('ex-pU')?.value || 'University of Astral').trim(),
    });
    showNotice('Profile saved');
  },
  addBookmark() { const note = prompt('Enter study note:'); if (!note?.trim()) return; state.bookmarks.unshift(note.trim()); writeJson(BM_KEY, state.bookmarks); renderBookmarks(); },
  exportBackup() {
    const blob = new Blob([JSON.stringify({ profile: state.profile, history: state.history, mastered: state.mastered }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'forge-exam-backup.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  },
  resetAll() {
    [HISTORY_KEY, MASTERED_KEY, ACCOUNT_KEY, FC_KEY, GPA_KEY, PLAN_KEY, BM_KEY].forEach((k) => localStorage.removeItem(k));
    state.history = []; state.mastered = []; state.account = null;
    renderStats(); openExamAuthModal('login');
  },
};

window.ForgeExam = ForgeExam;
