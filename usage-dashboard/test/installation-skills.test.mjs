import test from 'node:test';
import assert from 'node:assert/strict';
import { createObserver, parseInstallationPolicy, privateIO } from '../plugin/observer.mjs';
import { readInstallationSkills, publicInstallationSkills } from '../src/installation-skills.mjs';
import { installationSnapshot, collectInstallation } from '../src/installation-usage.mjs';
import { publicSnapshot } from '../src/handler.mjs';
import { createLiveUsageSource, USAGE_TIMEOUT_MS } from '../src/live-usage.mjs';
import { validateConfig } from '../src/collect.mjs';
import { dateInZurich } from '../src/telemetry.mjs';
import { createInstallationLedger, bootstrapInstallationLedger, digest, LEDGER_LIMITS } from '../plugin/installation-ledger.mjs';
const at = '2026-10-13T12:00:00.000Z', ms = Date.parse(at);
const range = { start: '2026-10-13', end: '2026-10-13', timeZone: 'Europe/Zurich' };
const config = { scopeMode: 'installation', skillObservationScope: 'installation', snapshotPath: '/private/snapshot',
  allowlistPath: '/private/policy', skillEventsPath: '/private/events', lookbackDays: 1 };
const totals = { input: 100, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 100, totalCost: 0, missingCostEntries: 0 };
const authority = t => ({ updatedAt: t, cacheStatus: { status: 'fresh', refreshedAt: t }, totals, daily: [{ date: range.start, ...totals }] });
const snap = t => installationSnapshot(authority(t), range, new Date(t));
const health = { schemaVersion: 1, scope: 'installation', observedSince: at, heartbeatAt: at, gaps: false };
const event = (id = 'a', skill = 'research') => ({ scope: 'installation', eventId: id.repeat(64), skill, at, observedSince: at });
const healthFor = (body,h=health,format='events') => ({...h,schemaVersion:2,state:h.state??'ok',checkpoint:{bytes:Buffer.byteLength(body),sha256:digest(body),revision:1,format}});
const fixture = (events = [event()], h = health) => {
  const body=events.map(e => JSON.stringify(e)).join('\n') + (events.length ? '\n' : '');
  return {policy:async()=>new Set(['research','ponytail','SECRET']),read:async name=>name.endsWith('.status.json')?JSON.stringify(healthFor(body,h)):body};
};
function memoryIO(allowed=()=>new Set(['research'])) {
  const files=new Map(),writes=[],statuses=[];
  const locks=new Set();
  const io={files,writes,statuses,acquireLock:async p=>{if(locks.has(p))throw new Error('observer_writer_locked');locks.add(p);return async()=>{locks.delete(p);};},
    createExclusive:async(p,text)=>{if(files.has(p))throw new Error('exists');files.set(p,text);},readAllowlist:async()=>allowed(),readPrivate:async(p,_max,missing)=>{if(!files.has(p)){if(missing)return null;throw new Error('missing');}return files.get(p);},
    writeAtomic:async(p,text)=>{files.set(p,text);const dto=JSON.parse(text);if(p.endsWith('.status.json'))statuses.push(dto);else if(dto.revision>(dto.schemaVersion===4?1:0))writes.push(dto);}};
  seedLedger(io,0,[]);return io;
}
const tool = id => ({ toolName: 'skills_read', toolCallId: id, params: { name: 'research', prompt: 'PRIVATE' }, result: { details: { name: 'research', content: 'PRIVATE INSTRUCTIONS' } } });
const ctx = { sessionKey: 'agent:main:PRIVATE' };
const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };

test('health initialization fails closed, signals queue/append gaps, and stops without pending timers', async () => {
  const io=memoryIO(),{statuses,writes}=io,logs=[];let broken=true;const write=io.writeAtomic;
  io.writeAtomic=async(p,text,max)=>{if(broken)throw new Error('PRIVATE');return write(p,text,max);};
  const o=createObserver({allowlistPath:config.allowlistPath,eventsPath:config.skillEventsPath,observationScope:'installation'}, {warn:x=>logs.push(x)},io,()=>at);
  o.start();await o.drain();o.handler(tool('not-initialized'),ctx);await o.drain();assert.equal(writes.length,0);
  broken=false;o.heartbeat();o.heartbeat();await o.drain();assert.equal(statuses.length,1);assert.equal(statuses[0].gaps,true);
  o.handler(tool('append-failure'),ctx);await o.drain();o.heartbeat();await o.drain();assert.equal(statuses.at(-1).gaps,true);
  assert.doesNotMatch(JSON.stringify(logs),/PRIVATE/);await o.stop();const size=statuses.length;o.heartbeat();await o.drain();assert.equal(statuses.length,size);
});

test('live freshness ages from real heartbeat even when authority reads fail and cannot advance its clock', async () => {
  let now=ms,denied=false;
  const source=createLiveUsageSource(config,{clock:()=>now,rpc:async method=>{if(denied||method!=='usage.cost')throw new Error('denied');return authority(now);},
    readSkills:(c,s,n)=>readInstallationSkills(c,s,n,fixture())});
  const good=JSON.parse(await source.get());now+=45001;denied=true;const old=JSON.parse(await source.get());
  assert.equal(old.generatedAt,good.generatedAt);assert.equal(old.installationDetails.skills.sampledAt,good.installationDetails.skills.sampledAt);
  assert.equal(old.installationDetails.skills.rows[0].count,1);assert.equal(old.installationDetails.skills.reason,'observer_stale');
  assert.equal(old.live.status,'degraded');source.close();
});

test('installation authorization is a separate explicit reviewed-name policy, never a widened session allowlist', () => {
  assert.deepEqual([...parseInstallationPolicy({schemaVersion:1,scope:'installation',skills:['research']})], ['research']);
  for (const raw of [[], {schemaVersion:1,scope:'installation',skills:[]}, {schemaVersion:1,scope:'installation',skills:['../SECRET']},
    {schemaVersion:1,scope:'installation',skills:['research'], sessions:[ctx.sessionKey]}]) assert.throws(() => parseInstallationPolicy(raw));
  assert.equal(validateConfig(config).skillObservationScope, 'installation');
  for (const patch of [{scopeMode:'scoped',rootSessionKey:ctx.sessionKey},{allowlistPath:undefined},{skillEventsPath:undefined},
    ...['.status.json','.initialized','.lock'].map(suffix=>({snapshotPath:config.skillEventsPath+suffix}))]) assert.throws(() => validateConfig({...config,...patch}));
});

test('installation successful named reads dedup before append and persist NO session, content, path or run identities', async () => {
  let allowed = true;
  const io=memoryIO(()=>new Set(allowed?['research']:[])),{writes,statuses}=io;
  const observer = createObserver({allowlistPath:config.allowlistPath,eventsPath:config.skillEventsPath,observationScope:'installation'}, null,io, () => at);
  observer.handler(tool('before-start'),ctx); assert.equal(writes.length,0);
  observer.start(); await observer.drain();
  observer.handler(tool('1'),ctx); observer.handler(tool('1'),ctx); observer.handler(tool('2'),ctx);
  observer.handler({...tool('3'),error:'PRIVATE failure'},ctx);
  observer.handler({...tool('4'),toolName:'skills_search'},ctx);
  observer.handler({...tool('5'),params:{name:'SECRET'},result:{details:{name:'SECRET',content:'private'}}},ctx);
  observer.handler(tool('6'),{});
  await observer.drain(); assert.equal(writes.length,2);
  assert.equal(writes.at(-1).seenIds.length,2); assert.equal(writes.at(-1).daily[0].count,2);
  assert.deepEqual(Object.keys(writes[0]).sort(),['activatedAt','daily','legacyIdentityCount','observedSince','previousHash','revision','schemaVersion','scope','seenIds']);
  assert.doesNotMatch(JSON.stringify({writes,statuses}),/PRIVATE|INSTRUCTIONS|agent:|sessionKey|toolCallId/);
  allowed = false; observer.handler(tool('7'),ctx); await observer.drain(); assert.equal(writes.length,2);
  await observer.stop();
});

test('direct full SKILL.md read counts actual frontmatter; truncated/search/outer code do not', async () => {
  const io=memoryIO(),{writes}=io;
  const o = createObserver({allowlistPath:config.allowlistPath,eventsPath:config.skillEventsPath,observationScope:'installation'}, null,io,()=>at);
  o.start(); await o.drain();
  const read = { toolName:'read', toolCallId:'direct', params:{path:'/skills/alias/SKILL.md'}, result:{details:{kind:'text',content:'---\nname: research\n---\nPRIVATE'}} };
  o.handler(read,ctx); o.handler({...read,toolCallId:'partial',result:{details:{...read.result.details,kind:'truncated'}}},ctx);
  o.handler({...read,toolCallId:'exec',toolName:'exec',params:{code:'await skills.read("research")'}},ctx);
  await o.drain(); assert.equal(writes.length,1); await o.stop();
});

test('installation counts successful initial relative and virtual reads with durable replay dedup', async () => {
  const io=memoryIO();
  const make=()=>createObserver({allowlistPath:config.allowlistPath,eventsPath:config.skillEventsPath,observationScope:'installation'},null,io,()=>at);
  const observer=make();await observer.start();
  const events=[
    {path:'../skills/alias/SKILL.md'},
    {path:'/skills/alias/SKILL.md',cursor:0},
    {path:'workspace-skill://workspace/alias/SKILL.md',offset:1,cursor:0},
    {path:'node://example/skills/alias/SKILL.md'}
  ].map((params,i)=>({toolName:'read',toolCallId:'initial-path-'+i,params,
    result:{details:{kind:'text',content:'---\nname: research\n---\nPRIVATE INSTRUCTIONS'}}}));
  for (const e of events) {observer.handler(e,ctx);observer.handler(e,ctx);}
  observer.handler({...events[0],toolName:'exec',toolCallId:'outer',params:{command:'cat ../skills/alias/SKILL.md'}},ctx);
  await observer.drain();await observer.stop();
  const reload=make();await reload.start();
  for (const e of events) reload.handler(e,ctx);
  reload.handler({...events[0],toolCallId:'genuine-reread'},ctx);
  await reload.drain();await reload.stop();
  const ledger=JSON.parse(io.files.get(config.skillEventsPath));
  assert.equal(ledger.seenIds.length,5);assert.equal(ledger.daily[0].count,5);
  const s=snap(ms),reads=await readInstallationSkills(config,s,new Date(ms),ledgerFixture(io));
  assert.deepEqual(publicInstallationSkills(reads,s).daily,[{name:'research',date:range.start,count:5}]);
  assert.doesNotMatch(JSON.stringify([...io.files.values()]),/PRIVATE|INSTRUCTIONS|alias|node:|workspace-skill:|sessionKey|toolCallId/);
});

test('event identities dedup across reloads; conflicting IDs are excluded; timestamps use EVENT Zurich days', async () => {
  const io = fixture([event(),event(),event('b'),{...event('c'),at:'2026-10-13T00:15:00.000Z',observedSince:'2026-10-12T21:00:00.000Z'},
    event('d'), {...event('d'),skill:'ponytail'}]);
  const s = snap(ms), reads = await readInstallationSkills(config,s,new Date(ms),io);
  assert.deepEqual(reads.rows,[{name:'research',count:3,lastUsedAt:at}]);
  assert.deepEqual(reads.daily,[{name:'research',date:'2026-10-13',count:3}]);
  assert.ok(reads.coverage.gaps.includes('invalid_events')); assert.equal(reads.coverage.lowerBound,true);
  assert.equal(reads.coverage.observationStartedAt,'2026-10-12T21:00:00.000Z');
  assert.equal(publicInstallationSkills(reads,s).rows[0].count,3);
});

test('unknown names, malformed/future/scoped/private extended events never become public counts', async () => {
  const rows = [event(),event('b','SECRET'),{...event('c'),at:'2099-01-01T00:00:00.000Z'},
    {...event('d'),sessionKey:'PRIVATE'},{...event('e'),scope:'scoped'}, {...event('f'),observedSince:'2099-01-01T00:00:00.000Z'}];
  const s = snap(ms), d = await readInstallationSkills(config,s,new Date(ms),fixture(rows));
  assert.equal(d.rows[0].count,1); assert.doesNotMatch(JSON.stringify(d),/SECRET|PRIVATE|eventId|sessionKey/);
  assert.ok(d.coverage.gaps.includes('unreviewed_names')); assert.ok(d.coverage.gaps.includes('invalid_events'));
  s.installationDetails.range=range; s.installationDetails.skills=d;
  s.installationDetails.skills.rows[0].content='PRIVATE'; s.installationDetails.skills.coverage.auth='SECRET';
  const p=publicSnapshot(s);assert.doesNotMatch(JSON.stringify(p),/SECRET|PRIVATE/);assert.match(p.coverage.skillMetric,/not completed workflows/);
});

test('no opt-in or missing activation stays unknown, fresh idle has empty observed rows, stale observer keeps lower bounds', async () => {
  assert.equal((await readInstallationSkills({...config,skillObservationScope:undefined},snap(ms),new Date(ms),{})).status,'unavailable');
  await assert.rejects(readInstallationSkills(config,snap(ms),new Date(ms),{policy:async()=>new Set(),read:async()=>{throw new Error('missing');}}));
  const idle=await readInstallationSkills(config,snap(ms),new Date(ms),fixture([]));assert.deepEqual(idle.rows,[]);assert.equal(idle.coverage.historyComplete,false);
  const stale=await readInstallationSkills(config,snap(ms+45001),new Date(ms+45001),fixture());
  assert.equal(stale.reason,'observer_stale');assert.equal(stale.rows[0].count,1);
  const fresh=await readInstallationSkills(config,snap(ms),new Date(ms),fixture());
  assert.equal(publicInstallationSkills(fresh,snap(ms+45001)).reason,'observer_stale');
});

test('public snapshot rejects unknown names, forged clocks and bad partitions independently of token authority', async () => {
  const baseline=await readInstallationSkills(config,snap(ms),new Date(ms),fixture());
  for(const mutate of [d=>d.rows[0].name='SECRET',d=>d.rows[0].count++,d=>d.daily.push(d.daily[0]),
    d=>d.sampledAt='2099-01-01T00:00:00.000Z',d=>d.coverage.lastHeartbeatAt='2099-01-01T00:00:00.000Z',
    d=>d.daily[0].date='2026-10-12',d=>d.coverage.gaps.push('PRIVATE'),d=>d.rows[0].lastUsedAt='2026-10-12T00:00:00.000Z']) {
    const s=snap(ms);s.installationDetails.range=range;s.installationDetails.skills=structuredClone(baseline);mutate(s.installationDetails.skills);
    const p=publicSnapshot(s);assert.equal(p.installationDetails.skills.status,'unavailable');assert.equal(p.daily[0].totalTokens,100);assert.doesNotMatch(JSON.stringify(p),/SECRET|PRIVATE/);
  }
});

test('live skill reads coalesce at five seconds, ignore receipts in revision and preserve last counts on bounded-backoff failure',async()=>{
  let now=ms,calls=0,fail=false,n=1;
  const source=createLiveUsageSource(config,{clock:()=>now,rpc:async method=>{if(method==='usage.cost')return authority(now);throw new Error('optional unsupported');},
    readSkills:async(c,s,date)=>{calls++;if(fail)throw new Error('PRIVATE');return readInstallationSkills(c,s,date,fixture(Array.from({length:n},(_,i)=>event(String.fromCharCode(97+i))),{...health,heartbeatAt:new Date(now).toISOString()}));}});
  const parse=async()=>JSON.parse(await source.get());
  const first=await Promise.all(Array.from({length:100},()=>parse()));assert.equal(calls,1);assert.equal(first[0].installationDetails.skills.rows[0].count,1);
  now+=5000;const same=await parse();assert.equal(same.live.revision,first[0].live.revision);
  n=2;now+=5000;const changed=await parse();assert.notEqual(changed.live.revision,same.live.revision);assert.equal(changed.installationDetails.skills.rows[0].count,2);
  fail=true;now+=5000;const failed=await parse();assert.equal(failed.live.status,'ok');assert.equal(failed.installationDetails.skills.rows[0].count,2);
  assert.equal(failed.installationDetails.skills.sampledAt,changed.installationDetails.skills.sampledAt);assert.equal(failed.installationDetails.skills.reason,'observer_read_failed');
  for(const delay of [10000,20000,40000,60000]) {const before=calls;now+=delay-5000;await parse();assert.equal(calls,before);now+=5000;await parse();assert.equal(calls,before+1);}
  fail=false;now+=60000;const recovered=await parse();assert.equal(recovered.installationDetails.skills.coverage.freshness,'fresh');source.close();
});

test('stuck skill I/O keeps the physical gate and ignores late results after timeout/close',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});let now=ms,calls=0,resolve;
  const source=createLiveUsageSource(config,{clock:()=>now,rpc:async()=>authority(now),readSkills:async()=>{calls++;return new Promise(r=>resolve=r);}});
  const work=source.get();await flush();t.mock.timers.tick(USAGE_TIMEOUT_MS);await flush();const p=JSON.parse(await work);
  assert.equal(p.daily[0].totalTokens,100);assert.equal(p.live.status,'ok');now+=120000;await source.get();assert.equal(calls,1);
  source.close();resolve(await readInstallationSkills(config,snap(ms),new Date(ms),fixture()));await flush();assert.equal(JSON.parse(await source.get()).installationDetails.skills.status,'unavailable');
});

test('collector preserves installation name policy and publishes skills even when optional usage details are denied',async()=>{
  let reads=0;
  const s=await collectInstallation(config,{rpc:async method=>{if(method==='usage.cost')return authority(ms);throw new Error('denied');},clock:()=>new Date(ms),range,
    writeAllowlist:()=>assert.fail('installation policy must not be overwritten'),readSkills:async(c,s,n)=>{reads++;return readInstallationSkills(c,s,n,fixture());}});
  assert.equal(reads,1);assert.equal(publicSnapshot(s).installationDetails.skills.rows[0].count,1);assert.equal(s.installationDetails.models.status,'unavailable');
});

test('real private filesystem refuses symlink/hardlink/public/oversized files; atomic status remains private',async()=>{
  const {mkdtemp,writeFile,chmod,symlink,link,stat,rm}=await import('node:fs/promises');const {tmpdir}=await import('node:os');
  const dir=await mkdtemp(tmpdir()+'/installation-skills-test-');
  const c={...config,allowlistPath:dir+'/policy',skillEventsPath:dir+'/events'};
  try {
    await writeFile(c.allowlistPath,JSON.stringify({schemaVersion:1,scope:'installation',skills:['research']}),{mode:0o600});
    const body=JSON.stringify(event())+'\n';await privateIO.writeStatus(c.skillEventsPath+'.status.json',healthFor(body));assert.equal((await stat(c.skillEventsPath+'.status.json')).mode&0o777,0o600);
    await writeFile(c.skillEventsPath,body,{mode:0o600});assert.equal((await readInstallationSkills(c,snap(ms),new Date(ms))).rows[0].count,1);
    await link(c.skillEventsPath,dir+'/hard');await assert.rejects(readInstallationSkills(c,snap(ms),new Date(ms)));await rm(dir+'/hard');
    await chmod(c.skillEventsPath,0o644);await assert.rejects(readInstallationSkills(c,snap(ms),new Date(ms)));await chmod(c.skillEventsPath,0o600);
    await symlink(c.skillEventsPath,dir+'/sym');await assert.rejects(readInstallationSkills({...c,skillEventsPath:dir+'/sym'},snap(ms),new Date(ms)));
    await writeFile(c.skillEventsPath,'x'.repeat(1048577));await assert.rejects(readInstallationSkills(c,snap(ms),new Date(ms)));
    await assert.rejects(privateIO.append(c.skillEventsPath,event()));
  }finally{await rm(dir,{recursive:true,force:true});}
});


test('security: kind text EOF suffix with frontmatter never counts as an initial read',async()=>{
  const io=memoryIO();const o=createObserver({allowlistPath:config.allowlistPath,eventsPath:config.skillEventsPath,observationScope:'installation'},null,io,()=>at);
  o.start();await o.drain();
  const body=['---','name: research','---','PRIVATE'].join(String.fromCharCode(10));
  for(const patch of [{offset:10},{offset:99},{offset:0},{cursor:1},{cursor:'opaque'},{offset:10,cursor:0}]) {
    o.handler({toolName:'read',toolCallId:JSON.stringify(patch),params:{path:'/skills/research/SKILL.md',...patch},result:{details:{kind:'text',content:body}}},ctx);
  }
  await o.drain();assert.equal(io.writes.length,0);
  o.handler({toolName:'read',toolCallId:'initial',params:{path:'/skills/research/SKILL.md',offset:1},result:{details:{kind:'text',content:body}}},ctx);
  await o.drain();assert.equal(io.writes.length,1);await o.stop();
});

test('security: permissive private policy cannot persist unreviewed names',async()=>{
  const name='private-unreviewed-skill';const io=memoryIO(()=>new Set([name,'research']));
  const o=createObserver({allowlistPath:config.allowlistPath,eventsPath:config.skillEventsPath,observationScope:'installation'},null,io,()=>at);
  o.start();await o.drain();o.handler({...tool('unknown'),params:{name},result:{details:{name,content:'PRIVATE'}}},ctx);await o.drain();
  assert.equal(io.writes.length,0);assert.doesNotMatch(JSON.stringify([...io.files.values()]),/private-unreviewed-skill|PRIVATE/);await o.stop();
  const writes=[];const scoped=createObserver({allowlistPath:config.allowlistPath,eventsPath:config.skillEventsPath},null,{readAllowlist:async()=>new Set([ctx.sessionKey]),append:async(_p,d)=>writes.push(d)});
  scoped.handler({...tool('unknown'),params:{name},result:{details:{name,content:'PRIVATE'}}},ctx);await scoped.drain();assert.deepEqual(writes,[]);
});

test('security: reviewed/unreviewed conflicting event identity poisons BOTH receipts before filtering',async()=>{
  for(const rows of [[event(),{...event(),skill:'private-unreviewed-skill'}],[{...event(),skill:'private-unreviewed-skill'},event()]]) {
    const d=await readInstallationSkills(config,snap(ms),new Date(ms),fixture(rows));assert.deepEqual(d.rows,[]);assert.deepEqual(d.daily,[]);
    assert.ok(d.coverage.gaps.includes('invalid_events'));assert.doesNotMatch(JSON.stringify(d),/private-unreviewed-skill/);
  }
});

function ledgerFixture(io) {return {read:async(p,max)=>io.readPrivate(p,max),policy:async()=>new Set(['research'])};}
function seedLedger(io,n,rows=[{name:'research',date:range.start,count:n,lastUsedAt:at}],since=at) {
  const ledger={schemaVersion:3,scope:'installation',observedSince:since,revision:n,previousHash:n?'a'.repeat(64):null,
    seenIds:Array.from({length:n},(_,i)=>{let index=i;const row=rows.find(r=>{if(index<r.count)return true;index-=r.count;return false;});return [digest('fixture-'+i),row?.name??'research',row?.lastUsedAt??since];}),daily:rows};
  const body=JSON.stringify(ledger),receipt=healthFor(body,{...health,observedSince:since},'ledger');receipt.checkpoint.revision=n;
  io.files.set(config.skillEventsPath+'.initialized',JSON.stringify({schemaVersion:1,scope:'installation',observedSince:since}));io.files.set(config.skillEventsPath,body);io.files.set(config.skillEventsPath+'.status.json',JSON.stringify(receipt));return ledger;
}

test('durable checkpoint survives observer reload and deduplicates receipt replay without resetting counts',async()=>{
  const io=memoryIO(),settings={allowlistPath:config.allowlistPath,eventsPath:config.skillEventsPath,observationScope:'installation'};
  const a=createObserver(settings,null,io,()=>at);a.start();await a.drain();a.handler(tool('first'),ctx);a.handler(tool('second'),ctx);await a.drain();await a.stop();
  const next=new Date(ms+5000).toISOString(),b=createObserver(settings,null,io,()=>next);b.start();await b.drain();b.handler(tool('first'),ctx);await b.drain();
  let d=await readInstallationSkills(config,snap(ms+5000),new Date(ms+5000),ledgerFixture(io));assert.equal(d.rows[0].count,2);assert.equal(d.coverage.observationStartedAt,at);
  b.handler(tool('third'),ctx);await b.drain();d=await readInstallationSkills(config,snap(ms+5000),new Date(ms+5000),ledgerFixture(io));assert.equal(d.rows[0].count,3);
  assert.doesNotMatch(JSON.stringify(d),/seenIds|revision|previousHash|checkpoint|agent:|PRIVATE/);await b.stop();
});

test('one durable commit ahead of health recovers after crash; a second unknown generation never bypasses the checkpoint',async()=>{
  const io=memoryIO(),ledger=createInstallationLedger(config.skillEventsPath,io);await ledger.publish(at,false);
  const write=io.writeAtomic;let fail=true;io.writeAtomic=async(p,text,max)=>{if(fail&&p.endsWith('.status.json'))throw new Error('simulated interruption');return write(p,text,max);};
  await assert.rejects(ledger.append(event(),at,false));
  const d=await readInstallationSkills(config,snap(ms),new Date(ms),ledgerFixture(io));assert.equal(d.rows[0].count,1);
  fail=false;await ledger.close();const restarted=createInstallationLedger(config.skillEventsPath,io);await restarted.publish(at,false);assert.equal(await restarted.append(event(),at,false),false);
  assert.equal((await readInstallationSkills(config,snap(ms),new Date(ms),ledgerFixture(io))).rows[0].count,1);
  const body=JSON.parse(io.files.get(config.skillEventsPath));body.revision+=2;body.seenIds.push([digest('bad1'),'research',at],[digest('bad2'),'research',at]);io.files.set(config.skillEventsPath,JSON.stringify(body));
  await assert.rejects(readInstallationSkills(config,snap(ms),new Date(ms),ledgerFixture(io)),/observer_history_lost/);
});

test('missing, truncated, same-size replaced or older ledger cannot be fresh zero; observer reports sticky loss',async()=>{
  for(const damage of [io=>io.files.delete(config.skillEventsPath),io=>io.files.set(config.skillEventsPath,''),
    io=>io.files.set(config.skillEventsPath,io.files.get(config.skillEventsPath).replace('research','ponytail')),
    io=>{const v=JSON.parse(io.files.get(config.skillEventsPath));v.daily=[];v.seenIds=[];v.revision=0;v.previousHash=null;io.files.set(config.skillEventsPath,JSON.stringify(v));}]) {
    const io=memoryIO(),ledger=createInstallationLedger(config.skillEventsPath,io);await ledger.publish(at,false);await ledger.append(event(),at,false);damage(io);
    await assert.rejects(readInstallationSkills(config,snap(ms),new Date(ms),ledgerFixture(io)),/observer_history_lost/);
    await assert.rejects(ledger.publish(at,false),/observer_history_lost/);const h=JSON.parse(io.files.get(config.skillEventsPath+'.status.json'));assert.equal(h.state,'history_lost');assert.equal(h.gaps,true);
    await ledger.close();await assert.rejects(createInstallationLedger(config.skillEventsPath,io).publish(at,false),/observer_history_lost/);
  }
});

test('loss keeps prior public counts and original receipts; a cold source returns unavailable, never zero',async()=>{
  let now=ms;const io=memoryIO(),ledger=createInstallationLedger(config.skillEventsPath,io);await ledger.publish(at,false);await ledger.append(event(),at,false);
  const options={clock:()=>now,rpc:async method=>{if(method==='usage.cost')return authority(now);throw new Error('optional');},readSkills:(c,s,n)=>readInstallationSkills(c,s,n,ledgerFixture(io))};
  const source=createLiveUsageSource(config,options);const good=JSON.parse(await source.get());io.files.delete(config.skillEventsPath);now+=5000;
  const lost=JSON.parse(await source.get());assert.equal(lost.installationDetails.skills.rows[0].count,1);assert.equal(lost.installationDetails.skills.reason,'observer_history_lost');
  assert.equal(lost.installationDetails.skills.sampledAt,good.installationDetails.skills.sampledAt);assert.equal(lost.installationDetails.skills.coverage.freshness,'stale');
  const cold=createLiveUsageSource(config,options),empty=JSON.parse(await cold.get());assert.equal(empty.installationDetails.skills.status,'unavailable');assert.equal(empty.installationDetails.skills.reason,'observer_history_lost');assert.equal(empty.installationDetails.skills.daily,null);
  source.close();cold.close();
});

test('compact checkpoint operates past old 1MiB journal limit with exact counts and dedup',async()=>{
  const io=memoryIO();seedLedger(io,18000);assert.ok(Buffer.byteLength(io.files.get(config.skillEventsPath))>1048576);
  const ledger=createInstallationLedger(config.skillEventsPath,io);await ledger.publish(at,false);await ledger.append(event(),at,false);
  const d=await readInstallationSkills(config,snap(ms),new Date(ms),ledgerFixture(io));assert.equal(d.rows[0].count,18001);assert.equal(d.coverage.freshness,'fresh');
  await ledger.close();const restarted=createInstallationLedger(config.skillEventsPath,io);await restarted.publish(at,false);assert.equal(await restarted.append(event(),at,false),false);
});

test('50,000 durable identities are a hard explicit capacity state, not silently evicted or fresh',async()=>{
  const io=memoryIO();seedLedger(io,LEDGER_LIMITS.identities);const ledger=createInstallationLedger(config.skillEventsPath,io);await ledger.publish(at,false);
  const before=io.files.get(config.skillEventsPath);await assert.rejects(ledger.append(event(),at,false),/observer_capacity_exhausted/);
  assert.equal(io.files.get(config.skillEventsPath),before);await ledger.publish(at,false);assert.equal(JSON.parse(io.files.get(config.skillEventsPath+'.status.json')).state,'capacity_exhausted');
  const d=await readInstallationSkills(config,snap(ms),new Date(ms),ledgerFixture(io));assert.equal(d.rows[0].count,50000);assert.equal(d.reason,'observer_capacity_exhausted');assert.equal(d.coverage.freshness,'stale');
  assert.equal(publicInstallationSkills(d,snap(ms)).reason,'observer_capacity_exhausted');
  assert.equal(await ledger.append({...event(),eventId:digest('fixture-0'),skill:'ponytail'},at,false),false);
  const conflicted=await readInstallationSkills(config,snap(ms),new Date(ms),ledgerFixture(io));
  assert.equal(conflicted.rows[0].count,49999);assert.ok(conflicted.coverage.gaps.includes('invalid_events'));assert.equal(conflicted.reason,'observer_capacity_exhausted');
});

test('366-day count retention never evicts durable identities or reconstructs absent history',async()=>{
  const io=memoryIO();seedLedger(io,2,[{name:'research',date:'2024-01-01',count:1,lastUsedAt:'2024-01-01T12:00:00.000Z'},
    {name:'research',date:'2026-01-01',count:1,lastUsedAt:'2026-01-01T12:00:00.000Z'}],'2024-01-01T12:00:00.000Z');
  const ledger=createInstallationLedger(config.skillEventsPath,io);await ledger.publish(at,false);await ledger.append({...event(),observedSince:'2024-01-01T12:00:00.000Z'},at,false);
  const v=JSON.parse(io.files.get(config.skillEventsPath));assert.equal(v.seenIds.length,3);assert.deepEqual(v.daily.map(r=>r.date),['2026-01-01','2026-10-13']);
  const reused={...event(),eventId:digest('fixture-0'),observedSince:'2024-01-01T12:00:00.000Z'};assert.equal(await ledger.append(reused,at,false),false);
  const s={...snap(ms),range:{...range,start:'2026-01-01'}},d=await readInstallationSkills(config,s,new Date(ms),ledgerFixture(io));assert.equal(d.rows[0].count,2);assert.ok(d.coverage.gaps.includes('retained_daily_window'));
});

test('real fs ledger fsync/atomic publication supports source reads and rejects loss on reload',async()=>{
  const {mkdtemp,writeFile,stat,rm}=await import('node:fs/promises');const {tmpdir}=await import('node:os');const dir=await mkdtemp(tmpdir()+'/skill-ledger-security-');
  const c={...config,allowlistPath:dir+'/policy',skillEventsPath:dir+'/ledger.json'};
  try {
    await writeFile(c.allowlistPath,JSON.stringify({schemaVersion:1,scope:'installation',skills:['research']}),{mode:0o600});
    await bootstrapInstallationLedger(c.skillEventsPath,privateIO,at);
    const ledger=createInstallationLedger(c.skillEventsPath,privateIO);await ledger.publish(at,false);await ledger.append(event(),at,false);
    assert.equal((await stat(c.skillEventsPath)).mode&0o777,0o600);assert.equal((await readInstallationSkills(c,snap(ms),new Date(ms))).rows[0].count,1);
    await ledger.close();const reload=createInstallationLedger(c.skillEventsPath,privateIO);await reload.publish(at,false);assert.equal(await reload.append(event(),at,false),false);
    await rm(c.skillEventsPath);await assert.rejects(reload.publish(at,false),/observer_history_lost/);await assert.rejects(readInstallationSkills(c,snap(ms),new Date(ms)),/observer_history_lost/);await reload.close();
  }finally{await rm(dir,{recursive:true,force:true});}
});

async function realLedgerCase(work) {
  const fs=await import('node:fs/promises'),{tmpdir}=await import('node:os');
  const dir=await fs.mkdtemp(tmpdir()+'/skill-ledger-final-');
  const c={...config,allowlistPath:dir+'/policy',skillEventsPath:dir+'/ledger.json'};
  try { await fs.writeFile(c.allowlistPath,JSON.stringify({schemaVersion:1,scope:'installation',skills:['research','ponytail']}),{mode:0o600});await work(c,fs); }
  finally { await fs.rm(dir,{recursive:true,force:true}); }
}

test('production ledger excludes conflicting reviewed identities, fixes last-used, and persists tombstones across reload',async()=>{
  await realLedgerCase(async(c,fs)=>{
    await bootstrapInstallationLedger(c.skillEventsPath,privateIO,at);
    let ledger=createInstallationLedger(c.skillEventsPath,privateIO);
    try {
      await ledger.publish(at,false);
      await ledger.append(event('a'),at,false);
      const later=new Date(ms+1000).toISOString();
      await ledger.append({...event('b'),at:later},later,false);
      assert.equal(await ledger.append({...event('b'),skill:'ponytail',at:later},later,false),false);
      let d=await readInstallationSkills(c,snap(ms+1000),new Date(ms+1000));
      assert.deepEqual(d.rows,[{name:'research',count:1,lastUsedAt:at}]);assert.ok(d.coverage.gaps.includes('invalid_events'));
      assert.equal(publicInstallationSkills(d,snap(ms+1000)).rows[0].count,1);
      await ledger.close();ledger=createInstallationLedger(c.skillEventsPath,privateIO);await ledger.publish(later,false);
      assert.equal(await ledger.append({...event('b'),at:later},later,false),false);
      await ledger.append({...event('a'),skill:'ponytail',at:later},later,false);
      d=await readInstallationSkills(c,snap(ms+1000),new Date(ms+1000));assert.deepEqual(d.rows,[]);assert.deepEqual(d.daily,[]);assert.ok(d.coverage.gaps.includes('invalid_events'));
      assert.equal(JSON.parse(await fs.readFile(c.skillEventsPath,'utf8')).seenIds.filter(r=>r[1]===null).length,2);
      assert.doesNotMatch(JSON.stringify(d),/seenIds|checkpoint|eventId/);
    } finally { await ledger.close(); }
  });
});

test('production observer cannot mask conflicting reviewed identity with process-local cache',async()=>{
  await realLedgerCase(async c=>{
    await bootstrapInstallationLedger(c.skillEventsPath,privateIO,at);
    const o=createObserver({allowlistPath:c.allowlistPath,eventsPath:c.skillEventsPath,observationScope:'installation'},null,privateIO,()=>at);
    try {
      o.start();await o.drain();o.handler(tool('same'),ctx);
      o.handler({...tool('same'),params:{name:'ponytail'},result:{details:{name:'ponytail',content:'PRIVATE'}}},ctx);
      await o.drain();const d=await readInstallationSkills(c,snap(ms),new Date(ms));assert.deepEqual(d.rows,[]);assert.ok(d.coverage.gaps.includes('invalid_events'));
    } finally { await o.stop(); }
  });
});

test('ordinary production startup/restart refuses both missing files; one-time bootstrap cannot reset initialized loss',async()=>{
  await realLedgerCase(async(c,fs)=>{
    let ledger=createInstallationLedger(c.skillEventsPath,privateIO);
    await assert.rejects(ledger.publish(at,false),/observer_history_lost/);await ledger.close();
    assert.equal(await privateIO.readPrivate(c.skillEventsPath,1024,true),null);
    await bootstrapInstallationLedger(c.skillEventsPath,privateIO,at);
    await assert.rejects(bootstrapInstallationLedger(c.skillEventsPath,privateIO,at),/INSTALLATION_ALREADY_INITIALIZED/);
    ledger=createInstallationLedger(c.skillEventsPath,privateIO);await ledger.publish(at,false);await ledger.append(event(),at,false);await ledger.close();
    await fs.unlink(c.skillEventsPath);await fs.unlink(c.skillEventsPath+'.status.json');
    ledger=createInstallationLedger(c.skillEventsPath,privateIO);await assert.rejects(ledger.publish(at,false),/observer_history_lost/);await ledger.close();
    await assert.rejects(readInstallationSkills(c,snap(ms),new Date(ms)),/observer_history_lost/);
    await assert.rejects(bootstrapInstallationLedger(c.skillEventsPath,privateIO,at),/INSTALLATION_ALREADY_INITIALIZED/);
    assert.equal(await privateIO.readPrivate(c.skillEventsPath,1024,true),null);
    assert.equal(await privateIO.readPrivate(c.skillEventsPath+'.status.json',1024,true),null);
  });
});

test('real exclusive writers refuse contention, serialize local concurrent writes, and transfer only after close',async()=>{
  await realLedgerCase(async(c,fs)=>{
    await bootstrapInstallationLedger(c.skillEventsPath,privateIO,at);
    const first=createInstallationLedger(c.skillEventsPath,privateIO),second=createInstallationLedger(c.skillEventsPath,privateIO);
    try {
      const results=await Promise.allSettled([first.publish(at,false),second.publish(at,false)]);
      assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.match(results.find(r=>r.status==='rejected').reason.message,/observer_writer_locked/);
      const winner=results[0].status==='fulfilled'?first:second,loser=winner===first?second:first;
      await assert.rejects(loser.append(event('c'),at,false),/observer_writer_locked/);
      await Promise.all([winner.append(event('a'),at,false),winner.append(event('b'),at,false)]);
      assert.equal((await readInstallationSkills(c,snap(ms),new Date(ms))).rows[0].count,2);
      assert.equal((await fs.stat(c.skillEventsPath+'.lock')).mode&0o777,0o600);
      await winner.close();await loser.publish(at,false);await loser.append(event('c'),at,false);
      assert.equal((await readInstallationSkills(c,snap(ms),new Date(ms))).rows[0].count,3);
      await assert.rejects(winner.append(event('d'),at,false),/observer_writer_closed/);
    } finally { await first.close();await second.close(); }
    await assert.rejects(fs.stat(c.skillEventsPath+'.lock'),{code:'ENOENT'});
  });
});

test('registered plugin service stop drains and releases ownership for reload start without lost writes',async()=>{
  await realLedgerCase(async(c,fs)=>{
    const startedAt=new Date().toISOString(),logs=[];
    await bootstrapInstallationLedger(c.skillEventsPath,privateIO,startedAt);
    const plugin=(await import('../plugin/index.mjs')).default;
    const register=()=>{let service,handler;plugin.register({pluginConfig:{allowlistPath:c.allowlistPath,eventsPath:c.skillEventsPath,observationScope:'installation'},logger:{warn:message=>logs.push(message)},on:(_name,h)=>{handler=h;},registerService:s=>{service=s;}});return {service,handler};};
    const a=register(),b=register();
    try {
      for(const [i,o] of [a,b,a].entries()) {
        await o.service.start();o.handler(tool('reload-'+i),ctx);await o.service.stop();
        o.handler(tool('after-stop-'+i),ctx);
        const ledger=JSON.parse(await fs.readFile(c.skillEventsPath,'utf8'));
        assert.equal(ledger.revision,i+2); // one migration commit plus observed reads
        assert.equal(ledger.seenIds.length,i+1);
        assert.equal(ledger.daily.reduce((n,row)=>n+row.count,0),i+1);assert.equal(ledger.observedSince,startedAt);
        await assert.rejects(fs.stat(c.skillEventsPath+'.lock'),{code:'ENOENT'});
        // The real registered service uses wall time, not the fixed October fixture day.
        // Include the whole observation window, even if a reload crosses Zurich midnight.
        const now=new Date(),s={...snap(now.getTime()),range:{start:dateInZurich(new Date(startedAt)),end:dateInZurich(now),timeZone:'Europe/Zurich'}};
        const d=await readInstallationSkills(c,s,now);assert.equal(d.rows[0].count,i+1);
        assert.equal(publicInstallationSkills(d,s).rows[0].count,i+1);
      }
      assert.deepEqual(logs,[]);
    } finally {await a.service.stop();await b.service.stop();}
  });
});

test('stop waits for a blocked accepted write, retains ownership, and restart counts each identity exactly once',{timeout:10000},async()=>{
  await realLedgerCase(async(c,fs)=>{
    await bootstrapInstallationLedger(c.skillEventsPath,privateIO,at);
    const entered=Promise.withResolvers(),resume=Promise.withResolvers(),logs=[];
    let block=false;
    const io={...privateIO,async writeAtomic(p,body,max) {
      if(block && p===c.skillEventsPath) {block=false;entered.resolve();await resume.promise;}
      return privateIO.writeAtomic(p,body,max);
    }};
    const o=createObserver({allowlistPath:c.allowlistPath,eventsPath:c.skillEventsPath,observationScope:'installation'},{warn:message=>logs.push(message)},io,()=>at);
    const contender=createInstallationLedger(c.skillEventsPath,privateIO);
    let stopping;
    try {
      await o.start();block=true;
      o.handler(tool('blocked'),ctx);o.handler(tool('queued'),ctx);
      await entered.promise;
      let stopped=false;stopping=o.stop().then(()=>{stopped=true;});
      o.handler(tool('after-stop'),ctx);
      await assert.rejects(contender.publish(at,false),/observer_writer_locked/);
      assert.equal(stopped,false);
      assert.equal(JSON.parse(await fs.readFile(c.skillEventsPath,'utf8')).revision,1); // initialized v4, no accepted writes committed yet
      resume.resolve();await stopping;
      let ledger=JSON.parse(await fs.readFile(c.skillEventsPath,'utf8'));
      assert.equal(ledger.revision,3);assert.equal(ledger.seenIds.length,2);assert.equal(ledger.daily[0].count,2);
      await assert.rejects(fs.stat(c.skillEventsPath+'.lock'),{code:'ENOENT'});
      await o.start();o.handler(tool('blocked'),ctx);o.handler(tool('restarted'),ctx);await o.stop();
      ledger=JSON.parse(await fs.readFile(c.skillEventsPath,'utf8'));
      assert.equal(ledger.revision,4);assert.equal(ledger.seenIds.length,3);assert.equal(ledger.daily[0].count,3);
      const d=await readInstallationSkills(c,snap(ms),new Date(ms));assert.equal(d.rows[0].count,3);
      assert.deepEqual(logs,[]);
    } finally {resume.resolve();await stopping;await o.stop();await contender.close();}
  });
});

test('operator bootstrap CLI requires explicit flag, refuses repeats/loss, and does not reload/configure',async()=>{
  await realLedgerCase(async(c,fs)=>{
    const {execFile}=await import('node:child_process'),{promisify}=await import('node:util');
    const run=promisify(execFile),script=new URL('../scripts/bootstrap-installation-skills.mjs',import.meta.url).pathname;
    await assert.rejects(run(process.execPath,[script,c.allowlistPath,c.skillEventsPath]),{code:1});
    assert.equal(await privateIO.readPrivate(c.skillEventsPath,1024,true),null);
    const before=await fs.readFile(c.allowlistPath,'utf8');
    const out=await run(process.execPath,[script,'--authorize-new-observation',c.allowlistPath,c.skillEventsPath]);
    assert.match(out.stdout,/No configuration, reload or deployment/);assert.equal(await fs.readFile(c.allowlistPath,'utf8'),before);
    assert.equal((await fs.stat(c.skillEventsPath+'.initialized')).mode&0o777,0o600);
    await assert.rejects(run(process.execPath,[script,'--authorize-new-observation',c.allowlistPath,c.skillEventsPath]),{code:1});
    await fs.unlink(c.skillEventsPath);await fs.unlink(c.skillEventsPath+'.status.json');
    await assert.rejects(run(process.execPath,[script,'--authorize-new-observation',c.allowlistPath,c.skillEventsPath]),{code:1});
    assert.equal(await privateIO.readPrivate(c.skillEventsPath,1024,true),null);
  });
});

test('production lock excludes a separate process and cannot unlink another owner token',async()=>{
  await realLedgerCase(async(c,fs)=>{
    await bootstrapInstallationLedger(c.skillEventsPath,privateIO,at);
    const ledger=createInstallationLedger(c.skillEventsPath,privateIO);await ledger.publish(at,false);
    const {execFile}=await import('node:child_process'),{promisify}=await import('node:util'),run=promisify(execFile);
    const module=new URL('../plugin/installation-ledger.mjs',import.meta.url).href,observer=new URL('../plugin/observer.mjs',import.meta.url).href;
    try {
      const child='import {createInstallationLedger} from '+JSON.stringify(module)+';import {privateIO} from '+JSON.stringify(observer)+';const l=createInstallationLedger('+JSON.stringify(c.skillEventsPath)+',privateIO);try{await l.publish('+JSON.stringify(at)+',false);process.exitCode=1;}catch(e){if(e.message!=="observer_writer_locked")throw e;}finally{await l.close();}';
      await run(process.execPath,['--input-type=module','-e',child]);
      await ledger.append(event(),at,false);assert.equal((await readInstallationSkills(c,snap(ms),new Date(ms))).rows[0].count,1);
    }finally{await ledger.close();}
    const release=await privateIO.acquireLock(c.skillEventsPath+'.lock');
    await fs.writeFile(c.skillEventsPath+'.lock','{"pid":1,"token":"replacement"}',{mode:0o600});
    await assert.rejects(release(),/observer_lock_ownership_lost/);assert.match(await fs.readFile(c.skillEventsPath+'.lock','utf8'),/replacement/);
  });
});
