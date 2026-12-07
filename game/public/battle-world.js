import * as THREE from './vendor/three.module.js';
import { loadModel, modelFor, release } from './characters.js?v=20261018-previews';
import { ARENA_WORLDS, BattleEvents, MENSA_SCENE_GZIP, actionSoundTiming } from './battle-contract.js?v=20261021-festival-puck1';
const v = a => new THREE.Vector3(...a);
export const KO_DURATION = 2000;
export const CELEBRATION_DURATION = 5000;
const CELEBRATION_POSE_DURATION = 2000;
const CELEBRATION_LANDING = 1300;
export function koPhase(ms){return ms<350?'stagger':ms<850?'knees':ms<1460?'fall':'flat';}

const ease = t => { t = THREE.MathUtils.clamp(t,0,1); return t*t*(3-2*t); };

// Exact evaluated Blender geometry, instanced without a new server route or room restart.
export async function createMensa() {
 const compressed=Uint8Array.from(atob(MENSA_SCENE_GZIP),c=>c.charCodeAt(0));
 const recipe=await new Response(new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
 const scene=new THREE.Group();scene.name='Mensa B / photographed architecture';
 // Deterministic original micrograin, generated locally rather than taken from reference photographs.
 const pixels=new Uint8Array(128*128*4);let seed=719;
 for(let y=0;y<128;y++)for(let x=0;x<128;x++){seed=(1664525*seed+1013904223)>>>0;const i=(y*128+x)*4,value=220+(seed>>>29)*2+Math.sin(y*1.5)*5;pixels[i]=pixels[i+1]=pixels[i+2]=value;pixels[i+3]=255;}
 const grain=new THREE.DataTexture(pixels,128,128);grain.wrapS=grain.wrapT=THREE.RepeatWrapping;grain.repeat.set(10,10);grain.needsUpdate=true;
 const materials=recipe.materials.map(m=>{const color=new THREE.Color().setRGB(...m.color);return new THREE.MeshStandardMaterial({name:m.name,color,roughness:m.roughness,metalness:m.metalness,emissive:color,emissiveIntensity:m.emission,map:m.name.includes('concrete')?grain:null,bumpMap:m.name.includes('concrete')?grain:null,bumpScale:.008});});
 const geometries=recipe.geometries.map(([positions,indices])=>{let g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setIndex(indices);g=g.toNonIndexed();g.computeVertexNormals();const p=g.getAttribute('position'),n=g.getAttribute('normal'),uv=[];
  for(let i=0;i<p.count;i++){const axis=Math.abs(n.getZ(i))>.5?'z':Math.abs(n.getY(i))>.5?'y':'x';uv.push(axis==='x'?p.getY(i):p.getX(i),axis==='z'?p.getY(i):p.getZ(i));}
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));return g;});
 // Invisible parquet sides/undersides cost 92k triangles; retain the exact native upper surfaces.
 const floor=new THREE.PlaneGeometry(1,1);floor.translate(0,0,.5);
 const rotation=new THREE.Matrix4().makeRotationX(-Math.PI/2),matrix=new THREE.Matrix4();
 for(const [geometry,material,transforms] of recipe.groups){
  const mesh=new THREE.InstancedMesh(materials[material].name.startsWith('Parquet')?floor:geometries[geometry],materials[material],transforms.length);mesh.name=materials[material].name;
  for(const [i,values] of transforms.entries())mesh.setMatrixAt(i,matrix.fromArray(values).premultiply(rotation));
  mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.receiveShadow=true;mesh.castShadow=/bentwood|tubular|laminate/i.test(mesh.name);scene.add(mesh);
 }
 scene.add(new THREE.AmbientLight(0xe1e0d5,.80));
 const fill=new THREE.PointLight(0xfff3db,12,25,2);fill.position.set(-4,3,5);scene.add(fill);
 return {scene,animations:[]};
}

// Analytic timeline (not accumulated lerps): identical framing at 15/30/60 Hz and zero cut on return.
export function actionCamera(config, event, progress, aspect = 1) {
 const t=THREE.MathUtils.clamp(progress,0,1),launch=event.ability.launch,impact=event.ability.impact;
 const enter=ease(t/launch),travel=ease((t-launch)/(impact-launch));
 const release=1-ease((t-Math.max(impact,.72))/(1-Math.max(impact,.72)));
 const weight=enter*release,side=event.actor==='A'?1:-1;
 const portrait=.35+.65*ease((aspect-.9)/.8);
 const shots={attack:[.70,-.42,-1.05,-.40],defend:[.82,.98,-.65,-.32],heal:[.38,.48,-.85,.12],special:[1.05,-.85,-1.35,-.18]};
 const [from,to,push,lift]=shots[event.move]||shots.attack;
 const position=v(config.overview);
 position.x+=side*THREE.MathUtils.lerp(from,to,travel)*weight*portrait*.30;
 position.z+=push*weight*portrait*.55;position.y+=lift*weight*.40;
 const actor=v(config.fighters[event.actor==='A'?0:1]);
 const target=v(config.fighters[event.target==='A'?0:1]);
 const focus=actor.lerp(target,event.actor===event.target?0:travel*.68);
 const look=v(config.look);look.x+=focus.x*.17*weight*portrait;
 look.y+=(event.move==='heal'?.10:-.06)*weight;
 // All shots remain in the open central aisle, below Trischli's low fixtures.
 position.x=THREE.MathUtils.clamp(position.x,-1.3,1.3);
 return {position,look,phase:t<launch?'anticipation':t<impact?'launch':t<.72?'impact':'recovery'};
}

// Held opposing three-quarter shots, not a continuous orbit. Main action choreography stays unchanged.
export function selectionCamera(config, team = 'A', aspect = 1.6) {
 const side = team === 'A' ? -1 : 1;
 const position = v(config.overview);
 // Keep opposing fighters at comparable apparent depth in the larger shared viewport.
 // The action director still supplies its own authored close-up shots.
 const portrait=1-ease((aspect-.65)/.6);
 position.x = side * THREE.MathUtils.lerp(1.4,1.0,portrait);
 position.z -= THREE.MathUtils.lerp(.8,.3,portrait);
 position.y -= .35;
 return { position, look: v(config.look), phase: 'selection-' + team };
}

// Exact per-vertex bounds, but each bone inverse product is invariant across its thousands of vertices.
// Cache only within this evaluation: IK and cloth may change again before the next bounds query.
export function fighterBounds(root) {
 const bounds=new THREE.Box3(),point=new THREE.Vector3(),base=new THREE.Vector3(),bones=new Map();
 root.updateWorldMatrix(false,true);
 root.traverse(mesh=>{
  const geometry=mesh.geometry,positions=geometry?.attributes.position;if(!positions)return;
  if(mesh.isInstancedMesh||positions.isGLBufferAttribute){bounds.union(new THREE.Box3().setFromObject(mesh,true));return;}
  const indices=geometry.attributes.skinIndex,weights=geometry.attributes.skinWeight;
  const skinned=mesh.isSkinnedMesh&&indices&&weights&&!geometry.morphAttributes.position?.length;
  let matrices;if(skinned){matrices=bones.get(mesh.skeleton);if(!matrices){matrices=mesh.skeleton.bones.map((bone,i)=>new THREE.Matrix4().multiplyMatrices(bone.matrixWorld,mesh.skeleton.boneInverses[i]).elements);bones.set(mesh.skeleton,matrices);}}
  for(let i=0;i<positions.count;i++){
   if(skinned){
    base.fromBufferAttribute(positions,i).applyMatrix4(mesh.bindMatrix);point.set(0,0,0);
    for(let j=0;j<4;j++){const weight=weights.getComponent(i,j);if(!weight)continue;const m=matrices[indices.getComponent(i,j)],x=base.x,y=base.y,z=base.z,divisor=1/(m[3]*x+m[7]*y+m[11]*z+m[15]);
     point.x+=weight*(m[0]*x+m[4]*y+m[8]*z+m[12])*divisor;
     point.y+=weight*(m[1]*x+m[5]*y+m[9]*z+m[13])*divisor;
     point.z+=weight*(m[2]*x+m[6]*y+m[10]*z+m[14])*divisor;
    }point.applyMatrix4(mesh.bindMatrixInverse);
   }else if(mesh.isMesh)mesh.getVertexPosition(i,point);else point.fromBufferAttribute(positions,i);
   bounds.expandByPoint(point.applyMatrix4(mesh.matrixWorld));
  }
 });return bounds;
}

// Fit the *animated* cast (including wings, raised hands and props), not just the bind pose.
export function fighterEnvelope(fighter) {
 const bounds=new THREE.Box3(),holder=fighter.holder;
 const position=holder.position.clone(),rotation=holder.quaternion.clone();
 holder.updateMatrixWorld(true);const transform=holder.matrixWorld.clone();
 // Keep the envelope oriented with the fighter: world-axis boxes invent huge empty wing corners.
 holder.position.set(0,0,0);holder.quaternion.identity();holder.updateMatrixWorld(true);
 for(const action of fighter.actions.values()) {
  fighter.mixer.stopAllAction();action.reset().setLoop(THREE.LoopOnce,1);action.clampWhenFinished=true;action.play();
  for(const fraction of [0,.25,.5,.75,1]) {
   fighter.mixer.setTime(action.getClip().duration*fraction);
   fighter.holder.updateMatrixWorld(true);bounds.union(new THREE.Box3().setFromObject(fighter.holder,true));
  }
 }
 fighter.mixer.stopAllAction();fighter.clip=null;
 // Small allowance for cross-fades, idle sway and the floating ability cue.
 bounds.expandByScalar(.10);
 fighter.framePoints=[];
 for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z])fighter.framePoints.push(new THREE.Vector3(x,y,z).applyMatrix4(transform));
 holder.position.copy(position);holder.quaternion.copy(rotation);holder.updateMatrixWorld(true);
 return bounds.applyMatrix4(transform);
}

// Presentation recipes audited against every server roster ID / ABILITIES label (24, not inferred by motif).
// Each recipe shares timing mechanics but owns its prop, gesture and spatial action. No combat values here.
export const MOVE_CHOREOGRAPHY = Object.freeze({
 'Golden Chalk': {mode:'melee',gesture:'write',prop:'chalk',detail:'Plant a short advance; draw a tick from the held chalk; send the mark; step home.'},
 'Open Book': {mode:'self',gesture:'read',prop:'open-book',detail:'Lift closed book; open both covers as a shield; read; fold away.'},
 'Good Work': {mode:'self',gesture:'thumb',prop:'praise',detail:'Lean forward; approving thumbs-up and gold star; proud nod; settle.'},
 'Full Marks': {mode:'melee',gesture:'stamp',prop:'marks',detail:'Advance one pace; stamp a held exam 100%; send the marked paper; step home.'},
 'Copy / Paste': {mode:'projectile',gesture:'copy',prop:'copies',detail:'Pinch a source page; duplicate it; send the PASTE copy; pocket the original.'},
 'Paper Decoy': {mode:'self',gesture:'fold',prop:'decoy',detail:'Fold paper; unfold a life-size paper stand-in; duck behind it; stand back up.'},
 'Group Credit': {mode:'self',gesture:'claim',prop:'group',detail:'Beckon three contributors; take their CREDIT medal; celebrate; wave them off.'},
 'AI Slop': {mode:'projectile',gesture:'type',prop:'slop',detail:'Hunch over laptop; type; launch a tangled robot-generated noodle ball; close laptop.'},
 'Formula': {mode:'projectile',gesture:'solve',prop:'formula',detail:'Count on fingers; write an equation; propel a spinning sigma; erase and reset.'},
 'Textbook': {mode:'self',gesture:'brace',prop:'textbook',detail:'Heave a heavy textbook; brace behind its spine; absorb a pulse; lower it.'},
 'Extra Credit': {mode:'self',gesture:'climb',prop:'credit',detail:'Stack extra books; step up with raised hand; collect +1 star; step down.'},
 'A+': {mode:'projectile',gesture:'present',prop:'grade',detail:'Wind up a gold grade; flourish; send an enormous A+ seal; scholarly bow.'},
 'Bad Luck': {mode:'summon',gesture:'jinx',prop:'storm',detail:'Recoil superstitiously; point; summon rain and lightning above opponent; shake it off.'},
 'Hood Up': {mode:'self',gesture:'hood',prop:'hood',detail:'Grab both sides; pull a real hood overhead; hunker down; release the fabric.'},
 'Take Hoodie Off': {mode:'self',gesture:'undress',prop:'jacket',detail:'Cross arms; peel off a modeled hoodie; stretch in sunshine; fold it away.'},
 'Skip Maths A Lecture': {mode:'evade',gesture:'sneak',prop:'lecture',detail:'Eye the MATHS A board; sneak away leaving an empty chair; send absent note; sneak back.'},
 'Dance Off': {mode:'melee',gesture:'dance',prop:'dance',detail:'Step onto a fixed dance floor; two controlled knee accents; finish the beat; step home.'},
 'Call the Bouncer': {mode:'self',gesture:'call',prop:'bouncer',detail:'Call on a hand-held phone; the bouncer steps into the free flank; settle and dismiss.'},
 'Glass of Water': {mode:'self',gesture:'drink',prop:'water',detail:'Reach for transparent water glass; lift to mouth; sip and sparkle; lower glass.'},
 'Throw a Beer': {mode:'lob',gesture:'throw',prop:'beer',detail:'Cock mug behind shoulder; overarm throw; amber beer arcs and splashes; wipe brow.'},
 'Red Pen': {mode:'melee',gesture:'slash',prop:'pen',detail:'Advance one pace; sweep the held pen; send the correction stroke; step home.'},
 'Curved Exam': {mode:'self',gesture:'curve',prop:'curve',detail:'Grip exam ends; physically bend a curved exam shield; trace grade curve; flatten and lower.'},
 'Brian AI': {mode:'self',gesture:'consult',prop:'brian',detail:'Tap a tablet; summon BRIAN robot tutor; receive a green advice heart; thank and close.'},
 'Failed': {mode:'melee',gesture:'slam',prop:'failed',detail:'Advance one pace; stamp the held report FAILED; send it to the opponent; step home.'}
});
const MOVE_ALIASES = Object.freeze({
 'ALL MY WORK':'AI Slop','ONE MORE TRY':'Take Hoodie Off','BROKEN CHARM':'Skip Maths A Lecture',
 'WRISTBAND':'Call the Bouncer','SECOND WIND':'Glass of Water','DANCE FLOOR':'Throw a Beer',
 'EXAM SHIELD':'Curved Exam','LATE CREDIT':'Brian AI'
});
const ramp=(t,a,b)=>ease((t-a)/(b-a));
const pulse=(t,a,b,c)=>ramp(t,a,b)*(1-ramp(t,b,c));

// Original low-poly theatrical props, generated with the existing Three runtime. No downloads/dependencies.
export function createMoveProps(label,color=0xffcf63) {
 const key=typeof label==='string'?label.trim().toUpperCase():'';
 const canonical=Object.hasOwn(MOVE_ALIASES,key)?MOVE_ALIASES[key]:Object.keys(MOVE_CHOREOGRAPHY).find(name=>name.toUpperCase()===key);
 const recipe=canonical&&Object.hasOwn(MOVE_CHOREOGRAPHY,canonical)?MOVE_CHOREOGRAPHY[canonical]:null;
 if(!recipe)throw Error('Missing move choreography: '+label);
 const group=new THREE.Group();group.name=label+' / choreography';group.userData.recipe=recipe;
 const palette=new Map(), labels=[];
 const material=(c,glow=false)=>{const key=c+':'+glow;if(!palette.has(key))palette.set(key,new THREE.MeshStandardMaterial({color:c,roughness:.63,emissive:c,emissiveIntensity:glow?.55:.04}));return palette.get(key);};
 const mesh=(parent,geo,x=0,y=0,z=0,c=color,glow=false)=>{const o=new THREE.Mesh(geo,material(c,glow));o.position.set(x,y,z);parent.add(o);return o;};
 const box=(p,w,h,d,x=0,y=0,z=0,c=color)=>mesh(p,new THREE.BoxGeometry(w,h,d),x,y,z,c);
 const ball=(p,r,x=0,y=0,z=0,c=color)=>mesh(p,new THREE.SphereGeometry(r,12,8),x,y,z,c);
 const tube=(p,points,r=.022,c=color)=>mesh(p,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(v)),20,r,6,false),0,0,0,c);
 const part=name=>{const p=new THREE.Group();p.name=name;group.add(p);return p;};
 const prop=part('prop'),secondary=part('secondary'),impact=part('impact');
 function text(p,value,w=.85,h=.28,c='#ffffff',bg='#18323b') {
  const m=new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.DoubleSide,transparent:true,depthWrite:false});
  if(typeof document!=='undefined') {const canvas=document.createElement('canvas');canvas.width=512;canvas.height=Math.round(512*h/w);const ctx=canvas.getContext('2d');ctx.fillStyle=bg;ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle=c;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold '+Math.floor(canvas.height*.67)+'px sans-serif';ctx.fillText(value,256,canvas.height/2,490);m.map=new THREE.CanvasTexture(canvas);m.map.colorSpace=THREE.SRGBColorSpace;}
  const o=new THREE.Mesh(new THREE.PlaneGeometry(w,h),m);o.position.z=.065;p.add(o);labels.push(o);return o;
 }
 const page=(p,value,w=.64,h=.82)=>{box(p,w,h,.045,0,0,0,0xfff4d6);if(value)text(p,value,w*.9,h*.24,'#18323b','#fff4d6').position.y=h*.22;for(let i=0;i<3;i++)box(p,w*.68,.016,.012,0,-i*.11,.03,0x72949b);};
 const star=(p,r=.22)=>{const shape=new THREE.Shape();for(let i=0;i<10;i++){const a=i*Math.PI/5+Math.PI/2,R=i%2?r*.45:r;const x=Math.cos(a)*R,y=Math.sin(a)*R;if(i)shape.lineTo(x,y);else shape.moveTo(x,y);}shape.closePath();return mesh(p,new THREE.ExtrudeGeometry(shape,{depth:.055,bevelEnabled:false}),0,0,0,0xffcf43,true);};
 function humanoid(p,c=0x253345,paper=false){box(p,.45,.60,paper?.035:.23,0,0,0,c);ball(p,.15,0,.45,0,paper?0xfff4d6:0xe3ab7b);for(const s of [-1,1]){const arm=box(p,.13,.5,paper?.035:.16,s*.3,.04,0,c);arm.rotation.z=s*.35;box(p,.14,.42,paper?.035:.16,s*.14,-.48,0,c);}return p;}
 const mug=(p,water=false)=>{const cup=mesh(p,new THREE.CylinderGeometry(.14,.11,.34,16,1,true),0,0,0,water?0xc4efff:0xd89431);cup.material=cup.material.clone();cup.material.transparent=true;cup.material.opacity=water?.38:.72;mesh(p,new THREE.CylinderGeometry(.117,.10,.20,16),0,-.035,0,water?0x43cfff:0xe3a122);if(!water){mesh(p,new THREE.TorusGeometry(.115,.025,6,16),.17,.01,0,0xffedbb);for(let i=0;i<5;i++)ball(p,.065,(i-2)*.045,.17,0,0xfff7dc);}};
 switch(recipe.prop){
 case 'chalk':mesh(prop,new THREE.CylinderGeometry(.045,.045,.65,8)).rotation.z=-.8;tube(secondary,[[-.5,-.2,0],[-.12,-.4,0],[.6,.45,0]],.045,0xffd34f);break;
 case 'open-book':{for(const s of [-1,1]){const cover=new THREE.Group();cover.name=s<0?'left-cover':'right-cover';prop.add(cover);box(cover,.47,.67,.07,s*.24,0,0,0x257e69);box(cover,.43,.60,.05,s*.24,0,.05,0xfff4d6);for(let i=0;i<4;i++)box(cover,.30,.014,.01,s*.24,.19-i*.12,.08,0x5d8f82);}break;}
 case 'praise':{star(prop,.32);text(secondary,'GOOD WORK',1.05,.25);ball(prop,.09,.30,-.02,0,0xffdfa1);box(prop,.13,.32,.12,.30,.12,0,0xffdfa1).rotation.z=-.2;break;}
 case 'marks':box(prop,.13,.26,.13,0,.22,0,0x8a6630);box(prop,.46,.18,.19,0,0,0,0xd6a422);text(prop,'100%',.44,.15,'#664900','#ffe798').position.z=.11;page(secondary,'',.68,.78);{const print=new THREE.Group();print.name='contact print';secondary.add(print);text(print,'100%',.59,.23,'#664900','#ffe798').position.y=.13;text(print,'FULL MARKS',.61,.13,'#664900','#ffe798').position.y=-.10;}break;
 case 'copies':page(prop,'COPY');page(secondary,'PASTE');break;
 case 'decoy':humanoid(prop,0xfff4d6,true);text(secondary,'NOT ME',.72,.25);break;
 case 'group':for(let i=0;i<3;i++){const p=new THREE.Group();p.position.set((i-1)*.48,0,-.10);humanoid(p,[0x4aaba2,0x7588c7,0xcc8b69][i]);prop.add(p);}star(secondary,.24);text(secondary,'CREDIT',.67,.24).position.y=.34;break;
 case 'slop':box(prop,.65,.045,.4);box(prop,.65,.43,.04,0,.23,-.17,0x243149);text(prop,'AI',.35,.22).position.set(0,.25,-.14);for(let i=0;i<7;i++)tube(secondary,[[Math.sin(i)*.24,-.2,0],[Math.cos(i)*.28,.13,.13],[Math.sin(i+2)*.25,.32,0],[.1,-.25,.18]],.025,i%2?0xf5ce62:0xc386ed);ball(secondary,.21,0,0,0,0x99cbd5);text(secondary,'SLOP',.6,.22).position.y=.40;break;
 case 'formula':text(prop,'x² + y² = A',1.13,.32,'#b7ffce','#21473b');tube(secondary,[[.30,.32,0],[-.30,.32,0],[.03,0,0],[-.30,-.32,0],[.30,-.32,0]],.055,0xa0ffc6);break;
 case 'textbook':box(prop,.85,1.12,.22,0,0,0,0x2c9475);box(prop,.73,1.01,.23,.03,0,.02,0xfff4d6);text(prop,'TEXTBOOK',.74,.25,'#ffffff','#246650').position.z=.15;break;
 case 'credit':for(let i=0;i<3;i++)box(prop,.64-i*.08,.075,.45,0,-.075+i*.075,0,[0x295c79,0x9877bd,0x53ac8e][i]);star(secondary,.27);text(secondary,'+1',.42,.29,'#1c4738','#b7ffce').position.y=.37;break;
 case 'grade':star(prop,.48);text(prop,'A+',.64,.45,'#6b4300','#ffe580').position.z=.10;mesh(secondary,new THREE.TorusGeometry(.54,.035,8,40),0,0,0,0xffcf43);break;
 case 'storm':for(let i=0;i<5;i++)ball(prop,.21,(i-2)*.17,Math.sin(i)*.055,0,0x746da3);tube(secondary,[[.10,.18,0],[-.13,-.06,0],[.09,-.04,0],[-.09,-.38,0]],.047,0xffe88c);for(let i=0;i<7;i++)tube(prop,[[(i-3)*.12,-.23,0],[(i-3)*.12-.05,-.45,0]],.014,0x8ccfff);break;
 case 'hood':break; // The native articulated hood supplies the only cloth silhouette.
 case 'jacket':star(secondary,.28);text(secondary,'FREEDOM',.90,.25,'#5f4400','#fff0aa').position.y=.40;break;
 case 'lecture':box(prop,1.12,.65,.06,0,.22,0,0x21473b);text(prop,'MATHS A',.98,.26,'#efffee','#21473b').position.y=.30;box(prop,.46,.08,.43,0,-.31,.12,0xb59972);box(prop,.46,.37,.06,0,-.10,-.06,0xb59972);for(const s of [-1,1])box(prop,.055,.38,.055,s*.18,-.53,.12,0x525e63);page(secondary,'ABSENT',.67,.43);break;
 case 'dance':for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++)box(prop,.42,.025,.42,x*.44,.02,z*.44,[0xff5bca,0x54c8ef,0xffdb72][(x+z+6)%3]);for(const s of [-1,1]){ball(secondary,.09,s*.40,0,0,0xff9be6);tube(secondary,[[s*.40,0,0],[s*.40,.36,0],[s*.22,.29,0]],.025,0xff9be6);}break;
 case 'bouncer':humanoid(prop,0x182431);box(prop,.13,.47,.26,0,.04,.01,0xf5f2e5);box(prop,.07,.34,.04,0,.10,.16,0x262d3c);for(const s of [-1,1]){box(prop,.15,.055,.10,s*.08,.48,.13,0x101624);box(prop,.45,.13,.18,s*.08,.06,.17,0x182431).rotation.z=s*.12;}text(prop,'BOUNCER',.82,.25).position.y=.91;box(secondary,.12,.22,.045,0,0,0,0x182431);box(secondary,.085,.15,.01,0,.01,.027,0x83cbd5);prop.scale.setScalar(1.20);break;
 case 'water':mug(prop,true);for(let i=0;i<5;i++)ball(secondary,.035,Math.sin(i*2)*.20,i*.09,0,0x83e9ff);break;
 case 'beer':mug(prop);for(let i=0;i<9;i++)ball(secondary,.035+(i%3)*.012,Math.cos(i*2.4)*.38,Math.sin(i*2.4)*.30,Math.sin(i)*.15,0xf0bb3d);break;
 case 'pen':mesh(prop,new THREE.CylinderGeometry(.032,.032,.76,10),0,0,0,0xe33e36).rotation.z=-.5;mesh(prop,new THREE.ConeGeometry(.035,.13,8),.21,-.39,0,0xeee3c0).rotation.z=Math.PI-.5;tube(secondary,[[-.50,.35,0],[0,-.10,0],[.40,-.35,0]],.055,0xf54343);break;
 case 'curve':{const shape=new THREE.Shape();shape.moveTo(-.55,-.28);shape.quadraticCurveTo(0,-.55,.55,-.28);shape.lineTo(.55,.36);shape.quadraticCurveTo(0,.08,-.55,.36);shape.closePath();mesh(prop,new THREE.ExtrudeGeometry(shape,{depth:.06,bevelEnabled:false}),0,0,0,0xffefd3);tube(secondary,[[-.44,-.20,0],[-.16,-.13,0],[.12,.08,0],[.40,.23,0]],.032,0xff5149);text(prop,'CURVED',.79,.20,'#bd2828','#fff4d6').position.y=.37;break;}
 case 'brian':box(prop,.56,.39,.18,0,0,0,0x7ac6c1);box(prop,.43,.22,.04,0,.015,.11,0x183849);for(const s of [-1,1])ball(prop,.047,s*.12,.015,.15,0x98ffe3);tube(prop,[[0,.19,0],[0,.33,0]],.023,0x77dcbe);ball(prop,.06,0,.36,0,0x77dcbe);text(prop,'BRIAN AI',.75,.23).position.y=-.35;star(secondary,.22);text(secondary,'+ ADVICE',.87,.24,'#144838','#b4ffe0').position.y=.32;break;
 case 'failed':box(prop,.17,.35,.16,0,.26,0,0x65372f);box(prop,.88,.27,.22,0,0,0,0xd72e39);text(prop,'FAILED',.84,.24,'#fff1de','#b91f32').position.z=.13;page(secondary,'',.85,1.0);{const print=new THREE.Group();print.name='contact print';secondary.add(print);text(print,'FAILED',.76,.23,'#fff1de','#b91f32').position.y=.22;tube(print,[[-.20,-.02,.07],[.22,-.36,.07]],.032,0xe43439);tube(print,[[-.20,-.36,.07],[.22,-.02,.07]],.032,0xe43439);}break;
 }
 // A small readable contact burst; the named prop supplies the semantic impact. No screen flash.
 for(let i=0;i<6;i++){const a=i*Math.PI/3;const s=star(impact,.055);s.position.set(Math.cos(a)*.30,Math.sin(a)*.30,0);}
 const used=new Set();group.traverse(o=>{if(o.material)used.add(o.material);});for(const m of palette.values())if(!used.has(m))m.dispose();
 group.userData.parts={prop,secondary,impact};group.userData.labels=labels;return group;
}

function rigOffset(f,name,x=0,y=0,z=0){const bone=f.root.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));if(bone)bone.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x,y,z))).normalize();}
function restoreFighter(f){if(!f?.home)return;f.holder.position.copy(f.home.position);f.holder.quaternion.copy(f.home.rotation);f.holder.scale.copy(f.home.scale);}
function tintDefeated(f,amount){
 if(!f.koMaterials){f.koMaterials=[];f.root.traverse(o=>{if(o.isMesh)for(const m of Array.isArray(o.material)?o.material:[o.material])if(m?.color&&!f.koMaterials.some(x=>x[0]===m))f.koMaterials.push([m,m.color.clone()]);});}
 for(const [m,color] of f.koMaterials)m.color.copy(color).lerp(new THREE.Color(0x777777),amount*.8);
}
function keepKOPropsGrounded(f,amount){
 if(f.characterId!=='free-rider'||!f.koBodyDrop)return;
 if(!f.koProps){f.koProps=[];f.root.traverse(mesh=>{
  if(!mesh.isSkinnedMesh||!['warm note paper','ink charcoal'].includes(mesh.material?.name))return;
  const original=mesh.geometry,indices=original.attributes.skinIndex,weights=original.attributes.skinWeight,root=mesh.skeleton.bones.findIndex(b=>b.name==='root');
  if(root<0||!indices||!weights)return;
  const vertices=[];for(let i=0;i<indices.count;i++)if([0,1,2,3].every(j=>weights.getComponent(i,j)<.0001||indices.getComponent(i,j)===root))vertices.push(i);
  if(!vertices.length)return;
  mesh.geometry=original.clone();f.koProps.push({mesh,original,vertices});
 });}
 const lift=f.koBodyDrop*amount/f.root.scale.y;
 for(const {mesh,original,vertices}of f.koProps){const source=original.attributes.position,target=mesh.geometry.attributes.position;
  for(const i of vertices)target.setY(i,source.getY(i)+lift);
  target.needsUpdate=true;mesh.geometry.computeBoundingBox();mesh.geometry.computeBoundingSphere();
 }
}
function koBodyContact(f){
 const low={spine:Infinity,chest:Infinity,head:Infinity,lefttoe:Infinity,righttoe:Infinity,leftshin:Infinity,rightshin:Infinity};
 const body=/faded teal|shirt mustard|club plum satin|brown tweed|HSG forest green|warm ivory|skin|hair|peach/i;
 const point=new THREE.Vector3();f.holder.updateMatrixWorld(true);
 f.root.traverse(mesh=>{if(!mesh.isSkinnedMesh||!mesh.visible||!body.test(Array.isArray(mesh.material)?mesh.material.map(m=>m.name).join(' '):mesh.material?.name||''))return;
  mesh.skeleton.update();const geometry=mesh.geometry,weights=geometry.attributes.skinWeight,indices=geometry.attributes.skinIndex;
  const drawn=geometry.index?.array||Array.from({length:weights.count},(_,i)=>i);
  for(const i of drawn){let strongest=-1,bone;for(let k=0;k<4;k++)if(weights.getComponent(i,k)>strongest){strongest=weights.getComponent(i,k);bone=mesh.skeleton.bones[indices.getComponent(i,k)]?.name;}
   if(!(bone in low))continue;mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld);low[bone]=Math.min(low[bone],point.y);
  }
 });return low;
}
function fallenPose(f,amount){
 if(!f.koPose)return;
 for(const [i,[bone,p,q,scale]] of f.koPose.entries()){const neutral=f.neutralPose?.[i];bone.position.copy(p);bone.quaternion.copy(q);bone.scale.copy(scale);if(neutral){bone.position.lerp(neutral[1],amount);bone.quaternion.slerp(neutral[2],amount);bone.scale.lerp(neutral[3],amount);}}
 const joint=(name,x)=>{const bone=f.root.getObjectByName(name);if(bone)bone.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),x*amount));};
 joint('pelvis',f.characterId==='free-rider'?1.5:1.2);joint('spine',f.characterId==='free-rider'?0:.2);joint('chest',.36);joint('head',-.85+(f.koHeadAdjustment||0));
 for(const side of ['left','right']){joint(side+'thigh',f.characterId==='free-rider'?.3:.5);joint(side+'shin',f.characterId==='free-rider'?-.15:.25);joint(side+'upperarm',f.characterId==='free-rider'?.55:1.08);joint(side+'forearm',f.characterId==='free-rider'?-1.15:.85);}
 // Once the anatomical support is solved, late accessory bounds must not re-lift the body.
 f.holder.position.copy(f.home.position);f.holder.position.y+=amount*((f.koCalibrated?f.koLockedFloorLift:f.koFloorLift||0)-(f.koBodyDrop||0));
 keepKOPropsGrounded(f,amount);
}


// Animate the actual authored shell (including embroidery, cuffs and hood), never a second jacket.
// The fitted undershirt/bare arms remain independently weighted beneath it in the native asset.
export function prepareGarment(f){
 if(f.garment)return;const sources=[];f.root.traverse(o=>{if(o.userData.removable_garment)o.traverse(m=>{if(m.isSkinnedMesh)sources.push(m);});});
 f.garment=sources.map(source=>{const geometry=source.geometry.clone();geometry.deleteAttribute('skinIndex');geometry.deleteAttribute('skinWeight');const cloth=new THREE.Mesh(geometry,source.material);cloth.name='original hoodie handoff';cloth.castShadow=true;cloth.frustumCulled=false;f.holder.add(cloth);return {source,cloth,visible:source.visible};});
}
// Deform a private copy of only the authored hood; the collar seam remains neck-attached.
export function prepareHood(f){
 if(f.hood)return;f.hood=[];f.root.traverse(o=>{if(o.userData.articulated_hood)o.traverse(source=>{if(!source.isSkinnedMesh)return;const geometry=source.geometry;source.geometry=geometry.clone();f.hood.push({source,geometry});});});
}
export function moveHood(f,amount){
 for(const {source,geometry}of f.hood||[]){const p=source.geometry.attributes.position,rest=geometry.attributes.position;
  // Coordinates are the normalized native GLB bind surface, not Blender scene units.
  for(let i=0;i<p.count;i++){const x=rest.getX(i),y=rest.getY(i),z=rest.getZ(i),lift=THREE.MathUtils.smoothstep(y,2.40,2.8224);
   const crown=lift*.78,back=lift*(.02-z*.75);
   // Rear cloth wraps behind the skull instead of collapsing into a vertical plate.
   const rear=THREE.MathUtils.smoothstep(-z,.02,.28)*THREE.MathUtils.smoothstep(y,2.36,2.62);
   p.setXYZ(i,x*(1+.25*amount*lift),y+amount*(crown+.32*rear*(1-lift)),z+amount*(back-.30*rear));
  }p.needsUpdate=true;source.geometry.computeVertexNormals();source.geometry.computeBoundingBox();source.geometry.computeBoundingSphere();
 }
}
export function restoreHood(f){for(const {source,geometry}of f.hood||[]){source.geometry.dispose();source.geometry=geometry;}f.hood=null;}
export function restoreGarment(f){for(const {source,cloth,visible}of f.garment||[]){source.visible=visible;cloth.removeFromParent();cloth.geometry.dispose();}f.garment=null;}
export function moveGarment(f,amount,left,right){
 if(!f.garment)return;f.holder.updateMatrixWorld(true);const inverse=f.holder.matrixWorld.clone().invert(),l=left.clone().applyMatrix4(inverse),r=right.clone().applyMatrix4(inverse),center=l.clone().add(r).multiplyScalar(.5),span=r.clone().sub(l);
 for(const {source,cloth}of f.garment){
  source.visible=false;source.skeleton.update();const positions=cloth.geometry.attributes.position,rest=source.geometry.attributes.position,point=new THREE.Vector3(),fold=new THREE.Vector3();
  for(let i=0;i<positions.count;i++){
   source.getVertexPosition(i,point).applyMatrix4(source.matrixWorld).applyMatrix4(inverse);
   const x=rest.getX(i)/.445,height=rest.getY(i);
   fold.copy(center).addScaledVector(span,x*.5);fold.y+=(height-2.70)*.42;fold.z+=rest.getZ(i)*.42;
   point.lerp(fold,amount);positions.setXYZ(i,point.x,point.y,point.z);
  }
  positions.needsUpdate=true;cloth.geometry.computeVertexNormals();cloth.geometry.computeBoundingBox();cloth.geometry.computeBoundingSphere();
 }
}

// Resolve a two-segment limb in world space, preserving segment lengths and a deliberate bend plane.
// The shipped rigs have different bind axes; Euler offsets alone cannot place a hand or plant a foot.
function solveLimb(f,side,kind,goal,hint,endRotation){
 const names=kind==='leg'?['thigh','shin','foot']:['upperarm','forearm','hand'];
 const [upper,lower,end]=names.map(n=>f.root.getObjectByName(side+n));if(!upper||!lower||!end)return goal.clone();
 f.holder.updateMatrixWorld(true);
 const a=upper.getWorldPosition(new THREE.Vector3()),b=lower.getWorldPosition(new THREE.Vector3()),c=end.getWorldPosition(new THREE.Vector3());
 const l1=a.distanceTo(b),l2=b.distanceTo(c),delta=goal.clone().sub(a),d=THREE.MathUtils.clamp(delta.length(),Math.abs(l1-l2)+.001,l1+l2-.002),axis=delta.normalize();
 const bend=hint.clone().sub(a).addScaledVector(axis,-hint.clone().sub(a).dot(axis)).normalize();
 const x=(l1*l1-l2*l2+d*d)/(2*d),joint=a.clone().addScaledVector(axis,x).addScaledVector(bend,Math.sqrt(Math.max(0,l1*l1-x*x)));
 const aim=(bone,child,point)=>{const origin=bone.getWorldPosition(new THREE.Vector3()),from=child.getWorldPosition(new THREE.Vector3()).sub(origin).normalize(),to=point.clone().sub(origin).normalize();const q=new THREE.Quaternion().setFromUnitVectors(from,to).multiply(bone.getWorldQuaternion(new THREE.Quaternion()));bone.quaternion.copy(bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q));f.holder.updateMatrixWorld(true);};
 aim(upper,lower,joint);aim(lower,end,a.clone().addScaledVector(axis,d));
 if(endRotation){end.quaternion.copy(end.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(endRotation));f.holder.updateMatrixWorld(true);}
 return end.getWorldPosition(new THREE.Vector3());
}
export function isolateHeldAccessories(f){
 if(f.accessories)return f.accessories;f.accessories=[];const candidates=[];
 f.root.traverse(o=>{if(o.isSkinnedMesh&&o.material?.name==='ink charcoal')candidates.push(o);});
 for(const mesh of candidates){const geometry=mesh.geometry,skin=geometry.attributes.skinIndex,weights=geometry.attributes.skinWeight;
  const joint=mesh.skeleton.bones.findIndex(b=>b.name==='lefthand');if(joint<0||!skin||!weights)continue;
  const held=i=>[0,1,2,3].every(k=>weights.getComponent(i,k)<.0001||skin.getComponent(i,k)===joint);
  const indices=geometry.index?Array.from(geometry.index.array):Array.from({length:geometry.attributes.position.count},(_,i)=>i),body=[],cover=[];
  for(let i=0;i<indices.length;i+=3){const tri=indices.slice(i,i+3);(tri.every(held)?cover:body).push(...tri);}if(!cover.length)continue;
  // Clone only the index, retaining all original skin attributes and exact body triangles.
  const kept=geometry.clone();kept.setIndex(body);mesh.geometry=kept;
  const cut=geometry.clone();cut.setIndex(cover);const accessory=new THREE.SkinnedMesh(cut,mesh.material);accessory.name='isolated original exam cover';accessory.position.copy(mesh.position);accessory.quaternion.copy(mesh.quaternion);accessory.scale.copy(mesh.scale);accessory.bindMode=mesh.bindMode;accessory.bind(mesh.skeleton,mesh.bindMatrix);accessory.castShadow=mesh.castShadow;mesh.parent.add(accessory);f.accessories.push(accessory);geometry.dispose();
 }return f.accessories;
}
function captureMotionRig(f){
 f.holder.updateMatrixWorld(true);const pose=[];f.root.traverse(o=>{if(o.isBone)pose.push([o,o.position.clone(),o.quaternion.clone().normalize(),o.scale.clone()]);});
 const point=(name,fallback)=>f.root.getObjectByName(name)?.getWorldPosition(new THREE.Vector3())||f.holder.localToWorld(v(fallback));
 return {pose,feet:['left','right'].map((side,i)=>({position:point(side+'foot',[i?.12:-.12,.14,0]),rotation:f.root.getObjectByName(side+'foot')?.getWorldQuaternion(new THREE.Quaternion())||f.home.rotation.clone()})),head:f.holder.worldToLocal(point('head',[0,1.5,0])),hands:['left','right'].map((side,i)=>f.holder.worldToLocal(point(side+'hand',[i?.28:-.28,1.03,.16])))};
}
// A foot stays at its previous world-space plant until its own swing. Distance, not elapsed time,
// advances the stride. The final two steps gather both feet before the actor settles.
export function plantedStep(distance,total,leg){
 if(total<=.001)return {distance:0,lift:0};const steps=Math.max(2,Math.ceil(total/.40)),stride=total/steps,q=THREE.MathUtils.clamp(distance/stride,0,steps);
 let plant=0;for(let i=leg;i<steps;i+=2){const end=i>=steps-2?total:(i+1)*stride;if(q<i)return {distance:plant,lift:0};if(q<i+1){const u=q-i;return {distance:THREE.MathUtils.lerp(plant,end,ease(u)),lift:Math.sin(Math.PI*u)*.095};}plant=end;}
 return {distance:plant,lift:0};
}
export function projectilePosition(source,destination,progress,duration,gravity=0){
 const u=THREE.MathUtils.clamp(progress,0,1),p=source.clone().lerp(destination,u);p.y+=.5*gravity*duration*duration*u*(1-u);return p;
}

// Raycast the currently posed body once, starting near the chest to exclude rear wings.
export function receiverContact(receiver,source){
 // SkinnedMesh.updateMatrixWorld also refreshes attached bindMatrixInverse before CPU raycasts.
 receiver.holder.updateMatrixWorld(true);
 const chest=receiver.root.getObjectByName('chest')||receiver.root.getObjectByName('spine');
 const center=chest?chest.getWorldPosition(new THREE.Vector3()):receiver.holder.localToWorld(new THREE.Vector3(0,1.1,0));
 const direction=center.clone().sub(source).normalize(),start=center.clone().addScaledVector(direction,-.65);
 const meshes=[];receiver.root.traverse(o=>{if(o.isSkinnedMesh&&o.visible&&!/paper|annotation|marking/i.test(o.material?.name||'')){o.computeBoundingSphere();meshes.push(o);}});
 const hit=new THREE.Raycaster(start,direction,0,1.3).intersectObjects(meshes,false)[0];
 let normal=direction.clone().negate();
 if(hit?.face){const triangle=['a','b','c'].map(k=>hit.object.localToWorld(hit.object.getVertexPosition(hit.face[k],new THREE.Vector3())));normal=triangle[1].sub(triangle[0]).cross(triangle[2].sub(triangle[0])).normalize();}
 return {point:hit?hit.point.clone():center,normal,surface:Boolean(hit)};
}

// Absolute timeline over a neutral idle sample: no generic punch/jump underneath a drinking or reading gesture.
export function choreograph(world,progress){
 const e=world.active,f=world.fighters[e.actor],target=world.fighters[e.target],r=world.fx.userData.recipe;
 const {prop,secondary,impact}=world.fx.userData.parts,reduced=world.motion.matches,moving=!reduced,t=reduced?.59:progress;
 const a=f.home.position,b=target.home.position,opponent=world.fighters[e.actor==='A'?'B':'A'],dir=opponent.home.position.clone().sub(a).setY(0).normalize();
 const launch=e.ability.launch,hit=e.ability.impact,releaseAt=r.mode==='melee'?.46:launch,u=THREE.MathUtils.clamp((t-releaseAt)/(hit-releaseAt),0,1),flight=ease(u),weight=ramp(t,.025,.15)*(1-ramp(t,.82,1));
 restoreFighter(f);if(target!==f)restoreFighter(target);
 const rig=f.motionRig;for(const [bone,p,q,s]of rig.pose){bone.position.copy(p);bone.quaternion.copy(q);bone.scale.copy(s);}
 const reach=r.mode==='melee'?Math.min(1.15,Math.max(0,a.distanceTo(b)-.90)):0,out=reach*ramp(t,.075,.42),back=reach*ramp(t,.70,.985),distance=moving?out-back:0;
 f.holder.position.addScaledVector(dir,distance);
 if(moving&&reach)f.holder.position.y-=.075*(ramp(t,.055,.13)*(1-ramp(t,.40,.47))+ramp(t,.68,.75)*(1-ramp(t,.96,1)));
 const wind=pulse(t,.025,.22,.48)*weight,act=ramp(t,.37,hit)*(1-ramp(t,.67,.86))*weight;
 const body=(name,x=0,y=0,z=0)=>rigOffset(f,name,x*(moving?1:.4),y*(moving?1:.4),z*(moving?1:.4));
 body('pelvis',0,0,-.035*wind);body('spine',.035*wind,0,.02*wind);
 // Follow-through resolves after the authoritative contact, never before it.
 const follow=pulse(t,hit,.66,.84);body('chest',.06*act,0,0);body('head',-.025*act,0,0);
 const local=(x,y,z)=>f.holder.localToWorld(new THREE.Vector3(x,y,z));
 let left=new THREE.Vector3(-.28,1.03,.16),right=new THREE.Vector3(.28,1.03,.16),twoHand=false;
 switch(r.gesture){
 case 'write':right.set(.25-.12*act,1.15+.12*wind-.15*follow,.14+.39*act);body('chest',.04*act,-.13*wind+.16*follow);break;
 case 'read':twoHand=true;body('head',.12*weight);break;
 case 'thumb':right.set(.28,1.12+.13*act,.20+.13*act);body('head',.075*pulse(t,.48,.59,.72));break;
 case 'stamp':right.set(.22,1.16+.35*wind-.12*act,.18+.35*act);left.set(-.22,1.04,.28);body('chest',.13*pulse(t,.23,.40,.56));break;
 case 'copy':left.set(-.26,1.08,.29);right.set(.27,1.08+.12*wind,.26+.24*ramp(t,.20,launch));body('chest',0,-.08*wind+.10*follow);break;
 case 'fold':twoHand=true;body('chest',.11*weight);f.holder.position.y-=moving?.035*act:0;break;
 case 'claim':left.set(-.31-.08*act,1.04+.12*act,.24);right.set(.31+.08*act,1.04+.12*act,.24);body('head',-.05*act);break;
 case 'type':twoHand=true;body('head',.12*wind);body('chest',.08*wind);for(const [i,side]of ['left','right'].entries())for(const finger of ['index1','middle1'])body(side+'.'+finger,(.08+.06*Math.sin(t*65+i*Math.PI+(finger==='index1'?0:1.4)))*wind);break;
 case 'solve':left.set(-.23,1.08,.25);right.set(.23,1.19+.04*Math.sin(t*24)*wind,.30+.12*act);body('head',0,-.07*wind);break;
 case 'brace':twoHand=true;body('chest',-.07*act);f.holder.position.y-=moving?.045*weight:0;break;
 case 'climb':right.set(.26,1.18+.34*act,.17);body('chest',.045*act);f.holder.position.y+=moving?.055*act:0;break;
 case 'present':left.set(-.30,1.08,.20);right.set(.27,1.13+.23*wind,.30+.16*ramp(t,.20,launch));body('chest',.09*pulse(t,.70,.79,.94));break;
 case 'jinx':right.set(.24,1.18,.20+.30*act);left.set(-.28,1.12,.17);body('chest',-.06*wind);body('head',0,-.08*wind,-.04*wind);break;
 case 'hood':left.set(-.24,1.28+.20*ramp(t,.10,.43),.11);right.set(.24,1.28+.20*ramp(t,.10,.43),.11);body('head',.10*act);break;
 case 'undress':left.set(-.24-.11*act,1.20+.42*wind,.20);right.set(.24+.11*act,1.20+.42*wind,.20);body('chest',-.07*act);break;
 case 'sneak':body('chest',.13*weight);body('head',0,-.19*wind);f.holder.position.addScaledVector(new THREE.Vector3(dir.z,0,-dir.x),moving?-.42*(ramp(t,.12,.50)-ramp(t,.62,.94)):0);break;
 case 'dance':{const beat=moving?Math.sin((t-.43)*Math.PI*10)*pulse(t,.42,.58,.72):0;left.set(-.29-.08*act,1.12+.18*act+.05*beat,.24);right.set(.29+.08*act,1.12+.18*act-.05*beat,.24);body('chest',0,beat*.10,beat*.045);f.holder.position.y-=Math.abs(beat)*.025;break;}
 case 'call':right.set(.25,1.09+.32*wind,.15);left.set(-.27,1.10,.25);body('head',0,-.10*wind);break;
 case 'drink':right.set(.23-.10*act,1.10+.29*act,.28);body('head',-.035*act);break;
 case 'throw':right.set(.29,1.16+.31*wind,.08+.40*ramp(t,.19,launch));left.set(-.28,1.10,.22);body('chest',0,-.15*wind+.20*follow);break;
 case 'slash':right.set(.28-.14*act,1.23+.16*wind-.19*follow,.17+.35*act);body('chest',0,-.16*wind+.19*follow);break;
 case 'curve':twoHand=true;body('head',.08*wind);break;
 case 'consult':left.set(-.26,1.06,.28);right.set(.23,1.10,.29);body('head',.10*wind-.04*act);break;
 case 'slam':right.set(.15,1.16+.36*wind-.13*act,.19+.35*act);left.set(-.18,1.13+.30*wind-.10*act,.20+.30*act);body('chest',.14*pulse(t,.23,.40,.56));break;
 }
 f.holder.updateMatrixWorld(true);
 // Foot placement is evaluated against the unchanged floor, including standing gestures and sideways sneaking.
 if(moving)for(const [i,side]of ['left','right'].entries()){
  const plant=rig.feet[i],goal=plant.position.clone();
  if(reach){const returning=t>=.70,step=plantedStep(returning?back:out,reach,i);goal.addScaledVector(dir,returning?reach-step.distance:step.distance);goal.y+=step.lift;}
  if(r.gesture==='sneak'){const returning=t>=.62,step=plantedStep(.42*ramp(t,returning?.62:.12,returning?.94:.50),.42,i);goal.addScaledVector(new THREE.Vector3(dir.z,0,-dir.x),-(returning?.42-step.distance:step.distance));goal.y+=step.lift;}
  if(r.gesture==='climb'&&i===0){goal.addScaledVector(dir,.19*act);goal.y+=.20*act;}
  if(r.gesture==='dance'){const pad=a.clone().addScaledVector(dir,reach);goal.y+=.030*ramp(.59-Math.abs(goal.x-pad.x),0,.08)*ramp(.59-Math.abs(goal.z-pad.z),0,.08);}
  if(r.gesture==='dance'&&t>.42&&t<.73)goal.y+=Math.max(0,Math.sin((t-.43)*Math.PI*10+i*Math.PI))*.065*pulse(t,.42,.58,.73);
  solveLimb(f,side,'leg',goal,local(i?-.02:.02,.45,1),plant.rotation);
 }
 // Skin weights extend the rubber sole slightly below the ankle's rigid plane when the knee bends.
 const sole=fighterBounds(f.holder).min.y;if(moving&&sole<a.y){f.holder.position.y+=a.y-sole;f.holder.updateMatrixWorld(true);}
 // A two-hand prop's grip points are on its actual edges, not near a screen-space icon.
 const displayQ=world.propRotation||world.camera.quaternion,center=local(0,1.09,.31);
 // Surface frame tilted upward toward the stamp hand (not an upright billboard).
 let stampFrame,drinkFrame,jacketFrame;
 if(r.gesture==='stamp'||r.gesture==='slam'){
  const q=f.holder.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-.95,0,0))),scale=.68*.65;
  const paper=local(.065,1.17,.16),press=ramp(t,.22,.385),recoil=ramp(t,.415,.46),gap=.065*(1-press)+.035*recoil;
  const size=r.prop==='marks'?.68*.85:.68*.60,baseHalf=r.prop==='marks'?.09:.135;
  const stampQ=q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(v([1,0,0]),Math.PI/2));
  const stamp=paper.clone().add(v([0,.03*scale,.0225*scale+gap+baseHalf*size]).applyQuaternion(q));
  stampFrame={q,paper,stampQ,stamp,scale,size};
  left=f.holder.worldToLocal(paper.clone().add(v([-.30*scale,-.22*scale,0]).applyQuaternion(q)));
  right=f.holder.worldToLocal(stamp.clone().add(v([0,r.prop==='marks'?.24:.30,0]).multiplyScalar(size).applyQuaternion(stampQ)));
 }
 if(r.gesture==='drink'){
  const sip=ramp(t,.28,.53)*(1-ramp(t,.68,.84)),tilt=.85*ramp(t,.44,.55)*(1-ramp(t,.66,.79));
  const q=f.holder.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromAxisAngle(v([1,0,0]),-tilt));
  // Model authored at Blender (0,-.247,2.952), relative to head bind (0,0,2.68).
  const mouth=f.root.getObjectByName('head')?.localToWorld(v([0,.272,.247]))||local(0,1.50,.15),size=.68*.78;
  const rim=v([0,.17,-.14]).multiplyScalar(size).applyQuaternion(q),cup=local(.24,1.08,.30).lerp(mouth.clone().sub(rim),sip);
  drinkFrame={q,cup,size};right=f.holder.worldToLocal(cup.clone().add(v([.14,-.02,0]).multiplyScalar(size).applyQuaternion(q)));
 }
 if(r.gesture==='undress'){
  // Reverse the same overhead path on recovery; no instant green restoration.
  const peel=ramp(t,.10,.36),lower=ramp(t,.39,.53),redress=ramp(t,.67,.78),seat=ramp(t,.79,.96);
  const height=.92+.96*peel-.63*lower+.63*redress-.96*seat,front=.20+.35*ramp(t,.10,.25)*(1-ramp(t,.84,.96));
  jacketFrame={amount:peel*(1-seat)};
  left.set(-.23,height,front);right.set(.23,height,front);
 }
 if(twoHand){const half=r.prop==='textbook'?.27:.25;left=f.holder.worldToLocal(center.clone().add(new THREE.Vector3(-half,-.06,.02).applyQuaternion(displayQ)));right=f.holder.worldToLocal(center.clone().add(new THREE.Vector3(half,-.06,.02).applyQuaternion(displayQ)));}
 const blendGoal=(side,point)=>local(...rig.hands[side==='left'?0:1].clone().lerp(point,weight).toArray());

 const lh=solveLimb(f,'left','arm',blendGoal('left',left),local(-.70,.85,.08));
 const rh=solveLimb(f,'right','arm',blendGoal('right',right),local(.70,.85,.08));
 const source=rh.clone(),head=local(...rig.head.toArray()),torso=local(0,1.10,.18);
 const targetHead=target.root.getObjectByName('head')?.getWorldPosition(new THREE.Vector3())||b.clone().add(v([0,1.5,0]));
 const dest=world.contactPoint?.clone()||b.clone().add(v([0,targetHead.y-b.y-.28,0])).addScaledVector(dir,-.25);
 const arrival=reduced?1:u,origin=world.releasePoint||source,seconds=e.ability.duration*(hit-releaseAt)/1000;
 const flying=projectilePosition(origin,dest,arrival,seconds,r.mode==='lob'?9.81:1.5);
 world.fx.position.set(0,0,0);world.fx.quaternion.identity();world.fx.scale.setScalar(1);
 const reveal=reduced?1:ramp(t,.045,.12)*(1-ramp(t,.84,.97));world.fx.visible=reveal>0;
 for(const part of [prop,secondary,impact]){part.visible=true;part.position.copy(torso);part.quaternion.copy(displayQ);part.scale.setScalar(.68*reveal);}
 secondary.visible=t>=launch&&t<.84;impact.visible=e.actor!==e.target&&t>=hit&&t<hit+.105;impact.position.copy(dest);impact.scale.setScalar(.38*(1-ramp(t,hit,hit+.105)));
 if(twoHand)prop.position.copy(lh).add(rh).multiplyScalar(.5).add(new THREE.Vector3(0,.04,0).applyQuaternion(displayQ));
 const contact=ramp(t,.43,hit)*(1-ramp(t,.64,.76));
 const standProp=()=>prop.quaternion.setFromAxisAngle(new THREE.Vector3(0,1,0),new THREE.Euler().setFromQuaternion(displayQ,'YXZ').y);
 if(r.mode==='melee'&&r.gesture!=='dance')prop.position.copy(source);
 switch(r.prop){
 case 'chalk':case 'pen':prop.position.copy(source);prop.rotateZ((r.prop==='chalk'?-.65:-.5)+.75*contact);secondary.position.copy(flying);secondary.scale.setScalar(.45*ramp(t,releaseAt,releaseAt+.035)*(1-ramp(t,hit,hit+.10)));secondary.visible=t>=releaseAt&&t<hit+.10;break;
 case 'open-book':for(const [i,c]of prop.children.entries())c.rotation.y=(i===0?1:-1)*(1-ramp(t,.12,.40))*.85;secondary.visible=false;break;
 case 'praise':prop.position.copy(rh).add(v([0,.14,0]));prop.scale.multiplyScalar(.64);secondary.position.copy(head).add(v([0,.42,0]));break;
 case 'marks':case 'failed':{const p=stampFrame;prop.position.copy(p.stamp);prop.quaternion.copy(p.stampQ);prop.scale.setScalar(p.size*reveal);secondary.position.copy(t<releaseAt?p.paper:flying);secondary.quaternion.copy(p.q);secondary.scale.setScalar(p.scale*reveal*(1-ramp(t,hit,hit+.10)));secondary.visible=t>.12&&t<hit+.10;secondary.getObjectByName('contact print').visible=t>=.385;break;}
 case 'copies':prop.position.copy(lh).add(v([0,.10,0]));prop.scale.multiplyScalar(.70);secondary.position.copy(t<launch?rh:flying);secondary.scale.multiplyScalar(.70*(1-ramp(t,hit,hit+.07)));secondary.visible=t>.20&&t<hit+.07;break;
 case 'decoy':standProp();prop.position.copy(a).addScaledVector(dir,.56).add(v([0,.73,0]));prop.scale.setScalar(.94*ramp(t,.12,.40)*(1-ramp(t,.80,.97)));prop.position.y=a.y+.69*prop.scale.y;secondary.position.copy(prop.position).add(v([0,.81,0]));break;
 case 'group':standProp();prop.position.copy(a).addScaledVector(new THREE.Vector3(dir.z,0,-dir.x),-.83).add(v([0,.47,0]));prop.scale.setScalar(.63*reveal);prop.position.y=a.y+.69*prop.scale.y;secondary.position.copy(lh).add(rh).multiplyScalar(.5).add(v([0,.21,0]));break;
 case 'slop':prop.rotateX(-.08);secondary.position.copy(t<launch?rh:flying);secondary.scale.multiplyScalar(.72*(1-ramp(t,hit,hit+.065)));secondary.visible=t>.25&&t<hit+.065;break;
 case 'formula':prop.position.copy(lh).add(v([0,.22,0]));prop.scale.multiplyScalar(.65);secondary.position.copy(t<launch?rh:flying);secondary.rotateZ(arrival*.45);secondary.scale.multiplyScalar(.65*(1-ramp(t,hit,hit+.065)));secondary.visible=t>.20&&t<hit+.065;break;
 case 'textbook':prop.scale.multiplyScalar(.77);secondary.visible=false;break;
 case 'credit':prop.position.copy(a).addScaledVector(dir,.19).add(v([0,.12,0]));prop.quaternion.copy(f.home.rotation);prop.scale.setScalar(.88*reveal);prop.position.y=a.y+.1125*prop.scale.y;secondary.position.copy(rh).add(v([0,.13,0]));break;
 case 'grade':prop.position.copy(t<launch?rh:flying);prop.rotateZ(.18*Math.sin(Math.PI*arrival));prop.scale.multiplyScalar(.62*(1-ramp(t,hit,hit+.065)));prop.visible=t<hit+.065;secondary.visible=false;break;
 case 'storm':{prop.position.copy(dest);const crown=Number.isFinite(world.contactTop)?world.contactTop:targetHead.y+.4,amount=reveal*ramp(t,.20,.40);prop.position.y=crown+(reduced?-.25:.40*amount);prop.scale.setScalar(reduced?.34:.68*amount);const span=prop.position.y-.14-dest.y;secondary.position.copy(dest);secondary.scale.y=span/.56;secondary.position.y+=.38*secondary.scale.y;secondary.quaternion.setFromAxisAngle(new THREE.Vector3(0,1,0),new THREE.Euler().setFromQuaternion(displayQ,'YXZ').y);secondary.visible=t>=hit&&t<hit+.13;impact.visible=false;break;}
 case 'hood':prop.visible=false;secondary.visible=false;moveHood(f,ramp(t,.10,.43)*(1-ramp(t,.71,.96)));break;
 case 'jacket':{prop.visible=false;moveGarment(f,jacketFrame.amount,lh,rh);secondary.position.copy(head).add(v([0,.38,0]));secondary.visible=t>=.40&&t<.65;break;}
 case 'lecture':standProp();prop.position.copy(a).addScaledVector(dir,.90).add(v([0,.66,-.12]));prop.scale.setScalar(.85*reveal);prop.position.y=a.y+.72*prop.scale.y;secondary.position.copy(flying);secondary.scale.multiplyScalar(.65*(1-ramp(t,hit,hit+.08)));secondary.visible=t>=launch&&t<hit+.08;break;
 case 'dance':prop.position.copy(a).addScaledVector(dir,reach);prop.quaternion.identity();prop.scale.setScalar(.90*reveal);secondary.position.copy(head).add(v([0,.28,0]));impact.visible=false;break;
 case 'bouncer':standProp();prop.position.copy(a).add(v([e.actor==='A'?-.40:.40,0,.75]));prop.scale.setScalar(1.35*reveal*ramp(t,.18,.43));prop.position.y=a.y+.69*prop.scale.y;secondary.position.copy(rh);secondary.scale.setScalar(.88*reveal);secondary.visible=t<.49;break;
 case 'water':prop.position.copy(drinkFrame.cup);prop.quaternion.copy(drinkFrame.q);prop.scale.setScalar(drinkFrame.size*reveal);secondary.position.copy(prop.position).add(v([0,.24,0]));secondary.visible=t>=hit&&t<.70;break;
 case 'beer':prop.position.copy(t<launch?rh:flying);prop.rotateZ(-arrival*1.05);prop.scale.multiplyScalar(.85*(1-ramp(t,hit,hit+.045)));prop.visible=t<hit+.045;secondary.position.copy(dest);secondary.scale.setScalar(.55*ramp(t,hit,hit+.05)*(1-ramp(t,.72,.82)));secondary.visible=t>=hit&&t<.82;break;
 case 'curve':prop.scale.x*=1-.12*act;secondary.position.copy(prop.position).add(new THREE.Vector3(0,0,.07).applyQuaternion(displayQ));secondary.scale.multiplyScalar(.75);break;
 case 'brian':prop.position.copy(lh).add(v([0,.30,0]));prop.scale.multiplyScalar(.70*ramp(t,.14,.34));secondary.position.copy(rh).add(v([0,.21,0]));break;

 }
 world.fx.updateMatrixWorld(true);
 // Socket coordinates belong to actual prop geometry, never to screen offsets.
 let emitter=source.clone();
 if(r.prop==='chalk')emitter=prop.children[0].localToWorld(new THREE.Vector3(0,-.325,0));
 if(r.prop==='pen')emitter=prop.children[1].localToWorld(new THREE.Vector3(0,.065,0));
 if(stampFrame)emitter=stampFrame.paper.clone().add(new THREE.Vector3(0,0,.0225*stampFrame.scale).applyQuaternion(stampFrame.q));
 if(r.prop==='beer'&&t<launch)emitter=prop.getWorldPosition(new THREE.Vector3());
 if(r.prop==='dance')emitter=f.root.getObjectByName('rightfoot').getWorldPosition(new THREE.Vector3());
 world.fx.userData.release=emitter.clone();world.fx.userData.destination=dest.clone();
 const cinematicHit=CINEMATIC_MOVES[e.ability.label]?.contact??hit;
 const cinematicRelease=r.prop==='dance'?.46:releaseAt;
 const path=q=>projectilePosition(world.releasePoint||emitter,dest,q,e.ability.duration*(cinematicHit-cinematicRelease)/1000,r.mode==='lob'?9.81:r.prop==='dance'?0:1.5);
 const projectile=['storm','dance'].includes(r.prop)?path(THREE.MathUtils.clamp((t-cinematicRelease)/(cinematicHit-cinematicRelease),0,1)):r.prop==='grade'||r.prop==='beer'?prop.position.clone():secondary.position.clone();
 world.anchors={t,releaseAt:cinematicRelease,impact:hit,emitter,origin:world.releasePoint||emitter,destination:dest,normal:world.contactNormal,projectile,path,localContact:stampFrame?secondary.localToWorld(new THREE.Vector3(0,0,.0225)):null,cloud:r.prop==='storm'?prop.position.clone():null,floor:dest.clone().setY(b.y)};
 world.fx.updateMatrixWorld(true);
 // Stationary solids do not billboard with the camera; only their graphic labels face the audience.
 for(const label of world.fx.userData.labels){if(label.parent.name==='contact print')continue;const q=label.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world.camera.quaternion);label.quaternion.copy(q);}
 return {recipe:r,focus:r.mode==='self'?torso:a.clone().lerp(b,.5).add(v([0,1.0,0])),flight,weight:ramp(t,0,.34)*(1-ramp(t,.74,1))};
}

export class BattleWorld {
 constructor({onCelebrationLanding} = {}) {
  this.onCelebrationLanding=onCelebrationLanding;
  this.events = new BattleEvents();this.motion=matchMedia('(prefers-reduced-motion: reduce)');this.fighters={};this.generation=0;
  this.onMotion=()=>{this.selection=null;if(this.active&&this.camera)this.animate(performance.now());else this.idleCamera(performance.now());};this.motion.addEventListener('change',this.onMotion);
  this.onHide=()=>{if(document.hidden){this.disconnect();this.onSkip?.();}else if(this.state)this.sync(this.state);};document.addEventListener('visibilitychange',this.onHide);
  this.onPage=()=>this.dispose();window.addEventListener('pagehide',this.onPage);
 }
 sync(state) {
  this.state=state;
  const screen=document.body.dataset.screen;
  const host=screen==='battle',phone=screen==='player' && state.phase!=='lobby';
  if(!host&&!phone){this.clear(screen==='victory'&&state.phase==='finished'&&!this.active&&!this.events.pending.length);return;}
  if(document.hidden){this.events.reset();this.events.consume(state);if(this.events.scope+':'+this.events.number!==this.hiddenNumber){this.hiddenNumber=this.events.scope+':'+this.events.number;queueMicrotask(()=>this.onSkip?.());}return;}
  const container=host?document.querySelector('.fight-stage'):document.querySelector('#player-world');
  const scope=[state.roomId,state.match,state.arenaId,state.teams.A.characterId,state.teams.B.characterId].join(':');
  if(this.scope!==scope||this.container!==container){this.clear();this.scope=scope;this.container=container;this.events.consume(state);this.ready=this.load(state);}
  else this.events.consume(state);
  if(state.phase==='lobby')this.cancel();
  else if(this.fallback)this.pumpFallback();
 }
 async load(state) {
  const generation=this.generation;
  const world=ARENA_WORLDS[state.arenaId];
  if(!world){this.fallback=true;this.container.dataset.worldStatus='unavailable';this.container.setAttribute('aria-label','3D environment unavailable');return;}
  this.config=world;this.container.dataset.worldStatus='loading';this.container.setAttribute('aria-label',({library:'Library',trischli:'Trischli','mensa-b':'Mensa B'})[state.arenaId]+': both fighters in the modeled 3D arena');
  const roots=[];
  try {
   for(const url of [world.model,...['A','B'].map(t=>modelFor(state.teams[t].characterId)?.model)]) {
    if(!url)throw Error('Unknown fighter');
    const gltf=url==='mensa-reconstruction'?await createMensa():await loadModel(url);roots.push(gltf);
    if(generation!==this.generation){for(const g of roots)release(g.scene);return;}
   }
   this.scene=new THREE.Scene();this.scene.background=new THREE.Color(state.arenaId==='trischli'?0x151724:0xadb6ad);
   this.environment=roots[0].scene;
   // Exported punctual lighting is kept bounded; one shared key supplies coherent fighter shadows.
   this.environment.traverse(o=>{if(o.isLight)o.intensity=Math.min(o.intensity,12);if(o.isMesh){o.receiveShadow=true;}});
   // Keep exported fixtures but render at most three non-shadow punctual lights on phones.
   const fixtures=[];this.environment.traverse(o=>{if(o.isLight)fixtures.push(o);});fixtures.sort((a,b)=>b.intensity-a.intensity);for(const light of fixtures.slice(3))light.visible=false;
   this.scene.add(this.environment,new THREE.HemisphereLight(0xdceaff,0x4d4940,state.arenaId==='trischli'?1.1:state.arenaId==='library'?1.8:2.0));
   const key=new THREE.DirectionalLight(state.arenaId==='trischli'?0xdee7ff:0xfff0d8,3.3);
   key.position.set(-2,6,-1);key.target.position.set(0,0,-4);key.castShadow=true;key.shadow.mapSize.set(1024,1024);
   Object.assign(key.shadow.camera,{left:-8,right:8,top:8,bottom:-8,near:.1,far:25});key.shadow.bias=-.0004;this.scene.add(key,key.target);
   for(const [i,team] of ['A','B'].entries()) {
    const gltf=roots[i+1],root=gltf.scene;
    // Original cast is 3.9 units tall; use adult metric height, including halo/wings.
    root.scale.setScalar(.52);root.updateMatrixWorld(true);
    const bounds=new THREE.Box3().setFromObject(root);const holder=new THREE.Group();holder.name='fighter-'+team;
    root.position.y-=bounds.min.y;holder.add(root);holder.position.copy(v(world.fighters[i]));
    // glTF export changes Blender's -Y face direction to local +Z.
const other=v(world.fighters[1-i]);holder.rotation.y=Math.atan2(other.x-holder.position.x,other.z-holder.position.z);
    root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=false;o.frustumCulled=false;}});
    this.scene.add(holder);const mixer=new THREE.AnimationMixer(root),actions=new Map(gltf.animations.map(c=>[c.name,mixer.clipAction(c)]));
    this.fighters[team]={root,holder,mixer,actions,characterId:state.teams[team].characterId,clip:null,home:{position:holder.position.clone(),rotation:holder.quaternion.clone(),scale:holder.scale.clone()}};
    isolateHeldAccessories(this.fighters[team]);
    this.fighters[team].envelope=fighterEnvelope(this.fighters[team]);
    this.fighters[team].neutralPose=captureMotionRig(this.fighters[team]).pose;
    this.play(team,state.teams[team].hp===0?'defeat':'idle');
    if(state.teams[team].hp===0){mixer.update(1.5);this.prepareFallen(this.fighters[team]);this.poseFallen(this.fighters[team],1);tintDefeated(this.fighters[team],1);}
   }
   this.renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'low-power'});this.renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.25));
   this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.autoUpdate=false;this.renderer.shadowMap.needsUpdate=true;this.renderer.shadowMap.type=THREE.PCFShadowMap;this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;
   this.camera=new THREE.PerspectiveCamera(49,1,.08,80);this.look=v(world.look);this.overview(true);
   this.canvas=this.renderer.domElement;this.canvas.className='battle-world-canvas';this.canvas.setAttribute('aria-hidden','true');
   this.canvas.addEventListener('webglcontextlost',event=>{if(generation!==this.generation)return;event.preventDefault();cancelAnimationFrame(this.raf);this.cancel();this.fallback=true;this.events.consume(this.state);this.container.dataset.worldStatus='error';this.onSkip?.();});this.canvas.addEventListener('webglcontextrestored',()=>{if(generation!==this.generation)return;const current=this.state;this.clear();if(current)this.sync(current);});this.container.prepend(this.canvas);
   this.badge=document.createElement('span');this.badge.className='world-action-label';this.badge.setAttribute('aria-hidden','true');this.container.append(this.badge);
   this.observer=new ResizeObserver(()=>this.layout());this.observer.observe(this.container);for(const selector of ['.fighter .health','.battle-top','.battle-bottom','.solo-controls'])for(const element of this.container.querySelectorAll(selector))this.observer.observe(element);this.layout();
   this.container.dataset.worldStatus='ready';this.container.dataset.worldArena=state.arenaId;
   this.fallback=false;
   let last=performance.now();const tick=now=>{if(generation!==this.generation)return;this.raf=requestAnimationFrame(tick);if(document.hidden||now-last<1000/30)return;const dt=Math.min((now-last)/1000,.25);last=now;
    for(const [team,f] of Object.entries(this.fighters))if(!this.motion.matches&&team!==this.active?.actor&&!(this.active?.koStartedAt&&team===this.active.target))f.mixer.update(dt);
    // KO dedup: BattleEvents consumes each authoritative result once per room/match.
  if(!this.active&&this.events.pending.length)this.begin(this.events.pending.shift(),now);
    const presentationNow=this.active?this.presentationTime(now):now;
    if(this.active)this.animate(presentationNow);else this.idleCamera(now);
    for(const [team,f] of Object.entries(this.fighters))if(f.koCalibrated&&f.koGroundChecks<3&&
      (this.active?.koStartedAt ? team===this.active.target && (this.motion.matches || performance.now()-this.active.koStartedAt>=1460) : this.state?.teams[team].hp===0)){
      f.koGroundChecks++;
      if(f.koGroundChecks>=2){
       // The body contact was calibrated on actual chest/belly skin. A foot, wing,
       // or dropped prop below that plane must never lift the whole torso again.
       this.poseFallen(f,1);this.renderer.shadowMap.needsUpdate=true;
      }
    }
    if(this.active&&!this.motion.matches)this.renderer.shadowMap.needsUpdate=true;
    if(this.renderer&&this.scene){
      const presentedAt=this.active?.characterId==='trischli-warrior'&&this.active.move==='attack'?performance.now():undefined;
      this.renderer.render(this.scene,this.camera);
      if(this.active){
        const frame={elapsed:presentationNow-this.active.startedAt,tableau:this.motion.matches};
        if(presentedAt!==undefined)frame.presentedAt=presentedAt;
        this.onPresent?.(this.active,frame);
        if(this.active?.koStartedAt&&!this.active.koSoundDone&&!document.hidden){this.active.koSoundDone=true;if(presentationNow-this.active.koStartedAt<=180)this.onKO?.(this.active);}
      }
    }
   };this.raf=requestAnimationFrame(tick);
  } catch(error) {
   for(const g of roots)release(g.scene);if(generation!==this.generation)return;
   const scope=this.scope;this.clear();this.scope=scope;this.fallback=true;this.events.consume(this.state);this.container.dataset.worldStatus='error';queueMicrotask(()=>this.onSkip?.());this.container.setAttribute('aria-label','3D arena unavailable. Health and commands still work.');
   console.warn('Arena load failed',error);
  }
 }
 layout(){
  if(!this.renderer)return;const w=this.container.clientWidth,h=Math.max(this.container.clientHeight,1);
  this.renderer.setSize(w,h);this.camera.aspect=w/h;
  // Frame within the visible region between the actual top and bottom HUD.
  const host=this.container.classList.contains('fight-stage'),origin=this.container.getBoundingClientRect();
  const top=[...this.container.querySelectorAll('.fighter .health,.battle-top')].filter(el=>el.getClientRects().length);
  const bottom=[...this.container.querySelectorAll('.battle-bottom,.solo-controls')].filter(el=>el.getClientRects().length);
  const topEdge=top.length?Math.max(...top.map(el=>el.getBoundingClientRect().bottom-origin.top))+8:0;
  const bottomEdge=bottom.length?Math.min(...bottom.map(el=>el.getBoundingClientRect().top-origin.top))-8:h;
  this.frameTop=host?1-2*topEdge/h:.84;this.frameBottom=host||bottom.length?1-2*bottomEdge/h:-.78;
  const result=this.container.querySelector('.battle-bottom');
  if(result)this.container.style.setProperty('--battle-results-height',result.offsetHeight+'px');
  const controls=this.container.querySelector('.solo-controls');
  if(controls)this.container.style.setProperty('--battle-controls-height',controls.hidden?'0px':controls.offsetHeight+'px');
  if(this.active&&this.camera)this.active.koStartedAt?this.overview(true):this.direct((performance.now()-this.active.startedAt)/this.active.ability.duration);else this.idleCamera(performance.now());
 }
 play(team,clip){const f=this.fighters[team],a=f?.actions.get(clip);if(!a)return;if(clip==='idle'&&f.clip==='idle')return;
  if(!f.onClipFinished){f.onClipFinished=event=>{if(event.action===f.current&&f.clip==='hit')this.play(team,'idle');};f.mixer.addEventListener('finished',f.onClipFinished);}
  const old=f.current;a.reset().setEffectiveWeight(1).setEffectiveTimeScale(1).setLoop(clip==='idle'?THREE.LoopRepeat:THREE.LoopOnce,clip==='idle'?Infinity:1);a.clampWhenFinished=clip!=='idle';a.play();if(old&&old!==a)a.crossFadeFrom(old,.1,false);f.current=a;f.clip=clip;}
 overview(snap=false){if(!this.camera||!this.config)return;this.goal=v(this.config.overview);this.goalLook=v(this.config.look);if(snap)this.frame(this.goal,this.goalLook);}
 frame(position,look){
  this.camera.position.copy(position);this.look.copy(look);
  // Framing tracks measured health, status, and action controls.
  this.camera.lookAt(this.look);this.camera.updateMatrixWorld(true);
  const host=this.container?.classList.contains('fight-stage');
  const inverse=this.camera.matrixWorldInverse,top=this.frameTop??(host?.43:.84),bottom=this.frameBottom??-.78;
  let tangent=Math.tan(THREE.MathUtils.degToRad(24/2)),minY=Infinity,maxY=-Infinity;
  const framePoints=[];
  for(const f of Object.values(this.fighters)){
   const box=f.envelope||new THREE.Box3().setFromObject(f.holder);
   if(box.isEmpty())continue;
   let points=f.framePoints||[box.min,box.max];
   if(this.active?.celebrationStartedAt&&f===this.fighters[this.active.actor]&&f.celebrationFrames){
    // Bracket the current pose with premeasured jump/turn bounds, never scan skin on RAF.
    const frames=f.celebrationFrames,time=f.celebrationTime??0;
    let next=frames.findIndex(sample=>sample.time>=time);if(next<0)next=frames.length-1;
    const bounds=frames[Math.max(0,next-1)].box.clone().union(frames[next].box);
    if(this.motion.matches)bounds.union(f.reducedCelebrationBox);
    bounds.expandByScalar(.12);
    points=[];for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z])points.push(new THREE.Vector3(x,y,z));
   }
   if(this.choreography&&!this.motion.matches){
    f.holder.updateMatrixWorld(true);const live=fighterBounds(f.holder).expandByScalar(.07),corners=[];
    for(const x of [live.min.x,live.max.x])for(const y of [live.min.y,live.max.y])for(const z of [live.min.z,live.max.z])corners.push(new THREE.Vector3(x,y,z));
    const blend=this.choreography.weight;points=[...corners,...corners.map((p,i)=>p.clone().lerp(points[i]||p,1-blend))];
    // Hold both bodies for offensive actions: a prop crossing the aisle must never pull the camera off its source.
    const own=f===this.fighters[this.active.actor],self=this.active.actor===this.active.target;
    const presence=self?(own?1:0):1;
    if(presence<1)points=points.map(p=>p.clone().lerp(this.choreography.focus,blend*(1-presence)));

   }
   framePoints.push(...points);
  }
  if(this.fx?.visible&&!this.motion.matches){for(const part of Object.values(this.fx.userData.parts)){if(!part.visible)continue;const box=new THREE.Box3().setFromObject(part);if(box.isEmpty())continue;box.expandByScalar(.04);for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z])framePoints.push(new THREE.Vector3(x,y,z));}}
  if(this.cinematic?.group.visible&&!this.motion.matches)framePoints.push(...this.cinematic.framePoints);
  this.framingPoints=framePoints;
  for(const point of framePoints){
    const p=point.clone().applyMatrix4(inverse),depth=Math.max(.1,-p.z);
    tangent=Math.max(tangent,Math.abs(p.x)/(depth*this.camera.aspect*.88));
    minY=Math.min(minY,p.y/depth);maxY=Math.max(maxY,p.y/depth);
  }
  const hasBounds=Number.isFinite(minY);
  if(hasBounds)tangent=Math.max(tangent,(maxY-minY)/(top-bottom));
  this.camera.fov=THREE.MathUtils.radToDeg(2*Math.atan(tangent));
  // Off-axis framing uses the space below health cards without tilting down onto heads or cropping feet.
  const shift=hasBounds?(top+bottom)/2-(minY+maxY)/(2*tangent):0;
  this.camera.setViewOffset(this.camera.aspect,1,0,shift/2,this.camera.aspect,1);
 }
 direct(t){
  if(this.motion.matches){this.overview(true);return;}
  const shot=actionCamera(this.config,this.active,t,this.camera.aspect);
  if(this.choreography){
   const follow=this.choreography.focus,weight=this.choreography.weight;
   shot.look.lerp(follow,(this.active.actor===this.active.target?.65:.25)*weight);
  }
  this.goal=shot.position;this.goalLook=shot.look;this.canvas.dataset.camera=shot.phase;
  if(this.active.returnFrom&&t<this.active.ability.launch){const blend=ease(t/this.active.ability.launch);shot.position.lerp(this.active.returnFrom,1-blend);}
  // Short forward punch, fitted again to protect both bodies and trajectories.
  const contact=this.cinematic?.state?.contact,age=t-contact;
  if(Number.isFinite(contact)&&age>=0&&age<.10){const punch=Math.sin(Math.PI*age/.10)*.16;shot.position.addScaledVector(shot.look.clone().sub(shot.position).normalize(),punch);}
  this.frame(shot.position,shot.look);
  // One scene-only shake, never a second CSS/HUD layer; refit after displacement.
  if(Number.isFinite(contact)&&age>0&&age<.09){const a=(1-age/.09)*.012;shot.position.x+=Math.sin(age*310)*a;shot.look.x+=Math.sin(age*310)*a;shot.position.y+=Math.sin(age*420)*a*.5;shot.look.y+=Math.sin(age*420)*a*.5;this.frame(shot.position,shot.look);}
 }
 idleCamera(now){
  if(!this.camera||!this.config)return;
  if(this.motion.matches||this.state?.phase!=='running'){this.overview(true);return;}
  const team=this.state.turn?.team||'A', key=this.state.turn?.id;
  if(!this.selection||this.selection.key!==key)this.selection={key,startedAt:now,from:this.camera.position.clone(),look:this.look.clone()};
  const shot=selectionCamera(this.config,team,this.camera.aspect),t=ease((now-this.selection.startedAt)/650);
  this.frame(this.selection.from.clone().lerp(shot.position,t),this.selection.look.clone().lerp(shot.look,t));
  this.canvas.dataset.camera=shot.phase;
 }
 pumpFallback(){
  if(this.active||!this.events.pending.length)return;
  const event=this.events.pending.shift();this.active=event;
  if(this.container){this.fallbackLabel=document.createElement('span');this.fallbackLabel.className='world-action-label';this.fallbackLabel.textContent=event.ability.label;this.container.append(this.fallbackLabel);}
  // Full Dance Off ages from label creation, not its first possibly delayed RAF.
  if(event.characterId==='trischli-warrior'&&event.move==='attack')event.startedAt=performance.now();
  const generation=this.generation;
  if(this.container)this.fallbackRaf=requestAnimationFrame(()=>{if(generation===this.generation&&this.active===event&&!event.koStartedAt&&!document.hidden)this.onPresent?.(event,{fallback:true,...(event.characterId==='trischli-warrior'&&event.move==='attack'?{presentedAt:event.startedAt}:{})});});
  // Each tail starts on its own actual presented frame, even after a late timer.
  const tail=(phase,duration,next)=>{
   this.fallbackRaf=requestAnimationFrame(()=>{
    if(generation!==this.generation||this.active!==event||(typeof document!=='undefined'&&document.hidden))return;
    const first=performance.now();
    if(phase==='ko'){
     event.koStartedAt=first;this.container.dataset.koLoser=event.target;
     this.fallbackLabel.textContent='K.O.!';this.fallbackLabel.classList.add('ko-slam');this.onKOStart?.(event);
     this.onKO?.(event);event.koSoundDone=true;
    }else{
     event.celebrationStartedAt=first;this.container.dataset.winPhase='jump';
     this.fallbackLabel.classList.remove('ko-slam');this.fallbackLabel.textContent='';this.fallbackLabel.style.setProperty('--win-label-left',event.actor==='A'?'73%':'27%');
     this.fallbackCueTimer=setTimeout(()=>{
      if(generation!==this.generation||this.active!==event||(typeof document!=='undefined'&&document.hidden))return;
      this.container.dataset.winPhase='landing';this.fallbackLabel.textContent='SIUUU!';this.fallbackLabel.classList.add('win-siuuu');
      if(!event.celebrationLandingDone){event.celebrationLandingDone=true;this.onCelebrationLanding?.(event);}
     },CELEBRATION_LANDING);
    }
    this.fallbackTimer=setTimeout(()=>{
     if(generation!==this.generation||this.active!==event||(typeof document!=='undefined'&&document.hidden))return;
     if(next)next();else{this.finish();this.onComplete?.(event);this.pumpFallback();}
    },duration);
   });
  };
  this.fallbackTimer=setTimeout(()=>{
   if(generation!==this.generation||this.active!==event||(typeof document!=='undefined'&&document.hidden))return;
   if(event.defeated)tail('ko',KO_DURATION,()=>tail('celebration',CELEBRATION_DURATION));
   else{this.finish();this.onComplete?.(event);this.pumpFallback();}
  },event.ability.duration);
 }
 begin(event,now){
  if(this.active)this.finish();
  const returnFrom=this.selection?this.camera.position.clone():null;this.selection=null;
  this.active={...event,startedAt:now,hit:false,returnFrom};
  for(const f of Object.values(this.fighters)){restoreFighter(f);f.home??={position:f.holder.position.clone(),rotation:f.holder.quaternion.clone(),scale:f.holder.scale.clone()};}
  const actor=this.fighters[event.actor];actor.mixer.stopAllAction();actor.current=null;actor.clip=null;actor.sampledPose=null;this.play(event.actor,'idle');actor.current.time=0;actor.mixer.update(0);actor.motionRig=captureMotionRig(actor);actor.hiddenProps=[];for(const o of isolateHeldAccessories(actor)){actor.hiddenProps.push([o,o.visible]);o.visible=false;}actor.root.traverse(o=>{if(o.isMesh&&['warm note paper','annotation blue','red marking ink'].includes(o.material?.name)){actor.hiddenProps.push([o,o.visible]);o.visible=false;}});
  this.badge.textContent=event.ability.label;this.canvas.dataset.action=event.id;this.canvas.dataset.worldMove=event.move;this.canvas.dataset.actor=event.actor;
  this.fx=createMoveProps(event.ability.label,event.ability.color);if(this.fx.userData.recipe.gesture==='undress')prepareGarment(actor);if(this.fx.userData.recipe.prop==='hood')prepareHood(actor);this.scene.add(this.fx);this.fx.visible=false;this.propRotation=this.camera.quaternion.clone();this.releasePoint=null;this.contactPoint=null;const receiver=this.fighters[event.target];this.contactTop=receiver.envelope?.max.y??new THREE.Box3().setFromObject(receiver.holder,true).max.y;
  choreograph(this,this.fx.userData.recipe.mode==='melee'?.46:event.ability.launch);this.releasePoint=this.fx.userData.release.clone();
  const contact=event.actor===event.target?{point:this.fx.userData.destination.clone(),normal:new THREE.Vector3(0,1,0),surface:false}:receiverContact(receiver,this.releasePoint);this.contactPoint=contact.point;this.contactNormal=contact.normal;this.contactSurface=contact.surface;
  if(CINEMATIC_MOVES[event.ability.label]){this.cinematic=new CinematicCombat(event.ability.label,this.fx);this.scene.add(this.cinematic.group);}
  this.animate(now);
 }
 // Sample the existing semantic pose once if RAF crosses it, even across the end.
 // Never move startedAt: the next frame resumes the original absolute timeline.
 presentationTime(now){
  const e=this.active;if(!e||this.motion.matches)return now;
  if(e.markerSampled){
   // Stamps have an audible local press, then a separate visible recipient contact.
   const phase=this.cinematic?.recipe.contact??e.ability.impact,contact=e.startedAt+phase*e.ability.duration;
   if(this.cinematic&&!e.receiverSampled&&phase!==e.markerPhase&&now>=contact){e.receiverSampled=true;e.receiverTime=contact;e.receiverPhase=phase;return contact;}
   return now;
  }
  const phase=actionSoundTiming(e.move,e.characterId+':'+e.move).phase,marker=e.startedAt+phase*e.ability.duration;
  if(now<marker)return now;
  e.markerSampled=true;e.markerTime=marker;e.markerPhase=phase;return marker;
 }
 animate(now){
  const e=this.active;if(!e)return;
  if(e.koStartedAt){
   if(e.celebrationStartedAt){
    const elapsed=Math.max(0,now-e.celebrationStartedAt);
    this.poseCelebration(this.fighters[e.actor],elapsed);
    this.container.dataset.winPhase=elapsed<CELEBRATION_LANDING?'jump':'landing';
    this.badge.textContent=elapsed>=CELEBRATION_LANDING?'SIUUU!':'';
    this.badge.classList.toggle('win-siuuu',elapsed>=CELEBRATION_LANDING);this.badge.style.setProperty('--win-label-left',e.actor==='A'?'73%':'27%');
    if(!e.celebrationLandingDone&&elapsed>=CELEBRATION_LANDING&&!(typeof document!=='undefined'&&document.hidden)){e.celebrationLandingDone=true;this.onCelebrationLanding?.(e);}
    this.overview(true);
    if(elapsed>=CELEBRATION_DURATION){
     if(e.celebrationEndFrame){this.finish(true);this.onComplete?.(e);}
     else e.celebrationEndFrame=true;
    }
   }else{
    const elapsed=Math.max(0,now-e.koStartedAt);
    this.poseKnockout(this.fighters[e.target],Math.min(elapsed,KO_DURATION));
    tintDefeated(this.fighters[e.target],this.motion.matches?1:ease(elapsed/1400));
    this.container.dataset.koPhase=koPhase(elapsed);this.overview(true);
    if(elapsed>=KO_DURATION){
     if(e.koEndFrame){
      delete this.container.dataset.koPhase;
      this.badge.classList.remove('ko-slam');this.badge.textContent='';
      const preparingAt=performance.now();
      this.prepareCelebration(this.fighters[e.actor],this.fighters[e.target]);
      this.poseCelebration(this.fighters[e.actor],0);
      // Preparation can take several frames on a phone; the full victory begins after it.
      e.celebrationStartedAt=now+(performance.now()-preparingAt);this.container.dataset.winPhase='jump';this.overview(true);
     }else e.koEndFrame=true;
    }
   }
   return;
  }
  const t=now===e.markerTime?e.markerPhase:now===e.receiverTime?e.receiverPhase:THREE.MathUtils.clamp((now-e.startedAt)/e.ability.duration,0,1),target=this.fighters[e.target];
  this.choreography=choreograph(this,t);
  this.cinematic?.update(this.anchors,this.motion.matches);
  if(t>=(this.cinematic?.recipe.contact??e.ability.impact)&&!e.hit){e.hit=true;if(e.actor!==e.target){this.play(e.target,e.defeated?'defeat':'hit');if(e.defeated)target.current?.setDuration(e.ability.duration*(1-e.ability.impact)/1000);if(this.motion.matches)target.mixer.update(e.defeated?1.5:.35);}}
  this.direct(t);
  if(t>=1){
   if(e.defeated){
    if(target.current){target.current.time=target.current.getClip().duration;target.mixer.update(0);}
    this.prepareFallen(target);
    // Freeze the winner in its neutral sampled pose before the full KO begins.
    const winner=this.fighters[e.actor];for(const [bone,p,q,scale] of winner.motionRig.pose){bone.position.copy(p);bone.quaternion.copy(q);bone.scale.copy(scale);}
    restoreFighter(winner);e.koStartedAt=now;
    this.badge.textContent='K.O.!';this.badge.classList.add('ko-slam');this.onKOStart?.(e);this.container.dataset.koPhase='stagger';
    if(this.motion.matches){this.poseFallen(target,1);tintDefeated(target,1);}
    this.fx.visible=false;if(this.cinematic)this.cinematic.group.visible=false;this.choreography=null;this.overview(true);return;
   }
   this.finish();this.onComplete?.(e);
  }
 }
 prepareCelebration(f,loser){
  f.winDirection=loser.home.position.clone().sub(f.home.position).setY(0).normalize();
  const dust=new THREE.Group(),geometry=new THREE.SphereGeometry(.055,6,4),material=new THREE.MeshBasicMaterial({color:0xd6c5a6,transparent:true,opacity:.72,depthWrite:false});
  for(let i=0;i<8;i++){const particle=new THREE.Mesh(geometry,material);particle.userData.angle=i*Math.PI/4;dust.add(particle);}
  this.scene.add(dust);this.winDust=dust;dust.visible=false;
  // Sample exact skinned bounds once on KO→victory, including translation, half-spin and peak jump.
  // Adjacent samples are bracketed in frame(); no per-frame vertex walk.
  f.celebrationFrames=[0,250,500,750,850,900,950,1050,1300,1600,2000].map(time=>{
   this.poseCelebration(f,time,false);return {time,box:fighterBounds(f.holder)};
  });
  // Reduced motion can be toggled at any point: its audience-facing pose must be in every bracket.
  this.poseCelebration(f,1000,true);f.reducedCelebrationBox=fighterBounds(f.holder);
  this.poseCelebration(f,0);
 }
 poseCelebration(f,elapsed,reduced=this.motion.matches){
  f.celebrationTime=THREE.MathUtils.clamp(elapsed,0,CELEBRATION_POSE_DURATION);
  const t=f.celebrationTime/CELEBRATION_POSE_DURATION;
  for(const [bone,p,q,scale] of f.motionRig.pose){bone.position.copy(p);bone.quaternion.copy(q);bone.scale.copy(scale);}
  restoreFighter(f);
  f.holder.position.addScaledVector(f.winDirection,reduced?0:.34*ease(t/.25));
  const flight=reduced?0:Math.sin(Math.PI*THREE.MathUtils.clamp((t-.25)/.40,0,1));
  f.holder.position.y+=.72*flight;
  f.holder.quaternion.copy(f.home.rotation).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI*(reduced?0:ease((t-.25)/.40))));
  // Complete the half-spin in the air; only the grounded settle turns toward the audience.
  if(reduced||t>.65){
   const audience=Math.atan2(this.camera.position.x-f.holder.position.x,this.camera.position.z-f.holder.position.z);
   const forward=new THREE.Vector3(0,0,1).applyQuaternion(f.holder.quaternion);
   const delta=THREE.MathUtils.euclideanModulo(audience-Math.atan2(forward.x,forward.z)+Math.PI,2*Math.PI)-Math.PI;
   f.holder.rotateY(delta*(reduced?1:ease((t-.65)/.13)));
  }
  if(!reduced&&t<.25)for(const [i,side] of ['left','right'].entries()){
   const step=plantedStep(.34*ease(t/.25),.34,i),goal=f.motionRig.feet[i].position.clone().addScaledVector(f.winDirection,step.distance);
   goal.y+=step.lift;
   solveLimb(f,side,'leg',goal,goal.clone().add(new THREE.Vector3(0,.35,-.2)),f.motionRig.feet[i].rotation);
  }
  const pose=reduced?1:ease((t-.56)/.09);
  rigOffset(f,'chest',-.09*pose);rigOffset(f,'head',-.08*pose);
  if(pose)for(const [i,side] of ['left','right'].entries()){
   const sign=side==='left'?-1:1;
   const hand=f.motionRig.hands[i].clone().lerp(new THREE.Vector3(sign*1.04,.68,.08),pose);
   solveLimb(f,side,'arm',f.holder.localToWorld(hand),f.holder.localToWorld(new THREE.Vector3(sign*.65,1.0,-.18)));
  }
  if(pose)for(const [i,side] of ['left','right'].entries()){
   const sign=side==='left'?-1:1,foot=f.root.getObjectByName(side+'foot');if(!foot)continue;
   const goal=foot.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(sign*.18*pose,0,0).applyQuaternion(f.holder.quaternion));
   goal.y=f.motionRig.feet[i].position.y;
   solveLimb(f,side,'leg',goal,goal.clone().add(new THREE.Vector3(sign*.1,.35,-.15)));
  }
  if(this.winDust){
   this.winDust.visible=!reduced&&t>=.65&&t<.91;
   this.winDust.position.copy(f.home.position).addScaledVector(f.winDirection,.34);
   for(const particle of this.winDust.children){const u=(t-.65)/.26,a=particle.userData.angle;
    particle.position.set(Math.cos(a)*(.10+.42*u),.06+.18*u,Math.sin(a)*(.10+.42*u));particle.scale.setScalar(1-u);
   }
  }
 }
 prepareFallen(f){
  f.koPose=captureMotionRig(f).pose;f.mixer.stopAllAction();f.current=null;f.clip='defeat';
  f.koFloorLift=0;f.koLockedFloorLift=0;f.koBodyDrop=0;f.koHeadAdjustment=0;f.koProps=null;f.koCalibrated=false;f.koGroundChecks=0;fallenPose(f,0);
 }
 poseKnockout(f,elapsed){
  if(this.motion.matches){this.poseFallen(f,1);return;}
  const fall=ease((elapsed-800)/600),kneel=ease((elapsed-200)/480)*(1-ease((elapsed-850)/550));
  this.poseFallen(f,fall);
  const joint=(name,angle)=>{const bone=f.root.getObjectByName(name);if(bone)bone.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),angle));};
  joint('spine',.32*kneel+.12*(1-ease(elapsed/350)));
  joint('chest',.18*kneel);joint('head',-.13*kneel);
  for(const side of ['left','right']){joint(side+'thigh',(side==='left'?-1.17:-.8)*kneel);joint(side+'shin',2.23*kneel);}
  f.holder.position.y-=.55*kneel;
 }
 poseFallen(f,amount){
  if(amount>0&&!f.koCalibrated){
   // Measure after the defeat mixer relinquishes its pose, not during its last update.
   fallenPose(f,1);const low=fighterBounds(f.holder).min.y;
   // Skinned bind offsets differ between loaded defeat poses and live mixer handoff.
   f.koFloorLift=.1;fallenPose(f,1);const slope=(fighterBounds(f.holder).min.y-low)/.1;
   f.koFloorLift=Math.max(-1.1,Math.min(.8,((this.config?.floor??0)-low+.025)/(Math.abs(slope)>.1?slope:1)));
   fallenPose(f,1);const body=koBodyContact(f),floor=this.config?.floor??0;
   f.koBodyDrop=THREE.MathUtils.clamp(Math.max(body.spine,body.chest)-floor-.035,0,.8);
   // Native head bind poses are shared except the free-rider's lower prone profile.
   f.koHeadAdjustment=f.characterId==='free-rider'?0:.3;
   f.koLockedFloorLift=f.koFloorLift;f.koCalibrated=true;
  }
  fallenPose(f,amount);
 }
 skipKO(){
  const e=this.active;if(!e?.koStartedAt)return false;
  const loser=this.fighters[e.target];if(loser){this.poseFallen(loser,1);tintDefeated(loser,1);}this.finish(true);this.onComplete?.(e);return true;
 }
 finish(preserveKO=false){this.cinematic?.dispose();this.cinematic=null;this.anchors=null;this.contactNormal=null;this.contactSurface=null;for(const f of Object.values(this.fighters)){if(preserveKO&&f===this.fighters[this.active?.target]){for(const [mesh,visible] of f.hiddenProps||[])mesh.visible=visible;f.hiddenProps=null;continue;}restoreHood(f);restoreGarment(f);for(const [mesh,visible]of f.hiddenProps||[])mesh.visible=visible;f.hiddenProps=null;restoreFighter(f);for(const {mesh,original} of f.koProps||[]){mesh.geometry.dispose();mesh.geometry=original;}f.koProps=null;f.sampledPose=null;f.koPose=null;f.koFloorLift=0;f.koLockedFloorLift=0;f.koBodyDrop=0;f.koHeadAdjustment=0;f.koCalibrated=false;f.koGroundChecks=0;if(f.koMaterials)tintDefeated(f,0);if(f.clip!=='defeat'){f.mixer.stopAllAction();f.current=null;f.clip=null;f.mixer.update(0);} }if(this.winDust){this.scene?.remove(this.winDust);release(this.winDust);this.winDust=null;}for(const f of Object.values(this.fighters)){f.winDirection=null;f.celebrationFrames=null;f.reducedCelebrationBox=null;}this.choreography=null;this.releasePoint=null;this.contactPoint=null;this.contactTop=null;this.propRotation=null;clearTimeout(this.fallbackTimer);clearTimeout(this.fallbackCueTimer);if(this.fallbackRaf)cancelAnimationFrame(this.fallbackRaf);this.fallbackRaf=null;this.fallbackLabel?.remove();this.fallbackLabel=null;this.badge?.classList?.remove('ko-slam','win-siuuu');if(this.container?.dataset){delete this.container.dataset.koPhase;delete this.container.dataset.koLoser;delete this.container.dataset.winPhase;}this.selection=null;if(this.fx){this.scene?.remove(this.fx);release(this.fx);this.fx=null;}this.active=null;for(const [team,f]of Object.entries(this.fighters))if(f.clip!=='defeat'){this.play(team,'idle');f.mixer.update(0);}if(this.badge)this.badge.textContent='';if(this.canvas){this.canvas.dataset.camera='overview';delete this.canvas.dataset.action;}this.overview(true);if(this.renderer)this.renderer.shadowMap.needsUpdate=true;}
 cancel(preserveTail=false){this.onCancel?.({preserveTail});this.events.reset();this.finish();for(const [t,f] of Object.entries(this.fighters))this.play(t,this.state?.teams[t].hp===0?'defeat':'idle');}
 disconnect(){this.cancel();if(this.state)this.events.consume(this.state);}
 clear(preserveTail=false){this.fallback=false;this.generation++;cancelAnimationFrame(this.raf);this.cancel(preserveTail);this.observer?.disconnect();for(const f of Object.values(this.fighters)){f.mixer.stopAllAction();f.mixer.uncacheRoot(f.root);}release(this.scene);this.renderer?.dispose();this.renderer?.forceContextLoss();this.canvas?.remove();this.badge?.remove();if(this.container)delete this.container.dataset.worldStatus;this.renderer=null;this.scene=null;this.fighters={};this.scope=null;this.camera=null;}
 dispose(){this.clear();this.motion.removeEventListener('change',this.onMotion);document.removeEventListener('visibilitychange',this.onHide);window.removeEventListener('pagehide',this.onPage);}
}


// Presentation recipes only. Existing semantic props and audio remain the source of identity.
export const CINEMATIC_MOVES = Object.freeze({
 'Golden Chalk': {color:0xffd766,accent:0xffffff,shape:'script',smoke:.24},
 'Full Marks': {color:0xffbd32,accent:0xfff7cf,shape:'seal',smoke:.36},
 'Copy / Paste': {color:0x72e6ff,accent:0xffffff,shape:'sheets',smoke:.18},
 'AI Slop': {color:0xb783ff,accent:0x80ffd1,shape:'tangle',smoke:.46},
 'Formula': {color:0x76ffb5,accent:0xe2fff2,shape:'lattice',smoke:.16},
 'A+': {color:0xffce50,accent:0xffffff,shape:'star',smoke:.28},
 'Bad Luck': {color:0x9b91ff,accent:0xdde9ff,shape:'lightning',smoke:.65},
 'Skip Maths A Lecture': {color:0x8ad1ef,accent:0xfff4d6,shape:'escape',smoke:.38},
 'Dance Off': {color:0xff63ce,accent:0x70edff,shape:'beat',smoke:.22,contact:.58},
 'Throw a Beer': {color:0xffb82e,accent:0xfff0bd,shape:'splash',smoke:.42},
 'Red Pen': {color:0xff454e,accent:0xffd8bb,shape:'slash',smoke:.25},
 'Failed': {color:0xff334d,accent:0xffbb84,shape:'verdict',smoke:.48}
});
export const CINEMATIC_BUDGET = Object.freeze({sparks:72,smoke:16,trailSegments:28,arcSegments:24,lights:1,drawCalls:9});
const clamp=THREE.MathUtils.clamp;
const smooth=(a,b,t)=>{const u=clamp((t-a)/(b-a),0,1);return u*u*(3-2*u);};
export function cinematicPhase(recipe,t,release,impact=.59){
 const contact=recipe.contact??impact,age=(t-contact)*2.2;
 return {contact,age,charge:smooth(.035,release,t)*(1-smooth(release,release+.035,t)),
  travel:clamp((t-release)/(contact-release),0,1),
  burst:t>=contact?Math.exp(-Math.max(0,age)*7)*(1-smooth(.82,1,t)):0,
  aftermath:t>=contact?(1-Math.exp(-age*12))*Math.exp(-age*3)*(1-smooth(.89,1,t)):0};
}
function smokeTexture(){
 const n=32,data=new Uint8Array(n*n*4);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const dx=(x+0.5)/n*2-1,dy=(y+0.5)/n*2-1,r=Math.hypot(dx,dy),i=(y*n+x)*4;
  data[i]=data[i+1]=data[i+2]=255;
  data[i+3]=Math.round(170*Math.max(0,1-r)**2*(.78+.22*Math.sin(x*.83+y*.71)));
 }
 const texture=new THREE.DataTexture(data,n,n);texture.needsUpdate=true;return texture;
}
function buffer(count){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(count*3),3).setUsage(THREE.DynamicDrawUsage));return g;}
function point(g,i,p){g.attributes.position.setXYZ(i,p.x,p.y,p.z);}
const vector=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);

// One action owns every resource; bounded analytic particles never accumulate between actions.
export class CinematicCombat {
 constructor(label,props){
  this.emissive=new Map();props?.traverse(o=>{for(const m of o.material?(Array.isArray(o.material)?o.material:[o.material]):[])if(m.emissive&&!this.emissive.has(m))this.emissive.set(m,m.emissiveIntensity);});
  this.recipe=CINEMATIC_MOVES[label];if(!this.recipe)throw Error('Not an offensive cinematic: '+label);
  const r=this.recipe;this.group=new THREE.Group();this.group.name=label+' / cinematic';this.group.visible=false;
  const basic=(color,opacity=1)=>new THREE.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,forceSinglePass:true});
  this.sparks=new THREE.Points(buffer(CINEMATIC_BUDGET.sparks),new THREE.PointsMaterial({color:r.accent,size:r.shape==='sheets'?.055:.038,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
  this.smoke=new THREE.Points(buffer(CINEMATIC_BUDGET.smoke),new THREE.PointsMaterial({color:r.color,map:smokeTexture(),size:.45,transparent:true,opacity:0,depthWrite:false}));
  this.trail=new THREE.Mesh(buffer(CINEMATIC_BUDGET.trailSegments*6),basic(r.color));
  this.arcs=new THREE.LineSegments(buffer(CINEMATIC_BUDGET.arcSegments*2),new THREE.LineBasicMaterial({color:r.accent,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
  this.flash=new THREE.Mesh(new THREE.SphereGeometry(.12,12,8),basic(r.accent));
  this.halo=new THREE.Mesh(new THREE.SphereGeometry(.18,12,8),basic(r.color,.2));
  this.rings=[0,1].map(()=>new THREE.Mesh(new THREE.TorusGeometry(1,.018,5,40),basic(r.color)));
  this.light=new THREE.PointLight(r.color,0,4.5,2);this.light.castShadow=false;
  this.group.add(this.sparks,this.smoke,this.trail,this.arcs,this.flash,this.halo,...this.rings,this.light);
  for(const o of [this.sparks,this.smoke,this.trail,this.arcs])o.frustumCulled=false;
  this.bounds=new THREE.Box3();this.framePoints=[];
 }
 update({t,releaseAt,impact,emitter,origin,destination,projectile,path,localContact,cloud,floor,normal},reduced=false){
  const r=this.recipe,p=cinematicPhase(r,t,releaseAt,impact),contact=p.contact;
  this.state=p;this.group.visible=t>.025&&t<1;
  if(!this.group.visible)return;
  // Reduced motion is a stationary, low-luminance contact tableau: no flashes, light or shake.
  const charge=reduced?0:p.charge,burst=reduced?0:p.burst,after=reduced?0:p.aftermath;
  for(const [material,base]of this.emissive)material.emissiveIntensity=base+charge*.75;
  const center=t<releaseAt?emitter:t<contact?projectile:destination;
  this.light.position.copy(center);this.light.intensity=reduced?0:charge*1.1+burst*4.5;this.light.visible=this.light.intensity>.01;
  this.flash.position.copy(t<releaseAt?emitter:destination);this.flash.scale.setScalar(charge*.7+burst*2.5);this.flash.material.opacity=charge*.36+burst*.80;this.flash.visible=!reduced&&(charge+burst)>.005;
  this.halo.position.copy(center);this.halo.scale.setScalar(reduced?.6:charge*.9+burst*2+after*2.2);this.halo.material.opacity=reduced?.16:charge*.14+burst*.22+after*.10;
  // A stamp's audible local press is separate from its later receiver impact.
  if(localContact&&t>=.385&&t<.46&&!reduced){const press=Math.exp(-(t-.385)*70);this.flash.position.copy(localContact);this.flash.visible=true;this.flash.scale.setScalar(.7*press);this.flash.material.opacity=.65*press;this.light.position.copy(localContact);this.light.intensity=press*2;}
  const axis=destination.clone().sub(origin).normalize(),up=vector(0,1,0),side=vector().crossVectors(axis,up).normalize();
  for(let i=0;i<CINEMATIC_BUDGET.sparks;i++){
   const a=i*2.399963,seed=(i%11)/11,rad=.13+seed*.25;
   let pos;
   if(t<releaseAt){const pull=1-charge*.65;pos=emitter.clone().addScaledVector(side,Math.cos(a+t*7)*rad*pull).addScaledVector(up,Math.sin(a+t*7)*rad*pull).addScaledVector(axis,(seed-.5)*.30*pull);}
   else if(t<contact){const u=Math.max(0,p.travel-(i%12)*.012);pos=path(u).addScaledVector(side,Math.cos(a)*.045).addScaledVector(up,Math.sin(a)*.045);}
   else {const age=Math.min(.32,Math.max(0,p.age)),speed=.55+seed*1.8;pos=destination.clone().addScaledVector(side,Math.cos(a)*age*speed).addScaledVector(up,Math.sin(a)*age*speed+.35*age-1.3*age*age).addScaledVector(axis,(seed*.9-.2)*age);pos.y=Math.max(floor.y+.025,pos.y);}
   point(this.sparks.geometry,i,pos);
  }
  this.sparks.geometry.attributes.position.needsUpdate=true;this.sparks.visible=!reduced;this.sparks.material.opacity=t<releaseAt?charge*.8:t<contact?.7:Math.max(0,1-p.age/1.0)*.9;
  for(let i=0;i<CINEMATIC_BUDGET.smoke;i++){
   const age=Math.max(0,p.age),a=i*2.399963;
   const pos=destination.clone().addScaledVector(side,Math.cos(a)*(.06+age*.35)).addScaledVector(axis,Math.sin(a)*(.06+age*.28));pos.y+=age*(.18+i%3*.09);point(this.smoke.geometry,i,pos);
  }
  this.smoke.geometry.attributes.position.needsUpdate=true;this.smoke.visible=!reduced&&t>=contact;this.smoke.material.opacity=after*r.smoke;this.smoke.material.size=.28+Math.max(0,p.age)*.5;
  // Ribbon samples the frozen production trajectory, not a second decorative flight.
  const n=CINEMATIC_BUDGET.trailSegments,tail=r.shape==='escape'?.10:.28;
  for(let i=0;i<n;i++){
   const u0=clamp(p.travel-tail+tail*i/n,0,1),u1=clamp(p.travel-tail+tail*(i+1)/n,0,1);
   const a=path(u0),b=path(u1),width=(.012+.055*(i+1)/n)*(r.shape==='slash'?1.5:1),edge=side.clone().multiplyScalar(width);
   const verts=[a.clone().sub(edge),a.clone().add(edge),b.clone().add(edge),a.clone().sub(edge),b.clone().add(edge),b.clone().sub(edge)];verts.forEach((v,j)=>point(this.trail.geometry,i*6+j,v));
  }
  this.trail.geometry.attributes.position.needsUpdate=true;this.trail.visible=!reduced&&t>=releaseAt&&t<contact+.07;this.trail.material.opacity=t<contact?.65:.65*(1-smooth(contact,contact+.07,t));
  // Character-specific line grammar: angular maths, tangled AI, lightning, ink slashes or beat rays.
  const arcStart=r.shape==='lightning'&&t>=contact&&cloud?cloud:center;
  for(let i=0;i<CINEMATIC_BUDGET.arcSegments;i++){
   const u=i/CINEMATIC_BUDGET.arcSegments,next=(i+1)/CINEMATIC_BUDGET.arcSegments;
   const at=q=>{
    if(r.shape==='lightning'&&t>=contact)return arcStart.clone().lerp(destination,q).addScaledVector(side,Math.sin(q*53+Math.floor(t*70))*.075*Math.sin(Math.PI*q));
    const angle=q*Math.PI*2,extent=t<releaseAt?.18+charge*.13:.12+Math.max(0,p.age)*1.2;
    if(r.shape==='slash'||r.shape==='script')return center.clone().addScaledVector(side,(q-.5)*extent*2).addScaledVector(up,Math.sin(q*4)*extent);
    if(r.shape==='sheets'||r.shape==='seal'){const edge=q*4,k=Math.min(3,Math.floor(edge)),u=edge-k,corners=[[-1,-1],[1,-1],[1,1],[-1,1],[-1,-1]];return center.clone().addScaledVector(side,THREE.MathUtils.lerp(corners[k][0],corners[k+1][0],u)*extent).addScaledVector(up,THREE.MathUtils.lerp(corners[k][1],corners[k+1][1],u)*extent*(r.shape==='sheets'?1.25:1));}
    if(r.shape==='lattice'){const lane=i%3-1;return center.clone().addScaledVector(side,(q-.5)*extent*2).addScaledVector(up,lane*extent*.6);}
    if(r.shape==='escape')return center.clone().addScaledVector(side,(q-.5)*extent*2).addScaledVector(axis,-q*.3).addScaledVector(up,(i%2?.06:-.06));
    if(r.shape==='tangle')return center.clone().addScaledVector(side,Math.sin(angle*3+t*14)*extent).addScaledVector(up,Math.cos(angle*2+t*11)*extent);
    const radius=extent*((r.shape==='star'||r.shape==='verdict')?(i%2?.5:1):1);
    return center.clone().addScaledVector(side,Math.cos(angle)*radius).addScaledVector(up,Math.sin(angle)*radius);
   };point(this.arcs.geometry,i*2,at(u));point(this.arcs.geometry,i*2+1,at(next));
  }
  this.arcs.geometry.attributes.position.needsUpdate=true;this.arcs.visible=!reduced&&(charge>.03||burst>.03);this.arcs.material.opacity=charge*.55+burst*.8;
  for(const [i,ring]of this.rings.entries()){
   ring.position.copy(reduced?destination:t<releaseAt?emitter:destination);ring.quaternion.setFromUnitVectors(vector(0,0,1),t<releaseAt?axis:normal||axis);
   if(r.shape==='beat'||r.shape==='splash'){ring.position.y=floor.y+.035+i*.012;ring.quaternion.setFromUnitVectors(vector(0,0,1),up);}
   const scale=reduced?.19+i*.07:t<releaseAt?.12+charge*.13+i*.045:Math.min(.9,.10+Math.max(0,p.age)*(i?1.3:1.9));
   ring.scale.setScalar(scale);ring.material.opacity=reduced?.18:t<releaseAt?charge*.35:(burst*.65+after*.3)*(i?.7:1);ring.visible=reduced||ring.material.opacity>.01;
  }
  // The fitted director includes the bounded visual envelope; lights have no geometry.
  this.bounds.makeEmpty();for(const pnt of [emitter,projectile,destination])this.bounds.expandByPoint(pnt);
  this.bounds.expandByScalar(reduced?.26:t<contact?.35:Math.min(.95,.18+Math.max(0,p.age)*1.5));
  this.framePoints.length=0;for(const x of [this.bounds.min.x,this.bounds.max.x])for(const y of [Math.max(floor.y,this.bounds.min.y),this.bounds.max.y])for(const z of [this.bounds.min.z,this.bounds.max.z])this.framePoints.push(vector(x,y,z));
 }
 dispose(){
  for(const [material,base]of this.emissive)material.emissiveIntensity=base;this.emissive.clear();
  this.group.removeFromParent();const geometries=new Set(),materials=new Set(),textures=new Set();
  this.group.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of o.material?(Array.isArray(o.material)?o.material:[o.material]):[]){materials.add(m);if(m.map)textures.add(m.map);}});
  for(const g of geometries)g.dispose();for(const m of materials)m.dispose();for(const t of textures)t.dispose();this.light.dispose();this.group.clear();this.framePoints.length=0;
 }
}
