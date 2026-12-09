/* Duck v2: crisp pixel artwork derived from the user-supplied reference. No dependencies. */
(() => {
  if (!document.body || document.getElementById('afp-duck')) return;
  document.body.insertAdjacentHTML('beforeend', `<div class="afp-duck" id="afp-duck" data-direction="right"><button class="afp-duck__button" type="button" aria-label="Pixel duck — boost and say I'm fixing bugs!" title="Give the duck a boost"><svg viewBox="-1 -1 37 40" aria-hidden="true" focusable="false" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg"><g class="afp-duck__facing"><g class="afp-duck__foot afp-duck__foot--far"><path fill="#0b0d0d" d="M18 32h2v1H18z M21 32h1v1H21z M19 33h1v1H19z M21 33h1v1H21z M18 34h1v1H18z M22 34h1v1H22z M23 35h1v1H23z M18 36h6v1H18z"/><path fill="#ed8a24" d="M20 32h1v1H20z M18 33h1v1H18z M20 33h1v1H20z M18 35h1v1H18z M20 35h2v1H20z"/><path fill="#ffc739" d="M19 34h3v1H19z M19 35h1v1H19z M22 35h1v1H22z"/></g><g class="afp-duck__foot"><path fill="#0b0d0d" d="M16 32h1v1H16z M15 33h2v1H15z M13 34h2v1H13z M17 34h1v1H17z M12 35h1v1H12z M15 35h2v1H15z M12 36h6v1H12z"/><path fill="#ed8a24" d="M17 32h1v1H17z M17 33h1v1H17z M15 34h2v1H15z"/><path fill="#ffc739" d="M13 35h2v1H13z M17 35h1v1H17z"/></g><g class="afp-duck__character"><path fill="#0b0d0d" d="M9 0h4v1H9z M8 1h1v1H8z M13 1h1v1H13z M7 2h1v1H7z M14 2h1v1H14z M6 3h1v1H6z M10 3h2v1H10z M15 3h1v1H15z M5 4h3v1H5z M10 4h2v1H10z M15 4h1v1H15z M3 5h2v1H3z M15 5h1v1H15z M0 6h3v1H0z M7 6h1v1H7z M15 6h1v1H15z M0 7h1v1H0z M6 7h3v1H6z M14 7h1v1H14z M1 8h1v1H1z M4 8h2v1H4z M8 8h1v1H8z M14 8h1v1H14z M2 9h2v1H2z M8 9h1v1H8z M14 9h1v1H14z M8 10h1v1H8z M14 10h1v1H14z M8 11h1v1H8z M13 11h1v1H13z M7 12h1v1H7z M13 12h1v1H13z M7 13h1v1H7z M12 13h1v1H12z M15 13h7v1H15z M33 13h2v1H33z M6 14h1v1H6z M12 14h3v1H12z M22 14h3v1H22z M31 14h2v1H31z M34 14h1v1H34z M6 15h1v1H6z M11 15h1v1H11z M25 15h2v1H25z M29 15h2v1H29z M34 15h1v1H34z M5 16h1v1H5z M27 16h2v1H27z M34 16h1v1H34z M5 17h1v1H5z M17 17h8v1H17z M33 17h2v1H33z M4 18h1v1H4z M25 18h1v1H25z M32 18h1v1H32z M34 18h1v1H34z M4 19h1v1H4z M20 19h8v1H20z M34 19h1v1H34z M4 20h1v1H4z M28 20h1v1H28z M33 20h1v1H33z M4 21h1v1H4z M28 21h1v1H28z M33 21h1v1H33z M4 22h1v1H4z M22 22h6v1H22z M32 22h1v1H32z M5 23h1v1H5z M14 23h1v1H14z M26 23h1v1H26z M31 23h1v1H31z M6 24h1v1H6z M15 24h2v1H15z M24 24h2v1H24z M30 24h1v1H30z M7 25h1v1H7z M17 25h7v1H17z M29 25h1v1H29z M8 26h2v1H8z M27 26h2v1H27z M10 27h2v1H10z M16 27h1v1H16z M23 27h1v1H23z M25 27h2v1H25z M12 28h5v1H12z M23 28h2v1H23z M14 29h1v1H14z M17 29h1v1H17z M23 29h1v1H23z M15 30h1v1H15z M18 30h1v1H18z M22 30h1v1H22z M16 31h6v1H16z"/><path fill="#ffffff" d="M9 1h3v1H9z M9 2h5v1H9z M8 3h2v1H8z M12 3h3v1H12z M8 4h2v1H8z M12 4h3v1H12z M8 5h7v1H8z M3 6h1v1H3z M9 6h5v1H9z M1 7h2v1H1z M9 7h5v1H9z M9 8h5v1H9z M9 9h5v1H9z M9 10h4v1H9z M9 11h4v1H9z M9 12h3v1H9z M8 13h4v1H8z M8 14h3v1H8z M7 15h4v1H7z M13 15h2v1H13z M7 16h4v1H7z M12 16h4v1H12z M6 17h10v1H6z M6 18h14v1H6z M6 19h13v1H6z M6 20h22v1H6z M6 21h6v1H6z M13 21h15v1H13z M6 22h7v1H6z M14 22h6v1H14z M7 23h6v1H7z M16 23h6v1H16z M8 24h4v1H8z"/><path fill="#edede9" d="M12 1h1v1H12z M8 2h1v1H8z M7 3h1v1H7z M8 6h1v1H8z M14 6h1v1H14z M13 10h1v1H13z M8 12h1v1H8z M12 12h1v1H12z M7 14h1v1H7z M11 14h1v1H11z M15 14h6v1H15z M12 15h1v1H12z M15 15h8v1H15z M6 16h1v1H6z M11 16h1v1H11z M16 16h9v1H16z M5 18h1v1H5z M20 18h5v1H20z M5 19h1v1H5z M5 20h1v1H5z M5 21h1v1H5z M12 21h1v1H12z M5 22h1v1H5z M13 22h1v1H13z M6 23h1v1H6z M13 23h1v1H13z M15 23h1v1H15z M22 23h4v1H22z M7 24h1v1H7z M12 24h2v1H12z M17 24h7v1H17z M8 25h8v1H8z M10 26h13v1H10z M12 27h4v1H12z M17 27h6v1H17z M18 28h5v1H18z M19 29h3v1H19z M20 30h1v1H20z"/><path fill="#ffe778" d="M5 5h2v1H5z M4 6h1v1H4z"/><path fill="#ffc739" d="M7 5h1v1H7z M5 6h2v1H5z M3 7h3v1H3z M2 8h2v1H2z"/><path fill="#c9c4bf" d="M21 14h1v1H21z M33 14h1v1H33z M23 15h2v1H23z M31 15h3v1H31z M25 16h2v1H25z M29 16h4v1H29z M16 17h1v1H16z M25 17h7v1H25z M26 18h6v1H26z M33 18h1v1H33z M19 19h1v1H19z M28 19h3v1H28z M32 19h2v1H32z M29 20h4v1H29z M29 21h4v1H29z M20 22h1v1H20z M29 22h3v1H29z M28 23h3v1H28z M14 24h1v1H14z M28 24h1v1H28z M16 25h1v1H16z M17 28h1v1H17z M18 29h1v1H18z M19 30h1v1H19z"/><path fill="#8e8780" d="M33 16h1v1H33z M32 17h1v1H32z M31 19h1v1H31z M21 22h1v1H21z M28 22h1v1H28z M27 23h1v1H27z M26 24h2v1H26z M29 24h1v1H29z M24 25h5v1H24z M23 26h4v1H23z M24 27h1v1H24z M15 29h2v1H15z M22 29h1v1H22z M16 30h2v1H16z M21 30h1v1H21z"/></g></g></svg></button><span class="afp-duck__bubble" role="status" aria-live="polite" hidden>I'm fixing bugs!</span></div>`);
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
