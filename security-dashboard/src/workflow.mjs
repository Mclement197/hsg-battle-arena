import {pathToFileURL} from 'node:url';
import {DATA} from './scan.mjs';
import {openArtifacts} from './artifacts.mjs';
import {publicSnapshot,fingerprint,SCANNER_MANIFEST} from './model.mjs';
import {reportScan} from './reports.mjs';
// Routing labels, not commands or filesystem paths. Finding prose never selects work.
function target(i){
 if(i.kind==='configuration'&&i.source==='configuration'&&i.component==='runtime')return 'runtime-policy-review';
 if(i.kind==='sast'&&i.source==='sast'&&['game','usage','architecture','security'].includes(i.component))return 'code-review';
 if(i.kind==='dependency'&&i.source==='dependencies:'+i.component&&['game','usage','architecture','security'].includes(i.component))return 'dependency-review';
 if(i.kind==='secret'&&i.source==='secrets')return 'credential-review';
 if(i.kind==='monitoring'&&i.source==='monitoring')return 'measurement-review';
 return 'manual-review';
}
export function workflowSnapshot(state,now=Date.now()){
 if(!Array.isArray(state?.incidents)||state.incidents.length>10000||!Array.isArray(state.runs)||state.runs.length>500)throw new Error('Workflow budget or ledger invalid');
 const publicState=publicSnapshot(state,now),counts={pending:0,actionable:0,blocked:0,informational:0,recovered:0};
 let missingReviewedDisposition=0;
 const items=publicState.incidents.map((i,index)=>{
  const raw=state.incidents[index];
  if(!i.id||fingerprint(raw)!==i.id)throw new Error('Invalid workflow incident identity');
  const observed=state.runs.findLast(r=>Array.isArray(r.findings)&&r.findings.some(f=>fingerprint(f)===i.id)&&reportScan(state.runs,r.id,raw.source,SCANNER_MANIFEST.sources));
  const current=i.report.currentEpisode===true,active=i.status!=='resolved';
  const bucket=!active?'recovered':!current?'pending':i.report.workflowStatus==='blocked'?'blocked':i.report.workflowStatus==='informational'?'informational':'actionable';
  counts[bucket]++;
  if(active&&i.severity!=='info'&&!current)missingReviewedDisposition++;
  return {incidentId:i.id,observedRunId:observed?.id||null,source:i.source,kind:i.kind,component:i.component,severity:i.severity,lifecycle:i.status,workflowStatus:i.report.workflowStatus,currentEpisode:current,bucket,target:target(raw),summary:i.report.finding.summary,blocker:i.report.blocker};
 });
 return {schemaVersion:1,generatedAt:publicState.generatedAt,runId:publicState.run?.id||null,counts,check:{ok:missingReviewedDisposition===0,missingReviewedDisposition,meaning:'Checks current reviewed dispositions only; unresolved actionable and blocked findings remain open. Not proof of a fix or a clean scan.'},items};
}
export async function loadWorkflow({dataDir=DATA,now=Date.now()}={}){
 // No lock creation, chmod, archive, scheduler readback, subprocess or state mutation.
 const store=await openArtifacts(dataDir,{create:false});
 try{return workflowSnapshot(JSON.parse(await store.read('state.json')),now);}finally{await store.close();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const args=process.argv.slice(2);if(args.length>1||args.length===1&&args[0]!=='--check')throw new Error();
  const work=await loadWorkflow();console.log(JSON.stringify(work));
  if(args[0]==='--check'&&!work.check.ok)process.exitCode=1;
 }catch{console.error('Workflow evidence unavailable or invalid; no scan, report or remediation was run.');process.exitCode=2;}
}
