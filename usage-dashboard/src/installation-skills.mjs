import { open, realpath, stat } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import metadata from '../data/public-metadata.json' with { type: 'json' };
import { privateIO } from '../plugin/observer.mjs';
import { parseHealth, verifyCheckpoint, LEDGER_LIMITS, approvedAgent } from '../plugin/installation-ledger.mjs';
import { inRange, count } from './telemetry.mjs';

const SOURCE = 'after_tool_call.skill_instruction_reads';
const reviewed = new Set(Object.keys(metadata.skills));
const repository = fileURLToPath(new URL('../../', import.meta.url));
const calendar = new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Zurich',year:'numeric',month:'2-digit',day:'2-digit'});
const dateInZurich = value => calendar.format(value);
const MAX_BYTES = LEDGER_LIMITS.bytes, MAX_EVENTS = LEDGER_LIMITS.daily, MAX_AGE = 45000;
const gapCodes = ['best_effort_hooks', 'no_historical_backfill', 'reload_gaps_possible', 'observer_reported_gap', 'invalid_events', 'unreviewed_names', 'observer_stale', 'observer_read_failed', 'observer_capacity_exhausted', 'observer_history_lost', 'retained_daily_window', 'inactive_before_activation', 'agent_attribution_partial'];
const time = v => typeof v === 'string' && Number.isFinite(Date.parse(v)) && new Date(Date.parse(v)).toISOString() === v;
const keys = (v, expected) => v && typeof v === 'object' && Object.keys(v).sort().join(',') === expected;
export const unavailableInstallationSkills = () => ({ status: 'unavailable', reason: 'no_installation_skill_instrumentation', source: null, sampledAt: null, rows: [], daily: null });

async function readPrivate(filename, max, missing = false) {
  const parent = path.dirname(filename), canonical = await realpath(parent), rel = path.relative(repository, canonical);
  const dir = await stat(canonical);
  if (canonical !== parent || !(rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) ||
      !dir.isDirectory() || dir.uid !== process.getuid() || (dir.mode & 0o077)) throw new Error('Unsafe observer directory');
  let file;
  try {
    file = await open(filename, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const info = await file.stat();
    if (!info.isFile() || info.nlink !== 1 || info.uid !== process.getuid() || info.mode & 0o077 || info.size > max) throw new Error('Unsafe observer file');
    const bytes = Buffer.alloc(info.size); let offset = 0;
    while (offset < bytes.length) {
      const { bytesRead } = await file.read(bytes, offset, bytes.length - offset, offset);
      if (!bytesRead) throw new Error('Observer file changed');
      offset += bytesRead;
    }
    return bytes.toString('utf8');
  } catch (error) { if (missing && error.code === 'ENOENT') return ''; throw error; }
  finally { await file?.close(); }
}

// This private source contains only successful read metadata, never transcripts or database rows.
export async function readInstallationSkills(config, snapshot, now, io = { read: readPrivate, policy: privateIO.readAllowlist }) {
  if (config.skillObservationScope !== 'installation') return unavailableInstallationSkills();
  const allowed = await io.policy(config.allowlistPath, 'installation');
  let health;
  try { health = parseHealth(await io.read(config.skillEventsPath + '.status.json', 1024)); } catch { throw new Error('observer_history_lost'); }
  if (Date.parse(health.heartbeatAt) > now.getTime() || health.state === 'history_lost') throw new Error('observer_history_lost');
  let body;
  try { body = await io.read(config.skillEventsPath, MAX_BYTES); } catch { throw new Error('observer_history_lost'); }
  if (typeof body !== 'string' || Buffer.byteLength(body) > MAX_BYTES) throw new Error('observer_history_lost');
  const ledger = verifyCheckpoint(body,health);
  if (health.checkpoint.format === 'ledger') {
    if (ledger.observedSince !== health.observedSince || ledger.revision < health.checkpoint.revision || ledger.daily.some(r=>Date.parse(r.lastUsedAt)>now.getTime())) throw new Error('observer_history_lost');
    const selected=ledger.daily.filter(r=>allowed.has(r.name) && inRange(r.date,snapshot.range));
    const rows=new Map(), agentDays=new Map();
    if (ledger.schemaVersion === 4) {
      const retainedDays = new Set(selected.map(r=>r.name+'/'+r.date));
      for (const [,name,at,agentId] of ledger.seenIds) {
        if (!name || !agentId) continue;
        const date=calendar.format(new Date(at));
        if (!retainedDays.has(name+'/'+date)) continue;
        const key=name+'/'+date+'/'+agentId, row=agentDays.get(key)??{name,date,agentId,count:0};
        row.count++;agentDays.set(key,row);
      }
    }
    for(const r of selected) {
      const row=rows.get(r.name)??{name:r.name,count:0,lastUsedAt:r.lastUsedAt};
      row.count+=r.count; if(r.lastUsedAt>row.lastUsedAt)row.lastUsedAt=r.lastUsedAt;rows.set(r.name,row);
    }
    const stale=now.getTime()-Date.parse(health.heartbeatAt)>MAX_AGE || health.state!=='ok';
    const reason=health.state==='capacity_exhausted'?'observer_capacity_exhausted':stale?'observer_stale':'prospective_best_effort';
    const gaps=[...gapCodes.slice(0,3),'retained_daily_window',...(health.gaps?['observer_reported_gap']:[]),...(ledger.seenIds.some(r=>r[1]===null)?['invalid_events']:[]),...(stale?[reason]:[]),...(ledger.activatedAt>ledger.observedSince?['inactive_before_activation']:[]),'agent_attribution_partial'];
    return {status:'partial',reason,source:SOURCE,metric:'successful_instruction_reads',sampledAt:now.toISOString(),
      rows:[...rows.values()].sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name)),
      daily:selected.map(r=>({name:r.name,date:r.date,count:r.count})).sort((a,b)=>a.date.localeCompare(b.date)||a.name.localeCompare(b.name)),
      agentDaily:ledger.schemaVersion===4?[...agentDays.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.name.localeCompare(b.name)||a.agentId.localeCompare(b.agentId)):null,
      coverage:{observationStartedAt:ledger.observedSince,activationStartedAt:ledger.activatedAt??null,attributionStartedAt:ledger.activatedAt??null,lastHeartbeatAt:health.heartbeatAt,lowerBound:true,historyComplete:false,freshness:stale?'stale':'fresh',gaps}};
  }
  const lines = body.split('\n'), unfinished = lines.pop(), dedup = new Map();
  if (lines.length > MAX_EVENTS) throw new Error('Observer bound');
  const gaps = new Set(gapCodes.slice(0, 3));
  if (health.gaps) gaps.add('observer_reported_gap');
  if (unfinished) gaps.add('invalid_events');
  let since = health.observedSince;
  for (const line of lines) {
    if (!line) continue;
    let e;
    try { e = JSON.parse(line); } catch { gaps.add('invalid_events'); continue; }
    if (line.length > 1024 || !keys(e, 'at,eventId,observedSince,scope,skill') || e.scope !== 'installation' ||
        typeof e.eventId !== 'string' || !/^(?:[a-f0-9]{64}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/u.test(e.eventId) ||
        !time(e.at) || !time(e.observedSince) || e.observedSince > e.at || Date.parse(e.at) > now.getTime()) { gaps.add('invalid_events'); continue; }
    // Resolve conflicting identity receipts before name/policy filtering.
    const value = JSON.stringify([e.skill, e.at, e.observedSince]);
    if (!dedup.has(e.eventId)) dedup.set(e.eventId, { ...e, value });
    else if (dedup.get(e.eventId)?.value !== value) { dedup.set(e.eventId, null); gaps.add('invalid_events'); }
  }
  const rows = new Map(), daily = new Map();
  for (const e of dedup.values()) {
    if (!e) continue;
    if (!reviewed.has(e.skill) || !allowed.has(e.skill)) { gaps.add('unreviewed_names'); continue; }
    since = since < e.observedSince ? since : e.observedSince;
    const date = dateInZurich(new Date(e.at));
    if (!inRange(date, snapshot.range)) continue;
    const row = rows.get(e.skill) ?? { name: e.skill, count: 0, lastUsedAt: e.at };
    row.count++; row.lastUsedAt = row.lastUsedAt > e.at ? row.lastUsedAt : e.at; rows.set(e.skill, row);
    const key = e.skill + '/' + date, day = daily.get(key) ?? { name: e.skill, date, count: 0 };
    day.count++; daily.set(key, day);
  }
  const stale = now.getTime() - Date.parse(health.heartbeatAt) > MAX_AGE || health.state !== 'ok';
  const reason = health.state === 'capacity_exhausted' ? 'observer_capacity_exhausted' : stale ? 'observer_stale' : 'prospective_best_effort';
  if (stale) gaps.add(reason);
  return { status: 'partial', reason, source: SOURCE,
    metric: 'successful_instruction_reads', sampledAt: now.toISOString(),
    rows: [...rows.values()].sort((a,b) => b.count - a.count || a.name.localeCompare(b.name)),
    daily: [...daily.values()].sort((a,b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name)),
    coverage: { observationStartedAt: since, lastHeartbeatAt: health.heartbeatAt, lowerBound: true, historyComplete: false,
      freshness: stale ? 'stale' : 'fresh', gaps: [...gaps] } };
}

// Independent HTTP allowlist: even a corrupted backup cannot publish arbitrary skill names or identities.
export function publicInstallationSkills(v, snapshot) {
  const empty = unavailableInstallationSkills();
  if (v?.status === 'unavailable' && ['observer_history_lost','observer_capacity_exhausted','observer_read_failed'].includes(v.reason)) return {...empty,reason:v.reason};
  try {
    const sampled = Date.parse(v.sampledAt), authority = Date.parse(snapshot.generatedAt), c = v.coverage;
    if (v.status !== 'partial' || !['prospective_best_effort', 'observer_stale', 'observer_read_failed', 'observer_capacity_exhausted', 'observer_history_lost'].includes(v.reason) ||
        v.source !== SOURCE || v.metric !== 'successful_instruction_reads' || !time(v.sampledAt) || sampled > authority + 4000 || sampled < 0 ||
        !time(c.observationStartedAt) || !time(c.lastHeartbeatAt) || c.observationStartedAt > c.lastHeartbeatAt || Date.parse(c.lastHeartbeatAt) > sampled ||
        c.lowerBound !== true || c.historyComplete !== false || !['fresh','stale'].includes(c.freshness) ||
        !Array.isArray(c.gaps) || c.gaps.length > gapCodes.length || c.gaps.some(g => !gapCodes.includes(g)) ||
        !Array.isArray(v.rows) || v.rows.length > reviewed.size || !Array.isArray(v.daily) || v.daily.length > MAX_EVENTS) return empty;
    const names = new Set(), partitions = new Map(), lastDays = new Map();
    const observationDay=dateInZurich(new Date(c.observationStartedAt)), sampledDay=dateInZurich(new Date(v.sampledAt));
    const rows = v.rows.map(r => {
      const lastDay=time(r.lastUsedAt)?dateInZurich(new Date(r.lastUsedAt)):null;
      if (!reviewed.has(r.name) || names.has(r.name) || count(r.count) === null || r.count === 0 || !time(r.lastUsedAt) ||
          Date.parse(r.lastUsedAt) > sampled || r.lastUsedAt < c.observationStartedAt || !inRange(lastDay, snapshot.range)) throw new Error('Invalid read row');
      names.add(r.name); lastDays.set(r.name,lastDay); return { name: r.name, count: r.count, lastUsedAt: r.lastUsedAt };
    });
    const daily = v.daily.map(r => {
      const key = r.name + '/' + r.date;
      if (!names.has(r.name) || partitions.has(key) || count(r.count) === null || r.count === 0 || !inRange(r.date, snapshot.range) ||
          !/^\d{4}-\d{2}-\d{2}$/u.test(r.date) || new Date(r.date + 'T00:00:00Z').toISOString().slice(0,10) !== r.date ||
          r.date < observationDay || r.date > sampledDay) throw new Error('Invalid read day');
      partitions.set(key, r.count); return { name: r.name, date: r.date, count: r.count };
    });
    for (const row of rows) if (daily.filter(d => d.name === row.name).reduce((n,d) => n + d.count, 0) !== row.count ||
        !partitions.has(row.name + '/' + lastDays.get(row.name))) throw new Error('Invalid read partition');
    let agentDaily=null;
    const activation=c.activationStartedAt??null, attribution=c.attributionStartedAt??null;
    if ((activation!==null && (!time(activation)||activation<c.observationStartedAt||activation>c.lastHeartbeatAt)) ||
        (attribution!==null && (attribution!==activation || !Array.isArray(v.agentDaily)))) throw new Error('Invalid activation receipt');
    if (v.agentDaily != null) {
      if (!attribution || !Array.isArray(v.agentDaily) || v.agentDaily.length>LEDGER_LIMITS.identities) throw new Error('Invalid agent partitions');
      const seenAgents=new Set(), assigned=new Map(), startDay=dateInZurich(new Date(attribution));
      agentDaily=v.agentDaily.map(r=>{
        const key=r.name+'/'+r.date+'/'+r.agentId, totalKey=r.name+'/'+r.date;
        if (!approvedAgent(r.agentId)||!partitions.has(totalKey)||r.date<startDay||count(r.count)===null||r.count===0||seenAgents.has(key)) throw new Error('Invalid agent day');
        seenAgents.add(key);assigned.set(totalKey,(assigned.get(totalKey)??0)+r.count);
        return {name:r.name,date:r.date,agentId:r.agentId,count:r.count};
      });
      for (const [key,total] of assigned) if (total>partitions.get(key)) throw new Error('Excess agent attribution');
    }
    const stale = Math.max(authority, sampled) - Date.parse(c.lastHeartbeatAt) > MAX_AGE || c.freshness === 'stale';
    const gaps = [...new Set([...gapCodes.slice(0,3), ...c.gaps, ...(stale ? ['observer_stale'] : [])])];
    return { status: 'partial', reason: stale && !['observer_read_failed','observer_history_lost','observer_capacity_exhausted'].includes(v.reason) ? 'observer_stale' : v.reason, source: SOURCE,
      metric: 'successful_instruction_reads', sampledAt: v.sampledAt, rows, daily, agentDaily,
      coverage: { observationStartedAt: c.observationStartedAt, activationStartedAt: activation, attributionStartedAt: attribution, lastHeartbeatAt: c.lastHeartbeatAt,
        lowerBound: true, historyComplete: false, freshness: stale ? 'stale' : 'fresh', gaps } };
  } catch { return empty; }
}
