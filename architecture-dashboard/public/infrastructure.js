import * as THREE from './vendor/three.module.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { bindCanvasInteractions, bubbleCoordinates } from './infrastructure-interactions.js';
import { nodes, edges, portraitPositions } from './infrastructure-data.js';
import { packLabels } from './label-layout.js';
const byId = new Map(nodes.map(n => [n.id,n]));
const canvasHost = document.querySelector('#scene');
const labelsHost = document.querySelector('#scene-labels');
const picker = document.querySelector('#node-list');
const search = document.querySelector('#node-search');
let selected = null, opener = null;
const bubble=document.querySelector('#node-bubble');
let scene, camera, renderer, controls, resizeObserver, zone, zoneBorder;
const overviewTarget = [0,0,1];
// Keep the near-overhead default (polar ≈ .182) inside the orbit limits.
const minOverviewPolarAngle = .15;
function defaultPosition(){ return [0,38,8]; }
function setOverviewFrustum(width,height){
 const portrait=width<600, aspect=width/height;
 const span=portrait ? Math.max(21,10.8/aspect) : Math.max(15,25/aspect);
 camera.left=-span*aspect/2;camera.right=span*aspect/2;camera.top=span/2;camera.bottom=-span/2;camera.updateProjectionMatrix();
}
function arrangeScene(width){
 const portrait=width<600;
 for(const node of nodes)objects.get(node.id).position.set(...(portrait?portraitPositions[node.id]:node.position));
 for(const line of lines){
  const a=objects.get(line.from).position.clone(),b=objects.get(line.to).position.clone();a.y=.2;b.y=.2;
  const dir=b.clone().sub(a).normalize();a.addScaledVector(dir,.95);b.addScaledVector(dir,-1.02);
  line.mesh.geometry.dispose();line.mesh.geometry=new THREE.BufferGeometry().setFromPoints([a,b]);
  if(line.mesh.material.isLineDashedMaterial)line.mesh.computeLineDistances();
  line.arrow.position.copy(b).addScaledVector(dir,-.17);line.arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir);
 }
 if(zone){
  const hosted=nodes.filter(node=>node.id==='laptop'||node.id==='connector'||node.kind==='service').map(node=>objects.get(node.id).position);
  const minX=Math.min(...hosted.map(p=>p.x))-1.3,maxX=Math.max(...hosted.map(p=>p.x))+1.3;
  const minZ=Math.min(...hosted.map(p=>p.z))-1.3,maxZ=Math.max(...hosted.map(p=>p.z))+1.3;
  zone.scale.set((maxX-minX)/16,1,(maxZ-minZ)/8.7);zone.position.set((minX+maxX)/2,-.09,(minZ+maxZ)/2);zoneBorder.scale.copy(zone.scale);zoneBorder.position.copy(zone.position);
 }
}
let frame = 0;
const objects = new Map(), lines = [];
const buttons = new Map(), leaders = new Map();
const leaderLayer=document.createElementNS('http://www.w3.org/2000/svg','svg');leaderLayer.classList.add('scene-leaders');leaderLayer.setAttribute('aria-hidden','true');labelsHost.prepend(leaderLayer);
function usable(element){ return element?.isConnected && !element.hidden && !element.disabled && !element.closest('[hidden], details:not([open])'); }
function restoreFocus(){
 const reset=document.querySelector('#reset-view');
 const target=usable(opener) ? opener : usable(buttons.get(selected)) ? buttons.get(selected) : usable(reset) ? reset : document.querySelector('.node-picker summary');
 target.focus();
}
function closeBubble(focus=false){
 if(!selected)return;const old=selected;if(focus)restoreFocus();selected=null;bubble.hidden=true;
 for(const button of buttons.values())button.setAttribute('aria-expanded','false');
 for(const g of objects.values()){g.userData.halo.material.opacity=0;g.userData.label.setAttribute('aria-expanded','false');}
 for(const line of lines){line.mesh.material.opacity=.28;line.arrow.material.opacity=.32;}
 document.querySelector('#selection-status').textContent='Closed: '+byId.get(old).name;
 opener=null;requestDraw();
}
function toggle(id, source=document.activeElement){if(selected===id)closeBubble(true);else select(id,source);}
function select(id, source=document.activeElement){
 const node=byId.get(id);if(!node)return;opener=source;selected=id;bubble.hidden=false;
 document.querySelector('#node-title').textContent=node.name;
 document.querySelector('#selection-status').textContent='Expanded: '+node.name;
 document.querySelector('#node-description').textContent=node.description;
 const link=document.querySelector('#node-link');link.hidden=!node.url;
 if(node.url){link.href=node.url;link.textContent='Open '+node.name+' ↗';link.rel='noopener noreferrer';if(node.url.startsWith('https://'))link.target='_blank';else link.removeAttribute('target');}
 const list=document.querySelector('#connections');list.replaceChildren();
 for(const [from,to,type] of edges.filter(e=>e[0]===id||e[1]===id)){
  const li=document.createElement('li'),button=document.createElement('button');button.type='button';
  button.textContent=(from===id?'Outgoing to ':'Incoming from ')+byId.get(from===id?to:from).name;
  button.addEventListener('click',()=>{select(from===id?to:from,opener);document.querySelector('#node-title').focus();});
  li.append(button,document.createTextNode(type==='optional'?' · optional shared source':type==='traffic'?' · visitor traffic':' · deliberate change'));list.append(li);
 }
 for(const [key,button] of buttons)button.setAttribute('aria-expanded',String(key===id));
 for(const [key,g] of objects){g.userData.halo.material.opacity=key===id ? .65 : 0;g.userData.label.setAttribute('aria-expanded',String(key===id));}
 for(const line of lines){const active=line.from===id||line.to===id;line.mesh.material.opacity=active?1:.28;line.arrow.material.opacity=active?1:.32;}
 requestDraw();
}
function populate() {
  for (const node of nodes) { const button = document.createElement('button'); button.type='button'; button.textContent=node.name; button.setAttribute('aria-controls','node-bubble');button.setAttribute('aria-expanded','false');button.addEventListener('click',()=>toggle(node.id,button)); buttons.set(node.id,button); picker.append(button); }
  search.addEventListener('input',()=>{const q=search.value.toLowerCase().trim();let count=0; for(const node of nodes) {const match=node.name.toLowerCase().includes(q)||node.description.toLowerCase().includes(q); buttons.get(node.id).hidden=!match; if(match)count++;} document.querySelector('#search-status').hidden = count !== 0;});
  document.querySelector('#bubble-close').addEventListener('click',()=>closeBubble(true));
  document.addEventListener('pointerdown',e=>{if(selected&&!bubble.contains(e.target)&&!e.target.closest('.scene-label, #node-list, #scene'))closeBubble();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(selected){e.preventDefault();closeBubble(true);}else if(document.activeElement===search){search.value='';search.dispatchEvent(new Event('input'));search.blur();}}});
}
function box(group,w,h,d,x,y,z,color,material) { const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material||new THREE.MeshStandardMaterial({color,metalness:.2,roughness:.55}));mesh.position.set(x,y,z);group.add(mesh);return mesh; }
const modelDesigns = {
  browser(g){ // browser screen with address strip and two separate tabs
    box(g,1.42,.91,.09,0,.91,0,0xc5d6de);box(g,1.29,.72,.11,0,.91,.065,0x184d65);
    box(g,1.19,.08,.025,0,1.19,.128,0x9bd5d2);box(g,.43,.06,.03,-.3,1.19,.15,0xf1b581);
    box(g,.18,.48,.18,0,.37,0,0x879eab);box(g,.95,.08,.6,0,.13,.13,0x768e9d);
  },
  cloudflare(g){for(const [x,y,r] of [[-.42,.72,.4],[-.05,.98,.51],[.44,.76,.41]]){const m=new THREE.Mesh(new THREE.IcosahedronGeometry(r,1),mat(0xa1d2d9));m.position.set(x,y,0);g.add(m);} box(g,1.3,.24,.52,0,.49,.01,0x87bcc4);},
  laptop(g){box(g,1.28,.08,.85,0,.21,.31,0xc9d5dc);box(g,1.26,.94,.08,0,.72,-.16,0xa5bccb);box(g,1.12,.76,.025,0,.73,-.10,0x27617b);box(g,.49,.035,.24,0,.27,.35,0x506e7b);},
  connector(g){ // tunnel as a curved ring and outbound arrow, not another server
    const arc=new THREE.Mesh(new THREE.TorusGeometry(.55,.11,8,24,Math.PI),mat(0x85cdbd));arc.rotation.z=Math.PI;arc.position.y=.65;g.add(arc);
    box(g,.23,.63,.3,-.55,.37,0,0x65a9a7);box(g,.23,.63,.3,.55,.37,0,0x65a9a7);
    const tip=new THREE.Mesh(new THREE.ConeGeometry(.19,.37,5),mat(0xe9b581));tip.rotation.z=-Math.PI/2;tip.position.set(.79,.64,0);g.add(tip);
  },
  hub(g){ // signpost for the root navigation page
    box(g,.22,1.18,.22,0,.67,0,0xb9c9d4);box(g,1.55,.36,.12,0,1.11,.02,0x4b9b9c);
    box(g,.94,.28,.12,.23,.67,.02,0x75b6bd);box(g,.68,.24,.12,-.15,.34,.02,0x88aebc);
  },
  game(g){ // two opposing controllers and a center play button
    for(const x of [-.47,.47]){const m=new THREE.Mesh(new THREE.SphereGeometry(.37,10,7),mat(x<0?0xd88476:0x73b4be));m.scale.set(1,.46,.75);m.position.set(x,.58,0);g.add(m);}
    box(g,.74,.17,.5,0,.57,0,0xb9cbd3);box(g,.35,.07,.08,-.4,.71,.25,0x123548);box(g,.07,.07,.35,-.4,.71,.25,0x123548);
    for(const [x,z] of [[.39,.2],[.63,.14]]){let dot=new THREE.Mesh(new THREE.SphereGeometry(.06,8,6),mat(0xf7dfae));dot.position.set(x,.71,z);g.add(dot);}
  },
  usage(g){ // rising usage bars on a dashboard slab
    box(g,1.53,.93,.12,0,.86,0,0x96b8c8);box(g,1.4,.8,.025,0,.86,.08,0x20495f);
    [ [.19,-.4], [.42,-.09], [.68,.23], [.5,.54] ].forEach(([h,x])=>box(g,.18,h,.08,x,.53+h/2,.14,0x83c6bf));
  },
  graphs(g){ // source graph with linked nodes in depth
    const pts=[[-.53,.54,.1],[0,1.12,.03],[.53,.68,.13],[.35,.34,.1]];
    for(const [a,b] of [[0,1],[1,2],[1,3],[2,3]]){const v=new THREE.Vector3(...pts[a]),w=new THREE.Vector3(...pts[b]),dir=w.clone().sub(v);const beam=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,dir.length(),6),mat(0x65b5bb));beam.position.copy(v.add(w).multiplyScalar(.5));beam.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize());g.add(beam);}
    for(const [x,y,z] of pts){const dot=new THREE.Mesh(new THREE.OctahedronGeometry(.17),mat(0xe5bf89));dot.position.set(x,y,z);g.add(dot);}
  },
  developer(g){ // local edit: pencil tipped against an open page
    box(g,1.16,.09,.86,0,.18,0,0xeee3cf);box(g,.83,.035,.06,-.08,.28,-.15,0x67969a);box(g,.65,.035,.06,-.15,.28,.04,0x67969a);
    const pencil=new THREE.Mesh(new THREE.CylinderGeometry(.08,.08,1.28,6),mat(0xd29169));pencil.rotation.z=-.85;pencil.position.set(.24,.76,.22);g.add(pencil);
    const tip=new THREE.Mesh(new THREE.ConeGeometry(.08,.25,6),mat(0xd7d1bf));tip.rotation.z=Math.PI-.85;tip.position.set(-.25,.29,.22);g.add(tip);
  },
  github(g){ // repository: branching graph on a thick book
    box(g,1.34,.23,.95,0,.25,0,0x996d56);box(g,1.25,.08,.85,0,.42,0,0xe1c29a);
    const pts=[[-.43,.58,.15],[-.43,1.24,.15],[.42,.93,.15]];
    for(const [a,b] of [[0,1],[1,2]]){const v=new THREE.Vector3(...pts[a]),w=new THREE.Vector3(...pts[b]),dir=w.clone().sub(v);const rod=new THREE.Mesh(new THREE.CylinderGeometry(.045,.045,dir.length(),6),mat(0xead9b9));rod.position.copy(v.add(w).multiplyScalar(.5));rod.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize());g.add(rod);}
    for(const [x,y,z] of pts){const m=new THREE.Mesh(new THREE.SphereGeometry(.13,8,6),mat(0xe9b581));m.position.set(x,y,z);g.add(m);}
  },
  release(g){ // reviewed update: checkpoint gate with a deliberate switch
    box(g,.16,1.2,.18,-.67,.67,0,0xb48c68);box(g,.16,1.2,.18,.67,.67,0,0xb48c68);box(g,1.5,.16,.18,0,1.24,0,0xc7a47c);
    box(g,.87,.12,.23,0,.58,.13,0xe5b581);const lever=new THREE.Mesh(new THREE.CylinderGeometry(.055,.055,.56,8),mat(0xb8cdd0));lever.rotation.z=-.48;lever.position.set(.28,.85,.2);g.add(lever);
  },
  verify(g){ // public verification: magnifying lens over a check marker
    const ring=new THREE.Mesh(new THREE.TorusGeometry(.37,.085,8,24),mat(0xdeb587));ring.position.set(-.17,.89,.1);g.add(ring);
    const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.075,.075,.55,8),mat(0xdeb587));shaft.rotation.z=.7;shaft.position.set(.37,.39,.1);g.add(shaft);
    box(g,.19,.07,.07,-.29,.88,.17,0x8ad4bc);box(g,.38,.07,.07,-.04,.98,.17,0x8ad4bc);
  }
};
function mat(color){return new THREE.MeshStandardMaterial({color,metalness:.22,roughness:.55,flatShading:true});}
function makeNode(node) {
  const g=new THREE.Group();g.position.set(...node.position);g.userData.id=node.id;
  modelDesigns[node.id](g);
  const halo=new THREE.Mesh(new THREE.RingGeometry(1.07,1.2,40),new THREE.MeshBasicMaterial({color:0xe9be78,side:THREE.DoubleSide,transparent:true,opacity:0,depthWrite:false}));halo.rotation.x=-Math.PI/2;halo.position.y=.08;g.add(halo);g.userData.halo=halo;
  const hit=new THREE.Mesh(new THREE.BoxGeometry(2.1,1.65,1.75),new THREE.MeshBasicMaterial({visible:false}));hit.position.y=.75;g.add(hit);g.userData.hit=hit;
  scene.add(g);objects.set(node.id,g);
  const label=document.createElement('button');label.type='button';label.className='scene-label';label.textContent=node.name;label.setAttribute('aria-controls','node-bubble');label.setAttribute('aria-expanded','false');label.addEventListener('click',e=>{e.stopPropagation();toggle(node.id,label);});labelsHost.append(label);g.userData.label=label;
  const line=document.createElementNS('http://www.w3.org/2000/svg','line');leaderLayer.append(line);leaders.set(node.id,line);
}
function makeEdge([from,to,type]) {
 const a=objects.get(from).position.clone(), b=objects.get(to).position.clone();a.y=.2;b.y=.2;
 const dir=b.clone().sub(a).normalize();a.addScaledVector(dir,.95);b.addScaledVector(dir,-1.02);
 const color=type==='traffic'?0x39eea1:0xe1a874;
 const material=type==='optional'?new THREE.LineDashedMaterial({color,transparent:true,opacity:.35,depthWrite:false,dashSize:.18,gapSize:.13}):new THREE.LineBasicMaterial({color,transparent:true,opacity:.35,depthWrite:false});
 const geometry=new THREE.BufferGeometry().setFromPoints([a,b]);const mesh=new THREE.Line(geometry,material);if(type==='optional')mesh.computeLineDistances();scene.add(mesh);
 const arrow=new THREE.Mesh(new THREE.ConeGeometry(.11,.32,6),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.35}));arrow.position.copy(b).addScaledVector(dir,-.17);arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir);scene.add(arrow);
 lines.push({from,to,mesh,arrow});
}
function requestDraw(){if(renderer && !frame) frame=requestAnimationFrame(draw);}
function draw(){
 frame=0;if(!renderer)return;renderer.render(scene,camera);
 const rect=canvasHost.getBoundingClientRect(), items=[];
 leaderLayer.setAttribute('viewBox',`0 0 ${rect.width} ${rect.height}`);
 for(const g of objects.values())g.userData.label.hidden=false;
 for(const [id,g] of objects){
  const p=g.position.clone();p.y=1.48;p.project(camera);
  const x=(p.x+1)/2*rect.width,y=(-p.y+1)/2*rect.height,label=g.userData.label;
  const measured=label.getBoundingClientRect();
  const corners=[];
  for(const dx of [-1.05,1.05])for(const dy of [0,1.65])for(const dz of [-.875,.875]){
   const v=new THREE.Vector3(g.position.x+dx,g.position.y+dy,g.position.z+dz).project(camera);
   corners.push({x:(v.x+1)/2*rect.width,y:(1-v.y)/2*rect.height});
  }
  const left=Math.min(...corners.map(v=>v.x)),top=Math.min(...corners.map(v=>v.y));
  const icon={x:left,y:top,w:Math.max(...corners.map(v=>v.x))-left,h:Math.max(...corners.map(v=>v.y))-top};
  items.push({id,x,y,icon,w:Math.ceil(measured.width),h:Math.ceil(measured.height),inView:p.z>=-1&&p.z<=1&&Math.abs(p.x)<=1&&Math.abs(p.y)<=1,selected:id===selected,priority:nodes.findIndex(n=>n.id===id)});
 }
 positionBubble(items);
 document.querySelector('#scene-help').textContent=`Names: 00/${nodes.length} · Open accessible list below for all components`;
 const reserved=['.zone-caption','#scene-help'].map(selector=>{const b=document.querySelector(selector).getBoundingClientRect();return {x:b.left-rect.left,y:b.top-rect.top,w:b.width,h:b.height};});
 if(!bubble.hidden)reserved.push({x:bubble.offsetLeft,y:bubble.offsetTop,w:bubble.offsetWidth,h:bubble.offsetHeight});
 const packed=packLabels(items,rect.width,rect.height,reserved);
 for(const item of items){
  const label=objects.get(item.id).userData.label, placed=packed.get(item.id),line=leaders.get(item.id);
  label.hidden=!placed;line.toggleAttribute('hidden',!placed);
  if(!placed){if(document.activeElement===label)(selected?document.querySelector('#bubble-close'):document.querySelector('#reset-view')).focus();continue;}
  label.style.left=placed.x+placed.w/2+'px';label.style.top=placed.y+placed.h/2+'px';
  line.setAttribute('x1',String(item.x));line.setAttribute('y1',String(item.y));
  line.setAttribute('x2',String(placed.x+placed.w/2));line.setAttribute('y2',String(placed.y+placed.h/2));
 }
 // One bounded read pass: unexpected font/CSS growth must not escape a packed
 // collision-free box. Suppress unsafe labels instead of retrying layout.
 const actual=items.filter(item=>packed.get(item.id)).map(item=>({item,rect:objects.get(item.id).userData.label.getBoundingClientRect()}));
 let visible=0;
 for(const {item,rect:measured} of actual){
  const placed=packed.get(item.id),label=objects.get(item.id).userData.label;
  const x=measured.left-rect.left,y=measured.top-rect.top;
  const safe=Number.isFinite(x+y+measured.width+measured.height) && measured.width>=44 && measured.height>=44 && x>=placed.x-.01 && y>=placed.y-.01 && x+measured.width<=placed.x+placed.w+.01 && y+measured.height<=placed.y+placed.h+.01;
  if(safe){visible++;continue;}
  label.hidden=true;leaders.get(item.id).toggleAttribute('hidden',true);
  if(document.activeElement===label)(selected?document.querySelector('#bubble-close'):document.querySelector('#reset-view')).focus();
 }
 document.querySelector('#scene-help').textContent=`Names: ${String(visible).padStart(2,'0')}/${nodes.length} · Open accessible list below for all components`;
}
function positionBubble(items){
 if(!selected||bubble.hidden)return;
 const host=canvasHost.getBoundingClientRect(),item=items.find(i=>i.id===selected);if(!item)return;
 const box={left:host.left+item.x-22,top:host.top+item.y-22,width:44,height:44,bottom:host.top+item.y+22};
 const {x,y}=bubbleCoordinates(host,box,bubble.offsetWidth,bubble.offsetHeight);
 bubble.style.left=x+'px';bubble.style.top=y+'px';
}
function fallback(){if(labelsHost.contains(document.activeElement))document.querySelector('.node-picker summary').focus();canvasHost.querySelector('#scene-fallback').hidden=false;canvasHost.classList.add('unsupported');document.querySelector('#reset-view').disabled=true;labelsHost.replaceChildren();if(frame){cancelAnimationFrame(frame);frame=0;}if(resizeObserver)resizeObserver.disconnect();if(controls)controls.dispose();if(renderer){renderer.dispose();renderer.domElement.remove();renderer=null;}}
function init3d(){
 try {
  if(!canvasHost.getBoundingClientRect().width) throw Error('No viewport');
  renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));renderer.setClearColor(0x031910);renderer.outputColorSpace=THREE.SRGBColorSpace;
  canvasHost.prepend(renderer.domElement);
  scene=new THREE.Scene(); scene.fog=new THREE.Fog(0x031910,45,90);
  camera=new THREE.OrthographicCamera(-12.5,12.5,7.5,-7.5,.1,100);camera.position.set(...defaultPosition());
  scene.add(new THREE.HemisphereLight(0xc7efdc,0x0b281c,2.3)); const light=new THREE.DirectionalLight(0xffffff,2.5);light.position.set(-4,14,9);scene.add(light);
  const grid=new THREE.GridHelper(30,30,0x32664f,0x173e2b);grid.position.y=-.16;scene.add(grid);
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(30,26),new THREE.MeshStandardMaterial({color:0x08241a,roughness:1}));floor.rotation.x=-Math.PI/2;floor.position.y=-.18;scene.add(floor);
  // A single tinted zone groups the connector and four logical app services around the one laptop.
  zone=new THREE.Mesh(new THREE.BoxGeometry(16,.035,8.7),new THREE.MeshBasicMaterial({color:0x12482e,transparent:true,opacity:.72}));zone.position.set(4.15,-.09,0);scene.add(zone);
  zoneBorder=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(16,.035,8.7)),new THREE.LineBasicMaterial({color:0x39b876,transparent:true,opacity:.8}));zoneBorder.position.copy(zone.position);scene.add(zoneBorder);
  for(const node of nodes)makeNode(node);for(const edge of edges)makeEdge(edge);
  controls=new OrbitControls(camera,renderer.domElement);controls.target.set(...overviewTarget); controls.enableDamping=false;controls.minZoom=.65;controls.maxZoom=3;controls.minPolarAngle=minOverviewPolarAngle;controls.maxPolarAngle=1.42;controls.maxAzimuthAngle=Math.PI*.8;controls.minAzimuthAngle=-Math.PI*.8;controls.screenSpacePanning=true;
  controls.addEventListener('change',requestDraw);controls.update();
  const raycaster=new THREE.Raycaster(), pointer=new THREE.Vector2();
  bindCanvasInteractions(renderer.domElement, e=>{const rect=renderer.domElement.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);raycaster.setFromCamera(pointer,camera);const hits=raycaster.intersectObjects([...objects.values()].map(g=>g.userData.hit),false);if(hits.length)toggle(hits[0].object.parent.userData.id,document.querySelector('#reset-view'));else closeBubble();},fallback);
  resizeObserver=new ResizeObserver(()=>{const {width,height}=canvasHost.getBoundingClientRect();if(!width||!height||!renderer)return;setOverviewFrustum(width,height);arrangeScene(width);renderer.setSize(width,height,false);requestDraw();});resizeObserver.observe(canvasHost);
  for(const g of objects.values())resizeObserver.observe(g.userData.label);
  document.querySelector('#reset-view').addEventListener('click',()=>{camera.position.set(...defaultPosition());camera.zoom=1;setOverviewFrustum(canvasHost.clientWidth,canvasHost.clientHeight);controls.target.set(...overviewTarget);controls.update();requestDraw();});
  requestDraw();
 } catch(e){console.warn('3D unavailable; textual map remains available',e);fallback();}
}
populate();init3d();
// Font swaps can change measured boxes without resizing the viewport.
document.fonts?.addEventListener('loadingdone',requestDraw);
document.fonts?.ready?.then(requestDraw);
