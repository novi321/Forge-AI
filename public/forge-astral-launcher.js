(() => {
  const HUB_URL = './Astral/hub.html';

  function ensureModal() {
    let modal = document.getElementById('forgeExamHubModal');
    if (modal) return modal;

    modal = document.createElement('div');
    modal.id = 'forgeExamHubModal';
    modal.hidden = true;
    modal.style.cssText =
      'position:fixed;inset:0;z-index:99999;background:rgba(15,12,10,.72);display:none;flex-direction:column;padding:10px;pointer-events:auto;';

    modal.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;background:#2C241B;color:#fff;padding:8px 12px;border-radius:12px 12px 0 0;pointer-events:auto;">
        <span style="font-weight:700;font-size:13px;">Forge Exam Hub</span>
        <button type="button" id="closeForgeExamHubBtn" style="padding:5px 12px;border-radius:8px;border:0;background:#C87D28;color:#fff;font-weight:700;cursor:pointer;">Close</button>
      </div>
      <iframe id="forgeExamHubFrame" src="about:blank" title="Forge Exam Hub"
        style="flex:1 1 auto;width:100%;height:100%;border:0;background:#FAF6EE;border-radius:0 0 12px 12px;display:block;pointer-events:auto;"></iframe>
    `;
    document.body.appendChild(modal);

    const closeHub = () => {
      const frame = modal.querySelector('#forgeExamHubFrame');
      modal.hidden = true;
      modal.style.display = 'none';
      if (frame) frame.src = 'about:blank';
    };

    modal.querySelector('#closeForgeExamHubBtn').addEventListener('click', closeHub);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !modal.hidden) closeHub();
    });
    return modal;
  }

  function openHub() {
    const modal = ensureModal();
    const frame = modal.querySelector('#forgeExamHubFrame');
    if (frame.getAttribute('src') !== HUB_URL) frame.src = HUB_URL;
    modal.hidden = false;
    modal.style.display = 'flex';
  }

  document.addEventListener('click', (e) => {
    if (e.target.closest('#forgeExamHubModal')) return;
    const trigger = e.target.closest(
      '#openForgeExamHubBtn, [data-open="astral"], [data-view="astral"], a[href*="Astral/hub.html"]'
    );
    if (!trigger) return;
    e.preventDefault();
    openHub();
  });
})();
