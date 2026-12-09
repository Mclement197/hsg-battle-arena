import {promises as fs, constants as C} from 'node:fs';
import {resolve, dirname, join, isAbsolute, relative} from 'node:path';
import {createHash, randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {openArtifacts} from './artifacts.mjs';

// Explicit file selection, not a repository snapshot or a security engine.
export const CANDIDATE_LIMITS = Object.freeze({files:256, fileBytes:2*1024*1024, totalBytes:16*1024*1024, outputBytes:256*1024, timeoutMs:90000});
const COMPONENTS = {game:'game', usage:'usage-dashboard', architecture:'architecture-dashboard', security:'security-dashboard'};
const hash = value => createHash('sha256').update(value).digest('hex');
const encode = value => JSON.stringify(value)+String.fromCharCode(10);
const same = (a,b) => JSON.stringify(a)===JSON.stringify(b);
const within = (parent,child) => {const r=relative(parent,child);return !r||(!r.startsWith('../')&&r!=='..'&&!isAbsolute(r));};
function absolute(path) {
 if(typeof path!=='string'||!isAbsolute(path)||resolve(path)!==path||path==='/')throw new Error('Expected canonical absolute root');
 return path;
}
function selectedPath(path) {
 if(typeof path!=='string'||path.length>240||path.split('/').some(p=>!p||p==='.'||p==='..'||!/^[-a-zA-Z0-9_.]+$/.test(p)||['.git','node_modules'].includes(p)))throw new Error('Unsafe selected path');
 return path;
}
function pathsList(paths) {
 if(!Array.isArray(paths)||!paths.length||paths.length>CANDIDATE_LIMITS.files)throw new Error('Selected file budget exceeded');
 paths=paths.map(selectedPath).sort();
 if(new Set(paths.map(p=>p.toLowerCase())).size!==paths.length||paths.some((p,i)=>paths.some((q,j)=>i!==j&&q.startsWith(p+'/'))))throw new Error('Ambiguous selected paths');
 return paths;
}
function statIdentity(s) {return {dev:s.dev,ino:s.ino,bytes:s.size,mode:s.mode&0o777,mtimeMs:s.mtimeMs,ctimeMs:s.ctimeMs};}
async function readRegular(store,path,privateFile=false,limit=CANDIDATE_LIMITS.fileBytes) {
 const fd=await store.entry(path);
 try {
  const before=await fd.stat();
  if(!before.isFile()||before.uid!==process.getuid()||before.nlink!==1||before.size>limit||(privateFile&&(before.mode&0o777)!==0o600))throw new Error('Unsafe or oversized regular file');
  const buffer=Buffer.alloc(before.size+1);let length=0;
  while(length<buffer.length){const {bytesRead}=await fd.read(buffer,length,buffer.length-length,null);if(!bytesRead)break;length+=bytesRead;}
  const after=await fd.stat();
  if(length>limit||!same(statIdentity(before),statIdentity(after))||length!==before.size)throw new Error('File changed while reading or exceeded budget');
  await store.assertDirectory(dirname(path)==='.'?'':dirname(path));
  const current=await store.entry(path);
  try{if(!same(statIdentity(before),statIdentity(await current.stat())))throw new Error('File path identity changed');}finally{await current.close();}
  return {content:buffer.subarray(0,length),identity:{...statIdentity(before),sha256:hash(buffer.subarray(0,length))}};
 }finally{await fd.close();}
}
async function privateDirectory(store,path='') {
 await store.directory(path);
 const fd=await store.entry(path||'.');
 try {const s=await fd.stat();if(s.uid!==process.getuid()||(s.mode&0o777)!==0o700)throw new Error('Candidate directory must be owner-only');return {dev:s.dev,ino:s.ino};}
 finally{await fd.close();}
}
async function storage(path) {
 absolute(path);
 const pinned=[];let store;
 const descriptor=fd=>'/proc/'+process.pid+'/fd/'+fd.fd;
 const flags=C.O_RDONLY|C.O_DIRECTORY|C.O_NOFOLLOW;
 async function pin(name,location) {
  const fd=await fs.open(location,flags);pinned.push({path:name,fd});
 }
 function safeDirectory(stat,isRoot) {
  if(isRoot) {
   if(!stat.isDirectory()||stat.uid!==process.getuid()||(stat.mode&0o777)!==0o700)throw new Error('Candidate directory must be owner-only');
  }else if(!stat.isDirectory()||![0,process.getuid()].includes(stat.uid)||(stat.mode&0o022))throw new Error('Unsafe candidate storage ancestor');
 }
 async function verifyBoundary() {
  for(const entry of pinned) {
   const held=await entry.fd.stat(),live=await fs.lstat(entry.path);
   safeDirectory(held,entry.path===path);safeDirectory(live,entry.path===path);
   if(held.dev!==live.dev||held.ino!==live.ino)throw new Error('Candidate storage ancestor identity changed');
  }
  await store.assertDirectory();
 }
 try {
  // Hold EVERY directory through the operation, not just the artifact root.
  // Revalidation detects observed replacement/mode drift, not all TOCTOU.
  await pin('/','/');let current='/';
  for(const name of path.slice(1).split('/')) {
   const parent=pinned.at(-1).fd;current=join(current,name);
   await pin(current,descriptor(parent)+'/'+name);
  }
  store=await openArtifacts(path,{create:false});await verifyBoundary();
  const directory=store.directory,write=store.write,close=store.close;
  store.verifyBoundary=verifyBoundary;
  store.directory=async(relative,options)=>{if(options?.create)await verifyBoundary();return directory(relative,options);};
  store.write=async(...args)=>{await verifyBoundary();return write(...args);};
  store.close=async()=>{try{await close();}finally{for(const entry of pinned.reverse())await entry.fd.close();}};
  return store;
 }catch(e) {
  try{await store?.close();}finally{for(const entry of pinned.reverse())await entry.fd.close();}
  throw e;
 }
}
async function sourceInventory(manifest) {
 const store=await openArtifacts(manifest.sourceRoot,{create:false});
 try {
  const root=await store.entry('.');let rootId;
  try{const s=await root.stat();rootId={dev:s.dev,ino:s.ino};}finally{await root.close();}
  if(manifest.sourceIdentity&&!same(rootId,manifest.sourceIdentity))throw new Error('Original root identity mismatch');
  const entries=[];let bytes=0;
  for(const path of manifest.sourcePaths??manifest.paths) {
   const file=await readRegular(store,COMPONENTS[manifest.component]+'/'+path);
   bytes+=file.identity.bytes;if(bytes>CANDIDATE_LIMITS.totalBytes)throw new Error('Selected byte budget exceeded');
   entries.push({path,...file});
  }
  for(const regression of manifest.regressions??[]) {
   let exists=false;
   try{const loc=await store.location(COMPONENTS[manifest.component]+'/'+regression.path);await fs.lstat(loc.path);exists=true;}catch(e){if(e.code!=='ENOENT')throw e;}
   if(exists)throw new Error('Private regression conflicts with original path');
  }
  await store.assertDirectory();return {rootId,entries};
 }finally{await store.close();}
}
async function assertOriginal(manifest) {
 const current=await sourceInventory(manifest);
 if(!same(current.entries.map(({path,identity})=>({path,identity})),manifest.before))throw new Error('Original content or identity mismatch');
}
async function treeInventory(store,base,paths) {
 const files=[];let bytes=0,visited=0;
 const allowedDirs=new Set(['']);
 for(const path of paths){let p=dirname(path);while(p!=='.'){allowedDirs.add(p);p=dirname(p);}}
 async function walk(dir='') {
  if(!allowedDirs.has(dir))throw new Error('Unexpected candidate directory');
  await privateDirectory(store,base+(dir?'/'+dir:''));
  const stream=await fs.opendir(await store.directory(base+(dir?'/'+dir:'')));
  try {
   for await(const entry of stream) {
    if(++visited>CANDIDATE_LIMITS.files*241)throw new Error('Candidate entry budget exceeded');
    const path=dir?dir+'/'+entry.name:entry.name;selectedPath(path);
    if(entry.isDirectory())await walk(path);
    else {
     if(!entry.isFile()||!paths.includes(path))throw new Error('Unexpected or unsafe candidate entry');
     const file=await readRegular(store,base+'/'+path,true);bytes+=file.identity.bytes;
     if(bytes>CANDIDATE_LIMITS.totalBytes)throw new Error('Candidate byte budget exceeded');
     files.push({path,bytes:file.identity.bytes,sha256:file.identity.sha256});
    }
   }
  }finally{await stream.close().catch(()=>{});}
 }
 await walk();files.sort((a,b)=>a.path.localeCompare(b.path,'en'));
 if(!same(files.map(f=>f.path).sort(),paths))throw new Error('Candidate selected inventory mismatch');
 return {files,sha256:hash(encode(files))};
}
function suitePlan(suite,paths,regressions) {
 if(!suite||!/^[-a-z0-9]{1,64}$/.test(suite.id)||suite.reviewed!==true)throw new Error('Operator-reviewed suite required');
 const files=pathsList(suite.files);
 if(files.some(p=>!p.startsWith('test/')||!p.endsWith('.test.mjs')||!paths.includes(p)))throw new Error('Suite files must be explicitly selected tests');
 if(regressions.some(regression=>!files.includes(regression.path)))throw new Error('Every private regression must be included in the suite');
 return {id:suite.id,files};
}

export async function prepareCandidate({sourceRoot,component,paths,storageRoot,servedRoots,suite,regressions=[]}) {
 absolute(sourceRoot);absolute(storageRoot);
 if(!Object.hasOwn(COMPONENTS,component))throw new Error('Unsupported selected component');
 if(!Array.isArray(servedRoots)||!servedRoots.length)throw new Error('Trusted served roots required');
 servedRoots=servedRoots.map(absolute);
 if(!servedRoots.some(root=>within(root,sourceRoot))||[sourceRoot,...servedRoots].some(root=>within(root,storageRoot)||within(storageRoot,root)))throw new Error('Candidate storage overlaps source or served roots');
 const sourcePaths=pathsList(paths);
 if(!Array.isArray(regressions)||regressions.length>CANDIDATE_LIMITS.files)throw new Error('Private regression budget exceeded');
 let regressionBytes=0;
 const newTests=regressions.map(regression=>{
  const path=selectedPath(regression.path);
  if(regression.reviewed!==true||!path.startsWith('test/')||!path.endsWith('.test.mjs')||typeof regression.content!=='string')throw new Error('Reviewed private regression required');
  const bytes=Buffer.byteLength(regression.content);regressionBytes+=bytes;
  if(bytes>CANDIDATE_LIMITS.fileBytes||regressionBytes>CANDIDATE_LIMITS.totalBytes)throw new Error('Private regression byte budget exceeded');
  const content=Buffer.from(regression.content);
  if(hash(content)!==regression.sha256)throw new Error('Private regression content identity mismatch or budget exceeded');
  return {path,content,bytes:content.length,sha256:regression.sha256};
 });
 paths=pathsList([...sourcePaths,...newTests.map(test=>test.path)]);const reviewed=suitePlan(suite,paths,newTests);
 const regressionIdentities=newTests.map(({path,bytes,sha256})=>({path,bytes,sha256}));
 const source=await sourceInventory({sourceRoot,component,sourcePaths,regressions:regressionIdentities});
 if(source.entries.reduce((total,file)=>total+file.content.length,0)+newTests.reduce((total,file)=>total+file.bytes,0)>CANDIDATE_LIMITS.totalBytes)throw new Error('Selected byte budget exceeded');
 const store=await storage(storageRoot);
 try {
  const id=randomUUID(),base=id+'/tree';
  await store.directory(base,{create:true});await store.directory(id+'/scratch',{create:true});
  for(const file of [...source.entries,...newTests]) {
   await store.directory(base+(dirname(file.path)==='.'?'':'/'+dirname(file.path)),{create:true});
   await store.write(base+'/'+file.path,file.content);
  }
  const copied=await treeInventory(store,base,paths);
  for(const file of [...source.entries.map(({path,identity})=>({path,bytes:identity.bytes,sha256:identity.sha256})),...regressionIdentities])if(!copied.files.some(f=>same(f,file)))throw new Error('Copied content mismatch');
  const manifest={schemaVersion:1,id,component,sourceRoot,sourceIdentity:source.rootId,storageRoot,storageIdentity:await privateDirectory(store),servedRoots,paths,sourcePaths,regressions:regressionIdentities,suite:reviewed,
   scope:'explicit-selected-files-only',before:source.entries.map(({path,identity})=>({path,identity})),copied:copied.files,preparedAt:new Date().toISOString()};
  await assertOriginal(manifest);
  const content=encode(manifest);await store.write(id+'/manifest.json',content);
  return {storageRoot,id,manifestSha256:hash(content),path:join(storageRoot,base),scope:manifest.scope,status:'prepared',tests:'not-run'};
 }finally{await store.close();}
}
async function openCandidate(token) {
 if(!token||! /^[a-f0-9-]{36}$/.test(token.id)||! /^[a-f0-9]{64}$/.test(token.manifestSha256))throw new Error('Invalid candidate token');
 const store=await storage(token.storageRoot);
 try {
  await privateDirectory(store,token.id);
  const file=await readRegular(store,token.id+'/manifest.json',true);
  if(file.identity.sha256!==token.manifestSha256)throw new Error('Candidate manifest identity mismatch');
  const manifest=JSON.parse(file.content);
  if(manifest.schemaVersion!==1||manifest.id!==token.id)throw new Error('Invalid candidate manifest');
  if(manifest.storageRoot!==token.storageRoot||!same(manifest.storageIdentity,await privateDirectory(store)))throw new Error('Candidate storage identity mismatch');
  return {store,manifest};
 }catch(e){await store.close();throw e;}
}
function countsFromTap(stdout) {
 const counts={};
 for(const key of ['tests','pass','fail','cancelled','skipped','todo']) {
  const matches=[...stdout.matchAll(new RegExp('^# '+key+' ([0-9]+)$','gm'))];
  if(matches.length!==1)return null;counts[key]=Number(matches[0][1]);
 }
 return counts;
}
function runSuite(tree,scratch,files) {
 // Native Node permissions deliberately block original-tree writes and child
 // commands. This is defense in depth for reviewed tests, NOT an OS sandbox.
 const args=['--permission','--allow-fs-read='+tree,'--allow-fs-write='+scratch,'--allow-fs-read='+scratch,
  '--test','--test-isolation=none','--test-reporter=tap','--test-timeout='+CANDIDATE_LIMITS.timeoutMs,...files];
 return new Promise(resolveResult=>{
  const startedAt=new Date().toISOString();let stdout='',stderr='',size=0,problem=null;
  const child=spawn(process.execPath,args,{cwd:tree,detached:true,stdio:['ignore','pipe','pipe'],env:{PATH:dirname(process.execPath),HOME:scratch,TMPDIR:scratch,TMP:scratch,TEMP:scratch,TZ:'UTC',LANG:'C'}});
  const stop=why=>{problem=why;try{process.kill(-child.pid,'SIGKILL');}catch{child.kill('SIGKILL');}};
  const timer=setTimeout(()=>stop('timeout'),CANDIDATE_LIMITS.timeoutMs);
  for(const [name,stream] of [['stdout',child.stdout],['stderr',child.stderr]])stream.on('data',chunk=>{
   const remaining=Math.max(0,CANDIDATE_LIMITS.outputBytes-size);size+=chunk.length;
   const text=chunk.subarray(0,remaining).toString('utf8');if(name==='stdout')stdout+=text;else stderr+=text;
   if(size>CANDIDATE_LIMITS.outputBytes)stop('output-budget');
  });
  child.on('error',()=>{problem='spawn-failed';});
  child.on('close',(code,signal)=>{clearTimeout(timer);resolveResult({executable:process.execPath,args,cwd:tree,startedAt,finishedAt:new Date().toISOString(),code,signal,problem,stdout,stderr,counts:countsFromTap(stdout),emptyFiles:files.filter(file=>stdout.split('\n').includes('# Subtest: '+file))});});
 });
}
function passed(result) {
 const c=result.counts;
 return result.code===0&&!result.signal&&!result.problem&&result.emptyFiles?.length===0&&c&&Number.isSafeInteger(c.tests)&&c.tests>0&&c.pass===c.tests&&c.fail===0&&c.cancelled===0&&c.skipped===0&&c.todo===0;
}
function assertReviewedTests(manifest,tree) {
 for(const path of manifest.paths.filter(path=>path.startsWith('test/'))) {
  const expected=manifest.before.find(file=>file.path===path)?.identity.sha256??manifest.regressions.find(file=>file.path===path)?.sha256;
  if(tree.files.find(file=>file.path===path)?.sha256!==expected)throw new Error('Reviewed test identity mismatch');
 }
}

export async function verifyCandidate(token) {
 const {store,manifest}=await openCandidate(token);
 try {
  // Boundary/identity errors throw without writing ANY new proof. The caller
  // must report the blocker externally, never fall back through a failed store.
  await assertOriginal(manifest);
  const before=await treeInventory(store,manifest.id+'/tree',manifest.paths);
  assertReviewedTests(manifest,before);
  await privateDirectory(store,manifest.id+'/scratch');
  const result=await runSuite(join(token.storageRoot,manifest.id,'tree'),join(token.storageRoot,manifest.id,'scratch'),manifest.suite.files);
  await store.verifyBoundary();
  await store.assertDirectory(manifest.id+'/tree');await assertOriginal(manifest);
  const after=await treeInventory(store,manifest.id+'/tree',manifest.paths);
  if(after.sha256!==before.sha256)throw new Error('Candidate changed during validation');
  const ok=passed(result);
  const proof={schemaVersion:1,candidateId:manifest.id,manifestSha256:token.manifestSha256,status:ok?'prepared':'blocked',scope:manifest.scope,tree:before,test:result,blocker:ok?null:'Selected suite failed, empty, skipped, incomplete or unsupported'};
  await privateDirectory(store);await privateDirectory(store,manifest.id);
  await privateDirectory(store,manifest.id+'/scratch');
  await store.assertDirectory(manifest.id+'/tree');
  const proofId=randomUUID(),content=encode(proof);
  await store.directory(manifest.id+'/checks',{create:true});await privateDirectory(store,manifest.id+'/checks');
  await store.assertDirectory(manifest.id+'/tree');
  await store.write(manifest.id+'/checks/'+proofId+'.json',content);
  return {...token,status:proof.status,proofId,proofSha256:hash(content),treeSha256:proof.tree?.sha256??null,blocker:proof.blocker};
 }finally{await store.close();}
}

// Read-only pre-integration gate. Main still owns independent review/publication.
export async function validateCandidate(token) {
 const {store,manifest}=await openCandidate(token);
 try {
  if(!/^[a-f0-9-]{36}$/.test(token.proofId)||! /^[a-f0-9]{64}$/.test(token.proofSha256))throw new Error('Retained proof identity required');
  await privateDirectory(store,manifest.id+'/checks');
  const file=await readRegular(store,manifest.id+'/checks/'+token.proofId+'.json',true);
  if(file.identity.sha256!==token.proofSha256)throw new Error('Proof identity mismatch');
  const proof=JSON.parse(file.content);
  if(proof.status!=='prepared'||proof.candidateId!==manifest.id||proof.manifestSha256!==token.manifestSha256||!passed(proof.test))throw new Error('Candidate proof is blocked or mismatched');
  await assertOriginal(manifest);
  const current=await treeInventory(store,manifest.id+'/tree',manifest.paths);assertReviewedTests(manifest,current);
  if(current.sha256!==proof.tree.sha256)throw new Error('Candidate content identity mismatch');
  await store.verifyBoundary();
  return {status:'prepared',scope:manifest.scope,candidateId:manifest.id,manifestSha256:token.manifestSha256,treeSha256:current.sha256,proofSha256:token.proofSha256,integration:'requires-main-review'};
 }finally{await store.close();}
}
