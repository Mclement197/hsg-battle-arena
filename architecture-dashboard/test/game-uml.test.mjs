import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { scan, buildModel } from '../src/model.mjs';
import { render } from '../src/render.mjs';
import { umlScene } from '../src/uml-render.mjs';
import { fixture } from './fixture.mjs';
import { Arena } from '../../game/src/engine.mjs';
const root = fileURLToPath(new URL('../../', import.meta.url));
const ids = ['component','sequence','class'];

test('six views keep products independent; game covers three implemented modes and legacy alias', async t => {
  const f=await fixture(); t.after(f.cleanup);
  const m=buildModel(await scan(f.root));
  assert.deepEqual(m.views.map(v=>v.id),['overview','game','usage',...ids]);
  const game=m.views.find(v=>v.id==='game');
  assert.deepEqual(game.modes.map(m=>m.id),['friend','bot','groups']);
  const descriptions=m.nodes.filter(n=>game.nodes.includes(n.id)).map(n=>n.properties.description).join(' ');
  for(const word of ['7157','easy/normal/hard','random available','next tick/request','Legacy online']) assert.ok(descriptions.includes(word),word);
  assert.ok(!descriptions.includes('no votes defend'));
  for(const id of ids) {
    const v=m.views.find(v=>v.id===id);
    assert.equal(v.type,id); assert.equal(v.explanation.length,5);
    assert.deepEqual(v.explanation.map(p=>p.title),['What it shows','Lecture concept','Why it matters','Source evidence','Trade-off']);
    assert.ok(v.nodes.every(id=>!id.startsWith('u-')));
  }
  assert.ok(!m.edges.some(e=>e.source.startsWith('u-') && !e.target.startsWith('u-')));
});

test('checkout provenance resolves; actual classes and conceptual records stay distinct', async () => {
  const snapshot=await scan(root), m=buildModel(snapshot);
  for(const item of [...m.nodes,...m.edges].filter(n=>ids.some(id=>n.id.startsWith(id+'-')))) {
    const f=snapshot.source.get(item.provenance.path);
    assert.ok(f&&!f.parseError,item.id);
    assert.ok(f.symbols.some(s=>s.line===item.provenance.line),item.id);
    assert.ok(!item.provenance.path.startsWith('/'));
  }
  const classes=m.nodes.filter(n=>n.kind==='class');
  assert.deepEqual(classes.filter(n=>n.stereotype==='class').map(n=>n.label),['Arena','ArenaClient','BattlePresentation','BattleEvents','BattleWorld']);
  assert.deepEqual(classes.filter(n=>n.stereotype==='record').map(n=>n.label),['Room','TeamState','Player','Turn','ResolvedResult','Prebattle']);
  for(const n of classes.filter(n=>n.stereotype==='record')) assert.deepEqual(n.operations,[]);
  for(const n of classes.filter(n=>n.stereotype==='class')) {
    assert.ok(n.operations.length, n.label + ' has source-backed operations');
    const symbols=snapshot.source.get(n.provenance.path).symbols;
    for(const token of n.operations.join(';').split(/[; ]+/).filter(x=>x.endsWith('()'))) {
      const name=token.slice(0,-2); assert.ok(symbols.some(s=>s.qualifiedName===n.label+'.'+name),n.label+'.'+name);
    }
  }
  assert.equal(m.edges.find(e=>e.id==='class-teams').toMultiplicity,'2');
  assert.equal(m.edges.find(e=>e.id==='class-turn-relation').toMultiplicity,'0..1');
  assert.equal(m.edges.find(e=>e.id==='class-history').toMultiplicity,'0..8');
  assert.equal(m.edges.find(e=>e.id==='class-rooms').kind,'composition');
  assert.equal(m.edges.find(e=>e.id==='class-credentials').kind,'association');
  for (const id of ['class-presentation-events','class-world-events']) {
    const relation=m.edges.find(e=>e.id===id);
    assert.equal(relation.fromMultiplicity,'0..1'); assert.equal(relation.toMultiplicity,'1');
  }
  assert.match(m.views.find(v=>v.id==='class').uml.ownershipConstraint,/exactly one owner.*never both/);
  assert.ok(!m.edges.some(e=>e.kind==='inheritance'));
});

test('Friend attack acceptance does not resolve HP until advance; validation rejects stale actions', () => {
  let now=0; const a=new Arena({now:()=>now,pick:()=>0});
  const room=a.create(); a.enableFriend(room);
  const guest=a.join(room,{nickname:'Guest'}); const host=a.authenticate(room,room.hostToken);
  a.configure(room,host,{arenaId:'library',characterA:'tryhard',characterB:'bad-teacher'});
  a.start(room,host,{}); assert.equal(room.phase,'countdown');
  now=room.prebattle.deadline; a.advance(room);
  const turn=room.turn.id;
  assert.throws(()=>a.play(room,host,{turnId:'stale',move:'attack'}),e=>e.code==='stale_turn');
  assert.equal(room.teams.B.hp,100); assert.equal(room.lastResult,null);
  a.play(room,host,{turnId:turn,move:'attack'});
  assert.equal(room.teams.B.hp,100); assert.equal(room.turn.deadline,now);
  assert.equal(a.snapshot(room,host).you.vote,'attack');
  a.advance(room); assert.equal(room.teams.B.hp,75); assert.equal(room.turn.team,'B');
  assert.equal(room.lastResult.move,'attack'); assert.equal(room.lastResult.damage,25);
  assert.equal(room.recentResults.length,1); assert.equal(guest.player.team,'B');
});

test('source-backed mode claims match current no-vote, seats, countdown and bot difficulty behavior', () => {
  let now=0; const a=new Arena({now:()=>now,pick:()=>0});
  const groups=a.create(); groups.mode='groups';
  a.join(groups,{nickname:'One'}); a.join(groups,{nickname:'Two'});
  const host=a.authenticate(groups,groups.hostToken);
  a.start(groups,host,{}); assert.equal(groups.prebattle.deadline-now,7157);
  now=groups.prebattle.deadline; a.advance(groups);
  assert.equal(groups.turn.deadline-now,15000);
  now=groups.turn.deadline; a.advance(groups);
  assert.equal(groups.lastResult.totalVotes,0); assert.equal(groups.lastResult.move,'attack');
  for (const difficulty of ['easy','normal','hard']) {
    const room=a.create(); a.enableBot(room,difficulty);
    const viewer=a.authenticate(room,room.hostToken);
    assert.equal(a.snapshot(room,viewer).difficulty,difficulty);
    assert.equal(room.players.size,2);
    assert.throws(()=>a.join(room,{nickname:'Outside'}),e=>e.code==='solo_room');
    a.start(room,viewer,{}); now=room.prebattle.deadline; a.advance(room);
    a.play(room,viewer,{turnId:room.turn.id,move:'attack'}); a.advance(room);
    assert.equal(room.turn.team,'B'); assert.equal(room.turn.deadline-now,1000);
    now=room.turn.deadline; a.advance(room);
    assert.ok(['attack','defend','heal','special'].includes(room.lastResult.move));
  }
  const defaultBot=a.create(); a.enableBot(defaultBot); assert.equal(defaultBot.difficulty,'normal');
  const friend=a.create(); a.enableFriend(friend); a.join(friend,{nickname:'Friend'});
  assert.equal(friend.hostPlayer.team,'A');
  assert.throws(()=>a.join(friend,{nickname:'Third'}),e=>e.code==='friend_full');
});

test('conceptual record fields match authoritative objects rather than snapshot-only projections', () => {
  let now=0; const a=new Arena({now:()=>now,pick:()=>0});
  const room=a.create(); a.enableFriend(room); const guest=a.join(room,{nickname:'Guest'});
  const host=a.authenticate(room,room.hostToken);
  for(const field of ['id','mode','arenaId','revision','phase','match','winner','players','credentials','hostPlayer','teams','turn','lastResult','recentResults','streams','mutationRates','recentReactions','reactionTimes']) assert.ok(Object.hasOwn(room,field),field);
  assert.deepEqual(Object.keys(room.teams),['A','B']);
  for(const field of ['hp','shield','ownTurn','specialReadyOwnTurn']) assert.ok(Object.hasOwn(room.teams.A,field));
  assert.ok(!Object.hasOwn(room.teams.A,'stats')); assert.ok(!Object.hasOwn(room.teams.A,'playerCount'));
  for(const field of ['id','nickname','team','connections']) assert.ok(Object.hasOwn(guest.player,field));
  assert.equal(room.credentials.get(guest.playerToken),guest.player);
  assert.equal(room.players.get(room.hostPlayer.id),room.hostPlayer);
  a.start(room,host,{});
  for(const field of ['startedAt','readyAt','deadline']) assert.ok(Object.hasOwn(room.prebattle,field));
  now=room.prebattle.deadline; a.advance(room);
  for(const field of ['id','number','team','startedAt','deadline','votes']) assert.ok(Object.hasOwn(room.turn,field));
  a.play(room,host,{turnId:room.turn.id,move:'attack'}); a.advance(room);
  for(const field of ['turnId','number','team','move','damage','healed','resolvedAt','voteCounts','totalVotes','tiedMoves','actorCharacterId','targetTeam','targetHp']) assert.ok(Object.hasOwn(room.lastResult,field));
});

test('sequence has ordered messages, alt branches, activations and later tick/SSE', async t => {
  const f=await fixture(); t.after(f.cleanup);
  await f.put('game/public/app.js', 'export class ArenaClient { request() {} mutate() {} accept() {} } export function paintState() {} const battleWorld={}; battleWorld.onComplete=e=>presentation.complete(e.id);');
  const m=buildModel(await scan(f.root));
  const v=m.views.find(v=>v.id==='sequence'), messages=m.edges.filter(e=>v.edges.includes(e.id));
  assert.equal(v.uml.lifelines.length,4); assert.ok(v.uml.activations.length>=4);
  const alt=v.uml.fragments[0]; assert.equal(alt.label,'alt');
  assert.match(alt.guard,/invalid/); assert.match(alt.secondGuard,/valid/);
  assert.ok(messages.every((e,i)=>i===0||messages[i-1].y<e.y));
  const get=id=>messages.find(e=>e.id==='sequence-'+id);
  assert.ok(get('ack').y<get('tick').y); assert.ok(get('tick').y<get('sse-host').y);
  assert.ok(get('reject').y<alt.divider); assert.ok(get('accept').y>alt.divider);
  assert.ok(get('impact').y<alt.y+alt.height);
  assert.match(v.uml.note,/no assumed HTTP\/SSE network arrival order/);
  assert.equal(get('ack').kind,'return'); assert.equal(get('sse-host').kind,'async');
  assert.equal(get('snapshot-call').kind, 'call');
  assert.equal(get('snapshot').kind, 'return');
  assert.ok(get('accept').y < get('snapshot-call').y && get('snapshot-call').y < get('snapshot').y);
  assert.equal(get('changed').provenance.path, 'game/src/engine.mjs');
  assert.equal(get('broadcast').source, 'sequence-http');
  assert.equal(get('broadcast').target, 'sequence-http');
  assert.ok(get('changed').y < get('broadcast').y && get('broadcast').y < get('sse-host').y);
});

test('missing definitions omit affected shapes and never leave dangling UML relations', async t => {
  const f=await fixture(); t.after(f.cleanup);
  await f.put('game/src/engine.mjs','export class broken {');
  const m=buildModel(await scan(f.root));
  assert.equal(m.views.find(v=>v.id==='sequence').nodes.length,0);
  assert.ok(!m.nodes.some(n=>n.id==='class-room'||n.id==='component-arena'));
  const available=new Set(m.nodes.map(n=>n.id));
  assert.ok(m.edges.every(e=>available.has(e.source)&&available.has(e.target)));
  const r=await render(m); assert.match(r.svg.sequence,/No supported source/);
});

test('SVG and editable XML share UML labels, geometry, compartments, sockets, frames and multiplicities', async () => {
  const m=buildModel(await scan(root)), rendered=await render(m);
  for(const id of ids) {
    const v=m.views.find(v=>v.id===id), scene=umlScene(m,v);
    const check=spawnSync('python3',['-B',fileURLToPath(new URL('./uml-equivalence.py',import.meta.url))],{input:JSON.stringify({scene,xml:rendered.drawio[id],svg:rendered.svg[id]}),encoding:'utf8'});
    assert.equal(check.status,0,check.stderr); assert.match(check.stdout,/equivalent/);
    assert.match(rendered.svg[id],/aria-labelledby="uml-title uml-description"/);
  }
  assert.match(rendered.svg.component,/component-commands-socket/);
  assert.match(rendered.drawio.component,/component-commands-provided/);
  assert.match(rendered.drawio.sequence,/id="sequence-post"[^>]*source="sequence-host"[^>]*target="sequence-http"/);
  assert.match(rendered.drawio.sequence,/id="sequence-host-lifeline"[^>]*parent="sequence-host"/);
  assert.match(rendered.drawio.component,/id="component-commands-required-stem"[^>]*source="component-ui"[^>]*target="component-commands-required-port"/);
  assert.match(rendered.svg.sequence,/sequence-alt-divider/);
  assert.match(rendered.drawio.sequence,/sequence-activation-/);
  assert.match(rendered.drawio.class,/startArrow=diamond/);
  assert.match(rendered.svg.class,/class-room-compartment-operations/);
  assert.equal((rendered.drawio.all.match(/<diagram /g)||[]).length,6);
});


test('native validator: class and sequence are warning-free; component warnings are only intentional UML symbols', async t => {
  const f=await fixture(); t.after(f.cleanup);
  const m=buildModel(await scan(root)), rendered=await render(m);
  for(const id of ['overview','game','usage','component','sequence','class','all']) {
    await f.put(id+'.drawio',rendered.drawio[id]);
    const checked=spawnSync('python3',['-B',fileURLToPath(new URL('../vendor/drawio/validate.py',import.meta.url)),f.root+'/'+id+'.drawio','--json'],{encoding:'utf8'});
    assert.equal(checked.status,0,checked.stdout+checked.stderr);
    const report=JSON.parse(checked.stdout); assert.equal(report.errors,0);
    if(id!=='component'&&id!=='all') { assert.equal(report.warnings,0,id+': '+checked.stdout); continue; }
    const expected = [
      ...['commands','snapshots','rules'].map(x=>'W-POSITION:component-'+x+'-provided'),
      ...['ui','http','arena','policy','stats','presentation','world'].flatMap(x=>[1,2].map(n=>'W-OVERLAP:component-'+x+'-icon,component-'+x+'-tab'+n))
    ];
    assert.deepEqual(report.findings.map(f=>f.code+':'+f.subject).sort(),expected.sort());
  }
});


test('presentation notation follows parsed methods AND callback wiring in both checkout variants', async t => {
  const f=await fixture(); t.after(f.cleanup);
  const app=(await scan(f.root)).source.get('game/public/app.js');
  assert.ok(app);
  for (const [hasImpact, hooked] of [[false,false],[true,true],[true,false]]) {
    await f.put('game/public/battle-contract.js', 'export class BattleEvents { consume() {} reset() {} } export class BattlePresentation { consume() {} '+(hasImpact?'impact() {} ':'')+'complete() {} view() {} reset() {} get busy() {} }');
    await f.put('game/public/app.js', 'export class ArenaClient { request() {} mutate() {} accept() {} create() {} join() {} resume() {} listen() {} } export function paintState() {} export function present() {} const battleWorld={}; battleWorld.onPresent=event=>{'+(hooked?'presentation.impact(event.id);':'audio.present(event);')+'}; battleWorld.onComplete=event=>{presentation.complete(event.id);paintState();}; const ignored="presentation.impact(fake)";');
    const snapshot=await scan(f.root), m=buildModel(snapshot);
    assert.equal(snapshot.source.get('game/public/app.js').presentationCallbacks.impactOnPresent,hooked);
    assert.equal(snapshot.source.get('game/public/app.js').presentationCallbacks.completeOnComplete,true);
    const cls=m.nodes.find(n=>n.id==='class-presentation');
    assert.equal(cls.operations.join(' ').includes('impact()'),hasImpact);
    const message=m.edges.find(e=>e.id==='sequence-impact');
    assert.ok(message.label.includes(hooked?'presentation.impact':'presentation.complete'));
    const file=snapshot.source.get(message.provenance.path);
    assert.ok(file.symbols.some(symbol=>symbol.line===message.provenance.line));
    const rendered=await render(m);
    for (const format of ['svg','drawio']) assert.ok(rendered[format].sequence.includes(hooked?'presentation.impact':'presentation.complete'));
  }
});

test('unhooked callbacks and removed operations are not advertised as verified behavior', async t => {
  const f=await fixture(); t.after(f.cleanup);
  await f.put('game/public/battle-contract.js', 'export class BattleEvents { consume() {} reset() {} } export class BattlePresentation { consume() {} view() {} reset() {} get busy() {} }');
  const model=buildModel(await scan(f.root));
  assert.ok(!model.nodes.find(n=>n.id==='class-presentation').operations.join(' ').includes('complete()'));
  assert.ok(!model.edges.some(e=>e.id==='component-local-callback'||e.id==='sequence-impact'));
  const rendered=await render(model);
  assert.ok(!rendered.svg.class.includes('complete()'));
});

test('a retained completion callback cannot advertise its removed destination method', async t => {
  const f=await fixture(); t.after(f.cleanup);
  await f.put('game/public/app.js', 'export class ArenaClient { request() {} mutate() {} accept() {} create() {} join() {} resume() {} listen() {} } export function paintState() {} export function present() {} const battleWorld={}; battleWorld.onComplete=event=>{presentation.complete(event.id);paintState();};');
  await f.put('game/public/battle-contract.js', 'export class BattleEvents { consume() {} reset() {} } export class BattlePresentation { consume() {} view() {} reset() {} get busy() {} }');
  const snapshot=await scan(f.root), model=buildModel(snapshot);
  assert.equal(snapshot.source.get('game/public/app.js').presentationCallbacks.completeOnComplete,true,'callback remains in parsed app source');
  assert.ok(!model.nodes.find(n=>n.id==='class-presentation').operations.join(' ').includes('complete()'));
  assert.ok(!model.edges.some(e=>e.id==='component-local-callback'||e.id==='sequence-impact'),'all views omit the missing destination consistently');
  const rendered=await render(model);
  for(const format of ['svg','drawio'])for(const id of ['component','sequence','class'])assert.ok(!rendered[format][id].includes('complete()'),format+' '+id);
});

test('assembled interfaces share a centre and class multiplicities do not obscure their connectors', async () => {
  const model=buildModel(await scan(root));
  const component=umlScene(model,model.views.find(v=>v.id==='component'));
  for(const name of ['commands','snapshots','rules']) {
    const prefix='component-'+name;
    const ball=component.shapes.find(s=>s.id===prefix+'-provided');
    const socket=component.shapes.find(s=>s.id===prefix+'-required-port');
    assert.equal(ball.x+ball.width/2,socket.x+socket.width/2);
    assert.equal(ball.y+ball.height/2,socket.y+socket.height/2);
  }
  const scene=umlScene(model,model.views.find(v=>v.id==='class'));
  assert.equal(scene.shapes.find(s=>s.id==='class-arena-name').text,'Arena');
  assert.equal(scene.shapes.find(s=>s.id==='class-room-name').text,'«record» Room');
  const relation=scene.shapes.find(s=>s.id==='class-presentation-events');
  const multiplicity=scene.shapes.find(s=>s.id==='class-presentation-events-to');
  assert.ok(multiplicity.y > Math.max(...relation.points.map(p=>p[1])), 'diagonal composition label sits below, not on its line');
  for(const shape of scene.shapes.filter(s=>s.type!=='line')) {
    assert.ok(shape.x>=0 && shape.y>=0 && shape.x+shape.width<=scene.width && shape.y+shape.height<=scene.height,shape.id);
  }
});

test('Graphviz editable edges retain boundary ports and sub-grid layout precision', async () => {
  const rendered=await render(buildModel(await scan(root)));
  for (const id of ['overview','game','usage']) {
    const xml=rendered.drawio[id];
    const edges=[...xml.matchAll(/<mxCell[^>]*edge="1"[^>]*>/g)].map(m=>m[0]);
    assert.ok(edges.length,id);
    for(const edge of edges) for(const attribute of ['exitX=','exitY=','entryX=','entryY=','exitPerimeter=0;','entryPerimeter=0;']) assert.ok(edge.includes(attribute),id+': '+attribute);
    assert.match(xml, /<mxGeometry x="[0-9]+[.][0-9]+"/,id+' retains unsnapped Graphviz geometry');
  }
});


test('sequence self-call loops end before the following message label begins', async () => {
  const model=buildModel(await scan(root)), view=model.views.find(v=>v.id==='sequence');
  const scene=umlScene(model,view), messages=model.edges.filter(e=>view.edges.includes(e.id));
  for(let i=0;i<messages.length-1;i++) {
    const current=messages[i], next=messages[i+1];
    if(current.source!==current.target) continue;
    const loop=scene.shapes.find(s=>s.id===current.id);
    const labels=scene.shapes.filter(s=>s.id.startsWith(next.id+'-label-'));
    assert.ok(labels.length);
    assert.ok(Math.max(...loop.points.map(p=>p[1])) < Math.min(...labels.map(s=>s.y)), current.id+' / '+next.id);
  }
  assert.ok(view.uml.lifelineEnd>messages.at(-1).y+25);
  assert.ok(view.uml.noteY>view.uml.lifelineEnd);
});
