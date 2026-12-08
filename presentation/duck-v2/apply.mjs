import { readFile, lstat } from 'node:fs/promises';
import { dirname, resolve, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { added, modified, kitFiles, hash, fail, safePath, optionalFile, atomic, options, transform } from './lib.mjs';
const here = dirname(fileURLToPath(import.meta.url));

export async function loadKit(kit = here) {
  const bytes = await readFile(await safePath(kit, 'manifest.json'));
  const manifest = JSON.parse(bytes);
  if (manifest.version !== 1 || manifest.algorithm !== 'sha256' || !manifest.files || JSON.stringify(Object.keys(manifest.files).sort()) !== JSON.stringify([...kitFiles].sort())) fail('Invalid manifest file allowlist');
  const verified = new Map();
  for (const path of kitFiles) {
    const content = await readFile(await safePath(kit, path));
    if (!/^[a-f0-9]{64}$/.test(manifest.files[path]) || hash(content) !== manifest.files[path]) fail('Manifest verification failed: ' + path);
    verified.set(path, content);
  }
  const integration = JSON.parse(verified.get('integration.json'));
  if (integration.version !== 1 || !Array.isArray(integration.files) || !Array.isArray(integration.added)) fail('Invalid integration');
  const seen = new Set();
  for (const file of integration.files) {
    if (!modified.includes(file.path) || seen.has(file.path) || !/^[a-f0-9]{64}$/.test(file.beforeHash) || !/^[a-f0-9]{64}$/.test(file.afterHash) || file.beforeHash === file.afterHash || !Array.isArray(file.changes)) fail('Invalid integration file');
    seen.add(file.path);
    for (const c of file.changes) if (!Number.isSafeInteger(c.beforeLine) || c.beforeLine < 0 || !Number.isSafeInteger(c.afterLine) || c.afterLine < 0 || !Array.isArray(c.before) || !Array.isArray(c.after) || [...c.before, ...c.after].some(line => typeof line !== 'string')) fail('Invalid line patch');
  }
  if (!seen.has('index.html') || JSON.stringify(integration.added.map(f => f.path).sort()) !== JSON.stringify([...added].sort())) fail('Incomplete integration');
  for (const file of integration.added) if (hash(verified.get('payload/' + file.path)) !== file.sha256) fail('Payload hash mismatch');
  return { integration, verified, id: hash(bytes) };
}

export async function apply({ action, target, source, check = false, kit = here }, report = console.log) {
  if (!['enable', 'disable', 'check', 'prepare'].includes(action) || !target) fail('Explicit action and --target required');
  target = await safePath(target); kit = await safePath(kit);
  if (!relative(kit, target).startsWith('..') || !relative(target, kit).startsWith('..')) fail('Target and kit must be separate, non-nested directories');
  const { integration, verified, id } = await loadKit(kit);
  const plan = [], observations = [], states = [];
  const addPlan = async (path, before, after) => {
    const full = await safePath(target, path);
    const mode = before ? (await lstat(full)).mode & 0o777 : 0o644;
    plan.push({ path, full, before, after, mode });
  };
  if (action === 'prepare') {
    if (!source || check) fail('Prepare requires --source and does not accept --check');
    source = await safePath(source);
    try { await lstat(target); fail('Prepare target must not exist'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    for (const file of integration.files) {
      const bytes = await readFile(await safePath(source, file.path));
      if (hash(bytes) !== file.beforeHash) fail('Prepare source is not approved baseline: ' + file.path);
      await addPlan(file.path, null, bytes);
    }
  } else {
    if (source) fail('--source is only for prepare');
    if (!(await lstat(target)).isDirectory()) fail('Target must be a directory');
    for (const file of integration.files) {
      const current = await optionalFile(await safePath(target, file.path));
      if (!current) fail('Missing integration: ' + file.path);
      const digest = hash(current);
      const state = digest === file.beforeHash ? 'disabled' : digest === file.afterHash ? 'enabled' : fail('Drift: ' + file.path);
      states.push(state); observations.push({ path: file.path, bytes: current });
      if (action !== 'check' && state !== (action === 'enable' ? 'enabled' : 'disabled')) await addPlan(file.path, current, transform(current, file, action));
    }
    for (const file of integration.added) {
      const current = await optionalFile(await safePath(target, file.path));
      if (current && hash(current) !== file.sha256) fail('Payload drift: ' + file.path);
      observations.push({ path: file.path, bytes: current });
      if (!current && (action === 'disable' && states.includes('enabled'))) fail('Missing enabled payload: ' + file.path);
      if (!current && action === 'check' && states.includes('enabled')) fail('Missing enabled payload: ' + file.path);
      if (!current && action === 'enable') await addPlan(file.path, null, verified.get('payload/' + file.path));
    }
  }
  // Originals are private target-local backups, never part of the public kit.
  for (const item of plan) {
    if (!item.before) continue;
    item.backup = '.duck-demo-backups/' + id + '/' + hash(item.before) + '/' + item.path;
    const existing = await optionalFile(await safePath(target, item.backup));
    if (existing && hash(existing) !== hash(item.before)) fail('Backup collision: ' + item.backup);
    item.needsBackup = !existing;
  }
  if (action === 'enable') plan.sort((a, b) => (a.path === 'index.html') - (b.path === 'index.html') || Number(!!a.before) - Number(!!b.before));
  if (action === 'disable') plan.sort((a, b) => (b.path === 'index.html') - (a.path === 'index.html'));
  report('PREVIEW ' + action + ' in ' + target);
  for (const item of plan) report((item.before ? 'REPLACE ' : 'CREATE ') + item.path + ' ' + (item.before ? hash(item.before) : 'absent') + ' -> ' + hash(item.after) + (item.backup ? '; backup ' + item.backup : ''));
  if (action === 'check' || check) { report('CHECK ONLY; no writes. State: ' + ([...new Set(states)].join('/') || 'baseline')); return { changed: 0, state: [...new Set(states)] }; }
  // Recheck all observed target files before the first write, including unchanged files.
  for (const item of observations) {
    const now = await optionalFile(await safePath(target, item.path));
    if ((now ? hash(now) : null) !== (item.bytes ? hash(item.bytes) : null)) fail('Concurrent change: ' + item.path);
  }
  for (const item of plan) if (item.needsBackup) await atomic(await safePath(target, item.backup), item.before, 0o600);
  for (const item of plan) await atomic(await safePath(target, item.path), item.after, item.mode);
  for (const item of plan) if (hash(await readFile(item.full)) !== hash(item.after)) fail('Post-write verification failed: ' + item.path);
  report('Verified ' + plan.length + ' file changes. Payload is retained on disable. No deployment performed.');
  return { changed: plan.length, backups: plan.filter(p => p.backup).map(p => p.backup) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const opts = options(process.argv.slice(2), ['enable', 'disable', 'check', 'prepare']);
    if (opts.before || opts.candidate || (opts.action === 'check' && opts.check)) fail('Invalid options for apply');
    await apply(opts);
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
