import test from 'node:test';
import assert from 'node:assert/strict';
import {BattlePresentation, BattleEvents, ARENA_WORLDS, ABILITIES, actionSoundTiming} from '../public/battle-contract.js';
import {drawPixelCue, pixelCueFrame, BattleWorld} from '../public/battle-world.js';
import * as THREE from '../public/vendor/three.module.js';
const initial=()=>({roomId:'final',match:1,phase:'running',teams:{A:{hp:60,characterId:'luca-di-grazia'},B:{hp:100,characterId:'bad-teacher'}},lastResult:null});
test('contact commits only the head once; recovery stays locked, future HP and winner stay staged',()=>{
 const p=new BattlePresentation(),s=initial();p.consume(s);
 const results=[{number:1,turnId:'1',team:'A',move:'attack',targetHp:72},{number:2,turnId:'2',team:'B',move:'special',targetHp:0}];
 const latest={...s,phase:'finished',winner:'B',teams:{A:{...s.teams.A,hp:0},B:{...s.teams.B,hp:72}},lastResult:results[1],recentResults:[results[0],results[0],results[1]]};
 p.consume(latest);p.consume(latest);assert.equal(p.pending.length,2);assert.deepEqual(p.hp,{A:60,B:100});
 assert.equal(p.impact(p.pending[1].id),false);const id=p.pending[0].id;
 assert.equal(p.impact(id),true);assert.equal(p.impact(id),false);assert.deepEqual(p.hp,{A:60,B:72});assert.equal(p.busy,true);
 p.consume(latest);assert.deepEqual(p.hp,{A:60,B:72});assert.equal(p.view(latest).winner,null);
 p.complete(id);p.impact(p.pending[0].id);assert.deepEqual(p.hp,{A:0,B:72});assert.equal(p.view(latest).phase,'running');
 p.complete(p.pending[0].id);assert.equal(p.view(latest).phase,'finished');p.reset();p.consume(latest);assert.equal(p.busy,false);assert.equal(p.impact(id),false);
});
test('heal contact fallback arithmetic is single use and never modifies authoritative state',()=>{
 const p=new BattlePresentation(),s=initial();p.consume(s);const next={...s,lastResult:{number:1,turnId:'h',team:'A',move:'heal',healed:14}};p.consume(next);
 const id=p.pending[0].id;p.impact(id);p.complete(id);assert.equal(p.hp.A,74);assert.equal(next.teams.A.hp,60);
});
for(const id of Object.keys(ABILITIES))for(const move of ['attack','defend','heal','special'])test(id+' '+move+' retains mechanic pixels underneath its themed cue',()=>{
 const marker=actionSoundTiming(move,id+':'+move).phase*2200,draws=[],labels=[];
 const c={save(){},restore(){},fillRect(...v){draws.push([this.fillStyle,...v]);},fillText(label){labels.push(label);}};
 drawPixelCue(c,pixelCueFrame(move,marker+50,marker,false,id),60,60,30);
 assert.ok(labels.length,'existing themed caption remains');
 const color={attack:'#ffc477',defend:'#72ecc0',heal:'#72ef93',special:'#b1f6da'}[move];assert.ok(draws.some(d=>d[0]===color),'shared mechanic grammar remains');
 assert.ok(draws.length<700,'bounded CPU primitives');
});
test('natural world contact shake clears on idle/cancel; reduced motion is immediate and stationary',()=>{
 const w=Object.create(BattleWorld.prototype),styles=new Map(),draws=[];
 const style={setProperty(k,v){styles.set(k,v);},removeProperty(k){styles.delete(k);}};
 Object.assign(w,{canvas:{style},pixelCanvas:{width:130,height:110,style},pixelContext:{save(){},restore(){},clearRect(){draws.length=0;},fillRect(...v){draws.push(v);}},motion:{matches:false},camera:new THREE.PerspectiveCamera(49,130/110,.08,80),fighters:{B:{holder:new THREE.Group()}}});
 w.camera.position.set(0,3,8);w.camera.lookAt(0,1,0);w.camera.updateProjectionMatrix();
 const marker=actionSoundTiming('attack','luca-di-grazia:attack').phase*2200;
 w.active={actor:'A',target:'B',move:'attack',characterId:'luca-di-grazia',ability:ABILITIES['luca-di-grazia'].attack,startedAt:0};
 w.renderPixelCue(marker+50);assert.ok(styles.size);assert.ok(draws.length>20);
 assert.ok(draws.every(([x,y,width,height])=>x>=0&&y>=0&&x+width<=130&&y+height<=110),'phone cue stays inside canvas');
 w.renderPixelCue(marker+300);assert.equal(styles.size,0);w.motion.matches=true;w.renderPixelCue(0);assert.ok(draws.length>20,'tableau cue visible when existing sound plays');assert.equal(styles.size,0);
 w.renderPixelCue(500);assert.equal(draws.length,0);
 w.pixelCanvas.width=96;w.pixelCanvas.height=28;w.camera.aspect=96/28;w.camera.updateProjectionMatrix();w.motion.matches=false;
 for(const move of ['attack','defend','heal','special']){
  w.active={...w.active,move,ability:ABILITIES['luca-di-grazia'][move]};const contact=actionSoundTiming(move,'luca-di-grazia:'+move).phase*2200;
  w.renderPixelCue(contact+50);assert.ok(draws.every(([x,y,width,height])=>x>=0&&y>=0&&x+width<=96&&y+height<=28),'compact 320px phone bounds: '+move);
 }
 w.active=null;w.renderPixelCue(600);assert.equal(styles.size,0);assert.equal(draws.length,0);
});

test('early named special contact and reduced tableau start the existing target hurt clip at their audible marker',()=>{
 for(const reduced of [false,true]){
  const w=Object.create(BattleWorld.prototype);
  Object.assign(w,{motion:{matches:reduced},config:ARENA_WORLDS.library,camera:new THREE.PerspectiveCamera(),look:new THREE.Vector3(...ARENA_WORLDS.library.look),scene:new THREE.Scene(),events:new BattleEvents(),badge:{textContent:''},canvas:{dataset:{}},renderer:{shadowMap:{}},fighters:{}});
  for(const [i,team]of ['A','B'].entries()){
   const root=new THREE.Group(),holder=new THREE.Group(),mixer=new THREE.AnimationMixer(root);holder.position.fromArray(w.config.fighters[i]);holder.add(root);w.scene.add(holder);
   w.fighters[team]={root,holder,mixer,actions:new Map(['idle','special','hit','defeat'].map(n=>[n,mixer.clipAction(new THREE.AnimationClip(n,1,[]))]))};w.play(team,'idle');
  }
  w.overview(true);const e={id:'early',characterId:'luca-di-grazia',actor:'A',target:'B',move:'special',ability:ABILITIES['luca-di-grazia'].special};w.begin(e,0);
  const marker=actionSoundTiming('special','luca-di-grazia:special').phase*2200;
  if(!reduced){w.animate(marker-1);assert.equal(w.fighters.B.clip,'idle');w.animate(marker);}
  assert.equal(w.fighters.B.clip,'hit');assert.equal(w.active.hit,true);w.finish();
 }
});

test('pixel contact accepts the same sub-microsecond timestamp tolerance as the existing sound marker',()=>{
 const frame=pixelCueFrame('attack',1297.9999999999995,1298,false,'luca-di-grazia');assert.equal(frame.contact,true);assert.equal(frame.age,0);
});

test('all 24 decorative captions stay inside a compact phone canvas, including edge-projected fighters',()=>{
 for(const id of Object.keys(ABILITIES))for(const move of ['attack','defend','heal','special']){
  const labels=[],c={canvas:{width:96,height:28},save(){},restore(){},fillRect(){},measureText(label){return {width:label.length*4.2};},fillText(label,x,y){labels.push({label,x,y,width:label.length*4.2});}};
  const marker=actionSoundTiming(move,id+':'+move).phase*2200;drawPixelCue(c,pixelCueFrame(move,marker+50,marker,false,id),82,14,9);
  assert.ok(labels.every(l=>l.x-l.width/2>=0&&l.x+l.width/2<=96&&l.y<=26),id+':'+move);
 }
});
