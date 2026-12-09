// Only source-reviewed vocabulary crosses the public boundary; never scanner prose or paths.
export const FINDINGS = {
 dependency:{kind:'dependency',summary:'A dependency has a vendor-reported security advisory.',impact:'Affected dependency behavior may expose the application; applicability requires private review.'},
 secret:{kind:'secret',summary:'A candidate credential was detected in the bounded source inventory.',impact:'A confirmed exposed credential could permit unauthorized access. Candidate values are withheld.'},
 configuration:{kind:'configuration',summary:'A local runtime configuration check reported a finding.',impact:'The reviewed local control may not provide its intended protection.'},
 monitoring:{kind:'monitoring',summary:'A scoped security evidence source did not complete.',impact:'The affected scope cannot be assessed as clean until measurement is restored.'},
 history:{kind:'history',summary:'A historical connector certificate-trust remediation was recorded.',impact:'Historical verification does not establish current fleet assurance.'},
 'unsafe-html':{kind:'sast',summary:'Static analysis flagged an unsafe HTML insertion pattern.',impact:'Untrusted content could affect browser execution if it reaches this operation.'},
 'unsafe-process':{kind:'sast',summary:'Static analysis flagged a potentially unsafe process execution pattern.',impact:'Untrusted input could affect process execution if the flagged path is reachable.'},
 'path-handling':{kind:'sast',summary:'Static analysis flagged potentially unsafe path handling.',impact:'Untrusted paths could access unintended files if the flagged path is reachable.'},
 'code-evaluation':{kind:'sast',summary:'Static analysis flagged dynamic code evaluation.',impact:'Untrusted input could execute code if it reaches this operation.'},
 'object-mutation':{kind:'sast',summary:'Static analysis flagged potentially unsafe object mutation.',impact:'Untrusted object keys could alter application behavior if the flagged path is reachable.'},
 'regex-complexity':{kind:'sast',summary:'Static analysis flagged potentially excessive regular expression work.',impact:'Adversarial input could consume resources if the flagged expression is reachable.'},
 'transport-security':{kind:'sast',summary:'Static analysis flagged an insecure WebSocket transport pattern.',impact:'Traffic could lack transport protection where the flagged connection is used.'},
 'embedded-key':{kind:'sast',summary:'Static analysis flagged an embedded cryptographic key pattern.',impact:'A shared or exposed key could weaken the intended cryptographic protection.'},
 sast:{kind:'sast',summary:'A maintained static analysis rule flagged a code pattern for review.',impact:'Exploitability has not been established by static analysis alone.'},
};
export const ACTIONS = {
 'reviewed-finding':'Reviewed the private finding and its applicability.',
 'prepared-change':'Prepared a scoped change; this is not proof of deployment or resolution.',
 'applied-code-change':'Applied the reviewed code change (owner-attested; commit references recorded separately when available).',
 'restricted-artifact-permissions':'Restricted permissions on reviewed private scan artifacts.',
 'restored-scanner':'Restored the affected measurement capability.',
 'upgraded-connector':'Upgraded the reviewed connector installation.',
 'rotated-credential':'Revoked and replaced the confirmed credential privately.',
};
export const CHANGES = {
 'dependency-update':'Updated the affected dependency and compatibility constraints.',
 'safe-html-rendering':'Replaced unsafe HTML insertion with safe rendering.',
 'validated-process-input':'Constrained process execution and validated inputs.',
 'validated-paths':'Validated and constrained file path handling.',
 'removed-dynamic-evaluation':'Removed the flagged dynamic evaluation path.',
 'safe-object-keys':'Constrained object keys and mutation.',
 'bounded-regex':'Bounded the flagged regular expression work.',
 'secure-transport':'Replaced the flagged connection with protected transport.',
 'removed-embedded-key':'Removed the embedded key from application sources.',
 'artifact-permissions':'Tightened owner-only permissions on private evidence artifacts; no application code changed.',
 'scanner-capability':'Restored scanner execution or parser compatibility within its existing scope.',
 'connector-version':'Updated the reviewed connector version.',
 'credential-replacement':'Replaced the confirmed credential; values and locations are withheld.',
 'reporting-metadata':'Added reviewed incident reporting and change traceability; this does not fix the reported finding.',
};
// Exact scanner IDs select reviewed categories, never scanner-provided prose.
const CONFIGURATION_FINDINGS = {
 'openclaw:security.trust_model.multi_user_heuristic':{summary:'The runtime trust model may span multiple users.',impact:'Shared access may exceed the intended personal-assistant trust boundary; an owner policy decision is required.'},
 'openclaw:security.trust_model.cross_agent_session_access_default':{summary:'Cross-agent session access requires trust-boundary review.',impact:'Session visibility across agents may expose information beyond the intended audience.'},
 'openclaw:plugins.extensions_no_allowlist':{summary:'An explicit extension allowlist is not configured.',impact:'Extension loading may be broader than the intended trusted set.'},
 'openclaw:plugins.tools_reachable_permissive_policy':{summary:'Extension tools may be reachable under a permissive tool policy.',impact:'Tool access may exceed the intended agent trust boundary.'},
 'openclaw:channels.discord.allowlisted_groups.broad_members':{summary:'A channel group access policy permits broad membership.',impact:'The permitted audience requires owner review against the intended access boundary.'},
 'openclaw:summary.attack_surface':{summary:'The runtime audit recorded an informational attack-surface inventory.',impact:'This observation describes enabled capabilities; it does not by itself establish a vulnerability or a fix.'},
 'connector-patch-state':{summary:'The connector version or running-installation consistency check needs review.',impact:'A version mismatch or outdated connector can leave the intended runtime protection unverified.'},
};
export const BLOCKERS = {
 'runtime-policy-approval':{summary:'Runtime access or trust-policy changes require owner approval.',nextStep:'request-runtime-approval',nextStepSummary:'Obtain approval for the scoped runtime policy decision before changing configuration.',owner:'runtime-owner',ownerLabel:'Runtime owner'},
 'trusted-plugin-inventory':{summary:'The trusted extension inventory requires owner review.',nextStep:'review-trusted-plugin-inventory',nextStepSummary:'Obtain an owner-reviewed trusted extension inventory before changing the allowlist.',owner:'runtime-owner',ownerLabel:'Runtime owner'},
 'credential-owner-required':{summary:'Credential handling requires action by the credential owner.',nextStep:'request-credential-owner-action',nextStepSummary:'Ask the credential owner to review and, if confirmed, revoke and replace the credential privately.',owner:'credential-owner',ownerLabel:'Credential owner'},
 'dependency-approval-required':{summary:'The dependency change requires compatibility review and approval.',nextStep:'request-dependency-approval',nextStepSummary:'Obtain approval for a scoped dependency update and compatibility checks.',owner:'repository-maintainer',ownerLabel:'Repository maintainer'},
 'insufficient-evidence':{summary:'Available scoped evidence is insufficient to establish a safe change.',nextStep:'investigate-scoped-evidence',nextStepSummary:'Review additional scoped evidence without treating missing measurement as a pass.',owner:'security-reviewer',ownerLabel:'Security reviewer'},
 'scope-approval-required':{summary:'The required change is outside the authorized repair scope.',nextStep:'request-scope-approval',nextStepSummary:'Obtain explicit approval for the additional scope before making changes.',owner:'repository-maintainer',ownerLabel:'Repository maintainer'},
 'verification-unavailable':{summary:'Required verification evidence is not available.',nextStep:'obtain-verification-evidence',nextStepSummary:'Obtain the authorized scoped checks and later scan; do not claim resolution before verification.',owner:'security-reviewer',ownerLabel:'Security reviewer'},
 'deployment-approval':{summary:'Deployment or service activation requires explicit owner approval.',nextStep:'request-deployment-approval',nextStepSummary:'Obtain approval before deployment or service activation; local work is not operational verification.',owner:'runtime-owner',ownerLabel:'Runtime owner'},
};
export const REVIEW_DISPOSITIONS=['reviewed','blocked','informational'];
export function validBlocker(b){return !!b&&typeof b==='object'&&!Array.isArray(b)&&Object.keys(b).length===3&&Object.keys(b).every(k=>['code','nextStep','owner'].includes(k))&&Object.hasOwn(BLOCKERS,b.code||'')&&b.nextStep===BLOCKERS[b.code].nextStep&&b.owner===BLOCKERS[b.code].owner;}
export function validReview(r,incident){
 return r.mode==='review'&&REVIEW_DISPOSITIONS.includes(r.disposition)&&Array.isArray(r.actions)&&r.actions.length>0&&r.actions.length<=20&&r.actions.every(a=>a?.code==='reviewed-finding')&&Array.isArray(r.changes)&&r.changes.length===0&&Array.isArray(r.commits)&&r.commits.length===0&&!r.verificationRunId&&(r.disposition==='blocked'?validBlocker(r.blocker):r.blocker==null)&&(r.disposition!=='informational'||incident.severity==='info');
}
export function reportIsCurrent(incident,r,runs){
 const index=runs.findIndex(run=>run.id===r.observedRunId);if(index<0)return false;
 const observed=runs[index];
 // Run order, not just wall time: two scans can complete in the same millisecond.
 return !(incident.history||[]).some(e=>{
  if(!['new','reopened','changed'].includes(e.event))return false;
  const eventIndex=runs.findIndex(run=>run.id===e.runId);
  return eventIndex>index||Date.parse(e.at)>Date.parse(observed.finishedAt)||(eventIndex<0&&e.runId!==observed.id&&Date.parse(e.at)===Date.parse(observed.finishedAt));
 });
}
function findingDescription(incident,code){
 if(code==='configuration'&&incident.source==='configuration'&&incident.component==='runtime'&&Object.hasOwn(CONFIGURATION_FINDINGS,incident.key))return CONFIGURATION_FINDINGS[incident.key];
 return FINDINGS[code];
}
export const REPORT_COMPONENTS=['game','usage','architecture','security','runtime','monitoring'];
// Empty until the owner approves an exact PUBLIC repository. Never derive a link from Git remote URLs.
export const PUBLIC_REPOSITORIES=Object.freeze({});
export const sha=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v)?v:null;
export const runId=v=>typeof v==='string'&&/^[a-f0-9-]{16,64}$/.test(v)?v:null;
export const timestamp=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))?new Date(v).toISOString():null;
const sources=['dependencies:game','dependencies:usage','dependencies:architecture','dependencies:security','secrets','sast','configuration','tests','coverage','monitoring'];
export const checkSources=sources;
export function commitLink(repository,commit){
 const base=Object.hasOwn(PUBLIC_REPOSITORIES,repository||'')?PUBLIC_REPOSITORIES[repository]:null;
 return sha(commit)&&typeof base==='string'&&/^https:\/\/github\.com\/[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+$/.test(base)?base+'/commit/'+commit:null;
}
const own=(o,key)=>typeof key==='string'&&Object.hasOwn(o,key);
// Historical evidence must match the same source/category contract as current inventory.
export function reportScan(runs,id,source,manifest){
 if(!Array.isArray(runs)||!Array.isArray(manifest)||!runId(id))return null;
 const matching=runs.filter(r=>r?.id===id);if(matching.length!==1)return null;
 const run=matching[0];
 if(!timestamp(run.startedAt)||!timestamp(run.finishedAt)||Date.parse(run.startedAt)>Date.parse(run.finishedAt)||!Array.isArray(run.scans))return null;
 const seen=new Set();
 for(const scan of run.scans){
  if(!scan||seen.has(scan.id)||!manifest.some(e=>e.id===scan.id&&e.category===scan.category)||!['ok','failed','unavailable'].includes(scan.status))return null;
  seen.add(scan.id);
 }
 const scan=run.scans.find(s=>s.id===source);
 if(!scan||!timestamp(scan.completedAt)||Date.parse(scan.completedAt)<Date.parse(run.startedAt)||Date.parse(scan.completedAt)>Date.parse(run.finishedAt))return null;
 return {run,scan};
}
export function publicIncidentReport(incident,state,manifest){
 const runs=Array.isArray(state.runs)?state.runs:[];
 const matches=f=>f.source===incident.source&&f.kind===incident.kind&&f.key===incident.key&&f.component===incident.component;
 const lastObserved=runs.findLast(v=>Array.isArray(v.findings)&&v.findings.some(matches));
 const r=incident.remediationReport,known=own(FINDINGS,incident.kind)?findingDescription(incident,incident.kind):FINDINGS.monitoring;
 const findingText=known===FINDINGS.monitoring&&sources.includes(incident.key)?'The '+incident.key+' evidence source did not complete.':known.summary;
 const baseline={schemaVersion:1,status:incident.status==='resolved'?'resolved-unattributed':'open',workflowStatus:incident.status==='resolved'?'resolved-without-attributed-fix':'awaiting-triage',currentEpisode:false,blocker:null,recordedAt:null,finding:{summary:findingText,impact:known.impact},actions:[],changes:[],commits:[],checks:[],mode:null,verificationRunId:null,sourceRevision:sha(lastObserved?.commit),sourceDirty:typeof lastObserved?.dirty==='boolean'?lastObserved.dirty:null,scoreComparison:null,message:'No fix recorded'};
 if(!r||r.schemaVersion!==1||r.provenance!=='reviewed-local-report-v1'||!timestamp(r.recordedAt)||!['prepared','applied',...REVIEW_DISPOSITIONS].includes(r.disposition)||!['code','operational','review'].includes(r.mode)||!own(FINDINGS,r.findingCode)||FINDINGS[r.findingCode].kind!==incident.kind)return baseline;
 const observed=reportScan(runs,r.observedRunId,incident.source,manifest)?.run;
 if(!observed||!observed.findings?.some(f=>f.source===incident.source&&f.kind===incident.kind&&f.key===incident.key&&f.component===incident.component))return baseline;
 // A report belongs to one observed episode, never a later recurrence or changed finding.
 const stale=!reportIsCurrent(incident,r,runs);
 const validChronology=Array.isArray(r.actions)&&r.actions.every((a,n)=>timestamp(a?.at)&&Date.parse(a.at)>=Date.parse(observed.finishedAt)&&Date.parse(a.at)<=Date.parse(r.recordedAt)&&(!n||Date.parse(a.at)>=Date.parse(r.actions[n-1].at)));
 if(!validChronology||r.mode==='review'&&!validReview(r,incident)||r.mode!=='review'&&REVIEW_DISPOSITIONS.includes(r.disposition))return baseline;
 const actions=(Array.isArray(r.actions)?r.actions:[]).filter(a=>a&&own(ACTIONS,a.code)&&timestamp(a.at)).slice(0,20).map(a=>({summary:ACTIONS[a.code],at:timestamp(a.at)}));
 const changes=(Array.isArray(r.changes)?r.changes:[]).filter(c=>c&&REPORT_COMPONENTS.includes(c.component)&&own(CHANGES,c.code)).slice(0,20).map(c=>({component:c.component,summary:CHANGES[c.code]}));
 const commits=r.mode==='code'?(Array.isArray(r.commits)?r.commits:[]).filter(c=>c&&sha(c.sha)&&c.verified===true).slice(0,10).map(c=>({sha:c.sha,url:commitLink(c.repository,c.sha)})):[];
 const checks=(Array.isArray(r.checks)?r.checks:[]).filter(c=>c&&sources.includes(c.source)&&runId(c.runId)).slice(0,30).flatMap(c=>{
  const evidence=reportScan(runs,c.runId,c.source,manifest);
  if(!evidence)return [{source:c.source,result:'unavailable',at:null,runId:c.runId}];
  const {run,scan}=evidence;
  const result=scan.status!=='ok'?scan.status==='failed'?'failed':'unavailable':c.source==='tests'&&!(run.metrics?.tests?.passed>0&&run.metrics?.tests?.failed===0)?'unavailable':'passed';
  return [{source:c.source,result,at:timestamp(scan.completedAt),runId:c.runId}];
 });
 if(r.mode==='review'){
  const blocker=r.disposition==='blocked'?{code:r.blocker.code,...BLOCKERS[r.blocker.code]}:null;
  return {...baseline,status:stale?baseline.status:incident.status==='resolved'?'resolved-unattributed':r.disposition,workflowStatus:stale?baseline.workflowStatus:incident.status==='resolved'?'resolved-without-attributed-fix':r.disposition==='reviewed'?'reviewed-in-progress':r.disposition,currentEpisode:!stale,disposition:r.disposition,recordedAt:timestamp(r.recordedAt),mode:'review',actions,checks,blocker,sourceRevision:sha(observed.commit),sourceDirty:typeof observed.dirty==='boolean'?observed.dirty:null,message:stale?'Earlier report retained; current finding needs review':incident.status==='resolved'?'Scoped recovery recorded; no fix attributed to this review':r.disposition==='blocked'?'Reviewed; blocked pending the recorded next step':r.disposition==='informational'?'Reviewed informational observation; no fix or risk acceptance recorded':'Reviewed; scoped investigation or repair remains in progress'};
 }
 const verificationEvidence=reportScan(runs,r.verificationRunId,incident.source,manifest);
 const verification=verificationEvidence?.run;
 const resolvedEvent=incident.history?.findLast(e=>e.event==='resolved');
 const actionTime=Math.max(0,...actions.map(a=>Date.parse(a.at)));
 const scopedAbsence=verificationEvidence?.scan.status==='ok'&&Array.isArray(verification?.findings)&&!verification.findings.some(matches);
 // Mutable working-tree scans do not prove immutable code provenance, regardless of cached flags.
 const verified=r.mode==='operational'&&!stale&&r.disposition==='applied'&&actions.length>0&&Date.parse(verification?.startedAt)>=actionTime&&incident.status==='resolved'&&resolvedEvent?.runId===verification?.id&&timestamp(resolvedEvent?.at)===timestamp(verification?.finishedAt)&&scopedAbsence&&checks.some(c=>c.source===incident.source&&c.runId===verification?.id&&c.result==='passed'&&Date.parse(c.at)>=actionTime)&&checks.length>0&&checks.every(c=>c.result==='passed');
 const measured=v=>v?.assessment?.rubricVersion==='1.0.0'&&v.assessment.at===timestamp(v.finishedAt)&&Number.isFinite(v.assessment.value)&&v.assessment.value>=0&&v.assessment.value<=100&&Number.isFinite(v.assessment.confidence)&&v.assessment.confidence>=0&&v.assessment.confidence<=100;
 const scoreComparison=!stale&&measured(observed)&&measured(verification)?{method:'Local prioritization rubric 1.0.0; whole-run comparison, not causal attribution to this fix',before:{runId:observed.id,at:timestamp(observed.finishedAt),value:observed.assessment.value,confidence:observed.assessment.confidence},after:{runId:verification.id,at:timestamp(verification.finishedAt),value:verification.assessment.value,confidence:verification.assessment.confidence}}:null;
 return {...baseline,disposition:r.disposition,workflowStatus:stale?baseline.workflowStatus:verified?'verified-operational-fix':incident.status==='resolved'?'resolved-without-attributed-fix':r.mode==='code'&&r.disposition==='applied'?'code-applied-unverified':r.disposition==='prepared'?'fix-prepared':'applied-unverified',currentEpisode:!stale,status:stale?baseline.status:verified?'fixed-verified':'fix-prepared',recordedAt:timestamp(r.recordedAt),finding:{summary:r.findingCode==='monitoring'?findingText:findingDescription(incident,r.findingCode).summary,impact:findingDescription(incident,r.findingCode).impact},mode:r.mode,actions,changes,commits,checks,sourceRevision:sha(observed.commit),sourceDirty:typeof observed.dirty==='boolean'?observed.dirty:null,verificationRunId:runId(r.verificationRunId),scoreComparison,message:stale?'Earlier report retained; current finding needs review':verified?'Scoped absence verified; this is not proof of causal attribution':r.disposition==='prepared'?'Fix prepared; not verified as resolved':r.mode==='code'?'Code change recorded (owner-attested); immutable scanned-code provenance unavailable; resolution not verified':'Action recorded; resolution not verified'};
}
