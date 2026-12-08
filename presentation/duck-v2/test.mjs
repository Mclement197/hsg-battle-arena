import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir, mkdtemp, readdir, symlink, lstat } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { capture } from './capture.mjs';
import { apply, loadKit } from './apply.mjs';
import { modified, added, kitFiles, hash, lineChanges, transform } from './lib.mjs';
const here = dirname(fileURLToPath(import.meta.url));
const quiet = () => {};
async function put(root, path, bytes) { await mkdir(dirname(join(root, path)), { recursive: true }); await writeFile(join(root, path), bytes); }
async function tree(root, prefix = '') {
  const result = {};
  for (const item of await readdir(join(root, prefix), { withFileTypes: true })) {
    const path = prefix + item.name;
    if (item.isDirectory()) Object.assign(result, await tree(root, path + '/'));
    else result[path] = hash(await readFile(join(root, path)));
  }
  return result;
}
async function fixture() {
  // Retained under the kit for inspection; never copy these scratch directories for publication.
  const root = await mkdtemp(join(here, '.test-run-'));
  const before = join(root, 'before'), candidate = join(root, 'candidate'), kit = join(root, 'kit'), target = join(root, 'target');
  const originals = new Map(), results = new Map();
  for (const path of modified) {
    const header = path === 'server.mjs' ? '/' + 'home/' + 'example/private-import\n' : 'unchanged header\n';
    const a = header + path + ' baseline\nunchanged footer\n';
    const b = header + path + ' approved duck\nunchanged footer\n';
    originals.set(path, a); results.set(path, b);
    await put(before, path, a); await put(candidate, path, b);
  }
  await put(before, 'unrelated.txt', 'do not touch'); await put(candidate, 'unrelated.txt', 'do not touch');
  for (const path of added) await put(candidate, path, 'approved ' + path + '\n');
  for (const path of kitFiles.filter(p => !p.startsWith('payload/') && p !== 'integration.json')) await put(kit, path, await readFile(join(here, path)));
  await capture({ before, candidate, kit }, quiet);
  await apply({ action: 'prepare', target, source: before, kit }, quiet);
  await put(target, 'unrelated.txt', 'preserve this later edit');
  return { root, before, candidate, target, kit, originals, results };
}

test('line patches round trip insertions, deletions, repeated lines and missing final newline', () => {
  for (const [a, b] of [['', 'x'], ['a\na\nb\n', 'a\nb\na\n'], ['first\nlast', 'new\nfirst\nend\n'], ['a\nb\nc', 'a\nc'], ['a', '']]) {
    const entry = { path: 'index.html', beforeHash: hash(a), afterHash: hash(b), changes: lineChanges(a, b) };
    assert.equal(transform(Buffer.from(a), entry, 'enable').toString(), b);
    assert.equal(transform(Buffer.from(b), entry, 'disable').toString(), a);
  }
});

test('prepare, dry-check, enable, idempotency, disable, exact repeat and private rollback backups', async () => {
  const f = await fixture(), logs = [];
  assert.ok(!(await readFile(join(f.kit, 'integration.json'), 'utf8')).includes('private-import'));
  const initial = await tree(f.target);
  await apply({ action: 'enable', check: true, ...f }, line => logs.push(line));
  assert.deepEqual(await tree(f.target), initial);
  assert.ok(logs.some(line => line.startsWith('REPLACE index.html')));
  assert.ok(logs.some(line => line.startsWith('CREATE hub-assets/yellow-duck.js')));
  const result = await apply({ ...f, action: 'enable' }, quiet);
  for (const [path, expected] of f.results) assert.equal(await readFile(join(f.target, path), 'utf8'), expected);
  for (const backup of result.backups) {
    const path = modified.find(p => backup.endsWith('/' + p));
    assert.equal(await readFile(join(f.target, backup), 'utf8'), f.originals.get(path));
    assert.equal((await lstat(join(f.target, backup))).mode & 0o777, 0o600);
  }
  const enabled = await tree(f.target);
  assert.equal((await apply({ ...f, action: 'enable' }, quiet)).changed, 0);
  await apply({ ...f, action: 'check' }, quiet);
  assert.deepEqual(await tree(f.target), enabled);
  await apply({ ...f, action: 'disable' }, quiet);
  for (const [path, expected] of f.originals) assert.equal(await readFile(join(f.target, path), 'utf8'), expected);
  for (const path of added) assert.equal(await readFile(join(f.target, path), 'utf8'), await readFile(join(f.candidate, path), 'utf8'));
  assert.equal((await apply({ ...f, action: 'disable' }, quiet)).changed, 0);
  await apply({ ...f, action: 'enable' }, quiet);
  for (const [path, expected] of f.results) assert.equal(await readFile(join(f.target, path), 'utf8'), expected);
  assert.equal(await readFile(join(f.target, 'unrelated.txt'), 'utf8'), 'preserve this later edit');
});

test('modified target, payload collision, and backup collision refuse before any write', async () => {
  for (const kind of ['target', 'payload', 'backup']) {
    const f = await fixture();
    if (kind === 'target') await put(f.target, 'README.md', 'unrelated homepage edit: preserve');
    if (kind === 'payload') await put(f.target, 'hub-assets/yellow-duck.js', 'existing different payload');
    if (kind === 'backup') {
      const { id } = await loadKit(f.kit);
      await put(f.target, '.duck-demo-backups/' + id + '/' + hash(f.originals.get('index.html')) + '/index.html', 'collision');
    }
    const state = await tree(f.target);
    await assert.rejects(apply({ ...f, action: 'enable' }, quiet), /Drift|drift|collision/);
    assert.deepEqual(await tree(f.target), state);
  }
});

test('tampered manifest, integration, payload and tool are rejected without target writes', async () => {
  for (const path of ['manifest.json', 'integration.json', 'payload/hub-assets/yellow-duck.js', 'README.md', 'apply.mjs']) {
    const f = await fixture(), state = await tree(f.target);
    if (path === 'manifest.json') {
      const manifest = JSON.parse(await readFile(join(f.kit, path)));
      manifest.files['payload/hub-assets/yellow-duck.js'] = '0'.repeat(64);
      await put(f.kit, path, JSON.stringify(manifest));
    } else await put(f.kit, path, 'tampered');
    await assert.rejects(apply({ ...f, action: 'enable' }, quiet), /verification failed/);
    assert.deepEqual(await tree(f.target), state);
  }
});

test('missing explicit target and symlink paths refuse', async () => {
  const f = await fixture();
  await assert.rejects(apply({ action: 'enable', kit: f.kit }, quiet), /target required/);
  const linked = join(f.root, 'linked'); await symlink(f.target, linked);
  await assert.rejects(apply({ action: 'enable', target: linked, kit: f.kit }, quiet), /Symlink refused/);
  await assert.rejects(apply({ action: 'prepare', target: f.target, source: f.before, kit: f.kit }, quiet), /must not exist/);
});

test('capture rejects unsupported changes, private changed paths and recapture', async () => {
  const f = await fixture();
  await assert.rejects(capture(f, quiet), /Capture already exists/);
  for (const kind of ['unsupported', 'private']) {
    const fresh = await fixture();
    const root = await mkdtemp(join(here, '.test-run-')), kit = join(root, 'kit');
    await mkdir(kit);
    if (kind === 'unsupported') await put(fresh.candidate, 'other.txt', 'not allowed');
    else await put(fresh.candidate, 'index.html', '/' + 'home/' + 'example/private');
    await assert.rejects(capture({ before: fresh.before, candidate: fresh.candidate, kit }, quiet), kind === 'unsupported' ? /Unrepresented/ : /Private absolute/);
  }
});


test('known mixed revisions recover; later homepage edit blocks disable without writes', async () => {
  const f = await fixture();
  await put(f.target, 'server.mjs', f.results.get('server.mjs'));
  for (const path of added) await put(f.target, path, await readFile(join(f.candidate, path)));
  const mixed = await apply({ ...f, action: 'check' }, quiet);
  assert.deepEqual(mixed.state.sort(), ['disabled', 'enabled']);
  await apply({ ...f, action: 'enable' }, quiet);
  await put(f.target, 'index.html', f.results.get('index.html') + 'later independent homepage edit');
  const state = await tree(f.target);
  await assert.rejects(apply({ ...f, action: 'disable' }, quiet), /Drift/);
  assert.deepEqual(await tree(f.target), state);
});
