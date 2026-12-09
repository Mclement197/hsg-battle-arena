import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {remediationWorkflow,workflowCounts,renderWorkflowSummary,renderLatestAttempt,renderIncidentReport,filterIncidents,severityDistribution,scanDistribution} from '../public/app.js';
class Node{
 constructor(tag){this.tagName=tag;this.children=[];this.textContent='';this.attributes={};}
 append(...nodes){this.children.push(...nodes);}
 setAttribute(key,value){this.attributes[key]=value;}
 set innerHTML(_){throw new Error('Unsafe HTML insertion');}
}
const flatten=node=>[node,...node.children.flatMap(flatten)];
const text=node=>flatten(node).map(n=>n.textContent).join(' ');
function render(fn,...args){globalThis.document={createElement:tag=>new Node(tag)};try{return fn(...args);}finally{delete globalThis.document;}}
const recordedAt='2026-12-04T10:00:00Z';
const blocked={workflowStatus:'blocked',status:'blocked',currentEpisode:true,mode:'review',disposition:'blocked',recordedAt,finding:{summary:'Issue',impact:'Impact'},actions:[{summary:'Reviewed finding',at:recordedAt}],changes:[],commits:[],blocker:{summary:'Needs owner approval',nextStepSummary:'Approve scoped policy',ownerLabel:'Runtime owner'}};
test('new workflow vocabulary separates detection from triage and verified operational work',()=>{
 for(const [status,label] of Object.entries({'awaiting-triage':'Needs review','reviewed-in-progress':'In progress — reviewed',blocked:'Blocked',informational:'Informational — reviewed','fix-prepared':'In progress — fix prepared','applied-unverified':'Action applied — unverified','code-applied-unverified':'Code applied — unverified','verified-operational-fix':'Verified — operational fix','resolved-without-attributed-fix':'Resolved — no attributed fix'}))assert.equal(remediationWorkflow({workflowStatus:status}).label,label);
 assert.equal(remediationWorkflow({},'resolved').status,'resolved-without-attributed-fix');
 assert.equal(remediationWorkflow({status:'fixed-verified',mode:'code'}).status,'awaiting-triage');
 assert.equal(remediationWorkflow({status:'open'}).label,'Needs review');
 assert.equal(remediationWorkflow({status:'fix-prepared',mode:'code',disposition:'applied'}).status,'code-applied-unverified');
});
test('legacy verified operational reports take precedence over resolved fallback during backend rollout',()=>{
 const report={status:'fixed-verified',mode:'operational'};
 assert.equal(remediationWorkflow(report,'resolved').status,'verified-operational-fix');
 assert.equal(workflowCounts([{status:'resolved',report}]).verified,1);
 assert.equal(remediationWorkflow({status:'fixed-verified',mode:'code'},'resolved').status,'resolved-without-attributed-fix');
});
test('counts retain zero and informational observations remain active without being failed checks',()=>{
 assert.deepEqual(workflowCounts([]),{needsReview:0,blocked:0,inProgress:0,verified:0,recorded:0});
 assert.equal(flatten(render(renderWorkflowSummary,[])).filter(n=>n.tagName==='dd'&&n.textContent==='0').length,5);
 const incidents=['awaiting-triage','blocked','reviewed-in-progress','code-applied-unverified','verified-operational-fix','informational','resolved-without-attributed-fix'].map((workflowStatus,n)=>({status:n===4||n===6?'resolved':'open',severity:'info',report:{workflowStatus,recordedAt:n?recordedAt:null}}));
 assert.deepEqual(workflowCounts(incidents),{needsReview:1,blocked:1,inProgress:2,verified:1,recorded:6});
 assert.equal(severityDistribution(incidents).info,5);assert.equal(scanDistribution([{category:'configuration',status:'ok',source:'configuration'}]).get('configuration').failed,0);
});
test('review-only reports show issue impact blocker next step owner actual time and no fictitious changes',()=>{
 const body=text(render(renderIncidentReport,blocked));
 for(const expected of ['Issue','Impact','Why blocked','Needs owner approval','Next step','Approve scoped policy','Runtime owner','No remediation performed',new Date(recordedAt).toLocaleString(),'Verification evidence'])assert.ok(body.includes(expected),expected);
 assert.doesNotMatch(body,/Affected components and change summaries|Verified fix commit references|No fix recorded/);
 const old=text(render(renderIncidentReport,{...blocked,currentEpisode:false,workflowStatus:'awaiting-triage'}));assert.match(old,/Needs review/);assert.match(old,/not current-episode/);
});
test('blocker safe descriptions are searchable without altering composed detection filters',()=>{
 const row={title:'Title',source:'configuration',component:'runtime',id:'test',status:'open',severity:'high',lastSeen:'2026-12-04',report:blocked};
 for(const search of ['owner approval','scoped policy','runtime owner'])assert.equal(filterIncidents([row],{search,status:'open',severity:'high',since:'2026-12-04'}).length,1);
 assert.equal(filterIncidents([row],{search:'owner approval',status:'resolved'}).length,0);
});
test('latest attempt reports unknown legacy data and all terminal alerts independently of assessment age',()=>{
 assert.match(text(render(renderLatestAttempt)),/Unknown/);
 for(const status of ['unknown','running','complete','degraded','failed','interrupted']){
  const node=render(renderLatestAttempt,{schemaVersion:1,status,startedAt:recordedAt,finishedAt:status==='running'?null:recordedAt,message:'Reviewed attempt message'}),body=text(node);
  assert.ok(body.includes(new Date(recordedAt).toLocaleString()));assert.match(body,/separate from the last assessment/);
  assert.equal(flatten(node).some(n=>n.attributes.role==='alert'),['degraded','failed','interrupted'].includes(status));
 }
 assert.match(text(render(renderLatestAttempt,{schemaVersion:1,status:'unexpected'})),/Unknown/);
});
test('malicious public strings remain literal text; private extras never render',()=>{
 const malicious='<img src=x onerror=alert(1)>';
 const report=render(renderIncidentReport,{...blocked,finding:{summary:malicious,impact:malicious},blocker:{summary:malicious,nextStepSummary:malicious,ownerLabel:malicious,raw:'PRIVATE_SENTINEL'},actions:[{at:recordedAt,summary:malicious}]});
 assert.ok(text(report).includes(malicious));assert.doesNotMatch(text(report),/PRIVATE_SENTINEL/);assert.equal(flatten(report).filter(n=>n.tagName==='img').length,0);
 const attempt=render(renderLatestAttempt,{schemaVersion:1,status:'failed',message:malicious,raw:'PRIVATE_SENTINEL'});assert.ok(text(attempt).includes(malicious));assert.doesNotMatch(text(attempt),/PRIVATE_SENTINEL/);
});
test('responsive markup preserves native details, existing 44px targets and bounded workflow columns',async()=>{
 const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8'),css=await readFile(new URL('../public/styles.css',import.meta.url),'utf8');
 for(const id of ['latest-attempt','workflow-summary','status'])assert.ok(html.includes('id="'+id+'"'));
 assert.match(html,/Informational observations are not failed checks/);assert.match(html,/Detection status/);
 assert.ok(css.includes('.workflow-counts{display:grid;grid-template-columns:repeat(5,minmax(0,1fr))'));
 assert.ok(css.includes('@media(max-width:760px){.workflow-counts{grid-template-columns:repeat(2,minmax(0,1fr))'));
 assert.match(css,/min-height:44px/);assert.match(css,/.incident-heading{min-width:0;overflow-wrap:anywhere}/);
});
