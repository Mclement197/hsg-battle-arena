import assert from 'node:assert/strict';
import {Arena,PREBATTLE_MS} from '../../../game/src/engine.mjs';
import {ABILITIES,ARENA_WORLDS} from '../../../game/public/battle-contract.js';
import {MOVE_CHOREOGRAPHY} from '../../../game/public/battle-world.js';
let now=1000;const a=new Arena({now:()=>now,pick:()=>0});const r=a.create();a.enableFriend(r);const host={role:'host'};const friend=a.join(r,{nickname:'Your friend'});const guest={role:'player',player:friend.player};
a.configure(r,host,{arenaId:'trischli',characterA:'trischli-warrior',characterB:'free-rider'});a.start(r,host,{});now+=PREBATTLE_MS;a.advance(r);assert.equal(r.mode,'friend');assert.equal(guest.player.team,'B');
const moves=[];function play(who,move){const body={turnId:r.turn.id,move};if(who===host)a.play(r,who,body);else a.vote(r,who,body);now=r.turn.deadline;a.advance(r);moves.push({...r.lastResult});}
// Prepare Paper Decoy on its own turn BEFORE the protected hit. Establishing shot condenses this preparation.
play(host,'heal');play(guest,'defend');assert.equal(r.teams.B.shield,true);play(host,'special');assert.equal(moves.at(-1).damage,15);assert.equal(r.teams.B.shield,false);play(guest,'attack');assert.equal(moves.at(-1).damage,17);
assert.equal(ABILITIES['trischli-warrior'].special.label,'Throw a Beer');assert.equal(ABILITIES['free-rider'].defend.label,'Paper Decoy');assert.equal(ABILITIES['free-rider'].attack.label,'Copy / Paste');
console.log(JSON.stringify({ok:true,mode:r.mode,players:2,arena:ARENA_WORLDS.trischli,moves,labels:['Throw a Beer','Paper Decoy','Copy / Paste'],recipes:Object.fromEntries(['Throw a Beer','Paper Decoy','Copy / Paste'].map(n=>[n,MOVE_CHOREOGRAPHY[n]])),note:'Isolated current engine: decoy reduces next hit 40→15, not dodge/invulnerability/destruction. Film edits preparation before incoming contact; condensed turns explicitly labelled.'},null,2));
