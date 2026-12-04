import { createHash } from 'node:crypto';
import metadata from '../data/public-metadata.json' with { type: 'json' };
export const LEDGER_LIMITS = Object.freeze({ bytes: 8 * 1024 * 1024, identities: 50000, daily: 10000, retentionDays: 366 });
const time = v => typeof v === 'string' && Number.isFinite(Date.parse(v)) && new Date(Date.parse(v)).toISOString() === v;
const exact = (v, names) => v && typeof v === 'object' && Object.keys(v).sort().join(',') === names;
export const digest = text => createHash('sha256').update(text).digest('hex');
const calendar = new Intl.DateTimeFormat('en-CA', { timeZone:'Europe/Zurich', year:'numeric',month:'2-digit',day:'2-digit' });
const day = value => calendar.format(new Date(value));
export const approvedAgent = id => typeof id === 'string' && Object.hasOwn(metadata.agents,id);
export function validateLedger(v) {
  const attributed = v?.schemaVersion === 4;
  const fields = attributed ? 'activatedAt,daily,legacyIdentityCount,observedSince,previousHash,revision,schemaVersion,scope,seenIds' : 'daily,observedSince,previousHash,revision,schemaVersion,scope,seenIds';
  if (!exact(v,fields) || ![3,4].includes(v.schemaVersion) || v.scope !== 'installation' ||
      !time(v.observedSince) || !Number.isSafeInteger(v.revision) || v.revision < 0 || !(v.previousHash === null || /^[a-f0-9]{64}$/u.test(v.previousHash)) ||
      !Array.isArray(v.seenIds) || v.seenIds.length > LEDGER_LIMITS.identities ||
      attributed && (!time(v.activatedAt) || v.activatedAt < v.observedSince || !Number.isSafeInteger(v.legacyIdentityCount) || v.legacyIdentityCount<0 || v.legacyIdentityCount>v.seenIds.length) ||
      v.seenIds.some((r,i) => !Array.isArray(r) || r.length !== (attributed?4:3) || !/^[a-f0-9]{64}$/u.test(r[0]) ||
        !(r[1] === null && r[2] === null && (!attributed || r[3] === null) || Object.hasOwn(metadata.skills,r[1]) && time(r[2]) && r[2] >= v.observedSince &&
          (!attributed || (r[3] === null || approvedAgent(r[3])) && (i<v.legacyIdentityCount ? r[3]===null : r[2]>=v.activatedAt)))) ||
      new Set(v.seenIds.map(r=>r[0])).size !== v.seenIds.length || !Array.isArray(v.daily) || v.daily.length > LEDGER_LIMITS.daily) throw new Error('observer_history_lost');
  if (v.revision !== v.seenIds.length + v.seenIds.filter(r=>r[1]===null).length + (attributed?1:0) || (v.revision === 0 ? v.previousHash !== null : v.previousHash === null)) throw new Error('observer_history_lost');
  const keys = new Set(); let total = 0;
  for (const r of v.daily) {
    const key = r.name + '/' + r.date;
    if (!exact(r,'count,date,lastUsedAt,name') || !Object.hasOwn(metadata.skills,r.name) || !time(r.lastUsedAt) || r.lastUsedAt < v.observedSince ||
        day(r.lastUsedAt) !== r.date || !Number.isSafeInteger(r.count) || r.count < 1 || keys.has(key)) throw new Error('observer_history_lost');
    keys.add(key); total += r.count;
  }
  if (total > v.seenIds.filter(r=>r[1] !== null).length) throw new Error('observer_history_lost');
  return v;
}
export function validateHealth(v) {
  if (!exact(v,'checkpoint,gaps,heartbeatAt,observedSince,schemaVersion,scope,state') || v.schemaVersion !== 2 || v.scope !== 'installation' ||
      !time(v.observedSince) || !time(v.heartbeatAt) || v.observedSince > v.heartbeatAt || typeof v.gaps !== 'boolean' ||
      !['ok','capacity_exhausted','history_lost'].includes(v.state) || !exact(v.checkpoint,'bytes,format,revision,sha256') ||
      !['ledger','events'].includes(v.checkpoint.format) || !Number.isSafeInteger(v.checkpoint.bytes) || v.checkpoint.bytes < 0 || v.checkpoint.bytes > LEDGER_LIMITS.bytes ||
      !Number.isSafeInteger(v.checkpoint.revision) || v.checkpoint.revision < 0 || !/^[a-f0-9]{64}$/u.test(v.checkpoint.sha256)) throw new Error('observer_history_lost');
  return v;
}
export function parseLedger(body) {
  try { return validateLedger(JSON.parse(body)); } catch { throw new Error('observer_history_lost'); }
}
export function parseHealth(body) {
  try { return validateHealth(JSON.parse(body)); } catch { throw new Error('observer_history_lost'); }
}
export function verifyCheckpoint(body, health) {
  const hash = digest(body);
  if (Buffer.byteLength(body) === health.checkpoint.bytes && hash === health.checkpoint.sha256) {
    if (health.checkpoint.format === 'ledger') {
      const ledger=parseLedger(body);
      if(ledger.revision!==health.checkpoint.revision || ledger.observedSince!==health.observedSince)throw new Error('observer_history_lost');
      return ledger;
    }
    return null;
  }
  // One atomic ledger commit can survive a crash before its matching health receipt.
  if (health.checkpoint.format === 'ledger') {
    const ledger = parseLedger(body);
    if (ledger.revision === health.checkpoint.revision + 1 && ledger.previousHash === health.checkpoint.sha256 && ledger.observedSince === health.observedSince) return ledger;
  }
  throw new Error('observer_history_lost');
}

// Bootstrap is an explicit operator action, never a restart/heartbeat side effect.
export async function bootstrapInstallationLedger(filename, io, now) {
  if (!time(now)) throw new Error('observer_history_lost');
  const release = await io.acquireLock(filename + '.lock');
  try {
    for (const p of [filename,filename+'.status.json',filename+'.initialized'])
      if (await io.readPrivate(p,LEDGER_LIMITS.bytes,true) !== null) throw new Error('INSTALLATION_ALREADY_INITIALIZED');
    // This permanent receipt survives loss of both data files; partial bootstrap also fails closed.
    await io.createExclusive(filename+'.initialized',JSON.stringify({schemaVersion:1,scope:'installation',observedSince:now}));
    const ledger={schemaVersion:3,scope:'installation',observedSince:now,revision:0,previousHash:null,seenIds:[],daily:[]};
    const body=JSON.stringify(ledger);
    await io.writeAtomic(filename,body,LEDGER_LIMITS.bytes);
    await io.writeAtomic(filename+'.status.json',JSON.stringify({schemaVersion:2,scope:'installation',observedSince:now,heartbeatAt:now,gaps:false,state:'ok',
      checkpoint:{bytes:Buffer.byteLength(body),sha256:digest(body),revision:0,format:'ledger'}}),1024);
  } finally { await release(); }
}

// Lifetime O_EXCL ownership plus a local queue: no competing stale read/modify/write.
export function createInstallationLedger(filename, io) {
  let ledger, health, hash, state = 'ok', pendingHealth = false, release, closed=false, tail=Promise.resolve();
  const healthPath = filename + '.status.json';
  async function load(now) {
    const body = await io.readPrivate(filename, LEDGER_LIMITS.bytes, true);
    const receipt = await io.readPrivate(healthPath, 1024, true);
    if (body === null || receipt === null) throw new Error('observer_history_lost');
    health = parseHealth(receipt);
    let initialized; try { initialized=JSON.parse(await io.readPrivate(filename+'.initialized',1024)); } catch { throw new Error('observer_history_lost'); }
    if (!exact(initialized,'observedSince,schemaVersion,scope') || initialized.schemaVersion!==1 || initialized.scope!=='installation' || initialized.observedSince!==health.observedSince)
      throw new Error('observer_history_lost');
    if (health.state === 'history_lost' || health.checkpoint.format !== 'ledger') throw new Error('observer_history_lost');
    ledger = verifyCheckpoint(body,health); hash = digest(body); state = health.state;
    if (ledger.observedSince !== health.observedSince || ledger.observedSince > now || ledger.activatedAt > now || ledger.daily.some(r=>r.lastUsedAt > now) || ledger.seenIds.some(r=>r[2]>now)) throw new Error('observer_history_lost');
    pendingHealth = true;
  }
  async function publish(now,gaps) {
    try {
      if (state==='history_lost') throw new Error('observer_history_lost');
      if (!ledger) await load(now);
      let body;
      try { body = await io.readPrivate(filename,LEDGER_LIMITS.bytes); } catch { throw new Error('observer_history_lost'); }
      if (digest(body) !== hash) throw new Error('observer_history_lost');
      if (ledger.schemaVersion === 3) {
        // A checkpoint-linked migration is one durable commit, not a reset or a historical agent guess.
        const next={...ledger,schemaVersion:4,activatedAt:now,legacyIdentityCount:ledger.seenIds.length,
          seenIds:ledger.seenIds.map(r=>[...r,null]),revision:ledger.revision+1,previousHash:hash};
        const text=JSON.stringify(next);
        if (Buffer.byteLength(text)>LEDGER_LIMITS.bytes) throw new Error('observer_capacity_exhausted');
        await io.writeAtomic(filename,text,LEDGER_LIMITS.bytes); ledger=next;hash=digest(text);body=text;
      }
      health = {schemaVersion:2,scope:'installation',observedSince:ledger.observedSince,heartbeatAt:now,gaps:gaps || health?.gaps === true,
        state,checkpoint:{bytes:Buffer.byteLength(body),sha256:hash,revision:ledger.revision,format:'ledger'}};
      await io.writeAtomic(healthPath,JSON.stringify(health),1024); pendingHealth = false;
      return ledger.observedSince;
    } catch (error) {
      if (error.message === 'observer_capacity_exhausted') {
        state='capacity_exhausted';
        if (health) await io.writeAtomic(healthPath,JSON.stringify({...health,state,gaps:true,heartbeatAt:now}),1024);
      }
      if (error.message === 'observer_history_lost') {
        state = 'history_lost';
        if (!health) { const old = await io.readPrivate(healthPath,1024,true); if (old) health=parseHealth(old); }
        if (health) await io.writeAtomic(healthPath,JSON.stringify({...health,state,gaps:true,heartbeatAt:now}),1024);
      }
      throw error;
    }
  }
  async function append(dto, now, gaps) {
    if (!ledger || state === 'history_lost' || pendingHealth) throw new Error(state === 'capacity_exhausted' ? 'observer_capacity_exhausted' : 'observer_history_lost');
    if (!Object.hasOwn(metadata.skills,dto.skill)) return false;
    if(!time(dto.at) || !time(now) || dto.at>now || dto.at<ledger.observedSince || dto.at<ledger.activatedAt || dto.observedSince!==ledger.observedSince ||
      typeof dto.eventId!=='string' || !/^(?:[a-f0-9]{64}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/u.test(dto.eventId)) throw new Error('observer_history_lost');
    // Validate the durable generation before mutation, not after overwriting possible loss.
    let durable;try { durable=await io.readPrivate(filename,LEDGER_LIMITS.bytes); } catch { await publish(now,true); }
    if (digest(durable)!==hash) await publish(now,true);
    const id = /^[a-f0-9]{64}$/u.test(dto.eventId) ? dto.eventId : digest(dto.eventId);
    const agentId=approvedAgent(dto.agentId)?dto.agentId:null;
    const existingIndex = ledger.seenIds.findIndex(r=>r[0]===id), existing=ledger.seenIds[existingIndex];
    if (existing && (existing[1]===null || existing[1]===dto.skill && (existingIndex<ledger.legacyIdentityCount || existing[3]===agentId))) return false;
    if (!existing && state==='capacity_exhausted') throw new Error('observer_capacity_exhausted');
    const date = day(dto.at), cutoffDate = new Date(day(now)+'T00:00:00Z'); cutoffDate.setUTCDate(cutoffDate.getUTCDate() - (LEDGER_LIMITS.retentionDays - 1));
    const cutoff = cutoffDate.toISOString().slice(0,10);
    let daily = ledger.daily.filter(r=>r.date >= cutoff).map(r=>({...r}));
    let seenIds;
    if (existing) {
      // Permanently poison the identity and remove its original attribution, including last-used.
      seenIds=ledger.seenIds.map(r=>r[0]===id?[id,null,null,null]:r);
      const oldDay=day(existing[2]);
      daily=daily.filter(r=>!(r.name===existing[1] && r.date===oldDay));
      const remaining=seenIds.filter(r=>r[1]===existing[1] && day(r[2])===oldDay);
      if (oldDay>=cutoff && remaining.length) daily.push({name:existing[1],date:oldDay,count:remaining.length,lastUsedAt:remaining.reduce((a,r)=>a>r[2]?a:r[2],remaining[0][2])});
      gaps=true;
    } else {
      seenIds=[...ledger.seenIds,[id,dto.skill,dto.at,agentId]];
      if (date>=cutoff) {
        const row=daily.find(r=>r.name===dto.skill && r.date===date);
        if(row){row.count++;if(dto.at>row.lastUsedAt)row.lastUsedAt=dto.at;}
        else daily.push({name:dto.skill,date,count:1,lastUsedAt:dto.at});
      }
    }
    const next = {...ledger,revision:ledger.revision+1,previousHash:hash,seenIds,daily};
    const text = JSON.stringify(next);
    if (next.seenIds.length > LEDGER_LIMITS.identities || daily.length > LEDGER_LIMITS.daily || Buffer.byteLength(text) > LEDGER_LIMITS.bytes) {
      state = 'capacity_exhausted'; await publish(now,true); throw new Error('observer_capacity_exhausted');
    }
    pendingHealth = true; await io.writeAtomic(filename,text,LEDGER_LIMITS.bytes); ledger=next;hash=digest(text);
    await publish(now,gaps); return !existing;
  }
  function owned(work) {
    if(closed)return Promise.reject(new Error('observer_writer_closed'));
    const result=tail.then(async()=>{release??=await io.acquireLock(filename+'.lock');return work();});
    tail=result.catch(()=>{});return result;
  }
  return {publish:(now,gaps)=>owned(()=>publish(now,gaps)),append:(dto,now,gaps)=>owned(()=>append(dto,now,gaps)),
    async close(){closed=true;await tail;const unlock=release;release=null;await unlock?.();},get state(){return state;}};
}
