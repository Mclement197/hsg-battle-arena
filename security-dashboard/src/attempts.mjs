import {promises as fs,constants as C} from 'node:fs';
import {join,dirname,resolve} from 'node:path';
import {homedir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {openArtifacts} from './artifacts.mjs';

export const ATTEMPTS_DIR=join(homedir(),'.local/share/afp-security-attempts');
export const RUNNING_DEADLINE_MS=15*60*1000;
const LIMIT=2048;
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const time=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const messages=Object.freeze({
 unknown:'Latest scan attempt is unknown; no valid attempt evidence is available.',
 running:'Latest scan attempt is running; the last valid assessment remains separate.',
 complete:'Latest scan attempt completed. This does not mean there are no findings.',
 degraded:'Latest scan attempt completed with monitoring gaps; review the last valid assessment.',
 failed:'Latest scan attempt failed; no successful completion is claimed. The last valid assessment remains separate.',
 interrupted:'Latest scan attempt exceeded its completion deadline; completion is unknown. Operator review is required.'
});
export class AttemptError extends Error {
 constructor(code='attempt-unavailable') {super(code==='attempt-locked'?'Scan attempt already locked; operator verification is required before recovery.':'Scan attempt evidence unavailable; stopped without repairing storage.');this.name='AttemptError';this.code=code;}
}
export function attemptSnapshot(record,now=Date.now()) {
 const base={schemaVersion:1,status:'unknown',attemptId:null,runId:null,startedAt:null,finishedAt:null,message:messages.unknown};
 if(!Number.isFinite(now)||!record||Array.isArray(record)||Object.keys(record).sort().join(',')!=='attemptId,finishedAt,runId,schemaVersion,startedAt,status'||record.schemaVersion!==1||!uuid(record.attemptId)||!['running','complete','degraded','failed'].includes(record.status)||!time(record.startedAt)||Date.parse(record.startedAt)>now)return base;
 const terminal=record.status!=='running';
 if(terminal?(!time(record.finishedAt)||Date.parse(record.finishedAt)<Date.parse(record.startedAt)||Date.parse(record.finishedAt)>now):record.finishedAt!==null)return base;
 if(['complete','degraded'].includes(record.status)?!uuid(record.runId):record.runId!==null)return base;
 const status=!terminal&&now-Date.parse(record.startedAt)>RUNNING_DEADLINE_MS?'interrupted':record.status;
 return {...base,status,attemptId:record.attemptId,runId:record.runId,startedAt:record.startedAt,finishedAt:record.finishedAt,message:messages[status]};
}
async function readerNamespace(path) {
 const home=homedir(),uid=process.getuid();
 if(resolve(home)!==home||home==='/'||!path.startsWith(home+'/'))return null;
 try {
  const [mapping,overflowText]=await Promise.all([fs.readFile('/proc/self/uid_map','utf8'),fs.readFile('/proc/sys/kernel/overflowuid','utf8')]);
  // systemd's identity-only user namespace maps exactly this user, not host
  // root. Do NOT interpret overflowuid as root: all unmapped owners collapse
  // to it. Permit relocation-only ancestors ABOVE an existing owned HOME,
  // never HOME itself, data ancestors, the 0700 store or its 0600 record.
  const rows=mapping.trim().split('\n').map(line=>line.trim().split(/\s+/));
  if(rows.length!==1||rows[0].length!==3||rows[0][0]!==String(uid)||rows[0][1]!==String(uid)||rows[0][2]!=='1'||uid===0||!/^\d+\s*$/.test(overflowText))return null;
  const overflow=Number(overflowText);
  if(!Number.isSafeInteger(overflow)||overflow<=0||overflow>0xffffffff||overflow===uid)return null;
  return {home,uid,overflow};
 }catch{return null;}
}
async function ancestors(path,{reader=false}={}) {
 if(typeof path!=='string'||resolve(path)!==path)throw new AttemptError();
 const namespace=reader?await readerNamespace(path):null;
 for(let parent=dirname(path);;parent=dirname(parent)) {
  const s=await fs.lstat(parent);
  const withinHome=namespace&&(parent===namespace.home||parent.startsWith(namespace.home+'/'));
  const owned=withinHome?s.uid===namespace.uid:[0,process.getuid()].includes(s.uid)||namespace&&s.uid===namespace.overflow;
  // Read-only compatibility rests on unforgeable current-user ownership BELOW
  // the unmapped ancestors, not trust in their unknown owners. The artifact
  // utility still walks EVERY ancestor with O_NOFOLLOW and pins identities.
  // No creation/repair/write is possible through this reader-only exception.
  if(!s.isDirectory()||!owned||(s.mode&0o022))throw new AttemptError();
  if(parent==='/')break;
 }
}
async function openAttemptStore(path,create) {
 await ancestors(path,{reader:!create});
 const store=await openArtifacts(path,{create});
 const verify=async()=>{
  await ancestors(path,{reader:!create});await store.assertDirectory();
  const root=await store.entry('.');try {const s=await root.stat();if(s.uid!==process.getuid()||(s.mode&0o777)!==0o700)throw new AttemptError();}finally{await root.close();}
 };
 try {await verify();return {store,verify};}catch(e){await store.close();throw e;}
}
async function checkFile(store,name,{missing=false}={}) {
 let fd;try {
  fd=await store.entry(name);const s=await fd.stat();
  if(!s.isFile()||s.uid!==process.getuid()||s.nlink!==1||(s.mode&0o777)!==0o600||s.size>LIMIT)throw new AttemptError();
 }catch(e){if(!missing||e.code!=='ENOENT')throw e;}finally{if(fd)await fd.close();}
}
export async function loadLatestAttempt(path=ATTEMPTS_DIR) {
 let opened;try {
  opened=await openAttemptStore(path,false);await checkFile(opened.store,'latest.json');
  const record=JSON.parse(await opened.store.read('latest.json',LIMIT));await opened.verify();return record;
 }catch{return null;}finally{if(opened)await opened.store.close();}
}
// Exclusive ownership spans both atomic publications and the scan. Never steal a
// lock, including an interrupted one. After external termination the owner must
// verify no wrapper/scan is active before explicitly removing attempt.lock; retain
// latest.json as evidence. No PID, error, command or private path is published.
export async function withAttemptStore(task,{attemptsDir=ATTEMPTS_DIR}={}) {
 let opened,lock,identity,lockPath,ownsLock=false,unsafe=false;
 try {
  opened=await openAttemptStore(attemptsDir,true);
  const {store,verify}=opened;await checkFile(store,'latest.json',{missing:true});
  lockPath=(await store.location('attempt.lock')).path;
  try {lock=await fs.open(lockPath,C.O_WRONLY|C.O_CREAT|C.O_EXCL|C.O_NOFOLLOW,0o600);}catch(e){if(e.code==='EEXIST')throw new AttemptError('attempt-locked');throw e;}
  ownsLock=true;identity=await lock.stat();await lock.writeFile(randomUUID()+'\n');await lock.close();lock=null;
  const guard=async()=>{
   await verify();const current=await fs.lstat(lockPath);
   if(!current.isFile()||current.dev!==identity.dev||current.ino!==identity.ino||current.uid!==process.getuid()||current.nlink!==1||(current.mode&0o777)!==0o600)throw new AttemptError();
   await checkFile(store,'latest.json',{missing:true});
  };
  return await task({write:async record=>{
   try {
    await guard();if(attemptSnapshot(record,Date.parse(record.finishedAt||record.startedAt)).status==='unknown')throw new AttemptError();
    await store.atomic('latest.json',record);await guard();
   }catch{unsafe=true;throw new AttemptError();}
  }});
 }catch(e){throw e instanceof AttemptError?e:new AttemptError();}
 finally {
  try {
   if(lock)await lock.close();
   if(ownsLock&&!unsafe){await opened.verify();const current=await fs.lstat(lockPath);if(!identity||current.dev!==identity.dev||current.ino!==identity.ino)throw new AttemptError();await fs.unlink(lockPath);}
  }catch{throw new AttemptError();}finally{if(opened)await opened.store.close();}
 }
}
