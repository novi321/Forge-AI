(() => {
  const HUB_URL = './Astral/hub.html';

  function ensureHost() {
    let host = document.getElementById('astralHost');
    if (host) return host;

    host = document.createElement('div');
    host.id = 'astralHost';
    host.hidden = true;
    host.innerHTML = `
      <div class="astral-host-bar">
        <span class="astral-host-title">Forge Exam Hub</span>
        <button type="button" id="closeAstralHostBtn" class="astral-host-close">Back to Forge AI</button>
      </div>
      <iframe id="astralFrame" src="about:blank" title="Forge Exam Hub" allow="camera; microphone; clipboard-write"></iframe>
    `;
    document.body.appendChild(host);

    const closeBtn = host.querySelector('#closeAstralHostBtn');
    closeBtn.addEventListener('click', () => setAstralMode(false));

    window.addEventListener('message', (event) => {
      if (event.data && event.data.type === 'FORGE_CLOSE_ASTRAL') {
        setAstralMode(false);
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !host.hidden) {
        setAstralMode(false);
      }
    });

    return host;
  }

  function setAstralMode(active) {
    const host = ensureHost();
    const frame = host.querySelector('#astralFrame');
    document.documentElement.classList.toggle('astral-mode', Boolean(active));
    document.body.classList.toggle('astral-mode', Boolean(active));

    if (active) {
      if (!frame.getAttribute('src') || frame.getAttribute('src') === 'about:blank') {
        frame.src = HUB_URL;
      }
      host.hidden = false;
      host.style.display = 'flex';
    } else {
      host.hidden = true;
      host.style.display = 'none';
      frame.src = 'about:blank';
    }
  }

  window.setAstralMode = setAstralMode;

  document.addEventListener('click', (e) => {
    if (e.target.closest('#astralHost')) return;
    const trigger = e.target.closest(
      '#openForgeExamHubBtn, [data-open="astral"], [data-view="astral"], a[href*="Astral/hub.html"]'
    );
    if (!trigger) return;
    e.preventDefault();
    setAstralMode(true);
  });
})();
