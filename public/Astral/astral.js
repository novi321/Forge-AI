const HISTORY_KEY = 'astral_history';
const MASTERED_KEY = 'astral_mastered';

function readJson(key, fallback) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key));
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function makeLobbyCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

const state = {
  history: readJson(HISTORY_KEY, []),
  mastered: readJson(MASTERED_KEY, []),
  lobbies: {},
  rtdbReady: false,
  activeLobby: null,
  activeExam: null,
  tutorHistory: [],
  unsubscribeLobbies: null,
  eventsBound: false,
};

function $(id) {
  return document.getElementById(id);
}

function showNotice(msg) {
  if (typeof window.tt === 'function') {
    window.tt(msg);
    return;
  }
  const el = $('ex-toast');
  if (!el) return;
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(el._timer);
  el._timer = setTimeout(() => {
    el.hidden = true;
  }, 2400);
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

export function bindExamFoolscap(composerEl, toggleBtnEl) {
  if (!composerEl || composerEl.dataset.foolscapBound === '1') return;
  composerEl.dataset.foolscapBound = '1';

  const enterFoolscap = () => composerEl.classList.add('foolscap-active');
  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
      composerEl.classList.remove('foolscap-fullscreen', 'foolscap-active');
      return;
    }
    composerEl.classList.toggle('foolscap-fullscreen');
    if (composerEl.classList.contains('foolscap-fullscreen')) {
      composerEl.requestFullscreen?.().catch(() => {});
    } else {
      composerEl.classList.remove('foolscap-active');
    }
  };

  composerEl.addEventListener('focusin', enterFoolscap);
  toggleBtnEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleFullscreen();
  });
}

async function waitForSync(timeoutMs = 3500) {
  const start = Date.now();
  while (!window.ForgeSync && Date.now() - start < timeoutMs) {
    await new Promise((r) => setTimeout(r, 100));
  }
  return window.ForgeSync || null;
}

function switchHubTab(tabName) {
  const hub = $('examHub');
  if (!hub || !tabName) return;
  hub.querySelectorAll('[data-ex-tab], [data-tab]').forEach((btn) => {
    const t = btn.dataset.exTab || btn.dataset.tab;
    btn.classList.toggle('active', t === tabName);
    btn.classList.toggle('on', t === tabName);
  });
  hub.querySelectorAll('[data-ex-panel], .ex-panel').forEach((panel) => {
    const p = panel.dataset.exPanel || panel.id?.replace(/^ex-panel-/, '');
    if (p) panel.hidden = p !== tabName;
  });
}

function renderLobbies() {
  const listEl = $('ex-lobbyList');
  if (!listEl) return;
  const entries = Object.values(state.lobbies || {}).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  if (!entries.length) {
    listEl.innerHTML = '<div class="ex-empty">No scheduled exams.</div>';
    return;
  }
  listEl.innerHTML = entries.map((l) => {
    const participants = Object.values(l.participants || {});
    const names = participants.map((p) => p.name).filter(Boolean).join(', ') || l.hostName || 'Host';
    return `
      <div class="ex-lobby-card" data-code="${String(l.code || '')}">
        <div><strong>${String(l.topic || 'Exam')}</strong> — <span>${String(l.code || '')}</span></div>
        <div class="ex-muted">${String(l.date || '')} ${String(l.time || '')} · ${names}</div>
        <button type="button" class="ex-join-row" data-join-code="${String(l.code || '')}">Join Lobby</button>
      </div>
    `;
  }).join('');
}

async function initLobbySync() {
  const sync = await waitForSync();
  if (!sync || typeof sync.watchLobbies !== 'function') {
    showNotice('Realtime Database not configured');
    return;
  }
  state.unsubscribeLobbies?.();
  state.unsubscribeLobbies = sync.watchLobbies((lobbies, ready) => {
    state.rtdbReady = Boolean(ready);
    state.lobbies = lobbies || {};
    renderLobbies();
  });
}

async function publishExamLobby() {
  const hostName = ($('ex-pubStudent')?.value || 'Student').trim() || 'Student';
  const topic = ($('ex-pubTopic')?.value || '').trim();
  const date = ($('ex-pubDate')?.value || '').trim();
  const time = ($('ex-pubTime')?.value || '').trim();
  if (!topic) {
    showNotice('Enter a topic first');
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
    const codeInput = $('ex-joinCode');
    if (codeInput) codeInput.value = code;
    showNotice(`Published lobby ${code}`);
  } catch (err) {
    showNotice(err?.message || 'Publish failed');
  }
}

async function joinExamLobby(overrideCode = '') {
  const rawCode = overrideCode || $('ex-joinCode')?.value || '';
  const studentName = ($('ex-joinName')?.value || $('ex-pubStudent')?.value || 'Student').trim() || 'Student';
  const code = String(rawCode).trim().toUpperCase();
  if (!code) {
    showNotice('Enter a lobby code');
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
    const statusEl = $('ex-lobbyStatus');
    if (statusEl) {
      statusEl.textContent = `${lobby.topic} · ${code} · READY`;
    }
    showNotice(`Joined ${code}`);
  } catch (err) {
    showNotice(err?.message || 'Join failed');
  }
}

function parseExamJson(rawText) {
  const cleaned = String(rawText || '').replace(/```json|```/gi, '').trim();
  const match = cleaned.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return JSON.parse(match[0]);
  } catch {
    return null;
  }
}

function renderExamQuestions(exam) {
  const mount = $('ex-examQuestions');
  if (!mount) return;
  const qs = Array.isArray(exam?.questions) ? exam.questions : [];
  if (!qs.length) {
    mount.innerHTML = `<pre class="ex-raw">${String(exam?.raw || '')}</pre>`;
    return;
  }
  mount.innerHTML = qs.map((q, idx) => `
    <div class="ex-q-card" data-qid="${String(q.id || `q${idx + 1}`)}">
      <div class="ex-q-title">Q${idx + 1} (${String(q.type || 'short').toUpperCase()})</div>
      <div class="ex-q-prompt">${String(q.prompt || '')}</div>
      <textarea class="ex-answer-input" data-ans="${idx}" rows="3" placeholder="Write your derivation or answer..."></textarea>
    </div>
  `).join('');
}

async function startTopicExam(topic, subject = 'General') {
  const timerEl = $('ex-countdown');
  switchHubTab('hall');
  showNotice(`Generating ${topic} exam...`);

  const fetchPromise = fetch('/api/exam/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ topic, subject, count: 8 }),
  }).then(async (r) => {
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d?.error || `HTTP ${r.status}`);
    return d;
  });

  await runExamCountdown('Generating exam', (left, label) => {
    if (timerEl) timerEl.textContent = `${label}: ${left}s`;
  });

  try {
    const data = await fetchPromise;
    const parsed = parseExamJson(data?.examRaw || data?.text || '') || {
      title: `${topic} Exam`,
      questions: [],
      raw: data?.text || '',
    };
    state.activeExam = { topic, subject, ...parsed, startedAt: Date.now() };
    if ($('ex-examTitle')) $('ex-examTitle').textContent = parsed.title || `${topic} Exam`;
    renderExamQuestions(state.activeExam);
  } catch (err) {
    showNotice(err?.message || 'Exam generation failed');
  }
}

async function submitExam() {
  if (!state.activeExam) return;
  const timerEl = $('ex-countdown');
  const answers = [...document.querySelectorAll('[data-ans]')].map((el) => el.value || '');

  await runExamCountdown('Reviewing submission', (left, label) => {
    if (timerEl) timerEl.textContent = `${label}: ${left}s`;
  });

  const record = {
    id: `ex_${Date.now().toString(36)}`,
    topic: state.activeExam.topic,
    subject: state.activeExam.subject,
    title: state.activeExam.title,
    answers,
    submittedAt: Date.now(),
  };
  state.history.unshift(record);
  writeJson(HISTORY_KEY, state.history.slice(0, 50));

  window.ForgeSync?.saveAll?.({
    chats: readJson('fm_c', []),
    examHistory: state.history,
    masteredTopics: state.mastered,
  }).catch(() => {});

  if ($('ex-reviewBox')) {
    $('ex-reviewBox').textContent = `Submitted "${record.title}" (${answers.length} responses saved).`;
  }
  showNotice('Exam submitted and backed up');
}

async function sendTutorMessage() {
  const input = $('ex-tutorInput');
  const log = $('ex-tutorLog');
  const prompt = (input?.value || '').trim();
  if (!prompt || !log) return;

  input.value = '';
  const userRow = document.createElement('div');
  userRow.className = 'ex-msg user';
  userRow.textContent = prompt;
  log.appendChild(userRow);

  const botRow = document.createElement('div');
  botRow.className = 'ex-msg bot';
  botRow.textContent = 'Thinking...';
  log.appendChild(botRow);

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt,
        history: state.tutorHistory.slice(-8),
        mode: 'standard',
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || `HTTP ${res.status}`);
    }
    const reply = String(data?.text ?? data?.reply ?? '').trim() || 'Empty response.';
    botRow.textContent = reply;
    state.tutorHistory.push({ role: 'user', text: prompt }, { role: 'assistant', text: reply });
  } catch (err) {
    botRow.textContent = `Error: ${err?.message || 'Tutor request failed'}`;
  }
}

function bindEvents() {
  const hub = $('examHub');
  if (!hub) return;

  if (!state.eventsBound) {
    state.eventsBound = true;

    hub.addEventListener('click', (e) => {
      const target = e.target.closest('button, [data-join-code], [data-topic-action], [data-ex-tab], [data-tab], [data-action]');
      if (!target || !hub.contains(target)) return;

      const tab = target.dataset.exTab || target.dataset.tab;
      if (tab) {
        switchHubTab(tab);
        return;
      }

      if (target.dataset.joinCode) {
        joinExamLobby(target.dataset.joinCode);
        return;
      }

      const topic = target.dataset.topic || target.closest('[data-topic]')?.dataset.topic || '';
      const subject = target.dataset.subject || target.closest('[data-subject]')?.dataset.subject || 'General';
      const topicAction = target.dataset.topicAction;
      if (topicAction === 'start-exam') {
        startTopicExam(topic, subject);
        return;
      }
      if (topicAction === 'study') {
        switchHubTab('tutor');
        const input = $('ex-tutorInput');
        if (input) {
          input.value = `Teach me ${topic} (${subject}) from fundamentals to exam-level proofs.`;
          sendTutorMessage();
        }
        return;
      }
      if (topicAction === 'mastered') {
        ForgeExam.markMastered(topic);
        return;
      }

      const action = target.dataset.action || target.id;
      if (action === 'ex-publishBtn' || action === 'publish') publishExamLobby();
      else if (action === 'ex-joinBtn' || action === 'join') joinExamLobby();
      else if (action === 'ex-tutorSend' || action === 'tutor-send') sendTutorMessage();
      else if (action === 'ex-submitExam' || action === 'submit-exam') submitExam();
      else if (action === 'ex-closeBtn' || action === 'close') ForgeExam.close();
    });

    hub.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && e.target?.id === 'ex-tutorInput') {
        e.preventDefault();
        sendTutorMessage();
      }
    });
  }

  bindExamFoolscap($('ex-composer'), $('ex-fullscreenBtn'));
}

const ForgeExam = {
  open() {
    const hub = $('examHub');
    if (hub) {
      hub.hidden = false;
      hub.style.pointerEvents = 'auto';
    }
    bindEvents();
    initLobbySync();
  },
  close() {
    const hub = $('examHub');
    if (hub) hub.hidden = true;
  },
  closeTutor() {
    const screen = $('ex-tutorScreen');
    if (screen) screen.hidden = true;
  },
  startExam: startTopicExam,
  submitExam,
  markMastered(topic) {
    if (!topic) return;
    if (!state.mastered.includes(topic)) {
      state.mastered.push(topic);
      writeJson(MASTERED_KEY, state.mastered);
      window.ForgeSync?.saveAll?.({
        chats: readJson('fm_c', []),
        examHistory: state.history,
        masteredTopics: state.mastered,
      }).catch(() => {});
    }
    showNotice(`Marked ${topic} as mastered`);
  },
};

window.ForgeExam = ForgeExam;
