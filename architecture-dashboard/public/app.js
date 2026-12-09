'use strict';
const basePath = document.querySelector('meta[name="architecture-base-path"]').content;
const $ = id => document.getElementById(id);
let model = null, revision = null, timer = null, polling = false, submitting = false, cooldownUntil = 0, requestError = '';
const viewIds = ['overview','game','component','sequence','class','usage'];
const gameViews = new Set(['game','component','sequence','class']);
const captions = {
  overview: 'Containment is not a runtime dependency. Source links and extracted imports below are the evidence. Scroll the canvas for large views.',
  game: 'Bot, Friend and Groups are distinct game modes. Flow arrows are authored interpretations, not a runtime trace. Scroll the canvas for large views.',
  component: 'UML component connections show responsibilities and interfaces; they are not deployment links. Source-backed explanations follow. Scroll the canvas for large views.',
  sequence: 'UML lifelines and messages describe an authored interaction, not an execution trace. Read alternative paths as alternatives, not concurrent actions. Scroll the canvas for large views.',
  class: 'UML relationships distinguish real JavaScript classes from conceptual state records; multiplicity and ownership are authored interpretations. Scroll the canvas for large views.',
  usage: 'Reporting components do not consume game state. Flow arrows are authored interpretations. Source-backed explanations follow. Scroll the canvas for large views.'
};
const lectureHeading = { component: 'Lecture 04 · Components', sequence: 'Lecture 04 · Sequence', class: 'Lecture 05 · Classes' };
const viewId = () => viewIds.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'overview';
function sourceLink(path, line = 1) {
  const a = document.createElement('a'); a.className = 'source';
  a.href = basePath + '/sources/' + path + '#L' + line; a.target = '_blank'; a.rel = 'noopener';
  a.textContent = path + ':' + line; return a;
}
function applyZoom() {
  const scale = $('zoom').value, diagram = $('diagram');
  $('canvas').className = 'canvas ' + (scale === 'fit' ? 'fit' : 'zoom-' + scale);
  // Percentages are relative to the exported SVG, never to the viewport.
  diagram.style.width = scale === 'fit' || !diagram.naturalWidth ? '' : (diagram.naturalWidth * Number(scale) / 100) + 'px';
}
function showView() {
  if (!model) return;
  const id = viewId(), view = model.views.find(v => v.id === id);
  if (!view) {
    $('diagram').hidden = true;
    $('steps').replaceChildren();
    issue('This diagram is not available in the current source snapshot. Awaiting the updated renderer.');
    return;
  }
  document.querySelectorAll('[data-view]').forEach(a => a.setAttribute('aria-current', a.dataset.view === id ? 'page' : 'false'));
  $('title').textContent = view.name; $('summary').textContent = view.summary;
  $('diagram-caption').textContent = captions[id];
  const explanation = Array.isArray(view.explanation) ? view.explanation : [];
  $('presentation-section').hidden = !explanation.length;
  $('presentation-heading').textContent = lectureHeading[id] || 'Five presentation points';
  $('presentation-points').replaceChildren(...explanation.map(point => {
    const li = document.createElement('li'), title = document.createElement('strong'), body = document.createElement('p');
    title.textContent = point.title; body.textContent = point.text;
    li.append(title, body); return li;
  }));
  $('modes-section').hidden = id !== 'game' || !view.modes?.length;
  $('modes-list').replaceChildren(...(id === 'game' ? view.modes || [] : []).map(mode => {
    const li = document.createElement('li'), title = document.createElement('strong'), body = document.createElement('p');
    title.textContent = mode.label; body.textContent = mode.detail;
    li.append(title, body); return li;
  }));
  $('rules-note').textContent = model.views.find(item => item.id === 'game')?.rulesNote || '';
  $('evidence-intro').textContent = gameViews.has(id)
    ? 'Start with the reading guide, then open Components & source evidence below to check the implementation. These are source-backed interpretations, not live traces.'
    : 'Each component is linked to local extracted metadata. These links never expose raw source.';
  $('diagram').src = basePath + '/diagrams/' + id + '.svg?revision=' + revision;
  $('diagram').alt = view.name + '. A text explanation and source evidence follow the diagram.';
  $('diagram').hidden = false;
  $('download').href = basePath + '/diagrams/' + id + '.drawio';
  $('svg-download').href = basePath + '/diagrams/' + id + '.svg';
  const steps = model.nodes.filter(n => view.nodes.includes(n.id)).map(node => {
    const li = document.createElement('li'), heading = document.createElement('h3'), p = document.createElement('p');
    heading.textContent = node.label; p.textContent = node.properties.description;
    li.append(heading, p, sourceLink(node.provenance.path, node.provenance.line)); return li;
  });
  $('steps').replaceChildren(...steps);
  if (!steps.length) { const li = document.createElement('li'); li.textContent = 'No supported component definitions found. Check the source inventory for missing files or parse failures.'; $('steps').append(li); }
  $('rules-section').hidden = !gameViews.has(id) || !Object.keys(model.rules).length;
  $('rules').replaceChildren(...Object.entries(model.rules).map(([key, value]) => {
    const d = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = key; dd.textContent = key === 'turnMs' ? value + ' ms' : value;
    d.append(dt,dd); return d;
  }));
  inventory();
}
function inventory() {
  if (!model) return;
  const query = $('filter').value.toLowerCase(), id = viewId();
  const files = model.files.filter(f => (id === 'overview' || f.path.startsWith(gameViews.has(id) ? 'game/' : 'usage-dashboard/')) && f.path.toLowerCase().includes(query));
  $('coverage').textContent = files.length + ' matching files · ' + model.coverage.files + ' scanned in checkout · ' + model.imports.length + ' extracted local imports';
  $('policy').textContent = model.coverage.policy;
  const errors = model.files.filter(f => f.parseError);
  $('warnings').textContent = [...model.coverage.skipped, errors.length ? errors.length + ' source parse failure(s); affected flow components are omitted.' : ''].filter(Boolean).join(' · ');
  const open = new Set([...$('files').querySelectorAll('details[open]')].map(d => d.dataset.path));
  $('files').replaceChildren(...files.map(file => {
    const d = document.createElement('details'), summary = document.createElement('summary'), meta = document.createElement('p'), list = document.createElement('ul');
    d.dataset.path = file.path; d.open = open.has(file.path);
    summary.textContent = file.path + (file.parseError ? ' — parse failed' : '');
    meta.append(sourceLink(file.path), document.createTextNode(' · ' + file.bytes + ' bytes · source hash ' + file.hash.slice(0,12)));
    for (const item of file.imports) {
      const li = document.createElement('li'); li.append(document.createTextNode('Imports '), sourceLink(item.target), document.createTextNode(' at line ' + item.line + ' (extracted)')); list.append(li);
    }
    for (const symbol of file.symbols) { const li = document.createElement('li'); li.textContent = symbol.name + ' · line ' + symbol.line + ' (extracted definition)'; list.append(li); }
    if (!list.children.length) { const li = document.createElement('li'); li.textContent = 'File presence and hash only; no supported definitions or local imports.'; list.append(li); }
    d.append(summary,meta,list); return d;
  }));
  if (!files.length) $('files').textContent = 'No matching allowlisted files. Try another filename.';
}
function issue(message) { $('error').hidden = !message; $('error').textContent = message; }
async function poll() {
  clearTimeout(timer);
  if (document.hidden || polling) return;
  polling = true;
  try {
    const response = await fetch(basePath + '/api/model', { cache: 'no-store', signal: AbortSignal.timeout(7000) });
    if (!response.ok) throw new Error('Source endpoint unavailable');
    const next = await response.json();
    const changed = next.generationId !== revision;
    model = next;
    const busy = ['scan', 'render'].includes(next.job.phase);
    cooldownUntil = Date.now() + next.retryAfterMs;
    $('regenerate').disabled = busy || submitting || next.retryAfterMs > 0;
    $('regenerate').textContent = busy ? (next.job.phase === 'scan' ? 'Scanning…' : 'Rendering…') : 'Regenerate';
    $('status').textContent = busy ? 'Regeneration: ' + next.job.phase : next.status === 'ready' ? 'Source auto-sync enabled · regeneration done' : 'Regeneration failed';
    $('checked').textContent = 'Checked ' + new Date(next.checkedAt).toLocaleTimeString() + ' · revision ' + next.metadata.revision.slice(0,8) + ' · generation ' + next.generation;
    issue(next.status === 'ready' ? requestError : 'The last scan or render failed. Showing the last good architecture; automatic retry continues. Check source limits and local prerequisites.');
    if (changed) { revision = next.generationId; showView(); }
    if (!next.views.some(view => view.id === viewId())) issue('This diagram is not available in the current source snapshot. Awaiting the updated renderer.');
  } catch {
    $('status').textContent = 'Source connection unavailable';
    issue('Cannot reach the local architecture server. Previous diagram retained. Start npm start; this page retries automatically.');
  } finally { polling = false; if (!document.hidden) timer = setTimeout(poll, 1000); }
}
$('regenerate').addEventListener('click', async () => {
  if (submitting || Date.now() < cooldownUntil) return;
  submitting = true; $('regenerate').disabled = true; $('regenerate').textContent = 'Requesting…';
  try {
    const response = await fetch(basePath + '/api/regenerate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(7000) });
    if (!response.ok) throw new Error('Regeneration request failed (' + response.status + '). Previous diagram retained; retry shortly.');
    requestError = ''; issue('');
  } catch (error) { requestError = error.message; issue(requestError); }
  finally { submitting = false; $('regenerate').textContent = 'Regenerate'; $('regenerate').disabled = false; void poll(); }
});
$('zoom').addEventListener('change', applyZoom);
$('diagram').addEventListener('load', applyZoom);
$('filter').addEventListener('input', inventory);
window.addEventListener('hashchange', showView);
document.addEventListener('visibilitychange', () => { clearTimeout(timer); if (!document.hidden) void poll(); });
$('diagram').addEventListener('error', () => issue('The diagram could not load. Source explanations are still available; the next source update will retry.'));
void poll();
