import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawnSync } from 'node:child_process';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { createDashboard } from '../src/server.mjs';
import { fixture, engine } from './fixture.mjs';
import { render } from '../src/render.mjs';
import { scan, buildModel } from '../src/model.mjs';
function request(url, pathname, headers = {}, method='GET') {
  return new Promise((resolve,reject) => {
    const u = new URL(url);
    const req = http.request({ hostname:'127.0.0.1', port:u.port, path:pathname, headers:{Host:u.host,...headers}, method, agent: new http.Agent({ proxyEnv: {} }) }, res => {
      let body=''; res.setEncoding('utf8'); res.on('data',c=>body+=c); res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body}));
    }); req.on('error',reject); req.end();
  });
}
async function until(url, condition) {
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) { const result=await request(url,'/api/model'); const m=JSON.parse(result.body); if (condition(m)) return m; await delay(70); }
  throw new Error('Automatic source refresh did not meet condition');
}
test('loopback serving enforces host/origin/method/path allowlists and returns no raw source', async t => {
  const f = await fixture(); t.after(f.cleanup);
  const app = await createDashboard({root:f.root,pollMs:50}); t.after(()=>app.close()); const url=await app.listen();
  assert.equal(app.server.address().address,'127.0.0.1');
  const page=await request(url,'/'); assert.equal(page.status,200); assert.match(page.headers['content-security-policy'],/default-src 'none'/);
  for (const p of ['/../.env','/%2e%2e/.env','/game/src/engine.mjs','/sources/game/.env','/sources/game/src/../engine.mjs','//api/model','/diagrams/other.drawio']) assert.equal((await request(url,p)).status,404,p);
  assert.equal((await request(url,'/api/model',{Host:'evil.example'})).status,421);
  assert.equal((await request(url,'/api/model',{Origin:'https://evil.example'})).status,403);
  assert.equal((await request(url,'/api/model',{'Sec-Fetch-Site':'cross-site'})).status,403);
  assert.equal((await request(url,'/api/model',{},'POST')).status,405);
  assert.equal((await request(url,'/api/model',{},'HEAD')).body,'');
  const metadata=await request(url,'/sources/usage-dashboard/public/app.js'); assert.equal(metadata.status,200); assert.ok(!metadata.body.includes('UNPUBLISHED_RAW_TELEMETRY'));
  assert.match((await request(url,'/diagrams/all.drawio')).headers['content-disposition'],/attachment/);
  assert.match((await request(url,'/diagrams/game.svg')).body,/<svg/);
});
test('source polling automatically regenerates model and diagrams for edit/add/delete without restart', async t => {
  const f=await fixture(); t.after(f.cleanup);
  const app=await createDashboard({root:f.root,pollMs:50}); t.after(()=>app.close()); const url=await app.listen();
  const initial=JSON.parse((await request(url,'/api/model')).body);
  const original=(await request(url,'/diagrams/game.drawio')).body;
  await f.put('game/src/engine.mjs',engine(1234));
  const changed=await until(url,m=>m.rules.turnMs===1234);
  assert.notEqual(changed.metadata.revision,initial.metadata.revision);
  const xml=(await request(url,'/diagrams/game.drawio')).body; assert.notEqual(xml,original); assert.match(xml,/cutoff: 1234 ms/);
  await f.put('game/src/feature.mjs',"import './engine.mjs'; export function newFeature() {}");
  await until(url,m=>m.imports.some(i=>i.from==='game/src/feature.mjs'));
  await rm(path.join(f.root,'game/src/engine.mjs'));
  await until(url,m=>!m.nodes.some(n=>n.id==='g-vote'));
});
test('failed scans retain last good model, label it stale and recover automatically', async t => {
  const f=await fixture(); t.after(f.cleanup);
  const app=await createDashboard({root:f.root,pollMs:50}); t.after(()=>app.close()); const url=await app.listen();
  const initial=JSON.parse((await request(url,'/api/model')).body);
  await mkdir(path.join(f.root,'game/test'),{recursive:true});
  await Promise.all(Array.from({length:610},(_,i)=>writeFile(path.join(f.root,'game/test/f'+i+'.js'),'0')));
  const stale=await until(url,m=>m.status==='stale'); assert.equal(stale.metadata.revision,initial.metadata.revision);
  await rm(path.join(f.root,'game/test'),{recursive:true});
  await until(url,m=>m.status==='ready');
});
test('native drawio pages are structurally valid and preserve relative provenance/semantic IDs', async t => {
  const f=await fixture(); t.after(f.cleanup);
  const model=buildModel(await scan(f.root)), diagrams=await render(model);
  for (const [id,xml] of Object.entries(diagrams.drawio)) {
    const file=path.join(f.root,id+'.drawio'); await writeFile(file,xml);
    const validation=spawnSync('python3',['-B','vendor/drawio/validate.py',file,'--score'],{encoding:'utf8'});
    assert.equal(validation.status,0,validation.stdout+validation.stderr);
    assert.match(validation.stdout,/0 error\(s\)/);
    assert.match(xml,/data-provenance/); assert.match(xml,/data-model-id/); assert.match(xml,/link="\.\.\/\.\.\//);
  }
  assert.match(diagrams.drawio.all,/id="overview"/); assert.match(diagrams.drawio.all,/id="game"/); assert.match(diagrams.drawio.all,/id="usage"/);
  for (const id of ['component','sequence','class']) assert.ok(diagrams.drawio.all.includes('id="'+id+'"'));
});
test('empty/missing products do not invent dangling native diagram cells', async t => {
  const f=await fixture(); t.after(f.cleanup); await rm(path.join(f.root,'game'),{recursive:true}); await rm(path.join(f.root,'usage-dashboard'),{recursive:true});
  const diagrams=await render(buildModel(await scan(f.root)));
  for(const id of ['game','usage']) { const file=path.join(f.root,id+'.drawio'); await writeFile(file,diagrams.drawio[id]); const v=spawnSync('python3',['-B','vendor/drawio/validate.py',file],{encoding:'utf8'}); assert.equal(v.status,0,v.stdout); }
});

test('public /graphs deployment scopes assets, metadata, downloads and refresh safely', async t => {
  const f = await fixture(); t.after(f.cleanup);
  const app = await createDashboard({root:f.root,pollMs:50,basePath:'/graphs',publicOrigin:'https://afp.mclement.ch'});
  t.after(()=>app.close()); const url = await app.listen();
  const headers = {Host:'afp.mclement.ch'};
  const redirect = await request(url,'/graphs?view=game',headers);
  assert.equal(redirect.status,308); assert.equal(redirect.headers.location,'/graphs/?view=game');
  const html = await request(url,'/graphs/',{...headers,'Sec-Fetch-Site':'cross-site',Origin:'https://discord.com'});
  assert.equal(html.status,200); assert.ok(html.body.includes('content="/graphs"'));
  assert.ok(!html.body.includes('{{BASE_PATH}}'));
  for (const match of html.body.matchAll(/(?:src|href)="([/][^"#]+)"/g)) {
    // The approved AFP icon is an exact shared site asset, not an expanded graph-server file route.
    if (['/hub-assets/favicon-graphs.svg', '/hub-assets/favicon-graphs-32.png', '/hub-assets/favicon-graphs-180.png'].includes(match[1])) continue;
    assert.ok(match[1].startsWith('/graphs/'),match[1]);
    assert.equal((await request(url,match[1],headers)).status,200,match[1]);
  }
  const infra = await request(url,'/graphs/infrastructure',{...headers,'Sec-Fetch-Site':'cross-site',Origin:'https://discord.com'});
  assert.equal(infra.status,200);
  assert.match(infra.body,/One laptop/);
  assert.match(infra.body,/Not a live health monitor/);
  assert.ok(!/127\.0\.0\.1|\/home\/|token|password|bearer/i.test(infra.body));
  assert.equal((await request(url,'/graphs/infrastructure.css',headers)).status,200);
  for (const asset of ['infrastructure.js','infrastructure-interactions.js','infrastructure-data.js','vendor/three.module.js','vendor/three.core.js','vendor/OrbitControls.js']) {
    const response = await request(url,'/graphs/' + asset,headers);
    assert.equal(response.status,200,asset);
    assert.match(response.headers['content-type'],/text\/javascript/,asset);
    assert.match(response.headers['content-security-policy'],/script-src 'self'/);
  }
  assert.equal((await request(url,'/graphs/vendor/not-allowed.js',headers)).status,404);
  assert.equal((await request(url,'/graphs/infrastructure',headers,'HEAD')).body,'');
  assert.equal((await request(url,'/graphs/infrastructure',headers,'POST')).status,405);
  assert.equal((await request(url,'/graphs/infrastructure/secret',headers)).status,404);
  const script = await request(url,'/graphs/app.js',headers);
  assert.ok(script.body.includes("fetch(basePath + '/api/model'"));
  assert.ok(script.body.includes("basePath + '/sources/'"));
  for (const view of ['overview','game','usage','component','sequence','class','all']) {
    const d = await request(url,'/graphs/diagrams/'+view+'.drawio',headers);
    assert.equal(d.status,200); assert.equal(d.headers['content-disposition'],'attachment; filename="hsg-'+view+'.drawio"');
    assert.match(d.body,/<mxfile/);
  }
  for (const view of ['overview','game','usage','component','sequence','class']) {
    const diagram = await request(url,'/graphs/diagrams/'+view+'.svg',{...headers,Origin:'https://discord.com','Sec-Fetch-Site':'cross-site'});
    assert.equal(diagram.status,200); assert.match(diagram.body,/<svg/);
    assert.equal((await request(url,'/graphs/diagrams/'+view+'.svg',headers,'HEAD')).body,'');
  }
  for (const denied of ['other.svg','component.json','sequence.svg/extra','class.svg%00','all.svg']) assert.equal((await request(url,'/graphs/diagrams/'+denied,headers)).status,404,denied);
  for (const path of ['/','/api/model','/graphs-other/api/model','/graphs//api/model','/graphs/%2e%2e/.env','/graphs/../api/model','/graphs/diagrams/../../README.md','/graphs/diagrams/game.drawio/README.md','/graphs/diagrams/game.drawio%00','/graphs/diagrams/all.svg','/graphs/src/model.mjs']) assert.equal((await request(url,path,headers)).status,404,path);
  assert.equal((await request(url,'/graphs/api/model',{Host:'evil.example'})).status,421);
  assert.equal((await request(url,'/graphs/api/model',{...headers,Origin:'https://discord.com'})).status,403);
  assert.equal((await request(url,'/graphs/api/model',{...headers,'Sec-Fetch-Site':'cross-site'})).status,403);
  assert.equal((await request(url,'/graphs/api/model',{...headers,Origin:'https://afp.mclement.ch','Sec-Fetch-Site':'same-origin'})).status,200);
  assert.equal((await request(url,'/graphs/',headers,'POST')).status,405);
  assert.equal((await request(url,'/graphs/diagrams/all.drawio',headers,'HEAD')).body,'');
  const metadata = await request(url,'/graphs/sources/usage-dashboard/public/app.js',headers);
  assert.equal(metadata.status,200); assert.ok(!metadata.body.includes('UNPUBLISHED_RAW_TELEMETRY'));
  const original = (await request(url,'/graphs/diagrams/game.drawio',headers)).body;
  await f.put('game/src/engine.mjs',engine(4321));
  const deadline=Date.now()+8000;
  let refreshed=false;
  while(Date.now()<deadline) {
    const m=JSON.parse((await request(url,'/graphs/api/model',headers)).body);
    if(m.rules.turnMs===4321) { refreshed=true; break; }
    await delay(70);
  }
  assert.ok(refreshed,'subpath refresh completed');
  const changed=(await request(url,'/graphs/diagrams/game.drawio',headers)).body;
  assert.notEqual(changed,original); assert.match(changed,/cutoff: 4321 ms/);
});
