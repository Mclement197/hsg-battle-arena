import { gatewayRpc, validateConfig } from './collect.mjs';
import { installationSnapshot } from './installation-usage.mjs';
import { installationDetails, installationDetailParams, publicInstallationDetails } from './installation-details.mjs';
import { makeRange } from './telemetry.mjs';
import { publicInstallationCatalog, mergeInstallationCatalog } from './installation-catalog.mjs';
import { readInstallationSkills } from './installation-skills.mjs';
import { publicSnapshot } from './handler.mjs';
import { createHash } from 'node:crypto';
import {readSnapshotFile,checkSnapshotText,serializeSnapshot,SNAPSHOT_ENVELOPE_BYTES} from './snapshot-budget.mjs';
export {readSnapshotFile} from './snapshot-budget.mjs';

export const USAGE_POLL_MS = 5000;
export const USAGE_TIMEOUT_MS = 4000;
const MAX_BACKOFF_MS = 60000;
const BACKUP_READ_MS = 60000;

// CLI startup measured ~184 MiB RSS; share one child slot with the active-agent reader.
export function createSharedGatewayReader(read = (method, params, signal) => gatewayRpc(method, params, undefined,
  { timeout: USAGE_TIMEOUT_MS, maxBuffer: 1024 * 1024, signal })) {
  let tail = Promise.resolve(), admitted = 0, closed = false;
  const shutdown = new AbortController();
  const reader = async (method, params, { signal } = {}) => {
    if (closed || !['usage.cost', 'sessions.list', 'sessions.usage'].includes(method) || admitted >= 2) throw new Error('Reporting reader busy');
    if (method === 'sessions.usage' && (params?.agentScope !== 'all' || params.limit !== 1 ||
        params.groupBy !== 'instance' || params.includeContextWeight !== false ||
        Object.keys(params).some(k => !['startDate', 'endDate', 'mode', 'timeZone', 'agentScope', 'limit', 'groupBy', 'includeContextWeight'].includes(k)))) throw new Error('Aggregate reporting only');
    signal = signal ? AbortSignal.any([signal, shutdown.signal]) : shutdown.signal;
    admitted++;
    const work = tail.then(() => {
      if (signal?.aborted) throw new Error('Reporting read canceled');
      return read(method, params, signal);
    });
    tail = work.catch(() => {});
    try { return await work; } finally { admitted--; }
  };
  reader.close = async () => { closed = true; shutdown.abort(); await tail; };
  return reader;
}

// One process-wide source, no per-visitor subprocesses, background interval or snapshot writer.
// Polling reuses the existing authorized CLI; broad session events contain unnecessary private data.
export function createLiveUsageSource(rawConfig, {
  rpc = (method, params, { signal }) => gatewayRpc(method, params, undefined, { timeout: USAGE_TIMEOUT_MS, maxBuffer: 1024 * 1024, signal }),
  readSeed = async () => null, clock = Date.now, readSkills = readInstallationSkills
} = {}) {
  const config = validateConfig(rawConfig);
  if (config.scopeMode !== 'installation') throw new Error('Live usage requires installation scope');
  let snapshot, backupPending, pending, nextAttempt = 0, failures = 0, lastAttemptAt = null, nextBackupRead = 0;
  let sampledAt = null, status = 'loading', revision = null, closed = false, inFlight = false, controller;
  let nextDetailAttempt = 0, detailFailures = 0, nextSkillAttempt = 0, skillFailures = 0;
  let publication=0, projectedKey, projectedText;
  function ageSnapshot(value) {
    const now=clock();let aged=value;
    const catalog=value.catalogCoverage;
    if(catalog?.agents.some(a=>a.status==='available'&&now-Date.parse(a.sampledAt)>600000)) {
      aged={...aged,catalogCoverage:{...catalog,status:'partial',agents:catalog.agents.map(a=>a.status==='available'&&now-Date.parse(a.sampledAt)>600000?{...a,status:'stale'}:a)}};
    }
    const skills=value.installationDetails.skills;
    if(skills.status!=='unavailable'&&skills.coverage.freshness==='fresh'&&now-Date.parse(skills.coverage.lastHeartbeatAt)>45000) {
      aged={...aged,installationDetails:{...aged.installationDetails,skills:{...skills,reason:'observer_stale',
        coverage:{...skills.coverage,freshness:'stale',gaps:[...new Set([...skills.coverage.gaps,'observer_stale'])]}}}};
    }
    return aged;
  }
  // Only sanitized adoption or clock-only copies of sanitized data reach this state commit.
  function publish(clean) {
    // Sampling clocks are receipts, not new usage; unchanged counters retain their revision.
    const { generatedAt, sourceUpdatedAt, source, live, ...accounting } = clean;
    const details = accounting.installationDetails;
    // Independent detail receipt timestamps do not represent new accounting either.
    const stableDetails = details && { ...details, ...Object.fromEntries(['models', 'agents', 'requests', 'skills'].map(key => {
      const value = details[key];
      const { sampledAt, reportUpdatedAt, refreshedAt, ...counters } = value;
      if (key === 'skills' && counters.coverage) { const { lastHeartbeatAt, ...coverage } = counters.coverage; counters.coverage = coverage; }
      return [key, counters];
    })) };
    const catalogCoverage=accounting.catalogCoverage && {...accounting.catalogCoverage,sampledAt:null,
      agents:accounting.catalogCoverage.agents.map(a=>({...a,sampledAt:null}))};
    // Reject unsupported size before replacing usable data; reserve space for sampling/live receipts.
    const encoded=serializeSnapshot({...accounting,catalogCoverage,installationDetails:stableDetails},false,SNAPSHOT_ENVELOPE_BYTES);
    revision=createHash('sha256').update(encoded).digest('hex');
    snapshot=clean;publication++;sampledAt=clean.generatedAt;
  }
  function adopt(value, backup = false) {
    const clean = publicSnapshot(value);
    if (clean.scopeMode !== 'installation') throw new Error('Unexpected usage scope');
    if (backup && snapshot && Date.parse(clean.catalogCoverage?.sampledAt) > Date.parse(snapshot.catalogCoverage?.sampledAt ?? '1970-01-01')) {
      adopt({...snapshot,...mergeInstallationCatalog(clean,snapshot,new Date(clock()))});
    }
    if (backup && (Date.parse(clean.generatedAt) > clock() || snapshot && Date.parse(clean.generatedAt) <= Date.parse(snapshot.generatedAt))) return;
    if (!backup && snapshot && !value.catalogCoverage) Object.assign(clean, publicInstallationCatalog({...snapshot,generatedAt:clean.generatedAt}));
    // Do not clone a potentially 50,000-row old skill dimension when fresh reads already exist.
    const old=snapshot?.installationDetails;
    const retainSkills=config.skillObservationScope==='installation' && clean.installationDetails.skills.status==='unavailable';
    const retained = publicInstallationDetails(old?{...old,skills:retainSkills?old.skills:null}:null, clean);
    for (const key of ['models', 'agents', 'requests']) {
      if (clean.installationDetails[key].status === 'unavailable' && retained[key].status !== 'unavailable') {
        clean.installationDetails[key] = { ...retained[key], status: 'partial', cacheStatus: 'stale' };
        clean.installationDetails.range = { ...clean.range };
      }
    }
    if (config.skillObservationScope !== 'installation') clean.installationDetails.skills = { status: 'unavailable', reason: 'no_installation_skill_instrumentation', source: null, sampledAt: null, rows: [], daily: null };
    else if (clean.installationDetails.skills.status === 'unavailable' && retained.skills.status !== 'unavailable') {
      clean.installationDetails.range = { ...clean.range };
      const reason=['observer_history_lost','observer_capacity_exhausted'].includes(clean.installationDetails.skills.reason)?clean.installationDetails.skills.reason:'observer_read_failed';
      clean.installationDetails.skills = { ...retained.skills, reason,
        coverage: { ...retained.skills.coverage, freshness: 'stale', gaps: [...new Set([...retained.skills.coverage.gaps, reason])] } };
    }
    publish(ageSnapshot(clean));
  }
  function project() {
    if (!snapshot) return null;
    const aged=ageSnapshot(snapshot);
    if(aged!==snapshot)publish(aged);
    // Immutable text is shared by concurrent visitors; receipts are refreshed at most one second apart.
    const key=[publication,status,lastAttemptAt,nextAttempt,Math.floor(clock()/1000)].join('|');
    if(key===projectedKey)return projectedText;
    projectedKey=key;
    return projectedText=serializeSnapshot({ ...snapshot, live: { transport: 'poll', pollIntervalMs: USAGE_POLL_MS,
      sampledAt, lastAttemptAt, status, retryAfterMs: Math.max(0, nextAttempt - clock()), revision } });
  }
  function readBackup() {
    if (backupPending) return backupPending;
    if (clock() < nextBackupRead) return;
    nextBackupRead = clock() + BACKUP_READ_MS;
    backupPending = Promise.resolve().then(async () => {
      try {
        const body = await readSeed();
        if (!closed && body) adopt(JSON.parse(checkSnapshotText(body)), true);
      } catch { /* Malformed/foreign backups never replace installation totals. */ }
    }).finally(() => { backupPending = null; });
    return backupPending;
  }
  function detailFailed(keys = ['models', 'agents', 'requests']) {
    detailFailures = Math.min(detailFailures + 1, 5);
    nextDetailAttempt = clock() + Math.min(MAX_BACKOFF_MS, USAGE_POLL_MS * 2 ** detailFailures);
    if (!snapshot) return;
    const details = structuredClone(snapshot.installationDetails);
    for (const key of keys) {
      const value = details[key];
      if (value.status !== 'unavailable') { value.status = 'partial'; value.cacheStatus = 'stale'; }
    }
    adopt({ ...snapshot, installationDetails: details });
  }
  function skillFailed(value = snapshot, error) {
    skillFailures = Math.min(skillFailures + 1, 5);
    nextSkillAttempt = clock() + Math.min(MAX_BACKOFF_MS, USAGE_POLL_MS * 2 ** skillFailures);
    const skills = value?.installationDetails.skills;
    const reason = ['observer_history_lost','observer_capacity_exhausted'].includes(error?.message) ? error.message : 'observer_read_failed';
    if (skills && skills.status !== 'unavailable') {
      skills.reason = reason; skills.coverage.freshness = 'stale';
      skills.coverage.gaps = [...new Set([...skills.coverage.gaps, reason])];
      adopt(value);
    } else if (skills) { value.installationDetails.range = {...value.range}; value.installationDetails.skills = {...skills,reason}; adopt(value); }
  }
  function refresh() {
    if (closed || pending || inFlight || clock() < nextAttempt) return pending;
    lastAttemptAt = new Date(clock()).toISOString();
    controller = new AbortController();
    pending = Promise.resolve().then(async () => {
      let timer, authorityAccepted = false, skillInFlight = false;
      try {
        const range = makeRange(new Date(clock()), config.lookbackDays);
        inFlight = true;
        const read = Promise.resolve().then(async () => {
          const report = await rpc('usage.cost', { startDate: range.start, endDate: range.end,
            mode: 'specific', timeZone: range.timeZone, agentScope: 'all' }, { signal: controller.signal });
          if (closed || controller.signal.aborted) return;
          const fresh = installationSnapshot(report, range, new Date(clock()));
          // Reconcile retained optional details to NEW authority without advancing their clocks.
          fresh.installationDetails = publicInstallationDetails(snapshot?.installationDetails, fresh);
          adopt(fresh); authorityAccepted = true;
          if (config.skillObservationScope === 'installation' && clock() >= nextSkillAttempt) {
            try {
              skillInFlight = true;
              const skills = await readSkills(config, fresh, new Date(clock()));
              skillInFlight = false;
              if (closed || controller.signal.aborted) return;
              fresh.installationDetails.range = { ...range };
              fresh.installationDetails.skills = skills; adopt(fresh);
              skillFailures = 0; nextSkillAttempt = clock() + USAGE_POLL_MS;
            } catch (error) {
              if (closed || controller.signal.aborted) return;
              skillInFlight = false; skillFailed(snapshot,error);
            }
          }
          if (clock() < nextDetailAttempt) return;
          try {
            const detailReport = await rpc('sessions.usage', installationDetailParams(range), { signal: controller.signal });
            if (closed || controller.signal.aborted) return;
            const details = publicInstallationDetails(installationDetails(detailReport, fresh, new Date(clock())), fresh);
            const failed = ['models', 'agents', 'requests'].filter(key => details[key].status === 'unavailable');
            // Adopt good dimensions independently; failed dimensions retain their original receipts.
            for (const key of ['models', 'agents', 'requests']) {
              if (!failed.includes(key)) fresh.installationDetails[key] = details[key];
            }
            fresh.installationDetails.range = details.range;
            adopt(fresh);
            if (failed.length) detailFailed(failed);
            else { detailFailures = 0; nextDetailAttempt = clock() + USAGE_POLL_MS; }
          } catch {
            if (closed || controller.signal.aborted) return;
            detailFailed();
          }
        }).finally(() => { inFlight = false; });
        await Promise.race([read, new Promise((_, reject) => {
          timer = setTimeout(() => { controller.abort(); reject(new Error('Source timeout')); }, USAGE_TIMEOUT_MS);
        })]);
        if (closed) return;
        failures = 0; status = 'ok';
      } catch {
        if (closed) return;
        if (authorityAccepted) { failures = 0; status = 'ok'; if (skillInFlight) skillFailed(); else detailFailed(); }
        else { failures = Math.min(failures + 1, 5); status = 'degraded'; }
        // Never expose errors or retry with another credential, scope, or human identity.
      } finally {
        clearTimeout(timer);
        // An uncooperative timed-out reader retains the gate until it actually settles.
        nextAttempt = clock() + Math.min(MAX_BACKOFF_MS, USAGE_POLL_MS * 2 ** failures);
        pending = null;
      }
    });
    return pending;
  }
  return {
    async get() {
      if (closed) return project();
      await readBackup();
      const work = refresh();
      // A due read waits at most four seconds, so the browser sees it in this poll, not the next.
      // Concurrent visitors join one request; reads between samples are immediate.
      if (work) await work;
      return project();
    },
    close() { closed = true; controller?.abort(); }
  };
}
