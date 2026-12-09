import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { parse } from 'acorn';

const source = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');
const definition = parse(source, { ecmaVersion: 'latest' }).body.find(node => node.type === 'FunctionDeclaration' && node.id.name === 'applyZoom');

test('numeric zoom scales intrinsic SVG dimensions, including after a view change', () => {
  assert.ok(definition, 'shared image-load and control-change handler');
  const elements = { zoom: { value: '100' }, canvas: {}, diagram: { naturalWidth: 1280, style: {} } };
  const apply = () => runInNewContext(source.slice(definition.start, definition.end) + '; applyZoom();', { $: id => elements[id] });
  for (const [scale, width] of [['100', '1280px'], ['125', '1600px'], ['200', '2560px']]) {
    elements.zoom.value = scale;
    apply();
    assert.equal(elements.diagram.style.width, width);
    assert.equal(elements.canvas.className, 'canvas zoom-' + scale);
  }
  elements.diagram.naturalWidth = 1220;
  apply();
  assert.equal(elements.diagram.style.width, '2440px', 'new diagram uses its own dimensions');
  elements.zoom.value = 'fit';
  apply();
  assert.equal(elements.diagram.style.width, '', 'fit delegates to fluid CSS');
  assert.equal(elements.canvas.className, 'canvas fit');
  elements.zoom.value = '125';
  elements.diagram.naturalWidth = 0;
  apply();
  assert.equal(elements.diagram.style.width, '', 'wait for image load instead of zero width');
  assert.ok(source.includes("addEventListener('load', applyZoom)"));
  assert.ok(source.includes("addEventListener('change', applyZoom)"));
});

test('long source evidence is accessible outside the narrow reading guide', async () => {
  const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(html, /<details class="component-evidence">[\s\S]*?<summary>[\s\S]*?<ol id="steps"><\/ol>[\s\S]*?<\/details>/);
  assert.match(html, /id="zoom" aria-describedby="scale-help"/);
  const css = await readFile(new URL('../public/styles.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /\.canvas\.zoom-(?:125|200) img\s*\{[^}]*width:\s*(?:125|200)%/);
});
