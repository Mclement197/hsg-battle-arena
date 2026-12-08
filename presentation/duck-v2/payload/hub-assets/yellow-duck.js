/* Yellow rubber duck. Isolated native browser animation, no dependencies. */
(() => {
  if (!document.body || document.getElementById('afp-duck')) return;
  document.body.insertAdjacentHTML('beforeend', `<div class="afp-duck" id="afp-duck" data-direction="right"><button class="afp-duck__button" type="button" aria-label="Yellow rubber duck - boost and say I'm fixing bugs!" title="Give the duck a boost"><svg viewBox="0 0 92 100" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg"><g class="afp-duck__facing"><g class="afp-duck__foot afp-duck__foot--far"><path fill="#e77818" d="M44 78v12H33q-6 0-6 5h25V78z"/></g><g class="afp-duck__foot"><path fill="#ff9427" d="M58 78v12H47q-6 0-6 5h25V78z"/></g><g class="afp-duck__character"><path fill="#e8a916" d="M19 49Q10 48 7 38q-5 23 8 34 9 14 34 14 29 0 32-19 3-16-16-22z"/><path fill="#ffdc35" d="M20 47Q9 45 7 38q1 21 16 34 10 9 29 8 24-1 27-16 2-12-16-17z"/><circle fill="#ffdc35" cx="58" cy="32" r="23"/><path fill="#ffe96b" d="M42 25q3-13 16-13 5 0 9 3-17-1-25 10z"/><path fill="#f28b1d" d="M74 30q11-2 14 4 0 7-15 8l-5-6z"/><path fill="#ffab30" d="M74 30q11-2 14 4l-17 2z"/><circle fill="#20271c" cx="65" cy="26" r="3.5"/><circle fill="#fff7ca" cx="66" cy="25" r="1"/><path fill="#efbd23" d="M30 56q13-7 30 2-7 17-22 13-9-3-8-15z"/><path fill="#ffe96b" d="M17 53q1 9 9 13" stroke="#ffe96b" stroke-width="3" fill-rule="evenodd"/></g></g></svg></button><span class="afp-duck__bubble" role="status" aria-live="polite" hidden>I'm fixing bugs!</span></div>`);
  const root = document.getElementById('afp-duck');
  const duck = root.querySelector('.afp-duck__button');
  const bubble = root.querySelector('.afp-duck__bubble');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const dialog = document.getElementById('join-dialog');
  const clamp = (value, min, max) => Math.max(min, Math.min(value, max));
  let width = innerWidth;
  let track = width <= 600 ? 74 : 92;
  let x = 12;
  let jump = 0;
  let jumpTime = 0;
  let direction = 1;
  let last = 0;
  let frame = 0;
  let boostedUntil = 0;
  let bubbleTimer = 0;
  const heights = [30, 58, 40, 70];
  function place() {
    x = clamp(x, 8, Math.max(8, width - track - 8));
    root.style.setProperty('--afp-duck-x', Math.round(x) + 'px');
    root.style.setProperty('--afp-duck-y', -Math.round(jump) + 'px');
    if (!bubble.hidden) root.style.setProperty('--afp-duck-bubble-x', (clamp(x + track / 2 - 80, 8, Math.max(8, width - 168)) - Math.round(x)) + 'px');
  }
  function obstructed() { return !!(dialog?.open || document.fullscreenElement); }
  function still() { return motion.matches || document.hidden || obstructed(); }
  function sync() {
    root.hidden = obstructed();
    root.toggleAttribute('data-still', still());
    if (motion.matches) { jump = 0; boostedUntil = 0; root.removeAttribute('data-boosted'); place(); }
    if (still() && frame) { cancelAnimationFrame(frame); frame = 0; last = 0; }
    if (!still() && !frame) { last = 0; frame = requestAnimationFrame(tick); }
  }
  function tick(now) {
    frame = 0;
    if (still()) { sync(); return; }
    const dt = last ? Math.min((now - last) / 1000, .05) : 0;
    last = now;
    if (boostedUntil && now >= boostedUntil) { boostedUntil = 0; root.removeAttribute('data-boosted'); }
    x += direction * (boostedUntil ? 190 : 76) * dt;
    const edge = Math.max(8, width - track - 8);
    if (x >= edge) { x = edge; direction = -1; root.dataset.direction = 'left'; }
    if (x <= 8) { x = 8; direction = 1; root.dataset.direction = 'right'; }
    jumpTime += dt * (boostedUntil ? 1.4 : 1);
    const hop = Math.floor(jumpTime / 1.15);
    const phase = Math.min((jumpTime % 1.15) / .86, 1);
    const desired = (heights[hop % heights.length] + (boostedUntil ? 20 : 0)) * (width <= 600 ? .75 : 1);
    const height = Math.min(desired, Math.max(0, innerHeight - (width <= 600 ? 80 : 100) - 110));
    jump = 4 * phase * (1 - phase) * height;
    place();
    frame = requestAnimationFrame(tick);
  }
  duck.addEventListener('click', () => {
    bubble.hidden = false;
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => { bubble.hidden = true; }, 2600);
    if (!motion.matches) {
      boostedUntil = performance.now() + 4000;
      root.setAttribute('data-boosted', '');
    }
    place(); sync();
  });
  document.addEventListener('visibilitychange', sync);
  document.addEventListener('fullscreenchange', sync);
  window.addEventListener('resize', () => { width = innerWidth; track = width <= 600 ? 74 : 92; jump = 0; place(); sync(); });
  motion.addEventListener('change', sync);
  if (dialog) new MutationObserver(sync).observe(dialog, { attributes: true, attributeFilter: ['open'] });
  place(); sync();
})();
