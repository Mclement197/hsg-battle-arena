import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,readdir,rm,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {reconcile,publicSnapshot} from '../src/model.mjs';
import {ingestReport,prepareReport} from '../src/report-ingest.mjs';
import {atomic} from '../src/scan.mjs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
const t0='2026-12-01T09:00:00.000Z',t1='2026-12-01T09:05:00.000Z',t2='2026-12-01T09:10:00.000Z',now=Date.parse('2026-12-01T10:00:00.000Z');
const ids=['10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003'];
const finding={source:'configuration',kind:'configuration',component:'runtime',key:'openclaw:plugins.extensions_no_allowlist',severity:'critical',confidence:'high',evidence:{private:'PRIVATE_CANARY https://private.invalid /private/path'}};
const run=(index,findings=[finding],time=t0)=>({id:ids[index],startedAt:time,finishedAt:time,scans:[{id:'configuration',category:'configuration',status:'ok',completedAt:time}],findings,metrics:{}});
function fixture(source=finding){
 const state=reconcile(null,run(0,[source])).state;
 const input={schemaVersion:1,incidentId:state.incidents[0].id,observedRunId:ids[0],verificationRunId:null,reviewed:true,disposition:'blocked',mode:'review',findingCode:'configuration',actions:[{code:'reviewed-finding',at:t1}],changes:[],commits:[],checks:[],blocker:{code:'runtime-policy-approval',nextStep:'request-runtime-approval',owner:'runtime-owner'}};
 return {state,input};
}
async function temp(t){const path=await mkdtemp(join(tmpdir(),'workflow-'));t.after(()=>rm(path,{recursive:true,force:true}));return path;}
async function persist(t,state,input){const dataDir=await temp(t);await atomic(join(dataDir,'state.json'),state);const result=await ingestReport(input,{dataDir,now});return {dataDir,result,state:JSON.parse(await readFile(join(dataDir,'state.json'))),snapshot:JSON.parse(await readFile(join(dataDir,'public.json')))};}
test('ingest -> durable ledger -> public projection records a truthful blocked runtime review without a fix',async t=>{
 const {state,input}=fixture(),saved=await persist(t,state,input),report=saved.snapshot.incidents[0].report;
 assert.equal(report.status,'blocked');assert.equal(report.workflowStatus,'blocked');assert.equal(report.currentEpisode,true);
 assert.equal(report.mode,'review');assert.equal(report.disposition,'blocked');assert.equal(report.blocker.code,'runtime-policy-approval');
 assert.equal(report.blocker.owner,'runtime-owner');assert.equal(report.blocker.nextStep,'request-runtime-approval');
 assert.match(report.finding.summary,/extension allowlist/i);assert.match(report.blocker.summary,/approval/i);
 assert.deepEqual(report.changes,[]);assert.deepEqual(report.commits,[]);assert.equal(report.scoreComparison,null);
 assert.equal(saved.state.incidents[0].status,'open');assert.doesNotMatch(JSON.stringify(saved.snapshot),/PRIVATE_CANARY|private.invalid|extensions_no_allowlist/);
 const archive=join(saved.dataDir,'incident-reports',saved.result.id+'.json');assert.equal((await stat(archive)).mode&0o777,0o600);assert.equal((await readdir(join(saved.dataDir,'incident-reports'))).length,1);
});

test('recovery without an attributed report is not an open report and never an operational fix',()=>{
 const {state}=fixture(),recovered=reconcile(state,run(1,[],t2)).state;
 const report=publicSnapshot(recovered,now).incidents[0].report;
 assert.equal(report.status,'resolved-unattributed');assert.equal(report.workflowStatus,'resolved-without-attributed-fix');assert.equal(report.message,'No fix recorded');assert.equal(report.currentEpisode,false);
});
test('informational observation and reviewed in-progress work are dispositions, never fixes or risk acceptance',async t=>{
 for(const disposition of ['informational','reviewed']){
  const {state,input}=fixture({...finding,key:'openclaw:summary.attack_surface',severity:'info'});
  Object.assign(input,{disposition});delete input.blocker;
  const saved=await persist(t,state,input),report=saved.snapshot.incidents[0].report;
  assert.equal(report.workflowStatus,disposition==='reviewed'?'reviewed-in-progress':'informational');assert.equal(report.currentEpisode,true);assert.match(report.finding.summary,/informational attack-surface inventory/i);
  assert.equal(saved.state.incidents[0].status,'open');assert.deepEqual(report.changes,[]);assert.deepEqual(report.commits,[]);assert.equal(report.verificationRunId,null);
 }
});
test('review contract rejects invented changes, fix or risk claims, unsafe blockers and nonchronological actions',async()=>{
 const {state,input}=fixture();
 for(const mutate of [v=>v.disposition='fixed',v=>v.disposition='resolved',v=>v.disposition='accepted-risk',v=>v.disposition='applied',v=>v.disposition='prepared',v=>v.disposition='informational',v=>v.reviewed=false,v=>v.mode='operational',v=>v.changes=[{component:'runtime',code:'connector-version'}],v=>v.commits=[{sha:'a'.repeat(40)}],v=>v.actions=[],v=>v.actions=[{code:'restored-scanner',at:t1}],v=>v.verificationRunId=ids[0],v=>v.blocker.code='constructor',v=>v.blocker.code='PRIVATE_CANARY',v=>v.blocker.owner='PRIVATE_CANARY',v=>v.blocker.nextStep='PRIVATE_CANARY',v=>v.blocker.detail='PRIVATE_CANARY',v=>delete v.blocker,v=>v.actions=[{code:'reviewed-finding',at:t2},{code:'reviewed-finding',at:t1}],v=>v.actions[0].at='2026-12-01T08:00:00Z',v=>v.actions[0].at='2099-01-01T00:00:00Z',v=>v.checks=[{runId:ids[0],source:'configuration',result:'passed'}]]){
  const value=structuredClone(input);mutate(value);await assert.rejects(prepareReport(state,value,{now}));
 }
});
test('unchanged observations retain review; changed or reopened episodes invalidate it even with identical wall times',async t=>{
 const {state,input}=fixture(),saved=await persist(t,state,input);
 let current=reconcile(saved.state,run(1,[finding],t2)).state;
 assert.equal(publicSnapshot(current,now).incidents[0].report.currentEpisode,true);
 current=reconcile(saved.state,run(1,[{...finding,severity:'high'}],t0)).state;
 let report=publicSnapshot(current,now).incidents[0].report;assert.equal(report.currentEpisode,false);assert.equal(report.workflowStatus,'awaiting-triage');await assert.rejects(prepareReport(current,input,{now}));
 current=reconcile(reconcile(saved.state,run(1,[],t0)).state,run(2,[finding],t0)).state;
 report=publicSnapshot(current,now).incidents[0].report;assert.equal(report.currentEpisode,false);assert.equal(report.workflowStatus,'awaiting-triage');await assert.rejects(prepareReport(current,input,{now}));
 input.observedRunId=ids[2];const refreshed=await persist(t,current,input);assert.equal(refreshed.snapshot.incidents[0].report.currentEpisode,true);
});
test('mutated cached reviews fail closed at public projection without leaking arbitrary strings',async t=>{
 const {state,input}=fixture(),saved=await persist(t,state,input);
 for(const mutate of [r=>r.mode='code',r=>r.disposition='applied',r=>r.actions[0].at='2099-01-01',r=>r.actions.reverse()&&r.actions.push({code:'applied-code-change',at:t1}),r=>r.blocker.owner='PRIVATE_CANARY',r=>r.blocker.code='constructor',r=>r.changes.push({component:'runtime',code:'connector-version'}),r=>r.commits.push({sha:'a'.repeat(40),verified:true})]){
  const current=structuredClone(saved.state);mutate(current.incidents[0].remediationReport);const report=publicSnapshot(current,now).incidents[0].report;
  assert.equal(report.currentEpisode,false);assert.equal(report.workflowStatus,'awaiting-triage');assert.doesNotMatch(JSON.stringify(report),/PRIVATE_CANARY/);
 }
});

test('read-only worklist consumes the real ingested ledger, sanitizes targets, and checks current dispositions not fix claims',async t=>{
 const {workflowSnapshot,loadWorkflow}=await import('../src/workflow.mjs');
 const {state,input}=fixture(),dataDir=await temp(t);await atomic(join(dataDir,'state.json'),state);
 const before=await readFile(join(dataDir,'state.json'),'utf8'),entries=await readdir(dataDir);
 let work=await loadWorkflow({dataDir,now});assert.deepEqual(work.counts,{pending:1,actionable:0,blocked:0,informational:0,recovered:0});assert.equal(work.check.ok,false);assert.equal(work.check.missingReviewedDisposition,1);
 assert.equal(work.items[0].incidentId,input.incidentId);assert.equal(work.items[0].observedRunId,ids[0]);assert.equal(work.items[0].target,'runtime-policy-review');
 assert.equal(await readFile(join(dataDir,'state.json'),'utf8'),before);assert.deepEqual(await readdir(dataDir),entries);
 await ingestReport(input,{dataDir,now});work=await loadWorkflow({dataDir,now});assert.deepEqual(work.counts,{pending:0,actionable:0,blocked:1,informational:0,recovered:0});assert.equal(work.check.ok,true);assert.equal(work.items[0].workflowStatus,'blocked');
 assert.doesNotMatch(JSON.stringify(work),/PRIVATE_CANARY|private.invalid|extensions_no_allowlist|command/);
 const stored=JSON.parse(await readFile(join(dataDir,'state.json'),'utf8'));
 const changed=reconcile(stored,run(1,[{...finding,severity:'high'}],t2)).state;work=workflowSnapshot(changed,now);assert.equal(work.check.ok,false);assert.equal(work.counts.pending,1);assert.equal(work.items[0].observedRunId,ids[1]);
 const recovered=reconcile(stored,run(1,[],t2)).state;work=workflowSnapshot(recovered,now);assert.equal(work.counts.recovered,1);assert.equal(work.check.ok,true);assert.equal(work.items[0].workflowStatus,'resolved-without-attributed-fix');
 const info=fixture({...finding,severity:'info'}).state;work=workflowSnapshot(info,now);assert.equal(work.counts.pending,1);assert.equal(work.check.ok,true);
});

test('worklist distinguishes reviewed actionable work from informational records and never treats either as a completed fix',async t=>{
 const {loadWorkflow}=await import('../src/workflow.mjs');
 for(const disposition of ['reviewed','informational']){
  const {state,input}=fixture({...finding,severity:disposition==='informational'?'info':'critical'});input.disposition=disposition;delete input.blocker;
  const saved=await persist(t,state,input),work=await loadWorkflow({dataDir:saved.dataDir,now});
  assert.equal(work.check.ok,true);assert.equal(work.counts[disposition==='reviewed'?'actionable':'informational'],1);assert.equal(work.counts.recovered,0);assert.equal(work.items[0].lifecycle,'open');
 }
});
test('operational verification needs post-action scoped absence; code attestation never becomes a verified operational fix',async t=>{
 const {state,input}=fixture();const recovered=reconcile(state,{...run(1,[],t2),startedAt:t1}).state;
 Object.assign(input,{disposition:'applied',mode:'operational',verificationRunId:ids[1],actions:[{code:'restored-scanner',at:t1}],changes:[{component:'security',code:'scanner-capability'}],checks:[{source:'configuration',runId:ids[1]}]});delete input.blocker;
 const saved=await persist(t,recovered,input);assert.equal(saved.snapshot.incidents[0].report.workflowStatus,'verified-operational-fix');
 const premature=structuredClone(recovered);premature.runs[1].startedAt=t0;premature.latestRun=premature.runs[1];const early=await persist(t,premature,input);assert.notEqual(early.snapshot.incidents[0].report.status,'fixed-verified');
 const {state:active}=fixture();Object.assign(input,{mode:'code',verificationRunId:null,actions:[{code:'applied-code-change',at:t1}],changes:[{component:'security',code:'reporting-metadata'}],checks:[]});
 const code=await persist(t,active,input);assert.equal(code.snapshot.incidents[0].report.status,'fix-prepared');assert.equal(code.snapshot.incidents[0].report.workflowStatus,'code-applied-unverified');assert.equal(code.state.incidents[0].status,'open');
});
test('workflow CLI is read-only, checks missing review with exit 1, and rejects unrecognized execution arguments',async t=>{
 const home=await temp(t),dataDir=join(home,'.local/share/afp-security');
 const {mkdir}=await import('node:fs/promises');await mkdir(dataDir,{recursive:true,mode:0o700});const {state}=fixture();await atomic(join(dataDir,'state.json'),state);
 const execute=promisify(execFile),script=fileURLToPath(new URL('../src/workflow.mjs',import.meta.url));
 const invoke=async args=>{try{const result=await execute(process.execPath,[script,...args],{env:{...process.env,HOME:home},timeout:5000,maxBuffer:1024*1024});return {...result,code:0};}catch(e){return e;}};
 const before=await readFile(join(dataDir,'state.json'),'utf8'),entries=await readdir(dataDir);
 let result=await invoke([]);assert.equal(result.code,0);assert.equal(JSON.parse(result.stdout).counts.pending,1);
 result=await invoke(['--check']);assert.equal(result.code,1);assert.equal(JSON.parse(result.stdout).check.ok,false);
 result=await invoke(['--fix']);assert.equal(result.code,2);assert.equal(result.stdout,'');assert.match(result.stderr,/no scan, report or remediation/);
 assert.equal(await readFile(join(dataDir,'state.json'),'utf8'),before);assert.deepEqual(await readdir(dataDir),entries);
});
