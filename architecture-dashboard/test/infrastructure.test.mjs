import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { nodes, edges } from '../public/infrastructure-data.js';
import * as topology from '../public/infrastructure-data.js';
import * as THREE from '../public/vendor/three.module.js';
const html = await readFile(new URL('../public/infrastructure.html', import.meta.url), 'utf8');
const css = await readFile(new URL('../public/infrastructure.css', import.meta.url), 'utf8');
const js = await readFile(new URL('../public/infrastructure.js', import.meta.url), 'utf8');
test('real 3D explorer and complete accessible equivalent replace static diagram', async () => {
  assert.ok(html.includes('src="{{BASE_PATH}}/infrastructure.js"'));
  assert.match(html, /id="scene" role="img"/);
  assert.match(html, /id="node-list"/);
  assert.match(html, /id="node-search"/);
  assert.match(html, /id="scene-fallback"/);
  assert.doesNotMatch(html, /class="topology"|class="hero-object"/);
  assert.match(js, /new THREE.WebGLRenderer/);
  assert.match(js, /new OrbitControls/);
  assert.match(js, /raycaster.intersectObjects/);
  assert.match(js, /bindCanvasInteractions/);
  assert.match(await readFile(new URL('../public/infrastructure-interactions.js', import.meta.url), 'utf8'), /Math[.]hypot/);
  assert.match(js, /ResizeObserver/);
  assert.match(await readFile(new URL('../public/infrastructure-interactions.js', import.meta.url), 'utf8'), /webglcontextlost/);
  assert.match(js, /requestAnimationFrame/);
  assert.match(css, /touch-action:none/);
  assert.match(css, /max-width:600px/);
});
test('verified nodes, edges and public-only destinations are coherent',()=>{
  assert.equal(nodes.length,12);
  assert.equal(new Set(nodes.map(n=>n.id)).size,nodes.length);
  for (const [a,b,type] of edges){assert.ok(nodes.some(n=>n.id===a));assert.ok(nodes.some(n=>n.id===b));assert.ok(['traffic','change','optional'].includes(type));}
  assert.deepEqual(edges.slice(0,2).map(e=>e.slice(0,2)),[['browser','cloudflare'],['cloudflare','connector']]);
  assert.deepEqual(edges.filter(e=>e[0]==='connector'&&e[2]==='traffic').map(e=>e[1]),['hub','game','usage','graphs']);
  assert.match(nodes.find(n=>n.id==='connector').description,/runs on the physical laptop/);
  assert.match(nodes.find(n=>n.id==='github').description,/does not by itself deploy/);
  assert.deepEqual(nodes.filter(n=>n.url).map(n=>n.url),['/','/','/game/','/usage','/graphs/','https://github.com/Mclement197/hsg-battle-arena']);
  assert.doesNotMatch(JSON.stringify(nodes),/localhost|127[.]0|\/home\/|token[=:]|password[=:]/i);
});
test('snapshot and non-deployment boundaries remain explicit',()=>{
  assert.match(html,/Public-app architecture · reviewed 7 December 2026 · Not a live health monitor/);
  assert.match(html,/OpenClaw runs on this laptop too; its admin routes and internal reporting connections are not drawn/);
  assert.match(nodes.find(n=>n.id==='hub').description,/serves the project hub and the security dashboard/);
  assert.doesNotMatch(nodes.find(n=>n.id==='usage').description,/also serves the public security/);
  assert.match(nodes.find(n=>n.id==='release').description,/No automated push-to-live path or deployment dashboard was verified/);
  assert.match(nodes.find(n=>n.id==='laptop').description,/One Linux laptop/);
  assert.doesNotMatch(html,/class="section"|class="inspector"/);
  assert.match(html,/id="node-bubble"[^>]* hidden/);
  assert.match(html,/<details class="node-picker">/);
});

test('twelve differentiated sculptures, transparent clickable names, on-demand details',()=>{
  for(const node of nodes.filter(n=>!['browser','connector','hub','usage','graphs','verify'].includes(n.id)))assert.match(js,new RegExp('\\b'+node.id+'\\(g\\)\\{'),node.id+' design');
  assert.match(js,/modelDesigns\[node.id\]\(g\)/);
  assert.match(css,/\.scene-label\{[^}]*background:rgba\(3,25,16,\.2\)/);
  assert.match(js,/label.addEventListener\('click',e=>\{e.stopPropagation\(\);toggle\(node.id,label\)/);
  assert.match(js,/function positionBubble\(items\)/);
  assert.match(js,/bubbleCoordinates\(host,box,bubble.offsetWidth,bubble.offsetHeight/);
  assert.match(js,/if\(e.key==='Escape'\)/);
  assert.match(js,/if\(selected===id\)closeBubble\(true\);else select\(id,source\)/);
  for(const node of nodes)assert.ok(node.description.length>30,node.id+' setup description');
  assert.doesNotMatch(html,/When someone opens the site|What lives where|How a change reaches visitors|A few useful words/);
});


test('physical host explicitly relates to every local software component, not visitor routing',()=>{
 assert.deepEqual(topology.hostingEdges,[['laptop','connector','hosting'],['laptop','hub','hosting'],['laptop','game','hosting'],['laptop','usage','hosting'],['laptop','graphs','hosting']]);
 assert.ok(!edges.some(([from,to,type])=>type==='traffic'&&(from==='laptop'||to==='laptop')),'host is not an extra request hop');
 for(const portrait of [false,true])for(const [from,to] of topology.hostingEdges){
  const route=topology.hostingRoutePoints(from,to,portrait);
  const position=id=>portrait?topology.portraitPositions[id]:nodes.find(n=>n.id===id).position;
  const point=id=>[position(id)[0],.16,position(id)[2]];
  assert.deepEqual(route[0],point(from));assert.deepEqual(route.at(-1),point(to));
  assert.ok(route.every(p=>p.length===3&&p.every(Number.isFinite)));
 }
});
test('hosting links are visible dotted relations without traffic arrowheads',()=>{
 const objects=new Map(nodes.map(n=>[n.id,{position:new THREE.Vector3(...n.position)}])),scene=new THREE.Scene(),lines=[];
 const code=js.slice(js.indexOf('function makeEdge('),js.indexOf('function requestDraw('));
 const makeEdge=new Function('THREE','objects','scene','lines',code+';return makeEdge;')(THREE,objects,scene,lines);
 makeEdge(['laptop','hub','hosting']);makeEdge(['connector','hub','traffic']);
 assert.equal(lines[0].type,'hosting');assert.equal(lines[0].arrow,null);
 assert.equal(lines[0].mesh.material.isLineDashedMaterial,true);
 assert.ok(lines[0].mesh.material.opacity>=.6,'hosting must be visible without selection');
 assert.ok(lines[1].arrow);assert.notEqual(lines[1].mesh.material.isLineDashedMaterial,true);
 assert.match(html,/Runs on this laptop/);
 assert.match(html,/White dotted links/);
});
