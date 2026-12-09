import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { buildSnapshot, dailyRows, makeRange } from '../src/telemetry.mjs';
import { installationSnapshot } from '../src/installation-usage.mjs';
import { installationDetails, unavailableInstallationDetails } from '../src/installation-details.mjs';

const now = new Date('2026-10-12T11:00:00Z');
const range = makeRange(now, 30);
const session = { agentId: 'main', key: 'agent:main:dashboard:fixture', sessionId: 'fixture-instance' };
const usage = { input: 100, output: 25, cacheRead: 40, cacheWrite: 5, totalTokens: 170, totalCost: 0.02, missingCostEntries: 0 };
function collectorSnapshot() {
  const report = {
    aggregates: {
      byModel: [{ provider: 'openai', model: 'fixture-model', count: 2, totals: usage }],
      modelDaily: [{ date: range.end, provider: 'openai', model: 'fixture-model', count: 2, tokens: 170, cost: 0.02 }]
    }, totals: usage
  };
  const audit = [{ eventId: 'fixture-event', kind: 'agent_run', action: 'agent.run.finished', status: 'succeeded',
    occurredAt: now.getTime() - 1000, agentId: session.agentId, sessionKey: session.key,
    sessionId: session.sessionId, runId: 'fixture-run' }];
  const value = buildSnapshot({ now, range, sessions: [session], rows: dailyRows(report, range), events: audit });
  // Exercise genuine older v1 snapshots without any chart extension.
  delete value.skillDaily; delete value.agentRunDaily; delete value.coverage.usageCharts;
  return value;
}

// Run the actual frontend against its HTML IDs; boot tests include all listeners and the initial fetch.
function frontend({ boot = false, status = 200, payload = collectorSnapshot(), path = '/usage', search = '', wait = undefined } = {}) {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map(match => match[1]));
  const requests = [];
  const intervals = [];
  const usageTimers = [];
  const openingTimers = [];
  let responsePayload = payload;
  let fetchWait = wait;
  let responseStatus = status;
  let activePayload = { observedAt: now.toISOString(), status: 'ok', agents: [] };
  let activeStatus = 200;
  let activeWait;
  const activeRequests = [];
  const nodes = new Map();
  const listeners = new Map();
  const location = { pathname: path, search };
  const setLocation = (href) => { const [pathname, query = ''] = href.split('?'); location.pathname = pathname; location.search = query ? '?' + query : ''; };
  class Node {
    constructor(tag = 'div') { this.tag = tag; this.children = []; this.textContent = ''; this.attributes = {}; this.style = {}; this.value = ''; this.hidden = false;
      this.classList = { values: new Set(), toggle: (name, enabled) => { if (enabled) this.classList.values.add(name); else this.classList.values.delete(name); } }; }
    append(...children) { this.children.push(...children); for (const child of children) { if (child && typeof child === 'object') child.parentNode = this; if (child.attributes?.id) nodes.set(child.attributes.id, child); } }
    insertBefore(child, before) { const index = this.children.indexOf(before); if (index < 0) return this.append(child); this.children.splice(index, 0, child); child.parentNode = this; }
    focus() {}
    hasAttribute(name) { return name in this.attributes; }
    replaceChildren(...children) { this.children = []; this.append(...children); }
    setAttribute(name, value) { this.attributes[name] = String(value); if (name === 'id') nodes.set(String(value), this); }
    getAttribute(name) { return this.attributes[name]; }
    getBoundingClientRect() { return { width: 760 }; }
    querySelector(tag) { return this.children.find((child) => child.tag === tag) ?? new Node(tag); }
    addEventListener(name, fn) { this.events ??= {}; this.events[name] = fn; }
    dispatch(name, event = {}) { this.events?.[name]?.(event); }
  }
  const document = {
    body: new Node(), hidden: false,
    addEventListener(name, fn) { listeners.set('document:' + name, fn); },
    getElementById: (id) => { assert.ok(ids.has(id) || nodes.has(id), 'No HTML element: ' + id); if (!nodes.has(id)) nodes.set(id, new Node()); return nodes.get(id); },
    querySelector: (selector) => { assert.equal(selector, '.skip-link'); return new Node('a'); },
    querySelectorAll: () => [],
    createElement: (tag) => new Node(tag), createElementNS: (_, tag) => new Node(tag),
    createTextNode: (content) => ({ textContent: content }),
    createDocumentFragment: () => new Node('fragment')
  };
  const source = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const boundary = source.indexOf("  $('refresh-button').addEventListener(");
  assert.ok(boundary > 0, 'frontend test boundary found');
  const exported = '\n  globalThis.contract = { state, validateSnapshot, addTotals, emptyTotals, renderSnapshot, renderFiltered, updateFreshness, renderRoute, navigate, renderSkills, renderHistory, loadUsage, loadActiveAgents };\n';
  let script = source.slice(0, boundary) + exported + (boot
    ? source.slice(boundary).replace('\n  loadUsage().then(() => loadActiveAgents());\n})();', '\n  globalThis.loaded = loadUsage();\n  globalThis.activeLoaded = globalThis.loaded.then(() => loadActiveAgents());\n})();')
    : '})();');
  class Clock extends Date { static now() { return now.getTime(); } }
  let graphMounts = 0;
  const context = { mountGraphMock: (host) => { graphMounts++; host.textContent = 'Mounted graph fixture'; }, document, window: { location, history: { pushState(_state, _title, href) { setLocation(href); }, replaceState(_state, _title, href) { setLocation(href); } }, scrollTo() {}, setTimeout(fn, delay) { if (delay === 5000) { const timer = { fn, delay, active: true }; usageTimers.push(timer); return -usageTimers.length; } if (delay === 3000) { const timer = { fn, delay, active: true }; openingTimers.push(timer); return -1000 - openingTimers.length; } return setTimeout(fn, delay); }, clearTimeout(id) { if (id <= -1001) openingTimers[-id - 1001].active = false; else if (id < 0) usageTimers[-id - 1].active = false; else clearTimeout(id); }, setInterval(fn, delay) { intervals.push({ fn, delay }); }, addEventListener(name, fn) { listeners.set('window:' + name, fn); } },
    Date: Clock, Intl, Map, Set, Math, Number, String, Object, Array, RegExp, Option: class {}, console, AbortController,
    fetch: async (path, options) => { if (path === '/usage/api/active-agents') { activeRequests.push({ path, options }); await activeWait; return { ok: activeStatus === 200, status: activeStatus, json: async () => activePayload }; } requests.push({ path, options }); await fetchWait; return { ok: responseStatus === 200, status: responseStatus, json: async () => responsePayload }; } };
  vm.runInNewContext(script, context, { filename: 'public/app.js' });
  return { ...context.contract, graphMounts: () => graphMounts, nodes, get: document.getElementById, loaded: context.loaded, activeLoaded: context.activeLoaded, requests, activeRequests, intervals, usageTimers, openingTimers, document, html, location, listeners, setActive(value) { activePayload = value; }, setActiveStatus(value) { activeStatus = value; }, setActiveWait(value) { activeWait = value; }, setPayload(value) { responsePayload = value; }, setFetchWait(value) { fetchWait = value; }, setStatus(value) { responseStatus = value; } };
}
const cells = (row) => row.children.map((cell) => cell.textContent);

test('global header has one native return link to the AFP dashboard', async () => {
  const ui = frontend({ boot: true, path: '/usage/skills' }); await ui.loaded;
  const header = ui.html.split('<aside class="sidebar">')[1]?.split('</aside>')[0];
  assert.ok(header, 'global header is present');
  assert.ok(header.includes('class="dashboard-home header-home" href="https://afp.mclement.ch/" aria-label="Home — AFP project hub"'));
  assert.ok(header.indexOf('dashboard-home') < header.indexOf('class="brand"'), 'Home precedes the usage wordmark');
  const pageHeader = ui.html.split('<header class="page-header">')[1].split('</header>')[0];
  assert.equal(pageHeader.includes('dashboard-home'), false, 'no duplicate home action beside refresh');
  assert.ok(ui.html.split('<noscript>')[1].includes('class="dashboard-home"'), 'retain the no-script escape route');
  let prevented = false;
  const link = { getAttribute: () => 'https://afp.mclement.ch/', hasAttribute: () => false };
  ui.listeners.get('document:click')({ target: { closest: () => link }, button: 0, preventDefault() { prevented = true; } });
  assert.equal(prevented, false, 'the usage router must leave hub navigation to the browser');
  assert.equal(ui.location.pathname, '/usage/skills');
});
function persistentRefreshLabel(ui) {
  const button = ui.get('refresh-button');
  // The minimal mock returns a throwaway span when the real button has no mock children.
  const label = new (button.constructor)('span');
  label.textContent = 'Refresh';
  button.append(label);
  return label;
}

test('manual refresh exposes busy state and restores it after success or failure', async () => {
  const ui = frontend({ boot: true }); await ui.loaded;
  const label = persistentRefreshLabel(ui);
  let release; ui.setFetchWait(new Promise(resolve => { release = resolve; }));
  ui.get('refresh-button').dispatch('click');
  assert.equal(ui.get('refresh-button').disabled, true);
  assert.equal(ui.get('refresh-button').getAttribute('aria-busy'), 'true');
  assert.equal(label.textContent, 'Refreshing…');
  release(); await new Promise(resolve => setImmediate(resolve));
  assert.equal(ui.get('refresh-button').disabled, false);
  assert.equal(ui.get('refresh-button').getAttribute('aria-busy'), 'false');
  assert.equal(label.textContent, 'Refresh');

  ui.setStatus(503);
  ui.get('refresh-button').dispatch('click');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(ui.get('refresh-button').getAttribute('aria-busy'), 'false');
  assert.equal(ui.get('refresh-button').disabled, false);
  assert.equal(label.textContent, 'Refresh');
  assert.equal(ui.state.stale, true);
});

test('quiet refresh stays visually idle while pending and still blocks overlaps', async () => {
  const ui = frontend({ boot: true }); await ui.loaded;
  const label = persistentRefreshLabel(ui);
  let release; ui.setFetchWait(new Promise(resolve => { release = resolve; }));
  const pending = ui.loadUsage({ quiet: true });
  assert.equal(ui.get('refresh-button').disabled, true);
  assert.equal(ui.get('refresh-button').getAttribute('aria-busy'), 'false');
  assert.equal(label.textContent, 'Refresh');
  await ui.loadUsage();
  assert.equal(ui.requests.length, 2, 'quiet poll and initial load only; no overlap');
  release(); await pending;
  assert.equal(ui.get('refresh-button').disabled, false);
  assert.equal(ui.state.data.generatedAt, now.toISOString());
});

const descendant = (node, className) => {
  if (node.className === className) return node;
  for (const child of node.children ?? []) { const match = descendant(child, className); if (match) return match; }
  return null;
};

function richSnapshot() {
  const value = collectorSnapshot();
  value.agents = [{ id: 'main', name: 'Main', role: 'Coordination', configuredModel: 'configured-default', runtime: 'OpenClaw', scopedSessions: 1, usageState: 'observed' }];
  value.agentDaily = [{ ...value.daily[0], agentId: 'main' }];
  value.skillCatalog = [{ id: 'research', agentId: 'main', name: 'Research', description: 'Investigate primary sources.', descriptionSource: 'approved_public', source: 'managed', eligible: true, disabled: false, modelVisible: true, userInvocable: false, observedReads: 2, lastObservedAt: now.toISOString() }];
  value.tasks = [{ id: 'task1', agentId: 'main', kind: 'delegated_session', title: 'Review product evidence', titleSource: 'approved_label', summary: 'Reviewed evidence and compared sources.', summarySource: 'approved_metadata', status: 'succeeded', statusSource: 'session_lifecycle', observedAt: now.toISOString(), startedAt: null, endedAt: null, durationMs: 5000, durationSource: 'lifecycle_interval', model: 'configured-default', modelSource: 'session_selection', categories: ['Research'], observedRuns: 1, observedToolSteps: 3 }];
  value.requests[0].agentId = 'main'; value.requests[0].taskId = 'task1'; value.requests[0].observedToolSteps = 3; value.requests[0].categories = ['Research'];
  return value;
}

test('collector fallback and unattributed audit pass validation without fabricating buckets', () => {
  const ui = frontend();
  const snapshot = collectorSnapshot();
  assert.equal(snapshot.daily[0].input, null);
  assert.equal(snapshot.daily[0].totalTokens, 170);
  assert.equal(snapshot.requests[0].model, 'Not attributed');
  assert.equal(snapshot.requests[0].totalTokens, null);
  assert.equal(ui.validateSnapshot(snapshot), snapshot);
  assert.throws(() => ui.validateSnapshot({ ...snapshot, daily: [{ ...snapshot.daily[0], totalTokens: null }] }), /invalid-snapshot/);
  assert.throws(() => ui.validateSnapshot({ ...snapshot, daily: [{ ...snapshot.daily[0], input: undefined }] }), /invalid-snapshot/);
  assert.throws(() => ui.validateSnapshot({ ...snapshot, requests: [{ ...snapshot.requests[0], input: '0' }] }), /invalid-snapshot/);
});

test('mixed known and unknown buckets stay unknown across model and daily aggregation', () => {
  const ui = frontend();
  const snapshot = collectorSnapshot();
  const known = { ...snapshot.daily[0], input: 100, output: 25, cacheRead: 40, cacheWrite: 5 };
  snapshot.daily.push(known);
  ui.validateSnapshot(snapshot);
  ui.state.data = snapshot;
  ui.state.requestRows = snapshot.requests.map((row) => ({ ...row, day: range.end }));
  ui.renderSnapshot();
  assert.equal(ui.state.days.at(-1).totalTokens, 340);
  assert.equal(ui.state.days.at(-1).requests, 4);
  assert.equal(ui.state.days.at(-1).input, null);
  assert.equal(ui.state.models[0].input, null);
  assert.equal(ui.get('metric-tokens').textContent, '340');
  assert.deepEqual(cells(ui.get('daily-table-body').children.at(-1)), [range.end, 'Unavailable', 'Unavailable', 'Unavailable', 'Unavailable', '340', '4']);
  assert.equal(descendant(ui.get('token-breakdown').children[0], 'breakdown-value').textContent, '—');
  assert.match(ui.get('breakdown-note').textContent, /unavailable, not zero/);
  assert.equal(ui.get('history-table-body').children[0].children[2].children[0].textContent, 'main');
  assert.equal(ui.get('history-table-body').children[0].children[3].textContent, 'Unavailable');
  assert.ok(ui.get('coverage-notes').children.some((note) => /null values are not zeros/.test(note.textContent)));
  assert.match(ui.get('timeline-chart').getAttribute('aria-valuetext'), /340 tokens, 4 recorded model entries/);
});

test('zero is visible and stale threshold begins at fifteen minutes', () => {
  const ui = frontend();
  const snapshot = collectorSnapshot();
  snapshot.daily[0].input = 0;
  ui.state.data = snapshot;
  ui.state.requestRows = snapshot.requests.map((row) => ({ ...row, day: range.end }));
  ui.renderSnapshot();
  assert.equal(ui.get('daily-table-body').children.at(-1).children[1].textContent, '0');
  assert.equal(descendant(ui.get('token-breakdown').children[0], 'breakdown-value').textContent, '0');
  ui.state.data = { ...snapshot, generatedAt: new Date(now.getTime() - 14 * 60_000).toISOString() };
  ui.updateFreshness();
  assert.equal(ui.get('freshness').classList.values.has('is-stale'), false);
  ui.state.data.generatedAt = new Date(now.getTime() - 15 * 60_000).toISOString();
  ui.updateFreshness();
  assert.equal(ui.get('freshness').classList.values.has('is-stale'), true);
  assert.match(ui.get('freshness-text').textContent, /may be stale/);
});


test('initial loading remains visible during a delayed fetch and then clears', async () => {
  let release;
  const wait = new Promise(resolve => { release = resolve; });
  const ui = frontend({ boot: true, wait });
  assert.match(ui.html, /id="initial-state"[^>]*aria-busy="true"/);
  assert.match(ui.html, /class="loading-spinner" aria-hidden="true"/);
  const css = readFileSync(new URL('../public/styles.css', import.meta.url), 'utf8');
  assert.match(css, /prefers-reduced-motion: no-preference/);
  assert.match(css, /\.loading-spinner \{ animation:/);
  assert.match(css, /\[hidden\] \{ display: none !important/);
  assert.equal(ui.get('initial-state').hidden, false);
  assert.equal(ui.get('app-shell').hidden, true);
  assert.equal(ui.activeRequests.length, 0, 'active request cannot contend before first usage response');
  ui.openingTimers.at(-1).fn();
  assert.equal(ui.get('opening-message').textContent, 'Still loading usage data…');
  release(); await ui.loaded; await ui.activeLoaded;
  assert.equal(ui.get('initial-state').hidden, true);
  assert.equal(ui.get('initial-state').getAttribute('aria-busy'), 'false');
  assert.equal(ui.get('app-shell').hidden, false);
  assert.equal(ui.get('metric-tokens').textContent, '170');
  assert.equal(ui.openingTimers.at(-1).active, false);
  assert.equal(ui.activeRequests.length, 1);
});

test('delayed initial response and failed retry keep a clear loading or recoverable error state', async () => {
  const ui = frontend({ boot: true, status: 503 });
  assert.equal(ui.get('initial-state').hidden, false);
  assert.equal(ui.get('app-shell').hidden, true);
  assert.equal(ui.get('initial-state').getAttribute('aria-busy'), 'true');
  assert.equal(ui.get('opening-message').textContent, 'Loading usage data…');
  ui.openingTimers.at(-1).fn();
  assert.match(ui.get('opening-message').textContent, /Still loading/);
  await ui.loaded;
  assert.equal(ui.openingTimers.at(-1).active, false);
  assert.equal(ui.get('initial-state').hidden, true);
  assert.equal(ui.get('initial-state').getAttribute('aria-busy'), 'false');
  assert.equal(ui.get('notice').hidden, false);
  ui.setStatus(200);
  let release; ui.setFetchWait(new Promise(resolve => { release = resolve; }));
  ui.get('retry-button').dispatch('click');
  assert.equal(ui.get('app-shell').hidden, true);
  assert.equal(ui.get('initial-state').hidden, false);
  assert.equal(ui.requests.length, 2);
  release();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(ui.get('initial-state').hidden, true);
  assert.equal(ui.get('notice').hidden, true);
  assert.equal(ui.get('metric-tokens').textContent, '170');
  assert.equal(ui.openingTimers.at(-1).active, false);
});

test('visible dashboard polls and displays newer token snapshots without manual refresh', async () => {
  const ui = frontend({ boot: true }); await ui.loaded;
  const newer = collectorSnapshot();
  newer.generatedAt = new Date(now.getTime() + 60000).toISOString();
  newer.daily[0].totalTokens = 340;
  ui.setPayload(newer);
  const poll = ui.usageTimers.find(({ delay }) => delay === 5000);
  assert.ok(poll, 'response-paced five-second polling timer is installed');
  await poll.fn();
  assert.equal(ui.requests.length, 2, 'timer requests the latest snapshot');
  assert.equal(ui.get('metric-tokens').textContent, '340');
  assert.equal(ui.state.data.generatedAt, newer.generatedAt);
});

test('polling pauses while hidden and refreshes immediately on becoming visible', async () => {
  const ui = frontend({ boot: true, path: '/usage/agents', search: '?agent=main&period=7', payload: richSnapshot() }); await ui.loaded;
  const poll = ui.usageTimers.find(({ delay }) => delay === 5000);
  ui.document.hidden = true;
  await poll.fn();
  await ui.listeners.get('document:visibilitychange')();
  assert.equal(ui.requests.length, 1);
  ui.document.hidden = false;
  await ui.listeners.get('document:visibilitychange')();
  assert.equal(ui.requests.length, 2);
  assert.equal(ui.location.pathname, '/usage/agents');
  assert.equal(ui.location.search, '?agent=main&period=7');
  assert.equal(ui.state.page, 'agents');
  assert.equal(ui.state.period, 7);
});

test('timer, resume and manual refresh cannot overlap pending snapshot requests', async () => {
  const ui = frontend({ boot: true }); await ui.loaded;
  let release; ui.setFetchWait(new Promise(resolve => { release = resolve; }));
  const poll = ui.usageTimers.find(({ delay }) => delay === 5000);
  const active = poll.fn();
  assert.equal(ui.state.pending, true);
  await poll.fn();
  await ui.listeners.get('document:visibilitychange')();
  await ui.loadUsage();
  assert.equal(ui.requests.length, 2, 'only one refresh in flight');
  release(); await active;
  assert.equal(ui.state.pending, false);
});

test('failed automatic refresh retains good usage and a later poll recovers', async () => {
  const ui = frontend({ boot: true }); await ui.loaded;
  const before = ui.state.data;
  const poll = ui.usageTimers.find(({ delay }) => delay === 5000);
  ui.setStatus(503); await poll.fn();
  assert.equal(ui.state.data, before);
  assert.equal(ui.state.stale, true);
  assert.match(ui.get('freshness-text').textContent, /refresh failed/);
  ui.setStatus(200); await poll.fn();
  assert.equal(ui.state.stale, false);
  assert.equal(ui.get('notice').hidden, true);
});

test('automatic polling retries when initial snapshot is unavailable', async () => {
  const ui = frontend({ boot: true, status: 503 }); await ui.loaded;
  assert.equal(ui.state.data, null);
  ui.setStatus(200);
  await ui.usageTimers.find(({ delay }) => delay === 5000).fn();
  assert.ok(ui.state.data);
  assert.equal(ui.requests.length, 2);
});

test('the full public frontend boots without login controls or cookies', async () => {
  const ui = frontend({ boot: true });
  await ui.loaded;
  assert.ok(ui.state.data);
  assert.equal(ui.get('app-shell').hidden, false);
  assert.equal(ui.get('initial-state').hidden, true);
  assert.equal(ui.get('notice').hidden, true);
  assert.equal(ui.get('metric-tokens').textContent, '170');
  assert.equal(ui.requests.length, 1);
  assert.equal(ui.requests[0].path, '/usage/api/usage');
  assert.equal(ui.requests[0].options.credentials, 'omit');
  assert.doesNotMatch(ui.html, /login-form|logout-button|type="password"|Private workspace/);
});

test('a missing public snapshot shows a retry notice instead of a login prompt', async () => {
  const ui = frontend({ boot: true, status: 503 });
  await ui.loaded;
  assert.equal(ui.state.data, null);
  assert.equal(ui.get('app-shell').hidden, false);
  assert.equal(ui.get('notice').hidden, false);
  assert.equal(ui.get('notice-title').textContent, 'Could not load your usage');
  assert.equal(ui.get('retry-button').disabled, false);
});

const navigateMock = (ui, href) => {
  const link = { getAttribute: (name) => name === 'href' ? href : null, hasAttribute: () => false };
  ui.listeners.get('document:click')({ target: { closest: () => link }, button: 0, preventDefault() {} });
};
const allText = (node) => [node.textContent, ...(node.children ?? []).flatMap(allText)].join(' ');

test('all five direct routes boot with one selected workspace', async () => {
  for (const [path, page] of [['/usage', 'overview'], ['/usage/models', 'models'], ['/usage/agents', 'agents'], ['/usage/skills', 'skills'], ['/usage/activity', 'activity'], ['/usage/graft', 'graft']]) {
    const ui = frontend({ boot: true, path, payload: richSnapshot() }); await ui.loaded;
    assert.equal(ui.state.page, page);
    assert.equal(ui.get(page + '-page').hidden, false);
    for (const other of ['overview', 'models', 'agents', 'skills', 'activity', 'graft'].filter((value) => value !== page)) assert.equal(ui.get(other + '-page').hidden, true);
    assert.equal(ui.get('app-shell').hidden, false);
  }
});

test('native links navigate, history returns, and agent detail uses real fields', async () => {
  const ui = frontend({ boot: true, payload: richSnapshot() }); await ui.loaded;
  navigateMock(ui, '/usage/agents');
  assert.equal(ui.state.page, 'agents');
  assert.equal(ui.get('agents-list').children[0].href, '/usage/agents?agent=main');
  navigateMock(ui, '/usage/agents?agent=main');
  assert.equal(ui.get('agent-detail').hidden, false);
  assert.match(allText(ui.get('agent-detail')), /Coordination/);
  ui.location.pathname = '/usage'; ui.location.search = '';
  ui.listeners.get('window:popstate')();
  assert.equal(ui.get('overview-page').hidden, false);
});

test('skill, task, run and model detail retain attribution limits', async () => {
  const data = richSnapshot();
  for (const [path, search, id, phrase] of [
    ['/usage/skills', '?skill=research', 'skill-detail', 'Investigate primary sources.'],
    ['/usage/activity', '?task=task1', 'activity-detail', 'Reviewed evidence and compared sources.'],
    ['/usage/activity', '?run=' + data.requests[0].id, 'activity-detail', 'Metadata-inferred run activity'],
    ['/usage/models', '?model=fixture-model', 'model-detail', 'Daily usage']
  ]) {
    const ui = frontend({ boot: true, path, search, payload: data }); await ui.loaded;
    assert.equal(ui.get(id).hidden, false);
    assert.ok(allText(ui.get(id)).includes(phrase), path + search + ': ' + allText(ui.get(id)));
  }
});

test('optional v1 directories are unavailable rather than fake zero', async () => {
  const ui = frontend({ boot: true, path: '/usage/agents' }); await ui.loaded;
  assert.match(allText(ui.get('agents-list')), /Directory unavailable/);
  navigateMock(ui, '/usage/skills');
  assert.match(allText(ui.get('skills-list')), /Skill directory unavailable/);
});


test('skill search narrows names and gives a recoverable empty state', async () => {
  const ui = frontend({ boot: true, path: '/usage/skills', payload: richSnapshot() }); await ui.loaded;
  ui.get('skills-search').value = 'primary sources'; ui.get('skills-search').dispatch('input');
  assert.equal(ui.get('skills-list').children.length, 1);
  assert.match(allText(ui.get('skills-list')), /Research/);
  assert.match(ui.location.search, /q=primary%20sources/);
  ui.get('skills-search').value = 'nothing like this'; ui.get('skills-search').dispatch('input');
  assert.match(allText(ui.get('skills-list')), /No matching skills/);
});

test('date reset, refresh and deep links preserve current workspace', async () => {
  const ui = frontend({ boot: true, path: '/usage/activity', search: '?period=30&task=task1', payload: richSnapshot() }); await ui.loaded;
  assert.equal(ui.state.period, 30);
  assert.equal(ui.get('activity-detail').hidden, false);
  ui.get('reset-filters').dispatch('click');
  assert.equal(ui.state.period, 7);
  assert.match(ui.location.search, /task=task1/);
  await ui.loadUsage();
  assert.equal(ui.state.page, 'activity');
  assert.equal(ui.get('activity-detail').hidden, false);
});


test('failed refresh preserves current detail and marks the previous snapshot stale', async () => {
  const ui = frontend({ boot: true, path: '/usage/agents', search: '?agent=main', payload: richSnapshot() }); await ui.loaded;
  ui.setStatus(503);
  await ui.loadUsage();
  assert.equal(ui.state.stale, true);
  assert.equal(ui.get('agent-detail').hidden, false);
  assert.match(ui.get('notice-title').textContent, /Could not refresh/);
  assert.match(ui.get('freshness-text').textContent, /refresh failed/);
});


test('summary anchors and every model table row reach meaningful destinations', async () => {
  const data = richSnapshot();
  data.daily.push({ ...data.daily[0], model: 'other-model', totalTokens: 12 });
  const ui = frontend({ boot: true, path: '/usage', search: '?period=30', payload: data }); await ui.loaded;
  assert.match(ui.get('metric-tokens-link').href, /period=30/);
  assert.match(ui.get('metric-model-link').href, /model=fixture-model/);
  assert.ok(ui.html.includes('id="metric-skills-link" class="metric metric-link" href="/usage/skills"'));
  navigateMock(ui, '/usage/models?period=30');
  assert.equal(ui.get('model-table-body').children.length, 2);
  assert.equal(ui.get('model-table-body').children[1].children[0].children[0].tag, 'a');
  assert.match(ui.get('model-table-body').children[1].children[0].children[0].href, /model=other-model/);
});

test('model detail daily facts match selected range and preserve unknown buckets', async () => {
  const data = richSnapshot();
  data.daily.push({ ...data.daily[0], date: '2026-09-20', totalTokens: 999 });
  const ui = frontend({ boot: true, path: '/usage/models', search: '?model=fixture-model&period=7', payload: data }); await ui.loaded;
  const detail = allText(ui.get('model-detail'));
  assert.match(detail, /Daily usage in this view/);
  assert.match(detail, /2026-10-12/);
  assert.doesNotMatch(detail, /2026-09-20/);
  assert.match(detail, /New input.*Unavailable/);
});

test('visible search resets clear q with matches and preserve period or detail context', async () => {
  const skill = frontend({ boot: true, path: '/usage/skills', search: '?q=research', payload: richSnapshot() }); await skill.loaded;
  assert.equal(skill.get('skills-clear-search').hidden, false);
  skill.get('skills-clear-search').dispatch('click');
  assert.equal(skill.get('skills-search').value, ''); assert.equal(skill.location.search, '');
  const activity = frontend({ boot: true, path: '/usage/activity', search: '?period=30&q=research', payload: richSnapshot() }); await activity.loaded;
  assert.equal(activity.get('activity-clear-search').hidden, false);
  activity.get('activity-clear-search').dispatch('click');
  assert.equal(activity.get('history-search').value, '');
  assert.equal(activity.location.search, '?period=30');
  activity.get('history-search').value = 'research'; activity.renderHistory();
  activity.get('reset-filters').dispatch('click');
  assert.equal(activity.location.search, ''); assert.equal(activity.get('history-search').value, '');
});

test('run rows show agent and tool steps, known buckets only in detail', async () => {
  const data = richSnapshot();
  const ui = frontend({ boot: true, path: '/usage/activity', payload: data }); await ui.loaded;
  const row = ui.get('history-table-body').children[0];
  assert.equal(row.children[2].children[0].href, '/usage/agents?agent=main');
  assert.equal(row.children[3].textContent, '3');
  assert.equal(row.children[3].children.length, 0);
  navigateMock(ui, '/usage/activity?run=' + data.requests[0].id);
  assert.doesNotMatch(allText(ui.get('activity-detail')), /Known token buckets/);
  data.requests[0].input = 0;
  ui.renderRoute(false);
  assert.match(allText(ui.get('activity-detail')), /Known token buckets/);
  assert.doesNotMatch(allText(ui.get('activity-detail')), /Cache write/);
});

test('tasks use lifecycle dates, include ongoing intervals, and sort by meaningful moment', async () => {
  const data = richSnapshot();
  data.tasks = [
    { ...data.tasks[0], id: 'old', title: 'Old completed work', startedAt: '2026-10-02T08:00:00Z', endedAt: '2026-10-02T09:00:00Z' },
    { ...data.tasks[0], id: 'running', title: 'Earlier running work', status: 'running', statusSource: 'live_session', startedAt: '2026-10-01T08:00:00Z', endedAt: null },
    { ...data.tasks[0], id: 'fresh', title: 'Fresh completed work', startedAt: '2026-10-11T08:00:00Z', endedAt: '2026-10-11T09:00:00Z' }
  ];
  const ui = frontend({ boot: true, path: '/usage/activity', search: '?period=1', payload: data }); await ui.loaded;
  assert.equal(ui.state.taskCount, 1);
  assert.match(allText(ui.get('tasks-list')), /Running at snapshot/);
  assert.doesNotMatch(allText(ui.get('tasks-list')), /Old completed work|Fresh completed work/);
  ui.location.search = '?period=30'; ui.renderRoute(false);
  const names = ui.get('tasks-list').children.map((row) => row.children[0].textContent);
  assert.deepEqual(names, ['Earlier running work', 'Fresh completed work', 'Old completed work']);
  assert.match(allText(ui.get('tasks-list')), /Ended 2 Oct/);
});

test('agent usage is snapshot-wide, latest-first, bounded and null-safe', async () => {
  const data = richSnapshot();
  data.agentDaily = Array.from({ length: 12 }, (_, i) => ({ ...data.agentDaily[0], model: 'model-' + i, date: '2026-10-' + String(i + 1).padStart(2, '0'), totalTokens: i === 11 ? null : i }));
  const ui = frontend({ boot: true, path: '/usage/agents', search: '?agent=main', payload: data }); await ui.loaded;
  const detail = allText(ui.get('agent-detail'));
  assert.match(detail, /whole snapshot window/);
  assert.match(detail, /Latest 10 of 12/);
  assert.match(detail, /2026-10-12 · model-11 · Unavailable tokens/);
  assert.equal(ui.get('agent-detail').children.filter((node) => node.tag === 'ul').at(-1).children.length, 10);
});


test('sampling time never invents a work date for undated task records', async () => {
  const data = richSnapshot();
  data.tasks = [
    { ...data.tasks[0], id: 'undated', title: 'Undated work', status: 'unknown', startedAt: null, endedAt: null },
    { ...data.tasks[0], id: 'run-dated', title: 'Work with a recorded run', status: 'unknown', startedAt: null, endedAt: null }
  ];
  data.requests = [{ ...data.requests[0], taskId: 'run-dated', at: '2026-09-20T09:00:00Z' }];
  const ui = frontend({ boot: true, path: '/usage/activity', search: '?period=1', payload: data }); await ui.loaded;
  assert.equal(ui.state.taskCount, 0);
  assert.equal(ui.get('undated-task-note').hidden, false);
  assert.match(ui.get('undated-task-note').textContent, /1 task record has no known work date/);
  ui.location.search = '?period=30'; ui.renderRoute(false);
  assert.equal(ui.state.taskCount, 1);
  assert.match(allText(ui.get('tasks-list')), /Latest recorded run 20 Sep/);
  assert.doesNotMatch(allText(ui.get('tasks-list')), /Undated work/);
});

function chartSnapshot() {
  const value = richSnapshot();
  value.skills = [{ name: 'Research', description: 'Confirmed skill instruction read', count: 9, lastUsedAt: now.toISOString() }];
  value.skillDaily = [{ name: 'Research', date: '2026-10-12', count: 2 }, { name: 'Research', date: '2026-09-20', count: 7 }];
  value.agentRunDaily = [{ agentId: 'main', date: '2026-10-12', count: 3 }, { agentId: 'main', date: '2026-09-20', count: 8 }];
  value.coverage.usageCharts = { skills: 'partial', agents: 'partial' };
  return value;
}

test('dated charts and drill-down counts share range, ignore model filters and preserve context', async () => {
  const ui = frontend({ boot: true, path: '/usage', search: '?period=1&filter=fixture-model', payload: chartSnapshot() }); await ui.loaded;
  assert.equal(ui.get('metric-skills').textContent, '2');
  assert.equal(ui.get('overview-skills-usage-table').children[0].children[1].textContent, '2');
  assert.equal(ui.get('overview-agents-usage-table').children[0].children[1].textContent, '3');
  assert.match(ui.get('overview-agents-usage-note').textContent, /known lower bounds/);
  assert.match(ui.get('overview-skills-usage-note').textContent, /Model filters do not apply/);
  const skillLink = ui.get('overview-skills-usage-chart').children[0];
  assert.equal(skillLink.href, '/usage/skills?skill=research&period=1');
  navigateMock(ui, skillLink.href);
  assert.equal(ui.get('global-filters').hidden, false);
  assert.equal(ui.get('model-control').hidden, true);
  assert.match(allText(ui.get('skill-detail')), /2026-10-12 · 2 instruction reads/);
  assert.doesNotMatch(allText(ui.get('skill-detail')), /2026-09-20/);
  navigateMock(ui, '/usage/agents?agent=main&period=1');
  assert.match(allText(ui.get('agent-detail')), /2026-10-12 · 3 observed runs/);
  assert.doesNotMatch(allText(ui.get('agent-detail')), /2026-09-20 · 8 observed runs/);
  ui.get('reset-filters').dispatch('click');
  assert.match(ui.location.search, /agent=main/);
  ui.location.search = '?agent=main&period=30'; ui.listeners.get('window:popstate')();
  assert.equal(ui.state.period, 30);
  assert.match(allText(ui.get('agent-detail')), /2026-09-20 · 8 observed runs/);
  assert.match(allText(ui.get('agent-detail')), /Observed runs 11/);
  await ui.loadUsage();
  assert.equal(ui.state.period, 30);
  ui.setStatus(503); await ui.loadUsage();
  assert.equal(ui.state.stale, true);
  assert.match(allText(ui.get('agent-detail')), /Observed runs 11/);
});

test('older snapshots label skill counts snapshot-wide and agent counts unavailable, never date guesses', async () => {
  const value = richSnapshot();
  value.skills = [{ name: 'Research', description: 'Confirmed skill instruction read', count: 9, lastUsedAt: now.toISOString() }];
  const ui = frontend({ boot: true, path: '/usage/skills', search: '?period=1', payload: value }); await ui.loaded;
  assert.match(ui.get('skills-usage-note').textContent, /Whole snapshot · date attribution unavailable/);
  assert.equal(ui.get('skills-usage-table').children[0].children[1].textContent, '9');
  assert.match(allText(ui.get('agents-usage-chart')), /Usage evidence unavailable/);
  navigateMock(ui, '/usage/skills?skill=research&period=1');
  assert.match(allText(ui.get('skill-detail')), /Observed instruction reads 9/);
  assert.match(allText(ui.get('skill-detail')), /Whole snapshot/);
});

test('empty and unavailable chart evidence never creates zero-use agents or skills', async () => {
  const value = chartSnapshot(); value.skillDaily = null; value.skills = []; value.agentRunDaily = [];
  const ui = frontend({ boot: true, payload: value }); await ui.loaded;
  assert.equal(ui.get('metric-skills').textContent, '—');
  assert.match(allText(ui.get('overview-skills-usage-chart')), /Usage evidence unavailable/);
  assert.match(allText(ui.get('overview-agents-usage-chart')), /No observations in this view/);
  assert.match(allText(ui.get('overview-agents-usage-table')), /no zero-use claim/);
});

test('chart tables include all positive entities, bars cap at eight and absent-directory links remain useful', async () => {
  const value = chartSnapshot(); value.agents = null;
  value.agentRunDaily = Array.from({ length: 10 }, (_, i) => ({ agentId: 'agent-' + i, date: range.end, count: i + 1 }));
  const ui = frontend({ boot: true, payload: value }); await ui.loaded;
  assert.equal(ui.get('overview-agents-usage-chart').children.length, 8);
  assert.equal(ui.get('overview-agents-usage-table').children.length, 10);
  navigateMock(ui, ui.get('overview-agents-usage-chart').children[0].href);
  assert.match(allText(ui.get('agent-detail')), /agent-9/);
  assert.match(allText(ui.get('agent-detail')), /10 observed runs/);
});

test('explicit unavailable daily evidence never falls back to legacy skill totals', async () => {
  const value = chartSnapshot(); value.skillDaily = null; value.coverage.usageCharts.skills = 'unavailable';
  const ui = frontend({ boot: true, payload: value }); await ui.loaded;
  assert.equal(ui.get('metric-skills').textContent, '—');
  assert.match(allText(ui.get('overview-skills-usage-chart')), /Usage evidence unavailable/);
});

test('directory links are regenerated with changed date filters and skill rows match charts', async () => {
  const ui = frontend({ boot: true, path: '/usage/skills', search: '?period=30', payload: chartSnapshot() }); await ui.loaded;
  assert.match(allText(ui.get('skills-list')), /9 reads/);
  assert.match(ui.get('skills-list').children[0].href, /period=30/);
  ui.get('reset-filters').dispatch('click');
  assert.match(allText(ui.get('skills-list')), /2 reads/);
  assert.equal(ui.get('agents-list').children[0].href, '/usage/agents?agent=main');
});

test('Graft sidebar embeds the official exported viewer without mounting custom JS', async () => {
  const ui = frontend({ boot: true }); await ui.loaded;
  assert.match(ui.html, /class="nav-link" href="\/usage\/graft"/);
  navigateMock(ui, '/usage/graft');
  await Promise.resolve(); await Promise.resolve();
  assert.equal(ui.get('graft-page').hidden, false);
  assert.equal(ui.get('global-filters').hidden, true);
  assert.match(ui.html, /<iframe[^>]+src="\/usage\/graft\/viewer\/index.html"/);
  assert.equal(ui.graphMounts(), 0);
  navigateMock(ui, '/usage'); navigateMock(ui, '/usage/graft');
  await Promise.resolve();
  assert.equal(ui.graphMounts(), 0);
});



test('installation aggregates show tokens without inventing model entries or sessions', async () => {
  const totals = { input: 100, output: 25, cacheRead: 40, cacheWrite: 5, totalTokens: 170, totalCost: 0.02, missingCostEntries: 0 };
  const data = installationSnapshot({ daily: [{ date: range.end, ...totals }], totals, updatedAt: now.getTime(), cacheStatus: { status: 'fresh' } }, range, now);
  const ui = frontend({ boot: true, payload: data }); await ui.loaded;
  assert.equal(ui.get('metric-tokens').textContent, '170');
  assert.equal(ui.get('metric-installation-cost').hidden, false);
  assert.equal(ui.get('metric-cost').textContent, '$0.02');
  assert.equal(ui.get('metric-calls').textContent, '—');
  assert.equal(ui.get('metric-model').textContent, 'Unavailable');
  assert.equal(ui.get('coverage-summary').textContent, 'Session count unavailable');
  assert.match(ui.get('scope-label').textContent, /Entire OpenClaw installation/);
  assert.equal(cells(ui.get('daily-table-body').children.at(-1)).at(-1), 'Unavailable');
  assert.match(ui.get('chart-calls').textContent, /messages are shown on Activity/);
  const scoped = collectorSnapshot(); scoped.coverage.sessions = null;
  assert.throws(() => ui.validateSnapshot(scoped), /invalid-snapshot/);
});

test('active agents distinguish idle, stale and unavailable, polling visible tabs without overlap', async () => {
  const ui = frontend({ boot: true }); await ui.loaded; await ui.activeLoaded;
  assert.equal(ui.get('active-agents-status').textContent, 'Idle · no agents running');
  const tick = ui.intervals.find(row => row.delay === 5000).fn;
  ui.setActive({ observedAt: now.toISOString(), status: 'ok', agents: [{ id: 'dev-ui', name: 'UI Engineer' }] });
  await ui.loadActiveAgents();
  assert.equal(ui.get('active-agents-list').children[0].textContent, 'UI Engineer');
  ui.document.hidden = true; tick();
  assert.equal(ui.activeRequests.length, 2);
  ui.document.hidden = false;
  let release;
  ui.setActiveWait(new Promise(resolve => { release = resolve; }));
  const pending = ui.loadActiveAgents(); tick();
  assert.equal(ui.activeRequests.length, 3);
  release(); await pending;
  ui.setActiveWait(null);
  ui.setActive({ observedAt: new Date(now.getTime() - 31000).toISOString(), status: 'ok', agents: [{ id: 'main', name: 'Main' }] });
  await ui.loadActiveAgents();
  assert.match(ui.get('active-agents-status').textContent, /stale/);
  assert.equal(ui.get('active-agents-list').children[0].textContent, 'UI Engineer');
  ui.setActiveStatus(404); await ui.loadActiveAgents();
  assert.match(ui.get('active-agents-status').textContent, /stale.*unavailable/);
  const old = frontend({ boot: true }); old.setActiveStatus(404); await old.loaded; await old.activeLoaded;
  old.intervals.find(row => row.delay === 5000).fn(); await Promise.resolve(); await Promise.resolve();
  assert.match(old.get('active-agents-status').textContent, /unknown.*unavailable/);
});
test('all-conversations mode labels partial retention and withholds activity while preserving token totals', async () => {
  const data = collectorSnapshot();
  data.scopeMode = 'all-conversations'; data.scopeLabel = 'Legacy selected root';
  data.requests = []; data.tasks = null; data.skills = []; data.skillDaily = null; data.agentRunDaily = null;
  data.coverage.usageCharts = { skills: 'unavailable', agents: 'unavailable' };
  const ui = frontend({ boot: true, path: '/usage/activity', payload: data }); await ui.loaded;
  assert.match(ui.get('scope-label').textContent, /All conversations with main.*retained partial history/);
  assert.doesNotMatch(ui.get('scope-label').textContent, /Legacy selected root|Project-only/);
  assert.match(allText(ui.get('tasks-list')), /aggregates only.*withheld/);
  assert.equal(ui.get('metric-tokens').textContent, '170');
  assert.equal(ui.get('metric-skills').textContent, '—');
  const legacy = collectorSnapshot(); delete legacy.scopeMode;
  const scoped = frontend({ boot: true, payload: legacy }); await scoped.loaded;
  assert.match(scoped.get('scope-label').textContent, /Project-only/);
});

test('installation view keeps useful routes and labels unsupported dimensions locally', async () => {
  const totals = { input: 100, output: 25, cacheRead: 40, cacheWrite: 5, totalTokens: 170, totalCost: 0.02, missingCostEntries: 0 };
  const data = installationSnapshot({ daily: [{ date: range.end, ...totals }], totals, updatedAt: now.getTime(), cacheStatus: { status: 'fresh' } }, range, now);
  for (const path of ['/usage', '/usage/models', '/usage/agents', '/usage/skills', '/usage/activity']) {
    const ui = frontend({ boot: true, path, payload: data }); await ui.loaded;
    assert.ok(ui.document.body.classList.values.has('installation-mode'), path);
    assert.equal(ui.get('metric-tokens').textContent, '170');
    assert.equal(ui.get('metric-cost').textContent, '$0.02');
    assert.equal(ui.get('model-control').hidden, true);
    assert.equal(ui.get('global-filters').hidden, !['/usage', '/usage/models', '/usage/skills'].includes(path));
    assert.match(ui.html, /Installation totals update after completed responses/);
    assert.equal(ui.get('installation-agents').hidden, false);
    assert.match(allText(ui.get('installation-skills')), /no supported instrumentation/);
    assert.match(allText(ui.get('installation-activity')), /Not HTTP requests/);
    assert.equal(ui.get('coverage-source').textContent, 'Not supplied by source');
  }
  const css = readFileSync(new URL('../public/styles.css', import.meta.url), 'utf8');
  for (const selector of ['.usage-charts', '#agents-page > :not(#installation-agents)',
    '#skills-page > :not(#installation-skills)', '#activity-page > :not(#installation-activity)', '#metric-skills-link']) {
    assert.ok(css.includes(selector), selector + ' scoped to installation mode');
  }
  assert.doesNotMatch(css, /installation-mode \.models-panel\s*[,{]/);
  const scoped = frontend({ boot: true, payload: richSnapshot() }); await scoped.loaded;
  assert.equal(scoped.document.body.classList.values.has('installation-mode'), false);
  assert.equal(scoped.get('global-filters').hidden, false);
  assert.equal(scoped.get('metric-installation-cost').hidden, true);
});

test('unchanged snapshots avoid repaint, preserve search and show source versus collection time', async () => {
  const data = richSnapshot(); data.sourceUpdatedAt = new Date(now.getTime() - 8 * 60_000).toISOString();
  const ui = frontend({ boot: true, path: '/usage/skills', search: '?q=research', payload: data }); await ui.loaded;
  const chart = ui.get('timeline-chart');
  const list = ui.get('skills-list');
  const originalChart = chart.children[0], originalList = list.children[0];
  const updated = structuredClone(data); updated.generatedAt = new Date(now.getTime() + 1000).toISOString();
  ui.setPayload(updated);
  await ui.usageTimers.find(row => row.delay === 5000).fn();
  assert.equal(chart.children[0], originalChart);
  assert.equal(list.children[0], originalList);
  assert.equal(ui.get('skills-search').value, 'research');
  assert.equal(ui.location.search, '?q=research');
  assert.match(ui.get('freshness-text').textContent, /latest rollup refresh/);
  assert.match(ui.get('freshness').title, /Last successful sample.*Latest reported rollup refresh.*not a completeness watermark/);
  assert.match(ui.get('coverage-source').textContent, /Oct 2026/);
  ui.setStatus(503); await ui.loadUsage();
  assert.equal(list.children[0], originalList);
  assert.match(ui.get('freshness-text').textContent, /refresh failed/);
});

function installationFixture({ attributed = 170, authority = 170, status = 'fresh' } = {}) {
  const make = n => ({ input: n, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: n,
    totalCost: n / 1000, missingCostEntries: 0 });
  const snapshot = installationSnapshot({ daily: [{ date: range.end, ...make(authority) }], totals: make(authority),
    updatedAt: now.getTime(), cacheStatus: { status: 'fresh', refreshedAt: now.getTime() } }, range, now);
  snapshot.installationDetails = installationDetails({ startDate: range.start, endDate: range.end,
    updatedAt: now.getTime(), cacheStatus: { status, refreshedAt: now.getTime(), cachedFiles: 1 },
    aggregates: { byModel: [{ provider: 'openai', model: 'gpt-6.1-sol', totals: make(attributed), count: 5 }],
      modelDaily: [{ date: range.end, provider: 'openai', model: 'gpt-6.1-sol', tokens: attributed,
        cost: attributed / 1000, count: 5 }], byAgent: [{ agentId: 'dev-ui', totals: make(attributed) }] } }, snapshot, now);
  return snapshot;
}

test('installation routes render supported model, agent and message evidence without inventing skill or run counts', async () => {
  const data = installationFixture();
  const ui = frontend({ boot: true, payload: data }); await ui.loaded;
  assert.equal(ui.get('metric-tokens').textContent, '170');
  assert.equal(ui.get('metric-calls').textContent, '5');
  assert.equal(ui.get('metric-model').textContent, 'openai/gpt-6.1-sol');
  assert.equal(ui.get('model-control').hidden, false);
  assert.match(ui.get('coverage-explanation').textContent, /may include user or tool records and omit contributions with unknown model identity/);
  assert.equal(ui.get('model-message-heading').textContent, 'Usage records');
  assert.equal(ui.get('model-table-body').children.length, 1);
  assert.match(allText(ui.get('model-chart')), /170 attributed tokens/);
  navigateMock(ui, '/usage/models?model=openai%2Fgpt-6.1-sol&filter=openai%2Fgpt-6.1-sol&period=1');
  assert.equal(ui.get('model-detail').hidden, false);
  assert.match(allText(ui.get('model-detail')), /Snapshot-range attributed tokens.*170/);
  assert.equal(ui.get('metric-tokens').textContent, '170');
  navigateMock(ui, '/usage/agents?agent=dev-ui');
  assert.match(allText(ui.get('installation-agents')), /dev-ui.*170 attributed tokens/);
  assert.match(allText(ui.get('installation-agents')), /daily agent data is not supplied/);
  navigateMock(ui, '/usage/activity?period=1');
  assert.match(allText(ui.get('installation-activity')), /Selected dates.*5.*Full snapshot range.*5/);
  navigateMock(ui, '/usage/skills?skill=unavailable');
  assert.match(allText(ui.get('installation-skills')), /no supported instrumentation/);
});

test('installation agent bars use exact full-range rows, sort, links, zero and independent active status', async () => {
  const data = installationFixture();
  data.installationDetails.agents.rows = [
    { id: 'zero', name: 'Zero', totalTokens: 0, costUsd: 0 },
    { id: 'low', name: 'Low', totalTokens: 7, costUsd: null },
    { id: 'dev-ui', name: 'UI Engineer', totalTokens: 170, costUsd: 0.17 }
  ];
  const ui = frontend({ boot: true, path: '/usage/agents', search: '?period=1', payload: data });
  await ui.loaded; await ui.activeLoaded;
  const panel = ui.get('installation-agents');
  const chart = descendant(panel, 'agent-token-chart');
  assert.match(allText(panel), /full snapshot range/);
  assert.match(allText(panel), new RegExp(range.start + ' to ' + range.end));
  assert.match(allText(panel), /daily agent data is not supplied/);
  assert.deepEqual(chart.children.map(row => row.href), [
    '/usage/agents?agent=dev-ui&period=1', '/usage/agents?agent=low&period=1', '/usage/agents?agent=zero&period=1'
  ]);
  assert.match(allText(chart.children[0]), /UI Engineer.*170 attributed tokens.*\$0\.17 estimated cost/);
  assert.match(allText(chart.children[1]), /Low.*7 attributed tokens.*Cost unavailable/);
  assert.match(allText(chart.children[2]), /Zero.*0 attributed tokens.*\$0\.00 estimated cost/);
  assert.equal(descendant(chart.children[0], 'agent-token-fill').style.width, '100%');
  assert.equal(descendant(chart.children[2], 'agent-token-fill').style.width, '0%');
  await ui.activeLoaded;
  assert.equal(ui.get('active-agents-status').textContent, 'Idle · no agents running');
  navigateMock(ui, chart.children[0].href);
  assert.equal(descendant(ui.get('installation-agents'), 'agent-token-chart').children.length, 1);
  assert.equal(ui.get('global-filters').hidden, true);
});

test('installation agent bar receipts do not repaint; changing agent values does', async () => {
  const data = installationFixture();
  const ui = frontend({ boot: true, path: '/usage/agents', payload: data }); await ui.loaded;
  const first = descendant(ui.get('installation-agents'), 'agent-token-chart');
  const receipt = structuredClone(data);
  receipt.installationDetails.agents.sampledAt = new Date(now.getTime() + 1000).toISOString();
  ui.setPayload(receipt); await ui.loadUsage({ quiet: true });
  assert.equal(descendant(ui.get('installation-agents'), 'agent-token-chart'), first);
  const changed = structuredClone(receipt);
  changed.installationDetails.agents.rows[0].totalTokens = 15;
  ui.setPayload(changed); await ui.loadUsage({ quiet: true });
  assert.notEqual(descendant(ui.get('installation-agents'), 'agent-token-chart'), first);
  assert.match(allText(ui.get('installation-agents')), /15 attributed tokens/);
  const unavailable = structuredClone(changed);
  unavailable.installationDetails = unavailableInstallationDetails();
  ui.setPayload(unavailable); await ui.loadUsage({ quiet: true });
  assert.equal(descendant(ui.get('installation-agents'), 'agent-token-chart'), null);
  assert.match(allText(ui.get('installation-agents')), /Agent attribution unavailable/);
  assert.match(allText(ui.get('installation-skills')), /no supported instrumentation/);
});

function observedInstallationSkills() {
  const data = installationFixture();
  data.installationDetails.skills = { status: 'partial', reason: 'prospective_best_effort',
    source: 'after_tool_call.skill_instruction_reads', metric: 'successful_instruction_reads', sampledAt: now.toISOString(),
    rows: [{ name: 'research', count: 8, lastUsedAt: now.toISOString() },
      { name: 'ponytail', count: 2, lastUsedAt: '2026-10-10T10:00:00.000Z' }],
    daily: [{ name: 'research', date: '2026-10-10', count: 5 },
      { name: 'research', date: range.end, count: 3 }, { name: 'ponytail', date: '2026-10-10', count: 2 }],
    coverage: { observationStartedAt: '2026-10-10T08:00:00.000Z', lastHeartbeatAt: now.toISOString(),
      lowerBound: true, historyComplete: false, freshness: 'fresh', gaps: ['best_effort_hooks', 'no_historical_backfill'] } };
  return data;
}

test('installation skill chart uses named daily counts once, date filters and observation coverage', async () => {
  const data = observedInstallationSkills();
  const ui = frontend({ boot: true, path: '/usage/skills', search: '?period=1', payload: data }); await ui.loaded;
  assert.equal(ui.get('global-filters').hidden, false);
  assert.equal(ui.get('model-control').hidden, true);
  const panel = ui.get('installation-skills');
  assert.match(allText(panel), /Successful named skill instruction reads only, not completed workflows/);
  assert.match(allText(panel), /Tracking start date unavailable\. Only recorded skill reads are shown; earlier reads are not included/);
  assert.match(allText(panel), /Selected dates: 2026-10-12 to 2026-10-12/);
  assert.match(allText(panel), /Observer health fresh.*idle.*Last heartbeat/);
  assert.match(allText(panel), /research.*3 reads/);
  assert.doesNotMatch(allText(panel), /ponytail/);
  const chart = panel.children.find((node) => node.className?.includes('installation-skill-chart'));
  assert.equal(chart.children.length, 1);
  assert.equal(chart.children[0].children[0].children[1].textContent, '3 reads');
  ui.location.search = '?period=30'; ui.renderRoute(false);
  const all = ui.get('installation-skills');
  const table = all.children.find((node) => node.tag === 'details').children[1].children[0];
  assert.deepEqual(table.children[2].children.map(cells), [
    ['research', '8', '12 Oct 2026, 13:00 Zurich'],
    ['ponytail', '2', '10 Oct 2026, 12:00 Zurich']
  ]);
  assert.match(allText(all), /8 reads.*2 reads/);
  await ui.activeLoaded;
  assert.equal(ui.get('active-agents-status').textContent, 'Idle · no agents running');
});

test('skill tracking notice uses the active start date, not initialization, and survives health refresh', async () => {
  const data = observedInstallationSkills();
  data.installationDetails.skills.coverage.observationStartedAt = '2026-10-08T08:00:00.000Z';
  data.installationDetails.skills.coverage.activationStartedAt = '2026-10-10T08:00:00.000Z';
  const ui = frontend({ boot: true, path: '/usage/skills', payload: data }); await ui.loaded;
  const expected = 'Skill-read tracking started on 10 Oct 2026, 10:00 (Europe/Zurich). ' +
    'Only reads recorded since then are shown; earlier reads are not included.';
  assert.equal(ui.get('installation-skills').children[2].textContent, expected);
  assert.doesNotMatch(allText(ui.get('installation-skills')), /8 Oct 2026|reset/i);
  const receipt = structuredClone(data);
  receipt.installationDetails.skills.coverage.freshness = 'stale';
  receipt.installationDetails.skills.reason = 'observer_stale';
  ui.setPayload(receipt); await ui.loadUsage({ quiet: true });
  assert.equal(ui.get('installation-skills').children[2].textContent, expected);
  assert.match(ui.get('installation-skills').children[1].textContent, /Observer health stale/);
});

test('healthy skill observer discloses incomplete coverage for positive and empty counts without losing inventory search', async () => {
  const data = observedInstallationSkills();
  const catalogRow = richSnapshot().skillCatalog[0];
  data.skillCatalog = [
    { ...catalogRow, id: 'research-main', name: 'research', observedReads: null, lastObservedAt: null },
    { ...catalogRow, id: 'unread-main', name: 'unread', description: 'Not observed', observedReads: null, lastObservedAt: null }
  ];
  data.catalogCoverage = { status: 'available', source: 'skills.status', sampledAt: now.toISOString(),
    agents: [{ agentId: 'main', status: 'available', sampledAt: now.toISOString() }],
    excludedAgentCount: 0, unreviewedSkillCount: 0 };
  const ui = frontend({ boot: true, path: '/usage/skills', payload: data }); await ui.loaded;
  const checkDisclosure = () => {
    const panel = ui.get('installation-skills');
    const copy = allText(panel);
    assert.match(copy, /Observer health fresh/);
    assert.match(copy, /observed complete instruction loads.*not all skill reads/);
    assert.match(copy, /supported skills_read and complete file-read paths/);
    assert.match(copy, /Shell reads, other native\/external tool reads, injected instructions, partial\/chunked loads, and unreviewed skills are not covered/);
    assert.match(copy, /observer is available, not that read coverage is complete/);
    assert.equal(ui.get('installation-skill-search').getAttribute('aria-label'), 'Search installed skills');
  };
  checkDisclosure();
  assert.equal(ui.get('installation-skills').children.find(node => node.tag === 'details')?.children[0].tag, 'summary');
  assert.match(allText(ui.get('installation-skills')), /research.*8 reads/);
  const search = ui.get('installation-skill-search'); search.value = 'unread'; search.dispatch('input');
  assert.equal(ui.get('installation-skill-inventory-rows').children.length, 1);
  assert.match(allText(ui.get('installation-skill-inventory-rows')), /No observed reads; not zero use/);
  const empty = structuredClone(data); empty.installationDetails.skills.rows = []; empty.installationDetails.skills.daily = [];
  ui.setPayload(empty); await ui.loadUsage({ quiet: true });
  checkDisclosure();
  assert.match(allText(ui.get('installation-skills')), /No observed reads in selected dates/);
  assert.equal(ui.get('installation-skill-search').value, 'unread');
  navigateMock(ui, '/usage/agents'); navigateMock(ui, '/usage/skills');
  checkDisclosure();
});

test('installation skill receipts update health without repaint; events repaint; stale and read errors retain counts', async () => {
  const data = observedInstallationSkills();
  const ui = frontend({ boot: true, path: '/usage/skills', payload: data }); await ui.loaded;
  const original = ui.get('installation-skills').children.find((node) => node.className?.includes('installation-skill-chart'));
  const receipt = structuredClone(data);
  receipt.installationDetails.skills.sampledAt = new Date(now.getTime() + 1000).toISOString();
  receipt.installationDetails.skills.coverage.lastHeartbeatAt = receipt.installationDetails.skills.sampledAt;
  receipt.installationDetails.skills.coverage.freshness = 'stale';
  receipt.installationDetails.skills.reason = 'observer_stale';
  ui.setPayload(receipt); await ui.loadUsage({ quiet: true });
  assert.equal(ui.get('installation-skills').children.find((node) => node.className?.includes('installation-skill-chart')), original);
  assert.match(allText(ui.get('installation-skills')), /Observer health stale.*8 reads/);
  const failure = structuredClone(receipt); failure.installationDetails.skills.reason = 'observer_read_failed';
  ui.setPayload(failure); await ui.loadUsage({ quiet: true });
  assert.match(allText(ui.get('installation-skills')), /Observer read failed.*8 reads/);
  const event = structuredClone(failure);
  event.installationDetails.skills.rows[0].count = 9;
  event.installationDetails.skills.daily[1].count = 4;
  ui.setPayload(event); await ui.loadUsage({ quiet: true });
  assert.notEqual(ui.get('installation-skills').children.find((node) => node.className?.includes('installation-skill-chart')), original);
  assert.match(allText(ui.get('installation-skills')), /9 reads/);
});

test('healthy empty skill observation differs from unavailable and invalid partial evidence', async () => {
  const data = observedInstallationSkills(); data.installationDetails.skills.rows = []; data.installationDetails.skills.daily = [];
  const ui = frontend({ boot: true, path: '/usage/skills', payload: data }); await ui.loaded;
  assert.match(allText(ui.get('installation-skills')), /Observer health fresh.*No observed reads in selected dates/);
  assert.match(allText(ui.get('installation-skills')), /not a zero-use or completed-workflow claim/);
  const missing = structuredClone(data); missing.installationDetails.skills = { status: 'unavailable', reason: 'observer_unavailable', rows: [], daily: null };
  ui.setPayload(missing); await ui.loadUsage({ quiet: true });
  assert.match(allText(ui.get('installation-skills')), /No usable named skill instruction-read observation/);
  const invalid = observedInstallationSkills(); invalid.installationDetails.skills.rows[0].count = '8';
  assert.throws(() => ui.validateSnapshot(invalid), /invalid-snapshot/);
});

test('installation authority stays separate from partial and source-ahead attributed records', async () => {
  for (const [attributed, expected] of [[100, /70 tokens not attributed/], [200, /Detail source exceeds/]]) {
    const ui = frontend({ boot: true, payload: installationFixture({ attributed, status: 'stale' }) }); await ui.loaded;
    assert.match(ui.get('installation-model-status').textContent, /partial.*stale cache/);
    assert.equal(ui.get('metric-tokens').textContent, '170');
    assert.equal(ui.get('metric-cost').textContent, '$0.17');
    assert.match(ui.get('installation-model-status').textContent, expected);
    assert.match(allText(ui.get('installation-agents')), expected);
    assert.equal(cells(ui.get('model-table-body').children[0])[2], String(attributed));
  }
});

test('detail changes repaint with unchanged authority revision, while receipt-only timestamps do not', async () => {
  const data = installationFixture();
  const ui = frontend({ boot: true, payload: data }); await ui.loaded;
  const row = ui.get('model-chart').children[0];
  const receipt = structuredClone(data);
  receipt.installationDetails.models.sampledAt = new Date(now.getTime() + 1000).toISOString();
  receipt.installationDetails.agents.sampledAt = receipt.installationDetails.models.sampledAt;
  receipt.installationDetails.requests.sampledAt = receipt.installationDetails.models.sampledAt;
  ui.setPayload(receipt); await ui.loadUsage({ quiet: true });
  assert.equal(ui.get('model-chart').children[0], row);
  const changed = installationFixture({ attributed: 100 });
  changed.generatedAt = data.generatedAt; changed.live = data.live;
  ui.setPayload(changed); await ui.loadUsage({ quiet: true });
  assert.notEqual(ui.get('model-chart').children[0], row);
  assert.match(ui.get('installation-model-status').textContent, /70 tokens not attributed/);
  const missing = structuredClone(changed); missing.installationDetails = unavailableInstallationDetails();
  ui.setPayload(missing); await ui.loadUsage({ quiet: true });
  assert.match(allText(ui.get('model-chart')), /Model attribution unavailable/);
  assert.equal(ui.get('metric-tokens').textContent, '170');
});

test('legacy installation missing cost remains unavailable rather than free', async () => {
  const totals = { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 2, totalCost: 0.01, missingCostEntries: 1 };
  const data = installationSnapshot({ daily: [{ date: range.end, ...totals }], totals, updatedAt: now.getTime(), cacheStatus: { status: 'fresh' } }, range, now);
  delete data.daily[0].knownCostUsd; delete data.daily[0].missingCostEntries;
  const ui = frontend({ boot: true, payload: data }); await ui.loaded;
  assert.equal(ui.get('metric-cost').textContent, 'Unavailable');
  assert.match(ui.get('metric-cost-note').textContent, /incomplete/);
});

function liveInstallationSnapshot() {
  const totals = { input: 100, output: 25, cacheRead: 40, cacheWrite: 5, totalTokens: 170, totalCost: 0.02, missingCostEntries: 0 };
  const value = installationSnapshot({ daily: [{ date: range.end, ...totals }], totals,
    updatedAt: now.getTime(), cacheStatus: { status: 'fresh', refreshedAt: now.getTime() - 1000 } }, range, now);
  value.sourceUpdatedAt = value.source.refreshedAt;
  value.live = { transport: 'poll', pollIntervalMs: 5000, sampledAt: now.toISOString(), lastAttemptAt: now.toISOString(),
    status: 'ok', retryAfterMs: 5000, revision: 'a'.repeat(64) };
  return value;
}

test('live receipts and degraded/loading states update without repainting aggregate evidence', async () => {
  const original = liveInstallationSnapshot();
  const ui = frontend({ boot: true, payload: original }); await ui.loaded;
  const row = ui.get('daily-table-body').children[0];
  const degraded = structuredClone(original);
  degraded.live.status = 'degraded'; degraded.live.retryAfterMs = 20000;
  degraded.live.lastAttemptAt = new Date(now.getTime() + 5000).toISOString();
  ui.setPayload(degraded); await ui.loadUsage();
  assert.equal(ui.get('daily-table-body').children[0], row);
  assert.match(ui.get('notice-title').textContent, /source unavailable/);
  assert.match(ui.get('freshness-text').textContent, /source unavailable, last good totals/);
  assert.equal(ui.get('freshness').classList.values.has('is-stale'), true);
  assert.match(ui.get('coverage-source').textContent, /not a completeness watermark/);
  const loading = structuredClone(degraded); loading.live.status = 'loading';
  ui.setPayload(loading); await ui.loadUsage();
  assert.match(ui.get('notice-title').textContent, /source is loading/);
  assert.equal(ui.get('daily-table-body').children[0], row);
  const fresh = structuredClone(original);
  fresh.generatedAt = new Date(now.getTime() + 5000).toISOString();
  fresh.source.refreshedAt = fresh.sourceUpdatedAt = new Date(now.getTime() + 4000).toISOString();
  fresh.live.sampledAt = fresh.generatedAt; fresh.live.lastAttemptAt = fresh.generatedAt;
  ui.setPayload(fresh); await ui.loadUsage();
  assert.equal(ui.get('notice').hidden, true);
  assert.equal(ui.get('daily-table-body').children[0], row);
  assert.equal(ui.get('freshness').classList.values.has('is-stale'), false);
  const changed = structuredClone(fresh); changed.daily[0].totalTokens = 200; changed.live.revision = 'b'.repeat(64);
  ui.setPayload(changed); await ui.loadUsage();
  assert.notEqual(ui.get('daily-table-body').children[0], row);
  assert.equal(ui.get('metric-tokens').textContent, '200');
});

test('usage timer schedules five seconds after completion, pauses hidden and never overlaps', async () => {
  const ui = frontend({ boot: true, payload: liveInstallationSnapshot() }); await ui.loaded;
  assert.equal(ui.usageTimers.filter(timer => timer.active).length, 1);
  const first = ui.usageTimers.at(-1);
  let release; ui.setFetchWait(new Promise(resolve => { release = resolve; }));
  const pending = first.fn();
  assert.equal(first.active, false);
  assert.equal(ui.state.pending, true);
  await first.fn();
  assert.equal(ui.requests.length, 2);
  assert.equal(ui.usageTimers.filter(timer => timer.active).length, 0);
  release(); await pending;
  assert.equal(ui.usageTimers.filter(timer => timer.active).length, 1);
  ui.document.hidden = true; ui.listeners.get('document:visibilitychange')();
  assert.equal(ui.usageTimers.filter(timer => timer.active).length, 0);
  ui.document.hidden = false; await ui.listeners.get('document:visibilitychange')();
  assert.equal(ui.requests.length, 3);
  assert.equal(ui.usageTimers.filter(timer => timer.active).length, 1);
});
test('EGM explanation separates pending setup from proven workflow use', () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const panel = html.match(/<section id="egm-method"[\s\S]*?<\/section>/)?.[0];
  assert.ok(panel);
  assert.match(panel, /aria-labelledby="egm-heading"/);
  assert.match(panel, /Setup pending activation — not enabled/);
  assert.match(panel, /nine configured agents/);
  assert.match(panel, /Main coordinates independent reviews/);
  assert.match(panel, /no-delegation restrictions/);
  assert.match(panel, /without the earlier conversation/);
  assert.match(panel, /not an enforced tool sandbox/);
  assert.match(panel, /datetime="2026-10-27"/);
  assert.match(panel, /b3a35956759b/);
  assert.match(panel, /https:\/\/github.com\/google\/elephant-goldfish-model/);
  assert.doesNotMatch(panel, /\/home\/|agent:main:|Bearer |api[_-]?key|<script|<iframe/i);
});

test('Skills tab click, direct route and history expose unavailable evidence without losing the page', async () => {
  for (const path of ['/usage', '/usage/skills', '/usage/skills/']) {
    const ui=frontend({boot:true,path,payload:installationFixture()}); await ui.loaded;
    if (path !== '/usage') { assert.equal(ui.state.page,'skills'); assert.equal(ui.get('skills-page').hidden,false); }
    let homePrevented=false;
    const home={getAttribute:()=> 'https://afp.mclement.ch/',hasAttribute:()=>false};
    ui.listeners.get('document:click')({target:{closest:()=>home},button:0,preventDefault(){homePrevented=true;}});
    assert.equal(homePrevented,false,'Home uses native document navigation, not the usage router');
    let prevented=false;
    const link={getAttribute:()=>'/usage/skills',hasAttribute:()=>false};
    ui.listeners.get('document:click')({target:{closest:()=>link},button:0,preventDefault(){prevented=true;}});
    assert.equal(prevented,true); assert.equal(ui.location.pathname,'/usage/skills');
    assert.equal(ui.get('skills-page').hidden,false); assert.equal(ui.get('page-title').textContent,'Skills');
    assert.match(allText(ui.get('installation-skills')), /not enabled/);
    assert.equal(ui.get('notice').hidden,true);
    ui.setStatus(503); await ui.loadUsage();
    assert.equal(ui.get('skills-page').hidden,false); assert.match(allText(ui.get('installation-skills')), /not enabled/);
    ui.location.pathname='/usage/models'; ui.listeners.get('window:popstate')();
    assert.equal(ui.get('skills-page').hidden,true);
    ui.location.pathname='/usage/skills'; ui.listeners.get('window:popstate')();
    assert.equal(ui.get('skills-page').hidden,false);
  }
});

test('Skills direct route keeps its shell and Home exit when the initial API fails', async () => {
  const ui=frontend({boot:true,path:'/usage/skills',status:503}); await ui.loaded;
  assert.equal(ui.get('app-shell').hidden,false); assert.equal(ui.get('skills-page').hidden,false);
  assert.equal(ui.get('notice').hidden,false); assert.equal(ui.state.data,null);
  assert.match(ui.html, /aria-label="Home — AFP project hub"/);
});

test('installation inventory remains visible without observation and shows dated agents separately from availability', async()=>{
  const data=observedInstallationSkills();
  const catalog=richSnapshot().skillCatalog[0];
  data.skillCatalog=[{...catalog,id:'research-main',agentId:'main',name:'research',observedReads:null,lastObservedAt:null},
    {...catalog,id:'research-builder',agentId:'dev-builder',name:'research',eligible:false,observedReads:null,lastObservedAt:null},
    {...catalog,id:'ponytail-main',agentId:'main',name:'ponytail',observedReads:null,lastObservedAt:null}];
  data.catalogCoverage={status:'available',source:'skills.status',sampledAt:now.toISOString(),agents:[{agentId:'main',status:'available',sampledAt:now.toISOString()},{agentId:'dev-builder',status:'available',sampledAt:now.toISOString()}],excludedAgentCount:0,unreviewedSkillCount:0};
  data.installationDetails.skills.agentDaily=[{name:'research',date:range.end,agentId:'dev-builder',count:2},{name:'research',date:'2026-10-10',agentId:'main',count:5}];
  data.installationDetails.skills.coverage.activationStartedAt='2026-10-10T08:00:00.000Z';data.installationDetails.skills.coverage.attributionStartedAt='2026-10-10T08:00:00.000Z';
  const ui=frontend({boot:true,path:'/usage/skills',search:'?period=1',payload:data});await ui.loaded;
  let text=allText(ui.get('installation-skills'));
  assert.match(text,/Installed skill inventory/);assert.match(text,/dev-builder: 2 reads/);assert.match(text,/1 reads without agent attribution/);
  assert.match(text,/dev-builder: not eligible/);assert.doesNotMatch(text,/main: 5 reads/);
  ui.location.search='?period=30';ui.renderRoute(false);assert.match(allText(ui.get('installation-skills')),/main: 5 reads/);
  const search=ui.get('installation-skill-search');search.value='ponytail';search.dispatch('input');
  assert.doesNotMatch(allText(ui.get('installation-skill-inventory-rows')),/research/);
  const unavailable=structuredClone(data);unavailable.installationDetails.skills={status:'unavailable',reason:'no_installation_skill_instrumentation',rows:[],daily:null};
  ui.setPayload(unavailable);await ui.loadUsage({quiet:true});text=allText(ui.get('installation-skills'));
  assert.match(text,/Installed skill inventory/);assert.match(text,/Reads unavailable/);assert.doesNotMatch(text,/dev-builder: 2 reads/);
});

test('catalog receipt updates preserve installed inventory rows and the search query',async()=>{
  const data=observedInstallationSkills(),row=richSnapshot().skillCatalog[0];data.skillCatalog=[{...row,name:'research',observedReads:null,lastObservedAt:null}];
  data.catalogCoverage={status:'available',source:'skills.status',sampledAt:now.toISOString(),agents:[{agentId:'main',status:'available',sampledAt:now.toISOString()}],excludedAgentCount:0,unreviewedSkillCount:0};
  const ui=frontend({boot:true,path:'/usage/skills',payload:data});await ui.loaded;const original=ui.get('installation-skill-inventory-rows');
  const search=ui.get('installation-skill-search');search.value='research';search.dispatch('input');
  const receipt=structuredClone(data);receipt.generatedAt=new Date(now.getTime()+61000).toISOString();receipt.catalogCoverage.sampledAt=receipt.generatedAt;receipt.catalogCoverage.agents[0].sampledAt=receipt.generatedAt;
  ui.setPayload(receipt);await ui.loadUsage({quiet:true});assert.equal(ui.get('installation-skill-inventory-rows'),original);assert.equal(ui.get('installation-skill-search').value,'research');
});

test('installation overview skill link is truthful for healthy, empty and unavailable observations',async()=>{
  const zero=observedInstallationSkills();zero.installationDetails.skills.rows=[];zero.installationDetails.skills.daily=[];
  for(const [data,expected] of [[observedInstallationSkills(),/skill inventory and reads/i],[zero,/skill inventory and reads/i],[installationFixture(),/skill inventory/i]]){
    const ui=frontend({boot:true,payload:data});await ui.loaded;assert.match(ui.get('overview-skills-link').textContent,expected);assert.doesNotMatch(ui.get('overview-skills-link').textContent,/reads are unavailable/i);
  }
});

test('partial installation cost preserves known estimates across selected dates and filters', async () => {
  const data = installationFixture();
  Object.assign(data.daily[0], { costUsd: null, knownCostUsd: 0.12, missingCostEntries: 2 });
  data.daily.push({ ...data.daily[0], date: '2026-10-11', costUsd: 0.03, knownCostUsd: 0.03, missingCostEntries: 0 });
  const ui = frontend({ boot: true, payload: data }); await ui.loaded;
  assert.equal(ui.get('metric-cost').textContent, '$0.15+');
  assert.match(ui.get('metric-cost-note').textContent, /partial estimate.*2 records.*incomplete.*not an invoice/i);
  ui.state.period = 1; ui.renderFiltered();
  assert.equal(ui.get('metric-cost').textContent, '$0.12+');
  navigateMock(ui, '/usage?period=1&filter=openai%2Fgpt-6.1-sol');
  assert.equal(ui.get('metric-cost').textContent, '$0.12+', 'headline remains installation-wide');
  const updated = structuredClone(data); updated.daily[0].knownCostUsd = 0.20;
  ui.setPayload(updated); await ui.loadUsage({ quiet: true });
  assert.equal(ui.get('metric-cost').textContent, '$0.20+');
});

test('partial model and agent costs stay visible without inventing daily gap counts', async () => {
  const data = installationFixture();
  const model = data.installationDetails.models;
  Object.assign(model.rows[0], { costUsd: null, knownCostUsd: 0.12, missingCostEntries: 2 });
  Object.assign(model.daily[0], { costUsd: null, knownCostUsd: 0.12 });
  Object.assign(data.installationDetails.agents.rows[0], { costUsd: null, knownCostUsd: 0.11, missingCostEntries: 1 });
  const ui = frontend({ boot: true, path: '/usage/models', search: '?model=openai%2Fgpt-6.1-sol', payload: data }); await ui.loaded;
  assert.equal(cells(ui.get('model-table-body').children[0])[4], '$0.12+');
  assert.ok(allText(ui.get('model-detail')).includes('Snapshot-range cost $0.12+'));
  assert.match(allText(ui.get('model-detail')), /2 records.*incomplete.*snapshot range/i);
  assert.match(ui.get('models-note').textContent, /partial.*daily.*unavailable/i);
  navigateMock(ui, '/usage/agents');
  assert.ok(allText(ui.get('installation-agents')).includes('$0.11+ partial estimate'));
  assert.match(allText(ui.get('installation-agents')), /1 record.*incomplete/i);
});

test('zero known subtotal with gaps is not presented as a free total', async () => {
  const data = installationFixture();
  Object.assign(data.daily[0], { costUsd: null, knownCostUsd: 0, missingCostEntries: 1 });
  const ui = frontend({ boot: true, payload: data }); await ui.loaded;
  assert.equal(ui.get('metric-cost').textContent, 'Unavailable');
  assert.match(ui.get('metric-cost-note').textContent, /1 record.*incomplete/i);
  Object.assign(data.daily[0], { costUsd: 0, knownCostUsd: 0, missingCostEntries: 0 });
  ui.setPayload(structuredClone(data)); await ui.loadUsage();
  assert.equal(ui.get('metric-cost').textContent, '$0.00');
});

test('legacy mixed-cost snapshots show only the known partial estimate without invented counts', async () => {
  const data = installationFixture();
  for (const row of data.daily) { delete row.knownCostUsd; delete row.missingCostEntries; }
  data.daily.push({ ...data.daily[0], date: '2026-10-11', costUsd: null });
  const ui = frontend({ boot: true, payload: data }); await ui.loaded;
  assert.equal(ui.get('metric-cost').textContent, '$0.17+');
  assert.match(ui.get('metric-cost-note').textContent, /partial estimate.*some records.*incomplete/i);
});

test('cost estimate fields are paired on aggregates but subtotal-only on model days', () => {
  const ui = frontend();
  const rowAt = [data => data.daily[0], data => data.installationDetails.models.rows[0], data => data.installationDetails.agents.rows[0]];
  for (const rowOf of rowAt) {
    for (const field of ['knownCostUsd', 'missingCostEntries']) {
      for (const remove of [row => delete row[field], row => row[field] = undefined]) {
        const data = installationFixture(); remove(rowOf(data));
        assert.throws(() => ui.validateSnapshot(data), /invalid-snapshot/);
      }
    }
    const legacy = installationFixture();
    delete rowOf(legacy).knownCostUsd; delete rowOf(legacy).missingCostEntries;
    assert.doesNotThrow(() => ui.validateSnapshot(legacy));
  }
  const data = installationFixture();
  assert.ok(Object.hasOwn(data.installationDetails.models.daily[0], 'knownCostUsd'));
  assert.equal(Object.hasOwn(data.installationDetails.models.daily[0], 'missingCostEntries'), false);
  assert.doesNotThrow(() => ui.validateSnapshot(data));
  data.daily[0].knownCostUsd += 1e-10;
  assert.throws(() => ui.validateSnapshot(data), /invalid-snapshot/);
});

test('cost estimate extensions reject invalid amounts and impossible completeness', () => {
  const ui = frontend();
  for (const patch of [
    { knownCostUsd: -1 }, { knownCostUsd: NaN }, { knownCostUsd: Infinity }, { knownCostUsd: '0.17' },
    { knownCostUsd: 0.18 }, { missingCostEntries: -1 }, { missingCostEntries: 0.5 },
    { missingCostEntries: Number.MAX_SAFE_INTEGER + 1 }, { missingCostEntries: 1 }
  ]) {
    const data = installationFixture(); Object.assign(data.daily[0], patch);
    assert.throws(() => ui.validateSnapshot(data), /invalid-snapshot/);
  }
});

test('90-day range includes retained totals and preserves deep links and model detail', async () => {
  const data = richSnapshot();
  data.range.start = '2026-07-15';
  data.daily.push({ ...data.daily[0], date: '2026-08-01', totalTokens: 700 });
  data.daily.push({ ...data.daily[0], date: '2026-07-15', model: 'fixture-model', totalTokens: 50 });
  data.daily.push({ ...data.daily[0], date: '2026-07-14', model: 'fixture-model', totalTokens: 900 });
  data.daily.push(...Array.from({ length: 31 }, (_, index) => ({ ...data.daily[0],
    date: new Date(Date.UTC(2026, 8, index + 1)).toISOString().slice(0, 10), totalTokens: 1 })));
  const deep = frontend({ boot: true, path: '/usage/models', search: '?model=fixture-model&period=90', payload: data });
  await deep.loaded;
  assert.equal(deep.state.period, 90);
  assert.match(deep.html, /data-period="90"/);
  assert.equal(deep.get('metric-tokens').textContent, '951');
  assert.equal(descendant(deep.get('model-detail'), 'detail-records').children.length, 34, 'all in-range model days survive the former 30-row cap');
  assert.match(allText(deep.get('model-detail')), /2026-08-01/);
  assert.match(allText(deep.get('model-detail')), /2026-07-15/);
  assert.doesNotMatch(allText(deep.get('model-detail')), /2026-07-14/);
  assert.match(deep.get('metric-tokens-link').href, /period=90/);
  deep.listeners.get('window:popstate')();
  assert.equal(deep.state.period, 90);
  await deep.loadUsage();
  assert.equal(deep.state.period, 90);
  const back = frontend({ boot: true, path: '/usage', search: '?period=30', payload: data }); await back.loaded;
  back.location.search = '?period=90'; back.listeners.get('window:popstate')();
  assert.equal(back.state.period, 90);
  assert.equal(back.get('metric-tokens').textContent, '951');
  navigateMock(back, back.get('metric-tokens-link').href);
  assert.equal(back.state.period, 90);
});
