import test from 'node:test';
import assert from 'node:assert/strict';
import { installationDetails, publicInstallationDetails } from '../src/installation-details.mjs';
import { installationSnapshot } from '../src/installation-usage.mjs';
import { createLiveUsageSource } from '../src/live-usage.mjs';
import { publicSnapshot } from '../src/handler.mjs';

const now = Date.parse('2026-10-13T12:00:00Z');
const range = { start: '2026-10-13', end: '2026-10-13', timeZone: 'Europe/Zurich' };
const config = { scopeMode: 'installation', snapshotPath: '/private/no-write', lookbackDays: 1 };
const totals = n => ({ input:n, output:0, cacheRead:0, cacheWrite:0, totalTokens:n, totalCost:n/1000, missingCostEntries:0 });
const report = (updatedAt = now, refreshedAt = now, n = 100) => ({ startDate:range.start, endDate:range.end, updatedAt,
 cacheStatus:{status:'fresh',refreshedAt}, aggregates:{
 byModel:[{provider:'openai',model:'gpt-6.1-sol',count:5,totals:totals(n)}],
 modelDaily:[{date:range.start,provider:'openai',model:'gpt-6.1-sol',count:5,tokens:n,cost:n/1000}],
 byAgent:[{agentId:'dev-builder',totals:totals(n)}] } });
const authority = time => ({updatedAt:time,cacheStatus:{status:'fresh',refreshedAt:time},totals:totals(100),daily:[{date:range.start,...totals(100)}]});
const snapshot = time => installationSnapshot(authority(time),range,new Date(time));
const parse = async source => JSON.parse(await source.get());

test('fresh report keeps valid model and agent rows despite an old cache refresh receipt', () => {
 const old = now - 60*60*1000, s=snapshot(now), raw=installationDetails(report(now,old),s,new Date(now));
 assert.equal(raw.models.rows[0].model,'gpt-6.1-sol'); assert.equal(raw.agents.rows[0].id,'dev-builder');
 assert.equal(raw.models.refreshedAt,new Date(old).toISOString());
 const projected=publicInstallationDetails(raw,s);
 assert.equal(projected.models.status,'available'); assert.equal(projected.models.refreshedAt,new Date(old).toISOString());
});

test('old report and future detail receipts remain rejected', () => {
 const s=snapshot(now);
 assert.throws(()=>installationDetails(report(now-900001,now-900001),s,new Date(now)));
 assert.throws(()=>installationDetails(report(now,now+1),s,new Date(now)));
 assert.throws(()=>installationDetails(report(now+1,now),s,new Date(now)));
});

test('failed optional read retains usable old rollup rows as partial stale', async () => {
 let time=now, fail=false;
 const source=createLiveUsageSource(config,{clock:()=>time,rpc:async method=>{
  if(method==='usage.cost') return authority(time);
  if(fail) throw new Error('optional read failed');
  return report(time,time-60*60*1000);
 }});
 const good=await parse(source); assert.equal(good.installationDetails.models.rows.length,1);
 fail=true; time+=5000; const stale=await parse(source);
 assert.equal(stale.installationDetails.models.rows[0].model,'gpt-6.1-sol');
 assert.equal(stale.installationDetails.agents.rows[0].id,'dev-builder');
 for(const key of ['models','agents']) { assert.equal(stale.installationDetails[key].status,'partial'); assert.equal(stale.installationDetails[key].cacheStatus,'stale'); }
 source.close();
});
