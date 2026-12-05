import { umlScene, sceneSvg } from './uml-render.mjs';
import { instance } from '@viz-js/viz';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const viz = instance();
function wrap(label) {
  const words = label.split(/\s+/), lines = [''];
  for (const word of words) {
    const i = lines.length - 1;
    if (lines[i].length + word.length > 25) lines.push(word);
    else lines[i] += (lines[i] ? ' ' : '') + word;
  }
  return lines.join('\n');
}
function dot(model, view) {
  const q = JSON.stringify;
  const nodes = model.nodes.filter(n => view.nodes.includes(n.id));
  const edges = model.edges.filter(e => view.edges.includes(e.id));
  return 'digraph architecture { graph [rankdir=TB, bgcolor="transparent", pad=0.25, nodesep=0.5, ranksep=0.65, splines=polyline]; node [shape=box, style="rounded,filled", fillcolor="#edf4f3", color="#29786c", fontcolor="#17312d", fontname="Arial", fontsize=13, fixedsize=true, width=2.63889, height=0.88889]; edge [fontname="Arial", fontsize=11, color="#46665f", fontcolor="#17312d"];\n' +
    nodes.map(n => q(n.id) + ' [label=' + q(wrap(n.label)) + '];').join('\n') + '\n' +
    edges.map(e => q(e.source) + ' -> ' + q(e.target) + ' [label=' + q(e.label) + '];').join('\n') + '\n}';
}
function drawio(payload) {
  return new Promise((resolve, reject) => {
    const child = spawn('python3', ['-B', fileURLToPath(new URL('./drawio.py', import.meta.url))], { stdio: ['pipe', 'pipe', 'pipe'] });
    let output = '', error = '', failed = false;
    const timer = setTimeout(() => { failed = true; child.kill('SIGKILL'); }, 5000);
    child.stdout.on('data', data => { output += data; if (output.length > 2 * 1024 * 1024) { failed = true; child.kill('SIGKILL'); } });
    child.stderr.on('data', data => { if (error.length < 4000) error += data; });
    child.stdin.on('error', () => {});
    child.on('error', err => { clearTimeout(timer); reject(err); });
    child.on('close', code => {
      clearTimeout(timer);
      if (code !== 0 || failed) return reject(new Error('Local drawio writer failed'));
      try { resolve(JSON.parse(output)); } catch { reject(new Error('Invalid diagram output')); }
    });
    child.stdin.end(JSON.stringify(payload));
  });
}
export async function render(model) {
  const renderer = await viz, svg = {}, plain = {}, scenes = {};
  for (const view of model.views) {
    if (view.uml) {
      const scene = umlScene(model, view); scenes[view.id] = scene; svg[view.id] = sceneSvg(scene, view); continue;
    }
    const graph = dot(model, view);
    svg[view.id] = renderer.renderString(graph, { format: 'svg', engine: 'dot' });
    plain[view.id] = renderer.renderString(graph, { format: 'plain', engine: 'dot' });
  }
  return { svg, drawio: await drawio({ model, plain, scenes }) };
}
