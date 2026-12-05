// Public read-only checks. Emits statuses/hashes, never source or API bodies.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
const origin = process.env.VERIFY_ORIGIN || 'https://afp.mclement.ch';
const observations = [];
async function get(path, options = {}) {
  const response = await fetch(origin + path, {redirect:'manual',signal:AbortSignal.timeout(10000),...options});
  const body = await response.text();
  observations.push({path,status:response.status,type:response.headers.get('content-type'),location:response.headers.get('location'),sha256:createHash('sha256').update(body).digest('hex')});
  return {response,body};
}
const root = await get('/'); assert.equal(root.response.status,200); assert.ok(root.body.includes('href="/graphs"'));
for (const p of ['/usage','/openclaw/','/game/']) assert.equal((await get(p)).response.status,200,p);
const redirect = await get('/graphs'); assert.equal(redirect.response.status,308); assert.equal(redirect.response.headers.get('location'),'/graphs/');
const page = await get('/graphs/',{headers:{'Sec-Fetch-Site':'cross-site',Origin:'https://discord.com',Referer:'https://discord.com/'}});
assert.equal(page.response.status,200); assert.ok(page.body.includes('content="/graphs"')); assert.ok(!page.body.includes('{{BASE_PATH}}'));
assert.ok(page.response.headers.get('content-security-policy').includes("default-src 'none'"));
assert.equal(page.response.headers.get('x-content-type-options'),'nosniff');
for (const p of ['/graphs/app.js','/graphs/styles.css']) assert.equal((await get(p)).response.status,200,p);
for (const v of ['overview','game','usage','component','sequence','class']) { const r=await get('/graphs/diagrams/'+v+'.svg'); assert.equal(r.response.status,200);assert.ok(r.body.includes('<svg')); }
for (const v of ['overview','game','usage','component','sequence','class','all']) { const r=await get('/graphs/diagrams/'+v+'.drawio'); assert.equal(r.response.status,200);assert.ok(r.body.includes('<mxfile'));assert.equal(r.response.headers.get('content-disposition'),'attachment; filename="hsg-'+v+'.drawio"'); }
const model = JSON.parse((await get('/graphs/api/model',{headers:{Origin:origin,'Sec-Fetch-Site':'same-origin'}})).body);
assert.equal(model.status,'ready'); assert.equal(model.views.length,6);
assert.deepEqual(model.views.find(v=>v.id==='game').modes.map(m=>m.id),['friend','bot','groups']);
for (const id of ['component','sequence','class']) assert.equal(model.views.find(v=>v.id===id).explanation.length,5);
const metadata = await get('/graphs/sources/game/src/engine.mjs'); assert.equal(metadata.response.status,200);assert.ok(!metadata.body.includes('export class'));
for (const p of ['/graphs/.env','/graphs/src/model.mjs','/graphs/sources/game/.env','/graphs/diagrams/unknown.drawio','/graphs/diagrams/all.svg']) assert.equal((await get(p)).response.status,404,p);
assert.equal((await get('/graphs/api/model',{headers:{Origin:'https://evil.example','Sec-Fetch-Site':'cross-site'}})).response.status,403);
assert.equal((await get('/graphs/',{method:'POST'})).response.status,405);
const head=await get('/graphs/diagrams/all.drawio',{method:'HEAD'});assert.equal(head.response.status,200);assert.equal(head.body,'');
await delay(1600);
const next=JSON.parse((await get('/graphs/api/model')).body);assert.equal(next.status,'ready');assert.ok(next.checkedAt>model.checkedAt,'Supervised scanner continues live checks');
console.log(JSON.stringify({verifiedAt:new Date().toISOString(),origin,success:true,files:model.coverage.files,liveCheckAdvanced:true,observations},null,2));
