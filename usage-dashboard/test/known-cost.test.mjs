import test from 'node:test';
import assert from 'node:assert/strict';
import { installationSnapshot } from '../src/installation-usage.mjs';
import { installationDetails } from '../src/installation-details.mjs';
import { publicSnapshot, validateSnapshot, handle } from '../src/handler.mjs';
import { createLiveUsageSource } from '../src/live-usage.mjs';

// Synthetic aggregate fixtures only: never production observations.
const at = Date.parse('2026-12-07T12:00:00Z');
const range = { start: '2026-12-06', end: '2026-12-07', timeZone: 'Europe/Zurich' };
const config = { scopeMode: 'installation', snapshotPath: '/private/not-written', lookbackDays: 2 };
const totals = (cost = 665.22450289, missing = 13) => ({ input: 20, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 20, totalCost: cost, missingCostEntries: missing });
const authority = (cost, missing, time = at) => ({ updatedAt: time, cacheStatus: { status: 'fresh', refreshedAt: time }, totals: totals(cost, missing), daily: [{ date: range.end, ...totals(cost, missing) }] });
const report = (cost, missing, time = at) => ({ startDate: range.start, endDate: range.end, updatedAt: time, cacheStatus: { status: 'fresh', refreshedAt: time }, aggregates: {
  byModel: [{ provider: 'openai', model: 'gpt-6.1-sol', count: 2, totals: totals(cost, missing) }],
  modelDaily: [{ date: range.start, provider: 'openai', model: 'gpt-6.1-sol', tokens: 10, count: 1, cost: 0 },
    { date: range.end, provider: 'openai', model: 'gpt-6.1-sol', tokens: 10, count: 1, cost: cost ?? 665.22450289 }],
  byAgent: [{ agentId: 'main', totals: totals(cost, missing) }]
} });
const snapshot = (cost, missing, time = at) => {
  const s = installationSnapshot(authority(cost, missing, time), range, new Date(time));
  s.installationDetails = installationDetails(report(cost, missing, time), s, new Date(time));
  return s;
};
const legacy = s => {
  for (const r of [...s.daily, ...s.installationDetails.models.rows, ...s.installationDetails.models.daily, ...s.installationDetails.agents.rows]) {
    delete r.knownCostUsd; delete r.missingCostEntries;
  }
  return s;
};

test('exact partial subtotal, priced zero, no-known positive-gap zero and complete costs roundtrip over anonymous HTTP', async () => {
  for (const [cost, missing] of [[665.22450289,13],[0,0],[0,13],[.3,0]]) {
    const s = snapshot(cost, missing);
    const response = await handle(new Request('https://afp.mclement.ch/usage/api/usage'), { USAGE: { get: async () => JSON.stringify(s) } });
    assert.equal(response.status,200);
    const p = await response.json();
    for (const row of [p.daily[0],p.installationDetails.models.rows[0],p.installationDetails.agents.rows[0]]) {
      assert.equal(row.knownCostUsd,cost); assert.equal(row.missingCostEntries,missing);
      assert.equal(row.costUsd,missing ? null : cost);
    }
    assert.deepEqual(p.installationDetails.models.daily.map(r=>r.knownCostUsd),[0,cost]);
    assert.ok(p.installationDetails.models.daily.every(r=>r.costUsd === (missing ? null : r.knownCostUsd)));
    assert.ok(p.installationDetails.models.daily.every(r=>!Object.hasOwn(r,'missingCostEntries')));
    assert.deepEqual(publicSnapshot(JSON.parse(JSON.stringify(p))),p);
  }
});

test('old snapshots retain unknown costs without invented known subtotal or gap counts', () => {
  for (const missing of [0,13]) {
    const p = publicSnapshot(legacy(snapshot(.3,missing)));
    for (const r of [...p.daily,...p.installationDetails.models.rows,...p.installationDetails.models.daily,...p.installationDetails.agents.rows]) {
      assert.equal(Object.hasOwn(r,'knownCostUsd'),false); assert.equal(Object.hasOwn(r,'missingCostEntries'),false);
    }
    assert.equal(p.daily[0].costUsd,missing ? null : .3);
    assert.deepEqual(publicSnapshot(p),p);
  }
});

const invalid = [
  r=>r.knownCostUsd=-1, r=>r.knownCostUsd=NaN, r=>r.knownCostUsd=Infinity, r=>r.knownCostUsd=null,
  r=>r.knownCostUsd='1', r=>r.knownCostUsd=undefined, r=>delete r.knownCostUsd,
  r=>r.missingCostEntries=-1, r=>r.missingCostEntries=NaN, r=>r.missingCostEntries=Infinity,
  r=>r.missingCostEntries=.5, r=>r.missingCostEntries=Number.MAX_SAFE_INTEGER+1,
  r=>r.missingCostEntries=null, r=>r.missingCostEntries='13', r=>delete r.missingCostEntries,
  r=>r.missingCostEntries=0, r=>r.costUsd=r.knownCostUsd, r=>r.costUsd=0
];
test('invalid or half-present authority extensions fail closed, never silently becoming free', () => {
  for (const mutate of invalid) {
    const s=snapshot(); mutate(s.daily[0]);
    assert.equal(validateSnapshot(s),false); assert.throws(()=>publicSnapshot(s));
  }
  const s=snapshot(.3,0); s.daily[0].knownCostUsd=.2; assert.throws(()=>publicSnapshot(s));
});

test('invalid optional extension rejects only its dimension and strips unrelated private extensions', () => {
  for (const dimension of ['models','agents']) {
    for (const mutate of invalid) {
      const s=snapshot(); mutate(s.installationDetails[dimension].rows[0]);
      const p=publicSnapshot(s);
      assert.equal(p.installationDetails[dimension].status,'unavailable');
      assert.equal(p.installationDetails[dimension==='models'?'agents':'models'].status,'partial');
      assert.equal(p.daily[0].knownCostUsd,665.22450289);
    }
  }
  const s=snapshot();
  for(const row of [s.daily[0],s.installationDetails.models.rows[0],s.installationDetails.agents.rows[0],s.installationDetails.models.daily[0]]) row.invoice='PRIVATE';
  s.installationDetails.models.daily[0].missingCostEntries=999;
  const p=publicSnapshot(s); assert.doesNotMatch(JSON.stringify(p),/PRIVATE|invoice/);
  assert.equal(Object.hasOwn(p.installationDetails.models.daily[0],'missingCostEntries'),false);
});

test('partial daily subtotal partitions are validated even though strict costUsd is null', () => {
  for (const mutate of [
    s=>s.installationDetails.models.daily[1].knownCostUsd++,
    s=>s.installationDetails.models.daily[1].costUsd=999,
    s=>delete s.installationDetails.models.daily[1].knownCostUsd,
    s=>s.installationDetails.models.daily[1].knownCostUsd=NaN,
    s=>s.installationDetails.models.daily[1].knownCostUsd=-1,
    s=>s.installationDetails.models.daily[1].knownCostUsd=Infinity,
    s=>{ delete s.installationDetails.models.rows[0].knownCostUsd; delete s.installationDetails.models.rows[0].missingCostEntries; }
  ]) {
    const s=snapshot(); mutate(s); const p=publicSnapshot(s);
    assert.equal(p.installationDetails.models.status,'unavailable'); assert.equal(p.installationDetails.agents.status,'partial');
  }
  const s=snapshot(.3,0); s.installationDetails.models.daily[1].costUsd=.2;
  assert.equal(publicSnapshot(s).installationDetails.models.status,'unavailable');
  const r=report(); r.aggregates.modelDaily[1].cost++;
  const d=installationDetails(r,snapshot(),new Date(at));
  assert.equal(d.models.status,'unavailable'); assert.equal(d.agents.status,'partial');
});

test('source costs and gap counts reject invalid numeric values before projection', () => {
  for (const value of [NaN,Infinity,-1,'1',null,undefined]) {
    const r=authority(); r.daily[0].totalCost=value; assert.throws(()=>installationSnapshot(r,range,new Date(at)));
    const d=report(); d.aggregates.byModel[0].totals.totalCost=value; d.aggregates.byAgent[0].totals.totalCost=value;
    const p=installationDetails(d,snapshot(),new Date(at)); assert.equal(p.models.status,'unavailable'); assert.equal(p.agents.status,'unavailable');
  }
  for (const value of [NaN,Infinity,-1,.5,Number.MAX_SAFE_INTEGER+1,null,undefined]) {
    const r=authority(); r.totals.missingCostEntries=value; assert.throws(()=>installationSnapshot(r,range,new Date(at)));
    const d=report(); d.aggregates.byModel[0].totals.missingCostEntries=value;
    assert.equal(installationDetails(d,snapshot(),new Date(at)).models.status,'unavailable');
  }
});

test('live cache, retained detail, accounting revisions and newer backup adoption preserve estimates', async () => {
  let time=at, cost=665.22450289, missing=13, denied=false, backup=null;
  const source=createLiveUsageSource(config,{ clock:()=>time, readSeed:async()=>backup, rpc:async method=>{
    if(method==='usage.cost') return authority(cost,missing,time);
    if(denied) throw new Error('optional unavailable'); return report(cost,missing,time);
  }});
  const read=async()=>JSON.parse(await source.get());
  try {
    const first=await read(); assert.equal(first.daily[0].knownCostUsd,cost);
    time+=5000; const same=await read(); assert.equal(same.live.revision,first.live.revision);
    cost++; time+=5000; const changed=await read(); assert.notEqual(changed.live.revision,same.live.revision);
    missing++; time+=5000; const gapChanged=await read(); assert.notEqual(gapChanged.live.revision,changed.live.revision);
    denied=true; time+=5000; cost++; const retained=await read();
    assert.equal(retained.installationDetails.models.rows[0].knownCostUsd,changed.daily[0].knownCostUsd);
    assert.equal(retained.installationDetails.models.rows[0].missingCostEntries,missing);
    assert.equal(retained.installationDetails.models.rows[0].costUsd,null);
    assert.equal(retained.installationDetails.models.sampledAt,gapChanged.installationDetails.models.sampledAt);
  } finally { source.close(); }
  backup=JSON.stringify(snapshot());
  const cold=createLiveUsageSource(config,{clock:()=>time,readSeed:async()=>backup,rpc:async()=>{throw new Error('unavailable');}});
  try {
    const seed=JSON.parse(await cold.get()); assert.equal(seed.daily[0].knownCostUsd,665.22450289);
    assert.equal(seed.installationDetails.models.daily[1].knownCostUsd,665.22450289);
    time+=60000; backup=JSON.stringify(snapshot(700,14,time));
    await cold.get(); const newer=JSON.parse(await cold.get());
    assert.equal(newer.daily[0].knownCostUsd,700); assert.equal(newer.daily[0].costUsd,null);
    assert.equal(newer.installationDetails.agents.rows[0].missingCostEntries,14);
    assert.notEqual(newer.live.revision,seed.live.revision);
  } finally { cold.close(); }
});
