import { watch, constants } from 'node:fs';
import { readdir, lstat, realpath, open, mkdir, mkdtemp, readFile, writeFile, rename, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { allowedPath, sanitizeGraph } from './sanitize.mjs';
const run = promisify(execFile);
export const SOURCE_DIRS = ['plugin', 'public', 'scripts', 'src', 'test', 'graft-integration'];
const defaultRoot = fileURLToPath(new URL('../../', import.meta.url));
export const defaultRuntime = fileURLToPath(new URL('../.local/graft/', import.meta.url));
export async function sourceSnapshot(root) {
  const base = await realpath(root), files = [];
  let total = 0;
  for (const dir of SOURCE_DIRS) {
    const folder = join(base, 'usage-dashboard', dir);
    const stat = await lstat(folder).catch(e => { if (e.code !== 'ENOENT') throw e; });
    if (!stat) continue;
    if (stat.isSymbolicLink() || !stat.isDirectory() || await realpath(folder) !== folder) throw new Error('Unsafe source directory');
    const entries = await readdir(folder, { withFileTypes: true });
    if (entries.length > 1000) throw new Error('Directory budget exceeded');
    for (const entry of entries.sort((a,b) => a.name.localeCompare(b.name))) {
      const path = 'usage-dashboard/' + dir + '/' + entry.name;
      if (!allowedPath(path) || !entry.isFile()) continue;
      if (files.length >= 160) throw new Error('Source file budget exceeded');
      const handle = await open(join(base, path), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
      try {
        if (process.platform === 'linux' && await realpath('/proc/self/fd/' + handle.fd) !== join(base, path)) throw new Error('Source moved outside reviewed directory');
        const info = await handle.stat();
        if (!info.isFile() || info.size > 512 * 1024) throw new Error('Source file budget exceeded');
        const buffer = Buffer.alloc(512 * 1024 + 1);
        const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
        total += bytesRead;
        if (bytesRead > 512 * 1024 || total > 8 * 1024 * 1024) throw new Error('Source byte budget exceeded');
        files.push({ path, body: buffer.subarray(0, bytesRead) });
      } finally { await handle.close(); }
    }
  }
  const hash = createHash('sha256');
  for (const file of files) hash.update(file.path).update('\0').update(file.body).update('\0');
  return { files, hash: hash.digest('hex') };
}
export async function buildExport(snapshot, { root = defaultRoot, runtime = defaultRuntime } = {}) {
  const pkg = JSON.parse(await readFile(join(runtime, 'package.json'), 'utf8'));
  if (pkg.name !== '@nanonets/graft' || pkg.version !== '0.21.1') throw new Error('Pinned local Graft runtime unavailable');
  const source = await mkdtemp(join(tmpdir(), 'hsg-graft-refresh-'));
  try {
    for (const file of snapshot.files) {
      const destination = join(source, file.path);
      await mkdir(dirname(destination), { recursive: true });
      await writeFile(destination, file.body, { mode: 0o600 });
    }
    const { stdout } = await run('git', ['rev-parse', 'HEAD'], { cwd: root, timeout: 2000, maxBuffer: 1024 });
    const revision = stdout.trim() + ' + working-tree edits';
    await run(process.execPath, ['--max-old-space-size=192', fileURLToPath(new URL('./build-worker.mjs', import.meta.url)), source, runtime, revision], {
      cwd: source, timeout: 30000, killSignal: 'SIGKILL', maxBuffer: 65536,
      env: { PATH: '/usr/bin:/bin', HOME: source, DO_NOT_TRACK: '1', GRAFT_NO_GITIGNORE: '1', GRAFT_NO_IGNORE: '1' }
    });
    return validateBundle({ ...JSON.parse(await readFile(join(source, 'result.json'), 'utf8')), hash: snapshot.hash });
  } finally { await rm(source, { recursive: true, force: true }); }
}
function validateBundle(value) {
  if (!/^[a-f0-9]{64}$/.test(value.hash) || typeof value.html !== 'string' || value.html.length > 8 * 1024 * 1024) throw new Error('Invalid export');
  const graph = sanitizeGraph(value.graph, value.graph.meta);
  const omitted = value.graph.meta.omittedExternalEdges;
  if (!Number.isInteger(omitted) || omitted < 0 || omitted > 500000) throw new Error('Invalid graph counts');
  graph.meta.omittedExternalEdges = omitted;
  const start = value.html.indexOf('codeGraph: '), end = value.html.indexOf('\n};</script>', start);
  if (start < 0 || end < start) throw new Error('Invalid viewer');
  const embedded = JSON.parse(value.html.slice(start + 'codeGraph: '.length, end));
  if (JSON.stringify(embedded.nodes) !== JSON.stringify(graph.nodes) || JSON.stringify(embedded.edges) !== JSON.stringify(graph.edges)) throw new Error('Viewer does not match sanitized graph');
  return { graph, html: value.html, hash: value.hash };
}
export function createGraftRefresh({ root = defaultRoot, runtime = defaultRuntime, assets, debounceMs = 750,
  retryMs = 2000, maxRetryMs = 60000, build = buildExport, cachePath = join(root, 'usage-dashboard/.local/graft-current.json') } = {}) {
  let timer, running = null, dirty = false, closed = false, failures = 0, current = null;
  const watchers = [];
  let state = { status: 'loading', revision: null, generatedAt: null };
  function publish(bundle) {
    // One synchronous swap: graph, iframe and revision always describe the same export.
    assets['/graft/graph.json'] = { body: JSON.stringify(bundle.graph), type: 'application/json; charset=utf-8' };
    assets['/graft/viewer/index.html'] = { body: bundle.html, type: 'text/html; charset=utf-8' };
    current = bundle;
    state = { status: 'ready', revision: bundle.hash, generatedAt: bundle.graph.meta.generatedAt };
  }
  function schedule(ms = debounceMs) {
    if (closed) return;
    dirty = true;
    if (running) return;
    clearTimeout(timer); timer = setTimeout(() => void refresh(), ms);
  }
  function refresh() {
    if (closed || running) return running;
    dirty = false;
    running = (async () => {
      try {
        const snapshot = await sourceSnapshot(root);
        if (snapshot.hash !== current?.hash) {
          state = { ...state, status: 'refreshing' };
          const bundle = validateBundle(await build(snapshot, { root, runtime }));
          if (closed) return;
          await mkdir(dirname(cachePath), { recursive: true, mode: 0o700 });
          const temp = cachePath + '.tmp';
          await writeFile(temp, JSON.stringify(bundle), { mode: 0o600 });
          await rename(temp, cachePath);
          publish(bundle);
        } else state = { ...state, status: 'ready' };
        failures = 0;
      } catch {
        failures++; state = { ...state, status: current ? 'stale' : 'unavailable' };
      } finally {
        running = null;
        if (failures) schedule(Math.min(maxRetryMs, retryMs * 2 ** Math.min(failures - 1, 6)));
        else if (dirty) schedule();
      }
    })();
    return running;
  }
  return {
    get: () => ({ ...state }),
    async start() {
      try { publish(validateBundle(JSON.parse(await readFile(cachePath, 'utf8')))); } catch { /* Existing reviewed static export stays available. */ }
      for (const dir of SOURCE_DIRS) {
        try {
          const folder = join(await realpath(root), 'usage-dashboard', dir);
          const info = await lstat(folder);
          if (info.isSymbolicLink() || !info.isDirectory() || await realpath(folder) !== folder) continue;
          watchers.push(watch(folder, (_, name) => {
            if (!name || allowedPath('usage-dashboard/' + dir + '/' + name.toString())) schedule();
          }).on('error', () => { state = { ...state, status: 'stale' }; schedule(); }));
        } catch { /* Missing directories in a scoped fixture are not new scope. */ }
      }
      await refresh();
    },
    async close() { closed = true; clearTimeout(timer); for (const watcher of watchers) watcher.close(); await running; }
  };
}
