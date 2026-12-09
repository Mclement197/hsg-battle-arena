// Real loopback HTTP/SSE and native RAF; only the authoritative test clock is advanced.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import {createGameServer} from '../src/server.mjs';
import {Arena, CHARACTERS} from '../src/engine.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'/home/mathis/.npm-global/lib/node_modules/openclaw/node_modules/playwright-core/index.mjs');
const out=process.env.EVIDENCE_DIR||'/home/mathis/.openclaw/workspace/media/final-battle-effects';await fs.mkdir(out,{recursive:true});
let clock=Date.now();const arena=new Arena({now:()=>clock,pick:()=>0}),port=18974,base='http://127.0.0.1:'+port;
const game=createGameServer({arena,publicOrigin:base,autoTick:false,limits:{mutationsPerMinute:1000,createsPerMinute:40}});
await new Promise(r=>game.server.listen(port,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||'/home/mathis/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const errors=[],checks=[];
async function post(path,body={},token){return new Promise((resolve,reject)=>{const req=http.request(base+'/game/api/'+path,{method:'POST',headers:{Origin:base,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})}},res=>{let body='';res.on('data',b=>body+=b);res.on('end',()=>{try{assert.ok(res.statusCode<300,body);resolve(JSON.parse(body));}catch(e){reject(e);}});});req.on('error',reject);req.end(JSON.stringify(body));});}
async function instrument(page){await page.evaluate(async()=>{
 const appURL=document.querySelector('script[type=module][src]').getAttribute('src'),source=await (await fetch(appURL)).text();
 const worldURL=source.match(/from '(\.\/battle-world\.js[^']+)'/)[1];const {BattleWorld}=await import(worldURL);const {actionSoundTiming}=await import(source.match(/from '(\.\/battle-contract\.js[^']+)'/)[1]);
 const {ActionAudio}=await import(appURL);window.__vfx={frames:[],completed:[],sounds:[],captures:{},pixelMs:[]};
 const play=ActionAudio.prototype.play;ActionAudio.prototype.play=function(move,options){const ok=play.call(this,move,options);if(options?.actionId)window.__vfx.sounds.push({move,id:options.actionId,key:options.soundKey,offset:options.offset,elapsed:window.__vfx.presentedFrame?.elapsed,tableau:window.__vfx.presentedFrame?.tableau,accent:actionSoundTiming(move,options.soundKey)?.accent||0,at:performance.now(),ok});return ok;};
 const sync=BattleWorld.prototype.sync;BattleWorld.prototype.sync=function(state){window.__world=this;if(!this.__observed){this.__observed=true;const present=this.onPresent,complete=this.onComplete;this.onPresent=(event,frame)=>{window.__vfx.presentedFrame=frame;present?.(event,frame);const hp=Object.fromEntries(['A','B'].map(t=>[t,Number((document.body.dataset.screen==='player'?document.querySelector('[data-preview-team='+t+'] progress'):document.getElementById(t==='A'?'ace-hp':'dynamo-hp')).value)]));const marker=actionSoundTiming(event.move,event.characterId+':'+event.move).phase*event.ability.duration;const data=this.pixelContext?.getImageData(0,0,this.pixelCanvas.width,this.pixelCanvas.height).data;let pixels=0;for(let i=3;i<(data?.length||0);i+=4)if(data[i])pixels++;window.__vfx.frames.push({id:event.id,move:event.move,actor:event.actor,target:event.target,elapsed:frame.elapsed,tableau:frame.tableau,marker,hp,pixels,shake:this.canvas?.style.getPropertyValue('--battle-hit-x'),at:performance.now()});};this.onComplete=event=>{window.__vfx.completed.push(event.id);return complete?.(event);};}return sync.call(this,state);};
 const draw=BattleWorld.prototype.renderPixelCue;BattleWorld.prototype.renderPixelCue=function(now){const drawAt=performance.now();draw.call(this,now);window.__vfx.pixelMs.push(performance.now()-drawAt);const e=this.active;if(!e||!this.pixelCanvas)return;const marker=actionSoundTiming(e.move,e.characterId+':'+e.move).phase*e.ability.duration,elapsed=now-e.startedAt;
 if((this.motion.matches?elapsed>=0:elapsed>=marker-.001)&&!window.__vfx.captures[e.id]){const canvas=document.createElement('canvas');canvas.width=this.canvas.width;canvas.height=this.canvas.height;const c=canvas.getContext('2d');c.drawImage(this.canvas,0,0);c.imageSmoothingEnabled=false;c.drawImage(this.pixelCanvas,0,0,canvas.width,canvas.height);window.__vfx.captures[e.id]={move:e.move,characterId:e.characterId,image:canvas.toDataURL('image/png')};}
 };
});}
async function scenario(id,kind,moves){
 const room=await post('rooms'),players=[await post('rooms/'+room.roomId+'/join',{nickname:'Fixture A'}),await post('rooms/'+room.roomId+'/join',{nickname:'Fixture B'})];
 await post('rooms/'+room.roomId+'/configure',{arenaId:kind==='phone'?'trischli':'library',characterA:id,characterB:'bad-teacher'},room.hostToken);
 const phone=kind!=='desktop',reduce=kind==='reduced';const context=await browser.newContext({viewport:phone?(process.env.VFX_TINY?{width:320,height:640}:{width:390,height:844}):{width:1280,height:900},...(phone?{isMobile:true,hasTouch:true,deviceScaleFactor:2}:{}),reducedMotion:reduce?'reduce':'no-preference'}),page=await context.newPage();page.on('pageerror',e=>errors.push(e.stack));
 const role=phone?'player':'host',token=phone?players[0].playerToken:room.hostToken;
 await page.addInitScript(({room,role,token})=>{sessionStorage.setItem('hsg-arena:v1:'+role+':'+room,token);sessionStorage.setItem('hsg-arena:v1:active',JSON.stringify({room,role}));},{room:room.roomId,role,token});
 await page.goto(base+'/game/',{waitUntil:'domcontentloaded'});await instrument(page);await page.locator('body').click({position:{x:8,y:8}});
 const start=await post('rooms/'+room.roomId+'/start',{},room.hostToken);await page.waitForSelector('[data-world-status=ready]',{timeout:90000});
 assert.equal(arena.rooms.get(room.roomId).phase,'countdown');assert.equal(await page.evaluate(()=>window.__vfx.frames.length),0,'intro is action-silent');
 clock=start.state.prebattle.deadline;game.tick();await page.waitForFunction(()=>window.__world?.state.phase==='running');
 const r=arena.rooms.get(room.roomId);
 async function resolve(move,capture=false){
  const actor=r.turn.team,before=Object.fromEntries(['A','B'].map(t=>[t,r.teams[t].hp])),turnId=r.turn.id;
  const previous=await page.evaluate(()=>({frames:window.__vfx.frames.length,sounds:window.__vfx.sounds.length}));
  const voted=await post('rooms/'+room.roomId+'/vote',{turnId,move},players[actor==='A'?0:1].playerToken);
  await page.waitForFunction(({id,revision})=>window.__world?.state.turn?.id===id&&window.__world.state.revision>=revision,{id:turnId,revision:voted.state.revision});
  // Voting snapshots must never perform the selected action.
  assert.deepEqual(await page.evaluate(()=>({frames:window.__vfx.frames.length,sounds:window.__vfx.sounds.length})),previous,'selection silent');
  clock=r.turn.deadline;game.tick();const result=r.lastResult,eventId=room.roomId+':'+r.match+':'+turnId;
  assert.equal(result.move,move);await page.waitForFunction(id=>window.__vfx.frames.some(f=>f.id===id&&f.pixels>10),eventId,{timeout:20000});
  if(capture)await page.screenshot({path:out+'/'+kind+'-'+id+'-'+move+'-page.png',fullPage:true});
  await page.waitForFunction(id=>window.__vfx.completed.includes(id),eventId,{timeout:20000});
  const report=await page.evaluate(id=>({frames:window.__vfx.frames.filter(f=>f.id===id),sounds:window.__vfx.sounds.filter(s=>s.id===id),capture:window.__vfx.captures[id],canvas:[window.__world.canvas.width,window.__world.canvas.height,window.__world.pixelCanvas.width,window.__world.pixelCanvas.height],overflow:document.documentElement.scrollWidth>innerWidth+1,shake:window.__world.canvas.style.getPropertyValue('--battle-hit-x'),pixelMs:window.__vfx.pixelMs}),eventId);
  const frames=report.frames;assert.ok(frames.length>=2,'native multi-frame timeline');const firstChange=frames.find(f=>f.hp[result.targetTeam]!==before[result.targetTeam]);
  if(before[result.targetTeam]!==result.targetHp){assert.ok(firstChange,'HP visibly changes');assert.ok(reduce||firstChange.elapsed>=firstChange.marker-.001,'HP not before contact');assert.ok(reduce||firstChange.elapsed<=firstChange.marker+1,'HP commits at held exact semantic frame');}
  assert.equal(frames.at(-1).hp[result.targetTeam],result.targetHp);assert.ok(frames.some(f=>f.pixels>10));assert.equal(report.overflow,false);assert.equal(report.shake,'');
  assert.equal(report.sounds.length,1,'one authoritative source, never a vote/duplicate replay');assert.equal(report.sounds[0].ok,true,'real decoded action source started');
  const contact=frames.find(f=>f.tableau||f.elapsed>=f.marker-.001),sound=report.sounds[0];const acousticAt=sound.at+(sound.accent-sound.offset)*1000;
  const semanticAccent=sound.elapsed+(sound.accent-sound.offset)*1000;assert.ok(Math.abs(semanticAccent-(reduce?0:contact.marker))<2,'existing audio offset lands on the semantic presentation marker');
  // Software GL stalls/readback can delay paint after an already-started audio prelude.
  // Measure it; never retime protected audio to make a headless assertion green.
  report.acousticPaintDriftMs=contact.at-acousticAt;
  if(reduce)assert.ok(frames.every(f=>!f.shake),'reduced motion never shakes');
  if(capture){assert.ok(report.capture);await fs.writeFile(out+'/'+kind+'-'+id+'-'+move+'-native.png',Buffer.from(report.capture.image.split(',')[1],'base64'));}
  const summary={kind,characterId:id,move,actor,result:result.move,targetHp:result.targetHp,before,firstChange,frames:frames.length,visibleFrames:frames.filter(f=>f.pixels>10).length,sounds:report.sounds,canvas:report.canvas,acousticPaintDriftMs:report.acousticPaintDriftMs,pixelMs:report.pixelMs};checks.push(summary);
  await fs.writeFile(out+'/'+kind+'-'+id+'-'+turnId.replaceAll(':','-')+'-timeline.json',JSON.stringify(frames,null,2));console.log('PASS',kind,id,actor,move,frames.length,'frames',report.sounds.length,'sources');
 }
 try{
 for(const move of moves){if(r.turn.team==='B')await resolve(move==='heal'?'attack':'heal');await resolve(move,true);}
 // Two authoritative turns can arrive during the first recovery. They must still present in order once.
 if(id==='luca-di-grazia'&&kind==='desktop'){
  const ids=[];
  for(const move of ['attack','heal']){
   const actor=r.turn.team,turnId=r.turn.id;ids.push(room.roomId+':'+r.match+':'+turnId);
   await post('rooms/'+room.roomId+'/vote',{turnId,move},players[actor==='A'?0:1].playerToken);clock=r.turn.deadline;game.tick();
  }
  await page.waitForFunction(ids=>ids.every(id=>window.__vfx.completed.includes(id)),ids,{timeout:30000});
  const queue=await page.evaluate(ids=>({completed:window.__vfx.completed.filter(id=>ids.includes(id)),sounds:window.__vfx.sounds.filter(s=>ids.includes(s.id)).map(s=>s.id),hp:Number(document.getElementById('ace-hp').value)}),ids);
  assert.deepEqual(queue.completed,ids);assert.deepEqual(queue.sounds,ids);assert.equal(queue.hp,r.teams.A.hp);checks.push({kind,queued:ids.length,deduplicated:true});
 }
 if(phone)for(const viewport of [{width:320,height:640},{width:844,height:390}]){
  await page.setViewportSize(viewport);await page.waitForFunction(()=>{const c=document.querySelector('.battle-world-canvas');return Math.abs(c.getBoundingClientRect().width-c.parentElement.clientWidth)<1;});
  const bounds=await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,canvas:[window.__world.canvas.width,window.__world.canvas.height],pixel:[window.__world.pixelCanvas.width,window.__world.pixelCanvas.height],display:[window.__world.container.clientWidth,window.__world.container.clientHeight]}));
  assert.ok(bounds.scrollWidth<=bounds.width+1);assert.ok(bounds.canvas[0]<=Math.ceil(bounds.display[0]*1.25));assert.equal(bounds.pixel[0],Math.ceil(bounds.display[0]/3));checks.push({kind,bounds});
 }
 if(phone)await page.setViewportSize({width:390,height:844});
 const beforeReload=await page.evaluate(()=>window.__vfx.completed.length);assert.ok(beforeReload>=moves.length);
 await page.reload({waitUntil:'domcontentloaded'});await instrument(page);await page.waitForSelector('[data-world-status=ready]',{timeout:90000});
 assert.equal(await page.evaluate(()=>window.__vfx.frames.length),0,'reconnect does not replay history');
 // Reset must release both canvas layers and all queued presentation.
 await post('rooms/'+room.roomId+'/reset',{},room.hostToken);await page.waitForFunction(()=>!document.querySelector('.battle-world-canvas,.battle-pixel-canvas'));
 }finally{await context.close();}
}
try{
 if(process.env.VFX_TINY)await scenario('luca-di-grazia','phone',['attack','defend','heal','special']);
 else {
 await scenario('luca-di-grazia','desktop',['attack','defend','heal','special']);
 for(const id of (process.env.VFX_QUICK?[]:CHARACTERS.filter(id=>id!=='luca-di-grazia')))await scenario(id,'desktop',['special']);
 await scenario('luca-di-grazia','phone',['attack','defend','heal','special']);
 await scenario('luca-di-grazia','reduced',['attack','defend','heal','special']);
 }
 assert.deepEqual(errors,[]);await fs.writeFile(out+'/browser-results.json',JSON.stringify({checks,errors},null,2));console.log('BROWSER PASS',checks.filter(c=>'frames'in c).length,'natural serial actions,',checks.reduce((n,c)=>n+(c.queued||0),0),'queued actions,',checks.filter(c=>'bounds'in c).length,'viewport checks');
}finally{await fs.writeFile(out+'/browser-partial.json',JSON.stringify({checks,errors},null,2));await browser.close();await game.close();}
