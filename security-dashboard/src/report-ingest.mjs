import {promises as fs,constants as C} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {DATA,ROOT,command,withScanLock} from './scan.mjs';
import {fingerprint,publicSnapshot,SCANNER_MANIFEST} from './model.mjs';
import {loadScheduling} from './scheduling.mjs';
import {FINDINGS,ACTIONS,CHANGES,REPORT_COMPONENTS,PUBLIC_REPOSITORIES,sha,runId,timestamp,checkSources,reportScan,REVIEW_DISPOSITIONS,validReview,reportIsCurrent} from './reports.mjs';
const own=(o,k)=>typeof k==='string'&&Object.hasOwn(o,k);
const requireValue=(v)=>{if(!v)throw new Error('Invalid reviewed incident report');};
function object(value,keys){requireValue(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(k=>keys.includes(k)));}
function list(value,max){requireValue(Array.isArray(value)&&value.length<=max);return value;}
const appPaths={game:'game/',usage:'usage-dashboard/',architecture:'architecture-dashboard/',security:'security-dashboard/'};
async function git(root,args){const r=await command('git',args,{cwd:root,timeout:5000});requireValue(r.code===0&&!r.failed);return r.stdout;}
async function ancestor(root,a,b){const r=await command('git',['merge-base','--is-ancestor',a,b],{cwd:root,timeout:5000});return r.code===0&&!r.failed;}
// Local owner-reviewed input only. This function never runs a scan, fix, test command or deployment.
export async function prepareReport(state,input,{root=ROOT,now=Date.now()}={}){
 object(input,['schemaVersion','incidentId','observedRunId','verificationRunId','reviewed','disposition','mode','findingCode','actions','changes','commits','checks','blocker']);
 requireValue(input.schemaVersion===1&&input.reviewed===true&&typeof input.incidentId==='string'&&/^[a-f0-9]{64}$/.test(input.incidentId));
 const incident=state.incidents?.find(i=>i.id===input.incidentId),runs=state.runs||[],observed=runs.find(r=>r.id===input.observedRunId);
 requireValue(incident&&runId(input.observedRunId)&&observed&&reportScan(runs,observed.id,incident.source,SCANNER_MANIFEST.sources)&&observed.findings?.some(f=>fingerprint(f)===incident.id));
 requireValue(own(FINDINGS,input.findingCode)&&FINDINGS[input.findingCode].kind===incident.kind&&['code','operational','review'].includes(input.mode)&&['prepared','applied',...REVIEW_DISPOSITIONS].includes(input.disposition));
 const notFuture=t=>timestamp(t)&&Date.parse(t)<=now&&Date.parse(t)>=Date.parse(observed.finishedAt);
 requireValue(notFuture(observed.finishedAt)&&reportIsCurrent(incident,input,runs));
 const actions=list(input.actions,20).map(a=>{object(a,['code','at']);requireValue(own(ACTIONS,a.code)&&notFuture(a.at));return {code:a.code,at:timestamp(a.at)};});
 const changes=list(input.changes,20).map(c=>{object(c,['code','component']);requireValue(own(CHANGES,c.code)&&REPORT_COMPONENTS.includes(c.component));return {code:c.code,component:c.component};});
 requireValue(actions.every((a,n)=>!n||Date.parse(a.at)>=Date.parse(actions[n-1].at)));
 if(input.mode==='review')requireValue(validReview(input,incident));
 else requireValue(changes.length>0&&!REVIEW_DISPOSITIONS.includes(input.disposition)&&input.blocker==null);
 if(input.disposition==='prepared')requireValue(actions.every(a=>['reviewed-finding','prepared-change'].includes(a.code)));
 if(input.disposition==='applied')requireValue(actions.some(a=>!['reviewed-finding','prepared-change'].includes(a.code)));
 if(input.mode==='operational'){
  requireValue(!actions.some(a=>a.code==='applied-code-change'));
  requireValue(changes.every(c=>['artifact-permissions','scanner-capability','connector-version','credential-replacement'].includes(c.code)));
 }else if(input.mode==='code'&&input.disposition==='applied')requireValue(actions.some(a=>a.code==='applied-code-change'));
 const commits=[];
 for(const c of list(input.commits,10)){
  object(c,['sha','repository']);requireValue(input.mode==='code'&&sha(c.sha)&&!commits.some(v=>v.sha===c.sha)&&(!c.repository||own(PUBLIC_REPOSITORIES,c.repository)));
  requireValue((await git(root,['cat-file','-t',c.sha])).trim()==='commit'&&await ancestor(root,c.sha,'HEAD'));
  // A scan source revision is not a fix commit. The fix must descend from the observed source.
  requireValue(sha(observed.commit)&&c.sha!==observed.commit&&await ancestor(root,observed.commit,c.sha));
  const paths=(await git(root,['diff-tree','--root','--no-commit-id','--name-only','-r','-z',c.sha])).split('\0').filter(Boolean);
  requireValue(paths.length>0&&paths.every(p=>!p.startsWith('/')&&!p.split('/').includes('..')));
  commits.push({sha:c.sha,repository:c.repository||null,verified:true,paths});
 }
 if(input.mode==='code'){
  requireValue(changes.every(change=>own(appPaths,change.component)));
  // With no commit, summaries remain attested and verification cannot pass. Never invent a SHA.
  if(commits.length){
   // Account for every changed path at component level; raw paths remain private.
   const covered=p=>changes.some(change=>p.startsWith(appPaths[change.component]));
   requireValue(commits.every(c=>c.paths.every(covered)));
   requireValue(changes.every(change=>commits.some(c=>c.paths.some(p=>p.startsWith(appPaths[change.component])))));
  }
 }else requireValue(commits.length===0);
 const checks=list(input.checks,30).map(c=>{
  object(c,['runId','source']);requireValue(runId(c.runId)&&checkSources.includes(c.source));
  const evidence=reportScan(runs,c.runId,c.source,SCANNER_MANIFEST.sources);requireValue(evidence);
  const {run,scan}=evidence;
  requireValue(notFuture(scan.completedAt));
  let result=scan.status==='ok'?'passed':scan.status==='failed'?'failed':'unavailable';
  if(c.source==='tests'&&result==='passed'&&!(run.metrics?.tests?.passed>0&&run.metrics?.tests?.failed===0))result='unavailable';
  return {source:c.source,runId:c.runId,result,at:timestamp(scan.completedAt)};
 });
 const verification=input.verificationRunId?runs.find(r=>r.id===input.verificationRunId):null;
 requireValue(!input.verificationRunId||runId(input.verificationRunId)&&verification&&reportScan(runs,verification.id,incident.source,SCANNER_MANIFEST.sources)&&notFuture(verification.finishedAt));
 if(verification)requireValue(actions.every(a=>Date.parse(a.at)<=Date.parse(verification.finishedAt)));
 // No code-verification cache: current scans have no immutable scanned-tree provenance.
 return {schemaVersion:1,id:randomUUID(),provenance:'reviewed-local-report-v1',recordedAt:new Date(now).toISOString(),incidentId:incident.id,observedRunId:observed.id,verificationRunId:verification?.id||null,disposition:input.disposition,mode:input.mode,findingCode:input.findingCode,actions,changes,commits,checks,...(input.disposition==='blocked'?{blocker:{code:input.blocker.code,nextStep:input.blocker.nextStep,owner:input.blocker.owner}}:{})};
}
export async function ingestReport(input,{dataDir=DATA,root=ROOT,now=Date.now()}={}){
 return withScanLock(dataDir,async(_lease,store)=>{
  const state=JSON.parse(await store.read('state.json'));
  const report=await prepareReport(state,input,{root,now});
  const incident=state.incidents.find(i=>i.id===report.incidentId);
  incident.remediationReport=report;
  // Append-only private revisions survive later review updates; no historical backfill.
  await store.directory('incident-reports',{create:true});
  await store.write('incident-reports/'+report.id+'.json',JSON.stringify(report,null,2)+'\n');
  const snapshot=publicSnapshot(state,now,await loadScheduling(dataDir));
  await store.atomic('state.json',state);
  await store.atomic('public.json',snapshot);
  return {id:report.id,incidentId:incident.id,status:snapshot.incidents.find(i=>i.id===incident.id).report.status};
 });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  if(process.argv.length!==3)throw new Error();
  const fd=await fs.open(process.argv[2],C.O_RDONLY|C.O_NOFOLLOW|C.O_NONBLOCK);
  let input;try{const stat=await fd.stat();if(!stat.isFile()||stat.uid!==process.getuid()||stat.mode&0o077||stat.size>65536)throw new Error();input=JSON.parse(await fd.readFile('utf8'));}finally{await fd.close();}
  console.log(JSON.stringify(await ingestReport(input)));
 }catch{console.error('Report ingestion rejected; review the private input, evidence, Git references and scan lock. No remediation was run.');process.exitCode=2;}
}
