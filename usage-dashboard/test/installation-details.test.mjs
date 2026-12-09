import test from 'node:test';
import assert from 'node:assert/strict';
import { INSTALLATION_AGENTS, installationDetails, installationDetailParams, publicInstallationDetails } from '../src/installation-details.mjs';
import { installationSnapshot } from '../src/installation-usage.mjs';
import { publicSnapshot, handle } from '../src/handler.mjs';
import { collectSnapshot } from '../src/collect.mjs';
import { createLiveUsageSource, createSharedGatewayReader, USAGE_TIMEOUT_MS } from '../src/live-usage.mjs';
const at = Date.parse('2026-10-13T12:00:00Z'), range = { start: '2026-10-13', end: '2026-10-13', timeZone: 'Europe/Zurich' };
const config = { scopeMode: 'installation', snapshotPath: '/private/not-written', lookbackDays: 1 };
const totals = n => ({ input: n, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: n, totalCost: n / 1000, missingCostEntries: 0 });
const authority = (time = at, n = 100) => ({ updatedAt: time, cacheStatus: { status: 'fresh', refreshedAt: time }, totals: totals(n), daily: [{ date: range.start, ...totals(n) }] });
const report = (time = at, n = 100) => ({ startDate: range.start, endDate: range.end, updatedAt: time,
  cacheStatus: { status: 'fresh', refreshedAt: time }, aggregates: {
    byModel: [{ provider: 'openai', model: 'gpt-6.1-sol', count: 5, totals: totals(n) }],
    modelDaily: [{ date: range.start, provider: 'openai', model: 'gpt-6.1-sol', count: 5, tokens: n, cost: n / 1000 }],
    byAgent: [{ agentId: 'dev-builder', totals: totals(n) }]
  } });
const snapshot = (time = at, n = 100) => installationSnapshot(authority(time, n), range, new Date(time));
const parse = async s => JSON.parse(await s.get());
const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };

test('anonymous agent attribution retains all nine reviewed agents and rejects unknown or duplicate public rows', async () => {
  assert.equal(INSTALLATION_AGENTS.length,9);
  const r=report(at,90), s=snapshot(at,90);
  r.aggregates.byAgent=INSTALLATION_AGENTS.map(agentId=>({agentId,name:'PRIVATE',totals:totals(10)}));
  r.aggregates.byAgent.push({agentId:'PRIVATE-AGENT',totals:totals(5)});
  s.installationDetails=installationDetails(r,s,new Date(at));
  assert.equal(s.installationDetails.agents.rows.length,9);
  const response=await handle(new Request('https://afp.mclement.ch/usage/api/usage'),{USAGE:{get:async()=>JSON.stringify(s)}});
  assert.equal(response.status,200);
  const p=await response.json(), agents=p.installationDetails.agents;
  assert.equal(agents.status,'available');
  assert.deepEqual(agents.rows.map(row=>row.id).sort(),[...INSTALLATION_AGENTS].sort());
  assert.equal(agents.coverage.attributedTokens,90);assert.equal(p.daily[0].totalTokens,90);
  assert.doesNotMatch(JSON.stringify(p),/PRIVATE/);
  for(const row of [{...agents.rows[0],id:'PRIVATE-AGENT'},agents.rows[0]]) {
    const bad=structuredClone(s);bad.installationDetails.agents.rows.push(row);
    const rejected=publicSnapshot(bad);
    assert.equal(rejected.installationDetails.agents.status,'unavailable');
    assert.equal(rejected.daily[0].totalTokens,90);assert.doesNotMatch(JSON.stringify(rejected),/PRIVATE/);
  }
});

test('supported all-instance aggregates retain historical model attribution, daily counts and range agent totals without reading any private metadata', () => {
  const r = report();
  for (const k of ['sessions', 'creatorOptions', 'totals']) Object.defineProperty(r, k, { get() { assert.fail('Do not inspect ' + k); } });
  for (const k of ['byCreator', 'byChannel', 'tools']) Object.defineProperty(r.aggregates, k, { get() { assert.fail('Do not inspect ' + k); } });
  const s = snapshot(); s.installationDetails = installationDetails(r, s, new Date(at));
  const d = publicSnapshot(s).installationDetails;
  assert.equal(d.models.rows[0].model, 'gpt-6.1-sol'); assert.equal(d.models.daily[0].recordedUsageMessages, 5);
  assert.equal(d.models.coverage.reconciliation, 'matched'); assert.equal(d.models.coverage.costReconciliation, 'matched');
  assert.equal(d.agents.rows[0].totalTokens, 100); assert.equal(d.agents.rows[0].recordedUsageMessages, null); assert.equal(d.agents.daily, null);
  assert.equal(d.requests.metric, 'recorded_usage_messages'); assert.equal(d.requests.count, 5);
  assert.equal(d.skills.status, 'unavailable'); assert.equal(d.skills.reason, 'no_installation_skill_instrumentation');
  assert.equal(installationDetailParams(range).limit, 1); assert.equal(installationDetailParams(range).groupBy, 'instance');
});

test('unknown private agent/model identifiers are excluded, with an explicit unattributed token/cost remainder', () => {
  const r = report(at, 60), s = snapshot();
  r.aggregates.byModel.push({ provider: 'SECRET', model: 'PRIVATE', count: 2, totals: totals(40) });
  r.aggregates.modelDaily.push({ date: range.start, provider: 'SECRET', model: 'PRIVATE', count: 2, tokens: 40, cost: .04 });
  r.aggregates.byAgent.push({ agentId: 'PRIVATE', totals: totals(40) });
  const d = installationDetails(r, s, new Date(at));
  assert.doesNotMatch(JSON.stringify(d), /SECRET|PRIVATE/); assert.equal(d.models.status, 'partial');
  assert.equal(d.models.coverage.unattributedTokens, 40); assert.ok(Math.abs(d.models.coverage.unattributedCostUsd - .04) < 1e-9);
  assert.equal(d.agents.coverage.unattributedTokens, 40); assert.equal(d.requests.count, 7);
});

test('source ahead never yields negative remainder, never scales detail counters or replaces authority', () => {
  const s = snapshot(); s.installationDetails = installationDetails(report(at, 110), s, new Date(at));
  const p = publicSnapshot(s);
  assert.equal(p.daily[0].totalTokens, 100); assert.equal(p.installationDetails.models.rows[0].totalTokens, 110);
  assert.equal(p.installationDetails.models.coverage.unattributedTokens, null);
  assert.equal(p.installationDetails.models.coverage.reconciliation, 'source_ahead');
  assert.equal(p.installationDetails.models.coverage.unattributedCostUsd, null);
});

test('bad model daily partition or duplicate contributions fail only that dimension', () => {
  for (const modify of [r => r.aggregates.modelDaily[0].tokens++, r => r.aggregates.byModel.push(r.aggregates.byModel[0]), r => r.aggregates.modelDaily[0].count++, r => r.aggregates.modelDaily[0].cost++]) {
    const r = report(); modify(r); const d = installationDetails(r, snapshot(), new Date(at));
    assert.equal(d.models.status, 'unavailable'); assert.equal(d.agents.status, 'available');
  }
  const r = report(); r.aggregates.byAgent[0].totals.input = -1;
  const d = installationDetails(r, snapshot(), new Date(at)); assert.equal(d.agents.status, 'unavailable'); assert.equal(d.models.status, 'available');
});

test('unknown price and incomplete token splits remain unknown rather than zero', () => {
  const r = report(); r.aggregates.byModel[0].totals.missingCostEntries = 1; r.aggregates.byModel[0].totals.input = 0;
  const d = installationDetails(r, snapshot(), new Date(at));
  assert.equal(d.models.rows[0].costUsd, null); assert.equal(d.models.daily[0].costUsd, null);
  assert.equal(d.models.rows[0].input, null); assert.equal(d.models.rows[0].totalTokens, 100);
  assert.equal(d.models.coverage.costReconciliation, 'unknown');
});

test('partial model and agent estimates retain known totals and model daily subtotals', () => {
  const r=report();
  for (const row of [...r.aggregates.byModel,...r.aggregates.byAgent]) row.totals.missingCostEntries=13;
  const s=snapshot(); s.installationDetails=installationDetails(r,s,new Date(at));
  for (const d of [s.installationDetails,publicSnapshot(s).installationDetails]) {
    for (const key of ['models','agents']) {
      assert.equal(d[key].rows[0].knownCostUsd,.1); assert.equal(d[key].rows[0].missingCostEntries,13);
      assert.equal(d[key].rows[0].costUsd,null);
    }
    assert.equal(d.models.daily[0].knownCostUsd,.1); assert.equal(d.models.daily[0].costUsd,null);
    assert.equal(Object.hasOwn(d.models.daily[0],'missingCostEntries'),false);
  }
});

test('public HTTP optional projection strips all identity/title extensions and keeps good dimensions', async () => {
  const s = snapshot(); s.installationDetails = installationDetails(report(), s, new Date(at));
  const d = s.installationDetails; d.sessionRefs = ['PRIVATE']; d.models.rows[0].prompt = 'PRIVATE'; d.models.daily[0].title = 'SECRET';
  d.agents.rows[0].name = 'PRIVATE'; d.agents.rows[0].task = 'SECRET'; d.skills.rows.push({ name: 'PRIVATE' });
  d.models.coverage.attributedTokens = 999; d.models.coverage.private = 'SECRET';
  const response = await handle(new Request('https://afp.mclement.ch/usage/api/usage'), { USAGE: { get: async () => JSON.stringify(s) } });
  assert.equal(response.status, 200); const p = await response.json(); assert.doesNotMatch(JSON.stringify(p), /PRIVATE|SECRET/);
  assert.equal(p.installationDetails.models.coverage.attributedTokens, 100); assert.equal(p.installationDetails.agents.rows[0].name, 'dev-builder');
  const badCount = structuredClone(s); badCount.installationDetails.requests.count++;
  assert.equal(publicSnapshot(badCount).installationDetails.requests.status, 'unavailable');
  const duplicate = structuredClone(s); duplicate.installationDetails.models.rows.push(duplicate.installationDetails.models.rows[0]);
  assert.equal(publicSnapshot(duplicate).installationDetails.models.status, 'unavailable');
  const badDaily = structuredClone(s); badDaily.installationDetails.models.daily[0].totalTokens++;
  assert.equal(publicSnapshot(badDaily).installationDetails.models.status, 'unavailable');
  d.models.rows[0].model = 'PRIVATE';
  const limited = publicSnapshot(s); assert.equal(limited.installationDetails.models.status, 'unavailable'); assert.equal(limited.installationDetails.agents.status, 'available');
});

test('future, stale and foreign-range detail receipts fail independently of authoritative totals', () => {
  for (const mutate of [r => r.updatedAt++, r => r.cacheStatus.refreshedAt++, r => r.updatedAt -= 900001, r => r.startDate = '2026-10-12']) {
    const r = report(); mutate(r); assert.throws(() => installationDetails(r, snapshot(), new Date(at)));
  }
  const s = snapshot(); s.installationDetails = installationDetails(report(), s, new Date(at)); s.installationDetails.range.start = '2026-10-12';
  assert.equal(publicSnapshot(s).installationDetails.models.status, 'unavailable'); assert.equal(publicSnapshot(s).daily[0].totalTokens, 100);
  const stale = snapshot(at + 900001); const d = installationDetails(report(), snapshot(), new Date(at));
  assert.equal(publicInstallationDetails(d, stale).agents.status, 'unavailable');
});

test('collector persists only aggregate details, and optional denial never triggers identity/auth fallback', async () => {
  const calls = [];
  const s = await collectSnapshot(config, { now: new Date(at), rpc: async (method, params) => {
    calls.push(method); if (method === 'usage.cost') return authority(); if (method === 'agents.list') return {agents:[]}; assert.deepEqual(params, installationDetailParams(range)); return report();
  } });
  assert.deepEqual(calls, ['usage.cost', 'sessions.usage', 'agents.list']); assert.equal(s.installationDetails.models.rows.length, 1);
  const denied = await collectSnapshot(config, { now: new Date(at), rpc: async method => { if (method === 'usage.cost') return authority(); throw new Error('FORBIDDEN PRIVATE'); } });
  assert.equal(denied.daily[0].totalTokens, 100); assert.equal(denied.installationDetails.models.status, 'unavailable');
});

test('live detail sampling is coalesced, revision ignores receipt clocks and both sources use one child slot', async () => {
  let time = at, count = 100, active = 0, peak = 0, calls = [];
  const reader = createSharedGatewayReader(async method => {
    active++; peak = Math.max(peak, active); calls.push(method); await Promise.resolve(); active--;
    return method === 'usage.cost' ? authority(time, count) : report(time, count);
  });
  await assert.rejects(reader('sessions.usage', { key: 'PRIVATE', limit: 1 }), /Aggregate reporting only/);
  const source = createLiveUsageSource(config, { clock: () => time, rpc: reader });
  const first = await Promise.all(Array.from({ length: 100 }, () => parse(source)));
  assert.deepEqual(calls, ['usage.cost', 'sessions.usage']); assert.equal(peak, 1); assert.equal(first[0].installationDetails.requests.count, 5);
  time += 5000; const unchanged = await parse(source);
  assert.equal(unchanged.live.revision, first[0].live.revision); assert.notEqual(unchanged.installationDetails.models.sampledAt, first[0].installationDetails.models.sampledAt);
  count = 120; time += 5000; const changed = await parse(source); assert.notEqual(changed.live.revision, unchanged.live.revision);
  source.close(); await reader.close();
});

test('optional denial preserves previous detail clocks and counters while new totals keep their five second cadence', async () => {
  let time = at, denied = false, detailCalls = 0;
  const source = createLiveUsageSource(config, { clock: () => time, rpc: async method => {
    if (method === 'usage.cost') return authority(time, denied ? 120 : 100);
    detailCalls++; if (denied) throw new Error('FORBIDDEN PRIVATE'); return report(time);
  } });
  const good = await parse(source); denied = true; time += 5000; const bad = await parse(source);
  assert.equal(bad.live.status, 'ok'); assert.equal(bad.daily[0].totalTokens, 120);
  assert.equal(bad.installationDetails.models.rows[0].totalTokens, 100); assert.equal(bad.installationDetails.models.cacheStatus, 'stale');
  assert.equal(bad.installationDetails.models.sampledAt, good.installationDetails.models.sampledAt);
  assert.equal(bad.installationDetails.models.coverage.unattributedTokens, 20);
  time += 5000; await parse(source); assert.equal(detailCalls, 2);
  time += 5000; await parse(source); assert.equal(detailCalls, 3); source.close();
});

test('timed out optional read never hides accepted totals or frees a physical reader prematurely', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); let time = at, calls = 0, release, signal;
  const source = createLiveUsageSource(config, { clock: () => time, rpc: async (method, _, options) => {
    calls++; if (method === 'usage.cost') return authority(time);
    signal = options.signal; return await new Promise(resolve => { release = resolve; });
  } });
  const work = parse(source); await flush(); assert.equal(calls, 2); t.mock.timers.tick(USAGE_TIMEOUT_MS); await flush();
  const p = await work; assert.equal(p.daily[0].totalTokens, 100); assert.equal(p.live.status, 'ok'); assert.equal(signal.aborted, true);
  time += 120000; await parse(source); assert.equal(calls, 2);
  release(report(time, 999)); await flush(); source.close(); assert.equal((await parse(source)).daily[0].totalTokens, 100);
});


test('valid -> malformed dimension -> recovery keeps failed counters and original clocks with bounded backoff', async () => {
  for (const [modify, failed] of [
    [r => r.aggregates.modelDaily[0].cost++, ['models']],
    [r => r.aggregates.byAgent[0].totals.input = -1, ['agents']],
    [r => r.aggregates.modelDaily[0].count++, ['models', 'requests']]
  ]) {
    let time = at, bad = false, n = 100, detailCalls = 0;
    const source = createLiveUsageSource(config, { clock: () => time, rpc: async method => {
      if (method === 'usage.cost') return authority(time, n);
      detailCalls++; const r = report(time, n); if (bad) modify(r); return r;
    } });
    const good = await parse(source); time += 5000; n = 120; bad = true;
    const malformed = await parse(source);
    assert.equal(malformed.live.status, 'ok'); assert.equal(malformed.daily[0].totalTokens, 120);
    for (const key of ['models', 'agents', 'requests']) {
      const d = malformed.installationDetails[key];
      if (failed.includes(key)) {
        assert.equal(d.status, 'partial'); assert.equal(d.cacheStatus, 'stale');
        for (const clock of ['sampledAt', 'reportUpdatedAt', 'refreshedAt']) assert.equal(d[clock], good.installationDetails[key][clock]);
        if (key !== 'requests') assert.equal(d.rows[0].totalTokens, 100);
        else assert.deepEqual(d.daily, good.installationDetails.requests.daily);
      } else {
        assert.equal(d.cacheStatus, 'fresh'); assert.equal(d.sampledAt, new Date(time).toISOString());
        if (key !== 'requests') assert.equal(d.rows[0].totalTokens, 120);
      }
    }
    bad = false; time += 5000; await parse(source); assert.equal(detailCalls, 2);
    time += 5000; const recovered = await parse(source); assert.equal(detailCalls, 3);
    for (const key of ['models', 'agents', 'requests']) {
      assert.equal(recovered.installationDetails[key].cacheStatus, 'fresh');
      assert.equal(recovered.installationDetails[key].sampledAt, new Date(time).toISOString());
    }
    time += 5000; await parse(source); assert.equal(detailCalls, 4); source.close();
  }
});

test('cached projection bounds future clocks and validates report age independently of last rollup change', () => {
  const baseline = snapshot(); baseline.installationDetails = installationDetails(report(), baseline, new Date(at));
  for (const dimension of ['models', 'agents', 'requests']) {
    for (const mutate of [
      d => { d.sampledAt = d.reportUpdatedAt = d.refreshedAt = '2099-01-01T00:00:00.000Z'; },
      d => { d.sampledAt = new Date(at + 4001).toISOString(); },
      d => { d.reportUpdatedAt = new Date(at - 900001).toISOString(); },
      d => { d.reportUpdatedAt = new Date(at + 1).toISOString(); },
      d => { d.refreshedAt = new Date(at + 1).toISOString(); }
    ]) {
      const s = structuredClone(baseline); mutate(s.installationDetails[dimension]);
      // A forged live receipt must not lift the independent authoritative observation.
      s.live = { sampledAt: '2099-01-01T00:00:00.000Z' };
      const p = publicSnapshot(s);
      assert.equal(p.installationDetails[dimension].status, 'unavailable'); assert.equal(p.daily[0].totalTokens, 100);
      const other = dimension === 'agents' ? 'models' : 'agents';
      assert.equal(p.installationDetails[other].status, 'available');
    }
  }
  for (const delta of [1, 3999, 4000]) {
    const s = structuredClone(baseline);
    for (const dimension of ['models', 'agents', 'requests']) {
      const d = s.installationDetails[dimension]; d.sampledAt = d.reportUpdatedAt = d.refreshedAt = new Date(at + delta).toISOString();
    }
    assert.equal(publicSnapshot(s).installationDetails.models.status, 'available');
  }
});

test('future optional backup clocks cannot replace good dimensions; newer authority still refreshes', async () => {
  let time = at, denied = false, body = null;
  const source = createLiveUsageSource(config, { clock: () => time, readSeed: async () => body, rpc: async method => {
    if (denied) throw new Error('Unavailable'); return method === 'usage.cost' ? authority(time) : report(time);
  } });
  const good = await parse(source); time += 60000; denied = true;
  const backup = snapshot(time, 120); backup.installationDetails = structuredClone(good.installationDetails);
  for (const key of ['models', 'agents', 'requests']) {
    const d = backup.installationDetails[key]; d.sampledAt = d.reportUpdatedAt = d.refreshedAt = '2099-01-01T00:00:00.000Z';
    if (key !== 'requests') d.rows[0].totalTokens = 999;
  }
  body = JSON.stringify(backup);
  await parse(source); const p = await parse(source); // degraded backup demand adopts the newer authority.
  assert.equal(p.daily[0].totalTokens, 120);
  for (const key of ['models', 'agents', 'requests']) {
    assert.equal(p.installationDetails[key].status, 'partial'); assert.equal(p.installationDetails[key].cacheStatus, 'stale');
    assert.equal(p.installationDetails[key].sampledAt, good.installationDetails[key].sampledAt);
    if (key !== 'requests') assert.equal(p.installationDetails[key].rows[0].totalTokens, 100);
  }
  source.close();
});

test('cached daily price is forced unknown when its model range price is unknown', () => {
  const s = snapshot(); s.installationDetails = installationDetails(report(), s, new Date(at));
  // Legacy snapshots have neither extension; retain their range-level null semantics.
  delete s.installationDetails.models.rows[0].knownCostUsd;
  delete s.installationDetails.models.rows[0].missingCostEntries;
  delete s.installationDetails.models.daily[0].knownCostUsd;
  s.installationDetails.models.rows[0].costUsd = null;
  s.installationDetails.models.daily[0].costUsd = 123;
  const p = publicSnapshot(s);
  assert.equal(p.installationDetails.models.rows[0].costUsd, null);
  assert.equal(p.installationDetails.models.daily[0].costUsd, null);
  assert.equal(p.installationDetails.models.coverage.costReconciliation, 'unknown');
  assert.equal(p.daily[0].totalTokens, 100);
});

test('cached inconsistent component buckets become unknown while authoritative row totals survive', () => {
  for (const dimension of ['models', 'agents']) {
    for (const corrupt of [r => r.input = 999, r => r.cacheRead = null, r => r.output = 1]) {
      const s = snapshot(); s.installationDetails = installationDetails(report(), s, new Date(at));
      corrupt(s.installationDetails[dimension].rows[0]); const p = publicSnapshot(s);
      const row = p.installationDetails[dimension].rows[0];
      assert.equal(row.totalTokens, 100);
      for (const key of ['input', 'output', 'cacheRead', 'cacheWrite']) assert.equal(row[key], null);
      assert.equal(p.daily[0].totalTokens, 100);
    }
  }
});
