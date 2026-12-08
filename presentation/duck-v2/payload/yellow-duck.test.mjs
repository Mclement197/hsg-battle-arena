import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const script = await readFile(new URL('./hub-assets/yellow-duck.js', import.meta.url), 'utf8');
const css = await readFile(new URL('./hub-assets/yellow-duck.css', import.meta.url), 'utf8');

function harness(width = 320) {
  const handlers = new Map();
  const node = name => ({
    name, hidden: name === 'bubble', dataset: {}, attributes: {}, handlers: new Map(),
    style: { values: {}, setProperty(key, value) { this.values[key] = value; } },
    addEventListener(event, fn) { this.handlers.set(event, fn); },
    setAttribute(key, value) { this.attributes[key] = value; },
    removeAttribute(key) { delete this.attributes[key]; },
    toggleAttribute(key, value) { if (value) this.attributes[key] = ''; else delete this.attributes[key]; },
    contains(element) { return element === duck || element === pause; },
    querySelector(selector) { return ({ '.afp-duck__button': duck, '.afp-duck__pause': pause, '.afp-duck__bubble': bubble, span: glyph })[selector]; },
    emit(event, arg = {}) { this.handlers.get(event)?.(arg); },
    blur() { doc.activeElement = null; },
    matches(selector) { return selector === ':focus-visible' && !!this.focusVisible; },
  });
  const duck = node('duck'), pause = node('pause'), bubble = node('bubble'), glyph = node('glyph'), root = node('root');
  const dialog = { open: false };
  const doc = {
    body: { insertAdjacentHTML(where, markup) { assert.equal(where, 'beforeend'); assert.match(markup, /I'm fixing bugs!/); } },
    activeElement: null, hidden: false, fullscreenElement: null,
    getElementById(id) { return id === 'afp-duck' ? (this.inserted ? root : null) : dialog; },
    querySelectorAll() { return this.links ?? []; },
    addEventListener(name, fn) { handlers.set(name, fn); },
  };
  const originalInsert = doc.body.insertAdjacentHTML;
  doc.body.insertAdjacentHTML = (...args) => { originalInsert(...args); doc.inserted = true; };
  const winHandlers = new Map();
  const media = { matches: false, addEventListener(name, fn) { this.onchange = fn; } };
  const frames = new Map(), timers = new Map();
  let next = 0, now = 0;
  const context = { document: doc, innerWidth: width, innerHeight: 844, matchMedia: () => media,
    requestAnimationFrame(fn) { frames.set(++next, fn); return next; },
    cancelAnimationFrame(id) { frames.delete(id); },
    setTimeout(fn, ms) { timers.set(++next, { fn, at: now + ms }); return next; },
    clearTimeout(id) { timers.delete(id); },
    performance: { now: () => now },
    window: { addEventListener(name, fn) { winHandlers.set(name, fn); } },
    MutationObserver: class { constructor(fn) { this.notify = fn; observers.push(this); } observe() {} },
  };
  const observers = [];
  runInNewContext(script, context);
  function step(ms) {
    now += ms;
    for (const [id, timer] of [...timers]) if (timer.at <= now) { timers.delete(id); timer.fn(); }
    const pending = [...frames]; frames.clear(); pending.forEach(([, fn]) => fn(now));
  }
  return { root, duck, pause, bubble, glyph, dialog, doc, media, frames, context, step,
    emit(name, event = {}) { handlers.get(name)?.(event); },
    resize(value) { context.innerWidth = value; winHandlers.get('resize')(); },
    notify() { observers.forEach(o => o.notify()); },
    x() { return Number.parseFloat(root.style.values['--afp-duck-x']); },
    now: () => now,
  };
}

test('pixel reference artwork has one boost target and no stop controls', () => {
  assert.ok(script.includes('Yellow rubber duck'));
  assert.ok(script.includes('fill="#ffdc35"'));
  for (const forbidden of ['afp-duck__pause', 'pointerenter', 'focusin', 'dismissed', 'paused =']) assert.equal(script.includes(forbidden), false, forbidden);
  assert.match(css, /stroke: none; stroke-width: 0/);
  assert.match(css, /pointer-events: none/);
  assert.match(css, /pointer-events: auto/);
  assert.match(css, /safe-area-inset-bottom/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  for (const forbidden of ['fetch(', 'XMLHttpRequest', 'eval(', 'getBoundingClientRect']) assert.equal(script.includes(forbidden), false, forbidden);
});

test('travel and varied jumps continue, reverse and clamp after resize', () => {
  const h = harness();
  const ys = [];
  for (let i = 0; i < 150; i++) { h.step(16); ys.push(Number.parseFloat(h.root.style.values['--afp-duck-y'])); assert.equal(h.frames.size, 1); }
  assert.ok(h.x() > 12);
  assert.ok(Math.min(...ys) <= -35);
  assert.ok(ys.includes(0));
  h.resize(160); assert.ok(h.x() <= 78);
  h.step(16); assert.equal(h.root.dataset.direction, 'left');
  for (let i = 0; i < 150; i++) h.step(16);
  assert.ok(h.x() >= 8 && h.x() <= 78);
});

test('hover, keyboard focus and Escape cannot pause or dismiss the duck', () => {
  const h = harness(1000);
  h.duck.emit('pointerenter'); h.doc.activeElement = h.duck;
  h.root.emit('focusin', { target: h.duck }); h.emit('keydown', { key: 'Escape' });
  assert.equal(h.frames.size, 1); assert.equal(h.root.hidden, false);
  h.step(16); const x = h.x(); h.step(50); assert.ok(h.x() > x);
  assert.equal(h.frames.size, 1);
});

test('click boost refreshes without stacking or duplicating frames and bubble expires', () => {
  const h = harness(1000); h.doc.activeElement = h.duck;
  h.duck.emit('click', { detail: 1 }); assert.equal(h.bubble.hidden, false);
  h.step(16); const x = h.x();
  for (let i = 0; i < 63; i++) h.step(16);
  assert.ok(h.x() - x > 150); assert.equal(h.frames.size, 1);
  h.duck.emit('click', { detail: 1 });
  for (let i = 0; i < 260; i++) h.step(16);
  assert.equal(h.bubble.hidden, true); assert.ok(!('data-boosted' in h.root.attributes));
  assert.equal(h.frames.size, 1);
  const normal = h.x(); h.step(50); assert.ok(Math.abs(h.x() - normal) <= 4);
});

test('keyboard activation boosts immediately without halting travel', () => {
  const h = harness(1000); h.doc.activeElement = h.duck;
  h.duck.emit('click', { detail: 0 });
  assert.equal(h.bubble.hidden, false); assert.ok('data-boosted' in h.root.attributes);
  h.step(16); const x = h.x(); h.step(50); assert.ok(h.x() - x >= 9);
  assert.equal(h.frames.size, 1);
});

test('hidden tabs, QR/fullscreen and reduced motion keep their safety exceptions', () => {
  const h = harness();
  h.doc.hidden = true; h.emit('visibilitychange'); assert.equal(h.frames.size, 0);
  h.doc.hidden = false; h.emit('visibilitychange'); assert.equal(h.frames.size, 1);
  h.dialog.open = true; h.notify(); assert.equal(h.root.hidden, true); assert.equal(h.frames.size, 0);
  h.emit('keydown', { key: 'Escape' }); h.dialog.open = false; h.notify(); assert.equal(h.root.hidden, false);
  h.doc.fullscreenElement = {}; h.emit('fullscreenchange'); assert.equal(h.root.hidden, true);
  h.doc.fullscreenElement = null; h.emit('fullscreenchange'); assert.equal(h.root.hidden, false);
  h.media.matches = true; h.media.onchange(); assert.equal(h.frames.size, 0);
  assert.equal(Number.parseFloat(h.root.style.values['--afp-duck-y']), 0);
  h.duck.emit('click', { detail: 0 }); assert.equal(h.bubble.hidden, false); assert.equal(h.frames.size, 0);
  assert.ok(!('data-boosted' in h.root.attributes));
});

test('short viewports bound the jump height', () => {
  const h = harness(320); h.context.innerHeight = 190;
  for (let i = 0; i < 150; i++) h.step(16);
  assert.equal(Number.parseFloat(h.root.style.values['--afp-duck-y']), 0);
});
