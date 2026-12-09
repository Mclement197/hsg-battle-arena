import {checkSnapshotText,serializeSnapshot} from './snapshot-budget.mjs';
import { createHash } from 'node:crypto';
import {validatePublicDetails, publicRootDetails, publicRequestDetails, publicCoverageDetails, publicCostEstimate} from './public-details.mjs';
import { publicActiveAgents, unavailableAgents } from './active-agents.mjs';
import { INSTALLATION_LABEL } from './installation-usage.mjs';
import { publicInstallationCatalog } from './installation-catalog.mjs';
import { publicInstallationDetails } from './installation-details.mjs';
const HOST = 'afp.mclement.ch';
const usageProjectionCache=new WeakMap();
const PAGES = new Set(['/', '/models', '/agents', '/skills', '/activity', '/graft']);
const security = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; font-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Strict-Transport-Security': 'max-age=31536000', 'Cache-Control': 'no-store'
};
export const GRAFT_VIEWER_PATH = '/graft/viewer/index.html';
export const MAX_HTTP_WAITERS = 32;
export function createRequestAdmission() {
  let active = 0;
  return () => {
    if (active >= MAX_HTTP_WAITERS) return null;
    active++; let released = false;
    const release = () => {
      if (released) return;
      released = true; active--;
    };
    // Disconnection does not retire the async handler; keep its slot until finally.
    return release;
  };
}
export function graftViewerHeaders(html, origin = 'https://afp.mclement.ch') {
  const faviconSources = ['favicon-graphs.svg', 'favicon-graphs-32.png', 'favicon-graphs-180.png'].map(name => new URL('/hub-assets/' + name, origin).href).join(' ');
  const hashes = tag => [...html.matchAll(tag === 'script' ? /<script\b[^>]*>([\s\S]*?)<\/script>/gi : /<style\b[^>]*>([\s\S]*?)<\/style>/gi)]
    .map(match => "'sha256-" + createHash('sha256').update(match[1]).digest('base64') + "'").join(' ');
  return {
    'Content-Security-Policy': "default-src 'none'; script-src " + (hashes('script') || "'none'") +
      "; script-src-attr 'none'; style-src " + (hashes('style') || "'none'") +
      "; style-src-attr 'unsafe-inline'; connect-src 'none'; img-src " + faviconSources + "; font-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
    'X-Frame-Options': 'SAMEORIGIN'
  };
}
function response(body, status = 200, headers = {}) {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), {status, headers: {...security, 'Content-Type': 'application/json; charset=utf-8', ...headers}});
}
const text = (x, max) => typeof x === 'string' && x.length <= max && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(x);
const count = n => Number.isFinite(n) && n >= 0;
const date = d => typeof d==='string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d));
function publicUsageMetadata(value) {
  const timestamp = x => typeof x === 'string' && x.length === 24 && Number.isFinite(Date.parse(x)) && new Date(x).toISOString() === x;
  const result = {};
  const s = value.source;
  if (s?.method === 'usage.cost' && ['fresh', 'refreshing', 'partial', 'stale'].includes(s.status) &&
      timestamp(s.reportUpdatedAt) && (s.refreshedAt === null || timestamp(s.refreshedAt))) {
    result.source = { method: 'usage.cost', status: s.status, reportUpdatedAt: s.reportUpdatedAt, refreshedAt: s.refreshedAt };
    result.sourceUpdatedAt = s.refreshedAt; // Latest observed rollup refresh, not aggregate assembly time.
  }
  const l = value.live;
  if (l?.transport === 'poll' && l.pollIntervalMs === 5000 && timestamp(l.sampledAt) &&
      (l.lastAttemptAt === null || timestamp(l.lastAttemptAt)) && ['ok', 'degraded', 'loading'].includes(l.status) &&
      Number.isFinite(l.retryAfterMs) && l.retryAfterMs >= 0 && l.retryAfterMs <= 60000 &&
      typeof l.revision === 'string' && /^[a-f0-9]{64}$/.test(l.revision)) {
    result.live = { transport: 'poll', pollIntervalMs: 5000, sampledAt: l.sampledAt, lastAttemptAt: l.lastAttemptAt,
      status: l.status, retryAfterMs: l.retryAfterMs, revision: l.revision };
  }
  return result;
}
export function validateSnapshot(value) {
  if (value?.scopeMode !== undefined && !['scoped', 'all-conversations', 'installation'].includes(value.scopeMode)) return false;
  if (!value || value.schemaVersion!==1 || !Number.isFinite(Date.parse(value.generatedAt)) || !value.range || !date(value.range.start) || !date(value.range.end) || value.range.start>value.range.end || value.range.timeZone!=='Europe/Zurich' || !text(value.scopeLabel,160)) return false;
  if(!Array.isArray(value.daily)||value.daily.length>3000||!Array.isArray(value.skills)||value.skills.length>300||!Array.isArray(value.requests)||value.requests.length>100) return false;
  const metrics = row => ['input','output','cacheRead','cacheWrite','totalTokens'].every(k=>row[k]===null||count(row[k]));
  if(!value.daily.every(r=>date(r.date)&&text(r.model,160)&&text(r.provider,80)&&metrics(r)&&(count(r.requests)||value.scopeMode==='installation'&&r.requests===null)&&(r.costUsd===null||count(r.costUsd))))return false;
  if(value.scopeMode==='installation') {
    try { for (const row of value.daily) publicCostEstimate(row); } catch { return false; }
  }
  if(!value.skills.every(s=>text(s.name,120)&&text(s.description,400)&&Number.isInteger(s.count)&&s.count>=0&&(s.lastUsedAt===null||Number.isFinite(Date.parse(s.lastUsedAt)))))return false;
  if(!value.requests.every(r=>text(r.id,100)&&Number.isFinite(Date.parse(r.at))&&text(r.model,160)&&text(r.description,400)&&metrics(r)&&text(r.status,50)))return false;
  const c=value.coverage;
  // Installation optional dimensions are independently projected below; scoped-only
  // metadata or a bad inventory must not invalidate authoritative daily totals.
  return !!c&&(Number.isInteger(c.sessions)&&c.sessions>=0||value.scopeMode==='installation'&&c.sessions===null)&&Array.isArray(c.notes)&&c.notes.length<=50&&c.notes.every(n=>text(n,1000))&&text(c.skillMetric,1000)&&text(c.historyMetric,1000)&&(value.scopeMode==='installation'||validatePublicDetails(value));
}
export function publicSnapshot(value) {
  if (!validateSnapshot(value)) throw new Error('Invalid snapshot');
  const pick = (object, keys) => Object.fromEntries(keys.map(key => [key, object[key]]));
  if (value.scopeMode === 'installation') {
    const installationDetails = publicInstallationDetails(value.installationDetails, value);
    return {
    ...pick(value, ['schemaVersion', 'generatedAt']), ...publicUsageMetadata(value), scopeMode: 'installation', scopeLabel: INSTALLATION_LABEL,
    range: pick(value.range, ['start', 'end', 'timeZone']),
    daily: value.daily.map(row => ({ ...pick(row, ['date', 'input', 'output', 'cacheRead', 'cacheWrite', 'totalTokens', 'costUsd']), ...publicCostEstimate(row),
      model: 'All models', provider: 'All providers', requests: null })),
    skills: [], requests: [], agents: null, agentDaily: null, tasks: null, ...publicInstallationCatalog(value), skillDaily: null, agentRunDaily: null,
    installationDetails,
    coverage: { sessions: null, notes: value.coverage.notes.filter(note => [
      'Supported Gateway-wide usage.cost totals across all configured agents and retained usage history, including chat, delegation and background work; not a complete lifetime archive.',
      'Optional aggregate details have independent coverage and clocks; they never replace installation totals.',
      'Usage is refreshing; these verified cached totals may omit very recent activity.',
      'Token breakdown is unavailable where component buckets do not fully explain the authoritative provider total.'
    ].includes(note)), skillMetric: installationDetails.skills.status === 'unavailable' ? 'Unavailable in installation aggregate-only mode.' :
      'Successful named instruction reads · prospective best-effort lower bounds; not completed workflows.', historyMetric: 'No chat history or individual activity is collected.' }
    };
  }
  const allConversations = value.scopeMode === 'all-conversations';
  return {
    ...pick(value, ['schemaVersion', 'generatedAt', 'scopeLabel']),
    ...(value.scopeMode !== undefined ? { scopeMode: value.scopeMode } : {}),
    range: pick(value.range, ['start', 'end', 'timeZone']),
    daily: value.daily.map(row => pick(row, ['date', 'model', 'provider', 'input', 'output', 'cacheRead', 'cacheWrite', 'totalTokens', 'requests', 'costUsd'])),
    skills: value.skills.map(row => pick(row, ['name', 'description', 'count', 'lastUsedAt'])),
    requests: value.requests.map(row => ({...pick(row, ['id', 'at', 'model', 'description', 'input', 'output', 'cacheRead', 'cacheWrite', 'totalTokens', 'status']), ...publicRequestDetails(row)})),
    coverage: {...pick(value.coverage, ['sessions', 'notes', 'skillMetric', 'historyMetric']), ...publicCoverageDetails(value.coverage)},
    ...publicRootDetails(value),
    ...(allConversations ? { scopeLabel: 'All conversations with main · delegated specialists · retained partial history', requests: [], tasks: null, skills: [], skillDaily: null, agentRunDaily: null,
      ...(Array.isArray(value.skillCatalog) ? { skillCatalog: publicRootDetails(value).skillCatalog.map(row => ({ ...row, observedReads: null, lastObservedAt: null })) } : {}) } : {})
  };
}

export async function handle(request, env, assets = {}) {
  const url = new URL(request.url);
  if (url.hostname !== HOST && !(env.LOCAL_DEV === true && ['127.0.0.1','localhost'].includes(url.hostname))) return response({error:'Unknown host'},421);
  if (url.pathname !== '/usage' && !url.pathname.startsWith('/usage/')) return response({error:'Not found'},404);
  url.pathname = url.pathname.slice('/usage'.length) || '/';
  try {
    if (url.pathname === '/healthz' && request.method==='GET') return response({ok:true});
    if(url.pathname==='/api/usage'&&request.method==='GET') {
      const snapshot=await env.USAGE.get('snapshot:v1');
      if(!snapshot)return response({error:'Usage has not synced yet. Please try again shortly.'},503);
      const input=checkSnapshotText(snapshot);
      let cached=usageProjectionCache.get(env.USAGE);
      if(!cached||cached.input!==input){
        const output=serializeSnapshot(publicSnapshot(JSON.parse(input)));
        cached={input,output:output===input?input:output};usageProjectionCache.set(env.USAGE,cached);
      }
      if(env.ADMIT_USAGE_BYTES && !env.ADMIT_USAGE_BYTES(Buffer.byteLength(cached.output))) return response({error:'Service busy'},503,{'Retry-After':'5'});
      return response(cached.output);
    }
    if(url.pathname==='/api/active-agents'&&request.method==='GET') {
      let state;
      try { state = env.ACTIVE_AGENTS ? await env.ACTIVE_AGENTS() : unavailableAgents(); }
      catch { state = unavailableAgents(); }
      return response(publicActiveAgents(state));
    }
    if(url.pathname==='/api/graft'&&request.method==='GET') return response(env.GRAFT?.get() ?? {status:'unavailable',revision:null,generatedAt:null});
    if(url.pathname.startsWith('/api/'))return response({error:'Not found'},404);
    if(request.method!=='GET'&&request.method!=='HEAD')return response({error:'Method not allowed'},405,{'Allow':'GET, HEAD'});
    const route=url.pathname.replace(/\/$/, '') || '/';
    const publicAssets = new Set(['/index.html', '/styles.css', '/app.js', '/graft-refresh.js', '/favicon.svg', '/graft/graph.json', '/graft/viewer.js', '/graft/viewer.css', GRAFT_VIEWER_PATH]);
    const asset=PAGES.has(route)?assets['/index.html']:publicAssets.has(url.pathname)?assets[url.pathname]:null;
    const body = url.pathname === GRAFT_VIEWER_PATH && asset
      ? asset.body.replace('<header class="appbar">', '<header class="appbar"><a class="dashboard-home" href="https://afp.mclement.ch/" aria-label="Home — AFP project hub" target="_top">Home</a>')
        .replace('</head>', '<link rel="icon" type="image/png" sizes="32x32" href="/hub-assets/favicon-graphs-32.png"><link rel="icon" type="image/svg+xml" sizes="any" href="/hub-assets/favicon-graphs.svg"><link rel="apple-touch-icon" sizes="180x180" href="/hub-assets/favicon-graphs-180.png"><style>.dashboard-home{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:8px 14px;border:1px solid currentColor;border-radius:6px;color:var(--ink);font:600 14px/1.3 system-ui;text-decoration:none;white-space:nowrap;flex:none}.dashboard-home:hover{text-decoration:underline}.dashboard-home:focus-visible{outline:3px solid var(--accent);outline-offset:3px}.appbar{flex-wrap:wrap}</style></head>')
      : asset?.body;
    const headers = url.pathname === GRAFT_VIEWER_PATH && asset ? graftViewerHeaders(body, url.origin) :
      PAGES.has(route) ? { 'Content-Security-Policy': security['Content-Security-Policy'] + "; frame-src 'self'" } : {};
    return asset?response(request.method==='HEAD'?'':body,200,{'Content-Type':asset.type, ...headers}):response({error:'Not found'},404);
  } catch(error) { return response({error:'Request could not be processed'},error?.code==='SNAPSHOT_TOO_LARGE'?503:400); }
}
