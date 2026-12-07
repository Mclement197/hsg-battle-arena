// Own isolated HTTP/SSE Friend rooms. Every sample calls the production renderer and resolved-event path.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import http from 'node:http';
import {createGameServer} from '../src/server.mjs';
import {Arena,CHARACTERS,MOVES} from '../src/engine.mjs';
import {ABILITIES} from '../public/battle-contract.js';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const dir=process.env.EVIDENCE_DIR||'/home/mathis/.openclaw/workspace/media/cinematic-combat-upgrade/lifecycle';await fs.mkdir(dir,{recursive:true});
const port=Number(process.env.TEST_PORT||18995),origin='http://127.0.0.1:'+port;
let clock=Date.now();const arena=new Arena({now:()=>clock,pick:()=>0});
const game=createGameServer({arena,publicOrigin:origin,autoTick:false,limits:{mutationsPerMinute:2000,createsPerMinute:100}});await new Promise(r=>game.server.listen(port,'127.0.0.1',r));
let source=await fs.readFile(process.env.WORLD_SOURCE||new URL('../public/battle-world.js',import.meta.url),'utf8'),sourceSha256=createHash('sha256').update(source).digest('hex');
const modelSha256=Object.fromEntries(await Promise.all(CHARACTERS.map(async id=>[id,createHash('sha256').update(await fs.readFile(process.env.MODEL_DIR?process.env.MODEL_DIR+'/'+id+'.glb':new URL('../public/assets/characters/'+id+'.glb',import.meta.url))).digest('hex')])));await fs.writeFile(dir+'/model-hashes.json',JSON.stringify(modelSha256,null,2));
source=source.replace('this.events = new BattleEvents();', 'window.__world=this;this.events = new BattleEvents();');
const errors=[],checks=[];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
async function post(path,body={},token){return new Promise((resolve,reject)=>{const req=http.request(origin+'/game/api/'+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})}},res=>{let s='';res.on('data',b=>s+=b);res.on('end',()=>{try{assert.ok(res.statusCode<300,s);resolve(JSON.parse(s));}catch(e){reject(e);}});});req.on('error',reject);req.end(JSON.stringify(body));});}
async function attach(page,room,role,token){
 page.on('pageerror',e=>errors.push(e.stack));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.addInitScript(({room,role,token})=>{const fixed=Date.now();Date.now=()=>fixed;sessionStorage.setItem('hsg-arena:v1:'+role+':'+room,token);sessionStorage.setItem('hsg-arena:v1:active',JSON.stringify({room,role}));},{room,role,token});
 if(process.env.MODEL_DIR)await page.route('**/assets/characters/*.glb',r=>r.fulfill({path:process.env.MODEL_DIR+'/'+new URL(r.request().url()).pathname.split('/').pop(),contentType:'model/gltf-binary'}));
 await page.route('**/battle-world.js?*',route=>route.fulfill({contentType:'text/javascript',body:source}));
 await page.goto(origin+'/game/',{waitUntil:'domcontentloaded'});

}
async function ready(page){await page.waitForSelector('[data-world-status=ready]',{timeout:90000});await page.evaluate(()=>{const w=window.__world;cancelAnimationFrame(w.raf);w.renderer.setPixelRatio(.35);w.layout();// A camera pan can upload previously culled arena geometry. Warm that legitimate GPU cache first.
 const cull=[];w.scene.traverse(o=>{if(o.isMesh){cull.push([o,o.frustumCulled]);o.frustumCulled=false;}});w.renderer.shadowMap.needsUpdate=true;w.renderer.render(w.scene,w.camera);for(const [o,flag]of cull)o.frustumCulled=flag;w.renderer.render(w.scene,w.camera);});}

try{
 const context=await browser.newContext({viewport:{width:1280,height:900}}),page=await context.newPage();
 const room=await post('rooms',{mode:'friend'});await post('rooms/'+room.roomId+'/configure',{arenaId:'library',characterA:'bad-teacher',characterB:'trischli-warrior'},room.hostToken);const guest=await post('rooms/'+room.roomId+'/join',{nickname:'Owned lifecycle QA'});
 await attach(page,room.roomId,'host',room.hostToken);const start=await post('rooms/'+room.roomId+'/start',{},room.hostToken);clock=start.state.prebattle.deadline;game.tick();await ready(page);const r=arena.rooms.get(room.roomId);
 async function resolve(team,move){await post('rooms/'+room.roomId+'/'+(team==='A'?'play':'vote'),{turnId:r.turn.id,move},team==='A'?room.hostToken:guest.playerToken);game.tick();}
 await resolve('A','attack');await resolve('B','special');
 await page.waitForFunction(()=>window.__world.events.pending.length===2);
 checks.push(await page.evaluate(()=>{const w=window.__world,ids=w.events.pending.map(e=>e.id);for(let i=0;i<4;i++)w.events.consume(w.state);if(w.events.pending.length!==2)throw Error('duplicate queue');window.__event=w.events.pending.shift();w.begin(window.__event,0);w.animate(1100);if(!w.cinematic)throw Error('missing effects');const remaining=w.events.pending.map(e=>e.id);w.disconnect();return {dedup:ids,remaining,cancelled:!w.cinematic&&!w.fx&&!w.events.pending.length};}));assert.ok(checks.at(-1).cancelled);
 // Reconnect receives current authority without replaying historical results.
 await page.reload();await ready(page);assert.equal(await page.evaluate(()=>window.__world.events.pending.length),0);checks.push({reloadNoReplay:true});
 await resolve('A','special');await page.waitForFunction(()=>window.__world.events.pending.length===1);
 await page.evaluate(()=>{const w=window.__world;window.__event=w.events.pending.shift();w.begin(window.__event,0);w.animate(1298);w.renderer.render(w.scene,w.camera);w.cancel();});
 const cdp=await context.newCDPSession(page);
 async function batch(){return page.evaluate(()=>{const w=window.__world;w.renderer.setPixelRatio(.2);for(let i=0;i<12;i++){w.begin(window.__event,0);for(const t of [600,1012,1298,1650]){w.animate(t);w.renderer.render(w.scene,w.camera);}w.cancel();w.renderer.render(w.scene,w.camera);}return {...w.renderer.info.memory};});}
 await batch();await cdp.send('HeapProfiler.collectGarbage');const beforeHeap=await page.evaluate(()=>performance.memory.usedJSHeapSize),before=await batch();await cdp.send('HeapProfiler.collectGarbage');const middleHeap=await page.evaluate(()=>performance.memory.usedJSHeapSize),after=await batch();await cdp.send('HeapProfiler.collectGarbage');const afterHeap=await page.evaluate(()=>performance.memory.usedJSHeapSize);assert.deepEqual(after,before);assert.ok(afterHeap-middleHeap<2*1024*1024,'bounded retained JS heap');checks.push({memory:{before,after,beforeHeap,middleHeap,afterHeap,batches:3,actionsPerBatch:12,explicitGC:true}});
 checks.push(await page.evaluate(()=>{const w=window.__world;w.begin(window.__event,0);w.animate(1298);const c=w.cinematic;c.group.visible=false;w.renderer.render(w.scene,w.camera);const baseline={...w.renderer.info.render};c.group.visible=true;const started=performance.now();w.renderer.render(w.scene,w.camera);const enhanced={...w.renderer.info.render},renderMs=performance.now()-started;w.cancel();return {budget:{baseline,enhanced,extraCalls:enhanced.calls-baseline.calls,extraTriangles:enhanced.triangles-baseline.triangles,extraPoints:enhanced.points-baseline.points,renderMs,softwareGPU:true}};}));await fs.writeFile(dir+'/budget.json',JSON.stringify(checks.at(-1),null,2));assert.ok(checks.at(-1).budget.extraCalls<=9);assert.ok(checks.at(-1).budget.extraTriangles<2500);
 await page.emulateMedia({reducedMotion:'reduce'});checks.push(await page.evaluate(()=>{const w=window.__world;w.begin(window.__event,0);const frames=[];for(const t of [100,700,1300,2000]){w.animate(t);const c=w.cinematic;if(c.light.intensity||c.flash.visible||c.trail.visible||c.sparks.visible||c.smoke.visible)throw Error('reduced motion activity');frames.push({camera:w.camera.position.toArray(),halo:c.halo.position.toArray(),rings:c.rings.map(r=>r.scale.toArray())});}w.cancel();return {reduced:frames};}));assert.ok(checks.at(-1).reduced.every(f=>JSON.stringify(f)===JSON.stringify(checks.at(-1).reduced[0])));await page.emulateMedia({reducedMotion:'no-preference'});
 for(const viewport of [{width:320,height:640},{width:844,height:390},{width:1280,height:900}]){await page.setViewportSize(viewport);checks.push(await page.evaluate(viewport=>{const w=window.__world;w.begin(window.__event,0);w.animate(1100);w.layout();const out={viewport,stage:{width:w.container.clientWidth,height:w.container.clientHeight},overflow:document.documentElement.scrollWidth>innerWidth+1,live:Boolean(w.cinematic)};w.cancel();return out;},viewport));assert.equal(checks.at(-1).overflow,false);}
 // Genuine driver context loss, not a synthetic DOM event.
 await page.evaluate(()=>{const w=window.__world;w.begin(window.__event,0);w.animate(1100);window.__lose=w.renderer.getContext().getExtension('WEBGL_lose_context');if(!window.__lose)throw Error('context-loss extension unavailable');window.__lose.loseContext();});await page.waitForFunction(()=>window.__world.fallback&&!window.__world.cinematic&&!window.__world.fx);checks.push({contextLost:true});await page.screenshot({path:dir+'/context-loss.png',fullPage:true});
 await page.reload();await ready(page);assert.equal(await page.evaluate(()=>window.__world.events.pending.length),0);checks.push({contextReloadNoReplay:true});
 await resolve('B','attack');await page.waitForFunction(()=>window.__world.events.pending.length>0);await page.evaluate(()=>{const w=window.__world;w.begin(w.events.pending.shift(),0);w.animate(900);});await post('rooms/'+room.roomId+'/reset',{},room.hostToken);await page.waitForFunction(()=>!document.querySelector('.battle-world-canvas'));checks.push({activeReset:true});
 await post('rooms/'+room.roomId+'/configure',{arenaId:'library',characterA:'bad-teacher',characterB:'trischli-warrior'},room.hostToken);const restart=await post('rooms/'+room.roomId+'/start',{},room.hostToken);clock=restart.state.prebattle.deadline;game.tick();await ready(page);
 r.teams.B.hp=1;await resolve('A','special');await page.waitForFunction(()=>window.__world.events.pending.length>0);
 checks.push(await page.evaluate(()=>{const w=window.__world,e=w.events.pending.shift();if(!e.defeated)throw Error('not lethal');w.begin(e,0);w.animate(1298);w.renderer.render(w.scene,w.camera);w.animate(2200);const hidden=w.cinematic&&!w.cinematic.group.visible;w.animate(4200);w.animate(4201);const start=w.active.celebrationStartedAt;w.animate(start+5000);w.animate(start+5001);return {lethal:true,hiddenDuringKO:Boolean(hidden),disposed:!w.cinematic&&!w.fx};}));assert.ok(checks.at(-1).hiddenDuringKO);assert.ok(checks.at(-1).disposed);await page.screenshot({path:dir+'/ko-complete.png',fullPage:true});
 assert.deepEqual(errors,[]);await fs.writeFile(dir+'/checks.json',JSON.stringify({sourceSha256,checks,errors},null,2));console.log('PASS lifecycle, duplicate/reload/reset/context loss/resize/reduced/KO and 36 rendered action memory plateau');await context.close();
}finally{await browser.close();await game.close();}
