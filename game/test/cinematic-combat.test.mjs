import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../public/vendor/three.module.js';
import {GLTFLoader} from '../public/vendor/GLTFLoader.js';
import {BattleWorld,CINEMATIC_MOVES,CINEMATIC_BUDGET,cinematicPhase,receiverContact} from '../public/battle-world.js';
import {ABILITIES,ARENA_WORLDS,BattleEvents,actionSoundTiming} from '../public/battle-contract.js';
async function fighter(id,index){
 const b=await readFile(new URL('../public/assets/characters/'+id+'.glb',import.meta.url)),g=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
 const root=g.scene,holder=new T.Group();root.scale.setScalar(.52);root.updateMatrixWorld(true);root.position.y-=new T.Box3().setFromObject(root).min.y;holder.add(root);holder.position.fromArray(ARENA_WORLDS.library.fighters[index]);const other=new T.Vector3(...ARENA_WORLDS.library.fighters[1-index]);holder.rotation.y=Math.atan2(other.x-holder.position.x,other.z-holder.position.z);const mixer=new T.AnimationMixer(root);
 return {root,holder,mixer,characterId:id,actions:new Map(g.animations.map(c=>[c.name,mixer.clipAction(c)])),home:{position:holder.position.clone(),rotation:holder.quaternion.clone(),scale:holder.scale.clone()}};
}
async function world(id,side){
 const w=Object.create(BattleWorld.prototype);Object.assign(w,{config:ARENA_WORLDS.library,fighters:{A:await fighter(side==='A'?id:'tryhard',0),B:await fighter(side==='B'?id:'luca-di-grazia',1)},events:new BattleEvents(),motion:{matches:false},camera:new T.PerspectiveCamera(49,1.8),look:new T.Vector3(),scene:new T.Scene(),canvas:{dataset:{}},badge:{textContent:''},renderer:{shadowMap:{}},state:{teams:{A:{hp:100},B:{hp:100}}}});for(const [team,f]of Object.entries(w.fighters)){w.scene.add(f.holder);w.play(team,'idle');f.mixer.update(0);}w.overview(true);return w;
}
function begin(w,id,move,actor){w.begin({id:id+move,characterId:id,actor,target:actor==='A'?'B':'A',move,ability:ABILITIES[id][move]},0);}
test('twelve semantic recipes, four phases and protected contact landmarks',()=>{
 assert.equal(Object.keys(CINEMATIC_MOVES).length,12);assert.equal(new Set(Object.values(CINEMATIC_MOVES).map(r=>r.shape)).size,12);
 for(const r of Object.values(CINEMATIC_MOVES)){assert.ok(cinematicPhase(r,.20,.32).charge>0);assert.equal(cinematicPhase(r,.5,.32).burst,0);assert.equal(cinematicPhase(r,r.contact??.59,.32).burst,1);assert.ok(cinematicPhase(r,.75,.32).aftermath>0);assert.equal(cinematicPhase(r,1,.32).aftermath,0);}
 for(const id of ['luca-di-grazia','bad-teacher'])assert.equal(actionSoundTiming('special',id+':special').phase*2200,847);
 assert.equal(actionSoundTiming('attack','trischli-warrior:attack').phase*2200,1276);assert.equal(ABILITIES.tryhard.attack.impact*2200,1298);
});
for(const id of Object.keys(ABILITIES))for(const side of ['A','B'])for(const move of ['attack','special'])test(id+' '+side+' '+move+' real anchors, frozen trajectory, bounded ownership and cancellation',async()=>{
 const w=await world(id,side);begin(w,id,move,side);const fx=w.cinematic;assert.ok(fx);assert.ok(w.contactSurface,'ray hit actual posed receiver triangles');
 const origin=w.releasePoint.clone(),dest=w.contactPoint.clone();assert.ok(origin.distanceTo(dest)>.5);
 const geometries=new Set(),materials=new Set(),textures=new Set();fx.group.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.material){materials.add(o.material);if(o.material.map)textures.add(o.material.map);}});
 let disposed=0;for(const o of [...geometries,...materials,...textures])o.addEventListener('dispose',()=>disposed++);
 for(const t of [.10,.20,.32,.385,.46,.52,.58,.59,.65,.76,.89,.99]){
  w.animate(t*2200);assert.deepEqual(w.releasePoint.toArray(),origin.toArray());assert.deepEqual(w.contactPoint.toArray(),dest.toArray());
  assert.ok(w.anchors.path(0).distanceTo(origin)<1e-8);assert.ok(w.anchors.path(1).distanceTo(dest)<1e-8);
  assert.equal(fx.sparks.geometry.attributes.position.count,CINEMATIC_BUDGET.sparks);assert.equal(fx.light.castShadow,false);assert.equal(fx.trail.material.forceSinglePass,true);assert.equal(fx.group.children.length,9);
  for(const o of [fx.sparks,fx.smoke,fx.trail,fx.arcs])assert.ok(Array.from(o.geometry.attributes.position.array).every(Number.isFinite));
  if(t===.20){const f=w.fighters[side],hand=f.root.getObjectByName('righthand').getWorldPosition(new T.Vector3()),foot=f.root.getObjectByName('rightfoot').getWorldPosition(new T.Vector3());assert.ok(w.anchors.emitter.distanceTo(fx.recipe.shape==='beat'?foot:hand)<.55,'charge follows physical attachment');}
 }
 // Raycasting uses the current pose, rather than a fixed head-relative offset.
 const receiver=w.fighters[side==='A'?'B':'A'],before=receiverContact(receiver,origin).point;receiver.holder.position.y+=.2;const after=receiverContact(receiver,origin.clone().add(new T.Vector3(0,.2,0))).point;assert.ok(Math.abs(after.y-before.y-.2)<.015);receiver.holder.position.y-=.2;
 w.motion.matches=true;w.animate(1500);assert.equal(fx.flash.visible,false);assert.equal(fx.light.intensity,0);assert.equal(fx.trail.visible,false);assert.equal(fx.sparks.visible,false);assert.equal(fx.smoke.visible,false);
 w.cancel();assert.equal(w.cinematic,null);assert.equal(w.anchors,null);assert.equal(fx.group.parent,null);assert.equal(disposed,geometries.size+materials.size+textures.size);assert.equal(w.fx,null);
 for(const f of Object.values(w.fighters))assert.deepEqual(f.holder.position.toArray(),f.home.position.toArray());
});
