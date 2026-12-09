import test from 'node:test';
import assert from 'node:assert/strict';
import {BattleEvents,actionSoundTiming} from '../public/battle-contract.js';
import {CHARACTER_PIXEL_CUES,pixelCueFrame,drawPixelCue} from '../public/battle-world.js';
const moves=['attack','defend','heal','special'];
const context=()=>({draws:[],labels:[],globalAlpha:1,save(){},restore(){},fillRect(...args){this.draws.push(args);},fillText(...args){this.labels.push(args);}});
test('all 24 cues have distinct motifs and character-authored props',()=>{
 assert.equal(Object.keys(CHARACTER_PIXEL_CUES).length,6);
 const signatures=new Set();
 for(const [id,theme] of Object.entries(CHARACTER_PIXEL_CUES))for(const move of moves){
  const [main,side,caption,motion]=theme[move];
  assert.ok(main&&side&&caption&&motion,id+':'+move);
  assert.ok(!signatures.has(main+':'+side+':'+caption));signatures.add(main+':'+side+':'+caption);
  const ctx=context(),marker=actionSoundTiming(move,id+':'+move).phase*2200;
  assert.equal(pixelCueFrame(move,0,marker,false,id),null);
  drawPixelCue(ctx,pixelCueFrame(move,marker+80,marker,false,id),90,65,34);
  assert.ok(ctx.draws.length>=7,id+':'+move);
  assert.equal(ctx.labels.at(-1)[0],caption);
  assert.ok(ctx.draws.every(args=>args.every(Number.isFinite)));
  const reduced=context();drawPixelCue(reduced,pixelCueFrame(move,marker+80,marker,true,id),90,65,34);
  assert.deepEqual(reduced.draws,(()=>{const c=context();drawPixelCue(c,pixelCueFrame(move,marker+200,marker,true,id),90,65,34);return c.draws;})(),'stationary reduced motion');
  assert.equal(pixelCueFrame(move,marker+1000,marker,false,id),null);
 }
 assert.equal(signatures.size,24);
});
test('unknown identity retains existing generic fallback; resolved target and reset unaffected',()=>{
 const fallback=context();drawPixelCue(fallback,pixelCueFrame('attack',1400,1298,false,'other'),90,65,34);
 assert.ok(fallback.draws.length>10);assert.equal(fallback.labels.length,0);
 const q=new BattleEvents(),state=(n,move,team='A')=>({roomId:'fixture',match:1,phase:'running',teams:{A:{characterId:'tryhard',hp:100},B:{characterId:'bad-teacher',hp:100}},lastResult:n?{number:n,turnId:'t'+n,team,move,resolvedAt:1000}:null});
 q.consume(state(0,'attack'));assert.equal(q.pending.length,0);
 q.consume(state(1,'attack'));q.consume(state(1,'attack'));
 assert.equal(q.pending.length,1);assert.equal(q.pending[0].target,'B');assert.equal(q.pending[0].characterId,'tryhard');
 q.reset();q.consume(state(1,'attack'));assert.equal(q.pending.length,0);
 q.consume(state(2,'defend','B'));assert.equal(q.pending[0].target,'B');
});
