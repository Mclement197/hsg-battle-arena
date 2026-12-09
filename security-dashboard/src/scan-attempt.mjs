import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {ATTEMPTS_DIR,attemptSnapshot,withAttemptStore} from './attempts.mjs';

// Load the scan only after the separate attempt boundary has published running:
// import/preflight/scan-lock/artifact/publication failures all become failed.
const defaultScan=async()=>{const {scan}=await import('./scan.mjs');return scan();};
export async function scanAttempt({runScan=defaultScan,attemptsDir=ATTEMPTS_DIR,now=()=>Date.now()}={}) {
 return withAttemptStore(async writer=>{
  const record={schemaVersion:1,attemptId:randomUUID(),runId:null,startedAt:new Date(now()).toISOString(),finishedAt:null,status:'running'};
  await writer.write(record);
  let terminal;
  try {
   const summary=await runScan();
   terminal={...record,runId:summary?.run?.id,status:summary?.run?.status,finishedAt:new Date(now()).toISOString()};
   if(!['complete','degraded'].includes(terminal.status)||attemptSnapshot(terminal,now()).status==='unknown')throw new Error('Invalid scan completion');
  }catch{terminal={...record,status:'failed',finishedAt:new Date(now()).toISOString()};}
  // Storage failures never trigger a second/fallback write. Keep the lock for
  // explicit operator recovery if the boundary fails during publication.
  await writer.write(terminal);return attemptSnapshot(terminal,now());
 },{attemptsDir});
}
export async function attemptMain(args=process.argv.slice(2),{run=scanAttempt,output=line=>console.log(line),error=line=>console.error(line)}={}) {
 if(args.length){error('AUTOMATION_FAILED: Scan attempt wrapper accepts no arguments.');return 1;}
 try {
  const latestAttempt=await run();output(JSON.stringify({latestAttempt}));
  return latestAttempt.status==='complete'?0:latestAttempt.status==='degraded'?2:1;
 }catch{error('AUTOMATION_FAILED: Scan attempt evidence unavailable or locked; operator review required. No storage repair was attempted.');return 1;}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)process.exitCode=await attemptMain();
