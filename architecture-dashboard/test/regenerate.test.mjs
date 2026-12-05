import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { createDashboard } from '../src/server.mjs';
import { scan } from '../src/model.mjs';
import { render } from '../src/render.mjs';
import { fixture } from './fixture.mjs';
function request(url, { path='/api/regenerate', method='POST', body='{}', headers={} }={}) {
  const u=new URL(url);
  return new Promise((resolve,reject)=>{
    const req=http.request({hostname:u.hostname,port:u.port,path,method,agent:new http.Agent({proxyEnv:{}}),headers:{Host:u.host,Origin:url,'Content-Type':'application/json','Content-Length':Buffer.byteLength(body),...headers}},res=>{
      let text='';res.on('data',c=>text+=c);res.on('end',()=>resolve({status:res.statusCode,body:text,headers:res.headers}));
    });req.on('error',reject);req.end(body);
  });
}
const get=(url,path='/api/model')=>request(url,{path,method:'GET',body:''});
async function until(url,predicate) { for(let i=0;i<150;i++){const m=JSON.parse((await get(url)).body);if(predicate(m))return m;await delay(20);}throw Error('Timed out'); }
test('fixed regeneration coalesces, advances same-hash generation, cools down and preserves old artifacts on render failure',async t=>{
  const f=await fixture();t.after(f.cleanup);
  let release, block=false, fail=false, active=0,maxActive=0,scans=0, clock=1000;
  const app=await createDashboard({root:f.root,pollMs:60000,cooldownMs:200,now:()=>clock,scanSource:async root=>{scans++;return scan(root);},renderModel:async model=>{
    active++;maxActive=Math.max(maxActive,active);
    try{if(block)await new Promise(r=>release=r);if(fail)throw Error('fixture failure');return await render(model);}finally{active--;}
  }});t.after(()=>app.close());const url=await app.listen();
  const initial=JSON.parse((await get(url)).body), artifact=(await get(url,'/diagrams/game.svg')).body;
  block=true;const accepted=await request(url);assert.equal(accepted.status,202);
  const coalesced=await Promise.all(Array.from({length:8},()=>request(url)));
  assert.ok(coalesced.every(r=>r.status===202&&JSON.parse(r.body).coalesced));
  assert.equal((await until(url,m=>m.job.phase==='render')).generation,initial.generation);
  release();block=false;
  const next=await until(url,m=>m.generation===initial.generation+1);
  assert.equal(next.metadata.revision,initial.metadata.revision);assert.notEqual(next.generationId,initial.generationId);
  assert.equal(maxActive,1);assert.equal(scans,2);
  assert.equal((await request(url)).status,429);
  clock+=199; const stillCooling=await request(url); assert.equal(stillCooling.status,429);
  assert.equal(stillCooling.headers['retry-after'],'1');
  clock+=1;fail=true;assert.equal((await request(url)).status,202);
  const failed=await until(url,m=>m.job.phase==='error');assert.equal(failed.status,'stale');assert.equal(failed.generation,next.generation);
  assert.equal((await get(url,'/diagrams/game.svg')).body,artifact);
});
test('manual endpoint rejects cross-site/missing origins, arbitrary input, oversized bodies, queries, methods and hostile hosts',async t=>{
  const f=await fixture();t.after(f.cleanup);const app=await createDashboard({root:f.root,pollMs:60000});t.after(()=>app.close());const url=await app.listen();
  for(const options of [{headers:{Origin:'https://evil.example'}},{headers:{Origin:''}},{headers:{'Sec-Fetch-Site':'same-site'}}])assert.equal((await request(url,options)).status,403);
  assert.equal((await request(url,{headers:{Host:'evil.example'}})).status,421);
  assert.equal((await request(url,{headers:{'Content-Type':'text/plain'}})).status,415);
  assert.equal((await request(url,{body:'{"command":"anything"}'})).status,413);
  assert.equal((await request(url,{body:'[]'})).status,400);
  assert.equal((await request(url,{path:'/api/regenerate?root=elsewhere'})).status,415);
  assert.equal((await request(url,{method:'PUT'})).status,405);
  assert.equal((await request(url,{path:'/api/regenerate/../model'})).status,404);
});

test('manual request joins the automatic scan instead of racing a second pipeline',async t=>{
  const f=await fixture();t.after(f.cleanup);let scans=0,release,signal;
  const started=new Promise(r=>signal=r);
  const app=await createDashboard({root:f.root,pollMs:50,scanSource:async root=>{
    scans++;if(scans===2){signal();await new Promise(r=>release=r);}return scan(root);
  }});t.after(()=>app.close());const url=await app.listen();await started;
  const initial=JSON.parse((await get(url)).body);assert.equal(initial.job.phase,'scan');
  assert.equal((await request(url)).status,202);assert.equal(scans,2);
  assert.equal(JSON.parse((await request(url)).body).coalesced,true);
  release();const next=await until(url,m=>m.generation>initial.generation);
  assert.equal(next.metadata.revision,initial.metadata.revision);assert.equal(scans,2);
});
