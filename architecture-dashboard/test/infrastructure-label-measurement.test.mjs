import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from '../public/vendor/three.module.js';
import {OrbitControls} from '../public/vendor/OrbitControls.js';
import {nodes,edges,portraitPositions,hostedIds,routePoints,hostingEdges,hostingRoutePoints} from '../public/infrastructure-data.js';
import {packLabels} from '../public/label-layout.js';
import {bindCanvasInteractions,bubbleCoordinates} from '../public/infrastructure-interactions.js';
const source=await readFile(new URL('../public/infrastructure.js',import.meta.url),'utf8');
const css=await readFile(new URL('../public/infrastructure.css',import.meta.url),'utf8');
const stableWidth=/\.scene-label\{[^}]*width:max-content/.test(css);
const widths=[76,52,76,51,58,63,54,71,49,71,56,58];
// Production init3d/draw and vendored OrbitControls; only WebGL output and DOM/font sizes are synthetic.
// This is geometric/runtime evidence, NOT a browser screenshot or actual font measurement.
function harness(width,height){
 let fontScale=1,drift=false,queued=null,items,packed,observer;
 const document=new EventTarget(),map=new Map(),host={left:123,top:257,width,height};
 document.fonts=new EventTarget();
 class Element extends EventTarget{
  constructor(tag='div'){super();Object.assign(this,{tag,children:[],isConnected:true,hidden:false,attributes:{},style:new Proxy({},{set:(target,key,value)=>{if(key==='left')this.moved=true;target[key]=value;return true;}}),classList:{add(){}}});}
  append(...children){for(const child of children){child.parent=this;this.children.push(child);}}
  prepend(child){child.parent=this;this.children.unshift(child);}
  replaceChildren(){for(const child of this.children)child.isConnected=false;this.children=[];}
  setAttribute(k,v){this.attributes[k]=v;}
  removeAttribute(k){delete this.attributes[k];}
  toggleAttribute(k,v){if(v)this.attributes[k]='';else delete this.attributes[k];}
  focus(){document.activeElement=this;}
  contains(other){for(let c=other;c;c=c.parent)if(c===this)return true;return false;}
  closest(selector){if(selector==='[hidden], details:not([open])'){for(let c=this;c;c=c.parent)if(c.hidden||c.tag==='details'&&!c.open)return c;}return null;}
  getRootNode(){return document;}
  get ownerDocument(){return document;}
  get clientWidth(){return width;}get clientHeight(){return height;}
  querySelector(selector){return document.querySelector(selector);}
  remove(){this.isConnected=false;}
  click(){this.dispatchEvent(new Event('click'));}
  get offsetLeft(){return parseFloat(this.style.left)||0;}get offsetTop(){return parseFloat(this.style.top)||0;}
  get offsetWidth(){return width<600?290:320;}get offsetHeight(){return width<600?310:380;}
  getBoundingClientRect(){
   if(this===map.get('#scene'))return host;
   if(this===map.get('.zone-caption'))return {left:host.left+12,top:host.top+12,width:width<600?185:240,height:30};
   if(this===map.get('#scene-help'))return {left:host.left+12,top:host.top+height-38,width:width<600?240:360,height:30};
   const i=nodes.findIndex(n=>n.name===this.textContent);
   let w=width<600?Math.min(95,Math.max(44,Math.ceil(widths[i]*1.15+8))):Math.max(44,Math.ceil(widths[i]*1.27+14));
   w=Math.max(44,w*fontScale);
   // Independent reviewer's CSS shrink-to-fit counterexample: old right-edge width can be 58px.
   if(width<600 && i===2 && !stableWidth)w=Math.min(w,Math.max(52,width-(parseFloat(this.style.left)||0)));
   if(drift && i===2 && this.moved)w+=160;
   return {left:host.left+(parseFloat(this.style.left)||0)-w/2,top:host.top+(parseFloat(this.style.top)||0)-22,width:w,height:44};
  }
 }
 document.createElement=tag=>new Element(tag);document.createElementNS=(_,tag)=>new Element(tag);document.createTextNode=text=>Object.assign(new Element('text'),{textContent:text});
 document.querySelector=s=>{if(!map.has(s))map.set(s,new Element());return map.get(s);};
 const details=new Element('details'),summary=new Element('summary');details.append(summary);map.set('.node-picker summary',summary);details.append(document.querySelector('#node-list'));
 const bubble=document.querySelector('#node-bubble');bubble.hidden=true;bubble.append(document.querySelector('#node-title'),document.querySelector('#bubble-close'),document.querySelector('#connections'));
 const pack=(...args)=>{items=args[0];packed=packLabels(...args);return packed;};
 class WebGLRenderer{
  constructor(){this.domElement=new Element('canvas');}
  setPixelRatio(){}setClearColor(){}setSize(){}dispose(){}
  render(scene,camera){scene.updateMatrixWorld();camera.updateMatrixWorld();}
 }
 class ResizeObserver{constructor(callback){observer=this;this.callback=callback;}observe(){}disconnect(){}}
 const body=source.replace(/if\(rebuiltIds.has\(node.id\)\)g.add[^;]+;/, 'if(rebuiltIds.has(node.id))box(g,1.55,.6,1.4,0,.4,0,0x83c6bf);').split('\n').filter(l=>!l.startsWith('import ')).join('\n').replace(/populate\(\);[\s\S]*?\.catch\(fallback\);/,'populate();init3d();');
 const api=new Function('nodes','edges','portraitPositions','hostedIds','routePoints','hostingEdges','hostingRoutePoints','document','THREE','OrbitControls','bindCanvasInteractions','packLabels','bubbleCoordinates','requestAnimationFrame','ResizeObserver','window','getComputedStyle',body+'\nreturn {draw,select,closeBubble,objects,buttons,camera,controls,zone,zoneBorder,setOverviewFrustum,arrangeScene,overviewTarget};')(nodes,edges,portraitPositions,hostedIds,routePoints,hostingEdges,hostingRoutePoints,document,{...THREE,WebGLRenderer},OrbitControls,bindCanvasInteractions,pack,bubbleCoordinates,callback=>{queued=callback;return 1;},ResizeObserver,{devicePixelRatio:1},()=>({position:width<=600?'static':'absolute'}));
 assert.ok(api.controls instanceof OrbitControls,'production init3d must construct real vendored controls');
 observer.callback();
 return {api,document,bubble,host,get packed(){return packed;},get items(){return items;},
  resize(w,h){width=w;height=h;host.width=w;host.height=h;observer.callback();},
  font(scale){fontScale=scale;document.fonts.dispatchEvent(new Event('loadingdone'));},
  get queued(){return queued;},flush(){const callback=queued;queued=null;callback();},drift(){drift=true;for(const g of api.objects.values())g.userData.label.moved=false;}};
}
function reset(h){h.document.querySelector('#reset-view').click();h.api.draw();}
function boxes(h){return [...h.api.objects].filter(([,g])=>!g.userData.label.hidden).map(([id,g])=>{const r=g.userData.label.getBoundingClientRect();return {id,x:r.left-h.host.left,y:r.top-h.host.top,w:r.width,h:r.height};});}
function overlaps(a,b){return a.x<b.x+b.w && a.x+a.w>b.x && a.y<b.y+b.h && a.y+a.h>b.y;}
function assertActual(h){
 const actual=boxes(h);
 for(const a of actual){
  assert.ok(a.x>=5 && a.y>=5 && a.x+a.w<=h.host.width-5 && a.y+a.h<=h.host.height-5,a.id+' actual viewport bounds');
  for(const b of actual)if(a!==b)assert.ok(!overlaps(a,b),a.id+' overlaps '+b.id+' after placement');
  for(const item of h.items.filter(i=>i.inView))assert.ok(!overlaps(a,item.icon),a.id+' occludes '+item.id);
  for(const selector of ['.zone-caption','#scene-help']){const r=h.document.querySelector(selector).getBoundingClientRect();assert.ok(!overlaps(a,{x:r.left-h.host.left,y:r.top-h.host.top,w:r.width,h:r.height}),a.id+' occludes '+selector);}
  if(!h.bubble.hidden&&h.host.width>600)assert.ok(!overlaps(a,{x:h.bubble.offsetLeft,y:h.bubble.offsetTop,w:h.bubble.offsetWidth,h:h.bubble.offsetHeight}),a.id+' occludes bubble');
 }
 return actual;
}
test('responsive overview projects icons and places visible labels',()=>{
 for(const [w,h] of [[1300,630],[320,590],[350,590]]){const view=harness(w,h);view.api.draw();const visible=assertActual(view);console.log('actual production controls labels',w,h,visible.length);assert.equal(visible.length,12,`${w}×${h} default labels visible`);}
});
test('actual draw rectangles stay collision-free after right-edge label moves left',()=>{
 const h=harness(322,590);h.api.draw();h.api.draw();
 h.api.camera.position.set(0,38,8);h.api.controls.update();h.api.draw();
 assertActual(h);
 assert.equal(stableWidth,true,'CSS must make intrinsic width independent of left before measurement');
 const laptop=boxes(h).find(b=>b.id==='laptop');
 assert.ok(laptop,'stable sizing should retain the laptop, not merely suppress the old bug');
 assert.equal(h.items.find(i=>i.id==='laptop').w,laptop.w,'measured and post-placement widths match');
 assert.deepEqual(laptop,{id:'laptop',...h.packed.get('laptop')});
 console.log('real draw synthetic CSS-dependent dimensions: laptop',h.packed.get('laptop'),'actual',boxes(h).find(b=>b.id==='laptop'));
});
test('actual draw rectangles remain safe through repeated pan, zoom, resize and font load',()=>{
 const h=harness(322,590);
 for(const [w,height] of [[322,420],[1200,680],[360,420],[322,420]]){
  h.resize(w,height);
  for(const position of [[25,25,34],[-25,25,20],[7,13,14],[16,17,21]]){
   h.api.camera.position.set(...position);h.api.controls.update();h.api.draw();assertActual(h);
   h.font(1.12);assert.ok(h.queued,'font loading must invalidate measured labels');h.flush();assertActual(h);
   h.font(1);h.flush();assertActual(h);
   h.api.buttons.get('game').click();h.api.draw();assertActual(h);h.api.closeBubble();
  }
 }
 assert.equal(h.api.buttons.size,12,'all components remain accessible');
});
test('docked mobile detail panel does not evict any default map labels',()=>{
 for(const width of [320,390]){const h=harness(width,610);h.api.draw();h.api.buttons.get('connector').click();h.api.draw();assert.equal(assertActual(h).length,12,'all labels remain available beside docked details');}
});
test('unexpected post-placement growth is suppressed with safe focus and leader state',()=>{
 const h=harness(322,590);h.api.draw();
 h.api.camera.position.set(0,38,8);h.api.controls.update();h.api.draw();
 const label=h.api.objects.get('laptop').userData.label;assert.equal(label.hidden,false);label.focus();
 h.drift();h.api.draw();
 assert.equal(label.hidden,true,'unsafe actual rectangle must not remain visible');
 assert.equal(h.document.activeElement,h.document.querySelector('#reset-view'));assertActual(h);
 const layer=h.document.querySelector('#scene-labels').children[0];
 assert.ok(Object.hasOwn(layer.children[2].attributes,'hidden'),'unsafe leader is suppressed too');
 assert.match(h.document.querySelector('#scene-help').textContent,new RegExp('Names: '+String(boxes(h).length).padStart(2,'0')+'/12'));
});

test('real controls keep default framing through orientation changes and reset after orbit/pan/zoom',()=>{
 const h=harness(320,590),{camera,controls}=h.api;
 assert.ok(controls.minPolarAngle>0);assert.equal(controls.maxPolarAngle,1.42);
 assert.equal(controls.minAzimuthAngle,-Math.PI*.8);assert.equal(controls.maxAzimuthAngle,Math.PI*.8);
 assert.equal(controls.minZoom,.65);assert.equal(controls.maxZoom,3);
 assert.ok(controls.getPolarAngle()>=controls.minPolarAngle && controls.getPolarAngle()<=controls.maxPolarAngle);
 assert.ok(camera.position.distanceTo(new THREE.Vector3(0,38,8))<1e-10,'initial controls.update must not clamp intended overview');
 for(const [w,height] of [[320,590],[1300,630],[350,590],[630,350],[320,590]]){
  h.resize(w,height);controls.update();h.api.draw();
  if(height===590||w===1300)assert.equal(assertActual(h).length,12,w+' resize labels');
  controls.target.add(new THREE.Vector3(2,0,1));
  for(const phi of [0,2]){camera.position.copy(controls.target).add(new THREE.Vector3(0,40*Math.cos(phi),40*Math.sin(phi)));controls.update();
   assert.ok(controls.getPolarAngle()>=controls.minPolarAngle-1e-12 && controls.getPolarAngle()<=controls.maxPolarAngle+1e-12);}
  for(const theta of [-Math.PI,Math.PI]){camera.position.copy(controls.target).add(new THREE.Vector3(40*Math.sin(theta),20,40*Math.cos(theta)));controls.update();
   assert.ok(controls.getAzimuthalAngle()>=controls.minAzimuthAngle-1e-12 && controls.getAzimuthalAngle()<=controls.maxAzimuthAngle+1e-12);}
  camera.zoom=2;camera.updateProjectionMatrix();controls.update();h.api.draw();assertActual(h);
  reset(h);assert.equal(camera.zoom,1);assert.deepEqual(controls.target.toArray(),h.api.overviewTarget);
  assert.ok(camera.position.distanceTo(new THREE.Vector3(0,38,8))<1e-10,'reset camera is not clamped');
  if(height===590||w===1300)assert.equal(assertActual(h).length,12,w+' reset labels');
 }
});
test('laptop zone and border contain actual host, connector and service footprints in both layouts',()=>{
 const h=harness(1300,630);
 const grouped=['laptop','connector','hub','game','usage','graphs'];
 for(const [w,height] of [[1300,630],[320,590],[350,590],[1300,630]]){
  h.resize(w,height);h.api.draw();
  const bounds=new THREE.Box3().setFromObject(h.api.zone),border=new THREE.Box3().setFromObject(h.api.zoneBorder);
  assert.ok(bounds.min.distanceTo(border.min)<1e-6 && bounds.max.distanceTo(border.max)<1e-6,'border follows actual zone');
  for(const [id,g] of h.api.objects){
   const footprint=new THREE.Box3().setFromObject(g);
   const contains=bounds.min.x<=footprint.min.x && bounds.max.x>=footprint.max.x && bounds.min.z<=footprint.min.z && bounds.max.z>=footprint.max.z;
   assert.equal(contains,grouped.includes(id),id+' grouping at '+w);
  }
 }
});
