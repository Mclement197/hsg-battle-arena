import { mkdir, lstat, realpath, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { scan, buildModel } from './model.mjs';
import { render } from './render.mjs';
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = new URL('../dist/', import.meta.url);
try { if ((await lstat(output)).isSymbolicLink()) throw new Error('Output symlink excluded'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
await mkdir(output, { recursive: true });
if (await realpath(output) !== fileURLToPath(output).replace(/\/$/, '')) throw new Error('Output directory must be local');
const model = buildModel(await scan(root)), diagrams = await render(model);
const artifacts = { 'architecture.ir.json': JSON.stringify(model, null, 2) + '\n' };
for (const [id, xml] of Object.entries(diagrams.drawio)) artifacts['hsg-' + id + '.drawio'] = xml + '\n';
for (const [id, svg] of Object.entries(diagrams.svg)) artifacts['hsg-' + id + '.svg'] = svg;
for (const [name, body] of Object.entries(artifacts)) {
  const target = new URL(name, output);
  try { if ((await lstat(target)).isSymbolicLink()) throw new Error('Artifact symlink excluded'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  await writeFile(target, body);
}
console.log('Generated ' + Object.keys(artifacts).length + ' ignored local artifacts in architecture-dashboard/dist/');
