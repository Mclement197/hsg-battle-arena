import {open} from 'node:fs/promises';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {constants} from 'node:fs';
import {fail} from './telemetry.mjs';

// Current reviewed installation: <=2,000 catalog rows, <=10,000 skill days,
// <=50,000 attributed identity/day partitions, plus bounded usage dimensions.
// Eight MiB is a ceiling, not permission to bypass any schema/cardinality limit.
export const SNAPSHOT_MAX_BYTES=8*1024*1024;
export const SNAPSHOT_IN_FLIGHT_BYTES=16*1024*1024;
export const SNAPSHOT_ENVELOPE_BYTES=4096;
export const RESPONSE_DELIVERY_TIMEOUT_MS=15000;
export function createSnapshotAdmission(maxBytes=SNAPSHOT_IN_FLIGHT_BYTES) {
  let retained=0;
  return bytes=>{
    if(!Number.isSafeInteger(bytes)||bytes<0||bytes>SNAPSHOT_MAX_BYTES||retained+bytes>maxBytes)return null;
    retained+=bytes;let released=false;
    return ()=>{if(!released){released=true;retained-=bytes;}};
  };
}
export async function deliverSnapshotResponse(response,res,{timeoutMs=RESPONSE_DELIVERY_TIMEOUT_MS}={}) {
  if(!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>RESPONSE_DELIVERY_TIMEOUT_MS)throw new Error('Invalid response deadline');
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
  try {
    res.writeHead(response.status,Object.fromEntries(response.headers.entries()));
    // Absolute response deadline, independent of requestTimeout or intermittent client progress.
    await pipeline(response.body?Readable.fromWeb(response.body):Readable.from([]),res,{signal:controller.signal});
  }finally{clearTimeout(timer);}
}
export function checkSnapshotText(text) {
  if(typeof text!=='string'||text.length>SNAPSHOT_MAX_BYTES||Buffer.byteLength(text)>SNAPSHOT_MAX_BYTES) fail('SNAPSHOT_TOO_LARGE');
  return text;
}
export function serializeSnapshot(value, newline=false, reserveBytes=0) {
  const text=checkSnapshotText(JSON.stringify(value)+(newline?String.fromCharCode(10):''));
  if(Buffer.byteLength(text)+reserveBytes>SNAPSHOT_MAX_BYTES)fail('SNAPSHOT_TOO_LARGE');
  return text;
}
export async function readSnapshotFile(filename,{privateOnly=false}={}) {
  let file;
  try {
    file=await open(filename,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
    const stat=await file.stat();
    if(!stat.isFile()||stat.size>SNAPSHOT_MAX_BYTES||privateOnly&&((stat.mode&0o077)||stat.uid!==process.getuid()||stat.nlink!==1)) throw new Error('Unsafe snapshot');
    const bytes=Buffer.alloc(stat.size+1);let offset=0;
    while(offset<bytes.length){const {bytesRead}=await file.read(bytes,offset,bytes.length-offset,offset);if(!bytesRead)break;offset+=bytesRead;}
    if(offset!==stat.size)throw new Error('Snapshot changed during read');
    return checkSnapshotText(bytes.subarray(0,offset).toString('utf8'));
  }catch(error){if(error.code==='ENOENT')return null;throw error;}
  finally{await file?.close();}
}
