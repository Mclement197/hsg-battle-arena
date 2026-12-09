import { BUCKETS, count, numeric, inRange, fail } from './telemetry.mjs';
import { publicCostEstimate } from './public-details.mjs';
import { publicInstallationSkills, unavailableInstallationSkills } from './installation-skills.mjs';

// Fixed public identifiers; never publish Gateway profile names, labels or model aliases.
export const INSTALLATION_AGENTS = Object.freeze(['main', 'dev-builder', 'dev-ui', 'dev-content', 'dev-scout', 'dev-review', 'dev-qa', 'dev-security', 'game-sound-designer']);
export const INSTALLATION_MODELS = Object.freeze(['openai/gpt-6-astra', 'openai/gpt-6.1-sol', 'openai/gpt-6-sol', 'openai/gpt-5.6-luna', 'openai/gpt-6-luna', 'openclaw/delivery-mirror']);
const SOURCE = 'sessions.usage.aggregates';
const MAX_AGE = 15 * 60 * 1000;
// Detail sampling follows authority within the live reader's four-second total deadline.
const OBSERVATION_SKEW_MS = 4000;
const statuses = ['fresh', 'refreshing', 'partial', 'stale'];
const instant = n => new Date(n).toISOString();
const unavailable = reason => ({ status: 'unavailable', reason, source: SOURCE, sampledAt: null, reportUpdatedAt: null, refreshedAt: null, cacheStatus: null });
export function unavailableInstallationDetails() {
  return { range: null, models: { ...unavailable('aggregate_read_unavailable'), rows: [], daily: [], coverage: null },
    agents: { ...unavailable('aggregate_read_unavailable'), rows: [], daily: null, coverage: null },
    requests: { ...unavailable('aggregate_read_unavailable'), metric: 'recorded_usage_messages', count: null, daily: [] },
    skills: unavailableInstallationSkills() };
}
export const installationDetailParams = range => ({ startDate: range.start, endDate: range.end,
  mode: 'specific', timeZone: range.timeZone, agentScope: 'all', groupBy: 'instance', limit: 1, includeContextWeight: false });

// The supported protocol requires limit >= 1, but aggregates cover ALL selected instances,
// not the returned row. Never inspect that row, creators, channels, tools or context weights.
export function installationDetails(report, snapshot, now) {
  const range = snapshot.range, cache = report?.cacheStatus, a = report?.aggregates;
  if (report?.startDate !== range.start || report?.endDate !== range.end || !a ||
      !Number.isFinite(report.updatedAt) || report.updatedAt < 0 || report.updatedAt > now.getTime() || now.getTime() - report.updatedAt > MAX_AGE ||
      !statuses.includes(cache?.status) || !Number.isFinite(cache.refreshedAt) || cache.refreshedAt < 0 || cache.refreshedAt > now.getTime() ||
      cache.status !== 'fresh' && !(count(cache.cachedFiles) > 0)) fail('INVALID_INSTALLATION_DETAILS');
  // refreshedAt is the last rollup change, not the age of this successfully read report.
  const meta = { status: cache.status === 'fresh' ? 'available' : 'partial', reason: 'retained_instance_usage', source: SOURCE,
    sampledAt: now.toISOString(), reportUpdatedAt: instant(report.updatedAt), refreshedAt: instant(cache.refreshedAt), cacheStatus: cache.status };
  const result = unavailableInstallationDetails();
  result.range = { ...range };
  function metrics(t) {
    if (!t || count(t.totalTokens) === null || numeric(t.totalCost) === null || count(t.missingCostEntries) === null ||
        BUCKETS.some(k => t[k] != null && count(t[k]) === null)) fail('INVALID_DETAIL_METRICS');
    const split = BUCKETS.filter(k => k !== 'totalTokens');
    const known = split.every(k => count(t[k]) !== null) && split.reduce((n, k) => n + t[k], 0) === t.totalTokens;
    return { ...Object.fromEntries(BUCKETS.map(k => [k, k === 'totalTokens' || known ? t[k] : null])),
      costUsd: t.missingCostEntries === 0 ? t.totalCost : null,
      knownCostUsd: t.totalCost, missingCostEntries: t.missingCostEntries };
  }
  function array(v) { if (!Array.isArray(v) || v.length > 3000) fail('INVALID_DETAIL_ROWS'); return v; }
  function unique(rows, key) { if (new Set(rows.map(key)).size !== rows.length) fail('DUPLICATE_DETAIL_ROWS'); }
  function day(d) {
    if (!inRange(d, range) || new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) !== d) fail('INVALID_DETAIL_DAILY');
  }
  function dimension(rows, daily) {
    const coverage = detailCoverage(rows, snapshot);
    return { ...meta, status: meta.status === 'available' && coverage.reconciliation === 'matched' && coverage.costReconciliation === 'matched' ? 'available' : 'partial', rows, daily, coverage };
  }
  try {
    const rows = array(a.byModel).filter(r => INSTALLATION_MODELS.includes(r.provider + '/' + r.model)).map(r => {
      if (count(r.count) === null) fail('INVALID_DETAIL_COUNT');
      return { provider: r.provider, model: r.model, ...metrics(r.totals), recordedUsageMessages: r.count };
    });
    const modelKeys = new Map(rows.map(r => [r.provider + '/' + r.model, r]));
    const daily = array(a.modelDaily).filter(r => modelKeys.has(r.provider + '/' + r.model)).map(r => {
      day(r.date);
      if (count(r.tokens) === null || count(r.count) === null || numeric(r.cost) === null) fail('INVALID_DETAIL_DAILY');
      return { date: r.date, provider: r.provider, model: r.model, totalTokens: r.tokens,
        // Upstream has no daily gap count; strict cost completeness remains range-level.
        knownCostUsd: r.cost, costUsd: modelKeys.get(r.provider + '/' + r.model).costUsd === null ? null : r.cost, recordedUsageMessages: r.count };
    });
    unique(rows, r => r.provider + '/' + r.model); unique(daily, r => r.date + '/' + r.provider + '/' + r.model);
    for (const r of rows) {
      const days = daily.filter(d => d.provider === r.provider && d.model === r.model);
      if (days.reduce((n, d) => n + d.totalTokens, 0) !== r.totalTokens ||
          days.reduce((n, d) => n + d.recordedUsageMessages, 0) !== r.recordedUsageMessages ||
          Math.abs(days.reduce((n, d) => n + d.knownCostUsd, 0) - r.knownCostUsd) > 1e-8 * Math.max(1, r.knownCostUsd)) fail('DETAIL_DAILY_MISMATCH');
    }
    result.models = dimension(rows, daily);
  } catch { /* Invalid model attribution does not erase valid agent accounting. */ }
  try {
    const rows = array(a.byAgent).filter(r => INSTALLATION_AGENTS.includes(r.agentId)).map(r => ({
      id: r.agentId, name: r.agentId, ...metrics(r.totals), recordedUsageMessages: null
    }));
    unique(rows, r => r.id); result.agents = dimension(rows, null);
  } catch { /* Agent daily/request attribution is not exposed by this aggregate. */ }
  try {
    // Legacy count fields mean MODEL-ATTRIBUTED RECORDED USAGE CONTRIBUTIONS, not
    // guaranteed assistant-only messages, HTTP requests, runs, or usage lacking a model.
    const models = array(a.byModel), daily = array(a.modelDaily), days = new Map();
    unique(models, r => r.provider + '/' + r.model); unique(daily, r => r.date + '/' + r.provider + '/' + r.model);
    if (models.some(r => count(r.count) === null) || daily.some(r => count(r.count) === null)) fail('INVALID_DETAIL_COUNT');
    for (const r of daily) { day(r.date); days.set(r.date, (days.get(r.date) ?? 0) + r.count); }
    const total = models.reduce((n, r) => n + r.count, 0);
    if (count(total) === null || daily.reduce((n, r) => n + r.count, 0) !== total) fail('DETAIL_COUNT_MISMATCH');
    result.requests = { ...meta, metric: 'recorded_usage_messages', count: total,
      daily: [...days].sort(([a], [b]) => a.localeCompare(b)).map(([date, count]) => ({ date, count })) };
  } catch { /* A count failure does not change token/cost authority. */ }
  return result;
}

function detailCoverage(rows, snapshot) {
  const authorityTokens = snapshot.daily.reduce((n, r) => n + r.totalTokens, 0);
  const attributedTokens = rows.reduce((n, r) => n + r.totalTokens, 0);
  const diff = authorityTokens - attributedTokens;
  const authorityCostUsd = snapshot.daily.some(r => r.costUsd === null) ? null : snapshot.daily.reduce((n, r) => n + r.costUsd, 0);
  const attributedCostUsd = rows.some(r => r.costUsd === null) ? null : rows.reduce((n, r) => n + r.costUsd, 0);
  const costDiff = authorityCostUsd === null || attributedCostUsd === null ? null : authorityCostUsd - attributedCostUsd;
  const close = costDiff !== null && Math.abs(costDiff) <= 1e-8 * Math.max(1, authorityCostUsd);
  return { authorityTokens, attributedTokens, unattributedTokens: diff >= 0 ? diff : null,
    reconciliation: diff === 0 ? 'matched' : diff > 0 ? 'partial' : 'source_ahead',
    authorityCostUsd, attributedCostUsd, unattributedCostUsd: costDiff === null || costDiff < 0 && !close ? null : close ? 0 : costDiff,
    costReconciliation: costDiff === null ? 'unknown' : close ? 'matched' : costDiff > 0 ? 'partial' : 'source_ahead' };
}

// Re-project cached/HTTP details; optional malformed dimensions never invalidate totals.
export function publicInstallationDetails(value, snapshot) {
  const empty = unavailableInstallationDetails();
  if (!value || typeof value !== 'object' || !value.range ||
      ['start', 'end', 'timeZone'].some(k => value.range[k] !== snapshot.range[k])) return empty;
  empty.range = { ...snapshot.range };
  empty.skills = publicInstallationSkills(value.skills, snapshot);
  const time = x => typeof x === 'string' && new Date(Date.parse(x)).toISOString() === x;
  function metadata(v) {
    if (!v || !['available', 'partial'].includes(v.status) || v.reason !== 'retained_instance_usage' || v.source !== SOURCE ||
        !time(v.sampledAt) || !time(v.reportUpdatedAt) || !time(v.refreshedAt) || !statuses.includes(v.cacheStatus)) throw new Error('Invalid detail metadata');
    const authorityObserved = Date.parse(snapshot.generatedAt), sampled = Date.parse(v.sampledAt);
    const report = Date.parse(v.reportUpdatedAt), refreshed = Date.parse(v.refreshedAt);
    // Never let an untrusted detail/live receipt move the authoritative observation into the future.
    const observed = Math.max(authorityObserved, sampled);
    if (!Number.isFinite(authorityObserved) || sampled < 0 || sampled > authorityObserved + OBSERVATION_SKEW_MS ||
        report < 0 || refreshed < 0 || report > sampled || refreshed > sampled ||
        observed - report > MAX_AGE) throw new Error('Stale detail metadata');
    return Object.fromEntries(['status', 'reason', 'source', 'sampledAt', 'reportUpdatedAt', 'refreshedAt', 'cacheStatus'].map(k => [k, v[k]]));
  }
  const metric = r => {
    const value = Object.fromEntries([...BUCKETS, 'costUsd'].map(k => {
      if (r[k] !== null && (k === 'costUsd' ? numeric(r[k]) : count(r[k])) === null || k === 'totalTokens' && r[k] === null) throw new Error('Invalid metrics');
      return [k, r[k]];
    }));
    const split = BUCKETS.filter(k => k !== 'totalTokens');
    if (!split.every(k => value[k] !== null) || split.reduce((n, k) => n + value[k], 0) !== value.totalTokens) {
      for (const k of split) value[k] = null;
    }
    return { ...value, ...publicCostEstimate(r) };
  };
  const rows = (v, max, fn) => { if (!Array.isArray(v) || v.length > max) throw new Error('Invalid rows'); return v.map(fn); };
  const date = v => { if (!inRange(v, snapshot.range) || new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) !== v) throw new Error('Invalid date'); return v; };
  const num = v => { if (count(v) === null) throw new Error('Invalid count'); return v; };
  const model = r => { if (!INSTALLATION_MODELS.includes(r.provider + '/' + r.model)) throw new Error('Invalid model'); return { provider: r.provider, model: r.model }; };
  for (const dimension of ['models', 'agents', 'requests']) {
    try {
      const v = value[dimension], meta = metadata(v);
      if (dimension === 'requests') {
        if (v.metric !== 'recorded_usage_messages') throw new Error('Invalid count metric');
        const daily = rows(v.daily, 366, r => ({ date: date(r.date), count: num(r.count) }));
        if (new Set(daily.map(r => r.date)).size !== daily.length || daily.reduce((n, r) => n + r.count, 0) !== num(v.count)) throw new Error('Invalid daily count partition');
        empty.requests = { ...meta, metric: v.metric, count: v.count, daily };
        continue;
      }
      const list = rows(v.rows, dimension === 'models' ? 100 : INSTALLATION_AGENTS.length, r => {
        if (dimension === 'models') return { ...model(r), ...metric(r), recordedUsageMessages: num(r.recordedUsageMessages) };
        if (!INSTALLATION_AGENTS.includes(r.id)) throw new Error('Invalid agent');
        return { id: r.id, name: r.id, ...metric(r), recordedUsageMessages: null };
      });
      const key = r => dimension === 'models' ? r.provider + '/' + r.model : r.id;
      if (new Set(list.map(key)).size !== list.length) throw new Error('Duplicate public attribution');
      const coverage = detailCoverage(list, snapshot);
      const daily = dimension === 'agents' ? null : rows(v.daily, 3000, r => {
        if (r.costUsd !== null && numeric(r.costUsd) === null) throw new Error('Invalid cost');
        const priced = list.find(m => key(m) === key(r));
        return { date: date(r.date), ...model(r), totalTokens: num(r.totalTokens),
          costUsd: priced?.costUsd === null ? null : r.costUsd,
          ...publicCostEstimate(r, true),
          recordedUsageMessages: num(r.recordedUsageMessages) };
      });
      if (daily) {
        if (new Set(daily.map(r => r.date + '/' + key(r))).size !== daily.length || daily.some(r => !list.some(m => key(r) === key(m)))) throw new Error('Invalid daily model partition');
        for (const r of list) {
          const days = daily.filter(d => key(d) === key(r));
          const hasKnown = Object.hasOwn(r, 'knownCostUsd');
          if (days.some(d => Object.hasOwn(d, 'knownCostUsd') !== hasKnown) ||
              hasKnown && Math.abs(days.reduce((n, d) => n + d.knownCostUsd, 0) - r.knownCostUsd) > 1e-8 * Math.max(1, r.knownCostUsd)) throw new Error('Invalid known cost partition');
          if (days.reduce((n, d) => n + d.totalTokens, 0) !== r.totalTokens ||
              days.reduce((n, d) => n + d.recordedUsageMessages, 0) !== r.recordedUsageMessages ||
              r.costUsd !== null && (days.some(d => d.costUsd === null) || Math.abs(days.reduce((n, d) => n + d.costUsd, 0) - r.costUsd) > 1e-8 * Math.max(1, r.costUsd))) throw new Error('Invalid daily model partition');
        }
      }
      empty[dimension] = { ...meta, rows: list, daily, coverage };
      if (coverage.reconciliation !== 'matched' || coverage.costReconciliation !== 'matched' || meta.cacheStatus !== 'fresh') empty[dimension].status = 'partial';
    } catch { /* Keep only the independently valid public dimension. */ }
  }
  return empty;
}
