import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {buildNamedSound} from '../public/assets/audio/generate.mjs';
import {THEMED_ACTION_SOUNDS,createActionCue} from '../public/app.js';
import {ABILITIES,actionSoundTiming} from '../public/battle-contract.js';
const hash=b=>createHash('sha256').update(b).digest('hex');
const approved='66377fa7e5eefc987dfbadc5a016c146eadba3afe5b30ada8bb121e410729420';
test('Throw a Beer ships the exact approved lossless glass preview and regenerates byte-identically',async()=>{
 const wav=await readFile(new URL('../public/'+THEMED_ACTION_SOUNDS['trischli-warrior:special'],import.meta.url));
 assert.equal(hash(wav),approved);assert.deepEqual(buildNamedSound('trischli-warrior','special'),wav);assert.deepEqual(buildNamedSound('trischli-warrior','special'),wav);
 assert.equal(wav.length,34604);assert.equal(wav.readUInt32LE(24),24000);assert.equal(wav.readUInt16LE(22),1);assert.equal(wav.readUInt16LE(34),16);
 const x=Array.from({length:17280},(_,i)=>wav.readInt16LE(44+i*2)/32768),peak=Math.max(...x.map(Math.abs)),frame=x.findIndex(v=>Math.abs(v)===peak);
 assert.ok(x.every(Number.isFinite));assert.equal(x[0],0);assert.equal(x.at(-1),0);assert.ok(peak>.6&&peak<.64);assert.ok(frame>=4080&&frame<4440);
 assert.ok(Math.max(...x.slice(0,4080).map(Math.abs))<peak*.04,'quiet 170ms lead');assert.ok(x.slice(15840).every(v=>v===0),'silent final boundary');
 console.log('BEER_APPROVED_PCM',JSON.stringify({sha256:hash(wav),peak,peakDbfs:20*Math.log10(peak),peakMs:frame/24,frames:x.length}));
});
test('Beer-only cache update leaves the single contract identity and existing action timing intact',async()=>{
 assert.equal(THEMED_ACTION_SOUNDS['trischli-warrior:special'],'./assets/audio/trischli-warrior-special.wav?v=20261202-beer-glass1');
 assert.equal(THEMED_ACTION_SOUNDS['trischli-warrior:attack'],'./assets/audio/trischli-warrior-attack.wav?v=20261201-nightclub146-1');
 assert.equal(THEMED_ACTION_SOUNDS['assessment-hoodie:attack'],'./assets/audio/assessment-hoodie-attack.wav?v=20261109-bad-luck1');
 assert.deepEqual(actionSoundTiming('special','trischli-warrior:special'),{phase:.59,accent:.17});
 assert.equal(ABILITIES['trischli-warrior'].special.duration,2200);assert.equal(ABILITIES['trischli-warrior'].special.target,'opponent');
 assert.ok((await readFile(new URL('../public/index.html',import.meta.url),'utf8')).includes('./app.js?v=20261202-beer-glass1'));
});
const state=(n,{match=1,phase='running'}={})=>({roomId:'beer',match,phase,teams:{A:{characterId:'trischli-warrior'},B:{characterId:'tryhard'}},lastResult:{number:n,turnId:n,move:'special',team:'A',actorCharacterId:'trischli-warrior'}});
const event=n=>({id:'beer:1:'+n,characterId:'trischli-warrior',move:'special',ability:ABILITIES['trischli-warrior'].special});
test('authoritative single-use Beer cue keeps 1128ms lead, 1298ms contact, history and mute cancellation semantics',()=>{
 let ready=true;const calls=[];const cue=createActionCue((move,info)=>calls.push({move,...info}),{presentation:true,ready:()=>ready});
 cue(state(1));cue.present(event(1),{elapsed:1298});assert.equal(calls.length,0,'initial history');
 cue(state(2));cue.present(event(2),{elapsed:1127});assert.equal(calls.length,0);
 cue.present(event(2),{elapsed:1128});assert.equal(calls.length,1);assert.equal(calls[0].offset,0);
 cue.present(event(2),{elapsed:1298});assert.equal(calls.length,1);assert.equal(calls[0].soundKey,'trischli-warrior:special');
 cue(state(2));cue.present(event(2),{elapsed:1298});assert.equal(calls.length,1,'duplicate consumed');
 ready=false;cue(state(3));ready=true;cue.present(event(3),{elapsed:1298});assert.equal(calls.length,1,'unmute cannot revive missed event');
 cue(state(4));cue.cancel();cue.present(event(4),{elapsed:1298});assert.equal(calls.length,1,'reset/disconnect clear pending');
 cue.reset();cue(state(5));cue.present(event(5),{elapsed:1298});assert.equal(calls.length,1,'reconnect snapshot is history');
 cue(state(6));cue.present(event(6),{tableau:true,elapsed:0});assert.equal(calls.length,2);assert.equal(calls[1].offset,.17);
});

test('missing Beer decode freezes generic fallback at receipt without a later named replay',()=>{
 let decoded=false;const calls=[];const cue=createActionCue((move,info)=>calls.push(info),{presentation:true,select:()=>decoded?'trischli-warrior:special':'special'});
 cue(state(1));cue(state(2));decoded=true;cue.present(event(2),{fallback:true,elapsed:0});
 assert.equal(calls.length,1);assert.equal(calls[0].soundKey,'special');assert.equal(calls[0].offset,.15);
 cue(state(2));cue.present(event(2),{elapsed:1298});assert.equal(calls.length,1);
 cue(state(3));cue.present(event(3),{tableau:true});assert.equal(calls.length,2);assert.equal(calls[1].soundKey,'trischli-warrior:special');assert.equal(calls[1].offset,.17);
});
