import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {snapshotFixture,fixtureNow} from './snapshot-fixture.mjs';
import {readSnapshotFile,createLiveUsageSource} from '../src/live-usage.mjs';
import {writeSnapshotAtomic,run} from '../src/collect.mjs';
import {handle} from '../src/handler.mjs';
const large=await snapshotFixture();
const config={scopeMode:'installation',lookbackDays:30,snapshotPath:'/synthetic/snapshot',skillObservationScope:'installation',allowlistPath:'/synthetic/policy',skillEventsPath:'/synthetic/ledger'};
const catalogCount=s=>new Set(s.skillCatalog?.map(r=>r.name)).size;

test('high-cardinality v4 backup survives physical cold start, degraded RPC and healthy polling',async()=>{
  const dir=await mkdtemp(tmpdir()+'/snapshot-budget-');let source;
  try{
    const file=dir+'/snapshot.json';await writeSnapshotAtomic(file,large.snapshot);const body=await readSnapshotFile(file);assert.ok(Buffer.byteLength(body)>1048576);
    let clock=+fixtureNow,denied=true;
    source=createLiveUsageSource({...config,snapshotPath:file},{clock:()=>clock,readSeed:()=>readSnapshotFile(file),rpc:async method=>{if(!denied&&method==='usage.cost')return{...large.authority,updatedAt:clock,cacheStatus:{status:'fresh',refreshedAt:clock}};throw new Error('optional denied');},readSkills:async()=>{throw new Error('temporarily unavailable');}});
    const cold=JSON.parse(await source.get());assert.equal(catalogCount(cold),146);assert.equal(cold.live.status,'degraded');assert.equal(cold.installationDetails.skills.agentDaily.length,8100);
    denied=false;clock+=61000;const healthy=JSON.parse(await source.get());assert.equal(healthy.live.status,'ok');assert.equal(catalogCount(healthy),146);assert.deepEqual(healthy.installationDetails.skills.agentDaily,cold.installationDetails.skills.agentDaily);
    const response=await handle(new Request('https://afp.mclement.ch/usage/api/usage'),{USAGE:source});assert.equal(response.status,200);assert.equal(catalogCount(await response.json()),146);
  }finally{source?.close();await rm(dir,{recursive:true,force:true});}
});

test('collector catalog fallback reads valid high-cardinality backup instead of erasing the directory',async()=>{
  const dir=await mkdtemp(tmpdir()+'/snapshot-fallback-');
  try{const file=dir+'/snapshot.json';await writeSnapshotAtomic(file,large.snapshot);const s=await run({...config,snapshotPath:file,skillObservationScope:undefined,allowlistPath:undefined,skillEventsPath:undefined},{now:fixtureNow,rpc:async method=>{if(method==='usage.cost')return large.authority;throw new Error('optional denied');},writeSnapshot:async()=>{}});assert.equal(catalogCount(s),146);assert.equal(s.catalogCoverage.status,'partial');assert.ok(s.catalogCoverage.agents.every(a=>a.status==='stale'));}
  finally{await rm(dir,{recursive:true,force:true});}
});

test('snapshot writer refuses unsupported serialized size before touching a previous usable backup',async()=>{
  const dir=await mkdtemp(tmpdir()+'/snapshot-oversize-');
  try{const file=dir+'/snapshot.json';await writeSnapshotAtomic(file,large.snapshot);const before=await readFile(file);await assert.rejects(writeSnapshotAtomic(file,{payload:'x'.repeat(9*1024*1024)}),e=>e.code==='SNAPSHOT_TOO_LARGE');assert.deepEqual(await readFile(file),before);}
  finally{await rm(dir,{recursive:true,force:true});}
});

test('v4 attributed aggregation reuses calendar state instead of allocating one ICU formatter per identity',async()=>{
  const Original=Intl.DateTimeFormat;let constructions=0;
  Intl.DateTimeFormat=function(...args){constructions++;return new Original(...args);};
  try{const {snapshot}=await snapshotFixture();assert.equal(snapshot.installationDetails.skills.agentDaily.length,8100);assert.ok(constructions<1000,'formatter constructions: '+constructions);}
  finally{Intl.DateTimeFormat=Original;}
});


test('maximum durable identity cardinality fits the finite public/storage budget and rejects UTF-8 oversize',async()=>{
  const {SNAPSHOT_MAX_BYTES,serializeSnapshot,checkSnapshotText}=await import('../src/snapshot-budget.mjs');
  const {snapshot}=await snapshotFixture({identities:50000,days:366});const body=serializeSnapshot(snapshot);
  assert.equal(snapshot.installationDetails.skills.agentDaily.length,50000);assert.ok(Buffer.byteLength(body)<SNAPSHOT_MAX_BYTES);
  assert.throws(()=>checkSnapshotText('é'.repeat(SNAPSHOT_MAX_BYTES/2+1)),e=>e.code==='SNAPSHOT_TOO_LARGE');
  const response=await handle(new Request('https://afp.mclement.ch/usage/api/usage'),{USAGE:{get:async()=>' '.repeat(SNAPSHOT_MAX_BYTES+1)}});assert.equal(response.status,503);
});

test('weighted HTTP reservation caps retained payload bytes until physical delivery releases them',async()=>{
  const {createSnapshotAdmission,SNAPSHOT_IN_FLIGHT_BYTES,SNAPSHOT_MAX_BYTES}=await import('../src/snapshot-budget.mjs');
  const admit=createSnapshotAdmission(),one=admit(SNAPSHOT_MAX_BYTES),two=admit(SNAPSHOT_MAX_BYTES);
  assert.equal(SNAPSHOT_IN_FLIGHT_BYTES,2*SNAPSHOT_MAX_BYTES);assert.ok(one&&two);assert.equal(admit(1),null);one();one();const replacement=admit(SNAPSHOT_MAX_BYTES);assert.ok(replacement);assert.equal(admit(1),null);replacement();two();
  const blocked=await handle(new Request('https://afp.mclement.ch/usage/api/usage'),{USAGE:{get:async()=>JSON.stringify(large.snapshot)},ADMIT_USAGE_BYTES:()=>false});assert.equal(blocked.status,503);assert.equal(blocked.headers.get('retry-after'),'5');
});


test('streamed payload ownership survives blocked delivery and is released only after completion',async()=>{
  const {Writable}=await import('node:stream');const {createSnapshotAdmission,deliverSnapshotResponse}=await import('../src/snapshot-budget.mjs');
  const body=JSON.stringify(large.snapshot),bytes=Buffer.byteLength(body),admit=createSnapshotAdmission(bytes),release=admit(bytes);let resume;
  const entered=Promise.withResolvers();
  const socket=new Writable({write(_chunk,_encoding,done){resume=done;entered.resolve();}});socket.writeHead=()=>{};
  let completed=false;
  const sending=deliverSnapshotResponse(new Response(body),socket).finally(()=>{release();completed=true;});
  await entered.promise;assert.equal(admit(1),null);assert.equal(completed,false);resume();await sending;assert.ok(admit(bytes));
});

test('absolute delivery deadline destroys stalled streams and releases byte and handler reservations',async()=>{
  const {Writable}=await import('node:stream');
  const {createSnapshotAdmission,deliverSnapshotResponse}=await import('../src/snapshot-budget.mjs');
  const {createRequestAdmission,MAX_HTTP_WAITERS}=await import('../src/handler.mjs');
  const admitBytes=createSnapshotAdmission(1024),admitHandler=createRequestAdmission(),releaseBytes=admitBytes(1024),releaseHandler=admitHandler();
  const socket=new Writable({write(){}});socket.writeHead=()=>{};
  const sending=deliverSnapshotResponse(new Response('blocked'),socket,{timeoutMs:30}).finally(()=>{releaseBytes();releaseHandler();});
  // Race gives the old forever-pending implementation a deterministic red verdict without hanging the suite.
  const result=await Promise.race([sending.then(()=>({ended:true}),error=>({error})),new Promise(resolve=>setTimeout(()=>resolve({expired:false}),180))]);
  if(!result.error)socket.destroy();
  assert.equal(result.error?.code,'ABORT_ERR','stalled response must terminate at its absolute deadline');
  assert.equal(socket.destroyed,true);const byteSlot=admitBytes(1024);assert.ok(byteSlot);byteSlot();
  const slots=Array.from({length:MAX_HTTP_WAITERS},()=>admitHandler());assert.ok(slots.every(Boolean));slots.forEach(release=>release());
});

test('client disconnect rejects delivery promptly with no unhandled rejection and recovers reservations',async()=>{
  const {Writable}=await import('node:stream');const {createSnapshotAdmission,deliverSnapshotResponse}=await import('../src/snapshot-budget.mjs');
  const admit=createSnapshotAdmission(1024),release=admit(1024),entered=Promise.withResolvers(),unhandled=[];
  const listener=error=>unhandled.push(error);process.on('unhandledRejection',listener);
  const socket=new Writable({write(){entered.resolve();}});socket.writeHead=()=>{};
  try {
    const sending=deliverSnapshotResponse(new Response('blocked'),socket,{timeoutMs:1000}).finally(release);
    const caught=assert.rejects(sending,error=>['ERR_STREAM_PREMATURE_CLOSE','ECONNRESET'].includes(error.code));
    await entered.promise;socket.destroy();await caught;await new Promise(resolve=>setImmediate(resolve));assert.deepEqual(unhandled,[]);
    const next=admit(1024);assert.ok(next);next();
  }finally{socket.destroy();process.off('unhandledRejection',listener);}
});

test('paused valid-snapshot clients cannot retain the shared HTTP budget past the response deadline',{timeout:10000},async()=>{
  const {createServer,get}=await import('node:http'),{connect}=await import('node:net');
  const {createSnapshotAdmission,deliverSnapshotResponse}=await import('../src/snapshot-budget.mjs');
  const {createRequestAdmission,MAX_HTTP_WAITERS}=await import('../src/handler.mjs');
  const {snapshot}=await snapshotFixture({identities:50000,days:366}),payload=JSON.stringify(snapshot);
  const admitBytes=createSnapshotAdmission(),admitHandler=createRequestAdmission(),env={USAGE:{get:async()=>payload}},sockets=[];
  const ready=Promise.withResolvers();let retained=0;const outcomes=[];
  const server=createServer(async(req,res)=>{
    const releaseHandler=admitHandler();let releaseBytes;
    if(!releaseHandler){res.writeHead(503);res.end();return;}
    try{
      const response=await handle(new Request('https://afp.mclement.ch/usage/api/usage'),{...env,ADMIT_USAGE_BYTES:n=>{
        releaseBytes=admitBytes(n);if(releaseBytes){retained++;if(retained===3)ready.resolve();}return!!releaseBytes;
      }});
      await deliverSnapshotResponse(response,res,{timeoutMs:300});outcomes.push('completed');
    }catch(error){outcomes.push(error.code??error.name);}
    finally{if(releaseBytes){releaseBytes();retained--;}releaseHandler();}
  });
  try{
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const port=server.address().port;
    for(let i=0;i<3;i++){
      const socket=connect(port,'127.0.0.1');sockets.push(socket);socket.on('error',()=>{});socket.pause();
      await new Promise(resolve=>socket.once('connect',resolve));socket.write(['GET /usage/api/usage HTTP/1.1','Host: localhost','Connection: close','',''].join(String.fromCharCode(13,10)));
    }
    await ready.promise;assert.equal(admitBytes(Buffer.byteLength(payload)),null);
    await new Promise(resolve=>setTimeout(resolve,700));assert.equal(retained,0);assert.equal(outcomes.length,3,JSON.stringify(outcomes));assert.ok(outcomes.every(o=>['completed','ABORT_ERR','ERR_STREAM_PREMATURE_CLOSE','ECONNRESET'].includes(o)),JSON.stringify(outcomes));
    const slots=Array.from({length:MAX_HTTP_WAITERS},()=>admitHandler());assert.ok(slots.every(Boolean));slots.forEach(release=>release());
    const status=await new Promise((resolve,reject)=>get('http://127.0.0.1:'+port+'/usage/api/usage',res=>{res.resume();res.once('end',()=>resolve(res.statusCode));res.once('error',reject);}).once('error',reject));assert.equal(status,200);
  }finally{sockets.forEach(socket=>socket.destroy());server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
