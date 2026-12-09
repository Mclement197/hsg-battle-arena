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

function homeNavigationLinks(html) {
  // Usage's approved top-left Home is in the sidebar; other shells use headers.
  // Exclude the intentional noscript fallback from primary navigation checks.
  const landmarks = [...html.matchAll(/<(header|aside)\b[^>]*>[\s\S]*?<\/\1>/g)];
  return landmarks.flatMap(([markup]) => [...markup.matchAll(/<a\b[^>]*class="[^"]*\bdashboard-home\b[^"]*"[^>]*href="https:\/\/afp\.mclement\.ch\/"[^>]*aria-label="Home — AFP project hub"[^>]*>[\s\S]*?<\/a>/g)].map(([link]) => link));
}

test('every owned dashboard shell exposes the same accessible Home navigation', async () => {
  for (const file of ['../public/index.html', '../public/infrastructure.html', '../../usage-dashboard/public/index.html', '../../security-dashboard/public/index.html']) {
    const html = await readFile(new URL(file, import.meta.url), 'utf8');
    const links = homeNavigationLinks(html);
    assert.equal(links.length, 1, file + ' has one primary Home link');
    assert.equal(links[0].replace(/<[^>]+>/g, '').trim(), 'Home', file + ' visible label');
  }
});

test('Home navigation accepts a sidebar icon but rejects missing, wrong and duplicate primary links', () => {
  const link = '<a class="dashboard-home" href="https://afp.mclement.ch/" aria-label="Home — AFP project hub"><svg aria-hidden="true"><path d="M0 0"/></svg><span>Home</span></a>';
  assert.equal(homeNavigationLinks('<aside>'+link+'</aside><noscript>'+link+'</noscript>').length, 1);
  assert.equal(homeNavigationLinks('<header>'+link+'</header>').length, 1);
  for (const html of ['<header></header><noscript>'+link+'</noscript>', '<aside>'+link.replace('https://afp.mclement.ch/', '/usage')+'</aside>', '<aside>'+link.replace('Home — AFP project hub', 'Other page')+'</aside>']) assert.equal(homeNavigationLinks(html).length, 0);
  assert.equal(homeNavigationLinks('<header>'+link+'</header><aside>'+link+'</aside>').length, 2);
});

test('six view navigation, evidence, inventory, exports and keyboard scaling stay wired', async () => {
  const html = await readFile(new URL('../public/index.html',import.meta.url),'utf8');
  const js = await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  const css = await readFile(new URL('../public/styles.css',import.meta.url),'utf8');
  for (const id of ['overview','game','component','sequence','class','usage']) {
    assert.ok(html.includes('href="#'+id+'" data-view="'+id+'"'), id);
    assert.ok(js.includes('  ' + id + ':'), 'caption: '+id);
  }
  for (const token of ["gameViews.has(id) ? 'game/' : 'usage-dashboard/'", 'viewIds.includes(location.hash.slice(1))', "'/diagrams/' + id + '.svg?revision='", "'/diagrams/' + id + '.drawio'", "'/diagrams/' + id + '.svg'"]) assert.ok(js.includes(token), token);
  assert.ok(html.includes('href="{{BASE_PATH}}/diagrams/all.drawio" download'));
  assert.ok(html.includes('href="{{BASE_PATH}}/infrastructure"'));
  for (const token of ['id="diagram-caption"', 'id="evidence-intro"', 'tabindex="0" aria-label="Architecture diagram', 'value="200">200%']) assert.ok(html.includes(token), token);
  assert.ok(css.includes('.canvas.zoom-200 img'));
  for (const token of ['view.explanation', 'point.title', 'point.text', 'view.modes', 'mode.label', 'mode.detail', 'rulesNote']) assert.ok(js.includes(token), token);
  assert.ok(!js.includes('const presentationPoints ='), 'presentation must derive from model');
  for (const id of ['modes-section','modes-list','rules-note','presentation-section','presentation-points']) assert.ok(html.includes('id="'+id+'"'), id);
});
