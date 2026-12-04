import test from 'node:test';
import assert from 'node:assert/strict';
import { collectSnapshot, run } from '../src/collect.mjs';
import { handle, publicSnapshot } from '../src/handler.mjs';
import { createLiveUsageSource } from '../src/live-usage.mjs';
import { createObserver } from '../plugin/observer.mjs';
import { bootstrapInstallationLedger, createInstallationLedger, digest } from '../plugin/installation-ledger.mjs';
import { readInstallationSkills } from '../src/installation-skills.mjs';
const at='2026-12-03T12:00:00.000Z', now=new Date(at), range={start:'2026-12-03',end:'2026-12-03',timeZone:'Europe/Zurich'};
const config={scopeMode:'installation',snapshotPath:'/private/snapshot',lookbackDays:1};
const totals={input:1,output:0,cacheRead:0,cacheWrite:0,totalTokens:1,totalCost:0,missingCostEntries:0};
const authority=()=>({updatedAt:+now,cacheStatus:{status:'fresh',refreshedAt:+now},totals,daily:[{date:range.start,...totals}]});
const rpc=async(method,params)=>{if(method==='usage.cost')return authority();if(method==='agents.list')return {agents:[{id:'main',name:'PRIVATE'},{id:'dev-builder'},{id:'private-agent',name:'SECRET'}]};if(method==='skills.status')return {agentId:params.agentId,skills:[{name:'research',description:'PRIVATE CHANGED DESCRIPTION',source:'openclaw-managed',eligible:true,disabled:false,modelVisible:true,userInvocable:true},{name:'private-skill',description:'SECRET'}]};throw new Error('optional denied');};

test('installation collects reviewed per-configured-agent inventory independently of observations and strips private descriptors',async()=>{
  const s=publicSnapshot(await collectSnapshot(config,{now,rpc}));
  assert.equal(s.skillCatalog.length,2);assert.deepEqual(s.skillCatalog.map(r=>r.agentId).sort(),['dev-builder','main']);
  assert.equal(s.catalogCoverage.status,'partial');assert.equal(s.catalogCoverage.excludedAgentCount,1);
  assert.ok(s.skillCatalog.every(r=>r.observedReads===null&&r.description===null&&r.name==='research'));
  assert.equal(s.installationDetails.skills.status,'unavailable');assert.doesNotMatch(JSON.stringify(s),/PRIVATE|SECRET|private-agent|private-skill|filePath|sessionKey/);
});

test('live authority refresh retains installed inventory and picks up collector metadata without catalog RPC fanout',async()=>{
  const seed=await collectSnapshot(config,{now,rpc});let clock=+now,backup=seed;const calls=[];
  const source=createLiveUsageSource(config,{clock:()=>clock,readSeed:async()=>JSON.stringify(backup),rpc:async(method)=>{calls.push(method);if(method==='usage.cost')return {...authority(),updatedAt:clock,cacheStatus:{status:'fresh',refreshedAt:clock}};throw new Error('optional denied');}});
  const first=JSON.parse(await source.get());assert.equal(first.skillCatalog.length,2);
  clock+=61000;backup=structuredClone(seed);backup.catalogCoverage.sampledAt=new Date(clock).toISOString();backup.catalogCoverage.agents.forEach(r=>r.sampledAt=backup.catalogCoverage.sampledAt);backup.generatedAt=backup.catalogCoverage.sampledAt;backup.skillCatalog[0].eligible=false;
  const next=JSON.parse(await source.get());assert.equal(next.skillCatalog[0].eligible,false);assert.ok(calls.every(m=>['usage.cost','sessions.usage'].includes(m)));source.close();
});

function memory(){const files=new Map(),locks=new Set();return {files,acquireLock:async p=>{if(locks.has(p))throw new Error('observer_writer_locked');locks.add(p);return async()=>locks.delete(p);},createExclusive:async(p,v)=>{if(files.has(p))throw new Error('exists');files.set(p,v);},readPrivate:async(p,_max,missing)=>{if(!files.has(p)){if(missing)return null;throw new Error('missing');}return files.get(p);},writeAtomic:async(p,v)=>files.set(p,v),readAllowlist:async()=>new Set(['research'])};}
const settings={observationScope:'installation',allowlistPath:'/memory/policy',eventsPath:'/memory/events'};
const tool=id=>({toolName:'skills_read',toolCallId:id,params:{name:'research'},result:{details:{name:'research',content:'PRIVATE INSTRUCTIONS'}}});
const context=agentId=>({agentId,sessionKey:'agent:main:PRIVATE'});
const read=async(io,s)=>readInstallationSkills({...config,skillObservationScope:'installation',allowlistPath:settings.allowlistPath,skillEventsPath:settings.eventsPath},s,now,{policy:async()=>new Set(['research']),read:async p=>io.files.get(p)});

test('durable approved host-agent attribution survives replay, rejects conflicting agents, and leaves missing agent unknown',async()=>{
  const io=memory();await bootstrapInstallationLedger(settings.eventsPath,io,at);const o=createObserver(settings,null,io,()=>at);await o.start();
  o.handler(tool('a'),context('main'));o.handler(tool('b'),context('dev-builder'));o.handler(tool('c'),context('PRIVATE-AGENT'));await o.drain();
  const s=await collectSnapshot(config,{now,rpc});let d=await read(io,s);
  assert.deepEqual(d.agentDaily.map(r=>[r.agentId,r.count]).sort(),[['dev-builder',1],['main',1]]);assert.equal(d.rows[0].count,3);
  o.handler(tool('b'),context('dev-builder'));o.handler(tool('a'),context('dev-builder'));await o.drain();await o.stop();
  const restarted=createObserver(settings,null,io,()=>at);await restarted.start();restarted.handler(tool('a'),context('main'));await restarted.drain();d=await read(io,s);
  assert.equal(d.rows[0].count,2);assert.deepEqual(d.agentDaily.map(r=>[r.agentId,r.count]),[['dev-builder',1]]);
  assert.equal(d.coverage.activationStartedAt,at);assert.equal(d.coverage.attributionStartedAt,at);
  assert.doesNotMatch(JSON.stringify({ledger:JSON.parse(io.files.get(settings.eventsPath)),public:d}),/PRIVATE|INSTRUCTIONS|sessionKey|toolCallId/);await restarted.stop();
});

test('v3 migration retains counts, identities, tombstones, initialization and unknown historical agents across an interrupted checkpoint',async()=>{
  const io=memory(),oldAt='2026-10-13T17:14:15.384Z';await bootstrapInstallationLedger(settings.eventsPath,io,oldAt);
  const old={schemaVersion:3,scope:'installation',observedSince:oldAt,revision:3,previousHash:'f'.repeat(64),seenIds:[[digest('legacy'),'research',oldAt],[digest('poison'),null,null]],daily:[{name:'research',date:'2026-10-13',count:1,lastUsedAt:oldAt}]};
  const body=JSON.stringify(old);io.files.set(settings.eventsPath,body);const h=JSON.parse(io.files.get(settings.eventsPath+'.status.json'));h.checkpoint={bytes:Buffer.byteLength(body),sha256:digest(body),revision:3,format:'ledger'};io.files.set(settings.eventsPath+'.status.json',JSON.stringify(h));
  const init=io.files.get(settings.eventsPath+'.initialized');const write=io.writeAtomic;let fail=true;io.writeAtomic=async(p,v)=>{if(fail&&p.endsWith('.status.json'))throw new Error('interrupted');return write(p,v);};
  const o=createObserver(settings,null,io,()=>at);await o.start();await o.stop();fail=false;
  const next=createObserver(settings,null,io,()=>at);await next.start();
  const ledger=JSON.parse(io.files.get(settings.eventsPath));assert.equal(ledger.schemaVersion,4);assert.equal(ledger.observedSince,oldAt);assert.equal(ledger.activatedAt,at);assert.equal(ledger.seenIds.length,2);assert.equal(ledger.daily[0].count,1);assert.deepEqual(ledger.seenIds[1].slice(1),[null,null,null]);assert.equal(io.files.get(settings.eventsPath+'.initialized'),init);
  await next.stop();
});


test('initial migration publishes a valid healthy idle receipt, not zero history or an October activation',async()=>{
  const io=memory(),oldAt='2026-10-13T17:14:15.384Z';await bootstrapInstallationLedger(settings.eventsPath,io,oldAt);
  const o=createObserver(settings,null,io,()=>at);await o.start();const s=await collectSnapshot(config,{now,rpc});const d=await read(io,s);
  assert.equal(d.status,'partial');assert.deepEqual(d.rows,[]);assert.deepEqual(d.agentDaily,[]);
  assert.equal(d.coverage.observationStartedAt,oldAt);assert.equal(d.coverage.activationStartedAt,at);assert.ok(d.coverage.gaps.includes('inactive_before_activation'));
  assert.deepEqual(publicSnapshot({...s,installationDetails:{...s.installationDetails,range,skills:d}}).installationDetails.skills.agentDaily,[]);await o.stop();
});

test('legacy replay never creates historical agent attribution and new missing agents remain unknown',async()=>{
  const io=memory(),oldAt='2026-10-13T17:14:15.384Z';await bootstrapInstallationLedger(settings.eventsPath,io,oldAt);
  const old={schemaVersion:3,scope:'installation',observedSince:oldAt,revision:1,previousHash:'f'.repeat(64),seenIds:[[digest('legacy'),'research',oldAt]],daily:[{name:'research',date:'2026-10-13',count:1,lastUsedAt:oldAt}]};
  const body=JSON.stringify(old);io.files.set(settings.eventsPath,body);const h=JSON.parse(io.files.get(settings.eventsPath+'.status.json'));h.checkpoint={bytes:Buffer.byteLength(body),sha256:digest(body),revision:1,format:'ledger'};io.files.set(settings.eventsPath+'.status.json',JSON.stringify(h));
  const ledger=createInstallationLedger(settings.eventsPath,io);await ledger.publish(at,false);
  assert.equal(await ledger.append({scope:'installation',eventId:digest('legacy'),skill:'research',at,observedSince:oldAt,agentId:'main'},at,false),false);
  await ledger.append({scope:'installation',eventId:digest('new'),skill:'research',at,observedSince:oldAt,agentId:'dev-builder'},at,false);
  const s=await collectSnapshot(config,{now,rpc});s.range.start='2026-10-13';const d=await read(io,s);
  assert.equal(d.rows[0].count,2);assert.deepEqual(d.agentDaily,[{name:'research',date:range.end,agentId:'dev-builder',count:1}]);assert.equal(d.coverage.attributionStartedAt,at);await ledger.close();
});

test('anonymous projection rejects forged private agent dimensions and excess attribution independently of totals',async()=>{
  const io=memory();await bootstrapInstallationLedger(settings.eventsPath,io,at);const o=createObserver(settings,null,io,()=>at);await o.start();o.handler(tool('a'),context('main'));await o.drain();
  const s=await collectSnapshot(config,{now,rpc});s.installationDetails.range={...range};s.installationDetails.skills=await read(io,s);
  const good=publicSnapshot(s);assert.equal(good.installationDetails.skills.agentDaily[0].agentId,'main');
  for(const mutate of [d=>d.agentDaily[0].agentId='private-agent',d=>d.agentDaily[0].count=2,d=>d.agentDaily.push({...d.agentDaily[0]}),d=>d.coverage.attributionStartedAt='2026-12-04T12:00:00.000Z']){
    const bad=structuredClone(s);mutate(bad.installationDetails.skills);const p=publicSnapshot(bad);assert.equal(p.daily[0].totalTokens,1);assert.equal(p.installationDetails.skills.status,'unavailable');assert.doesNotMatch(JSON.stringify(p),/private-agent|PRIVATE/);
  }
  for(const mutate of [v=>v.skillCatalog[0].agentId='private-agent',v=>v.skillCatalog[0].description='PRIVATE',v=>v.skillCatalog[0].observedReads=1,v=>v.skillCatalog[0].name='private-skill',v=>v.catalogCoverage.agents[0].sampledAt='2026-12-04T12:00:00.000Z']){
    const bad=structuredClone(s);mutate(bad);const p=publicSnapshot(bad);assert.equal(p.daily[0].totalTokens,1);assert.equal(p.skillCatalog,null);assert.doesNotMatch(JSON.stringify(p),/private-agent|private-skill|PRIVATE/);
  }
  await o.stop();
});

test('collector retains original per-agent catalog receipts on partial or whole-directory failure',async()=>{
  const fs=await import('node:fs/promises'),os=await import('node:os');const dir=await fs.mkdtemp(os.tmpdir()+'/inventory-backup-');
  try {
    const c={...config,snapshotPath:dir+'/snapshot.json'},seed=await collectSnapshot(c,{now,rpc});await fs.writeFile(c.snapshotPath,JSON.stringify(seed),{mode:0o600});
    for(const registryFailed of [false,true]){
      const failed=await run(c,{now:new Date(+now+60000),rpc:async(method,params)=>{if(method==='agents.list'&&registryFailed||method==='skills.status'&&params.agentId==='dev-builder')throw new Error('PRIVATE');return rpc(method,params);},writeSnapshot:async()=>{}});
      const p=publicSnapshot(failed);assert.equal(p.skillCatalog.length,2);const agent=p.catalogCoverage.agents.find(r=>r.agentId==='dev-builder');assert.equal(agent.status,'stale');assert.equal(agent.sampledAt,at);assert.doesNotMatch(JSON.stringify(p),/PRIVATE/);
    }
  }finally{await fs.rm(dir,{recursive:true,force:true});}
});

test('catalog sampling uses supported read contracts only, and complete empty catalogs are not read counts',async()=>{
  const calls=[];const s=await collectSnapshot(config,{now,rpc:async(method,params)=>{calls.push({method,params});if(method==='agents.list')return{agents:[{id:'game-sound-designer'}]};if(method==='skills.status')return{agentId:'game-sound-designer',skills:[]};return rpc(method,params);}});
  const p=publicSnapshot(s);assert.deepEqual(p.skillCatalog,[]);assert.equal(p.catalogCoverage.status,'available');assert.equal(p.catalogCoverage.agents[0].agentId,'game-sound-designer');assert.equal(p.installationDetails.skills.status,'unavailable');
  assert.deepEqual(calls.filter(r=>r.method==='skills.status'),[{method:'skills.status',params:{agentId:'game-sound-designer'}}]);
});


test('complete direct reads attribute actual skill name; search, partial and outer calls never create agent counts',async()=>{
  const io=memory();await bootstrapInstallationLedger(settings.eventsPath,io,at);const o=createObserver(settings,null,io,()=>at);await o.start();
  const direct={toolName:'read',toolCallId:'file',params:{path:'/skills/alias/SKILL.md'},result:{details:{kind:'text',content:['---','name: research','---','PRIVATE'].join(String.fromCharCode(10))}}};
  o.handler(direct,context('dev-builder'));
  o.handler({...direct,toolCallId:'partial',result:{details:{...direct.result.details,kind:'truncated'}}},context('main'));
  o.handler({...tool('search'),toolName:'skills_search'},context('main'));o.handler({...tool('outer'),toolName:'exec'},context('main'));
  await o.drain();const s=await collectSnapshot(config,{now,rpc}),d=await read(io,s);assert.equal(d.rows[0].count,1);assert.deepEqual(d.agentDaily,[{name:'research',date:range.end,agentId:'dev-builder',count:1}]);await o.stop();
});

test('stale health and missing ledger preserve prior dated agent counts with original receipts',async()=>{
  const io=memory();await bootstrapInstallationLedger(settings.eventsPath,io,at);const o=createObserver(settings,null,io,()=>at);await o.start();o.handler(tool('a'),context('dev-builder'));await o.drain();await o.stop();
  let clock=+now;const c={...config,skillObservationScope:'installation',allowlistPath:settings.allowlistPath,skillEventsPath:settings.eventsPath};
  const source=createLiveUsageSource(c,{clock:()=>clock,rpc:async method=>{if(method==='usage.cost')return{...authority(),updatedAt:clock,cacheStatus:{status:'fresh',refreshedAt:clock}};throw new Error('optional denied');},readSkills:(c,s,n)=>readInstallationSkills(c,s,n,{policy:async()=>new Set(['research']),read:async p=>{if(!io.files.has(p))throw new Error('missing');return io.files.get(p);}})});
  const good=JSON.parse(await source.get()).installationDetails.skills;clock+=46000;const stale=JSON.parse(await source.get()).installationDetails.skills;
  assert.equal(stale.coverage.freshness,'stale');assert.deepEqual(stale.agentDaily,good.agentDaily);
  io.files.delete(settings.eventsPath);clock+=5000;const lost=JSON.parse(await source.get()).installationDetails.skills;
  assert.equal(lost.reason,'observer_history_lost');assert.deepEqual(lost.agentDaily,good.agentDaily);assert.equal(lost.sampledAt,stale.sampledAt);assert.equal(lost.coverage.attributionStartedAt,at);source.close();
});


test('catalog receipt-only backup refresh keeps accounting revision stable',async()=>{
  let clock=+now,seed=await collectSnapshot(config,{now,rpc});
  const source=createLiveUsageSource(config,{clock:()=>clock,readSeed:async()=>JSON.stringify(seed),rpc:async method=>{if(method==='usage.cost')return{...authority(),updatedAt:clock,cacheStatus:{status:'fresh',refreshedAt:clock}};throw new Error('optional');}});
  const first=JSON.parse(await source.get());clock+=61000;seed=await collectSnapshot(config,{now:new Date(clock),rpc});
  const next=JSON.parse(await source.get());assert.equal(next.live.revision,first.live.revision);assert.notEqual(next.catalogCoverage.sampledAt,first.catalogCoverage.sampledAt);source.close();
});

test('anonymous installation totals survive malformed optional catalog and scoped-only metadata',async()=>{
  const seed=await collectSnapshot(config,{now,rpc});
  for(const [invalidCatalog,mutate] of [
    [true,s=>s.skillCatalog[0].eligible='PRIVATE'],
    [true,s=>s.skillCatalog[0].name=null],
    [true,s=>s.skillCatalog={private:'PRIVATE'}],
    [false,s=>s.agents=[{name:'PRIVATE'}]],
    [false,s=>s.coverage.details={private:'PRIVATE'}]
  ]) {
    const bad=structuredClone(seed);mutate(bad);
    const response=await handle(new Request('https://afp.mclement.ch/usage/api/usage'),{USAGE:{get:async()=>JSON.stringify(bad)}});
    assert.equal(response.status,200,'optional metadata must not hide valid installation totals');
    const body=await response.json();assert.equal(body.daily[0].totalTokens,1);
    assert.equal(body.agents,null);assert.doesNotMatch(JSON.stringify(body),/PRIVATE/);
    if(invalidCatalog) {
      assert.equal(body.skillCatalog,null);assert.equal(body.catalogCoverage.status,'unavailable');
    }
  }
  const invalid=structuredClone(seed);invalid.daily[0].totalTokens=-1;
  const rejected=await handle(new Request('https://afp.mclement.ch/usage/api/usage'),{USAGE:{get:async()=>JSON.stringify(invalid)}});
  assert.equal(rejected.status,400,'malformed core totals must still fail closed');
});
