(() => {
  'use strict';
  const page = document.getElementById('graft-page');
  const frame = document.getElementById('graft-frame');
  const status = document.getElementById('graft-status');
  const full = document.getElementById('graft-fullscreen');
  let timer, pending = false, revision = null;
  async function poll() {
    clearTimeout(timer);
    if (document.hidden || page.hidden || pending) return;
    pending = true;
    try {
      const response = await fetch('/usage/api/graft', { cache: 'no-store', signal: AbortSignal.timeout(7000) });
      if (!response.ok) throw new Error('Unavailable');
      const next = await response.json();
      if (next.revision && !/^[a-f0-9]{64}$/.test(next.revision)) throw new Error('Invalid revision');
      if (next.revision && next.revision !== revision) {
        revision = next.revision;
        const url = '/usage/graft/viewer/index.html?revision=' + revision;
        frame.src = url; full.href = url;
      }
      status.textContent = next.status === 'ready' ? 'Source auto-sync enabled · ' + new Date(next.generatedAt).toLocaleTimeString() :
        next.status === 'refreshing' || next.status === 'loading' ? 'Updating source graph… Previous graph retained.' :
        'Source update unavailable. Previous graph retained; automatic retry continues.';
    } catch { status.textContent = 'Source connection unavailable. Previous graph retained; retrying automatically.'; }
    finally { pending = false; if (!document.hidden && !page.hidden) timer = setTimeout(poll, 3000); }
  }
  new MutationObserver(() => { if (!page.hidden) void poll(); else clearTimeout(timer); }).observe(page, { attributes: true, attributeFilter: ['hidden'] });
  document.addEventListener('visibilitychange', () => { clearTimeout(timer); if (!document.hidden) void poll(); });
  void poll();
})();
