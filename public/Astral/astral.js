const HISTORY_KEY = 'astral_history';
const MASTERED_KEY = 'astral_mastered';
const PROFILE_KEY = 'astral_profile';
const ACCOUNT_KEY = 'astral_active_account';
const ACCOUNTS_MAP_KEY = 'astral_accounts_by_phone';
const DOCS_KEY = 'fm_docs';
const ARCHIVE_KEY = 'astral_exam_archive';
const PLAN_KEY = 'astral_plan';
const THEME_KEY = 'astral_theme';

const SRC_PAGODA_SVG = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2v2"/><path d="M5 7h14l-2-3H7L5 7Z"/><path d="M3 11h18l-2.5-4h-13L3 11Z"/><path d="M6 11v9"/><path d="M18 11v9"/><path d="M11 11v9"/><path d="M13 11v9"/><path d="M2 20h20"/></svg>`;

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
  const r = 20;
  const circ = 2 * Math.PI * r;
  const offset = circ - (p / 100) * circ;
  return `
    <div style="display:flex;align-items:center;gap:10px">
      <svg class="ex-ring" width="52" height="52" viewBox="0 0 52 52">
        <circle class="track" cx="26" cy="26" r="${r}" stroke-width="5"/>
        <circle class="fill" cx="26" cy="26" r="${r}" stroke-width="5"
          stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"/>
        <text x="26" y="30" text-anchor="middle" fill="currentColor" font-size="11" font-weight="800">${p}%</text>
      </svg>
      <span>${esc(label)}</span>
    </div>
  `;
}

function formatMathHtml(raw) {
  let text = String(raw || '')
    .replace(/```(?:json|latex|math)?\s*([\s\S]*?)```/gi, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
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
  theme: localStorage.getItem(THEME_KEY) || 'parchment',
  account: readJson(ACCOUNT_KEY, null),
  history: readJson(HISTORY_KEY, []),
  archive: readJson(ARCHIVE_KEY, []),
  mastered: readJson(MASTERED_KEY, []),
  profile: readJson(PROFILE_KEY, { name: 'Student', initials: 'ST', phone: '', phoneKey: '', reg: '', program: '', uni: 'University of Astral', photo: '' }),
  lobbies: {},
  joinedCodes: new Set(readJson('astral_joined_codes', [])),
  activeLobby: null,
  activeExam: null,
  activeMultiExam: null,
  examAnswers: {},
  multiAnswers: {},
  examPage: 0,
  multiPage: 0,
  ruledCtx: null,
  examTimer: null,
  examSecondsLeft: 0,
  multiTimer: null,
  multiSecondsLeft: 0,
  tutorHistory: [],
  tutorPhoto: null,
  unsubscribeLobbies: null,
  eventsBound: false,
  lockBound: false,
};

function $(id) { return document.getElementById(id); }

function showNotice(msg) {
  if (typeof window.tt === 'function') window.tt(msg);
  const el = $('ex-toast');
  if (!el) return;
  el.textContent = String(msg || '');
  el.hidden = false;
  clearTimeout(el._timer);
  el._timer = setTimeout(() => { el.hidden = true; }, 2400);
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
  const bg = $('ex-mbg'), mdl = $('ex-mdl');
  if (!bg || !mdl) return;
  let mode = initialMode;
  let photoData = state.profile?.photo || '';

  const renderAuth = () => {
    const isSignup = mode === 'signup';
    mdl.innerHTML = `
      <div class="ex-card ex-stack">
        <div class="ex-btw">
          <strong>${isSignup ? 'Create Account' : 'Sign In'}</strong>
          <div class="ex-row-gap">
            <button type="button" class="ex-btn ex-btn-sm ${!isSignup ? 'ex-btn-gold' : 'ex-btn-ghost'}" id="ex-authLoginTab">Log In</button>
            <button type="button" class="ex-btn ex-btn-sm ${isSignup ? 'ex-btn-gold' : 'ex-btn-ghost'}" id="ex-authSignupTab">Sign Up</button>
          </div>
        </div>
        <input id="ex-authPhone" type="tel" value="${esc(state.profile?.phone || '')}" placeholder="Phone number">
        ${isSignup ? `
          <input id="ex-authName" value="${esc(state.profile?.name && state.profile.name !== 'Student' ? state.profile.name : '')}" placeholder="Full Name">
          <div class="ex-g2">
            <input id="ex-authReg" value="${esc(state.profile?.reg || '')}" placeholder="Reg No">
            <input id="ex-authProg" value="${esc(state.profile?.program || '')}" placeholder="Program">
          </div>
          <label class="ex-row-gap" style="cursor:pointer">
            <img id="ex-authPrev" src="${esc(photoData)}" alt="" style="width:48px;height:48px;border-radius:999px;object-fit:cover;border:1px solid var(--ex-line)">
            <span class="ex-btn ex-btn-ghost ex-btn-sm">Photo</span>
            <input type="file" id="ex-authPhoto" accept="image/*" hidden>
          </label>
        ` : ''}
        <div id="ex-authErr" class="ex-muted" style="color:var(--ex-danger)"></div>
        <button type="button" class="ex-btn ex-btn-rust ex-full" id="ex-authGo">${isSignup ? 'Create Account' : 'Log In'}</button>
      </div>
    `;
    $('ex-authLoginTab')?.addEventListener('click', () => { mode = 'login'; renderAuth(); });
    $('ex-authSignupTab')?.addEventListener('click', () => { mode = 'signup'; renderAuth(); });
    $('ex-authPhoto')?.addEventListener('change', async (e) => {
      const f = e.target.files?.[0]; if (!f) return;
      photoData = await compressPhotoFile(f);
      if ($('ex-authPrev')) $('ex-authPrev').src = photoData;
    });
    $('ex-authGo')?.addEventListener('click', async () => {
      const phone = ($('ex-authPhone')?.value || '').trim();
      const phoneKey = normalizePhoneKey(phone);
      const errEl = $('ex-authErr');
      if (phoneKey.length < 7) { if (errEl) errEl.textContent = 'Invalid phone'; return; }
      const sync = await waitForSync();
      if (!isSignup) {
        const remote = sync?.getExamAccountByPhone ? await sync.getExamAccountByPhone(phone).catch(() => null) : null;
        const acc = remote || readJson(ACCOUNTS_MAP_KEY, {})[phoneKey] || null;
        if (!acc) { if (errEl) errEl.textContent = 'Not found'; return; }
        const map = readJson(ACCOUNTS_MAP_KEY, {}); map[phoneKey] = acc; writeJson(ACCOUNTS_MAP_KEY, map);
        hydrateAccount(acc); bg.hidden = true; ForgeExam.tab('home'); ForgeExam.open(); return;
      }
      const name = ($('ex-authName')?.value || '').trim();
      if (!name) { if (errEl) errEl.textContent = 'Name required'; return; }
      if (!photoData) { if (errEl) errEl.textContent = 'Photo required'; return; }
      const initials = name.split(/\s+/).map((p) => p[0]).join('').slice(0, 3).toUpperCase() || 'ST';
      const saved = sync?.saveExamAccount
        ? await sync.saveExamAccount({ phone, phoneKey, name, initials, photo: photoData, reg: ($('ex-authReg')?.value || '').trim(), program: ($('ex-authProg')?.value || '').trim(), uni: state.profile?.uni || 'University of Astral' })
        : { phone, phoneKey, name, initials, photo: photoData, reg: ($('ex-authReg')?.value || '').trim(), program: ($('ex-authProg')?.value || '').trim(), uni: 'University of Astral' };
      const map = readJson(ACCOUNTS_MAP_KEY, {}); map[phoneKey] = saved; writeJson(ACCOUNTS_MAP_KEY, map);
      hydrateAccount(saved);
      bg.hidden = true;
      ForgeExam.tab('home');
      ForgeExam.open();
    });
  };
  renderAuth();
  bg.hidden = false;
}

function bindMainHallLockdown() {
  if (state.lockBound) return;
  state.lockBound = true;
  const block = (e) => {
    if (state.tab !== 'mainhall') return;
    e.preventDefault();
    e.stopPropagation();
  };
  document.addEventListener('copy', block, true);
  document.addEventListener('cut', block, true);
  document.addEventListener('paste', block, true);
  document.addEventListener('contextmenu', block, true);
  document.addEventListener('dblclick', block, true);
  document.addEventListener('keyup', (e) => {
    if (state.tab !== 'mainhall') return;
    if (e.key === 'PrintScreen' || (e.metaKey && e.shiftKey && ['3', '4', '5', 's'].includes(String(e.key).toLowerCase()))) {
      document.body.classList.add('ex-screen-shield');
      showNotice('Screen capture blocked in Main Hall');
      setTimeout(() => document.body.classList.remove('ex-screen-shield'), 2500);
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (state.tab === 'mainhall' && document.hidden) document.body.classList.add('ex-screen-shield');
    else document.body.classList.remove('ex-screen-shield');
  });
}

function applyTheme() {
  if ($('examHub')) $('examHub').dataset.examTheme = state.theme;
  try { localStorage.setItem(THEME_KEY, state.theme); } catch {}
}

function renderProfile() {
  const p = state.profile || {};
  const avHtml = p.photo ? `<img src="${esc(p.photo)}" alt="">` : esc((p.initials || 'ST').slice(0, 3).toUpperCase());
  if ($('ex-hAv')) $('ex-hAv').innerHTML = avHtml;
  if ($('ex-homePhoto')) $('ex-homePhoto').innerHTML = avHtml;
  if ($('ex-hUni')) $('ex-hUni').textContent = p.uni || 'Astral Exam Hub';
  if ($('ex-homeHi')) $('ex-homeHi').textContent = p.name || 'Student';
  if ($('ex-homeUni')) $('ex-homeUni').textContent = (p.uni || 'University of Astral').toUpperCase();
  if ($('ex-homeReg')) $('ex-homeReg').textContent = `Reg: ${p.reg || '—'} · Phone: ${p.phone || '—'}`;
  if ($('ex-acctChip')) $('ex-acctChip').textContent = p.phoneKey ? 'Signed In' : 'Account';
  if ($('ex-homeBadge')) $('ex-homeBadge').textContent = p.phoneKey ? 'VERIFIED' : 'GUEST';
  if ($('ex-pN')) $('ex-pN').value = p.name || '';
  if ($('ex-pI')) $('ex-pI').value = p.initials || 'ST';
  if ($('ex-pR')) $('ex-pR').value = p.reg || '';
  if ($('ex-pPr')) $('ex-pPr').value = p.program || '';
  if ($('ex-pU')) $('ex-pU').value = p.uni || 'University of Astral';
}

function collectUnifiedResults() {
  const multi = [];
  for (const lobby of Object.values(state.lobbies || {})) {
    for (const r of Object.values(lobby.results || {})) multi.push({ ...r, mode: 'multi', lobbyCode: lobby.code });
  }
  return [...state.history, ...multi].sort((a, b) => (b.submittedAt || 0) - (a.submittedAt || 0));
}

function countActiveUsers() {
  const ids = new Set();
  for (const lobby of Object.values(state.lobbies || {})) {
    for (const uid of Object.keys(lobby.participants || {})) ids.add(uid);
  }
  return ids.size;
}

function renderStats() {
  const pct = Math.min(100, Math.round((state.mastered.length / DEFAULT_TOPICS.length) * 100));
  const allRes = collectUnifiedResults();
  if ($('ex-hPct')) $('ex-hPct').textContent = `${pct}%`;
  if ($('ex-hBar')) $('ex-hBar').style.width = `${pct}%`;
  if ($('ex-homePctRing')) $('ex-homePctRing').textContent = `${pct}%`;
  if ($('ex-homeStreakSub')) $('ex-homeStreakSub').textContent = `${state.mastered.length} mastered`;
  if ($('ex-kCnt')) $('ex-kCnt').textContent = String(state.history.length);
  if ($('ex-kMu')) $('ex-kMu').textContent = String(Object.keys(state.lobbies || {}).length);
  if ($('ex-kCert')) $('ex-kCert').textContent = String(allRes.length);
  if ($('ex-kUsers')) $('ex-kUsers').textContent = `${countActiveUsers()} active users`;
  if ($('ex-pkBdg')) $('ex-pkBdg').textContent = `${state.mastered.length} Mastered`;
  const scores = state.history.map((h) => h.scorePct).filter((n) => typeof n === 'number');
  if ($('ex-kAvg')) $('ex-kAvg').textContent = scores.length ? `${Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)}%` : '—';
  if ($('ex-kRet')) $('ex-kRet').textContent = state.history[0]?.topic || 'View results';
}

function renderSavedMaterials() {
  const listEl = $('ex-fileList');
  if (!listEl) return;
  const docs = readJson(DOCS_KEY, []);
  if (!docs.length) { listEl.innerHTML = ''; return; }
  listEl.innerHTML = docs.slice(0, 12).map((d) => `
    <div class="ex-file-row">
      <div><strong>${esc(d.title)}</strong><div class="ex-muted">${esc(d.author || 'Author unknown')}</div></div>
      <div class="ex-row-gap">
        ${d.url ? `<a class="ex-btn ex-btn-ghost ex-btn-sm" href="${esc(d.url)}" target="_blank" rel="noopener">File</a>` : ''}
        <button type="button" class="ex-btn ex-btn-ghost ex-btn-sm" onclick="ForgeExam.downloadMaterial('${esc(d.id)}','pdf')">PDF</button>
      </div>
    </div>
  `).join('');
}

function formatClock(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function startExamTimer(isMulti, minutes) {
  const sec = Math.max(60, (Number(minutes) || 60) * 60);
  if (isMulti) {
    clearInterval(state.multiTimer);
    state.multiSecondsLeft = sec;
    state.multiTimer = setInterval(() => {
      state.multiSecondsLeft -= 1;
      const el = $('ex-multiClock');
      if (el) el.textContent = formatClock(state.multiSecondsLeft);
      if (state.multiSecondsLeft <= 0) { clearInterval(state.multiTimer); ForgeExam.submitMultiExam(); }
    }, 1000);
  } else {
    clearInterval(state.examTimer);
    state.examSecondsLeft = sec;
    state.examTimer = setInterval(() => {
      state.examSecondsLeft -= 1;
      const el = $('ex-hallClock');
      if (el) el.textContent = formatClock(state.examSecondsLeft);
      if (state.examSecondsLeft <= 0) { clearInterval(state.examTimer); ForgeExam.submitExam(); }
    }, 1000);
  }
}

function renderPaginatedExam(container, exam, isMulti) {
  if (!container || !exam?.questions?.length) return;
  const pageSize = 2;
  const totalPages = Math.ceil(exam.questions.length / pageSize);
  const page = Math.max(0, Math.min(totalPages - 1, isMulti ? state.multiPage : state.examPage));
  const answers = isMulti ? state.multiAnswers : state.examAnswers;
  const start = page * pageSize;
  const slice = exam.questions.slice(start, start + pageSize);
  const modeKey = isMulti ? 'multi' : 'hall';
  const clockId = isMulti ? 'ex-multiClock' : 'ex-hallClock';
  const secLeft = isMulti ? state.multiSecondsLeft : state.examSecondsLeft;

  container.innerHTML = `
    <div class="ex-timer-bar">
      <div class="ex-row-gap">${SRC_PAGODA_SVG}<span>${esc(exam.title)} · Page ${page + 1}/${totalPages}</span></div>
      <span id="${clockId}">${formatClock(secLeft)}</span>
    </div>
    ${slice.map((q, idx) => {
      const qIdx = start + idx;
      const val = answers[qIdx] || '';
      return `
        <div class="ex-card ex-stack">
          <div class="ex-btw"><span class="ex-ey">Q${qIdx + 1} · ${q.marks} Marks</span></div>
          <div>${formatMathHtml(q.prompt)}</div>
          <div class="ex-ruled-box ${val ? '' : 'empty'}" data-ruled-mode="${modeKey}" data-q-idx="${qIdx}">${val ? esc(val) : 'Tap to write answer (fullscreen)'}</div>
          <div class="ex-row-gap">
            <label class="ex-cam-btn" title="Capture written answer">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
                <circle cx="12" cy="13" r="4"/>
              </svg>
              <input type="file" accept="image/*" capture="environment" hidden onchange="ForgeExam.captureQuestionPhoto(this,'${modeKey}',${qIdx})">
            </label>
            <button type="button" class="ex-btn ex-btn-ghost ex-btn-sm" onclick="ForgeExam.openRuledFullscreen('${modeKey}',${qIdx})">Expand</button>
          </div>
        </div>
      `;
    }).join('')}
    <div class="ex-btw">
      <button type="button" class="ex-btn ex-btn-ghost" ${page === 0 ? 'disabled' : ''} onclick="ForgeExam.turnExamPage('${modeKey}',${page - 1})">Prev</button>
      ${page < totalPages - 1
        ? `<button type="button" class="ex-btn ex-btn-gold" onclick="ForgeExam.turnExamPage('${modeKey}',${page + 1})">Next Page</button>`
        : `<button type="button" class="ex-btn ex-btn-rust" onclick="${isMulti ? 'ForgeExam.submitMultiExam()' : 'ForgeExam.submitExam()'}">Submit</button>`}
    </div>
  `;
  window.MathJax?.typesetPromise?.([container]).catch(() => {});
}

function renderResultsList(container, rows, isMultiOnly = false) {
  if (!container) return;
  const list = isMultiOnly ? rows.filter((r) => r.mode === 'multi') : rows;
  if (!list.length) { container.innerHTML = '<div class="ex-card ex-muted">No results yet.</div>'; return; }
  container.innerHTML = list.map((r, i) => `
    <div class="ex-card ex-btw" style="flex-wrap:wrap">
      <div>
        <strong>${esc(r.title || r.topic)}</strong>
        <div class="ex-muted">${esc(r.candidate?.name || state.profile?.name || 'Student')} · ${r.awarded ?? 0}/${r.totalMarks ?? 100} (${r.scorePct ?? 0}%)</div>
      </div>
      <div class="ex-row-gap">
        <button type="button" class="ex-btn ex-btn-ghost ex-btn-sm" onclick="ForgeExam.downloadMarkingSchemePdf('${esc(r.id || '')}')">Scheme PDF</button>
        <button type="button" class="ex-btn ex-btn-gold ex-btn-sm" data-cert-idx="${i}">Certificate</button>
      </div>
    </div>
  `).join('');
}

function renderSchemeTab() {
  const el = $('ex-hp-scheme');
  if (!el) return;
  const rows = collectUnifiedResults();
  if (!rows.length) { el.innerHTML = '<div class="ex-card ex-muted">No marking schemes yet.</div>'; return; }
  el.innerHTML = rows.map((r) => `
    <div class="ex-card ex-btw">
      <div><strong>${esc(r.title || r.topic)}</strong><div class="ex-muted">Marking Scheme PDF</div></div>
      <button type="button" class="ex-btn ex-btn-rust ex-btn-sm" onclick="ForgeExam.downloadMarkingSchemePdf('${esc(r.id || '')}')">Download PDF</button>
    </div>
  `).join('');
}

function openCertificateModal(record) {
  const bg = $('ex-mbg'), mdl = $('ex-mdl');
  if (!bg || !mdl) return;
  const cand = record.candidate || state.profile || {};
  mdl.innerHTML = `
    <div class="ex-card ex-stack" style="text-align:center">
      <div class="ex-row-gap" style="justify-content:center;color:var(--ex-rust)">${SRC_PAGODA_SVG}<strong>SRC · CERTIFICATE</strong></div>
      ${cand.photo ? `<img src="${esc(cand.photo)}" alt="" style="width:74px;height:74px;border-radius:999px;object-fit:cover;margin:auto;border:2px solid var(--ex-gold)">` : ''}
      <h3 style="margin:0">${esc(cand.name || 'Student')}</h3>
      <div class="ex-muted">${esc(record.title || record.topic)} · ${record.awarded ?? 0}/${record.totalMarks ?? 100} (${record.scorePct ?? 0}%)</div>
      <div class="ex-row-gap" style="justify-content:center">
        <button type="button" class="ex-btn ex-btn-gold" onclick="window.print()">Print</button>
        <button type="button" class="ex-btn ex-btn-ghost" onclick="$('ex-mbg').hidden=true">Close</button>
      </div>
    </div>
  `;
  bg.hidden = false;
}

function renderPacks(filterFaculty = 'All', query = '') {
  const flts = $('ex-pkFlts'), list = $('ex-pkList'), sug = $('ex-pkSug'), arch = $('ex-pkArchive');
  if (!list) return;
  const faculties = ['All', ...new Set(DEFAULT_TOPICS.map((t) => t.faculty))];
  if (flts) flts.innerHTML = faculties.map((f) => `<button type="button" class="ex-btn ex-btn-sm ${f === filterFaculty ? 'ex-btn-gold' : 'ex-btn-ghost'}" data-pk-faculty="${esc(f)}">${esc(f)}</button>`).join('');
  const q = String(query || '').trim().toLowerCase();
  const base = DEFAULT_TOPICS.map((t) => t.topic);
  const suggestions = q
    ? [...base.filter((t) => t.toLowerCase().includes(q)), `${query} proofs`, `${query} past paper`, `${query} derivations`].slice(0, 5)
    : base.slice(0, 4);
  if (sug) { sug.hidden = false; sug.innerHTML = suggestions.map((s) => `<button type="button" class="sug-item" data-pick-topic="${esc(s)}">${esc(s)}</button>`).join(''); }

  const rows = DEFAULT_TOPICS.filter((item) => (filterFaculty === 'All' || item.faculty === filterFaculty) && (!q || item.topic.toLowerCase().includes(q)));
  list.innerHTML = (rows.length ? rows : [{ topic: query.trim() || 'General', faculty: 'Curriculum' }]).map((item) => `
    <div class="ex-card ex-btw">
      <div><strong>${esc(item.topic)}</strong><div class="ex-muted">${esc(item.faculty)}</div></div>
      <div class="ex-row-gap">
        <button type="button" class="ex-btn ex-btn-gold ex-btn-sm" data-study-topic="${esc(item.topic)}">Ask Tutor</button>
        <button type="button" class="ex-btn ex-btn-ghost ex-btn-sm" data-master-topic="${esc(item.topic)}">${state.mastered.includes(item.topic) ? 'Mastered' : 'Master'}</button>
      </div>
    </div>
  `).join('');

  if (arch) {
    const items = [...state.archive, ...state.history];
    arch.innerHTML = items.length ? items.slice(0, 12).map((x) => `
      <div class="ex-card ex-btw">
        <div><strong>${esc(x.title || x.topic)}</strong><div class="ex-muted">${(x.questions || []).length} questions</div></div>
        <button type="button" class="ex-btn ex-btn-ghost ex-btn-sm" data-study-topic="${esc(x.topic || x.title)}">Tutor</button>
      </div>
    `).join('') : '';
  }
}

function renderLobbies() {
  const entries = Object.values(state.lobbies || {}).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const html = !entries.length ? '<div class="ex-muted">No lobbies</div>' : entries.map((l) => `
    <div class="ex-file-row">
      <div><strong>${esc(l.topic || 'Exam')}</strong> <span class="ex-pill">${esc(l.code || '')}</span></div>
      <button type="button" class="ex-btn ex-btn-gold ex-btn-sm" data-join-code="${esc(l.code || '')}">Enter</button>
    </div>
  `).join('');
  if ($('ex-pubList')) $('ex-pubList').innerHTML = html;
  renderResultsList($('ex-mp-res'), collectUnifiedResults(), true);
  renderStats();
}

async function initLobbySync() {
  const sync = await waitForSync();
  if (!sync?.watchLobbies) { renderLobbies(); return; }
  state.unsubscribeLobbies?.();
  state.unsubscribeLobbies = sync.watchLobbies((lobbies) => {
    state.lobbies = lobbies || {};
    renderLobbies();
    if (state.hallView === 'res') renderResultsList($('ex-hp-res'), collectUnifiedResults(), false);
  });
}

function appendTutorBubble(role, text) {
  const wrap = $('ex-tWrap'); if (!wrap) return null;
  const div = document.createElement('div');
  div.className = `tmsg ${role}`;
  div.innerHTML = formatMathHtml(text);
  wrap.appendChild(div);
  window.MathJax?.typesetPromise?.([div]).catch(() => {});
  const body = $('ex-tutorBody'); if (body) body.scrollTop = body.scrollHeight;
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
      rubric: String(q.rubric || 'Full working and conclusion required.').trim(),
      modelAnswer: String(q.modelAnswer || '').trim(),
    }))
    .filter((q) => q.prompt);
  return { title: String(parsed?.title || fallbackTitle || 'Written Exam').trim(), questions: qs };
}

function gradeWrittenExam(exam, answersMap) {
  const qs = exam.questions || [];
  let awarded = 0, totalMarks = 0;
  const breakdown = qs.map((q, i) => {
    const maxMarks = Number(q.marks) || 20;
    totalMarks += maxMarks;
    const ans = String(answersMap[i] || '').trim();
    const words = ans.split(/\s+/).filter(Boolean).length;
    const ratio = words >= 30 ? 0.9 : (words >= 12 ? 0.7 : (words >= 4 ? 0.45 : 0));
    const marks = Math.round(maxMarks * ratio);
    awarded += marks;
    return { qid: q.id, marks, maxMarks, rubric: q.rubric, modelAnswer: q.modelAnswer, answer: ans };
  });
  return { awarded, totalMarks, scorePct: totalMarks ? Math.round((awarded / totalMarks) * 100) : 0, breakdown };
}

function bindEvents() {
  const hub = $('examHub');
  if (!hub || state.eventsBound) return;
  state.eventsBound = true;
  bindMainHallLockdown();

  const dz = $('ex-dropZone'), fi = $('ex-fileInput');
  dz?.addEventListener('click', () => fi?.click());
  dz?.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fi?.click(); } });
  dz?.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('is-over'); });
  dz?.addEventListener('dragleave', () => dz.classList.remove('is-over'));
  dz?.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('is-over'); if (e.dataTransfer?.files?.length) ForgeExam.handleExamFiles(e.dataTransfer.files); });
  fi?.addEventListener('change', (e) => { if (e.target.files?.length) ForgeExam.handleExamFiles(e.target.files); e.target.value = ''; });

  hub.addEventListener('click', (e) => {
    const ruled = e.target.closest('[data-ruled-mode]');
    if (ruled && hub.contains(ruled)) return void ForgeExam.openRuledFullscreen(ruled.dataset.ruledMode, Number(ruled.dataset.qIdx));

    const target = e.target.closest('button, [data-join-code], [data-study-topic], [data-master-topic], [data-pk-faculty], [data-pick-topic], [data-cert-idx]');
    if (!target || !hub.contains(target)) return;
    if (target.dataset.joinCode) return void ForgeExam.joinByCode(target.dataset.joinCode);
    if (target.dataset.pickTopic) {
      if ($('ex-pkQ')) $('ex-pkQ').value = target.dataset.pickTopic;
      return void ForgeExam.openTutor(target.dataset.pickTopic);
    }
    if (target.dataset.certIdx != null) { const row = collectUnifiedResults()[Number(target.dataset.certIdx)]; if (row) openCertificateModal(row); return; }
    if (target.dataset.studyTopic) return void ForgeExam.openTutor(target.dataset.studyTopic);
    if (target.dataset.masterTopic) {
      const t = target.dataset.masterTopic;
      if (!state.mastered.includes(t)) { state.mastered.push(t); writeJson(MASTERED_KEY, state.mastered); syncCloud(); }
      renderPacks('All', $('ex-pkQ')?.value || ''); renderStats(); return;
    }
    if (target.dataset.pkFaculty) return void renderPacks(target.dataset.pkFaculty, $('ex-pkQ')?.value || '');
  });

  $('ex-pkQ')?.addEventListener('input', (e) => renderPacks('All', e.target.value));
  $('ex-tIn')?.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ForgeExam.sendTutor(); } });
}

const ForgeExam = {
  open() {
    const hub = $('examHub'); if (!hub) return;
    hub.hidden = false;
    applyTheme(); renderProfile(); renderPacks(); renderStats(); renderSavedMaterials();
    bindEvents();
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
    const views = { home: 'ex-v-home', hall: 'ex-v-hall', tutor: 'ex-v-tutor', mainhall: 'ex-v-mainhall', packs: 'ex-v-packs', settings: 'ex-v-settings' };
    Object.entries(views).forEach(([k, id]) => {
      const el = $(id);
      if (el) el.hidden = k !== state.tab;
    });
    document.querySelectorAll('#ex-bnav button[data-t]').forEach((b) => b.classList.toggle('on', b.dataset.t === state.tab));
    $('ex-main')?.scrollTo?.({ top: 0, behavior: 'instant' });
    if (state.tab === 'home') renderSavedMaterials();
    if (state.tab === 'hall') this.hv(state.hallView || 'new');
    if (state.tab === 'mainhall') this.mv(state.multiView || 'pub');
    if (state.tab === 'packs') renderPacks('All', $('ex-pkQ')?.value || '');
    if (state.tab === 'settings') renderProfile();
  },
  hv(view) {
    state.hallView = view || 'new';
    ['new', 'paper', 'res', 'scheme'].forEach((k) => {
      const el = $(`ex-hp-${k}`);
      if (el) el.hidden = k !== state.hallView;
      $(`ex-hs-${k}`)?.classList.toggle('on', k === state.hallView);
    });
    if (state.hallView === 'paper' && state.activeExam) renderPaginatedExam($('ex-hp-paper'), state.activeExam, false);
    if (state.hallView === 'res') renderResultsList($('ex-hp-res'), collectUnifiedResults(), false);
    if (state.hallView === 'scheme') renderSchemeTab();
  },
  mv(view) {
    state.multiView = view || 'pub';
    ['pub', 'paper', 'res'].forEach((k) => {
      const el = $(`ex-mp-${k}`);
      if (el) el.hidden = k !== state.multiView;
      $(`ex-ms-${k}`)?.classList.toggle('on', k === state.multiView);
    });
    if (state.multiView === 'paper' && state.activeMultiExam) renderPaginatedExam($('ex-mp-paper'), state.activeMultiExam, true);
    renderLobbies();
  },
  openTutor(seed = '') {
    this.tab('tutor');
    if (seed && $('ex-tIn')) { $('ex-tIn').value = seed; this.sendTutor(); }
  },
  async sendTutor() {
    const inp = $('ex-tIn');
    const prompt = (inp?.value || '').trim();
    if (!prompt && !state.tutorPhoto) return;
    if (inp) inp.value = '';
    const text = prompt || 'Read this written work.';
    appendTutorBubble('user', text);
    const pending = appendTutorBubble('bot', '...');
    const images = state.tutorPhoto ? [state.tutorPhoto] : [];
    state.tutorPhoto = null;
    const historySnapshot = state.tutorHistory.slice(-20);
    try {
      const res = await fetch('/api/chat/stream', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: text, history: historySnapshot, images, mode: 'standard', preferGroq: false }),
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
        const res2 = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: text, history: historySnapshot, images, mode: 'standard' }) });
        const d2 = await res2.json();
        full = d2?.text || d2?.reply || '';
      }
      if (pending) { pending.innerHTML = formatMathHtml(full); window.MathJax?.typesetPromise?.([pending]).catch(() => {}); }
      state.tutorHistory.push({ role: 'user', text }, { role: 'assistant', text: full });
    } catch (err) {
      if (pending) pending.textContent = err?.message || 'Error';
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
  openRuledFullscreen(mode, qIdx) {
    const exam = mode === 'multi' ? state.activeMultiExam : state.activeExam;
    const q = exam?.questions?.[qIdx];
    if (!q) return;
    state.ruledCtx = { mode, qIdx };
    const map = mode === 'multi' ? state.multiAnswers : state.examAnswers;
    if ($('ex-ruledTitle')) $('ex-ruledTitle').textContent = `Q${qIdx + 1} · ${q.marks} Marks`;
    if ($('ex-ruledPrompt')) $('ex-ruledPrompt').innerHTML = formatMathHtml(q.prompt);
    if ($('ex-ruledArea')) $('ex-ruledArea').value = map[qIdx] || '';
    if ($('ex-ruledOverlay')) $('ex-ruledOverlay').hidden = false;
  },
  closeRuledFullscreen() {
    const ctx = state.ruledCtx;
    const overlay = $('ex-ruledOverlay');
    if (ctx && $('ex-ruledArea')) {
      const val = $('ex-ruledArea').value || '';
      if (ctx.mode === 'multi') { state.multiAnswers[ctx.qIdx] = val; renderPaginatedExam($('ex-mp-paper'), state.activeMultiExam, true); }
      else { state.examAnswers[ctx.qIdx] = val; renderPaginatedExam($('ex-hp-paper'), state.activeExam, false); }
    }
    state.ruledCtx = null;
    if (overlay) overlay.hidden = true;
  },
  captureQuestionPhoto(input, mode, qIdx) {
    const f = input?.files?.[0]; if (!f) return;
    compressPhotoFile(f, 1024).then(async (dataUrl) => {
      const base64 = dataUrl.split(',')[1] || '';
      let text = '';
      try {
        const r = await fetch('/api/chat', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: 'Transcribe this handwritten exam answer verbatim.', images: [{ mimeType: 'image/jpeg', data: base64 }], mode: 'fast' }),
        });
        const d = await r.json();
        text = d?.text || d?.reply || '';
      } catch {}
      const map = mode === 'multi' ? state.multiAnswers : state.examAnswers;
      map[qIdx] = [map[qIdx], text].filter(Boolean).join('\n');
      if (mode === 'multi') renderPaginatedExam($('ex-mp-paper'), state.activeMultiExam, true);
      else renderPaginatedExam($('ex-hp-paper'), state.activeExam, false);
    });
  },
  turnExamPage(mode, page) {
    if (mode === 'multi') { state.multiPage = Math.max(0, page); renderPaginatedExam($('ex-mp-paper'), state.activeMultiExam, true); }
    else { state.examPage = Math.max(0, page); renderPaginatedExam($('ex-hp-paper'), state.activeExam, false); }
  },
  async handleExamFiles(fileList) {
    const slot = $('ex-ringSlot'); const docs = readJson(DOCS_KEY, []);
    for (const file of fileList) {
      if (slot) { slot.hidden = false; slot.innerHTML = ringSvg(0, file.name); }
      let url = '';
      try {
        const up = await window.ForgeSync?.uploadCloudinaryFile?.(file, 'forge-astral/exam-materials', (pct) => { if (slot) slot.innerHTML = ringSvg(pct, file.name); });
        url = up?.url || '';
      } catch {}
      const textExcerpt = (!/^video\//i.test(file.type) && file.size < 2e6) ? (await file.text().catch(() => '')).slice(0, 12000) : '';
      let meta = { title: file.name.replace(/\.[^.]+$/, ''), author: 'Author unknown', summary: '', notes: [] };
      try {
        const r = await fetch('/api/doc/scan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fileName: file.name, mimeType: file.type || 'application/octet-stream', textExcerpt }) });
        if (r.ok) meta = await r.json();
      } catch {}
      docs.unshift({ id: `doc_${Date.now().toString(36)}`, title: meta.title || file.name, author: meta.author || 'Author unknown', summary: meta.summary || '', notes: meta.notes || [], url });
    }
    writeJson(DOCS_KEY, docs.slice(0, 30));
    if (slot) slot.hidden = true;
    syncCloud(); renderSavedMaterials();
  },
  async downloadMaterial(docId, format) {
    const item = readJson(DOCS_KEY, []).find((d) => d.id === docId); if (!item) return;
    const res = await fetch('/api/export/doc', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ format, title: item.title, author: item.author || 'Author unknown', content: [item.summary, ...(item.notes || [])].filter(Boolean).join('\n\n') }) });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `${(item.title || 'exam').replace(/[^a-z0-9]+/gi, '_').toLowerCase()}.pdf`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  },
  async downloadMarkingSchemePdf(recordId) {
    const rec = collectUnifiedResults().find((r) => r.id === recordId) || collectUnifiedResults()[0];
    if (!rec) return;
    const content = (rec.breakdown || []).map((b, i) => `Q${i + 1} (${b.marks}/${b.maxMarks}): ${b.rubric}\nModel: ${b.modelAnswer || ''}`).join('\n\n');
    const res = await fetch('/api/export/doc', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ format: 'pdf', title: `${rec.title || rec.topic} - Marking Scheme`, author: 'SRC Forge Exam', content }) });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'marking-scheme.pdf'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  },
  async publishMulti() {
    const hostName = ($('ex-muName')?.value || state.profile?.name || 'Student').trim();
    const topic = ($('ex-muTopic')?.value || '').trim();
    const date = ($('ex-muDate')?.value || '').trim();
    const time = ($('ex-muTime')?.value || '10:00').trim();
    const mins = Number($('ex-muMins')?.value) || 60;
    if (!topic) return showNotice('Topic required');
    const sync = await waitForSync();
    if (!sync?.ready) return showNotice('Sync unavailable');
    const docs = readJson(DOCS_KEY, []).slice(0, 4);
    const res = await fetch('/api/exam/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ topic, subject: 'Main Hall Exam', year: '1', semester: '1', count: 6, documents: docs }) });
    const d = await res.json().catch(() => ({}));
    const exam = parseWrittenExam(d?.examRaw || d?.text || '', `${topic} Exam`);
    const code = makeLobbyCode();
    const lobby = { code, hostName, topic, date, time, durationMins: mins, scheduledAtMs: parseScheduleMs(date, time), status: 'waiting', exam, participants: { [sync.uid]: { name: hostName, status: 'READY', joinedAt: Date.now() } } };
    await sync.publishLobby(lobby);
    state.activeLobby = lobby; state.joinedCodes.add(code); writeJson('astral_joined_codes', [...state.joinedCodes]);
    if ($('ex-joinCode')) $('ex-joinCode').value = code;
    showNotice(code);
  },
  async joinByCode(overrideCode = '') {
    const code = String(overrideCode || $('ex-joinCode')?.value || '').trim().toUpperCase();
    const name = ($('ex-joinName')?.value || state.profile?.name || 'Student').trim();
    if (!code) return;
    const sync = await waitForSync();
    if (!sync?.ready) return showNotice('Sync unavailable');
    const lobby = await sync.joinLobby(code, name);
    if (!lobby) return showNotice('Invalid code');
    state.activeLobby = lobby; state.activeMultiExam = lobby.exam; state.multiAnswers = {}; state.multiPage = 0;
    state.joinedCodes.add(code); writeJson('astral_joined_codes', [...state.joinedCodes]);
    this.mv('paper');
    startExamTimer(true, lobby.durationMins || 60);
    renderPaginatedExam($('ex-mp-paper'), state.activeMultiExam, true);
  },
  async launchExam(presetExam = null) {
    const topic = ($('ex-exTopic')?.value || '').trim();
    const year = $('ex-exYear')?.value || '1';
    const semester = $('ex-exSem')?.value || '1';
    const count = Number($('ex-exCount')?.value) || 6;
    const mins = Number($('ex-exMins')?.value) || 60;
    if (!topic && !presetExam) return showNotice('Topic required');
    this.hv('paper');
    const paperEl = $('ex-hp-paper');
    if (paperEl) paperEl.innerHTML = `<div class="ex-card">${ringSvg(35, 'Generating')}</div>`;
    let exam = presetExam;
    if (!exam?.questions?.length) {
      const docs = readJson(DOCS_KEY, []).slice(0, 4);
      const res = await fetch('/api/exam/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ topic, subject: 'University Exam', year, semester, count, documents: docs }) });
      const d = await res.json().catch(() => ({}));
      exam = parseWrittenExam(d?.examRaw || d?.text || '', `${topic} Exam`);
    }
    state.activeExam = { topic, year, semester, ...exam };
    state.examAnswers = {};
    state.examPage = 0;
    state.archive.unshift(state.activeExam);
    writeJson(ARCHIVE_KEY, state.archive.slice(0, 40));
    startExamTimer(false, mins);
    renderPaginatedExam(paperEl, state.activeExam, false);
  },
  async submitExam() {
    if (!state.activeExam) return;
    clearInterval(state.examTimer);
    const graded = gradeWrittenExam(state.activeExam, state.examAnswers);
    const record = {
      id: `ex_${Date.now().toString(36)}`, mode: 'personal', topic: state.activeExam.topic,
      year: state.activeExam.year || '1', semester: state.activeExam.semester || '1', title: state.activeExam.title,
      candidate: { name: state.profile?.name, phone: state.profile?.phone, photo: state.profile?.photo, reg: state.profile?.reg },
      awarded: graded.awarded, totalMarks: graded.totalMarks, scorePct: graded.scorePct, breakdown: graded.breakdown, submittedAt: Date.now(),
    };
    state.history.unshift(record); writeJson(HISTORY_KEY, state.history.slice(0, 50));
    syncCloud(); renderStats(); this.hv('res');
    renderResultsList($('ex-hp-res'), collectUnifiedResults(), false);
  },
  async submitMultiExam() {
    if (!state.activeMultiExam || !state.activeLobby?.code) return;
    clearInterval(state.multiTimer);
    const graded = gradeWrittenExam(state.activeMultiExam, state.multiAnswers);
    const record = {
      id: `mu_${Date.now().toString(36)}`, mode: 'multi', lobbyCode: state.activeLobby.code,
      topic: state.activeMultiExam.topic, title: state.activeMultiExam.title,
      candidate: { name: state.profile?.name, phone: state.profile?.phone, photo: state.profile?.photo, reg: state.profile?.reg },
      awarded: graded.awarded, totalMarks: graded.totalMarks, scorePct: graded.scorePct, breakdown: graded.breakdown, submittedAt: Date.now(),
    };
    await window.ForgeSync?.submitLobbyResult?.(state.activeLobby.code, record).catch(() => {});
    this.mv('res');
    renderResultsList($('ex-mp-res'), collectUnifiedResults(), true);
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
    showNotice('Saved');
  },
  exportBackup() {
    const blob = new Blob([JSON.stringify({ profile: state.profile, history: state.history, archive: state.archive, mastered: state.mastered }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'forge-exam-backup.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  },
  resetAll() {
    [HISTORY_KEY, ARCHIVE_KEY, MASTERED_KEY, ACCOUNT_KEY, PLAN_KEY].forEach((k) => localStorage.removeItem(k));
    state.history = []; state.archive = []; state.mastered = []; state.account = null;
    renderStats(); openExamAuthModal('login');
  },
};

window.ForgeExam = ForgeExam;
