import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createDashboard } from '../src/server.mjs';
import { fixture } from './fixture.mjs';
function get(origin,path){return new Promise((resolve,reject)=>{const u=new URL(origin);const q=http.get({hostname:'127.0.0.1',port:u.port,path,agent:new http.Agent({proxyEnv:{}})},r=>{r.resume();r.on('end',()=>resolve({status:r.statusCode,csp:r.headers['content-security-policy']}));});q.on('error',reject);});}
test('shared typography permission is limited to architecture HTML documents',async t=>{
 const f=await fixture();t.after(f.cleanup);const app=await createDashboard({root:f.root,pollMs:60000,basePath:'/graphs'});t.after(()=>app.close());const origin=await app.listen();
 for(const path of ['/graphs/','/graphs/index.html','/graphs/infrastructure','/graphs/infrastructure.html']){const r=await get(origin,path);assert.equal(r.status,200);assert.match(r.csp,/font-src 'self'/);assert.doesNotMatch(r.csp,/unsafe-inline|unsafe-eval|https:|data:/);}
 for(const path of ['/graphs/api/model','/graphs/styles.css','/graphs/infrastructure.css']){const r=await get(origin,path);assert.equal(r.status,200);assert.doesNotMatch(r.csp,/font-src/);assert.match(r.csp,/default-src 'none'/);}
});
