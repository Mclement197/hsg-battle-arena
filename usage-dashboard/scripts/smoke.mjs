import assert from 'node:assert/strict';
import { publicSnapshot } from '../src/handler.mjs';
import { readFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';

const verifySkillsRelease = process.argv.includes('--skills-release');

const origin = process.argv[2] || 'http://127.0.0.1:18891';
assert.ok(['http://127.0.0.1:18891', 'https://afp.mclement.ch'].includes(origin), 'Unrecognized test origin');
const base = origin + '/usage';
const health = await fetch(base + '/healthz');
assert.equal(health.status, 200);
const page = await fetch(base);
assert.equal(page.status, 200);
assert.doesNotMatch(await page.text(), /login-form|logout-button|type="password"/);
const pages = ['/models', '/agents', '/skills', '/activity', '/graft'];
for (const path of pages) {
  const result = await fetch(base + path);
  assert.equal(result.status, 200, 'Page route ' + path);
  assert.match(await result.text(), /id="app-shell"/, 'Dashboard shell for ' + path);
}
const script = await fetch(base + '/app.js');
assert.equal(script.status, 200);
assert.doesNotMatch(await script.text(), /api\/login|api\/logout|showLogin/);
const response = await fetch(base + '/api/usage', { credentials: 'omit' });
assert.equal(response.status, 200);
assert.equal(response.headers.get('set-cookie'), null);
assert.equal(response.headers.get('cache-control'), 'no-store');
const data = await response.json();
assert.ok(isDeepStrictEqual(data, publicSnapshot(data)), 'Public snapshot does not match the current sanitized schema (check deployed/source versions)');
assert.ok(data.daily.length > 0, 'No measured usage available');
if (verifySkillsRelease) {
  assert.equal(data.scopeMode, 'installation');
  assert.ok(data.skillCatalog?.length > 0, 'Installed skill inventory missing from anonymous API');
  assert.ok(data.catalogCoverage?.agents?.length > 0, 'Per-agent catalog coverage missing');
  assert.notEqual(data.installationDetails?.skills?.status, 'unavailable', 'Active skills observer is unavailable');
  assert.ok(data.installationDetails?.skills?.agentDaily?.some(row => row.count > 0), 'No genuine per-agent skill reads reach the public API');
  assert.equal(data.installationDetails.skills.coverage?.freshness, 'fresh', 'Skills observer heartbeat is stale');
  assert.ok(data.installationDetails.skills.coverage?.activationStartedAt, 'Actual observer activation receipt missing');
  assert.ok(data.installationDetails.skills.rows.some(row => row.count > 0), 'No genuine observed instruction reads reach the public API');
  for (const name of ['index.html', 'app.js', 'styles.css', 'favicon.svg', 'graft-refresh.js']) {
    const asset = await fetch(base + (name === 'index.html' ? '/' : '/' + name), { credentials: 'omit' });
    assert.equal(asset.status, 200, 'Static asset ' + name);
    assert.equal(await asset.text(), await readFile(new URL('../public/' + name, import.meta.url), 'utf8'), 'Deployed/source mismatch: ' + name);
  }
}
assert.doesNotMatch(JSON.stringify(data), new RegExp('agent:[a-z0-9_-]+:|/home/'), 'Private identifier or path escaped projection');
for (const path of ['/auth.json', '/sign-in.txt', '/config.json']) {
  assert.equal((await fetch(base + path)).status, 404);
}
for (const path of ['/api/login', '/api/logout']) {
  assert.equal((await fetch(base + path, { method: 'POST' })).status, 404);
}
console.log(JSON.stringify({ origin, health: health.status, page: page.status, pages: pages.length + 1, anonymous: response.status, skillsRelease: verifySkillsRelease, catalogRows: data.skillCatalog?.length ?? null, observedSkillReads: data.installationDetails?.skills?.rows?.reduce((sum, row) => sum + row.count, 0) ?? null, authEndpoints: 'removed', privateFiles: 'not served', generatedAt: data.generatedAt, sessions: data.coverage.sessions, models: data.daily.map(row => row.model), activities: data.requests.length, skills: data.skills.map(row => ({ name: row.name, count: row.count })) }));
