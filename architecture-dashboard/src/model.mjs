import { open, lstat, readdir, realpath } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { parse } from 'acorn';
import { addGameUml, GAME_MODES } from './game-uml.mjs';

export const LIMITS = Object.freeze({ files: 600, entries: 2000, fileBytes: 512 * 1024, totalBytes: 8 * 1024 * 1024, depth: 4 });
const rootFiles = new Set(['AGENTS.md', 'README.md', '.gitignore']);
const docs = new Set(['project-proposal.md', 'development-workflow.md', 'game-architecture.md', 'architecture-dashboard.md']);
const sourceDirs = new Set(['src', 'public', 'plugin', 'scripts', 'test', 'deploy', 'graft-integration']);
const denied = /(?:^|[._-])(env|secret|credential|private|memory|snapshot|ledger|state|config|token|telemetry-data)(?:$|[._-])/i;
export function allowed(relative) {
  if (rootFiles.has(relative)) return true;
  const parts = relative.split('/');
  if (parts.some(p => !/^[a-zA-Z0-9_.-]+$/.test(p) || p.startsWith('.') || denied.test(p))) return false;
  if (parts[0] === 'docs') return parts.length === 2 && docs.has(parts[1]);
  if (!['game', 'usage-dashboard', 'architecture-dashboard'].includes(parts[0])) return false;
  if (parts.length === 2) return ['package.json', 'README.md', 'API.md', 'DESIGN.md'].includes(parts[1]);
  if (parts[1] === 'graft-integration' && parts.length === 3 && parts[2] === 'README.md') return true;
  return sourceDirs.has(parts[1]) && /\.(?:mjs|js|py|html|css|svg|service|timer)$/.test(relative);
}
function within(root, candidate) { return candidate === root || candidate.startsWith(root + path.sep); }
// Check every component and open the final file without following links. No raw file-serving API exists.
export async function readContained(root, relative, maxBytes = LIMITS.fileBytes) {
  if (!allowed(relative)) throw new Error('Path not allowlisted');
  const base = await realpath(root);
  const full = path.resolve(base, relative);
  if (!within(base, full)) throw new Error('Path outside repository');
  let current = base;
  for (const component of relative.split('/')) {
    current = path.join(current, component);
    if ((await lstat(current)).isSymbolicLink()) throw new Error('Symlink excluded');
  }
  if (!within(base, await realpath(full))) throw new Error('Path outside repository');
  const handle = await open(full, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    if (process.platform === 'linux' && !within(base, await realpath('/proc/self/fd/' + handle.fd))) throw new Error('Opened file outside repository');
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > maxBytes) throw new Error('File outside size/type limits');
    const buffer = Buffer.alloc(maxBytes + 1);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    if (bytesRead > maxBytes) throw new Error('File grew beyond limit');
    return buffer.subarray(0, bytesRead);
  } finally { await handle.close(); }
}
export async function scan(root) {
  const base = await realpath(root), paths = [], skipped = [];
  let entries = 0, bytes = 0;
  async function visit(relative, depth) {
    const dir = path.join(base, relative);
    try {
      if ((await lstat(dir)).isSymbolicLink() || !within(base, await realpath(dir))) { skipped.push('Symlink directory excluded'); return; }
      const names = await readdir(dir, { withFileTypes: true });
      for (const entry of names.sort((a, b) => a.name.localeCompare(b.name))) {
        if (++entries > LIMITS.entries) throw new Error('Directory entry limit exceeded');
        const name = relative ? relative + '/' + entry.name : entry.name;
        if (entry.isSymbolicLink()) { skipped.push('Symlink excluded'); continue; }
        if (entry.isFile() && allowed(name)) { paths.push(name); if (paths.length > LIMITS.files) throw new Error('File limit exceeded'); }
        if (entry.isDirectory() && depth < LIMITS.depth && !entry.name.startsWith('.') && !denied.test(entry.name)) {
          const parts = name.split('/');
          if (parts.length === 1 ? ['game', 'usage-dashboard', 'architecture-dashboard', 'docs'].includes(name) : sourceDirs.has(parts[1]) && !['node_modules', 'dist', 'build', 'coverage', 'assets', 'fixtures', 'data', 'evidence', 'vendor'].includes(entry.name)) await visit(name, depth + 1);
        }
      }
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  await visit('', 0);
  const files = [], source = new Map();
  for (const relative of paths.sort()) {
    try {
      const buffer = await readContained(base, relative);
      bytes += buffer.length;
      if (bytes > LIMITS.totalBytes) throw new Error('Total byte limit exceeded');
      const file = { path: relative, hash: createHash('sha256').update(buffer).digest('hex'), bytes: buffer.length, imports: [], symbols: [], rules: {} };
      if (/\.(?:mjs|js)$/.test(relative)) {
        try { extract(buffer.toString('utf8'), file); } catch { file.parseError = true; }
      }
      files.push(file); source.set(relative, file);
    } catch (error) {
      if (error.message === 'Total byte limit exceeded') throw error;
      skipped.push('Unreadable, symlinked, oversized or changed file excluded');
    }
  }
  for (const file of files) file.imports = file.imports.filter(i => source.has(i.target));
  const revision = createHash('sha256').update(JSON.stringify({ files, skipped: [...new Set(skipped)] })).digest('hex');
  return { revision, files, source, skipped: [...new Set(skipped)], bytes };
}
function extract(text, file) {
  const ast = parse(text, { ecmaVersion: 'latest', sourceType: 'module', locations: true });
  function walk(node, owner = null) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'ClassDeclaration') owner = node.id?.name;
    if (['ImportDeclaration', 'ExportNamedDeclaration', 'ExportAllDeclaration'].includes(node.type) && node.source) {
      const specifier = node.source.value;
      // Unknown/external strings are never published: they can contain sensitive URLs.
      if (specifier.startsWith('.') && /^[a-zA-Z0-9_./-]+$/.test(specifier)) file.imports.push({ target: path.posix.normalize(path.posix.join(path.posix.dirname(file.path), specifier)), line: node.loc.start.line });
    }
    if (['FunctionDeclaration', 'ClassDeclaration'].includes(node.type) && node.id) file.symbols.push({ name: node.id.name, line: node.loc.start.line });
    if (node.type === 'MethodDefinition' && !node.computed && node.key.type === 'Identifier') file.symbols.push({ name: node.key.name, line: node.loc.start.line, ...(owner ? { qualifiedName: owner + '.' + node.key.name } : {}) });
    if (file.path === 'game/src/engine.mjs' && node.type === 'VariableDeclarator' && node.id.name === 'teamState' && node.init?.type === 'ArrowFunctionExpression') file.symbols.push({name: 'teamState', line: node.loc.start.line});
    // Publish only fixed booleans for these known presentation callbacks, never raw callback source.
    if (file.path === 'game/public/app.js' && node.type === 'AssignmentExpression' && node.left?.type === 'MemberExpression' && !node.left.computed && node.left.object?.name === 'battleWorld') {
      const callback = node.left.property.name;
      const calls = (value, method) => value && typeof value === 'object' && (
        value.type === 'CallExpression' && value.callee?.type === 'MemberExpression' && !value.callee.computed && value.callee.object?.name === 'presentation' && value.callee.property?.name === method ||
        Object.values(value).some(child => Array.isArray(child) ? child.some(v => calls(v, method)) : child && typeof child === 'object' && calls(child, method)));
      if (callback === 'onPresent' || callback === 'onComplete') {
        file.presentationCallbacks ??= {};
        file.presentationCallbacks[callback === 'onPresent' ? 'impactOnPresent' : 'completeOnComplete'] = Boolean(calls(node.right, callback === 'onPresent' ? 'impact' : 'complete'));
      }
    }
    if (node.type === 'VariableDeclarator' && node.id.name === 'RULES' && file.path === 'game/src/engine.mjs') {
      const object = node.init?.type === 'CallExpression' ? node.init.arguments[0] : node.init;
      for (const prop of object?.properties || []) if (['turnMs', 'maxHp', 'attack', 'heal', 'special', 'specialCooldownOwnTurns'].includes(prop.key?.name) && prop.value.type === 'Literal' && typeof prop.value.value === 'number' && Number.isFinite(prop.value.value)) file.rules[prop.key.name] = prop.value.value;
    }
    for (const value of Object.values(node)) if (Array.isArray(value)) value.forEach(child => walk(child, owner)); else if (value && typeof value === 'object' && value.type) walk(value, owner);
  }
  walk(ast);
  file.symbols = file.symbols.slice(0, 120);
}
const titles = { overview: 'Repository overview', game: 'Game: participation & battle', usage: 'Usage dashboard: reporting flow' };
export function buildModel(snapshot) {
  const { source, files } = snapshot;
  const nodes = [], edges = [], views = [];
  function view(id, summary, points = []) { const v = { id, name: titles[id], summary, nodes: [], edges: [], explanation: points.map(([title, text]) => ({ title, text })) }; views.push(v); return v; }
  function node(v, id, label, sourcePath, description, symbol) {
    const f = source.get(sourcePath);
    const evidence = symbol ? f?.symbols.find(s => s.name === symbol) : f && { line: 1 };
    if (!evidence || f.parseError) return null;
    const n = { id, label, kind: 'module', width: 190, height: 64, properties: { evidence: 'inferred', description, view: v.id }, provenance: { path: sourcePath, line: evidence.line }, style: 'rounded=1;whiteSpace=wrap;html=0;fillColor=#edf4f3;strokeColor=#29786c;fontColor=#17312d;fontSize=13;' };
    nodes.push(n); v.nodes.push(id); return id;
  }
  function edge(v, from, to, label, sourcePath, symbol) {
    const file = source.get(sourcePath);
    const evidence = symbol ? file?.symbols.find(s => s.name === symbol || s.qualifiedName === symbol) : file && { line: 1 };
    if (!from || !to || !evidence || file.parseError) return;
    const e = { id: v.id + '-edge-' + from + '-' + to, source: from, target: to, label, kind: 'flow', properties: { evidence: 'inferred' }, provenance: { path: sourcePath, line: evidence.line }, style: 'endArrow=classic;html=0;rounded=0;fontColor=#17312d;strokeColor=#46665f;' };
    edges.push(e); v.edges.push(e.id);
  }
  const overview = view('overview', 'Independent products in one checkout. Repository containment is not a runtime connection. Views describe current working-tree source, not deployment status or proposal completion.', [
    ['What it shows', 'Repository containment: project intent, the battle game, the independent usage utility and this explorer.'],
    ['Lecture concept', 'A repository boundary is not a runtime boundary. Contains arrows group source; they are not HTTP calls or data transfers.'],
    ['Why it matters', 'Usage reporting does not drive game state. Sharing a checkout does not create an integration.'],
    ['Source evidence', 'Repository rules, proposal and each product package manifest establish source presence, not operational status.'],
    ['Trade-off', 'Deliberately coarse inventory: follow the game, usage and UML views for selected responsibilities. No deployment or health is inferred.']
  ]);
  const repo = node(overview, 'repo', 'HSG Battle Arena repository', 'AGENTS.md', 'Working agreements and source checkout.');
  for (const [id, label, p, description] of [['proposal', 'Proposal & project docs', 'docs/project-proposal.md', 'Desired classroom experience; not proof of shipped features.'], ['game-product', 'Classroom battle game', 'game/package.json', 'Browser participation and authoritative in-memory battle backend.'], ['usage-product', 'AI usage dashboard', 'usage-dashboard/package.json', 'Separate reporting utility; does not drive or consume game state.'], ['architecture-product', 'Architecture explorer', 'architecture-dashboard/package.json', 'This local source scanner and offline diagram viewer; never reads runtime telemetry.']]) edge(overview, repo, node(overview, id, label, p, description), 'contains', p);
  const game = view('game', 'Friend 1v1, Bot 1v1 and group voting share authoritative HTTP/SSE rules. Legacy online is group voting. Authored source interpretation, not a call trace or deployment claim.', [
    ['What it shows', 'Create a mode-specific room, start the countdown, validate intent, resolve a turn, then publish a viewer snapshot.'],
    ['Lecture concept', 'An authoritative state machine separates transport, validation and resolution. Loop arrows describe progress, not a synchronous call stack.'],
    ['Why it matters', 'Phones choose moves, not damage. Group votes can change; Friend/Bot direct moves close the deadline and wait for advance().'],
    ['Source evidence', 'ArenaClient; createGameServer; Arena.join/start/vote/advance/openTurn and snapshot. Numeric RULES below are extracted, not universal fighter stats.'],
    ['Trade-off', 'Selected battle lifecycle only: settings, reactions, expiry and reconnect details are omitted. Rooms are in memory; presentation never stops the next-turn server clock.']
  ]);
  game.modes = GAME_MODES;
  game.rulesNote = 'Extracted RULES attack/heal/special are legacy fallback values; named fighters use fighterStats(characterId).';
  const engine = source.get('game/src/engine.mjs');
  const turn = engine?.rules.turnMs;
  const gameSpecs = [
    ['g-ui', 'Host, friend & group UI', 'game/public/app.js', 'Room creation, QR join, role-specific views, animation/audio and reconnect presentation.', 'ArenaClient'],
    ['g-http', 'HTTP + bearer boundary', 'game/src/server.mjs', 'Validates origin, body and host/player capabilities; exposes room actions and state.', 'createGameServer'],
    ['g-join', 'Create mode-specific room', 'game/src/engine.mjs', 'Friend reserves host A plus one guest B; Bot has internal seats and no external joins; Groups balances voting teams.', 'join'],
    ['g-start', 'Host starts battle', 'game/src/engine.mjs', 'Requires both teams, then authoritative 7157 ms countdown before A gets a full 15-second turn. Reset preserves seats and returns lobby.', 'start'],
    ['g-vote', 'Validate move / vote', 'game/src/engine.mjs', 'Group votes are replaceable until cutoff; Friend/Bot accepted direct moves close the deadline for next tick/request resolution. Validate role, turn, team and cooldown.', 'vote'],
    ['g-resolve', 'Resolve deadline & move', 'game/src/engine.mjs', 'Random top-vote ties and random available no-vote fallback; Bot B uses easy/normal/hard policy. Named-fighter stats drive damage, guard, heal and special.', 'advance'],
    ['g-next', 'Next team or zero-HP win', 'game/src/engine.mjs', 'Alternating turn, or finished match at zero HP. Memory-only; restart loses rooms.', 'openTurn'],
    ['g-state', 'SSE state → UI effects', 'game/src/server.mjs', 'Full snapshots coalesced by server; reconnect gets current state, not historical replay.', 'createGameServer']
  ];
  const gs = gameSpecs.map(s => node(game, ...s));
  edge(game, gs[0], gs[1], 'JSON commands', 'game/public/app.js', 'ArenaClient.request');
  edge(game, gs[1], gs[2], 'mode at creation', 'game/src/server.mjs', 'createGameServer');
  const modeSpecs = [
    ['g-friend', 'Friend 1v1', 'game/src/engine.mjs', GAME_MODES[0].detail, 'enableFriend'],
    ['g-bot', 'Bot 1v1 · difficulty', 'game/src/engine.mjs', GAME_MODES[1].detail, 'enableBot'],
    ['g-groups', 'Group voting', 'game/src/engine.mjs', GAME_MODES[2].detail, 'join']
  ];
  for (const spec of modeSpecs) {
    const m = node(game, ...spec);
    edge(game, gs[2], m, spec[1], spec[2], spec[4]);
    edge(game, m, gs[3], 'host start', spec[2], 'start');
  }
  edge(game, gs[3], gs[4], 'after countdown', 'game/src/engine.mjs', 'advance');
  edge(game, gs[4], gs[5], Number.isFinite(turn) ? 'group cutoff: ' + turn + ' ms / direct: now' : 'group cutoff / direct: now', 'game/src/engine.mjs', 'vote');
  edge(game, gs[5], gs[6], 'apply result', 'game/src/engine.mjs', 'advance');
  edge(game, gs[6], gs[4], 'next turn (unless finished)', 'game/src/engine.mjs', 'openTurn');
  edge(game, gs[6], gs[7], 'publish', 'game/src/server.mjs', 'broadcast');
  edge(game, gs[7], gs[0], 'state snapshot', 'game/src/server.mjs', 'sendState');
  const usage = view('usage', 'Reporting architecture only. Installation mode reads aggregates on demand; scoped modes serve a collector backup. The explorer reads neither private reporting data nor live health.', [
    ['What it shows', 'Public UI/API, on-demand installation reporting, collector backups and separate active-agent/optional skill observations. Arrows name requests, reads, writes or evidence flow.'],
    ['Lecture concept', 'Projection is a trust boundary: publicSnapshot admits fields before publication. A backup is a fallback input, not a live reader or a second writer.'],
    ['Why it matters', 'Installation totals, optional detail, active agents and successful skill-document reads have different coverage and clocks; none proves another.'],
    ['Source evidence', 'handler.handle/publicSnapshot; live-usage.createLiveUsageSource; collect.run/collectSnapshot; installation-usage.collectInstallation; active-agents.createActiveAgentsSource; optional observer and installation-skills reader.'],
    ['Trade-off', 'Source wiring does not establish configured scope or observer activation. CLI work is bounded; retained data can be stale. Graft viewer internals and scoped detail pipelines are omitted; no runtime files are opened by the explorer.']
  ]);
  const us = [
    ['u-ui', 'Overview · Models · Agents / Skills · Activity', 'usage-dashboard/public/app.js', 'Read-only reporting UI routes and filters. Browser polls sanitized usage and active-agent APIs; the separate Graft viewer refresh is outside this view.'],
    ['u-http', 'Allowlisted HTTP projection', 'usage-dashboard/src/handler.mjs', 'publicSnapshot validates and projects public fields; private reporting state is not served.', 'handle'],
    ['u-live', 'On-demand installation reader', 'usage-dashboard/src/live-usage.mjs', 'Installation mode only: shared process-wide aggregate reads, bounded retries and validated backup fallback. Scoped modes instead read the backup directly.', 'createLiveUsageSource'],
    ['u-cli', 'Bounded CLI process reader', 'usage-dashboard/src/process-reader.mjs', 'Owned read-only Gateway CLI children. Live usage and active agents share a serialized reader; collector runs have their own bounded process calls.', 'executeUntilClosed'],
    ['u-collect', 'Collector / backup writer', 'usage-dashboard/src/collect.mjs', 'collectSnapshot builds reporting records; run atomically writes the size-bounded backup. HTTP applies the separate publicSnapshot projection. Live usage never writes it. Scoped collection is separate from installation mode.', 'collectSnapshot'],
    ['u-sanitize', 'Installation accounting', 'usage-dashboard/src/installation-usage.mjs', 'installationSnapshot maps usage.cost totals. collectInstallation adds optional aggregate detail, catalog and skill observations; independent coverage and clocks remain explicit.', 'collectInstallation'],
    ['u-agent', 'Active-agent observation', 'usage-dashboard/src/active-agents.mjs', 'Separate sessions.list observation, not attribution of installation tokens or proof that an agent is doing useful work.', 'createActiveAgentsSource'],
    ['u-observer', 'Optional skill observer', 'usage-dashboard/plugin/observer.mjs', 'Prospective successful named instruction-read evidence, not proof of skill execution. Source presence does NOT establish activation.', 'createObserver'],
    ['u-backup', 'Sanitized backup file', 'usage-dashboard/src/collect.mjs', 'Conceptual stored artifact, read through readSnapshotFile with size/type bounds. Collector run is the writer; installation uses it as seed/fallback and scoped modes as their source. No contents are read by this explorer.', 'run'],
    ['u-skills', 'Installation skill projection', 'usage-dashboard/src/installation-skills.mjs', 'Opt-in readInstallationSkills validates observer policy, checkpoint and heartbeat, then projects retained counts with explicit gaps/freshness. No transcripts or raw tool results are published.', 'readInstallationSkills']
  ].map(s => node(usage, ...s));
  for (const [a,b,label,p,symbol] of [
    [0,1,'polls usage / active APIs','handler','handle'],
    [1,2,'installation scope','handler','handle'],
    [1,8,'scoped modes: read backup','server',null],
    [2,3,'shared serialized RPC','live-usage','createSharedGatewayReader'],
    [2,5,'maps usage.cost totals','live-usage','createLiveUsageSource'],
    [4,5,'installation collection','collect','collectSnapshot'],
    [4,8,'atomic backup write','collect','run'],
    [8,2,'seed / fallback data','live-usage','createLiveUsageSource'],
    [1,6,'separate observation','handler','handle'],
    [6,3,'sessions.list RPC','active-agents','createActiveAgentsSource'],
    [9,7,'read optional ledger','installation-skills','readInstallationSkills'],
    [2,9,'opt-in skill counts','live-usage','createLiveUsageSource'],
    [5,9,'opt-in skill counts','installation-usage','collectInstallation']
  ]) edge(usage,us[a],us[b],label,'usage-dashboard/src/'+p+'.mjs',symbol);
  const imports = files.flatMap(f => f.imports.filter(i => source.has(i.target)).map(i => ({ from: f.path, to: i.target, line: i.line, evidence: 'extracted' })));
  const model = { schema: 'drawio-skill/diagram-ir/v1', metadata: { title: 'HSG architecture', revision: snapshot.revision }, nodes, edges, views, files, imports, rules: engine?.rules || {}, coverage: { files: files.length, bytes: snapshot.bytes, limits: LIMITS, skipped: snapshot.skipped, policy: 'Allowlisted source only; no runtime state. Module imports and numeric rules are extracted with Acorn. Feature steps and flow arrows are authored inferences, not runtime verification.' } };
  addGameUml(snapshot, model);
  return model;
}
