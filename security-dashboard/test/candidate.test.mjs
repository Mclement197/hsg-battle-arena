import test from 'node:test';
import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {prepareCandidate, verifyCandidate, validateCandidate, CANDIDATE_LIMITS} from '../src/candidate.mjs';

const sha = text => createHash('sha256').update(text).digest('hex');
const passing = "import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';test('actual candidate static bytes',()=>assert.equal(readFileSync('public/app.js','utf8'),'patched'));";
async function fixture(t,testSource=passing) {
 // Do not use shared /tmp or the real application/data tree.
 const root=await fs.mkdtemp(join(homedir(),'.candidate-test-'));
 t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const sourceRoot=join(root,'served'),storageRoot=join(root,'private');
 await fs.mkdir(join(sourceRoot,'game/public'),{recursive:true});await fs.mkdir(join(sourceRoot,'game/test'));
 await fs.mkdir(storageRoot,{mode:0o700});
 await fs.writeFile(join(sourceRoot,'game/public/app.js'),'original');
 await fs.writeFile(join(sourceRoot,'game/test/static.test.mjs'),testSource);
 const options={sourceRoot,storageRoot,component:'game',servedRoots:[sourceRoot],paths:['public/app.js','test/static.test.mjs'],suite:{id:'static-regression',reviewed:true,files:['test/static.test.mjs']}};
 return {root,sourceRoot,storageRoot,options,original:join(sourceRoot,'game/public/app.js')};
}
async function proof(token) {return JSON.parse(await fs.readFile(join(token.storageRoot,token.id,'checks',token.proofId+'.json'),'utf8'));}

test('copies actual dirty/untracked selection, not Git index; positive restricted Node test binds proof to patched bytes',async t=>{
 const f=await fixture(t);
 execFileSync('git',['init','-q',f.sourceRoot]);
 execFileSync('git',['-C',f.sourceRoot,'add','game/public/app.js']);
 assert.equal(execFileSync('git',['-C',f.sourceRoot,'show',':game/public/app.js'],{encoding:'utf8'}),'original');
 await fs.writeFile(f.original,'dirty-uncommitted');
 const token=await prepareCandidate(f.options),manifest=JSON.parse(await fs.readFile(join(f.storageRoot,token.id,'manifest.json')));
 assert.equal(await fs.readFile(join(token.path,'public/app.js'),'utf8'),'dirty-uncommitted');
 assert.equal(manifest.before.find(f=>f.path==='public/app.js').identity.sha256,sha('dirty-uncommitted'));
 assert.equal(manifest.copied.find(f=>f.path==='public/app.js').sha256,sha('dirty-uncommitted'));
 assert.equal(manifest.scope,'explicit-selected-files-only');assert.equal(manifest.paths.length,2);
 assert.notEqual((await fs.stat(f.original)).ino,(await fs.stat(join(token.path,'public/app.js'))).ino);
 assert.equal((await fs.stat(join(token.path,'public/app.js'))).nlink,1);
 assert.equal((await fs.stat(join(token.path,'public/app.js'))).mode&0o777,0o600);
 await fs.writeFile(join(token.path,'public/app.js'),'patched');
 const verified=await verifyCandidate(token),record=await proof(verified);
 assert.equal(verified.status,'prepared',record.test?.stderr+' '+record.test?.stdout+' '+record.blocker);
 assert.equal(record.test.counts.pass,1);assert.equal(record.test.counts.fail,0);
 assert.equal(record.test.cwd,token.path);assert.ok(record.test.args.includes('--permission'));
 assert.equal(record.tree.files.find(f=>f.path==='public/app.js').sha256,sha('patched'));
 assert.equal(sha(await fs.readFile(join(f.storageRoot,token.id,'checks',verified.proofId+'.json'))),verified.proofSha256);
 const validation=await validateCandidate(verified);
 assert.equal(validation.integration,'requires-main-review');assert.equal(validation.treeSha256,verified.treeSha256);
 assert.equal(await fs.readFile(f.original,'utf8'),'dirty-uncommitted');
});

test('simulated served static file stays byte-identical after candidate patch and real failing validation',async t=>{
 const f=await fixture(t),before=await fs.readFile(f.original),beforeStat=await fs.stat(f.original);
 const token=await prepareCandidate(f.options);await fs.writeFile(join(token.path,'public/app.js'),'wrong-fix');
 const result=await verifyCandidate(token),record=await proof(result);
 assert.equal(result.status,'blocked');assert.equal(record.test.code,1);assert.equal(record.test.counts.fail,1);
 assert.deepEqual(await fs.readFile(f.original),before);assert.equal((await fs.stat(f.original)).ino,beforeStat.ino);
 await assert.rejects(validateCandidate(result),/blocked/);
});

test('native permissions deny direct original-file writes by a real fixture test',async t=>{
 const f=await fixture(t);
 await fs.writeFile(join(f.sourceRoot,'game/test/static.test.mjs'),"import test from 'node:test';import {writeFileSync} from 'node:fs';test('forbidden write',()=>writeFileSync("+JSON.stringify(f.original)+",'published-by-test'));" );
 const token=await prepareCandidate(f.options),result=await verifyCandidate(token),record=await proof(result);
 assert.equal(result.status,'blocked');assert.match(record.test.stdout,/ERR_ACCESS_DENIED|Access to this API has been restricted/);
 assert.equal(await fs.readFile(f.original,'utf8'),'original');
});

test('missing imports in partial copy are blocked, never a full-app verification claim',async t=>{
 const f=await fixture(t,"import '../src/not-selected.mjs';");
 const token=await prepareCandidate(f.options),result=await verifyCandidate(token);
 assert.equal(result.status,'blocked');assert.equal((await proof(result)).test.code,1);
 assert.equal(await fs.readFile(f.original,'utf8'),'original');
});

test('empty, skipped, todo, output-over-budget and external-command suites fail closed',async t=>{
 for(const source of [
  "// no tests",
  "import test from 'node:test';test.skip('not evidence',()=>{});",
  "import test from 'node:test';test.todo('not evidence');",
  "import test from 'node:test';test('noisy',()=>console.log('x'.repeat(300000)));",
  "import test from 'node:test';import {execSync} from 'node:child_process';test('no commands',()=>execSync('true'));"
 ]) {
  const f=await fixture(t,source),token=await prepareCandidate(f.options),result=await verifyCandidate(token);
  assert.equal(result.status,'blocked');await assert.rejects(validateCandidate(result));
  const record=await proof(result);assert.ok(record.test);
  assert.ok(Buffer.byteLength(record.test.stdout)+Buffer.byteLength(record.test.stderr)<=CANDIDATE_LIMITS.outputBytes);
  assert.equal(await fs.readFile(f.original,'utf8'),'original');
 }
});

test('rejects unsafe, ambiguous, absent, directory, hardlinked and symbolic source inputs without touching originals',async t=>{
 const f=await fixture(t);
 for(const paths of [['../escape'],['/etc/passwd'],['public//app.js'],['public/./app.js'],['public\\app.js'],['public/app.js','public/app.js'],['public/app.js','PUBLIC/app.js'],['public','public/app.js'],['public'],['missing'],['.git/config'],['node_modules/a.js']]) {
  await assert.rejects(prepareCandidate({...f.options,paths}));
 }
 await fs.symlink(f.original,join(f.sourceRoot,'game/public/link.js'));
 await assert.rejects(prepareCandidate({...f.options,paths:['public/link.js','test/static.test.mjs']}));
 await fs.symlink(join(f.sourceRoot,'game/public'),join(f.sourceRoot,'game/alias'));
 await assert.rejects(prepareCandidate({...f.options,paths:['alias/app.js','test/static.test.mjs']}));
 await fs.link(f.original,join(f.sourceRoot,'game/public/hard.js'));
 await assert.rejects(prepareCandidate(f.options));await fs.unlink(join(f.sourceRoot,'game/public/hard.js'));
 execFileSync('mkfifo',[join(f.sourceRoot,'game/public/pipe')]);
 await assert.rejects(prepareCandidate({...f.options,paths:['public/pipe','test/static.test.mjs']}));
 assert.equal(await fs.readFile(f.original,'utf8'),'original');assert.deepEqual(await fs.readdir(f.storageRoot),[]);
});

test('rejects storage/source overlap, insecure or symlink storage and unreviewed test plans',async t=>{
 const f=await fixture(t);
 await assert.rejects(prepareCandidate({...f.options,storageRoot:join(f.sourceRoot,'candidates')}),/overlaps/);
 await assert.rejects(prepareCandidate({...f.options,servedRoots:[]}),/served roots/);
 await assert.rejects(prepareCandidate({...f.options,component:'__proto__'}),/component/);
 await assert.rejects(prepareCandidate({...f.options,suite:{...f.options.suite,reviewed:false}}),/reviewed/);
 await assert.rejects(prepareCandidate({...f.options,suite:{id:'run',reviewed:true,files:['public/app.js']}}),/tests/);
 const alias=join(f.root,'alias');await fs.symlink(f.storageRoot,alias);
 await assert.rejects(prepareCandidate({...f.options,storageRoot:alias}));
 await fs.chmod(f.storageRoot,0o755);
 await assert.rejects(prepareCandidate(f.options),/owner-only/);
 assert.equal((await fs.stat(f.storageRoot)).mode&0o777,0o755);assert.equal(await fs.readFile(f.original,'utf8'),'original');
});

test('enforces file count, single-file and total byte copy budgets before publishing a manifest',async t=>{
 const f=await fixture(t);
 await assert.rejects(prepareCandidate({...f.options,paths:Array.from({length:257},(_,i)=>'f'+i)}),/budget/);
 await fs.writeFile(f.original,Buffer.alloc(CANDIDATE_LIMITS.fileBytes+1));
 await assert.rejects(prepareCandidate(f.options),/oversized/);
 const paths=['test/static.test.mjs'];
 for(let i=0;i<9;i++){const path='public/f'+i;paths.push(path);await fs.writeFile(join(f.sourceRoot,'game',path),Buffer.alloc(CANDIDATE_LIMITS.fileBytes));}
 await assert.rejects(prepareCandidate({...f.options,paths}),/byte budget/);
 assert.deepEqual(await fs.readdir(f.storageRoot),[]);
});

test('blocks modified reviewed tests, unexpected candidate files, symlinks and candidate hardlinks',async t=>{
 for(const mutation of ['test','extra','symlink','hardlink']) {
  const f=await fixture(t),token=await prepareCandidate(f.options);
  if(mutation==='test')await fs.writeFile(join(token.path,'test/static.test.mjs'),"import test from 'node:test';test('cheat',()=>{});");
  if(mutation==='extra')await fs.writeFile(join(token.path,'public/extra.js'),'extra');
  if(mutation==='symlink'){await fs.unlink(join(token.path,'public/app.js'));await fs.symlink(f.original,join(token.path,'public/app.js'));}
  if(mutation==='hardlink'){await fs.unlink(join(token.path,'public/app.js'));await fs.link(f.original,join(token.path,'public/app.js'));}
  await assert.rejects(verifyCandidate(token));
  await assert.rejects(fs.stat(join(f.storageRoot,token.id,'checks')),{code:'ENOENT'});
  assert.equal(await fs.readFile(f.original,'utf8'),'original');
 }
});

test('retained identities reject stale source, modified manifest, modified proof and later candidate patch',async t=>{
 for(const mutation of ['source','manifest','proof','candidate','token']) {
  const f=await fixture(t),token=await prepareCandidate(f.options);await fs.writeFile(join(token.path,'public/app.js'),'patched');
  const checked=await verifyCandidate(token);assert.equal(checked.status,'prepared');
  if(mutation==='source')await fs.writeFile(f.original,'concurrent-owner-edit');
  if(mutation==='manifest')await fs.appendFile(join(f.storageRoot,token.id,'manifest.json'),' ');
  if(mutation==='proof')await fs.appendFile(join(f.storageRoot,token.id,'checks',checked.proofId+'.json'),' ');
  if(mutation==='candidate')await fs.writeFile(join(token.path,'public/app.js'),'later-patch');
  if(mutation==='token')checked.manifestSha256='0'.repeat(64);
  await assert.rejects(validateCandidate(checked),/identity mismatch/);
  assert.equal(await fs.readFile(f.original,'utf8'),mutation==='source'?'concurrent-owner-edit':'original');
 }
});

test('original inode replacement with identical bytes is stale; detected root symlink swaps abort safely',async t=>{
 const f=await fixture(t),token=await prepareCandidate(f.options);
 await fs.rename(f.original,f.original+'.old');await fs.writeFile(f.original,'original');
 await assert.rejects(verifyCandidate(token),/identity mismatch/);
 await assert.rejects(fs.stat(join(f.storageRoot,token.id,'checks')),{code:'ENOENT'});
 const f2=await fixture(t),token2=await prepareCandidate(f2.options);
 await fs.rename(f2.storageRoot,f2.storageRoot+'-owned');await fs.symlink(f2.storageRoot+'-owned',f2.storageRoot);
 await assert.rejects(verifyCandidate(token2));assert.equal(await fs.readFile(f2.original,'utf8'),'original');
});


test('new reviewed digest-bound regression is private: red then candidate patch green, no original test edit',async t=>{
 const f=await fixture(t),regression={path:'test/new-security.test.mjs',reviewed:true,content:passing,sha256:sha(passing)};
 const options={...f.options,paths:['public/app.js'],regressions:[regression],suite:{id:'new-security-regression',reviewed:true,files:[regression.path]}};
 const token=await prepareCandidate(options),manifest=JSON.parse(await fs.readFile(join(f.storageRoot,token.id,'manifest.json')));
 assert.equal(manifest.regressions[0].sha256,sha(passing));assert.deepEqual(manifest.sourcePaths,['public/app.js']);
 await assert.rejects(fs.stat(join(f.sourceRoot,'game',regression.path)),{code:'ENOENT'});
 const red=await verifyCandidate(token);assert.equal(red.status,'blocked');assert.equal((await proof(red)).test.counts.fail,1);
 await fs.writeFile(join(token.path,'public/app.js'),'patched');
 const green=await verifyCandidate(token);assert.equal(green.status,'prepared');await validateCandidate(green);
 assert.equal((await fs.stat(join(f.storageRoot,token.id,'checks',green.proofId+'.json'))).mode&0o777,0o600);
 assert.equal((await fs.stat(join(f.storageRoot,token.id,'checks'))).mode&0o777,0o700);
 assert.equal(await fs.readFile(f.original,'utf8'),'original');
 await assert.rejects(fs.stat(join(f.sourceRoot,'game',regression.path)),{code:'ENOENT'});
 await fs.writeFile(join(token.path,regression.path),'// weakened expectations');
 await assert.rejects(verifyCandidate(token),/Reviewed test identity/);
 assert.equal((await fs.readdir(join(f.storageRoot,token.id,'checks'))).length,2,'no new proof after failed identity boundary');
});

test('new regressions reject wrong digests, missing review, source collisions, unsafe names and budgets',async t=>{
 const f=await fixture(t),regression={path:'test/new-security.test.mjs',reviewed:true,content:passing,sha256:sha(passing)};
 const base={...f.options,paths:['public/app.js'],suite:{id:'new-regression',reviewed:true,files:[regression.path]}};
 for(const change of [{sha256:'0'.repeat(64)},{reviewed:false},{path:'../evil.test.mjs'},{path:'public/executable.mjs'},{content:'x'.repeat(CANDIDATE_LIMITS.fileBytes+1)}]) {
  await assert.rejects(prepareCandidate({...base,regressions:[{...regression,...change}]}));
 }
 await assert.rejects(prepareCandidate({...f.options,regressions:[{...regression,path:'test/static.test.mjs'}]}));
 await assert.rejects(prepareCandidate({...base,regressions:[{...regression,path:'test/static.test.mjs'}],suite:f.options.suite}),/conflicts/);
 const token=await prepareCandidate({...base,regressions:[regression]});
 await fs.writeFile(join(f.sourceRoot,'game',regression.path),'concurrent owner test');
 await assert.rejects(verifyCandidate(token),/conflicts/);
 await assert.rejects(fs.stat(join(f.storageRoot,token.id,'checks')),{code:'ENOENT'});
 assert.equal(await fs.readFile(f.original,'utf8'),'original');
});

test('tree boundary replacement during real test completion aborts without writing through any boundary',async t=>{
 const source="import test from 'node:test';import {writeFileSync} from 'node:fs';import {join} from 'node:path';test('validation window',async()=>{writeFileSync(join(process.env.TMPDIR,'started'),'1');await new Promise(resolve=>setTimeout(resolve,250));});";
 const f=await fixture(t,source),token=await prepareCandidate(f.options),outside=join(f.root,'outside');
 await fs.mkdir(outside,{mode:0o700});
 const verification=verifyCandidate(token);verification.catch(()=>{});
 let started=false;
 for(let i=0;i<100;i++){try{await fs.stat(join(f.storageRoot,token.id,'scratch/started'));started=true;break;}catch(e){if(e.code!=='ENOENT')throw e;}await new Promise(resolve=>setTimeout(resolve,10));}
 assert.equal(started,true);
 await fs.rename(token.path,token.path+'-owned');await fs.symlink(outside,token.path);
 await assert.rejects(verification);
 await assert.rejects(fs.stat(join(f.storageRoot,token.id,'checks')),{code:'ENOENT'});
 assert.deepEqual(await fs.readdir(outside),[]);assert.equal(await fs.readFile(f.original,'utf8'),'original');
});


test('P2: every staged private regression must execute; omission rejects before candidate publication',async t=>{
 const source="import test from 'node:test';test('passing control',()=>{});";
 const f=await fixture(t,source),content="import test from 'node:test';import assert from 'node:assert/strict';test('must execute',()=>assert.fail('reproduced bug'));";
 const regression={path:'test/must-execute.test.mjs',content,sha256:sha(content),reviewed:true};
 await assert.rejects(prepareCandidate({...f.options,regressions:[regression]}),/Every private regression must be included in the suite/);
 assert.deepEqual(await fs.readdir(f.storageRoot),[]);
 assert.equal(await fs.readFile(f.original,'utf8'),'original');
});

test('P2: complete storage ancestor chmod during real child test rejects with no proof publication',async t=>{
 const source="import test from 'node:test';import {writeFileSync} from 'node:fs';import {join} from 'node:path';test('validation window',async()=>{writeFileSync(join(process.env.TMPDIR,'started'),'1');await new Promise(resolve=>setTimeout(resolve,250));});";
 const f=await fixture(t,source),token=await prepareCandidate(f.options);
 const verification=verifyCandidate(token);verification.catch(()=>{});
 let started=false;
 for(let i=0;i<100;i++){try{await fs.stat(join(f.storageRoot,token.id,'scratch/started'));started=true;break;}catch(e){if(e.code!=='ENOENT')throw e;}await new Promise(resolve=>setTimeout(resolve,10));}
 assert.equal(started,true);await fs.chmod(f.root,0o777);
 try {
  await assert.rejects(verification,/Unsafe candidate storage ancestor/);
  await assert.rejects(fs.stat(join(f.storageRoot,token.id,'checks')),{code:'ENOENT'});
  assert.equal(await fs.readFile(f.original,'utf8'),'original');
 }finally{await fs.chmod(f.root,0o700);}
});

test('mixed empty and nonempty private regressions execute but cannot earn prepared proof',async t=>{
 const f=await fixture(t),sources=[['test/empty.test.mjs','// intentionally empty'],['test/real.test.mjs',"import test from 'node:test';test('real control',()=>{});"]];
 const regressions=sources.map(([path,content])=>({path,content,sha256:sha(content),reviewed:true}));
 const token=await prepareCandidate({...f.options,paths:['public/app.js'],regressions,suite:{id:'mixed-regressions',reviewed:true,files:regressions.map(f=>f.path)}});
 const checked=await verifyCandidate(token),record=await proof(checked);
 assert.equal(checked.status,'blocked');assert.deepEqual(record.test.emptyFiles,['test/empty.test.mjs']);
 await assert.rejects(validateCandidate(checked),/blocked/);
 assert.equal(await fs.readFile(f.original,'utf8'),'original');
});


test('P2: safe-mode ancestor replacement cannot evade retained descriptor identity checks',async t=>{
 const source="import test from 'node:test';import {writeFileSync} from 'node:fs';import {join} from 'node:path';test('validation window',async()=>{writeFileSync(join(process.env.TMPDIR,'started'),'1');await new Promise(resolve=>setTimeout(resolve,250));});";
 const f=await fixture(t,source),token=await prepareCandidate(f.options),retired=f.root+'-retired';
 t.after(()=>fs.rm(retired,{recursive:true,force:true}));
 const verification=verifyCandidate(token);verification.catch(()=>{});
 let started=false;
 for(let i=0;i<100;i++){try{await fs.stat(join(f.storageRoot,token.id,'scratch/started'));started=true;break;}catch(e){if(e.code!=='ENOENT')throw e;}await new Promise(resolve=>setTimeout(resolve,10));}
 assert.equal(started,true);
 await fs.rename(f.root,retired);await fs.mkdir(f.root,{mode:0o700});
 await fs.rename(join(retired,'served'),f.sourceRoot);await fs.rename(join(retired,'private'),f.storageRoot);
 await assert.rejects(verification,/storage ancestor identity changed/);
 await assert.rejects(fs.stat(join(f.storageRoot,token.id,'checks')),{code:'ENOENT'});
 assert.equal(await fs.readFile(f.original,'utf8'),'original');
});
