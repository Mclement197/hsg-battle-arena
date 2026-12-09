import {promises as fs} from 'node:fs';
import {join,dirname,resolve} from 'node:path';
import {homedir} from 'node:os';
import {openArtifacts} from './artifacts.mjs';

export const TEMP_ROOT=join(homedir(),'.cache/afp-security-tmp');
export async function openTemporaryRoot(path=TEMP_ROOT) {
 // Never trust inherited TMPDIR (including scheduled invocations). Reuse the
 // artifact no-symlink/descriptor boundary, but reject unsafe modes, don't fix them.
 if(resolve(path)!==path)throw new Error('Temporary root must be canonical absolute path');
 for(let parent=dirname(path);;parent=dirname(parent)) {
  const s=await fs.lstat(parent);
  if(!s.isDirectory()||s.isSymbolicLink()||![0,process.getuid()].includes(s.uid)||(s.mode&0o022))throw new Error('Unsafe temporary root ancestor');
  if(parent==='/')break;
 }
 const store=await openArtifacts(path);
 try {
  const root=await store.entry('.');
  try {if(((await root.stat()).mode&0o777)!==0o700)throw new Error('Temporary root must be owner-only');}finally{await root.close();}
  const anchored=(await store.directory())+'/.';
  const {type}=await fs.statfs(anchored);
  if([0x01021994,0x858458f6].includes(type>>>0))throw new Error('Temporary root must be disk-backed, not tmpfs/ramfs');
  await store.assertDirectory();
  // Nested tests use the same artifact validator: TMPDIR must be canonical,
  // not a /proc descriptor symlink. Keep the root pinned and revalidate it
  // after child completion; same-user tampering remains outside isolation.
  return {path,verify:async()=>{
   await store.assertDirectory();
   const entry=await store.entry('.');try{const s=await entry.stat();if(s.uid!==process.getuid()||(s.mode&0o777)!==0o700)throw new Error('Temporary root permissions changed');}finally{await entry.close();}
  },close:()=>store.close()};
 }catch(e){await store.close();throw e;}
}
