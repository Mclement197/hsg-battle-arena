import test from 'node:test';
import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID,createHash} from 'node:crypto';
import {command,DATA} from '../src/scan.mjs';
import {openArtifacts} from '../src/artifacts.mjs';
import {scanSecrets,secretFindings,stageSecrets,SECRET_CONFIG} from '../src/secrets.mjs';
import {reconcile,publicSnapshot} from '../src/model.mjs';
import {securityHandler} from '../src/handler.mjs';
import {createServer,get} from 'node:http';
import {execFile as execFileCallback} from 'node:child_process';
import {promisify} from 'node:util';
const execFile=promisify(execFileCallback);
const apps={game:'game',usage:'usage-dashboard',architecture:'architecture-dashboard',security:'security-dashboard'};
async function fixture(t,files={}) {
 const dir=await fs.mkdtemp(join(tmpdir(),'secrets-test-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const root=join(dir,'repo'),data=join(dir,'data');await fs.mkdir(root);await fs.mkdir(data);
 assert.equal((await command('git',['init','--quiet'],{cwd:root})).code,0);
 for(const [file,value] of Object.entries({'.gitignore':'.env\n.env.*\n!.env.example\n*.pem\n*.key\nnode_modules/\n',...files})) {await fs.mkdir(join(root,file,'..'),{recursive:true});await fs.writeFile(join(root,file),value);}
 const store=await openArtifacts(data);t.after(()=>store.close());await store.directory('run',{create:true});
 return {root,apps,store,prefix:'run',tool:join(DATA,'tools/gitleaks'),execute:command,dir};
}
const scan=async(t,files)=>scanSecrets(await fixture(t,files));
const rules=result=>result.findings.map(f=>f.evidence.rule);
const suffix='aB3dE6gH9jK2mN5pQ8sT1vW4xY7zC0fR';
test('maintained provider and private-key rules remain enabled; inline allow comments cannot hide them',async t=>{
 const tokens=[['AK','IA','ABCDEFGHIJKLMNOP'].join(''),'ghp_'+suffix+'1234','glpat-'+suffix.slice(0,20),'sk_live_'+suffix,'sk-ant-api03-'+suffix.repeat(3).slice(0,93)+'AA','sk-'+suffix.slice(0,20)+'T3BlbkFJ'+suffix.slice(0,20)];
 const result=await scan(t,{'game/providers.txt':tokens.map(s=>'credential="'+s+'" # gitleaks:allow').join('\n'),'game/key.pem':'-----BEGIN PRIVATE KEY-----\n'+suffix.repeat(4)+'\n-----END PRIVATE KEY-----'});
 for(const rule of ['aws-access-token','github-pat','gitlab-pat','stripe-access-token','anthropic-api-key','openai-api-key','private-key'])assert.ok(rules(result).includes(rule),rule);
 const serialized=JSON.stringify(result);for(const token of tokens)assert.ok(!serialized.includes(token));
});
test('browser-public secret names detect references and low entropy assignments for all four frameworks',async t=>{
 const lines=[];for(const prefix of ['NEXT_PUBLIC_','VITE_','EXPO_PUBLIC_','REACT_APP_']) {
  lines.push('const x = process.env.'+prefix+'SUPABASE_SERVICE_ROLE_KEY;');
  lines.push(prefix+'JWT_SECRET=weak-but-not-empty');
 }
 const result=await scan(t,{'game/browser.txt':lines.join('\n')});assert.equal(rules(result).filter(r=>r==='client-public-secret').length,8);
 const vite=await scan(t,{'game/vite.js':'const x = import.meta.env.'+['VITE','OPENAI_API_KEY'].join('_')+';'});assert.ok(rules(vite).includes('client-public-secret'));
});
test('safe client configuration, publishable keys and placeholders do not match the new public-secret policy',async t=>{
 const lines=['NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_live_'+suffix,'VITE_FIREBASE_API_KEY=AIza'+suffix,'EXPO_PUBLIC_SUPABASE_ANON_KEY=public-anon-key','REACT_APP_ANALYTICS_ID=G-1234567890','VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_'+suffix,'VITE_JWT_SECRET=replace_me','NEXT_PUBLIC_CLIENT_SECRET=','const x = process.env.VITE_FIREBASE_API_KEY;','const x = process.env.SERVER_PRIVATE_KEY;'];
 const result=await scan(t,{'game/safe.txt':lines.join('\n')});assert.ok(!rules(result).includes('client-public-secret'));
 // Existing upstream JWT/GCP/generic candidate rules are not globally disabled
 // by a public-looking variable name; candidates still require private review.
 const disguised=await scan(t,{'game/disguised.txt':'VITE_FIREBASE_API_KEY=sk_live_'+suffix});assert.ok(rules(disguised).includes('stripe-access-token'));
});
test('database URLs detect actual password components across schemes, not passwordless URLs/placeholders',async t=>{
 const schemes=['postgres','postgresql','mysql','mariadb','mongodb+srv','mssql','rediss'];
 const positive=await scan(t,{'game/db.txt':schemes.map(p=>p+'://svc:nonempty-password@db.invalid/data').join('\n')});
 assert.equal(rules(positive).filter(r=>r==='database-credential-url').length,schemes.length);
 const negative=await scan(t,{'game/db.txt':['postgresql://db.invalid/data','mysql://svc@db.invalid/data','mongodb://svc:replace_me@db.invalid/data','const x=process.env.DATABASE_URL'].join('\n')});assert.ok(!rules(negative).includes('database-credential-url'));
});
test('tracked, untracked, ignored and root dotenv variants plus private key files share one deduplicated inventory',async t=>{
 const opts=await fixture(t,{'.env':'SAFE=1','game/.env.production':'credential='+['AK','IA','ABCDEFGHIJKLMNOP'].join(''),'game/.env.example':'SAFE=3','game/.env.tracked':'SAFE=4','docs/settings.toml':'safe=true','outside/.env':'MUST_NOT_SCAN=1','game/node_modules/pkg/.env':'MUST_NOT_SCAN=2','local.key':'not-a-private-key'});
 assert.equal((await command('git',['add','-f','game/.env.tracked'],{cwd:opts.root})).code,0);
 const result=await scanSecrets(opts);assert.equal(result.scope.environmentFiles,4);assert.equal(result.scope.ignoredCredentialFiles,3);assert.equal(result.scope.files,6);assert.equal(result.status,'ok');assert.ok(rules(result).includes('aws-access-token'));
 assert.deepEqual(await fs.readdir(join(opts.dir,'data','run')),['gitleaks-redacted.json']);
});
test('explicit binary and oversized exclusions are counted, not silently represented as scanned',async t=>{
 const opts=await fixture(t,{'game/binary.txt':Buffer.from([1,0,2]),'game/big.txt':Buffer.alloc(1024*1024+1,65),'game/ok.txt':'safe'});
 const result=await scanSecrets(opts);assert.equal(result.scope.excludedBinary,1);assert.equal(result.scope.excludedOversize,1);assert.equal(result.scope.files,1);
});
test('selected symlink, missing and unreadable input fail closed without reading another scope',async t=>{
 const opts=await fixture(t,{'game/ok.txt':'safe'});await fs.symlink(join(opts.dir,'not-in-repo'),join(opts.root,'game','link.txt'));
 await assert.rejects(scanSecrets(opts));
 const missing=await fixture(t);const execute=async()=>({code:0,stdout:'game/missing.txt\0'});await assert.rejects(stageSecrets({...missing,execute}));
 const unreadable=await fixture(t,{'game/blocked.txt':'safe'});await fs.chmod(join(unreadable.root,'game/blocked.txt'),0o000);await assert.rejects(scanSecrets(unreadable));
});
test('missing scanner is unavailable, never a successful empty scan',async t=>{const opts=await fixture(t);const result=await scanSecrets({...opts,tool:join(opts.root,'missing-tool')});assert.equal(result.status,'unavailable');});
for(const fault of ['timeout','nonzero','malformed','inconsistent','unknown-shape','inventory'])test('partial '+fault+' stays failed and cannot resolve incidents',async t=>{
 const opts=await fixture(t,{'game/ok.txt':'safe'});let scans=0;
 const execute=async(file,args,options)=>{
  if(file==='git'&&fault==='inventory')return {code:1,stdout:''};
  if(file!==opts.tool||++scans===1)return command(file,args,options);
  if(fault==='timeout')return {code:-1,failed:true,stdout:''};
  if(fault==='nonzero')return {code:2,stdout:''};
  const path=args[args.indexOf('--report-path')+1];await fs.writeFile(path,fault==='malformed'?'not-json':JSON.stringify(fault==='unknown-shape'?[{}]:[]));return {code:['inconsistent','unknown-shape'].includes(fault)?1:0,stdout:''};
 };
 await assert.rejects(scanSecrets({...opts,execute}));
 const original={id:randomUUID(),finishedAt:new Date().toISOString(),findings:[{source:'secrets',kind:'secret',component:'game',key:'existing',severity:'high',evidence:{}}],scans:[{id:'secrets',category:'secrets',status:'ok'}]};
 const state=reconcile(reconcile(null,original).state,{...original,id:randomUUID(),findings:[],scans:[{id:'secrets',category:'secrets',status:'failed'}]}).state;
 const projected=publicSnapshot(state);assert.equal(state.incidents[0].status,'open');assert.equal(projected.score.dimensions.secrets.value,null);assert.equal(projected.scans[4].findingCount,null);
});
test('duplicate/overlapping matches collapse; distinct same-line spans retain unconditional canonical identities',()=>{
 const raw={File:'/stage/game/a.js',RuleID:'github-pat',StartLine:1,EndLine:1,StartColumn:15,EndColumn:54,Secret:'PRIVATE_CANARY',Match:'PRIVATE_CANARY',Fingerprint:'PRIVATE_CANARY'};
 const opts={staging:'/stage',manifest:new Set(['game/a.js']),apps};
 const f=secretFindings([raw,raw,{...raw,RuleID:'generic-api-key',StartColumn:1}],opts);assert.equal(f.length,1);
 assert.equal(f[0].key,createHash('sha256').update(JSON.stringify(['game/a.js','github-pat','1',15,1,54])).digest('hex'));
 const separate=secretFindings([raw,{...raw,StartColumn:70,EndColumn:109}],opts);assert.equal(separate.length,2);assert.notEqual(separate[0].key,separate[1].key);
 assert.ok(!JSON.stringify(f).includes('PRIVATE_CANARY'));assert.throws(()=>secretFindings([{...raw,File:'/outside/a.js'}],opts));
 const state=reconcile(null,{id:randomUUID(),finishedAt:new Date().toISOString(),findings:f,scans:[{id:'secrets',category:'secrets',status:'ok',findingCount:1}],secretScope:{files:1,bytes:10,private:'PRIVATE_CANARY'}}).state;
 const publicJSON=JSON.stringify(publicSnapshot(state));for(const value of ['PRIVATE_CANARY','a.js','github-pat'])assert.ok(!publicJSON.includes(value));
});

test('existing HTTP summary integrates v2 scope/counts and secret findings without public paths, rules or values',async t=>{
 const result=await scan(t,{'game/.env.production':'VITE_'+['JWT','SECRET'].join('_')+'=nonempty-password'});
 assert.equal(result.findings.length,1);
 const at=new Date().toISOString();const state=reconcile(null,{id:randomUUID(),startedAt:at,finishedAt:at,findings:result.findings,secretScope:{...result.scope,private:'PRIVATE_CANARY'},scans:[{id:'secrets',category:'secrets',status:'ok',findingCount:1}],metrics:{}}).state;
 const handler=securityHandler({loadState:async()=>state,loadScheduler:async()=>null});
 const server=createServer(async(req,res)=>{if(!await handler(req,res)){res.writeHead(404);res.end();}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();}));
 const response=await new Promise((resolve,reject)=>{get('http://127.0.0.1:'+server.address().port+'/security/api/summary',res=>{let body='';res.on('data',chunk=>{body+=chunk;});res.on('end',()=>resolve({status:res.statusCode,body}));}).on('error',reject);});assert.equal(response.status,200);const body=response.body,p=JSON.parse(body);
 assert.equal(p.scannerManifest.expectedCount,10);assert.equal(p.incidents[0].source,'secrets');assert.equal(p.incidents[0].title,'Potential secret detected (value withheld)');assert.equal(p.metrics.secrets.policyVersion,2);assert.equal(p.metrics.secrets.environmentFiles,1);assert.equal(p.metrics.secrets.ignoredCredentialFiles,1);assert.equal(p.scans.find(s=>s.source==='secrets').findingCount,1);
 for(const privateText of ['PRIVATE_CANARY','nonempty-password','.env.production','client-public-secret'])assert.ok(!body.includes(privateText));
 state.latestRun.scans[0].status='failed';const failed=publicSnapshot(state);assert.equal(failed.metrics.secrets.scannedFiles,null);assert.equal(failed.scans.find(s=>s.source==='secrets').findingCount,null);assert.equal(failed.score.dimensions.secrets.value,null);
});


test('review P1: tracked build/dist/coverage sources remain scanned and cannot falsely resolve legacy incidents',async t=>{
 const token=['AK','IA','ABCDEFGHIJKLMNOP'].join('');const files=Object.fromEntries(['build','dist','coverage'].map(dir=>['game/'+dir+'/config.js','const credential="'+token+'";']));
 const opts=await fixture(t,{'.gitignore':'build/\ndist/\ncoverage/\n',...files});
 assert.equal((await command('git',['add','-f',...Object.keys(files)],{cwd:opts.root})).code,0);
 const result=await scanSecrets(opts);assert.equal(result.findings.length,3);assert.equal(result.scope.files,3);
 const legacy=result.findings.map(f=>({...f,key:createHash('sha256').update(JSON.stringify([f.evidence.file,f.evidence.rule,String(f.evidence.line)])).digest('hex'),evidence:{file:f.evidence.file,rule:f.evidence.rule,line:f.evidence.line,redacted:true}}));
 const make=findings=>({id:randomUUID(),finishedAt:new Date().toISOString(),scans:[{id:'secrets',category:'secrets',status:'ok',findingCount:findings.length}],findings});
 const before=reconcile(null,make(legacy)).state;const after=reconcile(before,make(result.findings));
 assert.equal(after.state.incidents.filter(i=>i.status==='open').length,3);assert.ok(!after.events.some(e=>e.event==='resolved'));assert.equal(publicSnapshot(after.state).score.dimensions.secrets.value,40);
});
test('review P2: occurrence identity is invariant when another same-line occurrence disappears or returns',()=>{
 const a={File:'/stage/game/a.js',RuleID:'github-pat',StartLine:1,EndLine:1,StartColumn:15,EndColumn:54},b={...a,StartColumn:70,EndColumn:109};
 const opts={staging:'/stage',manifest:new Set(['game/a.js']),apps};const one=secretFindings([a],opts),both=secretFindings([a,b],opts),other=secretFindings([b],opts);
 assert.equal(one[0].key,both[0].key);assert.equal(other[0].key,both[1].key);
 const make=findings=>({id:randomUUID(),finishedAt:new Date().toISOString(),scans:[{id:'secrets',category:'secrets',status:'ok',findingCount:findings.length}],findings});
 let result=reconcile(null,make(both));const ids=result.state.incidents.map(i=>i.id);
 result=reconcile(result.state,make(one));assert.equal(result.state.incidents.length,2);assert.equal(result.state.incidents[0].id,ids[0]);assert.equal(result.state.incidents[0].status,'open');assert.equal(result.state.incidents[0].observationCount,2);assert.equal(result.events.filter(e=>e.event==='resolved').length,1);assert.ok(!result.events.some(e=>e.event==='new'));
 result=reconcile(result.state,make(both));assert.equal(result.state.incidents.length,2);assert.equal(result.events.filter(e=>e.event==='reopened').length,1);
 result=reconcile(result.state,make(other));assert.equal(result.state.incidents[1].id,ids[1]);assert.equal(result.state.incidents[1].status,'open');assert.ok(!result.events.some(e=>e.event==='new'));
});
test('review P2: password-only Redis URLs are detected, while empty passwords and placeholders remain negative',async t=>{
 const positive=await scan(t,{'game/redis.txt':['redis','rediss'].map(s=>s+'://:nonempty-password@db.invalid/0').join('\n')});
 assert.equal(positive.findings.length,2);assert.ok(rules(positive).every(r=>r==='database-credential-url'));
 const negative=await scan(t,{'game/redis.txt':['redis://:@db.invalid/0','rediss://user:@db.invalid/0','redis://db.invalid/0','redis://:replace_me@db.invalid/0','rediss://:<PASSWORD>@db.invalid/0'].join('\n')});assert.ok(!rules(negative).includes('database-credential-url'));
});

test('review P2: legacy line buckets migrate once without changing IDs, retained run keys or surviving occurrence identity',()=>{
 const a={File:'/stage/game/a.js',RuleID:'github-pat',StartLine:1,EndLine:1,StartColumn:15,EndColumn:54},b={...a,StartColumn:70,EndColumn:109};
 const opts={staging:'/stage',manifest:new Set(['game/a.js']),apps};const both=secretFindings([a,b],opts);
 const legacyKey=createHash('sha256').update(JSON.stringify(['game/a.js','github-pat','1'])).digest('hex');
 const legacy={...both[0],key:legacyKey,evidence:{file:'game/a.js',rule:'github-pat',line:1,redacted:true}};
 const make=findings=>({id:randomUUID(),startedAt:new Date().toISOString(),finishedAt:new Date().toISOString(),scans:[{id:'secrets',category:'secrets',status:'ok',findingCount:findings.length}],findings});
 let result=reconcile(null,make([legacy]));const original=structuredClone(result.state.incidents[0]);
 result=reconcile(result.state,make([...both].reverse()));assert.equal(result.state.incidents.length,2);
 let migrated=result.state.incidents.find(i=>i.id===original.id);assert.equal(migrated.key,legacyKey);assert.equal(migrated.firstSeen,original.firstSeen);assert.equal(migrated.observationCount,2);assert.equal(migrated.secretIdentityKey,both[0].key);assert.equal(migrated.identityMigration.from,'legacy-line-bucket');assert.equal(migrated.identityMigration.runId,result.state.latestRun.id);assert.ok(!result.events.some(e=>e.event==='resolved'));assert.equal(result.state.latestRun.findings.find(f=>f.evidence.column===15).key,legacyKey);assert.equal(result.state.runs[0].findings[0].key,legacyKey);
 const migrationRunId=migrated.identityMigration.runId;result=reconcile(result.state,make(secretFindings([a],opts)));migrated=result.state.incidents.find(i=>i.id===original.id);
 assert.equal(migrated.status,'open');assert.equal(migrated.observationCount,3);assert.equal(migrated.identityMigration.runId,migrationRunId);assert.equal(result.state.incidents.length,2);assert.ok(!result.events.some(e=>e.event==='new'));
 result=reconcile(result.state,make(both));assert.equal(result.state.incidents.length,2);assert.equal(result.events.filter(e=>e.event==='reopened').length,1);
 const publicText=JSON.stringify(publicSnapshot(result.state));for(const hidden of ['secretIdentityKey','identityMigration','github-pat','a.js'])assert.ok(!publicText.includes(hidden));
});
test('shared config works with pinned action detect/SARIF flags, but its hardcoded verbose output emits source context',async t=>{
 const token='ghp_'+suffix+'1234';const neighboring='SYNTHETIC_CONTEXT_NOT_FOR_PUBLIC';const sourceLabel='api_key_CONTEXT_CANARY';
 const opts=await fixture(t,{'game/ci.txt':'credential="'+token+'"; note="'+neighboring+'";\n'+sourceLabel+'="'+suffix+'";\nVITE_'+['JWT','SECRET'].join('_')+'=low-entropy-password\nredis'+ '://:nonempty-password@db.invalid/0\n'});
 assert.equal((await command('git',['add','game/ci.txt'],{cwd:opts.root})).code,0);
 assert.equal((await command('git',['-c','core.hooksPath=/dev/null','-c','user.name=Synthetic','-c','user.email=synthetic@example.invalid','commit','--quiet','-m','Synthetic fixture'],{cwd:opts.root})).code,0);
 const report=join(opts.dir,'results.sarif');let run;
 try {run={...(await execFile(opts.tool,['detect','--redact','-v','--exit-code=2','--report-format=sarif','--report-path='+report,'--log-level=debug','--log-opts=-1'],{cwd:opts.root,timeout:10000,maxBuffer:1024*1024,env:{PATH:process.env.PATH,HOME:opts.dir,GITLEAKS_CONFIG:SECRET_CONFIG,NO_COLOR:'1',GOMAXPROCS:'2'}})),code:0};}
 catch(e){run={code:e.code,stdout:e.stdout||'',stderr:e.stderr||''};}
 assert.equal(run.code,2);const sarif=await fs.readFile(report,'utf8');const parsed=JSON.parse(sarif),found=new Set(parsed.runs.flatMap(r=>r.results||[]).map(r=>r.ruleId));
 for(const rule of ['github-pat','client-public-secret','database-credential-url'])assert.ok(found.has(rule),rule);
 const combined=run.stdout+run.stderr+sarif;for(const secret of [token,suffix,'low-entropy-password','nonempty-password'])assert.ok(!combined.includes(secret),'synthetic candidate must stay fully redacted with action flags');
 assert.ok(/Finding:/.test(run.stdout+run.stderr),'action verbose mode emits a matched-source field, not a counts-only contract');
 assert.ok((run.stdout+run.stderr).includes(sourceLabel),'verbose output retains matched assignment source text outside the redacted value');
 assert.ok(!combined.includes(neighboring),'this fixture does not expose the neighboring value');
});
