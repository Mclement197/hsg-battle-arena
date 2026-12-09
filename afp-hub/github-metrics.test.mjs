import test from 'node:test';
import assert from 'node:assert/strict';
import { createGitHubMetrics, normalizeLanguages, pageCount, renderMetrics } from './github-metrics.mjs';
const API = 'https://api.github.com/repos/Mclement197/hsg-battle-arena';
const repo = { id: 1415324654, private: false, full_name: 'Mclement197/hsg-battle-arena', default_branch: 'main' };
const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers });
const last = (path, page) => '<' + API + path + '&page=' + page + '>; rel="last"';
function fixture() {
  let time = Date.parse('2026-10-20T12:00:00Z');
  let mode = 'ok';
  let calls = [];
  const get = createGitHubMetrics({ now: () => time, fetchImpl: async (url, options) => {
    calls.push(url);
    assert.equal(options.redirect, 'error');
    assert.equal(options.credentials, 'omit');
    assert.ok(options.signal instanceof AbortSignal);
    assert.ok(!('Authorization' in options.headers));
    if (mode === 'network') throw new Error('offline');
    if (mode === 'rate') return json({}, 429, { 'retry-after': '3600' });
    if (mode === 'reset') return json({}, 403, { 'x-ratelimit-reset': String((time + 7200000) / 1000), 'x-ratelimit-remaining': '0' });
    if (mode === 'private') return json({ ...repo, private: true });
    if (mode === '404') return json({}, 404);
    if (mode === '500') return json({}, 500);
    if (mode === 'forbidden') return json({}, 403);
    if (mode === 'bad-branch') return json({ ...repo, default_branch: null });
    if (mode === 'bad') return new Response('not json');
    if (mode === 'large') return new Response('x'.repeat(65537));
    if (mode === 'large-header') return json(repo, 200, { 'content-length': '65537' });
    if (url === API) return json(repo);
    if (url === API + '/languages') {
      if (mode === 'language-network') throw new Error('offline');
      if (mode === 'language-rate') return json({}, 429, { 'retry-after': '3600' });
      if (mode === 'language-404') return json({}, 404);
      if (mode === 'language-bad') return json({ JavaScript: -1 });
      if (mode === 'language-large') return new Response('x'.repeat(65537));
      if (mode === 'language-large-header') return json({}, 200, { 'content-length': '65537' });
      return json(mode === 'empty' ? {} : { JavaScript: 9, HTML: 3, Python: 2, CSS: 1 });
    }
    if (url.includes('/commits?')) {
      if (mode === 'empty') return json({ message: 'Git Repository is empty.' }, 409);
      if (mode === 'counts-failure') return json({}, 500);
      return json([{ sha: 'abc' }], 200, { link: last('/commits?per_page=1&sha=main', 347) });
    }
    assert.equal(url, API + '/contributors?per_page=1&anon=1');
    if (mode === 'empty') return new Response(null, { status: 204 });
    return json([{ login: 'someone' }], 200, { link: last('/contributors?per_page=1&anon=1', 7) });
  } });
  return { get, calls, advance: ms => { time += ms; }, setMode: value => { mode = value; } };
}

test('GitHub default-branch commits/contributors normalize and concurrent requests share cache', async () => {
  const f = fixture();
  const values = await Promise.all([f.get(), f.get(), f.get()]);
  for (const value of values) {
    assert.equal(value.status, 'fresh');
    assert.equal(value.commits, 347);
    assert.equal(value.contributors, 7);
    assert.equal(value.defaultBranch, 'main');
    assert.equal(value.fetchedAt, '2026-10-20T12:00:00.000Z');
    assert.equal(value.languages.status, 'fresh');
    assert.equal(value.languages.totalBytes, 15);
  }
  assert.equal(f.calls.length, 4);
  await f.get();
  assert.equal(f.calls.length, 4);
  f.advance(600001);
  await f.get();
  assert.equal(f.calls.length, 8);
});

test('pagination handles zero, one, many and refuses malformed or foreign last links', () => {
  const url = API + '/commits?per_page=1&sha=main';
  assert.equal(pageCount([], null, url), 0);
  assert.equal(pageCount([{}], null, url), 1);
  assert.equal(pageCount([{}], last('/commits?per_page=1&sha=main', 999), url), 999);
  assert.equal(pageCount([{}], '<https://api.github.com/repositories/1415324654/commits?per_page=1&sha=main&page=39>; rel="last"', url, 1415324654), 39);
  assert.throws(() => pageCount([{}], '<https://api.github.com/repositories/1234/commits?per_page=1&page=39>; rel="last"', url, 1415324654));
  for (const link of ['garbage', '<https://evil.test/?per_page=1&page=9>; rel="last"', last('/commits?per_page=1&sha=main', -1), last('/commits?per_page=1&sha=main', '9007199254740992'), '<' + url + '&page=2>; rel="next"']) {
    assert.throws(() => pageCount([{}], link, url), undefined, link);
  }
  assert.throws(() => pageCount({}, null, url));
  assert.throws(() => pageCount([{}, {}], null, url));
});

test('empty GitHub repositories show real zero counts', async () => {
  const f = fixture(); f.setMode('empty');
  const value = await f.get();
  assert.equal(value.status, 'fresh');
  assert.equal(value.commits, 0);
  assert.equal(value.contributors, 0);
});

test('rate limits honor retry-after/reset and suppress repeated upstream calls', async () => {
  for (const mode of ['rate', 'reset']) {
    const f = fixture(); f.setMode(mode);
    const value = await f.get();
    assert.equal(value.status, 'unavailable');
    assert.equal(value.reason, 'rate-limited');
    assert.equal(value.commits, null);
    f.advance(600001); await f.get();
    assert.equal(f.calls.length, 1);
  }
});

test('failures retain explicitly stale data for at most 24 hours; private/404 clears it', async () => {
  for (const mode of ['network', 'rate', '500', 'private', '404']) {
    const f = fixture(); await f.get(); f.advance(600001); f.setMode(mode);
    const value = await f.get();
    if (mode === 'private' || mode === '404') {
      assert.equal(value.status, 'unavailable'); assert.equal(value.commits, null);
    } else {
      assert.equal(value.status, 'stale'); assert.equal(value.commits, 347);
      assert.match(renderMetrics(value), /Stale data. Last fetched/);
    }
    f.advance(86400001);
    assert.equal((await f.get()).status, 'unavailable');
  }
});

test('malformed, oversized, offline and API failures never invent numbers', async () => {
  for (const mode of ['network', '500', 'forbidden', 'bad-branch', 'bad', 'large', 'large-header', '404', 'private']) {
    const f = fixture(); f.setMode(mode);
    const value = await f.get();
    assert.equal(value.status, 'unavailable', mode);
    assert.equal(value.commits, null, mode);
    assert.equal(value.contributors, null, mode);
    assert.doesNotMatch(renderMetrics(value), /<strong>0<\/strong>/);
  }
});

test('server-rendered text escapes upstream branch names and labels the scope', () => {
  const html = renderMetrics({ status: 'fresh', commits: 7, contributors: 2, defaultBranch: '<script>&"', fetchedAt: '2026-10-20T12:00:00.000Z' });
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /commits \(&lt;script&gt;&amp;&quot;\)/);
  assert.match(html, /including anonymous contributors/);
});

test('upstream refresh aborts within the four-second whole-refresh deadline', async () => {
  const keepAlive = setTimeout(() => {}, 5500);
  try {
    const get = createGitHubMetrics({ fetchImpl: async (_, { signal }) => new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    }) });
    const start = Date.now();
    assert.equal((await get()).status, 'unavailable');
    assert.ok(Date.now() - start < 5000);
  } finally { clearTimeout(keepAlive); }
});

function languageHTML(body) {
  return renderMetrics({ status: 'fresh', commits: 7, contributors: 2, defaultBranch: 'main', fetchedAt: '2026-10-20T12:00:00.000Z', languages: { ...normalizeLanguages(body), status: 'fresh', fetchedAt: '2026-10-20T11:59:00.000Z', reason: null } });
}

test('languages normalize exact bytes, deterministic descending ties and zero denominator', () => {
  assert.deepEqual(normalizeLanguages({ Z: 1, Python: 2, HTML: 2, JavaScript: 9, CSS: 0 }), {
    totalBytes: 14, items: [{ name: 'JavaScript', bytes: 9 }, { name: 'HTML', bytes: 2 }, { name: 'Python', bytes: 2 }, { name: 'Z', bytes: 1 }],
  });
  for (const body of [{}, { JavaScript: 0 }]) {
    assert.deepEqual(normalizeLanguages(body), { items: [], totalBytes: 0 });
    const html = languageHTML(body);
    assert.match(html, /No language data\./);
    assert.doesNotMatch(html, /repo-language-bar|repo-language-share|NaN|Infinity|0\.0%/);
  }
});

test('languages reject malformed shapes, invalid bytes, unsafe totals and unbounded labels/items', () => {
  for (const body of [null, [], 'JavaScript', 1, new Date(), { JS: -1 }, { JS: 0.5 }, { JS: '2' }, { JS: null }, { JS: true }, { JS: NaN }, { JS: Infinity }, { JS: Number.MAX_SAFE_INTEGER + 1 }, { JS: Number.MAX_SAFE_INTEGER, HTML: 1 }, { '': 1 }, { '   ': 1 }, { ['x'.repeat(129)]: 1 }, { ['x\n']: 1 }, Object.fromEntries(Array.from({ length: 101 }, (_, i) => ['Language' + i, 1]))]) {
    assert.throws(() => normalizeLanguages(body));
  }
  assert.equal(normalizeLanguages({ JS: Number.MAX_SAFE_INTEGER }).totalBytes, Number.MAX_SAFE_INTEGER);
});

test('SVG geometry uses unrounded fractions and legend is accessible, escaped and safely colored', () => {
  const malicious = '<script>"&\' onload="evil';
  const html = languageHTML({ JavaScript: 7, HTML: 3, Python: 2, CSS: 1, [malicious]: 1, constructor: 1 });
  const rects = [...html.matchAll(/<rect x="([^"]+)" y="0" width="([^"]+)" height="8" fill="([^"]+)"\/>/g)];
  assert.equal(rects.length, 6);
  assert.equal(Number(rects[0][2]), 7 / 15 * 100);
  assert.equal(Number(rects[1][1]), 7 / 15 * 100);
  assert.equal(Number(rects[1][2]), 3 / 15 * 100);
  assert.match(html, /46\.7%/);
  assert.match(html, /&lt;script&gt;&quot;&amp;&#39; onload=&quot;evil/);
  assert.doesNotMatch(html, /<script>| onload="| style=|NaN|Infinity/);
  for (const color of ['#f1e05a', '#e34c26', '#3572A5', '#663399', '#8b949e']) assert.ok(html.includes('fill="' + color + '"'));
  assert.match(html, /repo-language-bar[^>]*aria-hidden="true"/);
  assert.match(html, /repo-language-swatch[^>]*aria-hidden="true"/);
  assert.match(html, /<ul class="repo-language-list"><li>/);
  assert.match(html, /Languages<\/span><span>GitHub · code bytes/);
  assert.ok(html.indexOf('repo-counts') < html.indexOf('class="repo-languages"'));
  assert.ok(html.indexOf('class="repo-languages"') < html.indexOf('repo-updated'));
  const tiny = languageHTML({ JavaScript: 10000, Tiny: 1 });
  assert.match(tiny, /&lt;0\.1%/);
  assert.doesNotMatch(tiny, />0\.0%/);
  assert.equal(Number([...tiny.matchAll(/<rect[^>]*width="([^"]+)"/g)][1][1]), 1 / 10001 * 100);
});

test('language-only failures keep fresh counts and explicitly unavailable language data', async () => {
  for (const mode of ['language-network', 'language-rate', 'language-bad', 'language-large', 'language-large-header']) {
    const f = fixture(); f.setMode(mode);
    const value = await f.get();
    assert.equal(value.status, 'fresh', mode);
    assert.equal(value.reason, null);
    assert.equal(value.commits, 347);
    assert.equal(value.contributors, 7);
    assert.equal(value.languages.status, 'unavailable');
    assert.equal(value.languages.items, null);
    assert.equal(value.languages.fetchedAt, null);
    const html = renderMetrics(value);
    assert.match(html, /<strong>347<\/strong>/);
    assert.match(html, /repo-language-note">Language data/);
    await f.get(); assert.equal(f.calls.length, 4);
    if (mode === 'language-rate') {
      f.advance(600001);
      assert.equal((await f.get()).status, 'stale');
      assert.equal(f.calls.length, 4);
      f.advance(3000000); await f.get(); assert.equal(f.calls.length, 8);
    }
  }
});

test('language stale snapshot has its own timestamp, expires and recovers independently', async () => {
  const f = fixture();
  const initial = await f.get();
  f.advance(600001); f.setMode('language-network');
  const value = await f.get();
  assert.equal(value.status, 'fresh');
  assert.equal(value.languages.status, 'stale');
  assert.equal(value.languages.fetchedAt, initial.languages.fetchedAt);
  assert.notEqual(value.fetchedAt, value.languages.fetchedAt);
  assert.equal(value.languages.totalBytes, 15);
  assert.match(renderMetrics(value), /Stale language data\. Last fetched <time datetime="2026-10-20T12:00:00\.000Z"/);
  f.advance(86400001);
  const expired = await f.get();
  assert.equal(expired.status, 'fresh');
  assert.equal(expired.languages.status, 'unavailable');
  assert.equal(expired.languages.totalBytes, null);
  assert.equal(expired.languages.items, null);
  assert.equal(expired.languages.fetchedAt, null);
  f.advance(600001); f.setMode('ok');
  assert.equal((await f.get()).languages.status, 'fresh');
});

test('count failures do not falsify fresh language timestamps or hide successful languages', async () => {
  const f = fixture(); const initial = await f.get();
  f.advance(600001); f.setMode('counts-failure');
  const value = await f.get();
  assert.equal(value.status, 'stale');
  assert.equal(value.fetchedAt, initial.fetchedAt);
  assert.equal(value.languages.status, 'fresh');
  assert.notEqual(value.languages.fetchedAt, initial.languages.fetchedAt);
  assert.match(renderMetrics(value), /Languages fetched/);
});

test('private and missing repository, including language 404, erase both cached datasets', async () => {
  for (const mode of ['private', '404', 'language-404']) {
    const f = fixture(); await f.get(); f.advance(600001); f.setMode(mode);
    const value = await f.get();
    assert.equal(value.status, 'unavailable');
    assert.equal(value.reason, 'not-found');
    assert.equal(value.commits, null);
    assert.equal(value.languages.status, 'unavailable');
    assert.equal(value.languages.items, null);
    assert.equal(value.languages.fetchedAt, null);
    assert.doesNotMatch(renderMetrics(value), /repo-language-bar|repo-language-share/);
    f.advance(600001); f.setMode('network');
    const later = await f.get();
    assert.equal(later.commits, null);
    assert.equal(later.languages.items, null);
  }
});

test('language cache is not mutable through the public normalized snapshot', async () => {
  const f = fixture(); const value = await f.get();
  value.languages.items[0].bytes = -1;
  value.languages.items.push({ name: 'Fake', bytes: 99 });
  const later = await f.get();
  assert.equal(later.languages.items[0].bytes, 9);
  assert.equal(later.languages.items.length, 4);
});

test('empty language response is successful no-data, never a fabricated percentage', async () => {
  const f = fixture(); f.setMode('empty');
  const value = await f.get();
  assert.equal(value.languages.status, 'fresh');
  assert.equal(value.languages.totalBytes, 0);
  assert.deepEqual(value.languages.items, []);
  assert.match(renderMetrics(value), /No language data\./);
});

test('language fetch shares the original whole-refresh signal/deadline and coalesces callers', async () => {
  const keepAlive = setTimeout(() => {}, 5500);
  let signal;
  let calls = 0;
  try {
    const get = createGitHubMetrics({ fetchImpl: async (url, options) => {
      calls++;
      if (!signal) signal = options.signal;
      assert.equal(options.signal, signal);
      if (url === API) return json(repo);
      if (url === API + '/languages') return new Promise((resolve, reject) => {
        options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true });
      });
      return json([{}]);
    } });
    const start = Date.now();
    const values = await Promise.all([get(), get(), get()]);
    assert.ok(Date.now() - start < 5000);
    assert.equal(calls, 4);
    for (const value of values) {
      assert.equal(value.status, 'fresh');
      assert.equal(value.commits, 1);
      assert.equal(value.languages.status, 'unavailable');
    }
  } finally { clearTimeout(keepAlive); }
});


test('both cached datasets expire strictly after 24 hours even during backoff', async () => {
  const f = fixture(); await f.get();
  f.advance(86400000); f.setMode('network');
  const boundary = await f.get();
  assert.equal(boundary.status, 'stale');
  assert.equal(boundary.languages.status, 'stale');
  const calls = f.calls.length;
  f.advance(1);
  const expired = await f.get();
  assert.equal(expired.status, 'unavailable');
  assert.equal(expired.languages.status, 'unavailable');
  assert.equal(expired.languages.items, null);
  assert.equal(f.calls.length, calls);
});

test('prototype-like language names remain inert unknown-color labels', () => {
  const html = languageHTML(JSON.parse('{"__proto__":2,"toString":1}'));
  assert.match(html, /repo-language-name">__proto__<\/span>/);
  assert.match(html, /repo-language-name">toString<\/span>/);
  assert.equal([...html.matchAll(/fill="#8b949e"/g)].length, 4);
  assert.doesNotMatch(html, /\[object Object\]|undefined/);
});
