import { open, lstat, readdir, realpath } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { parse } from 'acorn';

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
  function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (['ImportDeclaration', 'ExportNamedDeclaration', 'ExportAllDeclaration'].includes(node.type) && node.source) {
      const specifier = node.source.value;
      // Unknown/external strings are never published: they can contain sensitive URLs.
      if (specifier.startsWith('.') && /^[a-zA-Z0-9_./-]+$/.test(specifier)) file.imports.push({ target: path.posix.normalize(path.posix.join(path.posix.dirname(file.path), specifier)), line: node.loc.start.line });
    }
    if (['FunctionDeclaration', 'ClassDeclaration'].includes(node.type) && node.id) file.symbols.push({ name: node.id.name, line: node.loc.start.line });
    if (node.type === 'MethodDefinition' && !node.computed && node.key.type === 'Identifier') file.symbols.push({ name: node.key.name, line: node.loc.start.line });
    if (node.type === 'VariableDeclarator' && node.id.name === 'RULES' && file.path === 'game/src/engine.mjs') {
      const object = node.init?.type === 'CallExpression' ? node.init.arguments[0] : node.init;
      for (const prop of object?.properties || []) if (['turnMs', 'maxHp', 'attack', 'heal', 'special', 'specialCooldownOwnTurns'].includes(prop.key?.name) && prop.value.type === 'Literal' && typeof prop.value.value === 'number' && Number.isFinite(prop.value.value)) file.rules[prop.key.name] = prop.value.value;
    }
    for (const value of Object.values(node)) if (Array.isArray(value)) value.forEach(walk); else if (value && typeof value === 'object' && value.type) walk(value);
  }
  walk(ast);
  file.symbols = file.symbols.slice(0, 120);
}
const titles = { overview: 'Repository overview', game: 'Game: participation & battle', usage: 'Usage dashboard: reporting flow' };
export function buildModel(snapshot) {
  const { source, files } = snapshot;
  const nodes = [], edges = [], views = [];
  function view(id, summary) { const v = { id, name: titles[id], summary, nodes: [], edges: [] }; views.push(v); return v; }
  function node(v, id, label, sourcePath, description, symbol) {
    const f = source.get(sourcePath);
    const evidence = symbol ? f?.symbols.find(s => s.name === symbol) : f && { line: 1 };
    if (!evidence || f.parseError) return null;
    const n = { id, label, kind: 'module', width: 190, height: 64, properties: { evidence: 'inferred', description, view: v.id }, provenance: { path: sourcePath, line: evidence.line }, style: 'rounded=1;whiteSpace=wrap;html=0;fillColor=#edf4f3;strokeColor=#29786c;fontColor=#17312d;fontSize=13;' };
    nodes.push(n); v.nodes.push(id); return id;
  }
  function edge(v, from, to, label, sourcePath, extracted = false) {
    if (!from || !to) return;
    const e = { id: v.id + '-edge-' + v.edges.length, source: from, target: to, label, kind: extracted ? 'import' : 'flow', properties: { evidence: extracted ? 'extracted' : 'inferred' }, provenance: { path: sourcePath, line: 1 }, style: 'endArrow=classic;html=0;rounded=0;fontColor=#17312d;strokeColor=#46665f;' };
    edges.push(e); v.edges.push(e.id);
  }
  const overview = view('overview', 'Independent products in one checkout. Repository containment is not a runtime connection. Views describe current working-tree source, not deployment status or proposal completion.');
  const repo = node(overview, 'repo', 'HSG Battle Arena repository', 'AGENTS.md', 'Working agreements and source checkout.');
  for (const [id, label, p, description] of [['proposal', 'Proposal & project docs', 'docs/project-proposal.md', 'Desired classroom experience; not proof of shipped features.'], ['game-product', 'Classroom battle game', 'game/package.json', 'Browser participation and authoritative in-memory battle backend.'], ['usage-product', 'AI usage dashboard', 'usage-dashboard/package.json', 'Separate reporting utility; does not drive or consume game state.'], ['architecture-product', 'Architecture explorer', 'architecture-dashboard/package.json', 'This local source scanner and offline diagram viewer; never reads runtime telemetry.']]) edge(overview, repo, node(overview, id, label, p, description), 'contains', p);
  const game = view('game', 'An authored reading of the source, not a call trace. Definitions must still exist for each step to appear; implementation details may require review after edits.');
  const engine = source.get('game/src/engine.mjs');
  const turn = engine?.rules.turnMs;
  const gameSpecs = [
    ['g-ui', 'Presenter & student UI', 'game/public/app.js', 'Room creation, QR join, role-specific views, animation/audio and reconnect presentation.', 'ArenaClient'],
    ['g-http', 'HTTP + bearer boundary', 'game/src/server.mjs', 'Validates origin, body and host/player capabilities; exposes room actions and state.', 'createGameServer'],
    ['g-join', 'Create room → join teams', 'game/src/engine.mjs', 'Join a room; smaller-team assignment; capabilities stay server-authoritative.', 'join'],
    ['g-start', 'Host starts battle', 'game/src/engine.mjs', 'Requires both teams; opens the first turn. Reset returns to lobby and preserves players.', 'start'],
    ['g-vote', 'Replace vote before cutoff', 'game/src/engine.mjs', 'Only active-team players vote. Turn identity, cutoff and special cooldown are checked.', 'vote'],
    ['g-resolve', 'Resolve deadline & move', 'game/src/engine.mjs', 'Top-vote random tie-break; no votes defend. Attack, shield, heal and special change state.', 'advance'],
    ['g-next', 'Next team or zero-HP win', 'game/src/engine.mjs', 'Alternating turn, or finished match at zero HP. Memory-only; restart loses rooms.', 'openTurn'],
    ['g-state', 'SSE state → UI effects', 'game/src/server.mjs', 'Full snapshots coalesced by server; reconnect gets current state, not historical replay.', 'createGameServer']
  ];
  const gs = gameSpecs.map(s => node(game, ...s));
  for (let i = 0; i < gs.length - 1; i++) edge(game, gs[i], gs[i+1], ['room actions', 'join', 'host capability', 'active team', Number.isFinite(turn) ? 'cutoff: ' + turn + ' ms' : 'server cutoff', 'apply result', 'publish'][i], gameSpecs[i][2]);
  edge(game, gs[6], gs[4], 'next turn (unless finished)', 'game/src/engine.mjs');
  edge(game, gs[7], gs[0], 'state snapshot', 'game/src/server.mjs');
  const usage = view('usage', 'Reporting architecture only. Private Gateway configuration, snapshots, observations, transcripts and live health are not read by this explorer.');
  const us = [
    ['u-ui', 'Overview · Models · Agents / Skills · Activity', 'usage-dashboard/public/app.js', 'Read-only UI routes and filters. Browser polls sanitized usage and active-agent APIs.'],
    ['u-http', 'Allowlisted HTTP projection', 'usage-dashboard/src/handler.mjs', 'PublicSnapshot validates and projects public fields; private reporting state is not served.', 'handle'],
    ['u-live', 'Shared reporting reader', 'usage-dashboard/src/live-usage.mjs', 'Installation aggregates are read on demand; shared reads, bounded retries and seed fallback.', 'createLiveUsageSource'],
    ['u-cli', 'Bounded CLI process reader', 'usage-dashboard/src/process-reader.mjs', 'Read-only Gateway reporting via owned, serialized CLI children.', 'executeUntilClosed'],
    ['u-collect', 'Collector → sanitized backup', 'usage-dashboard/src/collect.mjs', 'Collects supported reporting APIs; sole persistent snapshot writer. Optional scoped detail differs from installation mode.', 'collectSnapshot'],
    ['u-sanitize', 'Accounting & public details', 'usage-dashboard/src/installation-usage.mjs', 'Maps supported installation totals; optional detail has independent coverage and clocks.', 'collectInstallation'],
    ['u-agent', 'Active-agent observation', 'usage-dashboard/src/active-agents.mjs', 'Separate active-agent source, not an attribution of installation tokens.', 'createActiveAgentsSource'],
    ['u-observer', 'Optional skill observer', 'usage-dashboard/plugin/observer.mjs', 'Prospective successful named instruction-read evidence. Source existence does NOT mean observer is enabled.', 'createObserver']
  ].map(s => node(usage, ...s));
  for (const [a,b,label] of [[0,1,'polls public APIs'],[1,2,'usage source'],[2,3,'shared read'],[4,5,'collects totals'],[4,2,'validated backup fallback'],[1,6,'separate observation'],[7,4,'optional evidence']]) edge(usage, us[a],us[b],label,'usage-dashboard/src/server.mjs');
  const imports = files.flatMap(f => f.imports.filter(i => source.has(i.target)).map(i => ({ from: f.path, to: i.target, line: i.line, evidence: 'extracted' })));
  return { schema: 'drawio-skill/diagram-ir/v1', metadata: { title: 'HSG architecture', revision: snapshot.revision }, nodes, edges, views, files, imports, rules: engine?.rules || {}, coverage: { files: files.length, bytes: snapshot.bytes, limits: LIMITS, skipped: snapshot.skipped, policy: 'Allowlisted source only; no runtime state. Module imports and numeric rules are extracted with Acorn. Feature steps and flow arrows are authored inferences, not runtime verification.' } };
}
