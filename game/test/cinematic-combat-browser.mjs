// Own isolated HTTP/SSE Friend rooms. Every sample calls the production renderer and resolved-event path.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import http from 'node:http';
import {createGameServer} from '../src/server.mjs';
import {Arena,CHARACTERS,MOVES} from '../src/engine.mjs';
import {ABILITIES} from '../public/battle-contract.js';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const dir=process.env.EVIDENCE_DIR||'/home/mathis/.openclaw/workspace/media/cinematic-combat-upgrade/matrix';await fs.mkdir(dir,{recursive:true});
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
async function ready(page){await page.waitForSelector('[data-world-status=ready]',{timeout:90000});await page.evaluate(()=>{const w=window.__world;cancelAnimationFrame(w.raf);w.renderer.setPixelRatio(.20);w.layout();// A camera pan can upload previously culled arena geometry. Warm that legitimate GPU cache first.
 const cull=[];w.scene.traverse(o=>{if(o.isMesh){cull.push([o,o.frustumCulled]);o.frustumCulled=false;}});w.renderer.shadowMap.needsUpdate=true;w.renderer.render(w.scene,w.camera);for(const [o,flag]of cull)o.frustumCulled=flag;w.renderer.render(w.scene,w.camera);});}
async function capture(page,number,name){
 await page.waitForFunction(n=>window.__world?.events.pending.some(e=>e.id.endsWith('0:'+n)),number,{timeout:30000});
 const out=await page.evaluate(async({name})=>{
  const w=window.__world;cancelAnimationFrame(w.raf);const e=w.events.pending.shift();window.__lastEvent=e;
  w.finish();const initial=w.renderer.info.memory;const before={...initial},home=Object.fromEntries(Object.entries(w.fighters).map(([t,f])=>[t,f.holder.position.toArray()]));
  w.begin(e,0);const samples=[],sheet=document.createElement('canvas');sheet.width=1200;sheet.height=400;const ctx=sheet.getContext('2d');let previous=0,cell=0;
  for(const fraction of [0,.20,.32,.385,.46,.52,.58,.59,.63,.76,.89,1]){
   const end=e.ability.duration*fraction;
   for(const [team,f]of Object.entries(w.fighters))if(team!==e.actor&&!w.motion.matches)f.mixer.update((end-previous)/1000);
   if(w.active)w.animate(end);previous=end;
   const raster=[.20,.46,.59,.76,1].includes(fraction);if(raster){w.renderer.shadowMap.needsUpdate=true;w.renderer.render(w.scene,w.camera);const scale=Math.min(240/w.canvas.width,360/w.canvas.height),width=w.canvas.width*scale,height=w.canvas.height*scale;ctx.drawImage(w.canvas,cell*240+(240-width)/2,20+(360-height)/2,width,height);ctx.fillStyle='white';ctx.font='14px sans-serif';ctx.fillText(String(fraction),cell*240+8,16);cell++; }
   const projected=(w.framingPoints||[]).map(p=>p.clone().project(w.camera).toArray());
   samples.push({fraction,raster,camera:w.camera.position.toArray(),look:w.look.toArray(),fov:w.camera.fov,points:projected,top:w.frameTop??.84,cinematic:w.cinematic?{shape:w.cinematic.recipe.shape,surface:w.contactSurface,origin:w.releasePoint.toArray(),destination:w.contactPoint.toArray(),projectile:w.anchors.projectile.toArray(),charge:w.cinematic.state.charge,burst:w.cinematic.state.burst,children:w.cinematic.group.children.length,lightShadows:w.cinematic.light.castShadow}:null,positions:Object.fromEntries(Object.entries(w.fighters).map(([t,f])=>[t,f.holder.position.toArray()]))});
  }
  const after={...w.renderer.info.memory};
  return {event:{id:e.id,characterId:e.characterId,actor:e.actor,target:e.target,move:e.move,label:e.ability.label},samples,before,after,home,matchup:Object.fromEntries(Object.entries(w.state.teams).map(([t,f])=>[t,f.characterId])),final:Object.fromEntries(Object.entries(w.fighters).map(([t,f])=>[t,f.holder.position.toArray()])),overview:w.config.overview,fx:w.fx===null,active:w.active?{id:w.active.id,defeated:w.active.defeated,startedAt:w.active.startedAt,markerTime:w.active.markerTime,receiverTime:w.active.receiverTime,koStartedAt:w.active.koStartedAt}:null,sheet:sheet.toDataURL(),overflow:document.documentElement.scrollWidth>innerWidth+1};
 },{name});
 await fs.writeFile(dir+'/'+name+'.png',Buffer.from(out.sheet.split(',')[1],'base64'));delete out.sheet;await fs.writeFile(dir+'/'+name+'.json',JSON.stringify(out,null,2));
 for(const s of out.samples)if(s.cinematic){assert.ok(s.cinematic.surface,name+' posed surface');assert.equal(s.cinematic.children,9);assert.equal(s.cinematic.lightShadows,false);}
 assert.equal(out.overflow,false,name+' overflow');assert.deepEqual(out.final,out.home,name+' exact home');assert.ok(out.fx,name+' cleanup');assert.deepEqual(out.samples.at(-1).camera,out.overview,name+' camera recovery');assert.deepEqual(out.after,out.before,name+' GPU resources');
 for(const sample of out.samples)for(const [x,y,z]of sample.points){assert.ok(Math.abs(x)<=.881,name+' horizontal '+x);assert.ok(y<=sample.top+.002&&y>=-.782,name+' vertical '+y+' top '+sample.top);assert.ok(z>-1&&z<1,name+' depth '+z);}

 // Keep the evidence compact; projected extrema still prove every frame's actual fit.
 for(const s of out.samples){s.projected={count:s.points.length,min:s.points.reduce((a,p)=>a.map((x,i)=>Math.min(x,p[i])),[Infinity,Infinity,Infinity]),max:s.points.reduce((a,p)=>a.map((x,i)=>Math.max(x,p[i])),[-Infinity,-Infinity,-Infinity])};delete s.points;}
 checks.push({name,...out});
}
try{
 for(const arenaId of (process.env.ARENA_ID?[process.env.ARENA_ID]:['library','trischli','mensa-b']))for(const id of (process.env.FIGHTER_IDS?process.env.FIGHTER_IDS.split(','):process.env.FIGHTER_ID?[process.env.FIGHTER_ID]:CHARACTERS)){
  if(process.env.SKIP_COMPLETED==='1'){try{const prior=JSON.parse(await fs.readFile(dir+'/room-'+arenaId+'-'+id+'-checks.json','utf8'));if(prior.sourceSha256!==sourceSha256||JSON.stringify(prior.modelSha256)!==JSON.stringify(modelSha256))throw Error('Stale renderer/model proof');checks.push(...prior.checks);console.log('REUSE',arenaId,id);continue;}catch{}}
  const recordStart=checks.length,other=CHARACTERS[(CHARACTERS.indexOf(id)+3)%CHARACTERS.length];
  console.log('ROOM',arenaId,id);
  const desktop=await browser.newContext({viewport:{width:1280,height:900}}),mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const host=await desktop.newPage(),phone=await mobile.newPage();
  const room=await post('rooms',{mode:'friend'});await post('rooms/'+room.roomId+'/configure',{arenaId,characterA:id,characterB:other},room.hostToken);const guest=await post('rooms/'+room.roomId+'/join',{nickname:'Owned attack QA'});
  await attach(host,room.roomId,'host',room.hostToken);await attach(phone,room.roomId,'player',guest.playerToken);
  const start=await post('rooms/'+room.roomId+'/start',{},room.hostToken);clock=start.state.prebattle.deadline;game.tick();await ready(host);await ready(phone);const r=arena.rooms.get(room.roomId);let n=0;
  for(const move of MOVES)for(const actor of ['A','B']){
   await post('rooms/'+room.roomId+'/'+(actor==='A'?'play':'vote'),{turnId:r.turn.id,move},actor==='A'?room.hostToken:guest.playerToken);game.tick();n++;
   for(const [p,view]of [[host,'desktop'],[phone,'phone']]){
    if(move==='attack'||move==='special')await capture(p,n,arenaId+'-'+id+'-'+move+'-'+actor+'-'+view);
    else {await p.waitForFunction(n=>window.__world.events.pending.some(e=>e.id.endsWith('0:'+n)),n);await p.evaluate(()=>{const w=window.__world;w.begin(w.events.pending.shift(),0);w.animate(2200);});}
   }
   console.log('MOVE',actor==='A'?id:other,actor,ABILITIES[actor==='A'?id:other][move].label);
  }
  // Actual prior resolved events exercise interruption, repeated poses, preference changes and orientation.
  for(const p of [host,phone]){
   const lifecycle=await p.evaluate(()=>{const w=window.__world,e=window.__lastEvent;const home=Object.fromEntries(Object.entries(w.fighters).map(([t,f])=>[t,{p:f.holder.position.toArray(),q:f.holder.quaternion.toArray()}]));const memory={...w.renderer.info.memory};
    let maxDrift=0;for(let i=0;i<8;i++){w.begin(e,0);w.animate(900);w.renderer.render(w.scene,w.camera);w.animate(1298);w.renderer.render(w.scene,w.camera);const pose=w.fighters[e.actor].root.getObjectByName('rightupperarm')?.quaternion.toArray();w.animate(1298);if(pose){const next=w.fighters[e.actor].root.getObjectByName('rightupperarm').quaternion.toArray();maxDrift=Math.max(maxDrift,...next.map((x,i)=>Math.abs(x-pose[i])));}w.cancel();w.renderer.render(w.scene,w.camera);}
    return {home,final:Object.fromEntries(Object.entries(w.fighters).map(([t,f])=>[t,{p:f.holder.position.toArray(),q:f.holder.quaternion.toArray()}])),memory,after:{...w.renderer.info.memory},maxDrift};
   });assert.deepEqual(lifecycle.final,lifecycle.home);assert.deepEqual(lifecycle.after,lifecycle.memory);assert.ok(lifecycle.maxDrift<1e-8,'no compounded joint pose');checks.push({arenaId,id,lifecycle});
  }
  if(id===CHARACTERS[0]){
   await phone.emulateMedia({reducedMotion:'reduce'});
   const reduced=await phone.evaluate(()=>{const w=window.__world;w.begin(window.__lastEvent,0);const poses=[];for(const t of [400,900,1400,1900]){w.animate(t);w.renderer.render(w.scene,w.camera);poses.push({camera:w.camera.position.toArray(),matrix:w.camera.projectionMatrix.toArray(),position:w.fighters.B.holder.position.toArray()});}w.cancel();return poses;});assert.ok(reduced.every(p=>JSON.stringify(p)===JSON.stringify(reduced[0])),'reduced still tableau');checks.push({arenaId,reduced});await phone.emulateMedia({reducedMotion:'no-preference'});
   for(const viewport of [{width:320,height:640},{width:844,height:390},{width:390,height:844}]){await phone.setViewportSize(viewport);await phone.evaluate(()=>{const w=window.__world;w.begin(window.__lastEvent,0);w.animate(900);w.layout();w.cancel();});assert.equal(await phone.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);}
   for(const p of [host,phone])await p.evaluate(()=>{const w=window.__world;w.begin(window.__lastEvent,0);w.animate(900);});
   await post('rooms/'+room.roomId+'/reset',{},room.hostToken);for(const p of [host,phone])await p.waitForFunction(()=>!document.querySelector('.battle-world-canvas'));checks.push({arenaId,interruptedReset:true});
   const switched=arenaId==='trischli'?'mensa-b':'trischli';await post('rooms/'+room.roomId+'/configure',{arenaId:switched,characterA:id,characterB:other},room.hostToken);const restart=await post('rooms/'+room.roomId+'/start',{},room.hostToken);clock=restart.state.prebattle.deadline;game.tick();for(const p of [host,phone]){await ready(p);assert.equal(await p.evaluate(()=>window.__world.state.arenaId),switched);assert.equal(await p.locator('.battle-world-canvas').count(),1);}await post('rooms/'+room.roomId+'/reset',{},room.hostToken);checks.push({arenaId,switched,reenter:true});
  }
  await desktop.close();await mobile.close();await fs.writeFile(dir+'/room-'+arenaId+'-'+id+'-checks.json',JSON.stringify({sourceSha256,modelSha256,checks:checks.slice(recordStart),errors},null,2));await fs.writeFile(dir+'/checks-partial.json',JSON.stringify({sourceSha256,checks,errors},null,2));
 }
 assert.deepEqual(errors,[]);await fs.writeFile(dir+'/checks'+(process.env.ARENA_ID?'-'+process.env.ARENA_ID:'')+(process.env.FIGHTER_ID?'-'+process.env.FIGHTER_ID:process.env.FIGHTER_IDS?'-remaining':'')+'.json',JSON.stringify({sourceSha256,checks,errors},null,2));console.log('PASS',checks.length,'exhaustive real-render checks');
}finally{await browser.close();await game.close();}
