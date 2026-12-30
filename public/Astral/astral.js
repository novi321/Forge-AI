const HISTORY_KEY = 'astral_history';
const MASTERED_KEY = 'astral_mastered';
const PROFILE_KEY = 'astral_profile';
const FC_KEY = 'astral_flashcards';
const GPA_KEY = 'astral_gpa';
const PLAN_KEY = 'astral_plan';
const BM_KEY = 'astral_bookmarks';
const THEME_KEY = 'astral_theme';

function readJson(key, fallback) {
  try {
    const raw = JSON.parse(localStorage.getItem(key));
    return raw ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function cleanText(raw) {
  return String(raw || '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\.{3,}\s*$/gm, '.')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"]/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
  }[c]));
}

function makeLobbyCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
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
  history: readJson(HISTORY_KEY, []),
  mastered: readJson(MASTERED_KEY, []),
  profile: readJson(PROFILE_KEY, { name: 'Student', initials: 'ST', reg: '', program: '', uni: 'University of Astral' }),
  flashcards: readJson(FC_KEY, DEFAULT_FLASHCARDS),
  fcIndex: 0,
  fcFlipped: false,
  homeFcFlipped: false,
  gpa: readJson(GPA_KEY, []),
  plan: readJson(PLAN_KEY, []),
  bookmarks: readJson(BM_KEY, []),
  lobbies: {},
  activeLobby: null,
  activeExam: null,
  tutorHistory: [],
  tutorPhoto: null,
  pomoSeconds: 25 * 60,
  pomoPreset: 25,
  pomoTimer: null,
  unsubscribeLobbies: null,
  eventsBound: false,
};

function $(id) {
  return document.getElementById(id);
}

function showNotice(msg) {
  if (typeof window.tt === 'function') {
    window.tt(msg);
  }
  const el = $('ex-toast');
  if (!el) return;
  el.textContent = String(msg || '');
  el.hidden = false;
  clearTimeout(el._timer);
  el._timer = setTimeout(() => {
    el.hidden = true;
  }, 2400);
}

async function waitForSync(timeoutMs = 3500) {
  const start = Date.now();
  while (!window.ForgeSync && Date.now() - start < timeoutMs) {
    await new Promise((r) => setTimeout(r, 100));
  }
  return window.ForgeSync || null;
}

function syncCloud() {
  window.ForgeSync?.saveAll?.({
    chats: readJson('fm_c', []),
    examHistory: state.history,
    masteredTopics: state.mastered,
  }).catch(() => {});
}

export function runExamCountdown(label, onTick) {
  return new Promise((resolve) => {
    let left = 15;
    onTick?.(left, label);
    const timer = setInterval(() => {
      left -= 1;
      onTick?.(Math.max(left, 0), label);
      if (left <= 0) {
        clearInterval(timer);
        resolve();
      }
    }, 1000);
  });
}

function applyTheme() {
  const hub = $('examHub');
  if (!hub) return;
  hub.dataset.examTheme = state.theme;
  try {
    localStorage.setItem(THEME_KEY, state.theme);
  } catch {}
}

function renderProfile() {
  const p = state.profile || {};
  if ($('ex-hUni')) $('ex-hUni').textContent = p.uni || 'University of Astral';
  if ($('ex-hAv')) $('ex-hAv').textContent = (p.initials || 'ST').slice(0, 3).toUpperCase();
  if ($('ex-homeHi')) $('ex-homeHi').textContent = p.name || 'Student';
  if ($('ex-homeMeta')) {
    const meta = [p.reg, p.program].filter(Boolean).join(' · ');
    $('ex-homeMeta').textContent = meta || 'Set profile in Tools';
  }
  if ($('ex-pN')) $('ex-pN').value = p.name || '';
  if ($('ex-pI')) $('ex-pI').value = p.initials || 'ST';
  if ($('ex-pR')) $('ex-pR').value = p.reg || '';
  if ($('ex-pPr')) $('ex-pPr').value = p.program || '';
  if ($('ex-pU')) $('ex-pU').value = p.uni || 'University of Astral';
}

function renderStats() {
  const totalTopics = DEFAULT_TOPICS.length;
  const pct = Math.min(100, Math.round((state.mastered.length / Math.max(totalTopics, 1)) * 100));
  if ($('ex-hPct')) $('ex-hPct').textContent = `${pct}%`;
  if ($('ex-hBar')) $('ex-hBar').style.width = `${pct}%`;
  if ($('ex-kCnt')) $('ex-kCnt').textContent = String(state.history.length);
  if ($('ex-kMu')) $('ex-kMu').textContent = String(Object.keys(state.lobbies || {}).length);
  if ($('ex-pkBdg')) $('ex-pkBdg').textContent = `${state.mastered.length} Mastered`;

  const scores = state.history.map((h) => h.score).filter((n) => typeof n === 'number');
  if ($('ex-kAvg')) {
    $('ex-kAvg').textContent = scores.length
      ? `${Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)}%`
      : '—';
  }
  if ($('ex-kRet')) {
    const latest = state.history[0];
    $('ex-kRet').textContent = latest ? (latest.topic || 'Done') : '—';
  }

  const resEl = $('ex-homeRes');
  if (resEl) {
    if (!state.history.length) {
      resEl.innerHTML = '<div class="xs mut">No exams taken yet.</div>';
    } else {
      resEl.innerHTML = state.history.slice(0, 5).map((r) => (
        `<div class="btw xs" style="padding:6px 0;border-bottom:1px solid var(--ex-line,rgba(148,163,184,.2))">
          <span>${esc(r.title || r.topic || 'Exam')}</span>
          <span>${r.submittedCount ?? 0} answers</span>
        </div>`
      )).join('');
    }
  }
}

function renderFlashcards() {
  const cards = state.flashcards.length ? state.flashcards : DEFAULT_FLASHCARDS;
  const idx = ((state.fcIndex % cards.length) + cards.length) % cards.length;
  const cur = cards[idx];

  if ($('ex-fcCnt')) $('ex-fcCnt').textContent = `${idx + 1} / ${cards.length}`;
  if ($('ex-fcBox')) {
    $('ex-fcBox').textContent = state.fcFlipped ? cur.a : cur.q;
  }
  if ($('ex-homeFc')) {
    $('ex-homeFc').textContent = state.homeFcFlipped ? cur.a : cur.q;
  }
}

function renderPomo() {
  const mins = String(Math.floor(state.pomoSeconds / 60)).padStart(2, '0');
  const secs = String(state.pomoSeconds % 60).padStart(2, '0');
  if ($('ex-pTime')) $('ex-pTime').textContent = `${mins}:${secs}`;
  if ($('ex-pLbl')) $('ex-pLbl').textContent = `${state.pomoPreset} min`;
  if ($('ex-pBtn')) $('ex-pBtn').textContent = state.pomoTimer ? 'Pause' : 'Start';
}

function renderGpa() {
  const tbl = $('ex-gpaTbl');
  if (!tbl) return;
  if (!state.gpa.length) {
    tbl.innerHTML = '<tr><td class="xs mut">No courses added yet.</td></tr>';
    if ($('ex-gpaVal')) $('ex-gpaVal').textContent = 'CGPA: —';
    return;
  }
  let pts = 0;
  let crs = 0;
  tbl.innerHTML = `<thead><tr><th>Code</th><th>Credits</th><th>Points</th><th></th></tr></thead><tbody>${
    state.gpa.map((g, i) => {
      pts += g.credits * g.grade;
      crs += g.credits;
      return `<tr>
        <td>${esc(g.code)}</td>
        <td>${g.credits}</td>
        <td>${g.grade.toFixed(1)}</td>
        <td><button type="button" class="btn bs" data-del-gpa="${i}">Remove</button></td>
      </tr>`;
    }).join('')
  }</tbody>`;
  const cgpa = crs ? (pts / crs).toFixed(2) : '—';
  if ($('ex-gpaVal')) $('ex-gpaVal').textContent = `CGPA: ${cgpa}`;
}

function renderPlan() {
  const el = $('ex-plList');
  if (!el) return;
  if (!state.plan.length) {
    el.innerHTML = '<div class="xs mut">No study tasks yet.</div>';
    return;
  }
  el.innerHTML = state.plan.map((item, i) => (
    `<div class="btw xs" style="padding:6px 0;border-bottom:1px solid var(--ex-line,rgba(148,163,184,.2))">
      <span><strong>${esc(item.day)}</strong> [${esc(item.priority)}] ${esc(item.task)}</span>
      <button type="button" class="btn bs" data-del-plan="${i}">Done</button>
    </div>`
  )).join('');
}

function renderBookmarks() {
  const el = $('ex-bmList');
  if (!el) return;
  if (!state.bookmarks.length) {
    el.innerHTML = '<div class="xs mut">No saved notes yet.</div>';
    return;
  }
  el.innerHTML = state.bookmarks.map((b, i) => (
    `<div class="btw xs" style="padding:6px 0;border-bottom:1px solid var(--ex-line,rgba(148,163,184,.2))">
      <span>${esc(b)}</span>
      <button type="button" class="btn bs" data-del-bm="${i}">Remove</button>
    </div>`
  )).join('');
}

function renderPacks(filterFaculty = 'All', query = '') {
  const flts = $('ex-pkFlts');
  const list = $('ex-pkList');
  if (!list) return;

  const faculties = ['All', ...new Set(DEFAULT_TOPICS.map((t) => t.faculty))];
  if (flts) {
    flts.innerHTML = faculties.map((f) => (
      `<button type="button" class="btn bs ${f === filterFaculty ? 'pri' : ''}" data-pk-faculty="${esc(f)}">${esc(f)}</button>`
    )).join('');
  }

  const q = String(query || '').trim().toLowerCase();
  const rows = DEFAULT_TOPICS.filter((item) => (
    (filterFaculty === 'All' || item.faculty === filterFaculty) &&
    (!q || item.topic.toLowerCase().includes(q) || item.faculty.toLowerCase().includes(q))
  ));

  list.innerHTML = rows.map((item) => {
    const isMastered = state.mastered.includes(item.topic);
    return `<div class="card" style="margin-bottom:8px">
      <div class="btw" style="gap:8px;flex-wrap:wrap">
        <div>
          <div style="font-weight:700">${esc(item.topic)}</div>
          <div class="xs mut">${esc(item.faculty)}</div>
        </div>
        <div class="row" style="gap:6px;flex-wrap:wrap">
          <button type="button" class="btn bs pri" data-start-topic="${esc(item.topic)}">Start Exam</button>
          <button type="button" class="btn bs" data-study-topic="${esc(item.topic)}">Study</button>
          <button type="button" class="btn bs" data-master-topic="${esc(item.topic)}">${isMastered ? 'Mastered' : 'Mark as Mastered'}</button>
        </div>
      </div>
    </div>`;
  }).join('');
}

function renderLobbies() {
  const entries = Object.values(state.lobbies || {}).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const pubList = $('ex-pubList');
  const lobPanel = $('ex-mp-lob');

  const html = !entries.length
    ? '<div class="card xs mut">No scheduled exams.</div>'
    : entries.map((l) => {
      const participants = Object.values(l.participants || {});
      const names = participants.map((p) => p.name).filter(Boolean).join(', ') || l.hostName || 'Host';
      return `<div class="card" style="margin-bottom:8px">
        <div class="btw" style="gap:8px;flex-wrap:wrap">
          <div>
            <div style="font-weight:700">${esc(l.topic || 'Exam')} — <span>${esc(l.code || '')}</span></div>
            <div class="xs mut">${esc(l.date || '')} ${esc(l.time || '')} · ${esc(names)}</div>
          </div>
          <button type="button" class="btn bs pri" data-join-code="${esc(l.code || '')}">Join Lobby</button>
        </div>
      </div>`;
    }).join('');

  if (pubList) pubList.innerHTML = html;
  if (lobPanel) lobPanel.innerHTML = html;
  renderStats();
}

async function initLobbySync() {
  const sync = await waitForSync();
  if (!sync || typeof sync.watchLobbies !== 'function') {
    showNotice('Realtime Database not configured');
    renderLobbies();
    return;
  }
  state.unsubscribeLobbies?.();
  state.unsubscribeLobbies = sync.watchLobbies((lobbies) => {
    state.lobbies = lobbies || {};
    renderLobbies();
  });
}

function appendTutorBubble(role, text) {
  const wrap = $('ex-tWrap');
  if (!wrap) return null;
  const div = document.createElement('div');
  div.className = `tmsg ${role}`;
  div.textContent = cleanText(text);
  wrap.appendChild(div);
  const body = document.querySelector('#ex-tutorScreen .tbody');
  if (body) body.scrollTop = body.scrollHeight;
  return div;
}

function bindEvents() {
  const hub = $('examHub');
  if (!hub || state.eventsBound) return;
  state.eventsBound = true;

  hub.addEventListener('click', (e) => {
    const target = e.target.closest('button, [data-join-code], [data-start-topic], [data-study-topic], [data-master-topic], [data-pk-faculty], [data-del-gpa], [data-del-plan], [data-del-bm]');
    if (!target || !hub.contains(target)) return;

    if (target.dataset.joinCode) {
      ForgeExam.joinByCode(target.dataset.joinCode);
      return;
    }
    if (target.dataset.startTopic) {
      const inp = $('ex-exTopic');
      if (inp) inp.value = target.dataset.startTopic;
      ForgeExam.tab('hall');
      ForgeExam.hv('new');
      ForgeExam.launchExam();
      return;
    }
    if (target.dataset.studyTopic) {
      ForgeExam.openTutor(`Teach me ${target.dataset.studyTopic} clearly with examples and exam derivations.`);
      return;
    }
    if (target.dataset.masterTopic) {
      const t = target.dataset.masterTopic;
      if (!state.mastered.includes(t)) {
        state.mastered.push(t);
        writeJson(MASTERED_KEY, state.mastered);
        syncCloud();
      }
      renderPacks('All', $('ex-pkQ')?.value || '');
      renderStats();
      showNotice(`Marked ${t} as mastered`);
      return;
    }
    if (target.dataset.pkFaculty) {
      renderPacks(target.dataset.pkFaculty, $('ex-pkQ')?.value || '');
      return;
    }
    if (target.dataset.delGpa != null) {
      state.gpa.splice(Number(target.dataset.delGpa), 1);
      writeJson(GPA_KEY, state.gpa);
      renderGpa();
      return;
    }
    if (target.dataset.delPlan != null) {
      state.plan.splice(Number(target.dataset.delPlan), 1);
      writeJson(PLAN_KEY, state.plan);
      renderPlan();
      return;
    }
    if (target.dataset.delBm != null) {
      state.bookmarks.splice(Number(target.dataset.delBm), 1);
      writeJson(BM_KEY, state.bookmarks);
      renderBookmarks();
    }
  });

  $('ex-pkQ')?.addEventListener('input', (e) => {
    renderPacks('All', e.target.value);
  });

  $('ex-tIn')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      ForgeExam.sendTutor();
    }
  });
}

const ForgeExam = {
  open() {
    const hub = $('examHub');
    if (!hub) return;
    hub.hidden = false;
    hub.style.display = '';
    hub.style.pointerEvents = 'auto';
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
    this.tab(state.tab || 'home');
    initLobbySync();
  },

  close() {
    const hub = $('examHub');
    if (hub) hub.hidden = true;
  },

  toggleTheme() {
    state.theme = state.theme === 'parchment' ? 'slate' : 'parchment';
    applyTheme();
    showNotice(`Theme: ${state.theme}`);
  },

  tab(name) {
    state.tab = name || 'home';
    const views = {
      home: 'ex-v-home',
      hall: 'ex-v-hall',
      multi: 'ex-v-multi',
      packs: 'ex-v-packs',
      tools: 'ex-v-tools',
    };
    Object.entries(views).forEach(([k, id]) => {
      const el = $(id);
      if (el) el.hidden = k !== state.tab;
    });
    document.querySelectorAll('#ex-bnav button[data-t]').forEach((btn) => {
      btn.classList.toggle('on', btn.dataset.t === state.tab);
    });
    if (state.tab === 'multi') renderLobbies();
    if (state.tab === 'packs') renderPacks('All', $('ex-pkQ')?.value || '');
  },

  hv(view) {
    state.hallView = view || 'new';
    ['new', 'paper', 'res'].forEach((k) => {
      const p = $(`ex-hp-${k}`);
      const b = $(`ex-hs-${k}`);
      if (p) p.hidden = k !== state.hallView;
      if (b) b.classList.toggle('on', k === state.hallView);
    });
    if (state.hallView === 'res') {
      const el = $('ex-hp-res');
      if (el) {
        el.innerHTML = state.history.length
          ? state.history.map((r) => `<div class="card"><strong>${esc(r.title || r.topic)}</strong><div class="xs mut">${r.submittedCount ?? 0} answers</div></div>`).join('')
          : '<div class="card xs mut">No exam results yet.</div>';
      }
    }
  },

  mv(view) {
    state.multiView = view || 'pub';
    const pubPanel = $('ex-mp-pub');
    const lobPanel = $('ex-mp-lob');
    if (pubPanel) pubPanel.hidden = state.multiView !== 'pub';
    if (lobPanel) lobPanel.hidden = state.multiView !== 'lob';
    $('ex-ms-pub')?.classList.toggle('on', state.multiView === 'pub');
    $('ex-ms-lob')?.classList.toggle('on', state.multiView === 'lob');
    renderLobbies();
  },

  tv(view) {
    state.toolsView = view || 'fc';
    ['fc', 'gpa', 'plan', 'prof'].forEach((k) => {
      const p = $(`ex-tp-${k}`);
      if (p) p.hidden = k !== state.toolsView;
    });
    document.querySelectorAll('#ex-tSeg button[data-tv]').forEach((b) => {
      b.classList.toggle('on', b.dataset.tv === state.toolsView);
    });
  },

  openTutor(seedPrompt = '') {
    const scr = $('ex-tutorScreen');
    if (scr) scr.hidden = false;
    if (seedPrompt) {
      const inp = $('ex-tIn');
      if (inp) inp.value = seedPrompt;
      this.sendTutor();
    }
  },

  closeTutor() {
    const scr = $('ex-tutorScreen');
    if (scr) scr.hidden = true;
  },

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
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: text,
          history: state.tutorHistory.slice(-8),
          images,
          mode: 'standard',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      const reply = cleanText(data?.text ?? data?.reply ?? '') || 'Empty response.';
      if (pending) pending.textContent = reply;
      state.tutorHistory.push({ role: 'user', text }, { role: 'assistant', text: reply });
    } catch (err) {
      if (pending) pending.textContent = `Error: ${err?.message || 'Tutor request failed'}`;
    }
  },

  snapTutorPhoto(input) {
    const f = input?.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      state.tutorPhoto = { mimeType: f.type || 'image/jpeg', data: dataUrl.split(',')[1] || '' };
      showNotice('Photo attached for Mr Forge');
    };
    reader.readAsDataURL(f);
  },

  clrTutor() {
    state.tutorHistory = [];
    if ($('ex-tWrap')) $('ex-tWrap').innerHTML = '';
    showNotice('Tutor cleared');
  },

  expTutor() {
    const txt = state.tutorHistory.map((m) => `${m.role.toUpperCase()}: ${m.text}`).join('\n\n');
    const blob = new Blob([txt || 'Empty tutor log'], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mr-forge-tutor.txt';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  },

  scrollLatest() {
    const body = document.querySelector('#ex-tutorScreen .tbody');
    if (body) body.scrollTop = body.scrollHeight;
  },

  async publishMulti() {
    const hostName = ($('ex-muName')?.value || state.profile?.name || 'Student').trim() || 'Student';
    const topic = ($('ex-muTopic')?.value || '').trim();
    const date = ($('ex-muDate')?.value || '').trim();
    const time = ($('ex-muTime')?.value || '10:00').trim();
    if (!topic) {
      showNotice('Enter an exam topic');
      return;
    }

    const sync = await waitForSync();
    if (!sync?.ready) {
      showNotice('Realtime Database not configured');
      return;
    }

    const code = makeLobbyCode();
    const lobby = {
      code,
      hostName,
      topic,
      date,
      time,
      status: 'waiting',
      participants: {
        [sync.uid]: { name: hostName, status: 'READY', joinedAt: Date.now() },
      },
    };

    try {
      await sync.publishLobby(lobby);
      state.activeLobby = lobby;
      if ($('ex-joinCode')) $('ex-joinCode').value = code;
      showNotice(`Published lobby ${code}`);
    } catch (err) {
      showNotice(err?.message || 'Publish failed');
    }
  },

  async joinByCode(overrideCode = '') {
    const code = String(overrideCode || $('ex-joinCode')?.value || '').trim().toUpperCase();
    const studentName = ($('ex-joinName')?.value || $('ex-muName')?.value || state.profile?.name || 'Student').trim() || 'Student';
    if (!code) {
      showNotice('Enter a 6-character code');
      return;
    }

    const sync = await waitForSync();
    if (!sync?.ready) {
      showNotice('Realtime Database not configured');
      return;
    }

    try {
      const lobby = await sync.joinLobby(code, studentName);
      if (!lobby) {
        showNotice('Code not found.');
        return;
      }
      state.activeLobby = lobby;
      this.mv('lob');
      showNotice(`Joined ${code}`);
    } catch (err) {
      showNotice(err?.message || 'Join failed');
    }
  },

  async launchExam() {
    const topic = ($('ex-exTopic')?.value || '').trim();
    if (!topic) {
      showNotice('Type a topic first');
      return;
    }

    this.hv('paper');
    const paperEl = $('ex-hp-paper');
    if (paperEl) paperEl.innerHTML = '<div class="card" id="ex-cdCard">Preparing exam: 15s</div>';

    const reqPromise = fetch('/api/exam/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic, subject: 'University Exam', count: 6 }),
    }).then(async (r) => {
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d?.error || `HTTP ${r.status}`);
      return d;
    });

    await runExamCountdown('Preparing exam', (left, label) => {
      const cd = $('ex-cdCard');
      if (cd) cd.textContent = `${label}: ${left}s`;
    });

    try {
      const data = await reqPromise;
      const raw = cleanText(data?.examRaw || data?.text || '');
      let parsed = null;
      const m = raw.replace(/```json|```/gi, '').match(/\{[\s\S]*\}/);
      if (m) {
        try { parsed = JSON.parse(m[0]); } catch {}
      }
      const questions = Array.isArray(parsed?.questions) ? parsed.questions : [];
      state.activeExam = { topic, title: parsed?.title || `${topic} Exam`, questions, raw };

      if (!paperEl) return;
      const qHtml = questions.length
        ? questions.map((q, i) => (
          `<div class="card">
            <div class="xs mut">Q${i + 1} (${esc(q.type || 'written')})</div>
            <div style="margin:6px 0">${esc(q.prompt || '')}</div>
            <textarea class="ex-ans" rows="3" placeholder="Write your answer..."></textarea>
          </div>`
        )).join('')
        : `<div class="card"><pre style="white-space:pre-wrap">${esc(raw)}</pre></div>`;

      paperEl.innerHTML = `
        <div class="card"><h3>${esc(state.activeExam.title)}</h3></div>
        ${qHtml}
        <button type="button" class="btn pri full" onclick="ForgeExam.submitExam()">Submit Exam</button>
      `;
    } catch (err) {
      if (paperEl) paperEl.innerHTML = `<div class="card">Error: ${esc(err?.message || 'Generation failed')}</div>`;
    }
  },

  async submitExam() {
    if (!state.activeExam) return;
    const answers = [...document.querySelectorAll('#ex-hp-paper .ex-ans')].map((el) => el.value || '');
    const record = {
      id: `ex_${Date.now().toString(36)}`,
      topic: state.activeExam.topic,
      title: state.activeExam.title,
      submittedCount: answers.length,
      submittedAt: Date.now(),
    };
    state.history.unshift(record);
    writeJson(HISTORY_KEY, state.history.slice(0, 50));
    syncCloud();
    renderStats();
    this.hv('res');
    showNotice('Exam submitted');
  },

  flipHomeFc() { state.homeFcFlipped = !state.homeFcFlipped; renderFlashcards(); },
  flipFc() { state.fcFlipped = !state.fcFlipped; renderFlashcards(); },
  rateFc() { state.fcIndex += 1; state.fcFlipped = false; renderFlashcards(); },
  addFc() {
    const q = ($('ex-fcQ')?.value || '').trim();
    const a = ($('ex-fcA')?.value || '').trim();
    if (!q || !a) return;
    state.flashcards.push({ q, a });
    writeJson(FC_KEY, state.flashcards);
    if ($('ex-fcQ')) $('ex-fcQ').value = '';
    if ($('ex-fcA')) $('ex-fcA').value = '';
    renderFlashcards();
    showNotice('Flashcard added');
  },

  pSet(mins) {
    clearInterval(state.pomoTimer);
    state.pomoTimer = null;
    state.pomoPreset = mins;
    state.pomoSeconds = mins * 60;
    renderPomo();
  },
  pToggle() {
    if (state.pomoTimer) {
      clearInterval(state.pomoTimer);
      state.pomoTimer = null;
      renderPomo();
      return;
    }
    state.pomoTimer = setInterval(() => {
      state.pomoSeconds -= 1;
      if (state.pomoSeconds <= 0) {
        clearInterval(state.pomoTimer);
        state.pomoTimer = null;
        state.pomoSeconds = state.pomoPreset * 60;
        showNotice('Pomodoro complete');
      }
      renderPomo();
    }, 1000);
    renderPomo();
  },

  addGpa() {
    const code = ($('ex-gC')?.value || '').trim().toUpperCase();
    const credits = Math.max(1, Number($('ex-gCr')?.value) || 3);
    const grade = Number($('ex-gG')?.value) || 0;
    if (!code) return;
    state.gpa.push({ code, credits, grade });
    writeJson(GPA_KEY, state.gpa);
    if ($('ex-gC')) $('ex-gC').value = '';
    renderGpa();
  },

  addPlan() {
    const day = $('ex-plD')?.value || 'Mon';
    const priority = $('ex-plP')?.value || 'Normal';
    const task = ($('ex-plT')?.value || '').trim();
    if (!task) return;
    state.plan.push({ day, priority, task });
    writeJson(PLAN_KEY, state.plan);
    if ($('ex-plT')) $('ex-plT').value = '';
    renderPlan();
  },

  saveProf() {
    state.profile = {
      name: ($('ex-pN')?.value || 'Student').trim() || 'Student',
      initials: ($('ex-pI')?.value || 'ST').trim().toUpperCase().slice(0, 3) || 'ST',
      reg: ($('ex-pR')?.value || '').trim(),
      program: ($('ex-pPr')?.value || '').trim(),
      uni: ($('ex-pU')?.value || 'University of Astral').trim() || 'University of Astral',
    };
    writeJson(PROFILE_KEY, state.profile);
    renderProfile();
    showNotice('Profile saved');
  },

  addBookmark() {
    const note = prompt('Enter study note or bookmark:');
    if (!note || !note.trim()) return;
    state.bookmarks.unshift(note.trim());
    writeJson(BM_KEY, state.bookmarks);
    renderBookmarks();
  },

  exportBackup() {
    const payload = {
      profile: state.profile,
      history: state.history,
      mastered: state.mastered,
      flashcards: state.flashcards,
      gpa: state.gpa,
      plan: state.plan,
      bookmarks: state.bookmarks,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'forge-exam-backup.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  },

  resetAll() {
    [HISTORY_KEY, MASTERED_KEY, FC_KEY, GPA_KEY, PLAN_KEY, BM_KEY].forEach((k) => localStorage.removeItem(k));
    state.history = [];
    state.mastered = [];
    state.flashcards = DEFAULT_FLASHCARDS.slice();
    state.gpa = [];
    state.plan = [];
    state.bookmarks = [];
    renderFlashcards();
    renderGpa();
    renderPlan();
    renderBookmarks();
    renderPacks();
    renderStats();
    showNotice('Exam data reset');
  },
};

window.ForgeExam = ForgeExam;
