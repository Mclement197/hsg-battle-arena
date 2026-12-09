// Authored UML interpretations, guarded by current parsed source definitions.
// Records below are JavaScript object shapes, not invented implementation classes.
const ENGINE = 'game/src/engine.mjs', HTTP = 'game/src/server.mjs', APP = 'game/public/app.js';
const CONTRACT = 'game/public/battle-contract.js', WORLD = 'game/public/battle-world.js';
const POLICY = 'game/src/bot-policy.mjs', STATS = 'game/public/fighter-data.js';
export const UML_VIEW_IDS = Object.freeze(['component', 'sequence', 'class']);
export const GAME_MODES = Object.freeze([
  { id: 'friend', label: 'Friend 1v1', detail: 'Host A /play; one guest B /vote. Accepted moves close the turn; next tick/request resolves.' },
  { id: 'bot', label: 'Bot 1v1', detail: 'Host A /play; internal B acts after 1 s. Easy / normal / hard policy; external joins rejected.' },
  { id: 'groups', label: 'Group voting', detail: 'Non-playing presenter; balanced teams replace votes until 15 s cutoff. Legacy online is the same voting mode.' }
]);
export function addGameUml(snapshot, model) {
  const evidence = (path, symbol) => {
    const file = snapshot.source.get(path);
    const found = file && !file.parseError && file.symbols.find(s => s.name === symbol || s.qualifiedName === symbol);
    return found ? { path, line: found.line } : null;
  };
  const hasImpact = Boolean(evidence(CONTRACT, 'BattlePresentation.impact'));
  const impactOnPresent = hasImpact && snapshot.source.get(APP)?.presentationCallbacks?.impactOnPresent === true;
  const completionHook = Boolean(evidence(CONTRACT, 'BattlePresentation.complete')) && snapshot.source.get(APP)?.presentationCallbacks?.completeOnComplete === true;
  function view(id, name, summary, points) {
    const v = { id, name, type: id, summary, nodes: [], edges: [], modes: GAME_MODES, explanation: points.map(([title, text]) => ({ title, text })), uml: {} };
    model.views.push(v); return v;
  }
  function node(v, id, label, path, symbol, description, extra = {}) {
    const provenance = evidence(path, symbol);
    if (!provenance) return null;
    const n = { id: v.id + '-' + id, label, kind: v.type, width: 230, height: 90, provenance,
      properties: { evidence: 'inferred', description, view: v.id }, ...extra };
    model.nodes.push(n); v.nodes.push(n.id); return n;
  }
  function edge(v, id, from, to, label, path, symbol, extra = {}) {
    const provenance = evidence(path, symbol);
    if (!from || !to || !provenance) return null;
    const e = { id: v.id + '-' + id, source: from.id, target: to.id, label, kind: 'dependency', provenance,
      properties: { evidence: 'inferred' }, ...extra };
    model.edges.push(e); v.edges.push(e.id); return e;
  }
  const c = view('component', 'UML component diagram', 'Runtime responsibilities and provided/required interfaces. Three modes share one authoritative Node engine; this is source architecture, not live health.', [
    ['What it shows', 'Browser presentation, HTTP/SSE transport, Arena rules and shared data; Friend 1v1, Bot 1v1 and group voting use the same server.'],
    ['Lecture concept', 'Components separate responsibilities. Circles are provided interfaces, semicircle sockets are required interfaces; dashed arrows are dependencies, not inheritance.'],
    ['Why it matters', 'The browser submits intent, never HP or winners. Bot policy stays server-side and rendering cannot authorize a move.'],
    ['Source evidence', 'ArenaClient.request/listen → createGameServer → Arena; Arena imports fighterStats and chooseBotMove. Each item below links to a current parsed definition.'],
    ['Trade-off', 'HTTP commands plus full-state SSE are simple and reconnectable; one in-memory owner loses rooms on restart and cannot be independently replicated.']
  ]);
  const ui = node(c, 'ui', 'Browser UI + ArenaClient', APP, 'ArenaClient', 'Commands and authenticated Fetch SSE; role-specific phone/host views.');
  const transport = node(c, 'http', 'HTTP/SSE transport', HTTP, 'createGameServer', 'Origin/body/capability validation, JSON commands, 100 ms tick and coalesced SSE snapshots.');
  const arena = node(c, 'arena', 'Arena rules + room memory', ENGINE, 'Arena', 'Owns room state and validates actions; lobby → countdown (7157 ms) → running → finished.');
  const policy = node(c, 'policy', 'Bot policy', POLICY, 'chooseBotMove', 'Easy/normal/hard strategy, default normal; legal moves and public combat state enter the policy, never private votes. Full-HP healing is excluded.');
  const stats = node(c, 'stats', 'Shared fighter profiles', STATS, 'fighterStats', 'fighterStats(characterId) supplies real combat units to the engine and browser.');
  const presentation = node(c, 'presentation', 'BattlePresentation / Events', CONTRACT, 'BattlePresentation', 'Deduplicates results; stages visible HP without changing authoritative state.');
  const world = node(c, 'world', 'BattleWorld + local assets', WORLD, 'BattleWorld', 'Three.js with local character/arena assets; app audio follows presentation callbacks. onPresent/onComplete affect only the local view.');
  const interfaces = [];
  function provided(id, provider, consumer, label, path, symbol, x, y) {
    const link = edge(c, id, consumer, provider, label, path, symbol, { kind: 'interface', notation: 'provided-required' });
    if (link) interfaces.push({ edge: link.id, provider: provider.id, consumer: consumer.id, label, x, y });
  }
  provided('commands', transport, ui, 'JSON commands · bearer', APP, 'request', 300, 135);
  provided('snapshots', transport, ui, 'Full-state SSE · Fetch', APP, 'listen', 300, 205);
  provided('rules', arena, transport, 'Arena methods / snapshot()', HTTP, 'createGameServer', 730, 165);
  edge(c, 'bot-use', arena, policy, 'chooseBotMove() · Bot B only', ENGINE, 'advance');
  edge(c, 'stats-use', arena, stats, 'fighterStats()', ENGINE, 'advance');
  edge(c, 'policy-stats', policy, stats, 'fighterStats() · tactical policy', POLICY, 'chooseBotMove');
  edge(c, 'roster-use', ui, stats, 'roster stats', APP, 'present');
  edge(c, 'present-use', ui, presentation, 'consume() / view()', APP, 'paintState');
  edge(c, 'world-use', ui, world, 'sync(state)', APP, 'paintState');
  if (impactOnPresent || completionHook) edge(c, 'local-callback', world, presentation, impactOnPresent ? 'via app: onPresent → impact()' : 'via app: onComplete → complete()', APP, 'paintState');
  c.uml = { interfaces, positions: {
    [ui?.id]: [35,115], [transport?.id]: [420,115], [arena?.id]: [850,115],
    [presentation?.id]: [35,390], [world?.id]: [420,390], [policy?.id]: [850,390], [stats?.id]: [850,625]
  }, width: 1150, height: 880 };

  const s = view('sequence', 'UML sequence diagram', 'One real Friend 1v1 host-A attack. Preconditions: configured running room, active A turn, both authenticated SSE clients connected.', [
    ['What it shows', 'A host click submits /play; validation accepts or rejects it. The authoritative tick/request resolves the attack and SSE updates both browsers. Guest B instead submits /vote.'],
    ['Lecture concept', 'Time runs downward, not to scale. Lifelines, activation bars, solid calls, dashed returns and an alt fragment distinguish acceptance, rejection and later resolution. The server schedules broadcast, not Arena.'],
    ['Why it matters', 'An accepted command is not an optimistic HP change: vote() closes the deadline; advance() alone computes damage and the next turn/winner.'],
    ['Source evidence', 'app.js: solo-move handler/mutate/request/listen; server.mjs: body/getRoom/dispatch/sweep/broadcast/sendState; engine.mjs: play/vote/advance/snapshot. Exact definition links follow.'],
    ['Trade-off', 'Selected gameplay path, not every transport/rate-limit failure. HTTP acknowledgement may precede resolution; SSE can skip revisions. Network arrival order is not guaranteed; accept() rejects older revisions and rendering never pauses the server clock.']
  ]);
  const required = [[APP,'ArenaClient'],[HTTP,'createGameServer'],[ENGINE,'play'],[ENGINE,'vote'],[ENGINE,'advance'],[ENGINE,'snapshot'],[CONTRACT,'BattlePresentation'],[WORLD,'BattleWorld']];
  if (required.every(([p,n]) => evidence(p,n))) {
    const host = node(s,'host','Host A browser',APP,'ArenaClient','Click, ArenaClient and local rendering.');
    const http = node(s,'http','HTTP/SSE server',HTTP,'createGameServer','Authoritative boundary and timer owner.');
    const engine = node(s,'arena','Arena + room',ENGINE,'Arena','Room/turn/HP state owner.');
    const guest = node(s,'guest','Guest B browser',APP,'ArenaClient','Independent authenticated stream; same result on its own presentation clock.');
    const messages = [];
    function message(id, from, to, label, y, path, symbol, kind = 'call') {
      const e = edge(s,id,from,to,label,path,symbol,{kind, y}); if(e) messages.push(e.id);
    }
    message('click',host,host,'Click attack → mutate(play, {turnId, move:attack})',135,APP,'mutate');
    message('post',host,http,'POST /game/api/rooms/{id}/play · bearer JSON',215,APP,'request');
    message('validate',http,engine,'After body parsing: getRoom/advance; authenticate; play → vote',255,HTTP,'getRoom');
    message('reject',engine,http,'[invalid] fields / role / phase / turn / team / cooldown error',375,ENGINE,'vote','return');
    message('http-error',http,host,'400 / 401 / 403 / 409 JSON error; no new attack applied',425,HTTP,'createGameServer','return');
    message('accept',engine,engine,'[valid] votes.set(playerId,attack); deadline = now; revision++',510,ENGINE,'vote');
    message('snapshot-call',http,engine,'snapshot(room, viewer)',585,ENGINE,'snapshot');
    message('snapshot',engine,http,'Accepted state; HP not yet resolved',640,ENGINE,'snapshot','return');
    message('ack',http,host,'HTTP 200 {state} → accept(); HP may still be unchanged',705,APP,'mutate','return');
    message('tick',http,engine,'Later 100 ms sweep (or next room request) → advance(room)',815,HTTP,'sweep');
    message('damage',engine,engine,'fighterStats → damage; B.hp -= damage; lastResult/recentResults',905,ENGINE,'advance');
    message('next',engine,engine,'Open B turn OR finished/winner A if B.hp == 0; revision++',995,ENGINE,'advance');
    message('changed',engine,http,'advance() returns true (room changed)',1080,ENGINE,'advance','return');
    message('broadcast',http,http,'sweep/getRoom → broadcast(room); coalesce 100 ms',1160,HTTP,'broadcast');
    message('sse-host',http,host,'event: state · viewer snapshot → parseFrames → accept',1240,HTTP,'sendState','async');
    message('sse-guest',http,guest,'event: state · guest snapshot (no guaranteed arrival order)',1300,HTTP,'sendState','async');
    message('render',host,host,'onState → presentation.consume → paintState / BattleWorld.sync',1380,APP,'paintState');
    if (impactOnPresent || completionHook) message('impact',host,host,impactOnPresent ? 'onPresent → presentation.impact → health()' : 'onComplete → presentation.complete → paintState / visible HP',1460,CONTRACT,impactOnPresent ? 'BattlePresentation.impact' : 'BattlePresentation.complete');
    s.uml = { width: 1220, height: 1650, lifelineEnd:1530, noteY:1560, lifelines: [host.id,http.id,engine.id,guest.id], messages,
      fragments: [{ id:'sequence-alt', label:'alt', guard:'[invalid action]', x:25,y:315,width:1170,height:1210, divider:465, secondGuard:'[valid action]' }],
      activations: [{ lifeline:host.id,y:125,height:635 },{lifeline:http.id,y:190,height:540},{lifeline:engine.id,y:250,height:415},{lifeline:http.id,y:805,height:530},{lifeline:engine.id,y:810,height:280},{lifeline:host.id,y:1360,height:150}],
      note: 'HTTP acknowledgement may precede resolution; no assumed HTTP/SSE network arrival order. accept() rejects older revisions. Initial snapshots baseline history, not replay. Command-time broadcast scheduling is elided.' };
  }

  const k = view('class', 'UML class / object model', 'Actual JavaScript classes plus explicitly conceptual «record» shapes, with selected fields and operations. Ownership and multiplicities describe memory, not a new object-oriented redesign.', [
    ['What it shows', 'Arena owns rooms; each room owns two TeamState records, players, one optional turn and bounded results. Client presentation classes own separate, never shared, BattleEvents instances.'],
    ['Lecture concept', 'Compartments separate names, fields and operations. Filled diamonds mean ownership; labelled endpoints give multiplicity. «record» boxes are conceptual JS object shapes, without invented methods or inheritance.'],
    ['Why it matters', 'Credentials reference existing Player records, team is an A/B field, and Friend hostPlayer aliases a seat. A browser snapshot is a projection, not the authoritative Room object.'],
    ['Source evidence', 'engine.mjs: Arena/create/join/openTurn/start/advance/snapshot; app.js: ArenaClient; battle-contract.js: BattlePresentation and BattleEvents; battle-world.js: BattleWorld.'],
    ['Trade-off', 'Plain records and Maps keep the implementation small. Snapshot-derived stats/counts are not stored TeamState fields; roles/modes are values, not subclasses.']
  ]);
  function box(id,label,path,symbol,stereotype,attributes,operations,x,y,w=290) {
    const operationRows = Math.max(operations.length, 1);
    // A surviving class must not keep advertising operations deleted from it.
    operations = operations.map(row => row.split('; ').filter(op => evidence(path,label+'.'+op.replace(/^get /,'').replace('()',''))).join('; ')).filter(Boolean);
    return node(k,id,label,path,symbol,(stereotype === 'record' ? 'Conceptual record shape; no implementation class or methods. ' : 'Actual JavaScript class. ') + 'Fields: ' + attributes.join('; ') + (operations.length ? '. Operations: ' + operations.join('; ') : ''),
      {stereotype,attributes,operations,x,y,width:w,height:52+attributes.length*21+operationRows*21});
  }
  const a=box('arena','Arena',ENGINE,'Arena','class',['rooms: Map<roomId, Room>','now, pick: injected functions','maxRooms=50; maxPlayers=200'],['create(); enableFriend(); enableBot()','join(); authenticate(); configure()','start(); reset(); play(); vote()','advance(); snapshot()'],30,35);
  const room=box('room','Room',ENGINE,'create','record',['id; mode; arenaId; revision','phase; match; winner','players; credentials; hostPlayer?','teams; turn?; prebattle?','lastResult?; recentResults[0..8]','streams; mutationRates','recentReactions; reactionTimes'],[],435,35,330);
  const team=box('team','TeamState',ENGINE,'teamState','record',['hp; shield; ownTurn','specialReadyOwnTurn; characterId?'],[],925,35);
  const player=box('player','Player',ENGINE,'join','record',['id; nickname; team: A | B','connections: number'],[],925,260);
  const turn=box('turn','Turn',ENGINE,'openTurn','record',['id; number; team; startedAt; deadline','votes: Map<playerId, MoveId>'],[],435,430,330);
  const result=box('result','ResolvedResult',ENGINE,'advance','record',['turnId; number; team; move','damage; healed; resolvedAt','voteCounts; totalVotes; tiedMoves','actorCharacterId; targetTeam; targetHp'],[],925,500);
  const prebattle=box('prebattle','Prebattle',ENGINE,'start','record',['startedAt; readyAt; deadline'],[],30,430);
  const client=box('client','ArenaClient',APP,'ArenaClient','class',['room; role; token; state','controller; clock; generation'],['request(); mutate(); accept()','create(); join(); resume(); listen()'],30,730);
  const pres=box('presentation','BattlePresentation',CONTRACT,'BattlePresentation','class',['events: BattleEvents','scope; pending; hp; result'],[hasImpact ? 'consume(); impact(); complete()' : 'consume(); complete()','view(); reset(); get busy()'],435,730,330);
  const events=box('events','BattleEvents',CONTRACT,'BattleEvents','class',['scope; number; pending'],['consume(); reset()'],925,815);
  const bw=box('world','BattleWorld',WORLD,'BattleWorld','class',['events: BattleEvents; state','fighters; active; generation'],['sync(); load(); disconnect()'],435,1080,330);
  function relation(id,from,to,label,fromMultiplicity,toMultiplicity,kind='composition') {
    edge(k,['turn','prebattle'].includes(id) ? id + '-relation' : id,from,to,label,ENGINE,id === 'rooms' ? 'create' : id === 'prebattle' ? 'start' : id === 'history' ? 'advance' : id === 'turn' ? 'openTurn' : id === 'players' || id === 'credentials' ? 'join' : 'create',{kind,fromMultiplicity,toMultiplicity});
  }
  relation('rooms',a,room,'rooms','1','0..50');
  relation('teams',room,team,'teams A / B','1','2');
  relation('players',room,player,'players','1','0..200');
  relation('turn',room,turn,'active turn','1','0..1');
  relation('history',room,result,'recentResults','1','0..8');
  relation('prebattle',room,prebattle,'countdown','1','0..1');
  relation('credentials',room,player,'credentials / hostPlayer alias','1','0..*','association');
  edge(k,'presentation-events',pres,events,'events',CONTRACT,'BattlePresentation.reset',{kind:'composition',fromMultiplicity:'0..1',toMultiplicity:'1'});
  edge(k,'world-events',bw,events,'separate events instance',WORLD,'BattleWorld',{kind:'composition',fromMultiplicity:'0..1',toMultiplicity:'1'});
  edge(k,'client-view',client,pres,'onState → consume()',APP,'ArenaClient.accept');
  k.uml = {width:1280,height:1360, ownershipConstraint: 'Each BattleEvents instance has exactly one owner: BattlePresentation OR BattleWorld, never both.'};
}
