import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer, get, Agent } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { createGraftRefresh, sourceSnapshot, buildExport, defaultRuntime } from './refresh.mjs';
import { handle } from '../src/handler.mjs';
const repo=fileURLToPath(new URL('../../',import.meta.url));
async function until(predicate,timeout=15000){const end=Date.now()+timeout;while(Date.now()<end){const value=await predicate();if(value)return value;await delay(40);}throw Error('Automatic update timed out');}
test('source watcher rebuilds official sanitized viewer and live served assets, retains good export on failure, retries, and never loops on outputs',async t=>{
  const root=await mkdtemp(join(tmpdir(),'hsg-graft-test-'));t.after(()=>rm(root,{recursive:true,force:true}));
  const dir=join(root,'usage-dashboard/src');await mkdir(dir,{recursive:true});
  const file=join(dir,'feature.mjs');await writeFile(file,'export function originalFeature() { return 1; }');
  const assets={};let builds=0,fail=false,active=0,maxActive=0;
  const refresh=createGraftRefresh({root,assets,debounceMs:40,retryMs:120,maxRetryMs:240,build:async snapshot=>{
    builds++;active++;maxActive=Math.max(maxActive,active);
    try{if(fail)throw Error('fixture failure');return await buildExport(snapshot,{root:repo,runtime:defaultRuntime});}finally{active--;}
  }});t.after(()=>refresh.close());
  await refresh.start();assert.equal(refresh.get().status,'ready');const first=refresh.get().revision;
  const server=createServer(async(req,res)=>{const response=await handle(new Request('http://127.0.0.1/usage'+req.url),{LOCAL_DEV:true,GRAFT:refresh},assets);res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text());});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
  const url='http://127.0.0.1:'+server.address().port;
  const served=path=>new Promise((resolve,reject)=>{get(url+path,{agent:new Agent({proxyEnv:{}})},r=>{let body='';r.on('data',c=>body+=c);r.on('end',()=>resolve({body,headers:new Headers(r.headers),status:r.statusCode}));}).on('error',reject);});
  const old=await served('/graft/viewer/index.html');assert.match(old.body,/originalFeature/);assert.equal(old.headers.get('x-frame-options'),'SAMEORIGIN');
  // Actual fs event: no refresh API or manual build invocation follows this edit.
  await writeFile(file,'export function automaticFeature() { return 2; }');
  await until(()=>refresh.get().revision!==first&&refresh.get().status==='ready');
  const changed=await served('/graft/viewer/index.html?revision='+refresh.get().revision);
  assert.match(changed.body,/automaticFeature/);assert.notEqual(changed.body,old.body);
  assert.notEqual(changed.headers.get('content-security-policy'),old.headers.get('content-security-policy'));
  const graph=JSON.parse((await served('/graft/graph.json')).body);assert.ok(graph.nodes.some(n=>n.name==='automaticFeature'));
  for (const forbidden of ['/home/', 'AGENTS.md', 'MEMORY.md', 'BEGIN PRIVATE KEY']) assert.ok(!changed.body.includes(forbidden));
  const good=refresh.get().revision,goodBody=changed.body;
  fail=true;await writeFile(file,'export function recoveredFeature() { return 3; }');
  await until(()=>refresh.get().status==='stale');assert.equal(refresh.get().revision,good);
  assert.equal((await served('/graft/viewer/index.html')).body,goodBody);
  fail=false;await until(()=>refresh.get().status==='ready'&&refresh.get().revision!==good);
  assert.match((await served('/graft/viewer/index.html')).body,/recoveredFeature/);
  const count=builds;
  await writeFile(join(root,'usage-dashboard/.local/graft-current.json.tmp'),'generated output');
  await writeFile(join(root,'usage-dashboard/src/not-source.json'),'private data');
  await delay(600);assert.equal(builds,count,'generated files and unrelated types do not feed back');assert.equal(maxActive,1);
  // Restart consumes atomic cache without exporting again if inputs are unchanged.
  await refresh.close();const second=createGraftRefresh({root,assets,build:()=>{throw Error('must not rebuild');}});t.after(()=>second.close());await second.start();assert.equal(second.get().status,'ready');
});
test('snapshot excludes unapproved roots, nested generated files and symlinks and enforces byte budgets',async t=>{
  const root=await mkdtemp(join(tmpdir(),'hsg-graft-scope-'));t.after(()=>rm(root,{recursive:true,force:true}));
  await mkdir(join(root,'usage-dashboard/src'),{recursive:true});await mkdir(join(root,'game/src'),{recursive:true});
  await writeFile(join(root,'usage-dashboard/src/safe.mjs'),'export const safe=1;');await writeFile(join(root,'game/src/game.mjs'),'secret');
  await symlink(join(root,'game/src/game.mjs'),join(root,'usage-dashboard/src/linked.mjs'));
  const snapshot=await sourceSnapshot(root);assert.deepEqual(snapshot.files.map(f=>f.path),['usage-dashboard/src/safe.mjs']);
  await writeFile(join(root,'usage-dashboard/src/oversize.mjs'),'x'.repeat(512*1024+1));await assert.rejects(()=>sourceSnapshot(root),/budget/);
});
