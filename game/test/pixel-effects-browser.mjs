import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import {createGameServer} from '../src/server.mjs';
import {Arena} from '../src/engine.mjs';
const {chromium}=await import('/home/mathis/.npm-global/lib/node_modules/openclaw/node_modules/playwright-core/index.mjs');
const dir='/home/mathis/.openclaw/workspace/media/pixel-battle-effects';await fs.mkdir(dir,{recursive:true});
let clock=Date.now();const arena=new Arena({now:()=>clock,pick:()=>0});
const game=createGameServer({arena,publicOrigin:'http://127.0.0.1:18978',autoTick:false,limits:{mutationsPerMinute:500}});
await new Promise(resolve=>game.server.listen(18978,'127.0.0.1',resolve));
const browser=await chromium.launch({executablePath:'/home/mathis/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const base='http://127.0.0.1:18978',errors=[];
async function post(path,body={},token){return new Promise((resolve,reject)=>{const req=http.request(base+'/game/api/'+path,{method:'POST',headers:{Origin:base,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})}},res=>{let value='';res.on('data',c=>value+=c);res.on('end',()=>{try{assert.ok(res.statusCode<300,value);resolve(JSON.parse(value));}catch(error){reject(error);}});});req.on('error',reject);req.end(JSON.stringify(body));});}
try{
 const room=await post('rooms',{mode:'friend'});await post('rooms/'+room.roomId+'/configure',{arenaId:'library',characterA:'luca-di-grazia',characterB:'bad-teacher'},room.hostToken);
 const guest=await post('rooms/'+room.roomId+'/join',{nickname:'Browser fixture'});
 async function pageFor(role,token,options){const context=await browser.newContext(options),page=await context.newPage();page.on('pageerror',e=>errors.push(e.stack));await page.addInitScript(({room,role,token})=>{sessionStorage.setItem('hsg-arena:v1:'+role+':'+room,token);sessionStorage.setItem('hsg-arena:v1:active',JSON.stringify({room,role}));},{room:room.roomId,role,token});await page.goto(base+'/game/',{waitUntil:'domcontentloaded'});await page.evaluate(async()=>{const {BattleWorld}=await import('./battle-world.js?v=20261121-siuu1');const sync=BattleWorld.prototype.sync;BattleWorld.prototype.sync=function(state){window.__pixelWorld=this;return sync.call(this,state);};const begin=BattleWorld.prototype.begin;BattleWorld.prototype.begin=function(event,now){begin.call(this,event,now);const e=this.active,c=this.pixelCanvas;if(!e||!c)return;const marker=({attack:.59,defend:.40,heal:.59,special:.385})[e.move]*e.ability.duration;this.direct(marker/e.ability.duration);this.renderer.render(this.scene,this.camera);this.renderPixelCue(now+marker+110);const image=document.createElement('canvas');image.width=this.canvas.width;image.height=this.canvas.height;const ctx=image.getContext('2d');ctx.drawImage(this.canvas,0,0);ctx.imageSmoothingEnabled=false;ctx.drawImage(c,0,0,image.width,image.height);window.__captures??={};window.__captures[e.id]={move:e.move,target:e.target,actor:e.actor,pixels:[...c.getContext('2d').getImageData(0,0,c.width,c.height).data].filter((_,i)=>i%4===3&&_>0).length,image:image.toDataURL('image/png')};};});return {context,page};}
 const desktop=await pageFor('host',room.hostToken,{viewport:{width:1280,height:900}});
 const started=await post('rooms/'+room.roomId+'/start',{},room.hostToken);clock=started.state.prebattle.deadline;game.tick();
 for(const {page} of [desktop])await page.waitForSelector('[data-world-status=ready]',{timeout:90000});
 const r=arena.rooms.get(room.roomId);
 for(const [i,move] of ['attack','defend','heal','special'].entries()){
  await post('rooms/'+room.roomId+'/play',{turnId:r.turn.id,move},room.hostToken);game.tick();
  await desktop.page.waitForFunction(move=>Object.values(window.__captures||{}).some(c=>c.move===move&&c.actor==='A'),move,{timeout:15000}).catch(async e=>{console.log('DIAG',await desktop.page.evaluate(()=>({captures:Object.entries(window.__captures||{}).map(([key,v])=>[key,v.move,v.actor,v.pixels]),last:window.__pixelWorld.state?.lastResult,active:window.__pixelWorld.active?.move})));throw e;});
  const info=await desktop.page.evaluate(move=>Object.values(window.__captures).find(c=>c.move===move&&c.actor==='A'),move);assert.equal(info.target,['attack','special'].includes(move)?'B':'A');assert.ok(info.pixels>20,JSON.stringify(info));await fs.writeFile(dir+'/desktop-'+move+'.png',Buffer.from(info.image.split(',')[1],'base64'));console.log('PIXEL',move,info.pixels);
  await desktop.page.waitForFunction(()=>!window.__pixelWorld.active,null,{timeout:10000});
  await post('rooms/'+room.roomId+'/vote',{turnId:r.turn.id,move:'defend'},guest.playerToken);game.tick();await desktop.page.waitForFunction(()=>window.__pixelWorld.active?.actor==='B',null,{timeout:15000});await desktop.page.waitForFunction(()=>!window.__pixelWorld.active,null,{timeout:10000});
 }
 await desktop.context.close();const mobile=await pageFor('player',guest.playerToken,{viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2,reducedMotion:'reduce'});await mobile.page.waitForSelector('[data-world-status=ready]',{timeout:90000});await post('rooms/'+room.roomId+'/play',{turnId:r.turn.id,move:'attack'},room.hostToken);game.tick();await mobile.page.waitForFunction(()=>Object.values(window.__captures||{}).some(c=>c.move==='attack'&&c.actor==='A'),null,{timeout:15000});const phone=await mobile.page.evaluate(()=>Object.values(window.__captures).find(c=>c.move==='attack'&&c.actor==='A'));assert.ok(phone.pixels>20);await fs.writeFile(dir+'/mobile-reduced-attack.png',Buffer.from(phone.image.split(',')[1],'base64'));console.log('MOBILE REDUCED',phone.pixels);await mobile.context.close();assert.deepEqual(errors,[]);console.log('BROWSER PASS');
}finally{await browser.close();await game.close();}
