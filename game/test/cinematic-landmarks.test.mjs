import test from 'node:test';
import assert from 'node:assert/strict';
import {BattleWorld,CINEMATIC_MOVES} from '../public/battle-world.js';
import {ABILITIES} from '../public/battle-contract.js';
for(const id of ['luca-di-grazia','bad-teacher'])test(id+' missed RAF samples local stamp then receiver without changing absolute start',()=>{
 const w=Object.create(BattleWorld.prototype),e={characterId:id,move:'special',ability:ABILITIES[id].special,startedAt:100};
 Object.assign(w,{active:e,motion:{matches:false},cinematic:{recipe:CINEMATIC_MOVES[e.ability.label]}});
 assert.equal(w.presentationTime(2500),947);assert.equal(e.markerPhase,.385);assert.equal(w.presentationTime(2500),1398);assert.equal(e.receiverPhase,.59);assert.equal(w.presentationTime(2500),2500);assert.equal(e.startedAt,100);
});
test('Dance Off samples protected 1276ms once, never substitutes recipient 1298ms',()=>{
 const w=Object.create(BattleWorld.prototype),e={characterId:'trischli-warrior',move:'attack',ability:ABILITIES['trischli-warrior'].attack,startedAt:0};Object.assign(w,{active:e,motion:{matches:false},cinematic:{recipe:CINEMATIC_MOVES['Dance Off']}});
 assert.equal(w.presentationTime(1400),1276);assert.equal(w.presentationTime(1400),1400);
});
