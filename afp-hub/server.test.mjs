import { readFile } from 'node:fs/promises';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { startHub } from './server.mjs';

let server;
let port;
let metrics = { status: 'fresh', commits: 42, contributors: 3, defaultBranch: 'main', fetchedAt: '2026-10-20T12:00:00.000Z' };
before(async () => {
  server = await startHub(0, { getMetrics: async () => metrics });
  assert.equal(server.address().address, '127.0.0.1');
  port = server.address().port;
});
after(async () => { if (server) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())); });

function get(path, method = 'GET') {
  return new Promise((resolve, reject) => {
    const req = request({ hostname: '127.0.0.1', port, path, method }, response => {
      const chunks = [];
      response.on('data', chunk => chunks.push(chunk));
      response.on('end', () => resolve({ status: response.statusCode, headers: response.headers, body: Buffer.concat(chunks).toString('utf8'), bytes: Buffer.concat(chunks) }));
      response.on('error', reject);
    });
    req.on('error', reject);
    req.end();
  });
}

test('root serves navigation and restrictive headers', async () => {
  const { status, headers, body } = await get('/');
  assert.equal(status, 200);
  assert.equal(headers['content-type'], 'text/html; charset=utf-8');
  assert.doesNotMatch(body, /openclaw/i);
  assert.match(body, /<a class="game-feature" href="\/game\/"/);
  assert.match(body, /<h2 id="game-title">HSG <span>Battle Arena<\/span><\/h2>/);
  assert.ok(body.indexOf('href="/game/"') < body.indexOf('href="/usage"'));
  assert.ok(body.includes('href="/usage"'));
  assert.ok(body.includes('href="/graphs"'));
  assert.ok(body.includes('<strong>Architecture graphs</strong>'));
  assert.ok(body.includes('href="/graphs/infrastructure"'));
  assert.ok(body.includes('<strong>How it runs</strong>'));
  assert.ok(body.includes('<a class="repo-button" href="https://github.com/Mclement197/hsg-battle-arena" aria-label="HSG Battle Arena source code on GitHub">'));
  assert.equal((body.match(/class="tool-link"/g) ?? []).length, 4);
  assert.equal((body.match(/github.com\/Mclement197\/hsg-battle-arena/g) ?? []).length, 1);
  assert.ok(body.indexOf('class="repo-button"') < body.indexOf('class="repo-metrics"'));
  assert.ok(body.indexOf('class="repo-metrics"') < body.indexOf('class="intro-rule"'));
  assert.match(body, /<strong>42<\/strong><span>commits \(main\)/);
  assert.match(body, /<strong>3<\/strong><span>contributors/);
  assert.doesNotMatch(body, /<script(?! src="\/hub-assets\/hub.js")|github-metrics -->|GitHub repository<\/strong>/);
  assert.equal((body.match(/<script/g) ?? []).length, 1);
  assert.match(body, /<script src="\/hub-assets\/hub.js" defer><\/script>/);
  assert.doesNotMatch(body, / on\w+=| style=|tabindex="-1"/);
  assert.ok(body.includes('href="/hub-assets/hub.css"'));
  assert.ok(!/api[_-]?key|password|bearer|secret/i.test(body));
  assert.match(headers['content-security-policy'], /default-src 'none'/);
  assert.match(headers['content-security-policy'], /style-src 'self'/);
  assert.match(headers['content-security-policy'], /script-src 'self'/);
  assert.match(headers['content-security-policy'], /frame-ancestors 'none'/);
  assert.doesNotMatch(headers['content-security-policy'], /unsafe-inline|unsafe-eval|https?:/);
  assert.equal(headers['x-content-type-options'], 'nosniff');
});

test('stylesheet serves game typography, responsive layout and motion fallbacks', async () => {
  const { status, headers, body } = await get('/hub-assets/hub.css');
  assert.equal(status, 200);
  assert.equal(headers['content-type'], 'text/css; charset=utf-8');
  assert.match(body, /repo-button:focus-visible/);
  assert.match(body, /@keyframes wave-bar/);
  assert.match(body, /translateY\(-4px\)/);
  assert.match(body, /prefers-reduced-motion: reduce/);
  assert.match(body, /pointer: coarse/);
  assert.match(body, /height: 62px/);
  assert.match(body, /grid-template-columns: 1fr/);
  assert.match(body, /--paper: #031910/);
  assert.doesNotMatch(body, /wave-track|wave-drift|translateX|scaleX/);
});

test('reused game fonts and artwork are exact-allowlisted with correct MIME', async () => {
  for (const [file, type] of [
    ['join-qr.svg', 'image/svg+xml'], ['favicon.svg', 'image/svg+xml'], ['OFL-Barlow.txt', 'text/plain; charset=utf-8'], ['OFL-BarlowCondensed.txt', 'text/plain; charset=utf-8'],
    ['barlow-400.ttf', 'font/ttf'], ['barlow-700.ttf', 'font/ttf'], ['barlow-condensed-800.ttf', 'font/ttf'],
    ['arena-library.webp', 'image/webp'], ['tryhard.webp', 'image/webp'], ['trischli-warrior.webp', 'image/webp'],
  ]) {
    const expected = await readFile(new URL('./hub-assets/' + file, import.meta.url));
    const result = await get('/hub-assets/' + file);
    assert.equal(result.status, 200, file);
    assert.equal(result.headers['content-type'], type, file);
    assert.deepEqual(result.bytes, expected, file);
    assert.equal((await get('/hub-assets/' + file, 'HEAD')).body, '', file);
    assert.equal((await get('/hub-assets/' + file + '?x=1')).status, 404, file);
  }
  for (const path of ['/PRODUCT.md', '/DESIGN.md', '/HOMEPAGE-BRIEF.md', '/hub-assets/arena-library.webp.json', '/hub-assets/unlisted.webp']) assert.equal((await get(path)).status, 404, path);
});

test('supplied logo is served byte-identical as image/png, with no arbitrary asset access', async () => {
  const {status,headers,bytes}=await get('/hub-assets/github-logo.png');
  const png=await readFile(new URL('./hub-assets/github-logo.png',import.meta.url));
  assert.equal(status,200);assert.equal(headers['content-type'],'image/png');
  assert.equal(headers['content-length'],String(png.length));assert.deepEqual(bytes,png);
  assert.equal(headers['x-content-type-options'],'nosniff');
  assert.equal((await get('/hub-assets/logo-inspection.png')).status,404);
  assert.equal((await get('/hub-assets/github-logo.png?x=1')).status,404);
});

test('local interaction script has correct MIME and no remote runtime dependencies', async () => {
  const { status, headers, body } = await get('/hub-assets/hub.js');
  assert.equal(status, 200);
  assert.equal(headers['content-type'], 'text/javascript; charset=utf-8');
  assert.match(body, /requestAnimationFrame\(render\)/);
  assert.doesNotMatch(body, /fetch\(|XMLHttpRequest|https?:\/\/|\.style\./);
});

test('exact routes only: private source, traversal and proxy routes are blocked', async () => {
  for (const path of ['/README.md', '/server.mjs', '/server.test.mjs', '/hub-assets/hub.js?x=1', '/hub.test.mjs', '/github-metrics.mjs', '/hub-assets/github.json?url=https://example.com', '/.git/config', '/hub-assets/../server.mjs', '/%2e%2e/server.mjs', '/hub-assets%2Fhub.css', '/?x=1', '/usage', '/openclaw/']) {
    const { status } = await get(path);
    assert.equal(status, 404, path);
  }
});

test('HEAD retains headers but sends no body', async () => {
  for (const path of ['/', '/hub-assets/hub.css', '/hub-assets/hub.js', '/hub-assets/github-logo.png', '/hub-assets/github.json', '/README.md']) {
    const head = await get(path, 'HEAD');
    const result = await get(path);
    assert.equal(head.status, result.status, path);
    assert.equal(head.body, '', path);
    assert.equal(head.headers['content-type'], result.headers['content-type'], path);
  }
});

test('unsupported methods are rejected with Allow', async () => {
  for (const method of ['POST', 'PUT', 'DELETE', 'OPTIONS']) {
    const { status, headers } = await get('/', method);
    assert.equal(status, 405, method);
    assert.equal(headers.allow, 'GET, HEAD');
  }
});

test('metrics endpoint is normalized JSON, with honest unavailable state and no-store', async () => {
  const result = await get('/hub-assets/github.json');
  assert.equal(result.status, 200);
  assert.equal(result.headers['content-type'], 'application/json; charset=utf-8');
  assert.equal(result.headers['cache-control'], 'no-store');
  assert.equal(JSON.parse(result.body).commits, 42);
  const saved = metrics;
  try {
    metrics = { status: 'unavailable', commits: null, contributors: null, reason: 'rate-limited' };
    assert.equal((await get('/hub-assets/github.json')).status, 503);
    const home = await get('/');
    assert.equal(home.status, 200);
    assert.match(home.body, /GitHub rate limit/);
    assert.doesNotMatch(home.body, /<strong>0<\/strong>|<strong>42<\/strong>/);
  } finally { metrics = saved; }
});


test('security dashboard serves its reviewed interface and read-only routes', async () => {
  const html = await readFile('/home/mathis/hsg-battle-arena/security-dashboard/public/index.html');
  const result = await get('/security/');
  assert.equal(result.status,200);assert.deepEqual(result.bytes,html);
  assert.equal(result.headers['cache-control'],'no-store');
  assert.match(result.headers['content-security-policy'],/script-src 'self'/);
  assert.doesNotMatch(result.headers['content-security-policy'],/unsafe-inline|unsafe-eval|unsafe-hashes/);
  assert.equal((await get('/security')).status,308);
  assert.equal((await get('/security/styles.css')).status,200);
  assert.equal((await get('/security/app.js')).status,200);
  assert.equal((await get('/security/','HEAD')).body,'');
  assert.ok((await get('/')).body.includes('href="/security/"'));
});
test('security publication denies private siblings, traversal, queries and mutations',async()=>{
  for(const path of ['/security/index.html','/security/README.md','/security/state.json','/security/public.json','/security/runs/test','/security/../server.mjs','/security/%2e%2e/server.mjs','/security//','/security/?x=1'])assert.equal((await get(path)).status,404,path);
  for(const method of ['POST','PUT','DELETE','OPTIONS']){const result=await get('/security/api/summary',method);assert.equal(result.status,405);assert.equal(result.headers.allow,'GET, HEAD');}
});
