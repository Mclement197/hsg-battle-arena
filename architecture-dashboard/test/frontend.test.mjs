import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parse } from 'acorn';
test('UI uses existing IDs, local artifacts, accessible alternatives and automatic revision updates', async () => {
  const html = await readFile(new URL('../public/index.html',import.meta.url),'utf8');
  const js = await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  parse(js,{ecmaVersion:'latest'});
  const ids=new Set([...html.matchAll(/id="([^"]+)"/g)].map(m=>m[1]));
  for(const match of js.matchAll(/\$\('([^']+)'\)/g)) assert.ok(ids.has(match[1]),match[1]);
  for(const view of ['overview','game','usage']) assert.ok(html.includes('data-view="'+view+'"'));
  assert.match(html,/aria-label="Architecture diagram/);
  assert.match(html,/id="steps"/);
  assert.match(js,/setTimeout\(poll, 1000\)/);
  assert.match(js,/next.generationId !== revision/);
  assert.match(js,/showView\(\)/);
  assert.match(js,/document.hidden \|\| polling/);
  assert.ok(!/innerHTML|eval\(|location.reload|https?:\/\//.test(js));
});

test('every owned dashboard shell exposes the same accessible header Home link', async () => {
  for (const file of ['../public/index.html', '../public/infrastructure.html', '../../usage-dashboard/public/index.html', '../../security-dashboard/public/index.html']) {
    const html = await readFile(new URL(file, import.meta.url), 'utf8');
    const header = html.match(/<header\b[^>]*>[\s\S]*?<\/header>/)?.[0];
    assert.match(header, /<a\b[^>]*class="[^"]*dashboard-home[^"]*"[^>]*href="https:\/\/afp\.mclement\.ch\/"[^>]*aria-label="Home — AFP project hub"[^>]*>Home<\/a>/, file);
  }
});
