import test from 'node:test';
import assert from 'node:assert/strict';
import {renderIncidentReport,filterIncidents} from '../public/app.js';
class Node{
 constructor(tag){this.tagName=tag;this.textContent='';this.children=[];}
 append(...nodes){this.children.push(...nodes);}
}
const flatten=node=>[node,...node.children.flatMap(flatten)];
function render(report){globalThis.document={createElement:tag=>new Node(tag)};try{return renderIncidentReport(report);}finally{delete globalThis.document;}}
const text=node=>flatten(node).map(n=>n.textContent).join(' ');
const commit='b'.repeat(40),source='a'.repeat(40);
const report={status:'fix-prepared',message:'Code change recorded; immutable scanned-code provenance unavailable',disposition:'applied',mode:'code',finding:{summary:'Reviewed finding',impact:'Reviewed impact'},sourceRevision:source,recordedAt:'2026-11-10T10:00:00Z',verificationRunId:'b'.repeat(32),actions:[{summary:'Reviewed action',at:'2026-11-10T09:00:00Z'}],changes:[{component:'security',summary:'Reviewed change'}],commits:[{sha:commit,url:null}],checks:[{source:'sast',result:'passed',at:'2026-11-10T09:30:00Z',runId:'b'.repeat(32)}],scoreComparison:{method:'Rubric 1.0.0; not causal attribution',before:{value:0,confidence:50,at:'2026-11-10T08:00:00Z',runId:'a'.repeat(32)},after:{value:40,confidence:60,at:'2026-11-10T09:30:00Z',runId:'b'.repeat(32)}}};
test('detailed report renders finding impact actual actions components checks revisions and measured zero',()=>{
 const node=render(report),body=text(node);
 for(const value of ['Reviewed finding','Reviewed impact','Actions actually taken','Reviewed action','security · Reviewed change',commit,source,'Source revision sampled before scan (not a fix commit)','sast · passed','before: 0 / 100','not causal attribution','Public repository link not approved'])assert.ok(body.includes(value),value);
 assert.equal(flatten(node).filter(n=>n.tagName==='a').length,0);
});
test('legacy report and operational remediation distinguish missing metadata from no code change',()=>{
 const legacy=text(render());assert.match(legacy,/No fix recorded/);assert.match(legacy,/Not recorded/);assert.doesNotMatch(legacy,/fixed-verified|before: 0/);
 const operation=text(render({...report,mode:'operational',commits:[],scoreComparison:null}));assert.match(operation,/No code change — operational remediation/);assert.match(operation,/comparable contemporaneous measurements unavailable/);
 const prepared=text(render({...report,disposition:'prepared'}));assert.match(prepared,/Prepared change summaries \(not verified as applied\)/);
});
test('commit anchors use canonical URLs only and are never built from arbitrary scanner content',()=>{
 for(const url of ['javascript:alert(1)','https://token@github.com/owner/repo/commit/'+commit,'https://github.com.evil/owner/repo/commit/'+commit,'https://private.invalid/commit/'+commit,'https://github.com/owner/repo/commit/'+source])assert.equal(flatten(render({...report,commits:[{sha:commit,url}]})).filter(n=>n.tagName==='a').length,0);
 const url='https://github.com/owner/repo/commit/'+commit,link=flatten(render({...report,commits:[{sha:commit,url}]})).find(n=>n.tagName==='a');assert.equal(link.href,url);assert.equal(link.rel,'noopener noreferrer');
});
test('safe change descriptions and full fix SHA participate in report search',()=>{
 const rows=[{id:'id',title:'Title',component:'security',source:'sast',status:'resolved',severity:'high',report}];
 assert.equal(filterIncidents(rows,{search:commit}).length,1);assert.equal(filterIncidents(rows,{search:'Reviewed change'}).length,1);assert.equal(filterIncidents(rows,{search:'Reviewed impact'}).length,1);assert.equal(filterIncidents(rows,{search:'unrecorded'}).length,0);
});

test('review P2: applied code report without commits says no commit, not no fix',()=>{
 const body=text(render({...report,mode:'code',commits:[]}));assert.match(body,/No commit recorded/);assert.doesNotMatch(body,/No fix recorded/);
});
