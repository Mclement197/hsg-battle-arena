import { readFile, readdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { added, modified, kitFiles, hash, fail, safePath, optionalFile, atomic, options, lineChanges, transform } from './lib.mjs';
const here = dirname(fileURLToPath(import.meta.url));

export async function capture({ before, candidate, kit = here }, report = console.log) {
  if (!before || !candidate || resolve(before) === resolve(candidate)) fail('Explicit distinct --before and --candidate required');
  await safePath(before); await safePath(candidate); await safePath(kit);
  if (await optionalFile(await safePath(kit, 'manifest.json'))) fail('Capture already exists; use a fresh reviewed kit copy for refresh');
  // Refuse unrepresented changes, including changes in existing assets.
  async function files(root, prefix = '') {
    const result = new Map();
    for (const item of await readdir(await safePath(root, prefix), { withFileTypes: true })) {
      if (item.name === '.git') continue;
      const path = prefix + item.name;
      if (item.isDirectory()) for (const [p, bytes] of await files(root, path + '/')) result.set(p, bytes);
      else if (item.isFile()) result.set(path, await readFile(await safePath(root, path)));
      else fail('Non-regular input refused: ' + path);
    }
    return result;
  }
  const [oldFiles, newFiles] = await Promise.all([files(before), files(candidate)]);
  for (const path of new Set([...oldFiles.keys(), ...newFiles.keys()])) {
    const a = oldFiles.get(path), b = newFiles.get(path);
    if (a && b && hash(a) === hash(b)) continue;
    if (!modified.includes(path) && !added.includes(path)) fail('Unrepresented candidate change: ' + path);
    if (!b || (added.includes(path) && a)) fail('Expected existing integrations and new duck payload: ' + path);
  }
  const integration = { version: 1, strategy: 'strict-whole-file-hashes-minimal-line-patches', files: [], added: [] };
  for (const path of modified) {
    const a = oldFiles.get(path), b = newFiles.get(path);
    if (!a || !b) fail('Missing integration input: ' + path);
    if (hash(a) === hash(b)) continue;
    const entry = { path, beforeHash: hash(a), afterHash: hash(b), changes: lineChanges(a.toString('utf8'), b.toString('utf8')) };
    transform(a, entry, 'enable'); transform(b, entry, 'disable');
    integration.files.push(entry);
  }
  if (!integration.files.some(f => f.path === 'index.html')) fail('No homepage integration to capture');
  const output = new Map();
  for (const path of added) {
    const bytes = newFiles.get(path);
    if (!bytes || oldFiles.has(path)) fail('Expected new payload: ' + path);
    integration.added.push({ path, sha256: hash(bytes) });
    output.set('payload/' + path, bytes);
  }
  output.set('integration.json', Buffer.from(JSON.stringify(integration, null, 2) + '\n'));
  const privatePattern = /\/(?:home|Users|root)\//;
  // This rejects changed private paths; unchanged context is never included.
  for (const [path, bytes] of output) if (privatePattern.test(bytes.toString('utf8'))) fail('Private absolute path in public artifact: ' + path);
  for (const path of kitFiles) if (!output.has(path)) output.set(path, await readFile(await safePath(kit, path)));
  const manifest = { version: 1, algorithm: 'sha256', files: Object.fromEntries([...output].sort(([a], [b]) => a.localeCompare(b)).map(([p, bytes]) => [p, hash(bytes)])) };
  report('CAPTURE PREVIEW: ' + [...output.keys(), 'manifest.json'].join(', '));
  for (const [path, bytes] of output) if (path === 'integration.json' || path.startsWith('payload/')) await atomic(await safePath(kit, path), bytes);
  // Commit marker last. An interrupted capture without this marker cannot apply.
  await atomic(await safePath(kit, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  report('Captured; review integration.json, payload and manifest before publication.');
  return manifest;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const opts = options(['capture', ...process.argv.slice(2)], ['capture']);
    if (opts.target || opts.source || opts.check) fail('Capture accepts only --before and --candidate');
    await capture(opts);
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
