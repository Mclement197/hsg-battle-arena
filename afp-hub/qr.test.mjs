import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('website QR keeps canonical address, no-JS link and accessible fullscreen controls', async () => {
  const html = await readFile(new URL('./index.html', import.meta.url), 'utf8');
  for (const markup of [
    'class="join-trigger" href="/hub-assets/join-qr.svg"',
    'class="join-address" href="https://afp.mclement.ch/">afp.mclement.ch</a>',
    '<dialog class="join-dialog" id="join-dialog" aria-labelledby="join-title" aria-describedby="join-instructions">',
    'class="join-close" type="button" autofocus',
    'class="join-url" href="https://afp.mclement.ch/">afp.mclement.ch</a>',
  ]) assert.ok(html.includes(markup), markup);
  assert.equal(html.split('src="/hub-assets/join-qr.svg"').length - 1, 2);
});

test('QR asset is inert local SVG with white quiet zone and no external references', async () => {
  const svg = await readFile(new URL('./hub-assets/join-qr.svg', import.meta.url), 'utf8');
  const provenance = JSON.parse(await readFile(new URL('./hub-assets/join-qr.svg.json', import.meta.url), 'utf8'));
  assert.equal(provenance.payload, 'https://afp.mclement.ch/');
  assert.equal(provenance.quietZoneModules, 4);
  for (const part of ['viewBox="0 0 33 33"', 'fill="#ffffff"', 'stroke="#000000"']) assert.ok(svg.includes(part), part);
  assert.doesNotMatch(svg, /<script|foreignObject|href=|onload=|<image/i);
});
