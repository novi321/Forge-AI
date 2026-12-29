import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getDatabase, ref, set, get } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyB5dDxKU5yogpbrradvLJhqg7KRg8eBK_w",
  authDomain: "astral-technologies.firebaseapp.com",
  databaseURL: "https://astral-technologies-default-rtdb.firebaseio.com/",
  projectId: "astral-technologies",
  storageBucket: "astral-technologies.firebasestorage.app",
  messagingSenderId: "830947170418",
  appId: "1:830947170418:web:397bf5ad82cc799972caeb",
  measurementId: "G-NZ00292F1D"
};

const CLOUDINARY = {
  cloudName: "iiu9xncx",
  uploadPreset: "novi_uploads"
};

const db = getDatabase(initializeApp(firebaseConfig));

const ForgeCloud = {
  async uploadMedia(file) {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("upload_preset", CLOUDINARY.uploadPreset);
    const r = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY.cloudName}/auto/upload`, {
      method: "POST",
      body: fd
    });
    if (!r.ok) throw new Error("Cloudinary upload failed");
    return r.json();
  },
  async saveExamResult(uid, res) {
    await set(ref(db, `forge/results/${uid}/${res.id}`), res);
  },
  async loadExamResults(uid) {
    const s = await get(ref(db, `forge/results/${uid}`));
    return s.exists() ? Object.values(s.val()) : [];
  },
  async saveLobby(lobby) {
    await set(ref(db, `forge/lobbies/${lobby.code}`), lobby);
  },
  async loadLobby(code) {
    const s = await get(ref(db, `forge/lobbies/${code}`));
    return s.exists() ? s.val() : null;
  }
};
window.ForgeCloud = ForgeCloud;

const esc = (s) =>
  String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const fmt = (s) => (window.fmtForge ? window.fmtForge(s) : esc(s).replace(/\n/g, "<br>"));

const typeset = (el, immediate = true) => {
  if (!el) return;
  if (window.ForgeMath) window.ForgeMath.typesetMath(el, { immediate });
  else if (window.MathJax?.typesetPromise) window.MathJax.typesetPromise([el]).catch(() => {});
};

window.ForgeExam = (() => {
  const E$ = (id) => document.getElementById("ex-" + id);
  const hub = document.getElementById("examHub");

  const LS = {
    g(k, d) {
      try {
        const v = localStorage.getItem(k);
        return v ? JSON.parse(v) : d;
      } catch {
        return d;
      }
    },
    s(k, v) {
      try {
        localStorage.setItem(k, JSON.stringify(v));
      } catch {}
    }
  };

  const FACS = [
    "All",
    "Medicine & Health",
    "Engineering",
    "Computing & CS",
    "Law",
    "Economics & Finance",
    "Education",
    "Pure Sciences"
  ];

  const PACKS = [
    {
      id: "med",
      f: "Medicine & Health",
      c: "ANA 112",
      t: "Human Anatomy & Physiology",
      topics: ["Anatomical Terminology", "Histology & Tissues", "Skeletal & Muscular Systems", "Cardiac Output & Circulation", "Nervous System & Synapses"]
    },
    {
      id: "eng",
      f: "Engineering",
      c: "ENG 210",
      t: "Calculus, ODEs & Mechanics",
      topics: ["Integration Techniques", "Second-Order Linear ODEs", "Eigenvalues & Matrices", "Thermodynamics & Carnot Cycle", "Fluid Statics & Bernoulli"]
    },
    {
      id: "cs",
      f: "Computing & CS",
      c: "CSC 214",
      t: "Algorithms & Systems",
      topics: ["Data Structures & Trees", "Dynamic Programming", "Graph Shortest Paths", "Operating Systems Scheduling", "Database Normalization"]
    },
    {
      id: "law",
      f: "Law",
      c: "LAW 202",
      t: "Constitutional Law & Jurisprudence",
      topics: ["Separation of Powers", "Judicial Review", "Bill of Rights", "Statutory Interpretation", "Natural Law vs Positivism"]
    },
    {
      id: "ecn",
      f: "Economics & Finance",
      c: "ECF 220",
      t: "Corporate Finance & Econometrics",
      topics: ["Capital Structure & WACC", "Net Present Value (NPV)", "IS-LM Monetary Policy", "Elasticity & Market Equilibrium", "Regression Analysis"]
    },
    {
      id: "edu",
      f: "Education",
      c: "EDF 104",
      t: "Foundations of Education",
      topics: ["Foundations of Education", "Indigenous Education & CBC", "Curriculum Design", "Educational Psychology", "Assessment & Evaluation"]
    },
    {
      id: "sci",
      f: "Pure Sciences",
      c: "PHY 208",
      t: "Physics, Chemistry & Statistics",
      topics: ["Carnot Efficiency & Entropy", "Sample Variance & SD", "Organic Reaction Mechanisms", "Electromagnetism & Maxwell", "Probability Distributions"]
    }
  ];

  const NOTES = {
    "Integration Techniques": {
      eq: "$$\\int (3x^2 - 4x + 5)\\,dx = x^3 - 2x^2 + 5x + C$$",
      ex: "Differentiate the result to verify."
    },
    "Second-Order Linear ODEs": {
      eq: "$$y'' - 5y' + 6y = 0 \\implies y = C_1 e^{2x} + C_2 e^{3x}$$",
      ex: "Characteristic roots r = 2, 3."
    },
    "Eigenvalues & Matrices": {
      eq: "$$\\det(A - \\lambda I) = 0, \\quad Av = \\lambda v$$",
      ex: "Eigenvectors only scale under transformation A."
    },
    "Cardiac Output & Circulation": {
      eq: "$$CO = HR \\times SV$$",
      ex: "72 bpm × 70 mL = 5.04 L/min."
    },
    "Capital Structure & WACC": {
      eq: "$$WACC = \\frac{E}{V} R_e + \\frac{D}{V} R_d (1 - T)$$",
      ex: "Weight equity and after-tax debt."
    },
    "Carnot Efficiency & Entropy": {
      eq: "$$\\eta = 1 - \\frac{T_C}{T_H}$$",
      ex: "Always express temperatures in Kelvin."
    },
    "Sample Variance & SD": {
      eq: "$$s^2 = \\frac{\\sum (x_i - \\bar{x})^2}{n - 1}$$",
      ex: "Use n − 1 for Bessel's correction."
    }
  };

  const autoConfig = (topic) => {
    const heavy = /calc|ode|eigen|integral|math|wacc|npv|thermo|carnot|entropy|physics|algorithm|dynamic|variance|stat|mech|fluid/i.test(topic || "");
    return { qCount: heavy ? 4 : 3, mins: heavy ? 120 : 75 };
  };

  function buildQs(topic, n) {
    const pool = [
      { t: `Foundations of ${topic}`, m: 20, p: `Define ${topic} and explain three core principles.`, kw: ["define", "principle", "context", "example"], s: "Formal definition and principles." },
      { t: "Critical Evaluation", m: 25, p: `Evaluate strengths and limitations of ${topic}.`, kw: ["strength", "limitation", "evidence", "however"], s: "Balanced evaluation." },
      { t: "Applied Design", m: 20, p: `Design a framework applying ${topic} to a problem.`, kw: ["objective", "step", "method", "evaluat"], s: "Structured framework." },
      { t: "Synthesis", m: 15, p: `Summarize key takeaways for ${topic}.`, kw: ["summary", "conclusion", "key"], s: "Concise synthesis." }
    ];
    return pool.slice(0, n).map((q, i) => ({ ...q, id: `Q${i + 1}`, ans: "" }));
  }

  const K = {
    p: "fg3_p",
    th: "fg3_th",
    rv: "fg3_rv",
    bm: "fg3_bm",
    rs: "fg3_rs",
    mu: "fg3_mu",
    ch: "fg3_ch",
    fc: "fg3_fc",
    gp: "fg3_gp",
    pl: "fg3_pl"
  };

  let S = {
    prof: LS.g(K.p, { name: "Student", init: "ST", reg: "", prog: "", uni: "UNIVERSITY OF ASTRAL" }),
    theme: LS.g(K.th, "parchment"),
    rev: LS.g(K.rv, []),
    bm: LS.g(K.bm, []),
    res: LS.g(K.rs, []),
    multi: LS.g(K.mu, []),
    chat: LS.g(K.ch, []),
    cards: LS.g(K.fc, []),
    gpa: LS.g(K.gp, []),
    plan: LS.g(K.pl, []),
    fac: "All",
    rFlt: "all",
    act: null,
    actLob: null,
    exInt: null,
    lobInt: null,
    fcI: 0,
    fcFlip: false,
    hFlip: false,
    scratch: ""
  };

  const save = () => Object.entries(K).forEach(([k, v]) => LS.s(v, S[k]));

  let tId;
  const toast = (m) => {
    const e = E$("toast");
    e.textContent = m;
    e.hidden = false;
    clearTimeout(tId);
    tId = setTimeout(() => (e.hidden = true), 2400);
  };

  const toggleTheme = () => {
    S.theme = S.theme === "dark" ? "parchment" : "dark";
    hub.dataset.examTheme = S.theme;
    save();
  };

  const open = () => {
    hub.hidden = false;
    hub.dataset.examTheme = S.theme;
    renderHome();
    renderPacks();
  };

  const close = () => {
    hub.hidden = true;
    closeTutor();
  };

  function tab(t) {
    ["home", "hall", "multi", "packs", "tools"].forEach((k) => (E$("v-" + k).hidden = k !== t));
    document.querySelectorAll("#ex-bnav button").forEach((b) => b.classList.toggle("on", b.dataset.t === t));
    if (t === "home") renderHome();
    if (t === "multi") renderMulti();
    if (t === "packs") renderPacks();
    if (t === "tools") tv("fc");
    hub.scrollTo({ top: 0, behavior: "smooth" });
  }

  const hv = (v) => {
    ["new", "paper", "res"].forEach((k) => {
      E$("hp-" + k).hidden = k !== v;
      E$("hs-" + k).classList.toggle("on", k === v);
    });
    if (v === "res") renderRes(E$("hp-res"));
  };

  const mv = (v) => {
    ["pub", "lob"].forEach((k) => {
      E$("mp-" + k).hidden = k !== v;
      E$("ms-" + k).classList.toggle("on", k === v);
    });
    if (v === "lob") renderLobby();
  };

  function tv(v) {
    ["fc", "gpa", "plan", "prof"].forEach((k) => (E$("tp-" + k).hidden = k !== v));
    document.querySelectorAll("#ex-tSeg button").forEach((b) => b.classList.toggle("on", b.dataset.tv === v));
    ({ fc: renderFc, gpa: renderGpa, plan: renderPlan, prof: renderProf })[v]?.();
  }

  const catalog = () => {
    const o = [];
    PACKS.forEach((p) => p.topics.forEach((t) => o.push({ t, p: p.t, f: p.f, c: p.c })));
    return o;
  };

  function bindSug(inId, boxId, cb) {
    const inp = E$(inId);
    const box = E$(boxId);
    if (!inp || !box) return;
    const run = () => {
      const q = inp.value.trim().toLowerCase();
      if (!q) {
        box.hidden = true;
        return;
      }
      const h = catalog()
        .filter((x) => (x.t + x.p + x.f + x.c).toLowerCase().includes(q))
        .slice(0, 7);
      if (!h.length) {
        box.hidden = true;
        return;
      }
      box.innerHTML = h
        .map(
          (x, i) => `<button type="button" class="si-btn" data-i="${i}">
            <span>
              <div style="font-weight:700;font-size:13px">${esc(x.t)}</div>
              <div class="xs mut">${esc(x.f)} · ${esc(x.c)}</div>
            </span>
          </button>`
        )
        .join("");
      box.hidden = false;
      box.querySelectorAll(".si-btn").forEach((b, i) => {
        b.onclick = () => {
          inp.value = h[i].t;
          box.hidden = true;
          cb(h[i]);
        };
      });
    };
    inp.addEventListener("input", run);
    inp.addEventListener("focus", run);
    document.addEventListener("click", (e) => {
      if (!inp.contains(e.target) && !box.contains(e.target)) box.hidden = true;
    });
  }

  function renderHome() {
    E$("hUni").textContent = S.prof.uni;
    E$("hAv").textContent = S.prof.init;
    E$("homeHi").textContent = S.prof.name;
    E$("homeMeta").textContent = [S.prof.reg, S.prof.prog].filter(Boolean).join(" · ") || "Set profile in Tools";

    const tot = PACKS.reduce((a, p) => a + p.topics.length, 0);
    const pct = tot ? Math.round((S.rev.length / tot) * 100) : 0;
    E$("hPct").textContent = pct + "%";
    E$("hBar").style.width = pct + "%";
    E$("kCnt").textContent = S.res.length;
    E$("kAvg").textContent = S.res.length ? Math.round(S.res.reduce((a, r) => a + r.pct, 0) / S.res.length) + "%" : "—";
    E$("kMu").textContent = S.multi.length;
    const rt = S.res.find((r) => r.isRet);
    E$("kRet").textContent = rt ? rt.pct + "%" : "—";

    const c = S.cards[0];
    E$("homeFc").innerHTML = c
      ? `<div class="ey">${S.hFlip ? "Answer" : "Question · Tap to flip"}</div>
         <div style="font-weight:700;margin-top:4px">${fmt(S.hFlip ? c.a : c.q)}</div>`
      : '<span class="xs mut">No flashcards yet.</span>';
    typeset(E$("homeFc"));

    E$("homeRes").innerHTML =
      S.res
        .slice(0, 3)
        .map(
          (r) => `<div class="btw" style="padding:7px 0;border-bottom:1px solid var(--ex-bdr)">
            <div>
              <div class="row" style="gap:5px">
                <strong class="sm">${esc(r.title)}</strong>
                ${r.isRet ? `<span class="bdg rt">Retake #${r.rn || 1}</span>` : ""}
              </div>
              <div class="xs mut">${esc(r.code)} · Grade ${r.gr}</div>
            </div>
            <button class="btn bs" onclick="ForgeExam.viewScript('${r.id}')">${r.pct}%</button>
          </div>`
        )
        .join("") || '<p class="xs mut">No exam results yet.</p>';
  }

  let pSec = 1500;
  let pInt = null;
  const pDraw = () => {
    E$("pTime").textContent = `${String(Math.floor(pSec / 60)).padStart(2, "0")}:${String(pSec % 60).padStart(2, "0")}`;
  };
  const pSet = (m) => {
    clearInterval(pInt);
    pInt = null;
    E$("pBtn").textContent = "Start";
    pSec = m * 60;
    E$("pLbl").textContent = m + " min";
    pDraw();
  };
  const pToggle = () => {
    if (pInt) {
      clearInterval(pInt);
      pInt = null;
      E$("pBtn").textContent = "Start";
      return;
    }
    E$("pBtn").textContent = "Pause";
    pInt = setInterval(() => {
      pSec = Math.max(0, pSec - 1);
      pDraw();
      if (!pSec) {
        clearInterval(pInt);
        pInt = null;
        E$("pBtn").textContent = "Start";
        toast("Focus block complete!");
      }
    }, 1000);
  };

  function launchExam(opts = {}) {
    const topic = (opts.topic || E$("exTopic").value || "").trim();
    if (!topic) return toast("Enter a topic.");
    const cfg = autoConfig(topic);
    const prev = S.res.filter((r) => r.title.toLowerCase() === topic.toLowerCase());
    S.act = {
      topic,
      code: opts.code || "AST 201",
      dur: cfg.mins,
      rem: cfg.mins * 60,
      isRet: !!opts.isRet,
      rn: opts.isRet ? prev.length : 0,
      qs: buildQs(topic, cfg.qCount),
      done: false
    };
    clearInterval(S.exInt);
    S.exInt = setInterval(() => {
      if (!S.act || S.act.done) return;
      S.act.rem = Math.max(0, S.act.rem - 1);
      const e = document.getElementById("ex-tPill");
      if (e) {
        e.textContent = `${String(Math.floor(S.act.rem / 60)).padStart(2, "0")}:${String(S.act.rem % 60).padStart(2, "0")}`;
        e.classList.toggle("urg", S.act.rem <= 300);
      }
      if (!S.act.rem) {
        clearInterval(S.exInt);
        submitExam();
      }
    }, 1000);
    tab("hall");
    hv("paper");
    renderPaper();
  }

  function renderPaper() {
    const ex = S.act;
    const host = E$("hp-paper");
    if (!ex) {
      host.innerHTML = `<div class="card" style="text-align:center;padding:28px"><p class="mut sm">No active exam.</p><button class="btn pri bs" style="margin-top:8px" onclick="ForgeExam.hv('new')">New Exam</button></div>`;
      return;
    }
    const pgs = [[ex.qs[0]]];
    for (let i = 1; i < ex.qs.length; i += 2) pgs.push(ex.qs.slice(i, i + 2));
    const tot = pgs.length;
    const mx = ex.qs.reduce((a, q) => a + q.m, 0);
    const mm = String(Math.floor(ex.rem / 60)).padStart(2, "0");
    const ss = String(ex.rem % 60).padStart(2, "0");

    host.innerHTML = `
      <div class="exbar">
        <div class="row"><span class="tmr" id="ex-tPill">${mm}:${ss}</span><span class="xs">${ex.dur} min</span></div>
        <div class="row">
          <button class="btn bs" style="background:rgba(255,255,255,.15);color:#fff;border:0" onclick="document.getElementById('ex-scratch').hidden=!document.getElementById('ex-scratch').hidden">Scratchpad</button>
          <button class="btn bs" style="background:rgba(255,255,255,.15);color:#fff;border:0" onclick="window.print()">Print</button>
          <button class="btn bs pri" onclick="ForgeExam.submitExam()">Submit</button>
        </div>
      </div>
      <div id="ex-scratch" class="card" hidden>
        <div class="xs mut" style="font-weight:700;margin-bottom:4px">ROUGH WORK</div>
        <textarea oninput="ForgeExam.setScratch(this.value)">${esc(S.scratch)}</textarea>
      </div>
      <div class="stack">
        ${pgs
          .map((qs, pi) => {
            const pn = pi + 1;
            return `<article class="sheet">
              ${
                pn === 1
                  ? `<div class="shdr">
                      <div class="xs mut" style="letter-spacing:.12em;font-weight:700">UNIVERSITY EXAMINATION PAPER</div>
                      <h2>${esc(S.prof.uni)}</h2>
                      <div style="font-weight:800;margin-top:4px">${esc(ex.code)} — ${esc(ex.topic)}${ex.isRet ? " [RETAKE]" : ""}</div>
                      <div class="smeta">
                        <div><strong>Candidate:</strong> ${esc(S.prof.name)}</div>
                        <div><strong>Reg No:</strong> ${esc(S.prof.reg || "—")}</div>
                        <div><strong>Time:</strong> ${ex.dur} min</div>
                        <div><strong>Marks:</strong> ${mx}</div>
                      </div>
                    </div>`
                  : `<div class="srun"><span>${esc(S.prof.uni)} · ${esc(ex.code)}</span><span>${esc(ex.topic)}</span></div>`
              }
              ${qs
                .map(
                  (q) => `<div class="qb">
                    <div class="qh"><h3>${esc(q.id)} — ${esc(q.t)}</h3><span class="xs"><strong>[${q.m} marks]</strong></span></div>
                    <p class="qp">${fmt(q.p)}</p>
                    <textarea class="qa" oninput="ForgeExam.setAns('${q.id}',this.value)">${esc(q.ans)}</textarea>
                    <div class="row" style="margin-top:7px">
                      <label class="cam-btn">
                        <svg viewBox="0 0 24 24"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
                        <span>Snap Answer</span>
                        <input type="file" accept="image/*" capture="environment" hidden onchange="ForgeExam.snapAns('${q.id}',this)">
                      </label>
                    </div>
                    ${q.img ? `<div class="cam-prev"><img src="${q.img}" alt="Answer"><button type="button" onclick="ForgeExam.clrAnsImg('${q.id}')">×</button></div>` : ""}
                  </div>`
                )
                .join("")}
              <footer class="sftr"><span>${pn === tot ? "— END —" : "P.T.O."}</span><span>Page ${pn} of ${tot}</span></footer>
            </article>`;
          })
          .join("")}
      </div>`;
    typeset(host);
  }

  function submitExam() {
    const ex = S.act;
    if (!ex || ex.done) return;
    ex.done = true;
    clearInterval(S.exInt);
    E$("hp-paper").innerHTML = `<div class="card" style="text-align:center;padding:36px"><div class="spin"></div><h3>Verifying script…</h3></div>`;

    setTimeout(() => {
      let sc = 0;
      let mx = 0;
      const qs = ex.qs.map((q) => {
        mx += q.m;
        const t = (q.ans || "").toLowerCase();
        const wc = t.trim() ? t.trim().split(/\s+/).length : 0;
        const hits = q.kw.filter((k) => t.includes(k)).length;
        const aw = wc ? Math.max(1, Math.round(q.m * Math.min(1, (q.kw.length ? hits / q.kw.length : 0.4) * 0.8 + Math.min(0.25, (wc / 80) * 0.25)))) : 0;
        sc += aw;
        return { ...q, aw, fb: wc ? `${hits}/${q.kw.length} concepts matched.` : "No response." };
      });
      const pct = mx ? Math.round((sc / mx) * 100) : 0;
      const gr = pct >= 70 ? "A" : pct >= 60 ? "B" : pct >= 50 ? "C" : pct >= 40 ? "D" : "F";
      const r = {
        id: "r" + Date.now(),
        title: ex.topic,
        code: ex.code,
        date: new Date().toISOString(),
        dur: ex.dur,
        isRet: ex.isRet,
        rn: ex.rn,
        score: sc,
        max: mx,
        pct,
        gr,
        qs
      };
      S.res.unshift(r);
      S.act = null;
      save();
      ForgeCloud.saveExamResult(S.prof.reg || "guest", r).catch(() => {});
      toast(`Graded: ${pct}%`);
      viewScript(r.id);
    }, 600);
  }

  function viewScript(id) {
    const r = S.res.find((x) => x.id === id);
    if (!r) return;
    tab("hall");
    hv("paper");
    const host = E$("hp-paper");
    const pgs = [[r.qs[0]]];
    for (let i = 1; i < r.qs.length; i += 2) pgs.push(r.qs.slice(i, i + 2));
    const tot = pgs.length;

    host.innerHTML = `
      <div class="card btw">
        <div class="row"><button class="btn bs" onclick="ForgeExam.hv('res')">← Results</button><span class="bdg gr">${r.pct}% · ${r.gr}</span></div>
        <div class="row"><button class="btn bs" onclick="window.print()">Print</button><button class="btn bs pri" onclick="ForgeExam.retake('${r.id}')">Retake</button></div>
      </div>
      <div class="stack">
        ${pgs
          .map((qs, pi) => {
            const pn = pi + 1;
            return `<article class="sheet">
              ${pn === 1 ? `<div class="shdr"><h2>${esc(S.prof.uni)}</h2><div>${esc(r.title)}</div><div class="smeta"><div><strong>Candidate:</strong> ${esc(S.prof.name)}</div><div><strong>Score:</strong> ${r.score}/${r.max}</div></div></div>` : ""}
              ${qs
                .map(
                  (q) => `<div class="qb">
                    <div class="qh"><h3>${esc(q.id)} — ${esc(q.t)}</h3><span class="xs"><strong>${q.aw}/${q.m}</strong></span></div>
                    <p class="qp">${fmt(q.p)}</p>
                    <div class="qans">${esc(q.ans || "—")}</div>
                    <div class="qfb">${esc(q.fb)}</div>
                    <div class="qsol">${fmt(q.s)}</div>
                  </div>`
                )
                .join("")}
              <footer class="sftr"><span>${pn === tot ? "— END —" : "P.T.O."}</span><span>Page ${pn} of ${tot}</span></footer>
            </article>`;
          })
          .join("")}
      </div>`;
    typeset(host);
  }

  function renderRes(el) {
    const list = S.res.filter((r) => S.rFlt === "all" || r.isRet);
    el.innerHTML =
      `<div class="flts">
        <button class="fp ${S.rFlt === "all" ? "on" : ""}" onclick="ForgeExam.setRFlt('all')">All (${S.res.length})</button>
        <button class="fp ${S.rFlt === "ret" ? "on" : ""}" onclick="ForgeExam.setRFlt('ret')">Retakes (${S.res.filter((r) => r.isRet).length})</button>
      </div>` +
      (list
        .map(
          (r) => `<div class="card"><div class="btw">
            <div><strong class="sm">${esc(r.title)}</strong><div class="xs mut">${new Date(r.date).toLocaleDateString()} · ${r.score}/${r.max} · ${r.gr}</div></div>
            <button class="btn bs dk" onclick="ForgeExam.viewScript('${r.id}')">View</button>
          </div></div>`
        )
        .join("") || '<p class="xs mut">No results yet.</p>');
  }

  async function publishMulti() {
    const host = E$("muName").value.trim() || S.prof.name;
    const topic = E$("muTopic").value.trim();
    const d = E$("muDate").value;
    const tm = E$("muTime").value;
    if (!topic || !d || !tm) return toast("Enter topic, date and time.");
    const code = Math.random().toString(36).slice(2, 8).toUpperCase();
    const lobby = { code, host, topic, dt: `${d}T${tm}`, peers: [host] };
    S.multi.unshift(lobby);
    S.actLob = code;
    save();
    ForgeCloud.saveLobby(lobby).catch(() => {});
    renderMulti();
    mv("lob");
    toast(`Code: ${code}`);
  }

  async function joinByCode() {
    const code = E$("joinCode").value.trim().toUpperCase();
    const name = E$("joinName").value.trim() || S.prof.name;
    if (!code) return toast("Enter code.");
    let m = S.multi.find((x) => x.code === code);
    if (!m) {
      const remote = await ForgeCloud.loadLobby(code).catch(() => null);
      if (remote) {
        m = remote;
        S.multi.unshift(m);
      }
    }
    if (!m) return toast("Code not found.");
    if (!Array.isArray(m.peers)) m.peers = [];
    if (!m.peers.includes(name)) m.peers.push(name);
    S.actLob = code;
    save();
    ForgeCloud.saveLobby(m).catch(() => {});
    mv("lob");
  }

  function renderMulti() {
    if (!E$("muName").value) E$("muName").value = S.prof.name;
    if (!E$("muDate").value) E$("muDate").value = new Date().toISOString().slice(0, 10);
    E$("pubList").innerHTML =
      S.multi
        .map(
          (m) => `<div class="card"><div class="btw">
            <div><span class="bdg am">${esc(m.code)}</span> <strong>${esc(m.topic)}</strong><div class="xs mut">${esc(m.host)} · ${esc(m.dt.replace("T", " "))}</div></div>
            <button class="btn bs pri" onclick="ForgeExam.openLob('${m.code}')">Lobby</button>
          </div></div>`
        )
        .join("") || '<p class="xs mut">No scheduled exams.</p>';
  }

  function renderLobby() {
    clearInterval(S.lobInt);
    const m = S.multi.find((x) => x.code === S.actLob) || S.multi[0];
    if (!m) {
      E$("mp-lob").innerHTML = `<div class="card"><p class="xs mut">No lobby selected.</p></div>`;
      return;
    }
    const tick = () => {
      const diff = new Date(m.dt).getTime() - Date.now();
      const ready = diff <= 0;
      const tEl = E$("lobTmr");
      const b = E$("lobGo");
      if (tEl) tEl.textContent = ready ? "READY" : `${Math.max(0, Math.floor(diff / 3600000))}h ${Math.max(0, Math.floor((diff % 3600000) / 60000))}m ${Math.max(0, Math.floor((diff % 60000) / 1000))}s`;
      if (b) {
        b.disabled = !ready;
        b.style.opacity = ready ? "1" : ".5";
      }
    };
    E$("mp-lob").innerHTML = `
      <div class="card">
        <h2>${esc(m.topic)}</h2>
        <div class="lobby-code">${esc(m.code)}</div>
        <div class="lobby-tmr" id="ex-lobTmr">--</div>
        <div class="chips">${(m.peers || []).map((p) => `<span class="ex-pill">${esc(p)}</span>`).join("")}</div>
        <button class="btn pri full" style="margin-top:12px" id="ex-lobGo" disabled onclick='ForgeExam.launchExam({topic:${JSON.stringify(m.topic)},code:${JSON.stringify(m.code)}})'>Enter Exam Hall</button>
      </div>`;
    tick();
    S.lobInt = setInterval(tick, 1000);
  }

  function renderPacks() {
    E$("pkBdg").textContent = `${S.rev.length} Mastered`;
    E$("pkFlts").innerHTML = FACS.map((f) => `<button class="fp ${S.fac === f ? "on" : ""}" onclick="ForgeExam.setFac('${f}')">${esc(f)}</button>`).join("");
    E$("pkList").innerHTML = PACKS.filter((p) => S.fac === "All" || p.f === S.fac)
      .map(
        (p) => `<div class="card">
          <h3>${esc(p.t)}</h3>
          <div class="xs mut">${esc(p.f)} · ${esc(p.c)}</div>
          <div class="chips">${p.topics
            .map((t) => {
              const d = S.rev.includes(t);
              return `<button class="ex-pill ${d ? "done" : ""}" onclick='ForgeExam.openNotes(${JSON.stringify(t)},${JSON.stringify(p.t)},${JSON.stringify(p.c)})'>${d ? "✓ " : ""}${esc(t)}</button>`;
            })
            .join("")}</div>
        </div>`
      )
      .join("");
    E$("bmList").innerHTML =
      S.bm
        .map(
          (n) => `<div class="btw" style="padding:7px 0;border-bottom:1px solid var(--ex-bdr)">
            <div><strong class="sm">${esc(n.t)}</strong><div class="xs mut">${esc(n.b)}</div></div>
            <button class="btn bs" style="color:var(--ex-red)" onclick="ForgeExam.delBm('${n.id}')">×</button>
          </div>`
        )
        .join("") || '<p class="xs mut">No bookmarks yet.</p>';
  }

  function openNotes(t, p, c) {
    const n = NOTES[t];
    const d = S.rev.includes(t);
    const mdl = E$("mdl");
    mdl.innerHTML = `
      <div class="btw">
        <div><div class="ey">${esc(c)} · ${esc(p)}</div><h2>${esc(t)}</h2></div>
        <button class="ibtn" onclick="document.getElementById('ex-mbg').hidden=true">✕</button>
      </div>
      ${n ? `<div class="eq">${fmt(n.eq)}</div><p class="sm">${fmt(n.ex)}</p>` : ""}
      <div class="row" style="margin-top:12px">
        <button class="btn bs ${d ? "" : "pri"}" onclick='ForgeExam.togRev(${JSON.stringify(t)},${JSON.stringify(p)},${JSON.stringify(c)})'>${d ? "✓ Mastered" : "Mark Mastered"}</button>
        <button class="btn bs" onclick='document.getElementById("ex-mbg").hidden=true;ForgeExam.launchExam({topic:${JSON.stringify(t)},code:${JSON.stringify(c)}})'>Start Exam</button>
      </div>`;
    E$("mbg").hidden = false;
    typeset(mdl);
  }

  const tEl = E$("tMsgs");
  const scrollLatest = (sm = false) =>
    requestAnimationFrame(() => {
      tEl.scrollTo({ top: tEl.scrollHeight, behavior: sm ? "smooth" : "auto" });
      E$("latestBtn").hidden = true;
    });
  tEl.addEventListener("scroll", () => {
    E$("latestBtn").hidden = tEl.scrollHeight - tEl.scrollTop - tEl.clientHeight < 120;
  });

  function openTutor(pre) {
    E$("tutorScreen").hidden = false;
    E$("appHdr").hidden = true;
    E$("bnav").hidden = true;
    renderTutor();
    scrollLatest(false);
    if (pre) {
      E$("tIn").value = pre;
      sendTutor();
    }
  }
  function closeTutor() {
    E$("tutorScreen").hidden = true;
    E$("appHdr").hidden = false;
    E$("bnav").hidden = false;
  }
  function renderTutor() {
    const wrap = E$("tWrap");
    wrap.innerHTML = S.chat.length
      ? S.chat.map((m) => `<div class="tm ${m.r}"><div class="tb">${m.r === "u" ? esc(m.t) : m.h}</div></div>`).join("")
      : '<p class="xs mut" style="text-align:center;padding:24px">Ask Mr Forge a question or snap handwritten work.</p>';
    typeset(wrap);
  }

  async function sendTutor() {
    const ta = E$("tIn");
    const t = ta.value.trim();
    if (!t) return;
    S.chat.push({ r: "u", t });
    ta.value = "";
    ta.style.height = "auto";
    renderTutor();
    scrollLatest(true);
    try {
      const reply = await window.askForgeAI(
        {
          prompt: `You are Mr Forge, a concise university tutor. Use clean LaTeX ($...$ or $$...$$) for math. Help with: ${t}`,
          history: S.chat.slice(-6).map((m) => ({ role: m.r === "u" ? "user" : "assistant", text: m.t || "" })),
          images: [],
          mode: "standard"
        },
        () => {}
      );
      S.chat.push({ r: "f", h: `<h4>Mr Forge</h4><div>${fmt(reply)}</div>` });
    } catch {
      S.chat.push({ r: "f", h: `<h4>Mr Forge</h4><p>Reviewed: <strong>${esc(t)}</strong>.</p>` });
    }
    save();
    renderTutor();
    scrollLatest(true);
  }

  function renderFc() {
    const n = S.cards.length;
    E$("fcCnt").textContent = n ? `${(S.fcI % n) + 1} / ${n}` : "0 / 0";
    if (!n) {
      E$("fcBox").innerHTML = '<span class="xs mut">No flashcards yet.</span>';
      return;
    }
    const c = S.cards[S.fcI % n];
    E$("fcBox").innerHTML = `<div class="ey">${S.fcFlip ? "Answer" : "Question"}</div><h3 style="margin-top:8px">${fmt(S.fcFlip ? c.a : c.q)}</h3>`;
    typeset(E$("fcBox"));
  }

  function renderGpa() {
    let p = 0;
    let c = 0;
    S.gpa.forEach((x) => {
      p += x.g * x.cr;
      c += x.cr;
    });
    E$("gpaVal").textContent = `CGPA: ${c ? (p / c).toFixed(2) : "—"}`;
    E$("gpaTbl").innerHTML =
      `<tr><th>Course</th><th>Cr</th><th>Pts</th><th></th></tr>` +
      S.gpa
        .map((x, i) => `<tr><td>${esc(x.c)}</td><td>${x.cr}</td><td>${x.g.toFixed(1)}</td><td><button class="btn bs" style="color:var(--ex-red)" onclick="ForgeExam.delGpa(${i})">×</button></td></tr>`)
        .join("");
  }

  function renderPlan() {
    E$("plList").innerHTML =
      S.plan
        .map(
          (p) => `<div class="btw" style="padding:7px 0;border-bottom:1px solid var(--ex-bdr)">
            <span class="sm"><strong>${esc(p.d)}</strong> · ${esc(p.t)}</span>
            <button class="btn bs" style="color:var(--ex-red)" onclick="ForgeExam.delPlan('${p.id}')">×</button>
          </div>`
        )
        .join("") || '<p class="xs mut">No tasks yet.</p>';
  }

  function renderProf() {
    E$("pN").value = S.prof.name;
    E$("pI").value = S.prof.init;
    E$("pR").value = S.prof.reg;
    E$("pPr").value = S.prof.prog;
    E$("pU").value = S.prof.uni;
  }

  ["homeQ", "pkQ", "exTopic", "muTopic"].forEach((id) =>
    bindSug(id, id.replace("ex-", "") + "Sug", (x) => {
      if (id === "homeQ" || id === "pkQ") openNotes(x.t, x.p, x.c);
    })
  );

  return {
    open,
    close,
    tab,
    hv,
    mv,
    tv,
    toggleTheme,
    flipHomeFc() {
      S.hFlip = !S.hFlip;
      renderHome();
    },
    pSet,
    pToggle,
    launchExam,
    setScratch(v) {
      S.scratch = v;
    },
    setAns(id, v) {
      const q = S.act?.qs.find((x) => x.id === id);
      if (q) q.ans = v;
    },
    snapAns(id, inp) {
      const f = inp.files?.[0];
      if (!f) return;
      const q = S.act?.qs.find((x) => x.id === id);
      if (!q) return;
      ForgeCloud.uploadMedia(f)
        .then((u) => {
          if (u?.secure_url) {
            q.img = u.secure_url;
            renderPaper();
          }
        })
        .catch(() => {});
      const r = new FileReader();
      r.onload = (e) => {
        q.img = e.target.result;
        renderPaper();
      };
      r.readAsDataURL(f);
    },
    clrAnsImg(id) {
      const q = S.act?.qs.find((x) => x.id === id);
      if (q) {
        q.img = "";
        renderPaper();
      }
    },
    submitExam,
    viewScript,
    retake(id) {
      const r = S.res.find((x) => x.id === id);
      if (r) launchExam({ topic: r.title, code: r.code, isRet: true });
    },
    setRFlt(f) {
      S.rFlt = f;
      renderRes(E$("hp-res"));
    },
    publishMulti,
    joinByCode,
    openLob(c) {
      S.actLob = c;
      mv("lob");
    },
    setFac(f) {
      S.fac = f;
      renderPacks();
    },
    delBm(id) {
      S.bm = S.bm.filter((x) => x.id !== id);
      save();
      renderPacks();
    },
    addBookmark() {
      const t = prompt("Title:");
      if (!t) return;
      S.bm.unshift({ id: "b" + Date.now(), t, b: prompt("Notes:") || "" });
      save();
      renderPacks();
    },
    openNotes,
    togRev(t, p, c) {
      const i = S.rev.indexOf(t);
      i >= 0 ? S.rev.splice(i, 1) : S.rev.push(t);
      save();
      renderPacks();
      renderHome();
      openNotes(t, p, c);
    },
    openTutor,
    closeTutor,
    clrTutor() {
      S.chat = [];
      save();
      renderTutor();
    },
    expTutor() {
      const b = new Blob([S.chat.map((m) => `${m.r}: ${m.t || m.h.replace(/<[^>]+>/g, "")}`).join("\n\n")]);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(b);
      a.download = "tutor.txt";
      a.click();
    },
    sendTutor,
    snapTutorPhoto(inp) {
      const f = inp.files?.[0];
      if (!f) return;
      S.chat.push({ r: "u", t: `[Photo: ${f.name}]` }, { r: "f", h: `<h4>Mr Forge</h4><p>Photo attached: <strong>${esc(f.name)}</strong>.</p>` });
      save();
      renderTutor();
      scrollLatest(true);
      inp.value = "";
    },
    scrollLatest,
    flipFc() {
      S.fcFlip = !S.fcFlip;
      renderFc();
    },
    rateFc(l) {
      if (!S.cards.length) return;
      S.fcI = (S.fcI + 1) % S.cards.length;
      S.fcFlip = false;
      renderFc();
      toast(l);
    },
    addFc() {
      const q = E$("fcQ").value.trim();
      const a = E$("fcA").value.trim();
      if (!q || !a) return;
      S.cards.push({ q, a });
      E$("fcQ").value = "";
      E$("fcA").value = "";
      save();
      renderFc();
    },
    delGpa(i) {
      S.gpa.splice(i, 1);
      save();
      renderGpa();
    },
    addGpa() {
      const c = E$("gC").value.trim();
      if (!c) return;
      S.gpa.push({ c, cr: +E$("gCr").value || 3, g: +E$("gG").value });
      E$("gC").value = "";
      save();
      renderGpa();
    },
    delPlan(id) {
      S.plan = S.plan.filter((x) => x.id !== id);
      save();
      renderPlan();
    },
    addPlan() {
      const t = E$("plT").value.trim();
      if (!t) return;
      S.plan.push({ id: "p" + Date.now(), d: E$("plD").value, p: E$("plP").value, t });
      E$("plT").value = "";
      save();
      renderPlan();
    },
    saveProf() {
      S.prof = {
        name: E$("pN").value.trim() || "Student",
        init: (E$("pI").value.trim() || "ST").toUpperCase(),
        reg: E$("pR").value.trim(),
        prog: E$("pPr").value.trim(),
        uni: E$("pU").value.trim() || "UNIVERSITY OF ASTRAL"
      };
      save();
      renderHome();
      toast("Saved");
    },
    exportBackup() {
      const b = new Blob([JSON.stringify(S, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(b);
      a.download = "forge-exam-backup.json";
      a.click();
    },
    resetAll() {
      if (confirm("Reset all Exam Hub data?")) {
        Object.values(K).forEach((k) => localStorage.removeItem(k));
        location.reload();
      }
    }
  };
})();
