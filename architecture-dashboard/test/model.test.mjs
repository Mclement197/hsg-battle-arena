import test from 'node:test';
import assert from 'node:assert/strict';
import { symlink, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { allowed, scan, buildModel, readContained, LIMITS } from '../src/model.mjs';
import { fixture, engine } from './fixture.mjs';

test('Acorn extracts exact import lines, methods and numeric rules; products are independent', async t => {
  const f = await fixture(); t.after(f.cleanup);
  const snapshot = await scan(f.root), model = buildModel(snapshot);
  assert.equal(model.rules.turnMs, 15000);
  assert.deepEqual(model.imports[0], { from:'game/src/server.mjs', to:'game/src/engine.mjs', line:1, evidence:'extracted' });
  assert.equal(snapshot.source.get('game/src/engine.mjs').symbols.find(s => s.name === 'vote').line, 2);
  assert.deepEqual(model.views.map(v => [v.id,v.nodes.length]), [['overview',5],['game',11],['usage',8],['component',7],['sequence',4],['class',11]]);
  assert.ok(!model.edges.some(e => (e.source.startsWith('g-') && e.target.startsWith('u-')) || (e.source.startsWith('u-') && e.target.startsWith('g-'))));
  assert.ok(model.nodes.every(n => n.properties.evidence === 'inferred' && !n.provenance.path.startsWith('/')));
  assert.ok(!JSON.stringify(model).includes('UNPUBLISHED_RAW_TELEMETRY'));
});
test('strings/comments cannot fake imports or definitions; parse errors omit supported flow', async t => {
  const f = await fixture(); t.after(f.cleanup);
  await f.put('game/src/server.mjs', "// import './private.mjs';\nconst x = 'function createGameServer() {}';");
  let m = buildModel(await scan(f.root)); assert.ok(!m.nodes.some(n => n.id === 'g-http')); assert.equal(m.imports.length, 0);
  await f.put('game/src/engine.mjs', 'export class broken {');
  m = buildModel(await scan(f.root)); assert.ok(m.files.find(f => f.path === 'game/src/engine.mjs').parseError); assert.ok(!m.nodes.some(n => n.id === 'g-vote'));
});
test('only numeric allowlisted RULES values extracted; code is never executed', async t => {
  const f = await fixture(); t.after(f.cleanup);
  await f.put('game/src/engine.mjs', 'export const RULES = Object.freeze({turnMs:process.exit(99),maxHp:100,secret:123});');
  assert.deepEqual(buildModel(await scan(f.root)).rules, { maxHp:100 });
});
test('policy denies dotfiles, traversal, raw state, runtime data, unknown docs and dependencies', () => {
  for (const p of ['../README.md','/etc/passwd','game/.env','usage-dashboard/data/snapshot.json','usage-dashboard/src/private.mjs','game/node_modules/index.js','docs/arbitrary.md','game/src/key.pem','game/src/state.mjs']) assert.equal(allowed(p), false, p);
  assert.equal(allowed('game/src/engine.mjs'),true);
});
test('scanner excludes file/directory symlinks and never publishes excluded import paths', async t => {
  const f = await fixture(); t.after(f.cleanup);
  await f.put('game/src/server.mjs', "import './escape.mjs'; import '../../../../.openclaw/MEMORY.md'; export function createGameServer() {};");
  await f.put('game/.env', 'SHOULD_NOT_BE_READ');
  await symlink('/etc/passwd', path.join(f.root,'game/src/escape.mjs'));
  await symlink(f.root, path.join(f.root,'usage-dashboard/src/external'));
  const snapshot = await scan(f.root);
  assert.ok(!snapshot.files.some(f => /escape|external|\.env/.test(f.path)));
  assert.ok(!JSON.stringify(buildModel(snapshot)).includes('.openclaw'));
  await assert.rejects(readContained(f.root,'game/src/escape.mjs'), /Symlink/);
  await assert.rejects(readContained(f.root,'../README.md'), /allowlisted/);
});
test('large files are excluded and scan limits are bounded', async t => {
  const f = await fixture(); t.after(f.cleanup);
  await f.put('game/src/large.mjs', 'x'.repeat(LIMITS.fileBytes + 1));
  let snapshot = await scan(f.root); assert.ok(!snapshot.source.has('game/src/large.mjs')); assert.ok(snapshot.skipped.length);
  await mkdir(path.join(f.root,'game/test'),{recursive:true});
  await Promise.all(Array.from({length:LIMITS.files},(_,i) => writeFile(path.join(f.root,'game/test/f' + i + '.js'),'0')));
  await assert.rejects(scan(f.root), /File limit/);
});
test('hash revisions detect content, addition, deletion and preserve stable semantic IDs', async t => {
  const f = await fixture(); t.after(f.cleanup);
  const before = await scan(f.root);
  await f.put('game/src/engine.mjs', engine(5000));
  const after = await scan(f.root);
  assert.notEqual(after.revision, before.revision);
  const m = buildModel(after);
  assert.equal(m.rules.turnMs,5000); assert.ok(m.edges.find(e=>e.label==='group cutoff: 5000 ms / direct: now'));
  assert.deepEqual(m.nodes.map(n=>n.id),buildModel(before).nodes.map(n=>n.id));
  await f.put('game/src/new-feature.mjs', 'export function feature() {}');
  assert.notEqual((await scan(f.root)).revision,after.revision);
});

test('all six views teach their scope; actual reporting wiring distinguishes backups and optional observations', async () => {
  const snapshot = await scan(fileURLToPath(new URL('../../', import.meta.url)));
  const model = buildModel(snapshot);
  for (const view of model.views) {
    assert.equal(view.explanation.length, 5, view.id);
    assert.deepEqual(view.explanation.map(p => p.title), ['What it shows','Lecture concept','Why it matters','Source evidence','Trade-off']);
  }
  const usage = model.views.find(v => v.id === 'usage');
  const edges = model.edges.filter(e => usage.edges.includes(e.id));
  assert.equal(usage.nodes.length, 10);
  const link = (a,b) => edges.find(e => e.source === a && e.target === b);
  assert.ok(link('u-collect','u-backup'));
  assert.match(link('u-backup','u-live').label, /fallback data/);
  assert.ok(link('u-http','u-backup'));
  assert.ok(link('u-live','u-skills') && link('u-sanitize','u-skills'));
  assert.ok(link('u-skills','u-observer'));
  assert.ok(link('u-agent','u-cli'));
  assert.ok(!link('u-collect','u-live'), 'backup is an artifact, not a direct collector/live call');
  assert.match(model.nodes.find(n=>n.id==='u-observer').properties.description, /not proof of skill execution/);
  for (const edge of model.edges.filter(e => !e.id.startsWith('overview-'))) {
    const file = snapshot.source.get(edge.provenance.path);
    assert.ok(file && !file.parseError, edge.id);
    // The scoped source is top-level server composition; all other arrows link definitions.
    if (edge.source === 'u-http' && edge.target === 'u-backup') assert.equal(edge.provenance.path,'usage-dashboard/src/server.mjs');
    else assert.ok(file.symbols.some(s => s.line === edge.provenance.line), edge.id);
  }
  assert.equal(allowed('usage-dashboard/src/snapshot-budget.mjs'), false, 'no scanner-policy relaxation for backup documentation');
});

test('omitting an earlier relationship does not renumber surviving provenance identities', async t => {
  const f=await fixture(); t.after(f.cleanup);
  const before=buildModel(await scan(f.root));
  await f.put('game/public/app.js','export class ArenaClient { mutate() {} listen() {} } export function paintState() {} export function present() {}');
  const after=buildModel(await scan(f.root));
  const edges=m=>m.edges.filter(e=>e.id.startsWith('game-edge-'));
  assert.equal(edges(after).length,edges(before).length-1);
  for(const edge of edges(after)) assert.equal(edge.id,edges(before).find(e=>e.source===edge.source&&e.target===edge.target).id);
});
