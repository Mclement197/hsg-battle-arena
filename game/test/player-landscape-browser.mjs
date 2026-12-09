// Local authoritative HTTP/SSE + native WebGL/RAF. No deployed rooms or audio policy changes.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import {createGameServer} from '../src/server.mjs';
import {Arena} from '../src/engine.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'/home/mathis/.npm-global/lib/node_modules/openclaw/node_modules/playwright-core/index.mjs');
const out=process.env.EVIDENCE_DIR||'/tmp/hsg-player-landscape';
await fs.mkdir(out,{recursive:true});
let clock=Date.now();const arena=new Arena({now:()=>clock,pick:()=>0});
const base='http://127.0.0.1:'+Number(process.env.TEST_PORT||18973);
const game=createGameServer({arena,publicOrigin:base,autoTick:false,limits:{mutationsPerMinute:1000,createsPerMinute:40}});
await new Promise(r=>game.server.listen(new URL(base).port,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||'/home/mathis/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-timer-throttling']});
const errors=[],checks=[];
async function post(path,body={},token){return new Promise((resolve,reject)=>{const req=http.request(base+'/game/api/'+path,{method:'POST',headers:{Origin:base,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})}},res=>{let text='';res.on('data',b=>text+=b);res.on('end',()=>{try{assert.ok(res.statusCode<300,text);resolve(JSON.parse(text));}catch(e){reject(e);}});});req.on('error',reject);req.end(JSON.stringify(body));});}
try{
 const room=await post('rooms'),players=[await post('rooms/'+room.roomId+'/join',{nickname:'Landscape A'}),await post('rooms/'+room.roomId+'/join',{nickname:'Landscape B'})];
 await post('rooms/'+room.roomId+'/configure',{arenaId:'library',characterA:'luca-di-grazia',characterB:'bad-teacher'},room.hostToken);
 const viewports=process.env.VIEWPORTS?JSON.parse(process.env.VIEWPORTS):[[667,375],[844,390],[320,640],[390,844],[1280,900]];
 for(const [width,height] of viewports){
  const mobile=width<1000,context=await browser.newContext({viewport:{width,height},...(mobile?{isMobile:true,hasTouch:true,deviceScaleFactor:2}:{})}),page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.stack));
  // Keep the existing injectable client clock aligned to the isolated server while screenshots run.
  // RAF/performance and audio clocks remain native.
  await page.addInitScript(({room,token})=>{sessionStorage.setItem('hsg-arena:v1:player:'+room,token);sessionStorage.setItem('hsg-arena:v1:active',JSON.stringify({room,role:'player'}));},{room:room.roomId,token:players[0].playerToken});
  if(process.env.BASELINE_STYLES)await page.route('**/styles.css?*',route=>route.fulfill({path:process.env.BASELINE_STYLES,contentType:'text/css'}));
  await page.goto(base+'/game/',{waitUntil:'domcontentloaded'});
  await page.evaluate(async()=>{
   const appURL=document.querySelector('script[type=module][src]').getAttribute('src'),source=await(await fetch(appURL)).text();
   const {ArenaClient}=await import(appURL),accept=ArenaClient.prototype.accept;
   ArenaClient.prototype.accept=function(...args){this.now=()=>0;this.clock=null;return accept.apply(this,args);};
   const {BattleWorld}=await import(source.match(/from '([^']*battle-world[.]js[^']+)'/)[1]);
   const sync=BattleWorld.prototype.sync;BattleWorld.prototype.sync=function(state){window.__world=this;return sync.call(this,state);};
   const draw=BattleWorld.prototype.renderPixelCue;BattleWorld.prototype.renderPixelCue=function(now){draw.call(this,now);if(window.__captureScene){window.__captureScene=false;window.__nativeScene=this.canvas.toDataURL('image/png');}};
  });
  if(arena.rooms.get(room.roomId).phase==='running')await post('rooms/'+room.roomId+'/vote',{turnId:arena.rooms.get(room.roomId).turn.id,move:'attack'},players[0].playerToken);
  if(arena.rooms.get(room.roomId).phase==='lobby'){const start=await post('rooms/'+room.roomId+'/start',{},room.hostToken);clock=start.state.prebattle.deadline;game.tick();}
  await page.waitForFunction(()=>window.__world?.state.phase==='running'&&window.__world?.renderer?.info.render.frame>0&&document.querySelector('#player-world').dataset.worldStatus==='ready',null,{timeout:90000}).catch(async error=>{await page.screenshot({path:out+'/startup-'+width+'x'+height+'.png'});console.error(await page.evaluate(()=>({screen:document.body.dataset.screen,status:document.querySelector('#player-world').dataset.worldStatus,world:!!window.__world,frame:window.__world?.renderer?.info.render.frame})));throw error;});
  await page.locator('#player-moves [data-move=attack]').waitFor({state:'visible'});
  await page.locator('.brand').click();
  await page.waitForFunction(()=>document.querySelector('#sound-hint').textContent==='');
  const metrics=await page.evaluate(()=>{
   const rect=e=>{const b=e.getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:b.height,bottom:b.bottom,right:b.right};};
   const world=window.__world;
   return {width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth,main:{clientHeight:document.querySelector('main').clientHeight,scrollHeight:document.querySelector('main').scrollHeight},world:rect(world.container),canvas:[world.canvas.width,world.canvas.height],drawCalls:world.renderer.info.render.calls,
    buttons:[...document.querySelectorAll('#player-moves button,#player-reactions button')].map(e=>{const b=rect(e),hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);return {...b,unobstructed:hit===e||e.contains(hit)};})};
  });
  await page.evaluate(()=>{window.__nativeScene=null;window.__captureScene=true;});
  await page.waitForFunction(()=>window.__nativeScene);
  await fs.writeFile(out+'/scene-'+width+'x'+height+'.png',Buffer.from((await page.evaluate(()=>window.__nativeScene)).split(',')[1],'base64'));
  await page.screenshot({path:out+'/player-'+width+'x'+height+'.png',fullPage:true});
  checks.push(metrics);await fs.writeFile(out+'/results.json',JSON.stringify({checks,errors},null,2));
  assert.ok(metrics.world.height>=84,'battle scene must remain visible at '+width+'x'+height+': '+metrics.world.height);
  assert.ok(metrics.world.y>=0&&metrics.world.bottom<=height,'scene fully inside viewport');
  assert.ok(metrics.drawCalls>0,'native scene rendered');
  assert.ok(metrics.scrollWidth<=width+1,'no horizontal overflow');
  if(width>height&&height<=430)assert.ok(metrics.main.scrollHeight<=metrics.main.clientHeight+1,'landscape fits without inner scrolling');
  assert.ok(metrics.buttons.every(b=>b.width>=44-(width===320?.1:0)&&b.height>=44&&b.y>=0&&b.bottom<=height+1&&b.x>=0&&b.right<=width+1&&b.unobstructed),'44px controls visible and unobstructed (0.1px fractional rounding at 320px)');
  // Real pointer/touch voting and replacement, not DOM-only enabled assertions.
  for(const move of ['attack','defend','heal','special']){
   const vote=page.waitForResponse(r=>r.url().endsWith('/vote')&&r.request().method()==='POST');
   if(mobile)await page.locator('[data-move='+move+']').tap();else await page.locator('[data-move='+move+']').click();
   assert.ok((await vote).ok());
   await page.waitForFunction(move=>document.querySelector('[data-move='+move+']').getAttribute('aria-pressed')==='true',move);
  }
  console.log('PASS player',width,height,'scene',metrics.world.width,metrics.world.height,'controls',metrics.buttons.length);
  await context.close();
 }
 assert.deepEqual(errors,[]);
}finally{await fs.writeFile(out+'/results.json',JSON.stringify({checks,errors},null,2));await browser.close();await game.close();}
