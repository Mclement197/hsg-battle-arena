import { constants } from 'node:fs';
import { open, realpath, stat, lstat, rename, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import metadata from '../data/public-metadata.json' with { type: 'json' };
import { createInstallationLedger, approvedAgent } from './installation-ledger.mjs';
export const REVIEWED_SKILLS = new Set(Object.keys(metadata.skills));

export const LIMITS = Object.freeze({ name: 128, session: 500, path: 4096, allowlistBytes: 65536,
  sessions: 1000, pending: 128, dedup: 4096, eventsBytes: 32 * 1024 * 1024 });
const repository = fileURLToPath(new URL('../../', import.meta.url));
const record = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const outside = (root, target) => { const p = path.relative(root, target); return p === '..' || p.startsWith('..' + path.sep) || path.isAbsolute(p); };
export const validSkillName = (v) => typeof v === 'string' && v.length <= LIMITS.name && /^[a-z0-9][a-z0-9._-]*$/u.test(v);
export const validSessionKey = (v) => typeof v === 'string' && v.length <= LIMITS.session && /^agent:[^:\s]+:[^\s]+$/u.test(v) && !/[\u0000-\u001f\u007f]/u.test(v);

export function validateConfig(raw) {
  if (!record(raw) || Object.keys(raw).some((key) => !['allowlistPath', 'eventsPath', 'observationScope'].includes(key))) throw new Error('INVALID_CONFIG');
  for (const key of ['allowlistPath', 'eventsPath']) {
    const p = raw[key];
    if (typeof p !== 'string' || p.length > LIMITS.path || !path.isAbsolute(p) || /[\u0000-\u001f\u007f]/u.test(p) || !outside(repository, path.resolve(p))) throw new Error('INVALID_CONFIG');
  }
  if (path.resolve(raw.allowlistPath) === path.resolve(raw.eventsPath)) throw new Error('INVALID_CONFIG');
  if (raw.observationScope !== undefined && raw.observationScope !== 'installation') throw new Error('INVALID_CONFIG');
  if (raw.observationScope === 'installation' && ['.status.json','.initialized','.lock'].some(suffix=>path.resolve(raw.allowlistPath) === path.resolve(raw.eventsPath + suffix))) throw new Error('INVALID_CONFIG');
  return { allowlistPath: path.resolve(raw.allowlistPath), eventsPath: path.resolve(raw.eventsPath),
    ...(raw.observationScope ? { observationScope: raw.observationScope } : {}) };
}
export function parseInstallationPolicy(raw) {
  if (!record(raw) || Object.keys(raw).sort().join(',') !== 'schemaVersion,scope,skills' || raw.schemaVersion !== 1 ||
      raw.scope !== 'installation' || !Array.isArray(raw.skills) || !raw.skills.length || raw.skills.length > 1000 || !raw.skills.every(validSkillName)) throw new Error('INVALID_INSTALLATION_POLICY');
  return new Set(raw.skills);
}
export function parseAllowlist(raw) {
  if (!Array.isArray(raw) || raw.length > LIMITS.sessions || !raw.every(validSessionKey)) throw new Error('INVALID_ALLOWLIST');
  return new Set(raw);
}

function succeeded(event) {
  const r = event?.result;
  if (event?.error != null || !record(r)) return false;
  const d = record(r.details) ? r.details : r;
  return [r, d].every((value) => value.isError !== true && value.error == null && value.success !== false &&
    !['error', 'failed', 'blocked', 'denied', 'not_found', 'waiting', 'running'].includes(value.status) && value.kind !== 'not_found');
}
// Only a successful real tool envelope, never code/command strings or search hits.
export function extractSkillName(event) {
  if (!record(event) || !record(event.params) || !succeeded(event)) return null;
  if (event.toolName === 'skills_read') {
    const name = event.params.name;
    const d = event.result.details;
    return validSkillName(name) && record(d) && d.name === name && typeof d.content === 'string' ? name : null;
  }
  if (event.toolName !== 'read') return null;
  // The real read tool uses one-based lines and a zero-based character cursor.
  if (event.params.cursor !== undefined && event.params.cursor !== 0 || event.params.offset !== undefined && event.params.offset !== 1) return null;
  const p = event.params.path;
  // Relative paths and host-owned virtual locators are valid read inputs too.
  // Extract the declared name from returned frontmatter, never a locator/directory.
  // This does not authenticate membership in the installed eligible catalog.
  if (typeof p !== 'string' || p.length > LIMITS.path || /[\u0000-\u001f\u007f]/u.test(p) || path.posix.basename(p) !== 'SKILL.md') return null;
  const d = record(event.result.details) ? event.result.details : event.result;
  if (!['text', 'truncated'].includes(d.kind) || typeof d.content !== 'string') return null;
  // Read the actual file's frontmatter, not its directory name. Restrict to simple scalars.
  const header = /^---\r?\n([\s\S]{0,8192}?)\r?\n---(?:\r?\n|$)/u.exec(d.content.slice(0, 8208));
  if (!header) return null;
  const names = header[1].split(/\r?\n/u).filter((line) => line.startsWith('name:'));
  if (names.length !== 1) return null;
  let name = names[0].slice(5).trim();
  if ((name.startsWith('"') && name.endsWith('"')) || (name.startsWith("'") && name.endsWith("'"))) name = name.slice(1, -1);
  return validSkillName(name) ? name : null;
}
export function privacyEvent(event, ctx, at = new Date().toISOString()) {
  if (!validSessionKey(ctx?.sessionKey)) return null;
  const skill = extractSkillName(event);
  if (!skill) return null;
  const callId = event.toolCallId ?? ctx.toolCallId;
  const runId = event.runId ?? ctx.runId ?? '';
  const stable = typeof callId === 'string' && callId.length > 0 && callId.length <= 1024 && typeof runId === 'string' && runId.length <= 1024;
  const eventId = stable ? createHash('sha256').update(JSON.stringify([ctx.sessionKey, runId, callId])).digest('hex') : randomUUID();
  return { eventId, sessionKey: ctx.sessionKey, skill, at };
}

async function privateParent(p) {
  const parent = path.dirname(p);
  const canonical = await realpath(parent);
  const info = await stat(canonical);
  if (!outside(await realpath(repository), canonical) || canonical !== parent || !info.isDirectory() || (info.mode & 0o077) !== 0 || info.uid !== process.getuid()) throw new Error('PRIVATE_PARENT_REQUIRED');
}
function privateFile(info, max) {
  if (!info.isFile() || info.nlink !== 1 || (info.mode & 0o077) !== 0 || info.uid !== process.getuid() || info.size > max) throw new Error('PRIVATE_FILE_REQUIRED');
}
export const privateIO = {
  async createExclusive(p, text) {
    await privateParent(p);
    const handle=await open(p,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);
    try { await handle.writeFile(text,'utf8');await handle.sync(); } finally { await handle.close(); }
    const directory=await open(path.dirname(p),constants.O_RDONLY|constants.O_DIRECTORY);
    try { await directory.sync(); } finally { await directory.close(); }
  },
  async acquireLock(p) {
    await privateParent(p);
    let handle;
    try { handle=await open(p,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600); }
    catch(error){if(error.code==='EEXIST')throw new Error('observer_writer_locked');throw error;}
    const owner=await handle.stat(), token=JSON.stringify({pid:process.pid,token:randomUUID()});
    try { await handle.writeFile(token);await handle.sync(); }
    finally { await handle.close(); }
    const directory=await open(path.dirname(p),constants.O_RDONLY|constants.O_DIRECTORY);
    try { await directory.sync(); } finally { await directory.close(); }
    return async()=>{
      const current=await lstat(p);
      privateFile(current,1024);
      if(current.dev!==owner.dev || current.ino!==owner.ino || await privateIO.readPrivate(p,1024)!==token)throw new Error('observer_lock_ownership_lost');
      await unlink(p);
      const directory=await open(path.dirname(p),constants.O_RDONLY|constants.O_DIRECTORY);
      try { await directory.sync(); } finally { await directory.close(); }
    };
  },
  async readAllowlist(p, scope) {
    await privateParent(p);
    const handle = await open(p, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      privateFile(await handle.stat(), LIMITS.allowlistBytes);
      const buffer = Buffer.alloc(LIMITS.allowlistBytes + 1);
      let length = 0;
      while (length < buffer.length) {
        const { bytesRead } = await handle.read(buffer, length, buffer.length - length, null);
        if (!bytesRead) break;
        length += bytesRead;
      }
      if (length > LIMITS.allowlistBytes) throw new Error('ALLOWLIST_LIMIT');
      const raw = JSON.parse(buffer.subarray(0, length).toString('utf8'));
      return scope === 'installation' ? parseInstallationPolicy(raw) : parseAllowlist(raw);
    } finally { await handle.close(); }
  },
  async readPrivate(p, max, missing = false) {
    await privateParent(p); let handle;
    try {
      handle = await open(p, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
      const info = await handle.stat(); privateFile(info, max);
      const bytes = Buffer.alloc(info.size); let offset = 0;
      while (offset < bytes.length) { const { bytesRead } = await handle.read(bytes,offset,bytes.length-offset,offset);
        if (!bytesRead) throw new Error('observer_history_lost'); offset += bytesRead; }
      return bytes.toString('utf8');
    } catch (error) { if (missing && error.code === 'ENOENT') return null; throw error; }
    finally { await handle?.close(); }
  },
  async writeStatus(p, dto) { return privateIO.writeAtomic(p, JSON.stringify(dto), 1024); },
  async writeAtomic(p, text, max) {
    await privateParent(p);
    if (Buffer.byteLength(text) > max) throw new Error('observer_capacity_exhausted');
    try { privateFile(await lstat(p), max); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    const temporary = p + '.' + randomUUID() + '.tmp';
    let handle;
    try {
      handle = await open(temporary, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
      await handle.writeFile(text, 'utf8'); await handle.sync(); await handle.close(); handle = null;
      await rename(temporary, p);
      const directory = await open(path.dirname(p), constants.O_RDONLY | constants.O_DIRECTORY);
      try { await directory.sync(); } finally { await directory.close(); }
    } finally { await handle?.close(); await unlink(temporary).catch(() => {}); }
  },
  async append(p, dto) {
    if (dto.scope === 'installation') throw new Error('INSTALLATION_LEDGER_REQUIRED');
    await privateParent(p);
    const line = JSON.stringify(dto) + '\n';
    const handle = await open(p, constants.O_WRONLY | constants.O_APPEND | constants.O_CREAT | constants.O_NOFOLLOW | constants.O_NONBLOCK, 0o600);
    try {
      privateFile(await handle.stat(), LIMITS.eventsBytes - Buffer.byteLength(line));
      await handle.writeFile(line, 'utf8');
    } finally { await handle.close(); }
  }
};

export function createObserver(config, logger, io = privateIO, clock = () => new Date().toISOString()) {
  const settings = validateConfig(config);
  const seen = new Set();
  const warned = new Set();
  let pending = 0;
  let tail = Promise.resolve();
  let observedSince = null, timer, stopped = false, gaps = false, healthPending = false;
  const installation = settings.observationScope === 'installation';
  let ledger = installation ? createInstallationLedger(settings.eventsPath, io) : null;
  const warn = (code) => {
    if (warned.has(code)) return;
    warned.add(code);
    try { logger?.warn?.('afp-skill-observer: ' + code); } catch { /* telemetry cannot break tools */ }
  };
  const heartbeat = () => {
    if (!installation || stopped || healthPending || pending >= LIMITS.pending) return;
    healthPending = true;
    tail = tail.then(async () => {
      try {
        await io.readAllowlist(settings.allowlistPath, 'installation');
        if (stopped) return;
        observedSince = await ledger.publish(clock(), gaps);
      } catch { gaps = true; warn('STATUS_WRITE_FAILED'); }
    }).finally(() => { healthPending = false; });
  };
  const handler = (event, ctx) => {
    if (stopped) return;
    let dto;
    try { dto = privacyEvent(event, ctx, clock()); } catch { gaps = true; warn('EXTRACTION_FAILED'); return; }
    if (!dto || !REVIEWED_SKILLS.has(dto.skill)) return;
    // Installation accounting requires a complete direct document read, never a continuation.
    if (installation && event.toolName === 'read' && (event.result.details ?? event.result).kind !== 'text') return;
    if (installation) {
      if (!observedSince || stopped) return;
      dto = { scope: 'installation', eventId: dto.eventId, skill: dto.skill, at: dto.at, observedSince, agentId: approvedAgent(ctx.agentId) ? ctx.agentId : null };
    }
    if (pending >= LIMITS.pending) { gaps = true; warn('QUEUE_LIMIT'); return; }
    pending += 1;
    // Retain only a minimal DTO in the asynchronous queue, never host envelopes.
    tail = tail.then(async () => {
      let allowed;
      try { allowed = await io.readAllowlist(settings.allowlistPath, settings.observationScope); } catch { gaps = true; warn('ALLOWLIST_READ_FAILED'); return; }
      if (!allowed.has(installation ? dto.skill : dto.sessionKey) || !installation && seen.has(dto.eventId)) return;
      try {
        if (installation) await ledger.append(dto, clock(), gaps);
        else await io.append(settings.eventsPath, dto);
      } catch { gaps = true; warn('EVENT_APPEND_FAILED'); return; }
      if (!installation) {
        seen.add(dto.eventId);
        if (seen.size > LIMITS.dedup) seen.delete(seen.values().next().value);
      }
    }).catch(() => warn('OBSERVER_FAILED')).finally(() => { pending -= 1; });
  };
  return { handler, drain: () => tail, heartbeat,
    start() {
      if (!installation || timer) return;
      ledger ??= createInstallationLedger(settings.eventsPath,io);
      stopped = false; heartbeat(); timer = setInterval(heartbeat, 15000); timer.unref?.();
      return tail;
    },
    async stop() { stopped = true; clearInterval(timer); timer = null; await tail; await ledger?.close(); ledger=null; observedSince=null; }
  };
}
