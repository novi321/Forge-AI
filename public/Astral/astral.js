const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const LS = {
  g(k, d) {
    try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; }
  },
  s(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch {}
  },
  rm(k) {
    try { localStorage.removeItem(k); } catch {}
  }
};

const THEMES = [
  { id: 'parchment', n: 'Parchment' },
  { id: 'dark', n: 'Dark' },
  { id: 'midnight', n: 'Midnight' },
  { id: 'forest', n: 'Forest' }
];

const PACKS = [
  { id: 'med', f: 'Medicine & Health', c: 'ANA 112', t: 'Human Anatomy & Physiology', topics: ['Anatomical Terminology', 'Histology & Tissues', 'Skeletal & Muscular Systems', 'Cardiac Output & Circulation', 'Nervous System & Synapses'] },
  { id: 'eng', f: 'Engineering', c: 'ENG 210', t: 'Calculus, ODEs & Mechanics', topics: ['Integration Techniques', 'Second-Order Linear ODEs', 'Eigenvalues & Matrices', 'Thermodynamics & Carnot Cycle', 'Fluid Statics & Bernoulli'] },
  { id: 'cs', f: 'Computing & CS', c: 'CSC 214', t: 'Algorithms & Systems', topics: ['Data Structures & Trees', 'Dynamic Programming', 'Graph Shortest Paths', 'Operating Systems Scheduling', 'Database Normalization'] },
  { id: 'law', f: 'Law', c: 'LAW 202', t: 'Constitutional Law & Jurisprudence', topics: ['Separation of Powers', 'Judicial Review', 'Bill of Rights', 'Statutory Interpretation', 'Natural Law vs Positivism'] },
  { id: 'ecn', f: 'Economics & Finance', c: 'ECF 220', t: 'Corporate Finance & Econometrics', topics: ['Capital Structure & WACC', 'Net Present Value (NPV)', 'IS-LM Monetary Policy', 'Elasticity & Market Equilibrium', 'Regression Analysis'] },
  { id: 'edu', f: 'Education', c: 'EDF 104', t: 'Foundations of Education', topics: ['Foundations of Education', 'Indigenous Education & CBC', 'Curriculum Design', 'Educational Psychology', 'Assessment & Evaluation'] },
  { id: 'sci', f: 'Pure Sciences', c: 'PHY 208', t: 'Physics, Chemistry & Statistics', topics: ['Carnot Efficiency & Entropy', 'Sample Variance & SD', 'Organic Reaction Mechanisms', 'Electromagnetism & Maxwell', 'Probability Distributions'] }
];

const NOTES = {
  'Integration Techniques': { eq: '∫(3x²−4x+5)dx=x³−2x²+5x+C', ex: 'Differentiate to verify.' },
  'Second-Order Linear ODEs': { eq: 'y″−5y′+6y=0,y(0)=3,y′(0)=7⇒y=2e²ˣ+e³ˣ', ex: 'r²−5r+6=0⇒r=2,3.' },
  'Eigenvalues & Matrices': { eq: 'det(A−λI)=0,Av=λv', ex: 'Eigenvector keeps direction.' },
  'Cardiac Output & Circulation': { eq: 'CO=HR×SV', ex: '72×70=5040mL/min=5.04L/min.' },
  'Capital Structure & WACC': { eq: 'WACC=(E/V)Re+(D/V)Rd(1−T)', ex: 'E=60M,D=40M,Re=12%,Rd=6%,T=25%⇒9.0%.' },
  'Carnot Efficiency & Entropy': { eq: 'η=1−(T_C/T_H)Kelvin', ex: '600K,300K⇒50%.' },
  'Sample Variance & SD': { eq: 's²=Σ(xᵢ−x̄)²/(n−1)', ex: '{4,6,8,10,12}:s²=10,s≈3.162.' }
};

function buildQs(topic, n) {
  const t = (topic || '').toLowerCase();
  let pool;
  if (/calc|ode|eigen|integral|math/.test(t)) {
    pool = [
      { t: 'Integration & Verification', m: 20, p: 'Evaluate ∫(3x²−4x+5)dx and verify by differentiation.', kw: ['x³', 'x^3', '2x²', '2x^2', '5x', '+c'], s: 'x³−2x²+5x+C. Derivative: 3x²−4x+5.' },
      { t: 'Second-Order Linear ODE', m: 25, p: 'Solve y″−5y′+6y=0 given y(0)=3,y′(0)=7.', kw: ['r=2', 'r=3', '2e', 'e³', 'e^3'], s: 'r²−5r+6=0⇒r=2,3. y=2e²ˣ+e³ˣ.' },
      { t: 'Eigenvalues & Characteristic Eq', m: 20, p: 'Define eigenvalues/eigenvectors and state characteristic equation.', kw: ['det', 'av', 'λv', 'characteristic'], s: 'Av=λv with det(A−λI)=0.' },
      { t: 'Mean Value Theorem', m: 15, p: 'State conditions and conclusion of MVT on [a,b].', kw: ['continuous', 'differentiable', 'f(b)-f(a)'], s: 'Continuous [a,b], differentiable (a,b)⇒∃c:f′(c)=[f(b)−f(a)]/(b−a).' }
    ];
  } else if (/wacc|finance|econ|npv/.test(t)) {
    pool = [
      { t: 'WACC Computation', m: 25, p: 'E=60M(Re=12%),D=40M(Rd=6%),T=25%. Calculate WACC.', kw: ['60', '40', '7.2', '1.8', '9%', '9.0'], s: '(0.6)(12%)+(0.4)(6%)(0.75)=7.2%+1.8%=9.0%.' },
      { t: 'NPV vs IRR', m: 20, p: 'Compare NPV and IRR for mutually exclusive projects.', kw: ['discount', 'reinvestment', 'npv', 'scale'], s: 'NPV assumes reinvestment at WACC.' },
      { t: 'IS-LM Monetary Policy', m: 20, p: 'Explain expansionary monetary policy on output and interest rates.', kw: ['lm', 'right', 'interest', 'gdp', 'output'], s: 'LM shifts right→lower rates→higher investment and GDP.' }
    ];
  } else if (/thermo|carnot|entropy|phys|stat|var/.test(t)) {
    pool = [
      { t: 'Carnot Efficiency', m: 25, p: 'Max efficiency of Carnot engine between 600K and 300K.', kw: ['300', '600', '0.5', '50%', 'kelvin'], s: 'η=1−300/600=50%.' },
      { t: 'Sample Variance & SD', m: 20, p: 'Compute mean, sample variance, SD of {4,6,8,10,12}.', kw: ['8', '10', '3.16', 'n-1'], s: 'Mean=8,s²=40/4=10,s≈3.162.' },
      { t: 'Clausius & Entropy', m: 20, p: 'State Clausius statement and ΔS in irreversible adiabatic.', kw: ['clausius', 'cold', 'hot', 'entropy', 'increase'], s: 'Heat cannot flow cold→hot; ΔS>0.' }
    ];
  } else if (/anat|physio|cardio|nervous|med/.test(t)) {
    pool = [
      { t: 'Cardiac Output', m: 25, p: 'Compute CO for HR=72,SV=70mL/beat in L/min and explain preload.', kw: ['72', '70', '5040', '5.04', 'preload'], s: 'CO=72×70=5040mL/min=5.04L/min.' },
      { t: 'Homeostasis Feedback', m: 20, p: 'Outline three components of negative feedback loop.', kw: ['receptor', 'control', 'effector', 'negative'], s: 'Receptor→Control Center→Effector.' },
      { t: 'Synaptic Transmission', m: 20, p: 'Describe neurotransmitter release at chemical synapse.', kw: ['calcium', 'vesicle', 'cleft', 'receptor'], s: 'Ca²⁺ influx triggers exocytosis.' }
    ];
  } else {
    pool = [
      { t: `Foundations of ${topic}`, m: 20, p: `Define ${topic} and explain three core principles.`, kw: ['define', 'principle', 'context', 'example'], s: 'Formal definition, three principles, applied example.' },
      { t: 'Critical Evaluation', m: 25, p: `Evaluate two strengths and one limitation of ${topic}.`, kw: ['strength', 'limitation', 'evidence', 'however'], s: 'Evidence-backed arguments and synthesis.' },
      { t: 'Applied Design', m: 20, p: `Design a framework applying ${topic} to a real problem.`, kw: ['objective', 'step', 'method', 'evaluat'], s: 'Objectives, phased steps, risk controls.' }
    ];
  }
  return pool.slice(0, n).map((q, i) => ({ ...q, id: `Q${i + 1}`, ans: '' }));
}

/* Accounts keyed by phone number */
const ACC_KEY = 'fg3_acc';
const LAST_KEY = 'fg3_last';
const allAccounts = () => LS.g(ACC_KEY, {});
const saveAccounts = a => LS.s(ACC_KEY, a);

let S = {
  prof: null,
  theme: LS.g('fg2_th', 'parchment'),
  rev: [],
  bm: [],
  res: [],
  multi: [],
  chat: [],
  cards: [
    { q: 'WACC Formula?', a: '(E/V)Re+(D/V)Rd(1−T)' },
    { q: 'Carnot Efficiency?', a: 'η=1−T_C/T_H (Kelvin)' },
    { q: 'Cardiac Output?', a: 'CO=HR×SV' }
  ],
  gpa: [],
  plan: [],
  fac: 'All',
  rFlt: 'all',
  act: null,
  actLob: null,
  exInt: null,
  lobInt: null,
  fcI: 0,
  fcFlip: false,
  fsComposer: null,
  files: [],
  scratch: ''
};

const saveUser = () => {
  if (!S.prof) return;
  const a = allAccounts();
  a[S.prof.phone] = {
    prof: S.prof, rev: S.rev, bm: S.bm, res: S.res, multi: S.multi,
    chat: S.chat, cards: S.cards, gpa: S.gpa, plan: S.plan, files: S.files
  };
  saveAccounts(a);
};

const save = () => {
  LS.s('fg2_th', S.theme);
  saveUser();
};

let tId;
const toast = m => {
  const e = $('toast');
  if (!e) return;
  e.textContent = m;
  e.hidden = false;
  clearTimeout(tId);
  tId = setTimeout(() => { e.hidden = true; }, 2400);
};

const cycleTheme = () => {
  const i = THEMES.findIndex(t => t.id === S.theme);
  const n = THEMES[(i + 1) % THEMES.length];
  S.theme = n.id;
  document.documentElement.dataset.theme = S.theme;
  save();
  toast('Theme: ' + n.n);
  if (!$('v-settings').hidden) renderThemes();
};

/* Auth */
function authMode(m) {
  $('auth-reg').hidden = m !== 'reg';
  $('auth-log').hidden = m !== 'log';
  $('as-reg').classList.toggle('on', m === 'reg');
  $('as-log').classList.toggle('on', m === 'log');
}

function normPhone(p) {
  return String(p || '').replace(/[^\d+]/g, '');
}

function createAccount() {
  const n = $('aName').value.trim();
  const r = $('aReg').value.trim();
  const c = $('aCourse').value.trim();
  const p = normPhone($('aPhone').value);
  if (!n || !r || !c || !p) return toast('Fill all fields.');
  const accs = allAccounts();
  if (accs[p]) return toast('Phone already registered. Log in.');
  accs[p] = {
    prof: {
      name: n, reg: r, prog: c, phone: p,
      uni: 'UNIVERSITY OF ASTRAL',
      init: n.split(/\s+/).map(x => x[0]).join('').slice(0, 2).toUpperCase() || 'ST'
    },
    rev: [], bm: [], res: [], multi: [], chat: [],
    cards: [
      { q: 'WACC Formula?', a: '(E/V)Re+(D/V)Rd(1−T)' },
      { q: 'Carnot Efficiency?', a: 'η=1−T_C/T_H (Kelvin)' },
      { q: 'Cardiac Output?', a: 'CO=HR×SV' }
    ],
    gpa: [], plan: [], files: []
  };
  saveAccounts(accs);
  LS.s(LAST_KEY, p);
  loadUser(p);
  enterApp();
  toast('Account created.');
}

function loginAccount() {
  const p = normPhone($('lPhone').value);
  if (!p) return toast('Enter phone number.');
  const accs = allAccounts();
  if (!accs[p]) return toast('No account. Create one.');
  LS.s(LAST_KEY, p);
  loadUser(p);
  enterApp();
  toast('Welcome back.');
}

function loadUser(p) {
  const a = allAccounts()[p];
  if (!a) return;
  S.prof = a.prof;
  S.rev = a.rev || [];
  S.bm = a.bm || [];
  S.res = a.res || [];
  S.multi = a.multi || [];
  S.chat = a.chat || [];
  S.cards = a.cards || [];
  S.gpa = a.gpa || [];
  S.plan = a.plan || [];
  S.files = a.files || [];
}

function enterApp() {
  $('authScreen').hidden = true;
  $('appHdr').hidden = false;
  $('bnav').hidden = false;
  $('appMain').hidden = false;
  renderNewExamForm();
  renderHome();
  renderPacks();
  tab('home');
}

function logout() {
  saveUser();
  LS.rm(LAST_KEY);
  S.prof = null;
  $('appMain').hidden = true;
  $('appHdr').hidden = true;
  $('bnav').hidden = true;
  $('authScreen').hidden = false;
  authMode('log');
  toast('Logged out');
}

/* Tabs */
function tab(t) {
  ['home', 'hall', 'tutor', 'multi', 'packs', 'settings'].forEach(k => {
    const el = $('v-' + k);
    if (el) el.hidden = k !== t;
  });
  document.querySelectorAll('#bnav button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
  if (t === 'home') renderHome();
  if (t === 'hall') hv(S.act ? 'paper' : 'new');
  if (t === 'tutor') renderTutor();
  if (t === 'multi') renderMulti();
  if (t === 'packs') renderPacks();
  if (t === 'settings') { tv('prof'); renderProf(); }
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function hv(v) {
  ['new', 'paper', 'res'].forEach(k => {
    $('hp-' + k).hidden = k !== v;
    $('hs-' + k).classList.toggle('on', k === v);
  });
  if (v === 'new') renderNewExamForm();
  if (v === 'paper') renderPaper();
  if (v === 'res') renderRes($('hp-res'));
}

function mv(v) {
  ['pub', 'lob'].forEach(k => {
    $('mp-' + k).hidden = k !== v;
    $('ms-' + k).classList.toggle('on', k === v);
  });
  if (v === 'lob') renderLobby();
}

function tv(v) {
  ['prof', 'acad', 'theme', 'data'].forEach(k => { $('tp-' + k).hidden = k !== v; });
  document.querySelectorAll('#tSeg button').forEach(b => b.classList.toggle('on', b.dataset.tv === v));
  if (v === 'acad') { renderGpa(); renderCert(); }
  if (v === 'theme') renderThemes();
}

/* Upload */
function handleFiles(fl) {
  [...fl].forEach(f => {
    if (f.type.startsWith('video/') || /\.(pdf|doc|docx|ppt|pptx)$/i.test(f.name)) {
      S.files.push({ n: f.name, s: (f.size / 1048576).toFixed(1) });
    } else {
      toast('Only documents/videos allowed.');
    }
  });
  $('fileInp').value = '';
  renderFiles();
  save();
}

function renderFiles() {
  const el = $('fileList');
  if (!el) return;
  el.innerHTML = S.files.map((f, i) => `
    <div class="file-row">
      <div><div class="sm" style="font-weight:700">${esc(f.n)}</div><div class="xs mut">${f.s} MB</div></div>
      <button type="button" class="btn bs" style="color:var(--red)" onclick="S.files.splice(${i},1);save();renderFiles()">×</button>
    </div>
  `).join('');
}

$('dropzone').addEventListener('dragover', e => { e.preventDefault(); $('dropzone').classList.add('drag'); });
$('dropzone').addEventListener('dragleave', () => $('dropzone').classList.remove('drag'));
$('dropzone').addEventListener('drop', e => { e.preventDefault(); $('dropzone').classList.remove('drag'); handleFiles(e.dataTransfer.files); });

/* Home (strictly up to Drop document or video) */
function renderHome() {
  if (!S.prof) return;
  $('hUni').textContent = S.prof.uni;
  $('hAv').textContent = S.prof.init;
  $('homeHi').textContent = S.prof.name;
  $('homeMeta').textContent = `${S.prof.reg} · ${S.prof.prog}`;
  const tot = PACKS.reduce((a, p) => a + p.topics.length, 0);
  const pct = tot ? Math.round(S.rev.length / tot * 100) : 0;
  $('hPct').textContent = pct + '%';
  $('hBar').style.width = pct + '%';
  $('kEx').textContent = S.res.length;
  $('kAvg').textContent = S.res.length ? Math.round(S.res.reduce((a, r) => a + r.pct, 0) / S.res.length) + '%' : '—';
  $('kLob').textContent = S.multi.length;
  $('kUsr').textContent = Math.max(1, S.multi.reduce((a, m) => a + m.peers.length, 0));
  renderFiles();
}

/* Exam */
function renderNewExamForm() {
  const el = $('hp-new');
  if (!el || el.dataset.fetching === '1') return;
  el.innerHTML = `
    <div class="card">
      <label class="xs mut" style="font-weight:700;display:block;margin-bottom:6px">EXAM TYPE</label>
      <div class="g2" style="margin-bottom:10px">
        <select id="exType"><option>Exam</option><option>CAT</option></select>
        <select id="exSem"><option>Semester 1</option><option>Semester 2</option></select>
      </div>
      <label class="xs mut" style="font-weight:700;display:block;margin-bottom:6px">YEAR OF STUDY</label>
      <div class="g2" style="margin-bottom:10px">
        <select id="exYr"><option>Year 1</option><option>Year 2</option><option>Year 3</option><option>Year 4</option></select>
        <input id="exCode" placeholder="Unit Code e.g. SMA 211">
      </div>
      <label class="xs mut" style="font-weight:700;display:block;margin-bottom:6px">TOPIC</label>
      <input id="exTopic" placeholder="Type any university topic..." style="margin-bottom:12px">
      <button type="button" class="btn pri full" onclick="fetchExam()">Fetch Exam</button>
    </div>
  `;
}

function fetchExam() {
  const topic = ($('exTopic')?.value || '').trim() || 'Foundations of Education';
  const type = $('exType')?.value || 'Exam';
  const sem = $('exSem')?.value || 'Semester 1';
  const yr = $('exYr')?.value || 'Year 1';
  const code = ($('exCode')?.value || '').trim() || 'AST 201';
  const el = $('hp-new');
  el.dataset.fetching = '1';
  el.innerHTML = `
    <div class="card" style="text-align:center;padding:40px">
      <div class="circ">
        <svg viewBox="0 0 84 84">
          <circle class="bgc" cx="42" cy="42" r="34"/>
          <circle class="fgc" cx="42" cy="42" r="34" stroke-dasharray="213.6" stroke-dashoffset="213.6" id="circF"/>
        </svg>
        <span id="circT">0%</span>
      </div>
      <h3>Fetching ${esc(type)} paper…</h3>
      <p class="sm mut">${esc(code)} · ${esc(sem)} · ${esc(yr)}</p>
    </div>
  `;
  let p = 0;
  const iv = setInterval(() => {
    p += 4;
    const f = $('circF');
    if (f) {
      f.style.strokeDashoffset = 213.6 * (1 - p / 100);
      $('circT').textContent = p + '%';
    }
    if (p >= 100) {
      clearInterval(iv);
      el.dataset.fetching = '0';
      renderNewExamForm();
      launchExam({ topic, code, type, sem, yr });
    }
  }, 40);
}

function launchExam(opts = {}) {
  const topic = (opts.topic || $('exTopic')?.value || 'Foundations of Education').trim();
  const heavy = /calc|ode|eigen|integral|math|wacc|npv|thermo|carnot|entropy|physics|algorithm|dynamic|variance|stat|mech|fluid/.test(topic.toLowerCase());
  const qCount = heavy ? 4 : 3;
  const mins = heavy ? 120 : 75;
  S.act = {
    topic,
    code: opts.code || 'AST 201',
    type: opts.type || 'Exam',
    sem: opts.sem || 'Semester 1',
    yr: opts.yr || 'Year 1',
    dur: mins,
    depth: 'University Degree Standard',
    rem: mins * 60,
    isRet: !!opts.isRet,
    rn: opts.isRet ? S.res.filter(r => r.title.toLowerCase() === topic.toLowerCase()).length : 0,
    qs: buildQs(topic, qCount),
    done: false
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
    if (S.act.rem === 0) { clearInterval(S.exInt); submitExam(); }
  }, 1000);
  tab('hall');
  hv('paper');
}

function renderPaper() {
  const ex = S.act;
  if (!ex) {
    $('hp-paper').innerHTML = `<div class="card" style="text-align:center;padding:28px"><p class="mut sm">No active exam.</p><button type="button" class="btn pri bs" style="margin-top:8px" onclick="hv('new')">New Exam</button></div>`;
    return;
  }
  const pgs = [[ex.qs[0]]];
  for (let i = 1; i < ex.qs.length; i += 2) pgs.push(ex.qs.slice(i, i + 2));
  const tot = pgs.length;
  const mx = ex.qs.reduce((a, q) => a + q.m, 0);
  const mm = String(Math.floor(ex.rem / 60)).padStart(2, '0');
  const ss = String(ex.rem % 60).padStart(2, '0');

  $('hp-paper').innerHTML = `
    <div class="exbar no-print">
      <div class="row"><span class="tmr" id="tPill">${mm}:${ss}</span><span class="xs">${ex.dur} min</span></div>
      <div class="row">
        <button type="button" class="btn bs" style="background:rgba(255,255,255,.15);color:#fff" onclick="window.print()">Print</button>
        <button type="button" class="btn bs pri" onclick="submitExam()">Submit</button>
      </div>
    </div>
    <div class="stack">
      ${pgs.map((qs, pi) => {
        const pn = pi + 1;
        return `
          <article class="sheet">
            ${pn === 1 ? `
              <div class="shdr">
                <div class="xs mut" style="letter-spacing:.12em;font-weight:700">UNIVERSITY EXAMINATION PAPER</div>
                <div style="display:flex;align-items:center;justify-content:center;gap:8px;margin:6px 0">
                  <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="#C87D28" stroke-width="1.6"><path d="M12 2L4 7v2h16V7l-8-5zM6 9v10M10 9v10M14 9v10M18 9v10M3 19h18v2H3z"/></svg>
                  <h2>${esc(S.prof.uni)}</h2>
                </div>
                <div style="font-weight:800">${esc(ex.code)} — ${esc(ex.topic)}${ex.isRet ? ' [RETAKE]' : ''}</div>
                <div class="smeta">
                  <div><strong>Candidate:</strong> ${esc(S.prof.name)}</div>
                  <div><strong>Reg No:</strong> ${esc(S.prof.reg)}</div>
                  <div><strong>Type:</strong> ${esc(ex.type)}</div>
                  <div><strong>Semester:</strong> ${esc(ex.sem)}</div>
                  <div><strong>Year:</strong> ${esc(ex.yr)}</div>
                  <div><strong>Time:</strong> ${ex.dur} Min</div>
                  <div><strong>Marks:</strong> ${mx}</div>
                  <div><strong>Standard:</strong> ${esc(ex.depth)}</div>
                </div>
              </div>
            ` : `
              <div class="srun"><span>${esc(S.prof.uni)} · ${esc(ex.code)}</span><span>${esc(ex.topic)}</span></div>
            `}
            ${qs.map(q => `
              <div class="qb">
                <div class="qh"><h3>${esc(q.id)} — ${esc(q.t)}</h3><span class="xs"><strong>[${q.m} marks]</strong></span></div>
                <p class="qp">${esc(q.p)}</p>
                <textarea class="qa" placeholder="Write your full solution..." oninput="setAns('${q.id}',this.value)">${esc(q.ans)}</textarea>
                <div class="row no-print" style="margin-top:7px">
                  <button type="button" class="btn bs" onclick="openFullComposer('${q.id}')">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>Fullscreen
                  </button>
                  <label class="cam-btn">
                    <svg viewBox="0 0 24 24"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>Camera
                    <input type="file" accept="image/*" capture="environment" hidden onchange="snapAns('${q.id}',this)">
                  </label>
                </div>
                ${q.img ? `<div style="margin-top:6px"><img src="${q.img}" style="max-height:120px;border-radius:8px;border:1px solid var(--bdr2)"></div>` : ''}
              </div>
            `).join('')}
            <footer class="sftr"><span>${pn === tot ? '— END —' : 'P.T.O.'}</span><span>Page ${pn}/${tot}</span></footer>
          </article>
        `;
      }).join('')}
    </div>
  `;
}

function setAns(id, v) {
  const q = S.act?.qs.find(x => x.id === id);
  if (q) q.ans = v;
}

function openFullComposer(id) {
  const q = S.act?.qs.find(x => x.id === id);
  if (!q) return;
  S.fsComposer = { id };
  document.body.insertAdjacentHTML('beforeend', `
    <textarea class="qa full" id="fsTa">${esc(q.ans)}</textarea>
    <button type="button" class="exit-fs" onclick="closeFs()"><svg viewBox="0 0 24 24"><path d="M9 21H3v-6M21 9V3h-6M3 21l7-7M21 3l-7 7"/></svg></button>
  `);
  $('fsTa').oninput = e => {
    q.ans = e.target.value;
    const t = document.querySelector(`.qa[oninput*="'${id}'"]`);
    if (t) t.value = e.target.value;
  };
}

function closeFs() {
  $('fsTa')?.remove();
  document.querySelector('.exit-fs')?.remove();
  S.fsComposer = null;
}

function snapAns(id, inp) {
  const f = inp.files && inp.files[0];
  if (!f) return;
  const q = S.act?.qs.find(x => x.id === id);
  if (!q) return;
  const r = new FileReader();
  r.onload = e => { q.img = e.target.result; renderPaper(); toast(`Photo attached to ${id}`); };
  r.readAsDataURL(f);
}

function submitExam() {
  const ex = S.act;
  if (!ex || ex.done) return;
  ex.done = true;
  clearInterval(S.exInt);
  $('hp-paper').innerHTML = `<div class="card" style="text-align:center;padding:36px"><div class="spin"></div><h3>Mr Forge is verifying…</h3></div>`;
  setTimeout(() => {
    let sc = 0, mx = 0;
    const qs = ex.qs.map(q => {
      mx += q.m;
      const t = (q.ans || '').toLowerCase();
      const wc = t.trim() ? t.trim().split(/\s+/).length : 0;
      const hits = q.kw.filter(k => t.includes(k)).length;
      const rat = wc === 0 ? 0 : Math.min(1, (q.kw.length ? hits / q.kw.length : 0.4) * 0.8 + Math.min(0.25, wc / 80 * 0.25));
      const aw = wc === 0 ? 0 : Math.max(1, Math.round(q.m * rat));
      sc += aw;
      return { ...q, aw, fb: wc === 0 ? 'No response.' : `${hits}/${q.kw.length} concepts verified.` };
    });
    const pct = mx ? Math.round(sc / mx * 100) : 0;
    const gr = pct >= 70 ? 'A' : pct >= 60 ? 'B' : pct >= 50 ? 'C' : pct >= 40 ? 'D' : 'F';
    const r = {
      id: 'r' + Date.now(), title: ex.topic, code: ex.code, type: ex.type, sem: ex.sem, yr: ex.yr,
      date: new Date().toISOString(), dur: ex.dur, isRet: ex.isRet, rn: ex.rn, score: sc, max: mx, pct, gr, qs
    };
    S.res.unshift(r);
    S.act = null;
    save();
    toast(r.isRet ? `Retake: ${pct}%` : `Verified: ${pct}%`);
    viewScript(r.id);
  }, 800);
}

function viewScript(id) {
  const r = S.res.find(x => x.id === id);
  if (!r) return;
  tab('hall');
  hv('paper');
  const pgs = [[r.qs[0]]];
  for (let i = 1; i < r.qs.length; i += 2) pgs.push(r.qs.slice(i, i + 2));
  const tot = pgs.length;
  $('hp-paper').innerHTML = `
    <div class="card btw no-print">
      <div class="row">
        <button type="button" class="btn bs" onclick="hv('res')">&larr; Results</button>
        ${r.isRet ? `<span class="bdg rt">Retake #${r.rn || 1}</span>` : '<span class="bdg">First Attempt</span>'}
        <span class="bdg gr">Verified</span>
      </div>
      <div class="row">
        <button type="button" class="btn bs" onclick="window.print()">Print PDF</button>
        <button type="button" class="btn bs pri" onclick="retake('${r.id}')">Retake</button>
      </div>
    </div>
    <div class="stack">
      ${pgs.map((qs, pi) => {
        const pn = pi + 1;
        return `
          <article class="sheet">
            ${pn === 1 ? `
              <div class="shdr">
                <div style="display:flex;align-items:center;justify-content:center;gap:8px">
                  <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="#C87D28" stroke-width="1.6"><path d="M12 2L4 7v2h16V7l-8-5zM6 9v10M10 9v10M14 9v10M18 9v10M3 19h18v2H3z"/></svg>
                  <h2>${esc(S.prof.uni)}</h2>
                </div>
                <div style="font-weight:800">${esc(r.title)}${r.isRet ? ' [RETAKE]' : ''}</div>
                <div class="smeta">
                  <div><strong>Candidate:</strong> ${esc(S.prof.name)}</div>
                  <div><strong>Score:</strong> ${r.score}/${r.max} (${r.pct}%)</div>
                  <div><strong>Grade:</strong> ${r.gr}</div>
                  <div><strong>Verified:</strong> Mr Forge</div>
                </div>
              </div>
            ` : `<div class="srun"><span>${esc(S.prof.uni)} · MARKED</span><span>${esc(r.code)}</span></div>`}
            ${qs.map(q => `
              <div class="qb">
                <div class="qh"><h3>${esc(q.id)} — ${esc(q.t)}</h3><span class="xs"><strong>${q.aw}/${q.m}</strong></span></div>
                <p class="qp">${esc(q.p)}</p>
                <div class="qans"><strong>Your Answer:</strong>\n${esc(q.ans || '—')}</div>
                <div class="qfb" style="margin-top:6px;padding:7px 10px;background:#FAF6EE;border:1px solid #E6DCCB;border-radius:6px;font-size:12px"><strong>Mr Forge:</strong> ${esc(q.fb)}</div>
                <div class="qsol"><strong>Worked Solution:</strong>\n${esc(q.s)}</div>
              </div>
            `).join('')}
            <footer class="sftr"><span>${pn === tot ? '— END OF SCRIPT —' : 'P.T.O.'}</span><span>Page ${pn}/${tot}</span></footer>
          </article>
        `;
      }).join('')}
    </div>
  `;
}

function retake(id) {
  const r = S.res.find(x => x.id === id);
  if (r) launchExam({ topic: r.title, code: r.code, type: r.type, sem: r.sem, yr: r.yr, isRet: true });
}

function renderRes(el) {
  const list = S.res.filter(r => S.rFlt === 'all' ? true : r.isRet);
  el.innerHTML = `
    <div class="flts">
      <button type="button" class="fp ${S.rFlt === 'all' ? 'on' : ''}" onclick="S.rFlt='all';renderRes($('hp-res'))">All (${S.res.length})</button>
      <button type="button" class="fp ${S.rFlt === 'ret' ? 'on' : ''}" onclick="S.rFlt='ret';renderRes($('hp-res'))">Retakes (${S.res.filter(r => r.isRet).length})</button>
    </div>
    ${list.map(r => {
      const p = !r.isRet ? null : S.res.find(x => x.id !== r.id && x.title === r.title && !x.isRet);
      const dl = p ? r.pct - p.pct : null;
      return `
        <div class="card">
          <div class="btw">
            <div>
              <div class="row" style="gap:5px">
                <span class="bdg sd">${esc(r.code)}</span>
                ${r.isRet ? `<span class="bdg rt">Retake #${r.rn || 1}</span>` : '<span class="bdg">First Attempt</span>'}
                ${dl !== null ? `<span class="bdg gr">${dl >= 0 ? '+' : ''}${dl}%</span>` : ''}
              </div>
              <h3 style="margin-top:3px">${esc(r.title)}</h3>
              <div class="xs mut">${new Date(r.date).toLocaleDateString()} · ${r.score}/${r.max} · Grade ${r.gr}${r.type ? ' · ' + esc(r.type) : ''}</div>
            </div>
            <div class="ui" style="font-size:21px;font-weight:800;color:var(--acc)">${r.pct}%</div>
          </div>
          <div class="row" style="margin-top:8px">
            <button type="button" class="btn bs dk" onclick="viewScript('${r.id}')">View Script</button>
            <button type="button" class="btn bs" onclick="retake('${r.id}')">Retake</button>
            <button type="button" class="btn bs" onclick="window.print()">Download PDF</button>
          </div>
        </div>
      `;
    }).join('') || '<div class="card"><p class="xs mut">No results yet.</p></div>'}
  `;
}

/* Tutor */
const tEl = $('tMsgs');
function scrollLatest(sm = false) {
  requestAnimationFrame(() => { tEl.scrollTo({ top: tEl.scrollHeight, behavior: sm ? 'smooth' : 'auto' }); });
}
function openTutor(pre) {
  tab('tutor');
  if (pre) { $('tIn').value = pre; sendTutor(); }
  else setTimeout(() => $('tIn').focus(), 60);
}
function closeTutor() { tab('home'); }

function renderTutor() {
  const w = $('tWrap');
  if (!S.chat.length) {
    w.innerHTML = `
      <div style="text-align:center;padding:24px 8px">
        <h2>Mr Forge</h2>
        <div class="g2" style="margin-top:14px;text-align:left">
          <button type="button" class="stbtn" onclick="$('tIn').value=this.textContent;sendTutor()">Solve y″ − 5y′ + 6y = 0, y(0)=3, y′(0)=7</button>
          <button type="button" class="stbtn" onclick="$('tIn').value=this.textContent;sendTutor()">Compute WACC: E=60M, D=40M, Re=12%, Rd=6%, T=25%</button>
          <button type="button" class="stbtn" onclick="$('tIn').value=this.textContent;sendTutor()">Cardiac Output for HR=72, SV=70</button>
          <button type="button" class="stbtn" onclick="$('tIn').value=this.textContent;sendTutor()">Carnot efficiency for 600 K and 300 K</button>
        </div>
      </div>
    `;
    return;
  }
  w.innerHTML = S.chat.map(m => m.r === 'u'
    ? `<div class="tm u"><div class="tb">${esc(m.t)}</div></div>`
    : `<div class="tm f"><div class="tb">${m.h}</div></div>`
  ).join('');
  scrollLatest();
}

function sendTutor() {
  const ta = $('tIn');
  const t = ta.value.trim();
  if (!t) return;
  S.chat.push({ r: 'u', t });
  ta.value = '';
  ta.style.height = 'auto';
  S.chat.push({ r: 'f', h: reply(t) });
  save();
  renderTutor();
  scrollLatest(true);
}

function clrTutor() { S.chat = []; save(); renderTutor(); toast('Chat cleared'); }

function expTutor() {
  const b = new Blob([S.chat.map(m => (m.r === 'u' ? 'You: ' : 'Mr Forge: ') + (m.t || m.h.replace(/<[^>]+>/g, ''))).join('\n\n')], { type: 'text/plain' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(b);
  a.download = 'forge-tutor.txt';
  a.click();
}

function snapTutorPhoto(inp) {
  const f = inp.files && inp.files[0];
  if (!f) return;
  S.chat.push({ r: 'u', t: `[Photo: ${f.name}]` });
  S.chat.push({ r: 'f', h: `<h4>Mr Forge</h4><p>Photo received. Type the step you want verified.</p>` });
  save();
  renderTutor();
  scrollLatest(true);
  inp.value = '';
}

function reply(q) {
  const l = q.toLowerCase();
  if (/5y|ode/.test(l)) return `<h4>Second-Order Linear ODE</h4><ul><li>Characteristic: <code>r²−5r+6=0</code>→<code>r=2,3</code></li><li><code>y=C₁e²ˣ+C₂e³ˣ</code></li><li>y(0)=3,y′(0)=7: <strong>y=2e²ˣ+e³ˣ</strong></li></ul>`;
  if (/wacc/.test(l)) return `<h4>WACC</h4><p><code>(0.6)(12%)+(0.4)(6%)(0.75)=7.2%+1.8%=9.0%</code></p>`;
  if (/cardiac|72/.test(l)) return `<h4>Cardiac Output</h4><p><code>CO=72×70=5040mL/min=5.04L/min</code></p>`;
  if (/carnot|600/.test(l)) return `<h4>Carnot Efficiency</h4><p><code>η=1−300/600=50%</code></p>`;
  if (/variance|sd/.test(l)) return `<h4>Sample Variance</h4><p>Mean=8,<code>s²=40/4=10</code>,<code>s≈3.162</code></p>`;
  return `<h4>Mr Forge</h4><ul><li>Define the core concept in <strong>${esc(q.slice(0, 55))}</strong> clearly.</li><li>Show every step.</li><li>Verify units and signs.</li></ul>`;
}

$('tIn').addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendTutor(); }
});

/* Multi */
function genCode() {
  const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 6; i++) s += c[Math.floor(Math.random() * c.length)];
  return s;
}

function publishMulti() {
  const host = S.prof.name;
  const topic = $('muTopic').value.trim();
  const d = $('muDate').value;
  const tm = $('muTime').value;
  if (!topic || !d || !tm) return toast('Enter topic, date, time.');
  const code = genCode();
  const dt = `${d}T${tm}`;
  S.multi.unshift({ code, host, topic, dt, peers: [host], cfg: { qCount: 3, mins: 75 } });
  S.actLob = code;
  save();
  renderMulti();
  mv('lob');
  toast(`Published! ${code}`);
}

function joinByCode() {
  const code = $('joinCode').value.trim().toUpperCase();
  const name = S.prof.name;
  const m = S.multi.find(x => x.code === code);
  if (!m) return toast('Code not found.');
  if (!m.peers.includes(name)) m.peers.push(name);
  S.actLob = code;
  save();
  mv('lob');
  toast(`Joined ${code}`);
}

function renderMulti() {
  if (!S.prof) return;
  if (!$('muDate').value) $('muDate').value = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
  const now = Date.now();
  S.multi = S.multi.filter(m => {
    const st = new Date(m.dt).getTime();
    if (st + 120000 < now && m.peers.includes(S.prof.name) && !m.started) return false;
    return true;
  });
  save();
  $('pubList').innerHTML = S.multi.map(m => `
    <div class="card">
      <div class="btw">
        <div>
          <div class="row" style="gap:5px"><span class="bdg am">${esc(m.code)}</span><span class="bdg sd">${m.peers.length} joined</span></div>
          <h3 style="margin-top:4px">${esc(m.topic)}</h3>
          <div class="xs mut">Host: ${esc(m.host)} · ${esc(m.dt.replace('T', ' '))}</div>
        </div>
        <button type="button" class="btn bs pri" onclick="S.actLob='${m.code}';mv('lob')">Open Lobby</button>
      </div>
    </div>
  `).join('') || '<div class="card"><p class="xs mut">No scheduled exams.</p></div>';
}

function enterLobbyExam(code) {
  const m = S.multi.find(x => x.code === code);
  if (!m) return;
  m.started = true;
  save();
  launchExam({ topic: m.topic, code: m.code });
}

function renderLobby() {
  clearInterval(S.lobInt);
  const m = S.multi.find(x => x.code === S.actLob) || S.multi[0];
  if (!m) {
    $('mp-lob').innerHTML = `<div class="card" style="text-align:center"><p class="mut sm">No lobby selected.</p><button type="button" class="btn pri bs" style="margin-top:8px" onclick="mv('pub')">Back</button></div>`;
    return;
  }
  const tick = () => {
    const diff = new Date(m.dt).getTime() - Date.now();
    const ready = diff <= 0;
    const tEl = $('lobTmr');
    const eBtn = $('lobGo');
    if (tEl) tEl.textContent = ready ? 'READY' : `${Math.floor(diff / 3600000)}h ${Math.floor(diff % 3600000 / 60000)}m ${Math.floor(diff % 60000 / 1000)}s`;
    if (eBtn) { eBtn.disabled = !ready; eBtn.style.opacity = ready ? '1' : '.5'; }
    if (ready && !m.notified) { m.notified = true; toast('Exam is ready!'); }
  };
  $('mp-lob').innerHTML = `
    <div class="card">
      <div class="btw"><span class="ey">WAITING LOBBY</span><button type="button" class="btn bs" onclick="mv('pub')">← All Exams</button></div>
      <h2 style="margin-top:4px">${esc(m.topic)}</h2>
      <div class="xs mut">Host: ${esc(m.host)} · ${esc(m.dt.replace('T', ' '))}</div>
      <div class="lobby-code">${esc(m.code)}</div>
      <div class="row" style="justify-content:center;margin-bottom:10px">
        <button type="button" class="btn bs" onclick="navigator.clipboard?.writeText('${m.code}');toast('Copied ${m.code}')">Copy Code</button>
      </div>
      <div class="xs mut" style="text-align:center;font-weight:700">TIME UNTIL EXAM</div>
      <div class="lobby-tmr" id="lobTmr">--</div>
      <div style="margin:12px 0">
        <div class="xs mut" style="font-weight:700;margin-bottom:6px">JOINED (${m.peers.length})</div>
        <div class="chips">${m.peers.map((p, i) => `<span class="pill">${esc(p)}${i === 0 ? ' · Host' : ''}</span>`).join('')}</div>
      </div>
      <button type="button" class="btn pri full" id="lobGo" disabled style="opacity:.5" onclick="enterLobbyExam('${m.code}')">Enter Exam Hall</button>
    </div>
  `;
  tick();
  S.lobInt = setInterval(tick, 1000);
}

/* Packs */
function aiSuggest(q) {
  const s = q.trim().toLowerCase();
  if (!s) return [];
  const out = [];
  PACKS.forEach(p => p.topics.forEach(t => { if (t.toLowerCase().includes(s)) out.push({ t, p: p.t, c: p.c, f: p.f }); }));
  return out.slice(0, 6);
}

function renderPacks() {
  $('pkBdg').textContent = `${S.rev.length} Mastered`;
  $('pkFlts').innerHTML = ['All', 'Medicine & Health', 'Engineering', 'Computing & CS', 'Law', 'Economics & Finance', 'Education', 'Pure Sciences']
    .map(f => `<button type="button" class="fp ${S.fac === f ? 'on' : ''}" onclick="S.fac='${f}';renderPacks()">${esc(f)}</button>`).join('');
  const q = $('pkQ').value.trim().toLowerCase();
  const sugg = q ? aiSuggest(q) : [];
  let html = '';
  if (q && sugg.length) {
    html += `<div class="card" style="background:var(--accs);border-color:var(--accb)"><div class="ey">AI Suggestions</div>${sugg.map(s => `<button type="button" class="btn bs full" style="margin-top:5px;justify-content:flex-start" onclick='askTutor(${JSON.stringify('Explain ' + s.t + ' step by step')})'>${esc(s.t)} <span class="xs mut">· ${esc(s.f)}</span></button>`).join('')}</div>`;
  }
  $('pkList').innerHTML = html + PACKS.filter(p => S.fac === 'All' || p.f === S.fac).map(p => `
    <div class="card">
      <h3>${esc(p.t)}</h3>
      <div class="xs mut">${esc(p.f)} · ${esc(p.c)}</div>
      <div class="chips">${p.topics.map(t => {
        const d = S.rev.includes(t);
        return `<button type="button" class="pill ${d ? 'done' : ''}" onclick='openNotes(${JSON.stringify(t)},${JSON.stringify(p.t)},${JSON.stringify(p.c)})'>${d ? '✓ ' : ''}${esc(t)}</button>`;
      }).join('')}</div>
    </div>
  `).join('');
  $('bmList').innerHTML = S.bm.map(n => `
    <div style="padding:7px 0;border-bottom:1px solid var(--bdr)">
      <div class="btw"><strong class="sm">${esc(n.t)}</strong><button type="button" class="btn bs" style="color:var(--red)" onclick="S.bm=S.bm.filter(x=>x.id!=='${n.id}');save();renderPacks()">×</button></div>
      <p class="xs mut">${esc(n.b)}</p>
    </div>
  `).join('') || '<p class="xs mut">No notes yet.</p>';
}

function askTutor(q) { tab('tutor'); $('tIn').value = q; sendTutor(); }
function addBookmark() {
  const t = prompt('Note title:');
  if (!t) return;
  const b = prompt('Summary:') || '';
  S.bm.unshift({ id: 'b' + Date.now(), t, b });
  save();
  renderPacks();
}

function openNotes(t, p, c) {
  const n = NOTES[t];
  const d = S.rev.includes(t);
  $('mdl').innerHTML = `
    <div class="btw">
      <div><div class="ey">${esc(c)} · ${esc(p)}</div><h2>${esc(t)}</h2></div>
      <button type="button" class="ibtn" onclick="$('mbg').hidden=true">✕</button>
    </div>
    ${n ? `<div class="eq">${esc(n.eq)}</div><p class="sm" style="margin:6px 0"><strong>Worked Example:</strong> ${esc(n.ex)}</p>` : `<p class="sm" style="margin:8px 0">Core notes for <strong>${esc(t)}</strong>.</p>`}
    <div class="row" style="margin-top:12px">
      <button type="button" class="btn bs ${d ? '' : 'pri'}" onclick='togRev(${JSON.stringify(t)},${JSON.stringify(p)},${JSON.stringify(c)})'>${d ? '✓ Mastered' : 'Mark Mastered'}</button>
      <button type="button" class="btn bs dk" onclick='$("mbg").hidden=true;askTutor(${JSON.stringify('Explain ' + t + ' step by step')})'>Ask Mr Forge</button>
      <button type="button" class="btn bs" onclick='$("mbg").hidden=true;launchExam({topic:${JSON.stringify(t)},code:${JSON.stringify(c)}})'>Start Exam</button>
    </div>
  `;
  $('mbg').hidden = false;
}

function togRev(t, p, c) {
  const i = S.rev.indexOf(t);
  if (i >= 0) S.rev.splice(i, 1);
  else S.rev.push(t);
  save();
  renderPacks();
  renderHome();
  openNotes(t, p, c);
}

/* Settings */
function renderProf() {
  if (!S.prof) return;
  $('pN').value = S.prof.name;
  $('pR').value = S.prof.reg;
  $('pCourse').value = S.prof.prog;
  $('pPhone').value = S.prof.phone;
  $('pU').value = S.prof.uni;
}

function saveProf() {
  const oldPhone = S.prof.phone;
  const np = normPhone($('pPhone').value) || oldPhone;
  const a = allAccounts();
  if (np !== oldPhone) {
    if (a[np]) return toast('Phone already in use.');
    a[np] = a[oldPhone] || {};
    delete a[oldPhone];
    saveAccounts(a);
    S.prof.phone = np;
    LS.s(LAST_KEY, np);
  }
  const name = $('pN').value.trim() || S.prof.name;
  S.prof = {
    ...S.prof,
    name,
    init: name.split(/\s+/).map(x => x[0]).join('').slice(0, 2).toUpperCase() || 'ST',
    reg: $('pR').value.trim(),
    prog: $('pCourse').value.trim(),
    uni: $('pU').value.trim() || 'UNIVERSITY OF ASTRAL'
  };
  save();
  renderHome();
  toast('Profile saved.');
}

function renderGpa() {
  let p = 0, c = 0;
  S.gpa.forEach(x => { p += x.g * x.cr; c += x.cr; });
  $('gpaVal').textContent = `CGPA: ${c ? (p / c).toFixed(2) : '0.00'}`;
  $('gpaTbl').innerHTML = `<tr><th>Course</th><th>Credits</th><th>Points</th><th></th></tr>` + S.gpa.map((x, i) => `
    <tr><td><strong>${esc(x.c)}</strong></td><td>${x.cr}</td><td>${x.g.toFixed(1)}</td><td><button type="button" class="btn bs" style="color:var(--red)" onclick="S.gpa.splice(${i},1);save();renderGpa()">×</button></td></tr>
  `).join('');
}

function addGpa() {
  const c = $('gC').value.trim();
  const cr = parseInt($('gCr').value, 10) || 3;
  const g = parseFloat($('gG').value);
  if (!c) return;
  S.gpa.push({ c, cr, g });
  $('gC').value = '';
  save();
  renderGpa();
}

function renderCert() {
  $('certCnt').textContent = `${S.res.length} Exams`;
  $('certList').innerHTML = S.res.map(r => `
    <div class="btw" style="padding:7px 0;border-bottom:1px solid var(--bdr)">
      <div><strong class="sm">${esc(r.title)}</strong><div class="xs mut">${r.pct}% · Grade ${r.gr} · ${new Date(r.date).toLocaleDateString()}</div></div>
      <div class="row">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="var(--acc)" stroke-width="1.6"><path d="M12 2L4 7v2h16V7l-8-5zM6 9v10M10 9v10M14 9v10M18 9v10M3 19h18v2H3z"/></svg>
        <button type="button" class="btn bs" onclick="viewScript('${r.id}')">View</button>
      </div>
    </div>
  `).join('') || '<p class="xs mut">No certificates yet.</p>';
}

function renderThemes() {
  $('themeList').innerHTML = THEMES.map(t => `<button type="button" class="pill ${S.theme === t.id ? 'done' : ''}" onclick="S.theme='${t.id}';document.documentElement.dataset.theme='${t.id}';save();renderThemes()">${esc(t.n)}</button>`).join('');
}

function exportBackup() {
  if (!S.prof) return;
  saveUser();
  const b = new Blob([JSON.stringify(allAccounts()[S.prof.phone], null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(b);
  a.download = 'forge-backup-' + S.prof.phone + '.json';
  a.click();
  toast('Backup exported.');
}

function resetAll() {
  if (confirm('Reset this account data?')) {
    const a = allAccounts();
    delete a[S.prof.phone];
    saveAccounts(a);
    LS.rm(LAST_KEY);
    location.reload();
  }
}

/* Protection (Main Hall) */
document.addEventListener('contextmenu', e => { if (!$('v-multi').hidden) e.preventDefault(); });
document.addEventListener('copy', e => { if (!$('v-multi').hidden) e.preventDefault(); });
document.addEventListener('cut', e => { if (!$('v-multi').hidden) e.preventDefault(); });
document.addEventListener('paste', e => { if (!$('v-multi').hidden) e.preventDefault(); });
document.addEventListener('dblclick', e => { if (!$('v-multi').hidden) e.preventDefault(); });
document.addEventListener('keydown', e => {
  if (!$('v-multi').hidden && (e.key === 'PrintScreen' || (e.ctrlKey && e.shiftKey && e.key === 'S'))) {
    e.preventDefault();
    toast('Screenshots disabled in Main Hall');
  }
});

/* Boot */
document.documentElement.dataset.theme = S.theme;
const lastPhone = LS.g(LAST_KEY, null);
if (lastPhone && allAccounts()[lastPhone]) {
  loadUser(lastPhone);
  enterApp();
}

