import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const source = await readFile(new URL('./hub-assets/hub.js', import.meta.url), 'utf8');
function fixture({ reduced = false, coarse = false, size = 512, missing = false } = {}) {
  const target = () => ({ listeners: {}, addEventListener(type, fn) { this.listeners[type] = fn; }, emit(type, event = {}) { this.listeners[type]?.(event); } });
  const eyes = Array.from({ length: 2 }, () => ({ value: null, setAttribute(name, value) { assert.equal(name, 'transform'); this.value = value; }, removeAttribute() { this.value = null; } }));
  let reads = 0;
  const cat = { getBoundingClientRect() { reads++; return { left: 10, top: 20, width: size, height: size }; } };
  const wave = { classList: { toggle(name, value) { assert.equal(name, 'is-offscreen'); this.offscreen = value; } } };
  const document = Object.assign(target(), { hidden: false, documentElement: target(), querySelectorAll: () => eyes, querySelector: selector => selector === '.repo-logo' ? (missing ? null : cat) : wave });
  const window = target();
  const media = [Object.assign(target(), { matches: reduced }), Object.assign(target(), { matches: coarse })];
  const frames = new Map(); let id = 0; let observe; let time = 0;
  class IntersectionObserver { constructor(callback) { observe = callback; } observe(element) { assert.equal(element, wave); } }
  window.IntersectionObserver = IntersectionObserver;
  runInNewContext(source, { document, window, matchMedia: query => media[query.includes('reduced') ? 0 : 1], requestAnimationFrame: fn => { frames.set(++id, fn); return id; }, cancelAnimationFrame: id => frames.delete(id), IntersectionObserver });
  return { eyes, document, window, media, frames, wave, reads: () => reads, observe: value => observe([{ isIntersecting: value }]), move(x, y, pointerType = 'mouse') { document.emit('pointermove', { clientX: x, clientY: y, pointerType }); }, flush() { const pending = [...frames]; frames.clear(); time += 1000 / 60; for (const [, fn] of pending) fn(time); }, settle() { for(let i=0; frames.size && i<100; i++) this.flush(); assert.equal(frames.size, 0); }, offset() { return eyes[0].value?.match(/-?\d+\.?\d*/g).map(Number); } };
}

test('pointer events coalesce to one geometry read/frame and latest position wins', () => {
  const f = fixture();
  f.move(-1000, 271); f.move(10000, 271);
  assert.equal(f.frames.size, 1); assert.equal(f.reads(), 0);
  f.flush();
  assert.ok(f.offset()[0] > 0 && f.offset()[0] < 12);
  assert.equal(f.offset()[1], 0);
  assert.equal(f.eyes[0].value, f.eyes[1].value);
  assert.equal(f.reads(), 1); assert.equal(f.frames.size, 1);
  f.settle(); assert.deepEqual(f.offset(), [12, 0]);
});

test('center, near, far and all quadrants stay within the pupil ellipse at different SVG sizes', () => {
  for (const size of [80, 160, 180, 320]) {
    const f = fixture({ size }); const center = { x: 10 + size / 2, y: 20 + size * 251 / 512 };
    f.move(center.x, center.y); f.settle(); assert.deepEqual(f.offset(), [0, 0]);
    f.move(center.x + 150 * size / 512, center.y); f.settle(); assert.deepEqual(f.offset(), [6, 0]);
    for (const dx of [-10000, 10000]) for (const dy of [-10000, 10000]) {
      f.move(center.x + dx, center.y + dy); f.settle(); const [x, y] = f.offset();
      assert.ok(x * dx > 0 && y * dy > 0);
      assert.ok((x / 12) ** 2 + (y / 17) ** 2 <= 1.003);
    }
  }
});

test('blur, resize and visibility cancel pending work and center pupils', () => {
  for (const [owner, event] of [['window', 'blur'], ['window', 'resize'], ['document', 'visibilitychange']]) {
    const f = fixture(); f.move(1000, 1000); f.flush(); assert.notEqual(f.eyes[0].value, null);
    f.move(-1000, -1000);
    (owner === 'root' ? f.document.documentElement : f[owner]).emit(event);
    assert.equal(f.frames.size, 0); assert.ok(f.eyes.every(eye => eye.value === null));
  }
});

test('reduced motion, coarse pointers, touch and hidden pages never schedule pupil animation', () => {
  for (const options of [{ reduced: true }, { coarse: true }, {}]) {
    const f = fixture(options); if (!options.reduced && !options.coarse) f.document.hidden = true;
    f.move(1000, 1000); assert.equal(f.frames.size, 0); assert.equal(f.eyes[0].value, null);
  }
  const f = fixture(); f.move(1000, 1000, 'touch'); assert.equal(f.frames.size, 0);
});

test('live preference changes reset immediately and can re-enable tracking', () => {
  for (const index of [0, 1]) {
    const f = fixture(); f.move(1000, 1000); f.flush(); f.move(2000, 2000);
    f.media[index].matches = true; f.media[index].emit('change');
    assert.equal(f.frames.size, 0); assert.equal(f.eyes[0].value, null);
    f.move(1000, 1000); assert.equal(f.frames.size, 0);
    f.media[index].matches = false; f.media[index].emit('change');
    f.move(1000, 1000); assert.equal(f.frames.size, 1);
  }
});

test('offscreen wave pauses and missing/zero-size cat fails safely', () => {
  const f = fixture(); f.observe(false); assert.equal(f.wave.classList.offscreen, true);
  f.observe(true); assert.equal(f.wave.classList.offscreen, false);
  const zero = fixture({ size: 0 }); zero.move(1000, 1000); zero.flush(); assert.equal(zero.eyes[0].value, null);
  const absent = fixture({ missing: true }); absent.move(1000, 1000); assert.equal(absent.frames.size, 0);
});

test('leave and cancel ease back to center, then stop without idle frames', () => {
  for(const [owner,event] of [['root','pointerleave'],['document','pointercancel']]) {
    const f=fixture(); f.move(10000,271); f.settle();
    (owner==='root'?f.document.documentElement:f.document).emit(event);
    f.flush(); assert.ok(f.offset()[0]>0 && f.offset()[0]<12);
    f.settle(); assert.equal(f.eyes[0].value,null);
  }
});

test('frame-rate-independent easing and bounded continuous reversals', () => {
  const f=fixture();
  for(let i=0;i<100;i++) {f.move(i%2?10000:-10000,i%3?10000:-10000);f.flush();const [x,y]=f.offset();assert.ok((x/12)**2+(y/17)**2 <= 1.001);}
  assert.ok(source.includes('Math.exp(-dt / 85)'));
  f.move(NaN,100); assert.equal(f.frames.size,0);
});

test('redesigned hub keeps the exact logo, overlay coordinates and bounded motif', async () => {
  const html = await readFile(new URL('./index.html', import.meta.url), 'utf8');
  assert.match(html, /src="\/hub-assets\/github-logo.png" width="512" height="512"/);
  assert.match(html, /viewBox="0 0 512 512"/);
  assert.match(html, /cx="194" cy="251"/);
  assert.match(html, /cx="318" cy="251"/);
  assert.doesNotMatch(html, /cat-face|cat-ear|cat-nose|wave-track|intro-wave/);
  assert.match(html, /class="intro-rule" aria-hidden="true"><span><\/span><span><\/span><span><\/span>/);
  const css = (await readFile(new URL('./hub-assets/hub.css', import.meta.url), 'utf8')).replace(/\s+/g, '');
  assert.match(css, /gap:10px;height:82px;padding-bottom:8px;overflow:hidden/);
  assert.ok(css.includes('height:30px;flex:002px'));
  assert.ok(css.includes('height:52px;flex:002px'));
  assert.doesNotMatch(css, /translateX|scaleX|wave-track|wave-drift/);
});

test('homepage inherits game tokens, local typography and semantic responsive navigation', async () => {
  const html = await readFile(new URL('./index.html', import.meta.url), 'utf8');
  const css = await readFile(new URL('./hub-assets/hub.css', import.meta.url), 'utf8');
  for (const color of ['#031910', '#092b20', '#f0fff7', '#b1cebf', '#3d6957', '#39eea1', '#c5ffe1']) assert.ok(css.includes(color), color);
  assert.match(css, /font-family: 'Barlow Condensed'/);
  assert.match(css, /max-width: 760px/);
  assert.match(css, /forced-colors: active/);
  assert.match(html, /class="skip-link" href="#main-content"/);
  assert.match(html, /<main id="main-content">/);
  assert.equal((html.match(/<h1 /g) ?? []).length, 1);
  assert.match(html, /<nav class="tool-list" aria-label="Project tools">/);
  assert.match(html, /aria-labelledby="game-title game-action" aria-describedby="game-description"/);
  assert.equal((html.match(/class="tool-link"/g) ?? []).length, 4);
  assert.match(html, /name="color-scheme" content="dark"/);
  assert.doesNotMatch(html + css, /fonts\.google|https?:\/\/(?!(?:github\.com|afp\.mclement\.ch)(?:\/|"))/);
});
