(() => {
  const DELIM_RE =
    /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|(?<!\\)\$(?!\$)(?:\\.|[^$\n])+?(?<!\\)\$)/g;
  const LATEX_HINT_RE = /(\\[a-zA-Z]+|\^\{[^}]+\}|_\{[^}]+\}|\$\$|\\\[|\\\()/;

  let queue = Promise.resolve();
  const timers = new WeakMap();

  function normalizeLatex(raw = "") {
    return String(raw ?? "")
      .replace(/\r\n?/g, "\n")
      .replace(/\\\[/g, "$$")
      .replace(/\\\]/g, "$$")
      .replace(/\\\(/g, "$")
      .replace(/\\\)/g, "$");
  }

  function extractMath(text, store) {
    return normalizeLatex(text).replace(DELIM_RE, (match) => {
      const isBlock = match.startsWith("$$");
      const expr = isBlock ? match.slice(2, -2).trim() : match.slice(1, -1).trim();
      if (!expr) return match;
      const id = store.length;
      store.push({ isBlock, expr });
      return `@@MATH_${id}@@`;
    });
  }

  function escapeAttr(s) {
    return String(s ?? "").replace(/[&<>"]/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])
    );
  }

  function restoreMath(html, store, escapeHtml = escapeAttr) {
    return String(html ?? "").replace(/@@MATH_(\d+)@@/g, (_, idx) => {
      const item = store[Number(idx)];
      if (!item) return "";
      const cls = item.isBlock ? "math-block" : "math-inline";
      const open = item.isBlock ? "$$" : "$";
      const close = item.isBlock ? "$$" : "$";
      return `<span class="${cls}" data-tex="${escapeHtml(item.expr)}">${open}${escapeHtml(item.expr)}${close}</span>`;
    });
  }

  function applyFallback(root) {
    if (!root) return;
    root.querySelectorAll(".math-inline, .math-block").forEach((el) => {
      if (el.dataset.rendered === "1") return;
      const tex = el.dataset.tex || "";
      const readable = tex
        .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "($1)/($2)")
        .replace(/\\sqrt\{([^{}]+)\}/g, "√($1)")
        .replace(/\\times/g, "×")
        .replace(/\\cdot/g, "·")
        .replace(/\\pm/g, "±")
        .replace(/\\leq/g, "≤")
        .replace(/\\geq/g, "≥")
        .replace(/\\neq/g, "≠")
        .replace(/\\rightarrow|\\to/g, "→")
        .replace(/[{}]/g, "");
      el.textContent = readable;
    });
  }

  function typesetMath(root, { immediate = false } = {}) {
    if (!root) return;
    const run = () => {
      if (window.MathJax?.startup?.promise && window.MathJax?.typesetPromise) {
        queue = queue
          .then(() => window.MathJax.startup.promise)
          .then(() => {
            if (window.MathJax.typesetClear) window.MathJax.typesetClear([root]);
            return window.MathJax.typesetPromise([root]);
          })
          .then(() => {
            root.querySelectorAll(".math-inline, .math-block").forEach((el) => {
              el.dataset.rendered = "1";
            });
          })
          .catch(() => applyFallback(root));
      } else {
        applyFallback(root);
      }
    };

    if (immediate) {
      run();
      return;
    }
    clearTimeout(timers.get(root));
    const t = setTimeout(run, 120);
    timers.set(root, t);
  }

  function stripRawLatex(text = "") {
    return normalizeLatex(text)
      .replace(/\$\$([\s\S]+?)\$\$/g, "$1")
      .replace(/\$([^$\n]+)\$/g, "$1")
      .replace(/\\([a-zA-Z]+)/g, "$1")
      .replace(/[{}]/g, "")
      .trim();
  }

  const hasLatex = (text = "") => LATEX_HINT_RE.test(String(text));

  window.ForgeMath = {
    normalizeLatex,
    extractMath,
    restoreMath,
    typesetMath,
    stripRawLatex,
    hasLatex
  };
})();
