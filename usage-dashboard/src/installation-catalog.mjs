import metadata from '../data/public-metadata.json' with { type: 'json' };
import { descriptionHash, validatePublicMetadata } from './details.mjs';
import { opaqueId } from './telemetry.mjs';
import { publicRootDetails } from './public-details.mjs';

const SOURCE = 'skills.status', MAX_ROWS = 2000, MAX_AGE = 10 * 60 * 1000;
const reviewedMetadata = validatePublicMetadata(metadata);
const approvedAgent = id => !!reviewedMetadata && typeof id === 'string' && Object.hasOwn(reviewedMetadata.agents, id);
const time = v => typeof v === 'string' && Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v;
const sources = new Map([['openclaw-bundled','bundled'],['openclaw-managed','managed'],['openclaw-extra','extra'],['openclaw-workspace','workspace'],['openclaw-custodian','custodian']]);
const empty = () => ({ skillCatalog: null, catalogCoverage: { status: 'unavailable', source: SOURCE, sampledAt: null, agents: [], excludedAgentCount: 0, unreviewedSkillCount: 0 } });

// Metadata only: never request a session context, descriptor body, or discovery refresh.
export async function collectInstallationCatalog(rpc, now) {
  if (!reviewedMetadata) return empty();
  let directory;
  try { directory = await rpc('agents.list', {}); } catch { return empty(); }
  if (!Array.isArray(directory?.agents) || directory.agents.length > 100 || directory.agents.some(a => typeof a?.id !== 'string') ||
      new Set(directory.agents.map(a => a.id)).size !== directory.agents.length) return empty();
  const ids = directory.agents.map(a => a.id).filter(approvedAgent).sort();
  const result = empty(), coverage = result.catalogCoverage;
  result.skillCatalog = []; coverage.sampledAt = now.toISOString(); coverage.excludedAgentCount = directory.agents.length - ids.length;
  for (const agentId of ids) {
    try {
      const report = await rpc('skills.status', { agentId });
      if (report?.agentId !== agentId || !Array.isArray(report.skills) || report.skills.length > 1000) throw new Error('Invalid catalog');
      const names = new Set(), rows = [];
      for (const skill of report.skills) {
        if (typeof skill?.name !== 'string' || names.has(skill.name)) throw new Error('Ambiguous catalog');
        names.add(skill.name);
        if (!Object.hasOwn(metadata.skills, skill.name)) { coverage.unreviewedSkillCount++; continue; }
        const reviewed = metadata.skills[skill.name];
        const description = typeof skill.description === 'string' && skill.description.length <= 65536 && descriptionHash(skill.description) === reviewed.descriptionHash ? reviewed.description : null;
        rows.push({ id: opaqueId('skill', agentId, skill.name), agentId, name: skill.name, description,
          descriptionSource: description === null ? 'unavailable' : 'approved_public', source: sources.get(skill.source) ?? 'other',
          ...Object.fromEntries(['eligible','disabled','modelVisible','userInvocable'].map(k => [k, typeof skill[k] === 'boolean' ? skill[k] : null])),
          observedReads: null, lastObservedAt: null });
      }
      if (result.skillCatalog.length + rows.length > MAX_ROWS) throw new Error('Catalog bound');
      result.skillCatalog.push(...rows);
      coverage.agents.push({ agentId, status: 'available', sampledAt: coverage.sampledAt });
    } catch { coverage.agents.push({ agentId, status: 'unavailable', sampledAt: null }); }
  }
  coverage.status = coverage.agents.some(a => a.status === 'unavailable') || coverage.excludedAgentCount || coverage.unreviewedSkillCount ? 'partial' : 'available';
  return result;
}

// Independently recheck names, IDs, descriptions and receipts at the anonymous HTTP boundary.
export function publicInstallationCatalog(value, now = new Date(value.generatedAt)) {
  const unavailable = empty();
  if (!reviewedMetadata) return unavailable;
  try {
    const c = value.catalogCoverage;
    if (!c || c.source !== SOURCE || !['available','partial'].includes(c.status) || !time(c.sampledAt) || Date.parse(c.sampledAt) > +now ||
        !Array.isArray(c.agents) || c.agents.length > 100 || new Set(c.agents.map(a=>a.agentId)).size !== c.agents.length ||
        !['excludedAgentCount','unreviewedSkillCount'].every(k=>Number.isSafeInteger(c[k]) && c[k]>=0 && c[k]<=10000)) return unavailable;
    const agents = c.agents.map(a => {
      if (!approvedAgent(a.agentId) || !['available','stale','unavailable'].includes(a.status) ||
          (a.status === 'unavailable' ? a.sampledAt !== null : !time(a.sampledAt) || a.sampledAt > c.sampledAt)) throw new Error('Invalid catalog receipt');
      return { agentId: a.agentId, status: a.status === 'available' && +now-Date.parse(a.sampledAt)>MAX_AGE ? 'stale' : a.status, sampledAt: a.sampledAt };
    });
    const allowed = new Set(agents.filter(a=>a.status!=='unavailable').map(a=>a.agentId));
    const rows = publicRootDetails({skillCatalog:value.skillCatalog}).skillCatalog;
    if (!Array.isArray(rows) || rows.length > MAX_ROWS) return unavailable;
    const seen = new Set();
    for (const r of rows) {
      const key = r.agentId+'/'+r.name;
      if (!allowed.has(r.agentId) || !Object.hasOwn(metadata.skills,r.name) || seen.has(key) || r.id !== opaqueId('skill',r.agentId,r.name) ||
          r.observedReads !== null || r.lastObservedAt !== null ||
          (r.description === null ? r.descriptionSource !== 'unavailable' : r.descriptionSource !== 'approved_public' || r.description !== metadata.skills[r.name].description)) throw new Error('Invalid catalog row');
      seen.add(key);
    }
    return {skillCatalog:rows,catalogCoverage:{status:agents.some(a=>a.status!=='available') || c.excludedAgentCount || c.unreviewedSkillCount ? 'partial' : c.status,
      source:SOURCE,sampledAt:c.sampledAt,agents,excludedAgentCount:c.excludedAgentCount,unreviewedSkillCount:c.unreviewedSkillCount}};
  } catch { return unavailable; }
}

// Failed directories retain original receipts/rows as explicitly stale, never fresh zero.
export function mergeInstallationCatalog(current, previous, now) {
  const fresh=publicInstallationCatalog(current,now), old=publicInstallationCatalog(previous??{},now);
  if (!old.skillCatalog) return fresh;
  if (!fresh.skillCatalog) return {skillCatalog:old.skillCatalog,catalogCoverage:{...old.catalogCoverage,status:'partial',agents:old.catalogCoverage.agents.map(a=>({...a,status:a.sampledAt?'stale':'unavailable'}))}};
  const rows=[...fresh.skillCatalog], c=fresh.catalogCoverage;
  c.agents=c.agents.map(a=>{
    if(a.status!=='unavailable')return a;
    const prior=old.catalogCoverage.agents.find(p=>p.agentId===a.agentId&&p.sampledAt);
    if(!prior)return a;
    rows.push(...old.skillCatalog.filter(r=>r.agentId===a.agentId));
    return {...prior,status:'stale'};
  });
  return publicInstallationCatalog({skillCatalog:rows,catalogCoverage:c},now);
}
