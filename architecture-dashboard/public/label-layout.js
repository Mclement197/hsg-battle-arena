// Coordinates and sizes are CSS pixels. Hidden entries remain selectable in the component list.
export function packLabels(items, width, height, obstacle = null) {
  const margin = 5, gap = 3;
  const intersects = (a, b) => a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y;
  const occupied = obstacle ? (Array.isArray(obstacle) ? [...obstacle] : [obstacle]) : [];
  const icons = items.filter(i => i.inView).map(i => i.icon || ({x:i.x-11,y:i.y-11,w:22,h:22}));
  const result = new Map();
  for (const item of [...items].sort((a,b) => Number(b.selected)-Number(a.selected) || a.priority-b.priority)) {
    if (!item.inView || item.w > width-2*margin || item.h > height-2*margin) { result.set(item.id,null); continue; }
    let chosen = null;
    // Prefer a short leader above the sculpture, then fan out deterministically.
    for (const distance of width < 600 ? [26,42,60,82,108] : [26,42,60,82,108,140,175]) {
      for (const [dx,dy] of [[0,-1],[1,-1],[-1,-1],[1,0],[-1,0],[0,1],[1,1],[-1,1]]) {
        const x=Math.round(item.x+dx*distance-item.w/2), y=Math.round(item.y+dy*distance-item.h/2);
        const box={x,y,w:item.w,h:item.h};
        if (x<margin || y<margin || x+item.w>width-margin || y+item.h>height-margin) continue;
        if (occupied.some(other=>intersects(box,other)) || icons.some(icon=>intersects(box,icon))) continue;
        chosen=box; break;
      }
      if(chosen)break;
    }
    result.set(item.id,chosen);
    if(chosen)occupied.push(chosen);
  }
  return result;
}
