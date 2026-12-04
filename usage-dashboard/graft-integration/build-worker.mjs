// Isolated, structural-only worker. No provider environment or source HTTP API.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { sanitizeGraph } from './sanitize.mjs';
const [source, runtime, revision] = process.argv.slice(2);
const { buildGraph } = await import(pathToFileURL(join(runtime, 'dist/graph/build.js')));
const { exportViz } = await import(pathToFileURL(join(runtime, 'dist/viz/export.js')));
const contextDir = join(source, 'graft');
const result = await buildGraph(source, { contextDir, reuse: false, graphOnly: true, lsp: false });
if (result.errors.length) throw new Error('Structural parse failed');
const graph = sanitizeGraph(JSON.parse(await readFile(result.graphPath, 'utf8')), { sourceRevision: revision });
await writeFile(result.graphPath, JSON.stringify({ ...graph, meta: { ...graph.meta, version: 1 } }));
const outDir = join(source, 'export');
await mkdir(outDir);
exportViz({ contextDir, viewerDir: join(runtime, 'dist/viewer'), outDir, repoName: 'HSG Battle Arena',
  subtitle: 'Automatically refreshed · sanitized usage-dashboard source', tabs: ['code', 'outline'] });
const html = await readFile(join(outDir, 'index.html'), 'utf8');
if (html.length > 8 * 1024 * 1024) throw new Error('Export too large');
await writeFile(join(source, 'result.json'), JSON.stringify({ graph, html }));
