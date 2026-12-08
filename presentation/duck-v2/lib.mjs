import { createHash, randomUUID } from 'node:crypto';
import { lstat, readFile, mkdir, open, rename } from 'node:fs/promises';
import { resolve, dirname, join, relative, isAbsolute } from 'node:path';

export const modified = ['index.html', 'server.mjs', 'server.test.mjs', 'README.md'];
export const added = ['hub-assets/yellow-duck.css', 'hub-assets/yellow-duck.js', 'yellow-duck.test.mjs'];
export const kitFiles = ['lib.mjs', 'capture.mjs', 'apply.mjs', 'test.mjs', 'README.md', 'integration.json', ...added.map(p => 'payload/' + p)];
export const hash = value => createHash('sha256').update(value).digest('hex');
export function fail(message) { throw new Error(message); }
export async function safePath(root, path = '') {
  root = resolve(root);
  const target = resolve(root, path);
  const rel = relative(root, target);
  if (rel.startsWith('..') || isAbsolute(rel)) fail('Path escapes root');
  // Reject symlinks in every existing ancestor, including the root itself.
  let current = resolve('/');
  for (const part of target.split('/').filter(Boolean)) {
    current = join(current, part);
    try { if ((await lstat(current)).isSymbolicLink()) fail('Symlink refused: ' + current); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  return target;
}
export async function optionalFile(path) {
  try {
    if (!(await lstat(path)).isFile()) fail('Not a regular file: ' + path);
    return await readFile(path);
  } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}
export async function atomic(path, bytes, mode = 0o644) {
  await mkdir(dirname(path), { recursive: true });
  const temporary = path + '.duck-tmp-' + randomUUID();
  const handle = await open(temporary, 'wx', mode);
  try { await handle.writeFile(bytes); await handle.chmod(mode); await handle.sync(); }
  finally { await handle.close(); }
  await rename(temporary, path);
}
export function options(argv, actions) {
  const [action, ...args] = argv;
  if (!actions.includes(action)) fail('Expected action: ' + actions.join(', '));
  const result = { action };
  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    if (flag === '--check') { if (result.check) fail('Duplicate --check'); result.check = true; continue; }
    if (!['--target', '--before', '--candidate', '--source'].includes(flag) || !args[i + 1] || args[i + 1].startsWith('--')) fail('Unknown or missing option: ' + flag);
    const key = flag.slice(2);
    if (result[key]) fail('Duplicate option: ' + flag);
    result[key] = resolve(args[++i]);
  }
  return result;
}
// Strict whole-file hashes let us publish only changed lines, not private server context.
export function lineChanges(before, after) {
  const a = before.split('\n'), b = after.split('\n');
  if (a.length * b.length > 4_000_000) fail('Integration files exceed bounded diff size');
  const rows = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) rows[i][j] = a[i] === b[j] ? rows[i + 1][j + 1] + 1 : Math.max(rows[i + 1][j], rows[i][j + 1]);
  const changes = []; let i = 0, j = 0, change;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { change = null; i++; j++; continue; }
    if (!change) { change = { beforeLine: i, afterLine: j, before: [], after: [] }; changes.push(change); }
    if (j < b.length && (i === a.length || rows[i][j + 1] >= rows[i + 1][j])) change.after.push(b[j++]);
    else change.before.push(a[i++]);
  }
  return changes;
}
export function transform(bytes, entry, direction) {
  const from = direction === 'enable' ? 'before' : 'after';
  const to = from === 'before' ? 'after' : 'before';
  if (hash(bytes) !== entry[from + 'Hash']) fail('Drift: ' + entry.path);
  const lines = bytes.toString('utf8').split('\n');
  for (const change of [...entry.changes].reverse()) {
    const start = change[from + 'Line'];
    if (JSON.stringify(lines.slice(start, start + change[from].length)) !== JSON.stringify(change[from])) fail('Invalid patch: ' + entry.path);
    lines.splice(start, change[from].length, ...change[to]);
  }
  const output = Buffer.from(lines.join('\n'));
  if (hash(output) !== entry[to + 'Hash']) fail('Patch result hash mismatch: ' + entry.path);
  return output;
}
