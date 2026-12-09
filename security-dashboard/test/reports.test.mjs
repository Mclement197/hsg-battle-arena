import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,stat,readdir,rm,symlink} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {createServer,request} from 'node:http';
import {reconcile,publicSnapshot,recordRunAssessment} from '../src/model.mjs';
import {prepareReport,ingestReport} from '../src/report-ingest.mjs';
import {commitLink,sha} from '../src/reports.mjs';
import {command,atomic,acquireLock} from '../src/scan.mjs';
import {securityHandler} from '../src/handler.mjs';
const t0='2026-11-10T09:00:00.000Z',t1='2026-11-10T09:05:00.000Z',t2='2026-11-10T09:10:00.000Z',now=Date.parse('2026-11-10T10:00:00Z');
const finding={source:'sast',kind:'sast',component:'security',key:'private-location',severity:'high',confidence:'medium',evidence:{private:'SECRET_PRIVATE_CANARY'}};
function fixture({source=finding,closed=true}={}){
 const before={id:randomUUID(),startedAt:t0,finishedAt:t0,commit:'a'.repeat(40),dirty:false,scans:[{id:source.source,category:source.source,status:'ok',completedAt:t0}],findings:[source],metrics:{}};
 let state=reconcile(null,before).state;
 if(closed)state=reconcile(state,{id:randomUUID(),startedAt:t1,finishedAt:t2,commit:'b'.repeat(40),dirty:false,scans:[{id:source.source,category:source.source,status:'ok',completedAt:t2},{id:'tests',category:'tests',status:'ok',completedAt:t2}],findings:[],metrics:{tests:{passed:5,failed:0,skipped:0,passPercent:100}}}).state;
 const input={schemaVersion:1,incidentId:state.incidents[0].id,observedRunId:before.id,verificationRunId:closed?state.latestRun.id:null,reviewed:true,disposition:'applied',mode:'operational',findingCode:source.kind,actions:[{code:'restored-scanner',at:t1}],changes:[{component:'security',code:'scanner-capability'}],commits:[],checks:closed?[{runId:state.latestRun.id,source:source.source}]:[]};
 return {state,input};
}
async function temp(t){const path=await mkdtemp(join(tmpdir(),'incident-report-'));t.after(()=>rm(path,{recursive:true,force:true}));return path;}
async function git(root,...args){const r=await command('git',args,{cwd:root});assert.equal(r.code,0);return r.stdout.trim();}
async function repo(t){
 const root=await temp(t);await git(root,'init','-q');await mkdir(join(root,'security-dashboard'));
 await writeFile(join(root,'security-dashboard','test.mjs'),'before');await git(root,'add','.');
 const commit=async()=>{await git(root,'-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','fixture');return git(root,'rev-parse','HEAD');};
 const before=await commit();await writeFile(join(root,'security-dashboard','test.mjs'),'after');await git(root,'add','.');const after=await commit();
 return {root,before,after};
}
async function attach(state,input,options={}){state.incidents[0].remediationReport=await prepareReport(state,input,{now,...options});return publicSnapshot(state,now).incidents[0].report;}
test('legacy resolved incidents do not imply a recorded fix, commit or score gain',()=>{
 const {state}=fixture();const p=publicSnapshot(state,now).incidents[0];
 assert.equal(p.status,'resolved');assert.equal(p.report.status,'resolved-unattributed');assert.equal(p.report.message,'No fix recorded');assert.deepEqual(p.report.commits,[]);assert.deepEqual(p.report.actions,[]);assert.equal(p.report.scoreComparison,null);
});
test('reviewed operational report derives exact scoped verification without inventing a code commit',async()=>{
 const {state,input}=fixture();const report=await attach(state,input);
 assert.equal(report.status,'fixed-verified');assert.equal(report.mode,'operational');assert.equal(report.commits.length,0);assert.equal(report.sourceRevision,'a'.repeat(40));assert.equal(report.checks[0].at,t2);assert.equal(report.checks[0].result,'passed');assert.equal(report.scoreComparison,null);
});
test('prepared and applied-but-open reports never resolve an incident; accepted risk stays active',async()=>{
 const {state,input}=fixture({closed:false});input.disposition='prepared';input.actions=[{code:'prepared-change',at:t1}];
 assert.equal((await attach(state,input)).status,'fix-prepared');assert.equal(state.incidents[0].status,'open');
 input.disposition='applied';input.actions=[{code:'restored-scanner',at:t1}];state.incidents[0].status='accepted-risk';
 assert.equal((await attach(state,input)).status,'fix-prepared');assert.equal(state.incidents[0].status,'accepted-risk');
});
test('full Git commit identity separates source from fix but mutable scan never verifies code resolution',async t=>{
 const {root,before,after}=await repo(t),{state,input}=fixture();
 state.runs[0].commit=before;state.latestRun.commit=after;
 Object.assign(input,{mode:'code',findingCode:'unsafe-html',actions:[{code:'applied-code-change',at:t1}],changes:[{component:'security',code:'safe-html-rendering'}],commits:[{sha:after}],checks:[...input.checks,{runId:state.latestRun.id,source:'tests'}]});
 let report=await attach(state,input,{root});assert.equal(report.status,'fix-prepared');assert.equal(report.commits[0].sha,after);assert.equal(report.commits[0].url,null);assert.equal(report.sourceRevision,before);assert.notEqual(report.sourceRevision,report.commits[0].sha);
 state.latestRun.dirty=true;report=await attach(state,input,{root});assert.equal(report.status,'fix-prepared');
 state.latestRun.dirty=false;input.checks.pop();report=await attach(state,input,{root});assert.equal(report.status,'fix-prepared');
});
test('abbreviated nonexistent unrelated source-identical SHAs and uncovered components are rejected',async t=>{
 const {root,before,after}=await repo(t),{state,input}=fixture();state.runs[0].commit=before;state.latestRun.commit=after;
 Object.assign(input,{mode:'code',findingCode:'unsafe-html',actions:[{code:'applied-code-change',at:t1}],changes:[{component:'security',code:'safe-html-rendering'}],commits:[{sha:after}]});
 for(const bad of [after.slice(0,12),'f'.repeat(40),before,'--help','https://private.invalid/token']){const badInput=structuredClone(input);badInput.commits=[{sha:bad}];await assert.rejects(prepareReport(state,badInput,{root,now}));}
 input.changes=[{component:'game',code:'safe-html-rendering'}];await assert.rejects(prepareReport(state,input,{root,now}));
 assert.equal(sha('A'.repeat(40)),null);
});
test('public projection recursively drops scanner prose raw changes paths commands links and prototype keys',async()=>{
 const {state,input}=fixture();await attach(state,input);const r=state.incidents[0].remediationReport;
 Object.assign(r,{title:'SECRET_PRIVATE_CANARY',diff:'SECRET_PRIVATE_CANARY',remote:'https://token@private.invalid/repo'});
 r.actions.push({code:'SECRET_PRIVATE_CANARY',at:t1},{code:'constructor',at:t1});r.changes.push({component:'security',code:'SECRET_PRIVATE_CANARY'});
 r.commits=[{sha:'SECRET_PRIVATE_CANARY',verified:true,url:'https://private.invalid'}];r.checks.push({source:'SECRET_PRIVATE_CANARY',runId:state.latestRun.id});
 const body=JSON.stringify(publicSnapshot(state,now));assert.doesNotMatch(body,/SECRET_PRIVATE_CANARY|private.invalid|private-location|constructor/);
 r.findingCode='constructor';assert.equal(publicSnapshot(state,now).incidents[0].report.message,'No fix recorded');
 for(const url of ['https://token@github.com/a/b','https://github.com/a/private','javascript:alert(1)','constructor','https://github.com.evil/a/b'])assert.equal(commitLink(url,'b'.repeat(40)),null);
});
test('unreviewed arbitrary text unknown keys unsafe URLs and fabricated checks are rejected at ingestion',async()=>{
 const {state,input}=fixture();
 for(const mutate of [v=>v.reviewed=false,v=>v.summary='SECRET_PRIVATE_CANARY',v=>v.findingCode='SECRET_PRIVATE_CANARY',v=>v.actions[0].command='SECRET_PRIVATE_CANARY',v=>v.actions[0].at='2099-01-01',v=>v.checks[0].result='passed',v=>v.checks[0].runId=randomUUID(),v=>v.commits=[{sha:'b'.repeat(40),repository:'https://token@private.invalid'}]]){
  const v=structuredClone(input);mutate(v);await assert.rejects(prepareReport(state,v,{now}));
 }
});
test('failed source, test failures, pre-action checks, recurrence and changed findings invalidate verification',async()=>{
 const {state,input}=fixture();await attach(state,input);
 for(const mutate of [s=>s.latestRun.scans[0].status='failed',s=>s.latestRun.scans[0].completedAt=t0,s=>s.incidents[0].status='open',s=>s.latestRun.findings=[finding],s=>s.incidents[0].history.push({event:'reopened',at:'2026-11-10T09:20:00Z',runId:randomUUID()}),s=>s.incidents[0].history.push({event:'changed',at:'2026-11-10T09:20:00Z',runId:randomUUID()})]){
  const s=structuredClone(state);mutate(s);assert.notEqual(publicSnapshot(s,now).incidents[0].report.status,'fixed-verified');
 }
 const s=structuredClone(state);s.latestRun.scans.push({id:'coverage',category:'coverage',status:'failed',completedAt:t2});s.incidents[0].remediationReport.checks.push({source:'coverage',runId:s.latestRun.id,result:'passed'});
 assert.equal(publicSnapshot(s,now).incidents[0].report.status,'fix-prepared');
 assert.equal(publicSnapshot(s,now).incidents[0].report.checks.at(-1).result,'failed');
});
test('scores publish only recorded comparable contemporaneous measurements and preserve zero',async()=>{
 const {state,input}=fixture();await attach(state,input);
 const measure=(run,value)=>run.assessment={rubricVersion:'1.0.0',at:run.finishedAt,value,confidence:50};
 measure(state.runs[0],0);assert.equal(publicSnapshot(state,now).incidents[0].report.scoreComparison,null);measure(state.latestRun,40);
 let comparison=publicSnapshot(state,now).incidents[0].report.scoreComparison;assert.equal(comparison.before.value,0);assert.equal(comparison.after.value,40);assert.match(comparison.method,/not causal attribution/);
 state.latestRun.assessment.rubricVersion='2';assert.equal(publicSnapshot(state,now).incidents[0].report.scoreComparison,null);
});
test('durable ingestion locks atomically persists private revisions and survives scan reconciliation',async t=>{
 const dataDir=await temp(t),{state,input}=fixture();await atomic(join(dataDir,'state.json'),state);
 const release=await acquireLock(dataDir);await assert.rejects(ingestReport(input,{dataDir,now}),/already running/);await release();
 const result=await ingestReport(input,{dataDir,now});assert.equal(result.status,'fixed-verified');
 const stored=JSON.parse(await readFile(join(dataDir,'state.json'))),archive=join(dataDir,'incident-reports',result.id+'.json');
 assert.equal(JSON.parse(await readFile(archive)).incidentId,input.incidentId);assert.equal((await stat(archive)).mode&0o777,0o600);assert.equal((await stat(join(dataDir,'incident-reports'))).mode&0o777,0o700);
 assert.equal(JSON.parse(await readFile(join(dataDir,'public.json'))).incidents[0].report.status,'fixed-verified');
 const later=reconcile(stored,{...stored.latestRun,id:randomUUID(),finishedAt:'2026-11-10T09:30:00Z'}).state;
 assert.equal(later.incidents[0].remediationReport.id,result.id);
 await ingestReport(input,{dataDir,now});assert.equal((await readdir(join(dataDir,'incident-reports'))).length,2);
});
test('report archive symlinks fail closed without modifying the ledger',async t=>{
 const dataDir=await temp(t),outside=await temp(t),{state,input}=fixture();await atomic(join(dataDir,'state.json'),state);await symlink(outside,join(dataDir,'incident-reports'));
 await assert.rejects(ingestReport(input,{dataDir,now}));assert.equal(JSON.parse(await readFile(join(dataDir,'state.json'))).incidents[0].remediationReport,undefined);assert.deepEqual(await readdir(outside),[]);
});
test('real HTTP summary exposes reviewed report contract, never a mutation or private archive endpoint',async t=>{
 const dataDir=await temp(t),{state,input}=fixture();await atomic(join(dataDir,'state.json'),state);await ingestReport(input,{dataDir,now});
 const handler=securityHandler({loadState:async()=>JSON.parse(await readFile(join(dataDir,'state.json'))),now:()=>now,loadScheduler:async()=>null});
 const server=createServer(async(req,res)=>{if(!await handler(req,res)){res.writeHead(404);res.end();}});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();}));
 const url='http://127.0.0.1:'+server.address().port;
 const read=(path,method='GET')=>new Promise((resolve,reject)=>{const req=request(url+path,{method},res=>{let body='';res.on('data',data=>body+=data);res.on('end',()=>resolve({status:res.statusCode,body}));});req.on('error',reject);req.end();});
 const r=await read('/security/api/summary');assert.equal(r.status,200);assert.doesNotMatch(r.body,/SECRET_PRIVATE_CANARY|private-location/);assert.equal(JSON.parse(r.body).incidents[0].report.status,'fixed-verified');
 assert.equal((await read('/security/incident-reports/test.json')).status,404);assert.equal((await read('/security/api/reports','POST')).status,405);
});

test('future run measurements persist actual rubric values without backfilling older runs',()=>{
 const {state}=fixture();assert.equal(state.runs[0].assessment,undefined);
 const assessment=recordRunAssessment(state);assert.deepEqual(assessment,{rubricVersion:'1.0.0',at:t2,value:30,confidence:30});assert.equal(state.runs.at(-1).assessment,assessment);assert.equal(state.runs[0].assessment,undefined);
 state.latestRun.finishedAt='invalid';assert.throws(()=>recordRunAssessment(state));
});
test('uncommitted code work is recorded honestly and cannot become verified or operational',async()=>{
 const {state,input}=fixture();Object.assign(input,{mode:'code',findingCode:'unsafe-html',actions:[{code:'applied-code-change',at:t1}],changes:[{component:'security',code:'safe-html-rendering'}],commits:[]});
 const report=await attach(state,input);assert.equal(report.status,'fix-prepared');assert.equal(report.mode,'code');assert.deepEqual(report.commits,[]);
 input.mode='operational';await assert.rejects(prepareReport(state,input,{now}));
});
test('monitoring context identifies only exact known sources, never scanner prose',()=>{
 const source={...finding,source:'monitoring',kind:'monitoring',component:'monitoring',key:'sast'};
 const {state}=fixture({source,closed:false});assert.match(publicSnapshot(state,now).incidents[0].report.finding.summary,/sast evidence source did not complete/);
 state.incidents[0].key='SECRET_PRIVATE_CANARY';assert.doesNotMatch(JSON.stringify(publicSnapshot(state,now)),/SECRET_PRIVATE_CANARY/);
});
test('every changed component of a multi-component commit must be declared; mixed repository-wide commits fail closed',async t=>{
 const {root,before}=await repo(t);await mkdir(join(root,'game'));await writeFile(join(root,'game','test.mjs'),'game');await writeFile(join(root,'security-dashboard','test.mjs'),'more');await git(root,'add','.');await git(root,'-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','two components');
 const commit=await git(root,'rev-parse','HEAD'),{state,input}=fixture();state.runs[0].commit=before;state.latestRun.commit=commit;
 Object.assign(input,{mode:'code',findingCode:'unsafe-html',actions:[{code:'applied-code-change',at:t1}],changes:[{component:'security',code:'safe-html-rendering'}],commits:[{sha:commit}]});
 await assert.rejects(prepareReport(state,input,{root,now}));input.changes.push({component:'game',code:'safe-html-rendering'});assert.equal((await prepareReport(state,input,{root,now})).commits.length,1);
 await writeFile(join(root,'README.md'),'mixed');await git(root,'add','.');await git(root,'-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','outside apps');input.commits=[{sha:await git(root,'rev-parse','HEAD')}];await assert.rejects(prepareReport(state,input,{root,now}));
});

test('review P1: mutable-tree scan metadata never proves immutable scanned code revision',async t=>{
 const {root,before,after}=await repo(t),{state,input}=fixture();state.runs[0].commit=before;state.latestRun.commit=after;
 Object.assign(input,{mode:'code',findingCode:'unsafe-html',actions:[{code:'applied-code-change',at:t1}],changes:[{component:'security',code:'safe-html-rendering'}],commits:[{sha:after}],checks:[...input.checks,{runId:state.latestRun.id,source:'tests'}]});
 const report=await attach(state,input,{root});assert.equal(report.status,'fix-prepared');assert.match(report.message,/immutable.*provenance.*unavailable/i);assert.equal(state.incidents[0].remediationReport.codeRevisionVerified,undefined);
});
test('review P2: applied uncommitted action describes owner attestation, not verified commit references',async()=>{
 const {state,input}=fixture();Object.assign(input,{mode:'code',actions:[{code:'applied-code-change',at:t1}],changes:[{component:'security',code:'safe-html-rendering'}],commits:[]});
 const report=await attach(state,input);assert.match(report.actions[0].summary,/owner.attested/i);assert.doesNotMatch(report.actions[0].summary,/verified commit/);assert.equal(report.status,'fix-prepared');
});
test('review P2: stale codeRevisionVerified cache cannot elevate changed retained run metadata',async()=>{
 const {state,input}=fixture();await attach(state,input);const record=state.incidents[0].remediationReport;Object.assign(record,{mode:'code',codeRevisionVerified:true,commits:[{sha:'b'.repeat(40),verified:true}]});
 for(const mutate of [()=>{},s=>s.latestRun.dirty=true,s=>s.latestRun.commit='a'.repeat(40),s=>s.latestRun.scans[0].category='configuration']){const s=structuredClone(state);mutate(s);s.latestRun={...state.latestRun,id:randomUUID()};assert.notEqual(publicSnapshot(s,now).incidents[0].report.status,'fixed-verified');}
});
test('review P2: operational verification rejects malformed historical scanner inventory at projection and ingestion',async()=>{
 const {state,input}=fixture();await attach(state,input);assert.equal(publicSnapshot(state,now).incidents[0].report.status,'fixed-verified');
 for(const mutate of [s=>s.latestRun.scans[0].category='configuration',s=>s.latestRun.scans.push({...s.latestRun.scans[0]}),s=>s.latestRun.scans[1].category='configuration',s=>s.runs[0].scans[0].category='configuration',s=>s.latestRun.scans.push({id:'unknown-source',category:'sast',status:'ok',completedAt:t2}),s=>s.latestRun.scans[0].status='invented-status',s=>s.runs.push({...s.runs.at(-1)})]){
  const s=structuredClone(state);mutate(s);
  // Keep the current public inventory valid so this exercises historical report validation, not HTTP 503.
  s.latestRun={...state.latestRun,id:randomUUID()};
  assert.notEqual(publicSnapshot(s,now).incidents[0].report.status,'fixed-verified');
  await assert.rejects(prepareReport(s,input,{now}));
 }
});
