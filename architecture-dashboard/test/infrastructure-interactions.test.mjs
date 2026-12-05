import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { bindCanvasInteractions, bubbleCoordinates } from '../public/infrastructure-interactions.js';

function harness() {
  const canvas = new EventTarget();
  const parent = new EventTarget(); // Non-bubbling canvas events cannot reach this host.
  const selected = [];
  let lost = 0;
  bindCanvasInteractions(canvas, e => selected.push(e.pointerId), () => lost++);
  function pointer(type, pointerId, x = 10, y = 10, button = 0) {
    const event = new Event(type, { cancelable: true, bubbles: false });
    Object.assign(event, { pointerId, clientX: x, clientY: y, button });
    canvas.dispatchEvent(event);
    return event;
  }
  return { canvas, parent, selected, pointer, get lost() { return lost; } };
}

test('single primary click selects, keyboard/list selection contract and orbit controls remain wired', async () => {
  const h = harness();
  h.pointer('pointerdown', 1); h.pointer('pointerup', 1, 14, 13);
  assert.deepEqual(h.selected, [1]);
  const source = await readFile(new URL('../public/infrastructure.js', import.meta.url), 'utf8');
  const html = await readFile(new URL('../public/infrastructure.html', import.meta.url), 'utf8');
  assert.ok(source.includes('new OrbitControls(camera,renderer.domElement)'));
  assert.ok(source.includes('bindCanvasInteractions(renderer.domElement'));
  assert.ok(source.includes("button.addEventListener('click',()=>toggle(node.id,button))"));
  assert.ok(html.includes('id="selection-status" class="sr-only" role="status" aria-live="polite"'));
  assert.ok(source.includes("#selection-status').textContent='Expanded: '+node.name"));
});

test('pinch never picks either finger, including stationary last finger; fresh click works', () => {
  const h = harness();
  h.pointer('pointerdown', 1); h.pointer('pointerdown', 2, 20);
  h.pointer('pointermove', 2, 40); h.pointer('pointerup', 2, 40);
  h.pointer('pointerup', 1);
  assert.deepEqual(h.selected, []);
  h.pointer('pointerdown', 3); h.pointer('pointerup', 3);
  assert.deepEqual(h.selected, [3]);
});

test('out-and-back drag, mismatched pointer and secondary button do not pick', () => {
  const h = harness();
  h.pointer('pointerdown', 1); h.pointer('pointermove', 1, 30); h.pointer('pointermove', 1); h.pointer('pointerup', 1);
  h.pointer('pointerdown', 2); h.pointer('pointerup', 3); h.pointer('pointerup', 2, 16);
  h.pointer('pointerdown', 4, 10, 10, 2); h.pointer('pointerup', 4, 10, 10, 2);
  h.pointer('pointerdown', 5); h.pointer('pointerup', 5, 10, 10, 2);
  assert.deepEqual(h.selected, []);
});

test('cancel and lost capture invalidate gesture without affecting later clicks', () => {
  const h = harness();
  h.pointer('pointerdown', 1); h.pointer('pointercancel', 1); h.pointer('pointerup', 1);
  h.pointer('pointerdown', 2); h.pointer('lostpointercapture', 2); h.pointer('pointerup', 2);
  h.pointer('pointerdown', 3); h.pointer('pointerdown', 4); h.pointer('pointercancel', 4); h.pointer('pointerup', 3);
  assert.deepEqual(h.selected, []);
  h.pointer('pointerdown', 5); h.pointer('pointerup', 5);
  assert.deepEqual(h.selected, [5]);
});

test('non-bubbling cancelable WebGL loss on canvas invokes fallback once', async () => {
  const h = harness(); let hostLost = 0;
  h.parent.addEventListener('webglcontextlost', () => hostLost++);
  const event = new Event('webglcontextlost', { cancelable: true, bubbles: false });
  h.canvas.dispatchEvent(event);
  assert.equal(event.defaultPrevented, true);
  assert.equal(h.lost, 1); assert.equal(hostLost, 0);
  h.canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
  assert.equal(h.lost, 1);
  const html = await readFile(new URL('../public/infrastructure.html', import.meta.url), 'utf8');
  assert.match(html, /id="scene-fallback" hidden>3D rendering is unavailable here. Use the component list/);
});

test('bubbles clamp within a 360px viewport and flip above low anchors',()=>{
  const host={left:0,top:0,width:320,height:420};
  for(const anchor of [{left:0,top:10,width:44,height:44,bottom:54},{left:280,top:375,width:44,height:44,bottom:419},{left:140,top:200,width:44,height:44,bottom:244}]){
    const {x,y}=bubbleCoordinates(host,anchor,290,280);
    assert.ok(x>=8&&x+290<=312,{x,y});assert.ok(y>=8&&y+280<=412,{x,y});
  }
  assert.ok(bubbleCoordinates(host,{left:200,top:375,width:44,height:44,bottom:419},290,280).y<100);
});
