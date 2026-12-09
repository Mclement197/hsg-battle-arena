import assert from 'node:assert/strict';
import {Arena,PREBATTLE_MS} from '../../../game/src/engine.mjs';
import {ABILITIES,ARENA_WORLDS} from '../../../game/public/battle-contract.js';
import {MOVE_CHOREOGRAPHY} from '../../../game/public/battle-world.js';
let now=1000;const a=new Arena({now:()=>now,pick:()=>0});const r=a.create();a.enableBot(r);const host={role:'host'};
a.configure(r,host,{arenaId:'library',characterA:'tryhard',characterB:'bad-teacher'});a.start(r,host,{});now+=PREBATTLE_MS;a.advance(r);
assert.equal(r.mode,'bot');assert.equal(r.turn.team,'A');assert.equal(ABILITIES.tryhard.attack.label,'Formula');assert.equal(ABILITIES.tryhard.defend.label,'Textbook');assert.equal(ABILITIES['bad-teacher'].attack.label,'Red Pen');
const moves=[];function human(move){a.play(r,host,{turnId:r.turn.id,move});a.advance(r);moves.push({...r.lastResult});}function bot(){now=r.turn.deadline;a.advance(r);moves.push({...r.lastResult});}
human('attack');bot();human('defend');assert.equal(r.teams.A.shield,true);bot();const blocked=moves.at(-1).damage;human('attack');bot();
while(r.phase==='running'){if(r.turn.team==='A')human('attack');else bot();}
assert.equal(r.winner,'A');assert.equal(r.teams.B.hp,0);
console.log(JSON.stringify({ok:true,mode:r.mode,arena:ARENA_WORLDS.library,labels:['Formula','Red Pen','Textbook'],recipes:Object.fromEntries(['Formula','Red Pen','Textbook'].map(n=>[n,MOVE_CHOREOGRAPHY[n]])),blockedDamage:blocked,moves,winner:r.winner,note:'Current implementation executed in isolated in-memory room; no public service mutation. Trailer compresses legal turn exchanges, not simultaneous real-time gameplay.'},null,2));
