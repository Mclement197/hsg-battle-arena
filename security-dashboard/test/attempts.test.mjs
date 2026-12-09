import test from 'node:test';
import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import {join} from 'node:path';
import {homedir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {attemptSnapshot,loadLatestAttempt,RUNNING_DEADLINE_MS} from '../src/attempts.mjs';
import {scanAttempt,attemptMain} from '../src/scan-attempt.mjs';
import {securityHandler} from '../src/handler.mjs';
import {reconcile,publicSnapshot,SCANNER_MANIFEST} from '../src/model.mjs';

const NOW=Date.parse('2026-12-04T11:00:00.000Z');
const at=new Date(NOW).toISOString();
const runId='12345678-1234-1234-1234-123456789012';
const record=(status='running')=>({schemaVersion:1,attemptId:randomUUID(),runId:['complete','degraded'].includes(status)?runId:null,startedAt:at,finishedAt:status==='running'?null:at,status});
async function fixture(t) {
 // Disposable owner-only fixtures directly under HOME: checkout ancestors may
 // be group-writable, and inherited shared TMPDIR is deliberately not trusted.
 // These are never the actual assessment/attempts or scanner data directories.
 const base=await fs.mkdtemp(join(homedir(),'.afp-security-attempt-test-'));
 t.after(()=>fs.rm(base,{recursive:true,force:true}));
 const assessment=join(base,'assessment');await fs.mkdir(assessment,{mode:0o700});
 const state=JSON.stringify({lastValidAssessment:'UNCHANGED_ASSESSMENT_CANARY'});
 await fs.writeFile(join(assessment,'state.json'),state,{mode:0o600});
 await fs.writeFile(join(assessment,'public.json'),state,{mode:0o600});
 return {base,assessment,attemptsDir:join(base,'attempts'),state};
}
async function unchanged(f) {
 for(const name of ['state.json','public.json'])assert.equal(await fs.readFile(join(f.assessment,name),'utf8'),f.state);
 assert.deepEqual(await fs.readdir(f.assessment),['public.json','state.json']);
}
async function save(path,value) {await fs.mkdir(path,{mode:0o700,recursive:true});await fs.writeFile(join(path,'latest.json'),typeof value==='string'?value:JSON.stringify(value),{mode:0o600});}

test('fatal scan failures publish running then failed, preserve assessment and redact raw errors',async t=>{
 for(const stage of ['import','lock','preflight','artifact','state','publication']) {
  const f=await fixture(t);let seen;
  const latest=await scanAttempt({attemptsDir:f.attemptsDir,now:()=>NOW,runScan:async()=>{
   seen=attemptSnapshot(await loadLatestAttempt(f.attemptsDir),NOW);assert.equal(seen.status,'running');
   throw new Error(stage+' SECRET_PRIVATE_CANARY /home/private command stack');
  }});
  assert.equal(latest.status,'failed');assert.equal(latest.attemptId,seen.attemptId);assert.equal(latest.runId,null);
  assert.equal(attemptSnapshot(await loadLatestAttempt(f.attemptsDir),NOW).status,'failed');
  assert.doesNotMatch(await fs.readFile(join(f.attemptsDir,'latest.json'),'utf8'),/SECRET_PRIVATE|home|command|stack/);
  assert.deepEqual(await fs.readdir(f.attemptsDir),['latest.json']);
  assert.equal((await fs.stat(f.attemptsDir)).mode&0o777,0o700);
  assert.equal((await fs.stat(join(f.attemptsDir,'latest.json'))).mode&0o777,0o600);
  await unchanged(f);
 }
});
test('success and degraded scans use bounded distinct attempts and real opaque run IDs without altering assessment',async t=>{
 const f=await fixture(t);let prior;
 for(const status of ['complete','degraded']) {
  const latest=await scanAttempt({attemptsDir:f.attemptsDir,now:()=>NOW,runScan:async()=>({run:{id:runId,status},raw:'SECRET_PRIVATE_CANARY'})});
  assert.equal(latest.status,status);assert.equal(latest.runId,runId);assert.notEqual(latest.attemptId,prior);prior=latest.attemptId;
  assert.equal(latest.finishedAt,at);assert.equal(attemptSnapshot(await loadLatestAttempt(f.attemptsDir),NOW).status,status);
  assert.deepEqual(await fs.readdir(f.attemptsDir),['latest.json']);await unchanged(f);
 }
});
test('invalid scan completion is failed, never inferred success',async t=>{
 const f=await fixture(t);
 for(const summary of [null,{}, {run:{id:runId,status:'ok'}},{run:{id:'/home/SECRET_PRIVATE_CANARY',status:'complete'}}]) {
  assert.equal((await scanAttempt({attemptsDir:f.attemptsDir,now:()=>NOW,runScan:async()=>summary})).status,'failed');
 }
 await unchanged(f);
});
test('stale running evidence is interrupted without rewriting or claiming success; lock requires explicit recovery',async t=>{
 const f=await fixture(t),running=record();await save(f.attemptsDir,running);
 await fs.writeFile(join(f.attemptsDir,'attempt.lock'),'opaque-lock-owner',{mode:0o600});
 const before=await fs.readFile(join(f.attemptsDir,'latest.json'),'utf8');
 assert.equal(attemptSnapshot(await loadLatestAttempt(f.attemptsDir),NOW+RUNNING_DEADLINE_MS).status,'running');
 const stale=attemptSnapshot(await loadLatestAttempt(f.attemptsDir),NOW+RUNNING_DEADLINE_MS+1);
 assert.equal(stale.status,'interrupted');assert.equal(stale.finishedAt,null);assert.equal(stale.runId,null);
 let called=false;await assert.rejects(scanAttempt({attemptsDir:f.attemptsDir,runScan:async()=>{called=true;}}),/locked/);
 assert.equal(called,false);assert.equal(await fs.readFile(join(f.attemptsDir,'latest.json'),'utf8'),before);
 assert.equal(await fs.readFile(join(f.attemptsDir,'attempt.lock'),'utf8'),'opaque-lock-owner');
 // Simulates explicit owner recovery only after independently verifying no scan
 // process is active. The implementation never performs this removal.
 await fs.unlink(join(f.attemptsDir,'attempt.lock'));
 assert.equal((await scanAttempt({attemptsDir:f.attemptsDir,now:()=>NOW+RUNNING_DEADLINE_MS+2,runScan:async()=>({run:{id:runId,status:'complete'}})})).status,'complete');
 await unchanged(f);
});
test('missing, malformed, future, oversized and invalid-shape evidence is unknown',async t=>{
 const f=await fixture(t);assert.equal(attemptSnapshot(await loadLatestAttempt(f.attemptsDir),NOW).status,'unknown');
 for(const value of ['{bad',null,[],record('complete'),{...record(),status:'SECRET_PRIVATE_CANARY'}, {...record(),startedAt:new Date(NOW+1).toISOString()}, {...record('complete'),finishedAt:new Date(NOW+1).toISOString()}, {...record('complete'),finishedAt:new Date(NOW-1).toISOString()}, {...record(),runId}, {...record(),message:'SECRET_PRIVATE_CANARY'},'x'.repeat(2049)]) {
  if(value?.status==='complete'&&value.finishedAt===at)value.startedAt='invalid';
  await save(f.attemptsDir,value);const view=attemptSnapshot(await loadLatestAttempt(f.attemptsDir),NOW);
  assert.equal(view.status,'unknown');assert.equal(view.attemptId,null);assert.doesNotMatch(JSON.stringify(view),/SECRET_PRIVATE/);
 }
 await unchanged(f);
});
test('unsafe root modes, symlink roots/ancestors and writable ancestors stop before scan without repairing or following',async t=>{
 for(const kind of ['mode','root-link','ancestor-link','writable']) {
  const f=await fixture(t);let path=f.attemptsDir;
  if(kind==='mode'){await fs.mkdir(path,{mode:0o755});await fs.chmod(path,0o755);}
  if(kind==='root-link')await fs.symlink(f.assessment,path);
  if(kind==='ancestor-link'){const link=join(f.base,'link');await fs.symlink(f.assessment,link);path=join(link,'new-attempts');}
  if(kind==='writable'){const parent=join(f.base,'writable');await fs.mkdir(parent,{mode:0o777});await fs.chmod(parent,0o777);path=join(parent,'new-attempts');}
  let called=false;await assert.rejects(scanAttempt({attemptsDir:path,runScan:async()=>{called=true;}}),/Scan attempt/);
  assert.equal(called,false);assert.equal(attemptSnapshot(await loadLatestAttempt(path),NOW).status,'unknown');await unchanged(f);
  if(kind==='mode'){assert.equal((await fs.stat(path)).mode&0o777,0o755);assert.deepEqual(await fs.readdir(path),[]);}
  if(['ancestor-link','writable'].includes(kind))await assert.rejects(fs.lstat(path),{code:'ENOENT'});
 }
});
test('unsafe latest file modes, symlinks and hardlinks are never read or overwritten',async t=>{
 for(const kind of ['mode','symlink','hardlink']) {
  const f=await fixture(t);await fs.mkdir(f.attemptsDir,{mode:0o700});const path=join(f.attemptsDir,'latest.json');
  if(kind==='mode'){await save(f.attemptsDir,record());await fs.chmod(path,0o644);}
  if(kind==='symlink')await fs.symlink(join(f.assessment,'state.json'),path);
  if(kind==='hardlink')await fs.link(join(f.assessment,'state.json'),path);
  let called=false;await assert.rejects(scanAttempt({attemptsDir:f.attemptsDir,runScan:async()=>{called=true;}}));
  assert.equal(called,false);assert.equal(await loadLatestAttempt(f.attemptsDir),null);assert.deepEqual(await fs.readdir(f.attemptsDir),['latest.json']);await unchanged(f);
 }
});
test('exclusive ownership prevents concurrent status clobber and never steals foreign lock',async t=>{
 const f=await fixture(t);let started,finish;const ready=new Promise(r=>started=r),gate=new Promise(r=>finish=r);
 const first=scanAttempt({attemptsDir:f.attemptsDir,now:()=>NOW,runScan:async()=>{started();await gate;return {run:{id:runId,status:'complete'}};}});
 await ready;const current=await fs.readFile(join(f.attemptsDir,'latest.json'),'utf8');
 try {await assert.rejects(scanAttempt({attemptsDir:f.attemptsDir,runScan:async()=>{throw new Error('must not run');}}),/locked/);assert.equal(await fs.readFile(join(f.attemptsDir,'latest.json'),'utf8'),current);}
 finally {finish();}
 assert.equal((await first).status,'complete');await unchanged(f);
});
test('boundary replacement during scan stops publication and leaves interrupted evidence/lock for owner review',async t=>{
 for(const kind of ['root','file','lock']) {
  const f=await fixture(t);const moved=join(f.base,'old-attempts');
  await assert.rejects(scanAttempt({attemptsDir:f.attemptsDir,now:()=>NOW,runScan:async()=>{
   if(kind==='root'){await fs.rename(f.attemptsDir,moved);await fs.mkdir(f.attemptsDir,{mode:0o700});}
   if(kind==='file'){await fs.unlink(join(f.attemptsDir,'latest.json'));await fs.symlink(join(f.assessment,'state.json'),join(f.attemptsDir,'latest.json'));}
   if(kind==='lock'){await fs.rename(join(f.attemptsDir,'attempt.lock'),join(f.attemptsDir,'old.lock'));await fs.writeFile(join(f.attemptsDir,'attempt.lock'),'FOREIGN',{mode:0o600});}
   return {run:{id:runId,status:'complete'}};
  }}),/Scan attempt/);
  if(kind==='root'){assert.deepEqual(await fs.readdir(f.attemptsDir),[]);assert.equal(attemptSnapshot(await loadLatestAttempt(moved),NOW+RUNNING_DEADLINE_MS+1).status,'interrupted');assert.ok((await fs.readdir(moved)).includes('attempt.lock'));}
  if(kind==='file')assert.ok((await fs.readdir(f.attemptsDir)).includes('attempt.lock'));
  if(kind==='lock')assert.equal(await fs.readFile(join(f.attemptsDir,'attempt.lock'),'utf8'),'FOREIGN');
  await unchanged(f);
 }
});
test('CLI contract returns complete=0, degraded=2, fatal=1 and sanitized external owner errors',async()=>{
 for(const [status,code] of [['complete',0],['degraded',2],['failed',1]]) {
  const lines=[];assert.equal(await attemptMain([],{run:async()=>attemptSnapshot(record(status),NOW),output:x=>lines.push(x)}),code);
  assert.equal(JSON.parse(lines[0]).latestAttempt.status,status);
 }
 const errors=[];assert.equal(await attemptMain([],{run:async()=>{throw new Error('SECRET_PRIVATE_CANARY /home/private');},error:x=>errors.push(x)}),1);
 assert.match(errors[0],/^AUTOMATION_FAILED:/);assert.doesNotMatch(errors[0],/SECRET_PRIVATE|home/);
 let called=false;assert.equal(await attemptMain(['--repair'],{run:async()=>{called=true;},error:()=>{}}),1);assert.equal(called,false);
});
async function summary(loadAttempt) {
 const state=reconcile(null,{id:runId,startedAt:at,finishedAt:at,findings:[],scans:SCANNER_MANIFEST.sources.map(s=>({...s,status:'ok',findingCount:0}))}).state;
 const handler=securityHandler({loadState:async()=>state,loadScheduler:async()=>null,loadAttempt,now:()=>NOW});
 let status,body;const response={writeHead:code=>{status=code;},end:value=>{body=value;}};
 await handler({url:'/security/api/summary',method:'GET',headers:{host:'localhost'}},response);
 return {status,body:JSON.parse(body),expected:publicSnapshot(state,NOW,null)};
}
test('read-only summary adds latestAttempt without changing last valid run/score and missing metadata stays unknown',async()=>{
 for(const status of ['failed','degraded','complete','running']) {
  const r=await summary(async()=>record(status));assert.equal(r.status,200);assert.equal(r.body.latestAttempt.status,status);
  const {latestAttempt,...rest}=r.body;assert.deepEqual(rest,r.expected);
 }
 for(const loader of [async()=>null,async()=>({raw:'SECRET_PRIVATE_CANARY'}),async()=>{throw new Error('SECRET_PRIVATE_CANARY');},()=>{throw new Error('SECRET_PRIVATE_CANARY');}]) {
  const r=await summary(loader);assert.equal(r.status,200);assert.equal(r.body.latestAttempt.status,'unknown');assert.doesNotMatch(JSON.stringify(r.body),/SECRET_PRIVATE/);
 }
});


test('read-only identity-namespace compatibility never treats overflowuid as a trusted root owner',async t=>{
 const f=await fixture(t);await save(f.attemptsDir,record('complete'));
 const uid=process.getuid(),home=homedir();
 const nativeRead=fs.readFile.bind(fs),nativeStat=fs.lstat.bind(fs);
 let mapping=uid+' '+uid+' 1\n',overflowText='65534\n',badOwner=null,badMode=null,badUid=65534;
 t.mock.method(fs,'readFile',async(path,...args)=>{
  if(path==='/proc/self/uid_map')return mapping;
  if(path==='/proc/sys/kernel/overflowuid')return overflowText;
  return nativeRead(path,...args);
 });
 t.mock.method(fs,'lstat',async(path,...args)=>{
  const s=await nativeStat(path,...args);
  // Simulate the actual systemd namespace: host-root ancestors are unmapped,
  // but this user and the owner-only attempt store retain their identities.
  if(path==='/'||path==='/home')s.uid=65534;
  if(path===badOwner)s.uid=badUid;
  if(path===badMode)s.mode|=0o020;
  return s;
 });
 assert.equal(attemptSnapshot(await loadLatestAttempt(f.attemptsDir),NOW).status,'complete');
 const before=await nativeRead(join(f.attemptsDir,'latest.json'),'utf8');
 let called=false;
 await assert.rejects(scanAttempt({attemptsDir:f.attemptsDir,runScan:async()=>{called=true;}}),/Scan attempt/);
 assert.equal(called,false);assert.equal(await nativeRead(join(f.attemptsDir,'latest.json'),'utf8'),before);
 assert.deepEqual(await fs.readdir(f.attemptsDir),['latest.json']);
 // An overflow value alone, ordinary/full mappings, shifted/multi-user maps,
 // malformed proc evidence and configured overflow mismatch cannot enable it.
 for(const invalid of ['0 0 4294967295\n',uid+' 0 1\n',uid+' '+uid+' 2\n',uid+' '+uid+' 1\n0 0 1\n','invalid','']) {
  mapping=invalid;assert.equal(await loadLatestAttempt(f.attemptsDir),null);
 }
 mapping=uid+' '+uid+' 1\n';
 for(const invalid of ['12345\n','invalid',String(uid),'4294967296']) {overflowText=invalid;assert.equal(await loadLatestAttempt(f.attemptsDir),null);}
 overflowText='65534\n';
 // Unknown owners may never cross the existing current-user-owned HOME
 // boundary. All writable ancestors still fail closed, even above HOME.
 for(const path of [home,f.base]) {badOwner=path;assert.equal(await loadLatestAttempt(f.attemptsDir),null);}
 badOwner='/home';badUid=12345;assert.equal(await loadLatestAttempt(f.attemptsDir),null);
 badOwner=null;badUid=65534;
 for(const path of ['/','/home',home,f.base]) {badMode=path;assert.equal(await loadLatestAttempt(f.attemptsDir),null);}
 badMode=null;
 const link=join(f.base,'linked-attempts');await fs.symlink(f.attemptsDir,link);
 assert.equal(await loadLatestAttempt(link),null);
 assert.equal(attemptSnapshot(await loadLatestAttempt(f.attemptsDir),NOW).status,'complete');
 await unchanged(f);
});
