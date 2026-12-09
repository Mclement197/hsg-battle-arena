import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import {createGameServer} from '../src/server.mjs';
import {Arena} from '../src/engine.mjs';
const {chromium}=await import('/home/mathis/.npm-global/lib/node_modules/openclaw/node_modules/playwright-core/index.mjs');
const out='/home/mathis/.openclaw/workspace/media/character-pixel-effects';await fs.mkdir(out,{recursive:true});
let clock=Date.now();const arena=new Arena({now:()=>clock,pick:()=>0});
const server=createGameServer({arena,publicOrigin:'http://127.0.0.1:18979',autoTick:false,limits:{mutationsPerMinute:500}});
await new Promise(resolve=>server.server.listen(18979,'127.0.0.1',resolve));
const browser=await chromium.launch({executablePath:'/home/mathis/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const base='http://127.0.0.1:18979';
async function post(path,body={},token){return new Promise((resolve,reject)=>{const req=http.request(base+'/game/api/'+path,{method:'POST',headers:{Origin:base,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})}},res=>{let str='';res.on('data',b=>str+=b);res.on('end',()=>{try{assert.ok(res.statusCode<300,str);resolve(JSON.parse(str));}catch(e){reject(e);}})});req.on('error',reject);req.end(JSON.stringify(body));});}
try{
 const page=await browser.newPage({viewport:{width:1200,height:850}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base+'/game/',{waitUntil:'domcontentloaded'});
 const contact=await page.evaluate(async()=>{
  const {CHARACTER_PIXEL_CUES,pixelCueFrame,drawPixelCue}=await import('./battle-world.js');
  const {actionSoundTiming}=await import('./battle-contract.js');
  const canvas=document.createElement('canvas');canvas.width=1000;canvas.height=690;
  const c=canvas.getContext('2d');c.fillStyle='#071c17';c.fillRect(0,0,1000,690);
  const ids=Object.keys(CHARACTER_PIXEL_CUES),moves=['attack','defend','heal','special'];
  ids.forEach((id,row)=>moves.forEach((move,col)=>{
   const x=col*250,y=row*115;
   c.fillStyle='#103126';c.fillRect(x+3,y+3,244,109);
   c.fillStyle='#92cbb0';c.font='bold 12px monospace';c.fillText(id+' / '+move,x+12,y+19);
   const marker=actionSoundTiming(move,id+':'+move).phase*2200;
   drawPixelCue(c,pixelCueFrame(move,marker+130,marker,false,id),x+122,y+58,53);
  }));
  return canvas.toDataURL('image/png');
 });
 await fs.writeFile(out+'/desktop-24.png',Buffer.from(contact.split(',')[1],'base64'));
 const mobile=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 await mobile.goto(base+'/game/',{waitUntil:'domcontentloaded'});
 const phone=await mobile.evaluate(async()=>{
  const {pixelCueFrame,drawPixelCue}=await import('./battle-world.js');const {actionSoundTiming}=await import('./battle-contract.js');
  const c=document.createElement('canvas');c.width=390;c.height=640;const g=c.getContext('2d');g.fillStyle='#071c17';g.fillRect(0,0,390,640);
  const entries=[['luca-di-grazia','attack'],['free-rider','defend'],['tryhard','heal'],['assessment-hoodie','special'],['trischli-warrior','attack'],['bad-teacher','special']];
  entries.forEach(([id,move],i)=>{const x=(i%2)*195,y=Math.floor(i/2)*210;g.fillStyle='#103126';g.fillRect(x+2,y+2,191,205);g.fillStyle='#b1dbcb';g.font='bold 10px monospace';g.fillText(id,x+8,y+18);g.fillText(move,x+8,y+33);const marker=actionSoundTiming(move,id+':'+move).phase*2200;drawPixelCue(g,pixelCueFrame(move,marker+120,marker,true,id),x+96,y+107,42);});return c.toDataURL('image/png');
 });
 await fs.writeFile(out+'/phone-reduced.png',Buffer.from(phone.split(',')[1],'base64'));await mobile.close();
 // Natural resolved turn: let the real RAF advance instead of forcing direct()/renderPixelCue().
 const room=await post('rooms',{mode:'friend'});await post('rooms/'+room.roomId+'/configure',{arenaId:'library',characterA:'luca-di-grazia',characterB:'bad-teacher'},room.hostToken);
 await post('rooms/'+room.roomId+'/join',{nickname:'Browser fixture'});
 await page.addInitScript(({room,token})=>{sessionStorage.setItem('hsg-arena:v1:host:'+room,token);sessionStorage.setItem('hsg-arena:v1:active',JSON.stringify({room,role:'host'}));},{room:room.roomId,token:room.hostToken});
 await page.reload({waitUntil:'domcontentloaded'});
 await page.evaluate(async()=>{const {BattleWorld}=await import('./battle-world.js?v=20261121-siuu1');const original=BattleWorld.prototype.renderPixelCue;BattleWorld.prototype.renderPixelCue=function(now){original.call(this,now);const e=this.active;if(!e||!this.pixelCanvas)return;window.__timeline??=[];if(window.__timeline.length<150){const data=this.pixelContext.getImageData(0,0,this.pixelCanvas.width,this.pixelCanvas.height).data;let sum=0,minX=Infinity,maxX=-Infinity;for(let i=3;i<data.length;i+=4)if(data[i]){sum++;const px=((i-3)/4)%this.pixelCanvas.width;minX=Math.min(minX,px);maxX=Math.max(maxX,px);}window.__timeline.push({t:Math.round(now-e.startedAt),sum,minX,maxX,actor:e.actor,target:e.target,move:e.move});}};});
 const started=await post('rooms/'+room.roomId+'/start',{},room.hostToken);clock=started.state.prebattle.deadline;server.tick();
 await page.waitForSelector('[data-world-status=ready]',{timeout:90000});
 const r=arena.rooms.get(room.roomId);await post('rooms/'+room.roomId+'/play',{turnId:r.turn.id,move:'attack'},room.hostToken);server.tick();
 await page.waitForFunction(()=>window.__timeline?.some(s=>s.sum>15),null,{timeout:20000});
 await page.waitForFunction(()=>window.__timeline?.some(s=>s.t>1650),null,{timeout:10000});
 const timeline=await page.evaluate(()=>window.__timeline);await fs.writeFile(out+'/natural-timeline.json',JSON.stringify(timeline,null,2));
 const visible=timeline.filter(s=>s.sum>15),distinct=new Set(visible.map(s=>s.sum+':'+s.minX+':'+s.maxX));
 assert.ok(visible.length>=2,'multiple natural frames');assert.ok(distinct.size>=2,'motion changes across native RAF');assert.ok(visible.every(s=>s.actor==='A'&&s.target==='B'&&s.move==='attack'));
 assert.deepEqual(errors,[]);console.log('24 rendered; reduced phone rendered; natural frames:',visible.length,'distinct:',distinct.size,'range:',visible[0].t,visible.at(-1).t);
 await page.close();
}finally{await browser.close();await server.close();}
