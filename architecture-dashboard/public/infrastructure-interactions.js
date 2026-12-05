// Keep picking independent of OrbitControls: it owns camera movement and pointer capture.
export function bindCanvasInteractions(canvas, pick, onContextLost) {
  const pointers = new Map();
  let multiTouch = false;
  const clear = id => {
    pointers.delete(id);
    if (!pointers.size) multiTouch = false;
  };
  canvas.addEventListener('pointerdown', e => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, button: e.button, maxMovement: 0 });
    if (pointers.size > 1) multiTouch = true;
  });
  canvas.addEventListener('pointermove', e => {
    const down = pointers.get(e.pointerId);
    if (down) down.maxMovement = Math.max(down.maxMovement, Math.hypot(e.clientX - down.x, e.clientY - down.y));
  });
  canvas.addEventListener('pointerup', e => {
    const down = pointers.get(e.pointerId);
    const eligible = down && pointers.size === 1 && !multiTouch && down.button === 0 && e.button === 0 &&
      Math.max(down.maxMovement, Math.hypot(e.clientX - down.x, e.clientY - down.y)) <= 5;
    clear(e.pointerId);
    if (eligible) pick(e);
  });
  canvas.addEventListener('pointercancel', e => {
    if (pointers.has(e.pointerId)) multiTouch = true;
    clear(e.pointerId);
  });
  canvas.addEventListener('lostpointercapture', e => {
    if (pointers.has(e.pointerId)) multiTouch = true;
    clear(e.pointerId);
  });
  // WebGL context loss does not bubble from the canvas to its parent.
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); onContextLost(); }, { once: true });
}

// Coordinates stay inside the scene even on narrow viewports or after camera orbit.
export function bubbleCoordinates(host, anchor, width, height, detached=false) {
  const x=Math.max(8,Math.min(host.width-width-8,anchor.left-host.left+anchor.width/2-width/2));
  const below=detached?8:anchor.bottom-host.top+7,above=anchor.top-host.top-height-7;
  const y=Math.max(8,Math.min(host.height-height-8,below+height>host.height-8&&above>=8?above:below));
  return {x,y};
}
