import test from 'node:test';
import assert from 'node:assert/strict';
import { BattleEvents, ABILITIES, actionSoundTiming } from '../public/battle-contract.js';
import { pixelCueFrame, drawPixelCue } from '../public/battle-world.js';
const state=(number=0,move='attack',team='A')=>({roomId:'pixel-fixture',match:1,phase:'running',teams:{A:{characterId:'luca-di-grazia',hp:100},B:{characterId:'bad-teacher',hp:100}},lastResult:number?{number,turnId:'turn-'+number,team,move,targetTeam:['attack','special'].includes(move)?team==='A'?'B':'A':team,resolvedAt:15000}:null});
const ctx=()=>({draws:[],save(){},restore(){},fillRect(...v){this.draws.push([this.fillStyle,...v]);},globalAlpha:1});
for(const move of ['attack','defend','heal','special'])test(move+' authoritative execution, targeting and pixel rendering',()=>{
 const q=new BattleEvents();q.consume(state());q.consume(state());assert.equal(q.pending.length,0,'selection and countdown silent');
 const current=state(1,move);q.consume(current);q.consume(current);assert.equal(q.pending.length,1,'repeat snapshot silent');
 const event=q.pending.shift();assert.equal(event.actor,'A');assert.equal(event.target,['attack','special'].includes(move)?'B':'A');
 const marker=actionSoundTiming(move,event.characterId+':'+move).phase*event.ability.duration;
 assert.equal(pixelCueFrame(move,0,marker),null,'no cue before cinematic marker');
 const frame=pixelCueFrame(move,marker+130,marker),canvas=ctx();assert.ok(frame);drawPixelCue(canvas,frame,75,50,30);assert.ok(canvas.draws.length>10);assert.ok(canvas.draws.every(([,x,y,w,h])=>[x,y,w,h].every(Number.isFinite)));
 const reduced=pixelCueFrame(move,marker+70,marker,true),stationary=ctx();drawPixelCue(stationary,reduced,75,50,30);assert.ok(stationary.draws.length>8);
 assert.equal(pixelCueFrame(move,marker+1000,marker),null,'effect ends');
 q.reset();q.consume(state(1,move));assert.equal(q.pending.length,0,'history on reconnect silent');
});
test('team B cues invert the opponent, reset and lobby consume queued execution',()=>{
 const q=new BattleEvents();q.consume(state());q.consume(state(1,'attack','B'));assert.equal(q.pending[0].target,'A');q.consume({...state(2,'heal','B'),phase:'lobby'});assert.equal(q.pending.length,0);
});

import * as THREE from '../public/vendor/three.module.js';
import {BattleWorld} from '../public/battle-world.js';
test('world overlay tracks affected fighter through camera projection, clears when idle',()=>{
 const w=Object.create(BattleWorld.prototype);const calls=[];
 w.pixelCanvas={width:400,height:250};w.pixelContext={draws:calls,globalAlpha:1,save(){},restore(){},clearRect(){calls.length=0;},fillRect(x,y,width,height){calls.push({x,y,width,height});}};
 w.motion={matches:false};w.camera=new THREE.PerspectiveCamera(49,400/250,.08,80);w.camera.position.set(0,3,8);w.camera.lookAt(0,1,1.6);w.camera.updateProjectionMatrix();
 w.fighters={A:{holder:new THREE.Group()},B:{holder:new THREE.Group()}};w.fighters.A.holder.position.set(-2.3,0,2.5);w.fighters.B.holder.position.set(2.3,0,1);
 const ability=ABILITIES['luca-di-grazia'].attack,marker=actionSoundTiming('attack','luca-di-grazia:attack').phase*ability.duration;
 w.active={actor:'A',target:'B',move:'attack',characterId:'luca-di-grazia',ability,startedAt:0};w.renderPixelCue(marker+100);assert.ok(calls.length>10);const right=Math.min(...calls.map(r=>r.x));
 w.active={...w.active,target:'A'};w.renderPixelCue(marker+100);assert.ok(calls.length>10);const left=Math.min(...calls.map(r=>r.x));assert.ok(left<right-60,'different projected team positions');
 w.active=null;w.renderPixelCue(marker+150);assert.equal(calls.length,0,'idle/clear removes lingering pixels');
});
