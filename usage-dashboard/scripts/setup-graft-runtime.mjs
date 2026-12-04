// Explicit offline bootstrap from a reviewed, already-built upstream checkout.
import { readFile, mkdir, cp, access } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const source = resolve(process.argv[2] || '');
const target = fileURLToPath(new URL('../.local/graft/', import.meta.url));
if (!process.argv[2]) throw new Error('Usage: node scripts/setup-graft-runtime.mjs /path/to/reviewed/Graft');
const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: source, encoding: 'utf8' }).trim();
const dirty = execFileSync('git', ['status', '--porcelain', '--untracked-files=no'], { cwd: source, encoding: 'utf8' }).trim();
const pkg = JSON.parse(await readFile(join(source, 'package.json'), 'utf8'));
if (revision !== 'fe30ead39d5e6f0c921018d364da2bdbc9d4b3ad' || dirty || pkg.name !== '@nanonets/graft' || pkg.version !== '0.21.1') throw new Error('Expected clean pinned Graft 0.21.1 checkout');
for (const path of ['dist/graph/build.js','dist/viz/export.js','dist/viewer/index.html','node_modules']) await access(join(source,path));
await mkdir(fileURLToPath(new URL('../.local/', import.meta.url)), { recursive: true, mode: 0o700 });
try { await access(target); throw new Error('Runtime already exists; explicitly review/move it before replacing'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
await mkdir(target, { mode: 0o700 });
for (const path of ['dist','node_modules','package.json','package-lock.json','LICENSE']) await cp(join(source,path),join(target,path),{recursive:true,errorOnExist:true,force:false});
console.log('Copied pinned local runtime; no install, provider call or telemetry was performed.');
