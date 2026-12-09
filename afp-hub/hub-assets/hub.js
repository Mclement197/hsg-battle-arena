// Time-based easing, one queued frame; no idle animation or inline style writes.
(() => {
  const eyes = document.querySelectorAll('.cat-pupil');
  const logo = document.querySelector('.repo-logo');
  const wave = document.querySelector('.intro-rule');
  if (!logo || !eyes.length) return;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const coarse = matchMedia('(pointer: coarse)');
  let frame = 0, previous = null;
  let pointer = null, currentX = 0, currentY = 0;
  const enabled = () => !motion.matches && !coarse.matches && !document.hidden;

  function reset() {
    pointer = null;
    if (frame) cancelAnimationFrame(frame);
    frame = 0; previous = null; currentX = currentY = 0;
    for (const eye of eyes) eye.removeAttribute('transform');
  }

  function render(time) {
    frame = 0;
    if (!enabled()) return reset();
    let targetX = 0, targetY = 0;
    if (pointer) {
      // One geometry read before writes; face coordinates match the supplied 512px PNG.
      const bounds = logo.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return reset();
      const dx = (pointer.x - bounds.left) * 512 / bounds.width - 256;
      const dy = (pointer.y - bounds.top) * 512 / bounds.height - 251;
      const distance = Math.hypot(dx, dy);
      const scale = Math.min(distance / 300, 1) / (distance || 1);
      targetX = dx * scale * 12; targetY = dy * scale * 17;
    }
    const dt = previous === null ? 1000 / 60 : Math.min(Math.max(time - previous, 0), 50);
    previous = time;
    const ease = 1 - Math.exp(-dt / 85);
    currentX += (targetX - currentX) * ease;
    currentY += (targetY - currentY) * ease;
    const settled = Math.hypot(targetX - currentX, targetY - currentY) < .02;
    if (settled) { currentX = targetX; currentY = targetY; }
    const transform = 'translate(' + currentX.toFixed(3) + ' ' + currentY.toFixed(3) + ')';
    for (const eye of eyes) eye.setAttribute('transform', transform);
    if (!settled) frame = requestAnimationFrame(render);
    else { previous = null; if (!pointer) reset(); }
  }

  function move(event) {
    if (!enabled() || event.pointerType === 'touch') return reset();
    if (!Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return reset();
    pointer = { x: event.clientX, y: event.clientY };
    if (!frame) frame = requestAnimationFrame(render);
  }
  function recenter() {
    pointer = null;
    if (!enabled()) return reset();
    if (!frame && (currentX || currentY)) frame = requestAnimationFrame(render);
  }

  document.addEventListener('pointermove', move, { passive: true });
  document.documentElement.addEventListener('pointerleave', recenter);
  document.addEventListener('pointercancel', recenter);
  window.addEventListener('blur', reset);
  window.addEventListener('resize', reset);
  document.addEventListener('visibilitychange', reset);
  motion.addEventListener('change', reset);
  coarse.addEventListener('change', reset);
  if (wave && 'IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      wave.classList.toggle('is-offscreen', !entries[0].isIntersecting);
    }).observe(wave);
  }
})();

// QR and address work without JS; native dialog adds focus management.
(() => {
  const trigger = document.querySelector('.join-trigger');
  const dialog = document.querySelector('.join-dialog');
  const closeButton = document.querySelector('.join-close');
  if (!trigger || !dialog || !closeButton || typeof dialog.showModal !== 'function') return;
  const root = document.documentElement;
  let requestedFullscreen = false;
  let opening = false;
  const close = () => { if (dialog.open) dialog.close(); };
  const leaveFullscreen = () => {
    if (document.fullscreenElement === root && typeof document.exitFullscreen === 'function') {
      Promise.resolve(document.exitFullscreen()).catch(() => {});
    }
  };
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button > 0) return;
    event.preventDefault();
    if (dialog.open || opening) return;
    opening = true;
    const show = () => {
      opening = false;
      // Add the dialog AFTER the fullscreen root so it stays above the page.
      dialog.showModal();
      root.classList.add('join-is-open');
    };
    // Full-viewport dialog stays usable when browser fullscreen is unavailable.
    if (!document.fullscreenElement && typeof root.requestFullscreen === 'function') {
      requestedFullscreen = true;
      const fallback = () => { requestedFullscreen = false; show(); };
      try { Promise.resolve(root.requestFullscreen()).then(show, fallback); }
      catch { fallback(); }
    } else { show(); }
  });
  closeButton.addEventListener('click', close);
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  dialog.addEventListener('close', () => {
    root.classList.remove('join-is-open');
    if (requestedFullscreen) leaveFullscreen();
    requestedFullscreen = false;
    trigger.focus({ preventScroll: true });
  });
  document.addEventListener('fullscreenchange', () => {
    if (requestedFullscreen && !document.fullscreenElement) close();
  });
})();
