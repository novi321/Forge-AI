(() => {
  const HUB_URL = './Astral/hub.html';

  function ensureModal() {
    let modal = document.getElementById('forgeExamHubModal');
    if (modal) return modal;

    modal = document.createElement('div');
    modal.id = 'forgeExamHubModal';
    modal.hidden = true;
    modal.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(15,12,10,.72);backdrop-filter:blur(4px);display:none;align-items:center;justify-content:center;padding:12px;';
    modal.innerHTML = `
      <div style="position:relative;width:min(1120px,100%);height:min(90dvh,920px);background:#FAF6EE;border-radius:16px;overflow:hidden;box-shadow:0 24px 64px rgba(0,0,0,.45);">
        <button type="button" id="closeForgeExamHubBtn" aria-label="Close Forge Exam Hub" style="position:absolute;top:12px;right:12px;z-index:10;padding:7px 14px;border-radius:999px;border:0;background:#2C241B;color:#fff;font-weight:700;cursor:pointer;">Close Hub</button>
        <iframe id="forgeExamHubFrame" src="about:blank" title="Forge Exam Hub" style="width:100%;height:100%;border:0;display:block;"></iframe>
      </div>
    `;
    document.body.appendChild(modal);

    const closeBtn = modal.querySelector('#closeForgeExamHubBtn');
    const closeHub = () => {
      const frame = modal.querySelector('#forgeExamHubFrame');
      modal.hidden = true;
      modal.style.display = 'none';
      if (frame) frame.src = 'about:blank';
    };

    closeBtn.addEventListener('click', closeHub);
    modal.addEventListener('click', e => { if (e.target === modal) closeHub(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !modal.hidden) closeHub(); });
    return modal;
  }

  function openHub() {
    const modal = ensureModal();
    const frame = modal.querySelector('#forgeExamHubFrame');
    frame.src = HUB_URL;
    modal.hidden = false;
    modal.style.display = 'flex';
  }

  document.addEventListener('click', e => {
    const el = e.target.closest('#openForgeExamHubBtn, [data-open="astral"], [data-view="astral"], a[href*="Astral/hub.html"]');
    if (!el) return;
    e.preventDefault();
    openHub();
  });
})();
