import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three.module.js';
import { nodes, edges, portraitPositions } from '../public/infrastructure-data.js';
function cameraFor(width,height){
 const aspect=width/height,span=width<600?Math.max(21,10.8/aspect):Math.max(15,25/aspect);
 const camera=new THREE.OrthographicCamera(-span*aspect/2,span*aspect/2,span/2,-span/2,.1,100);
 camera.position.set(0,38,8);camera.lookAt(0,0,1);camera.updateMatrixWorld();return camera;
}
test('both overview cameras frame twelve independent projected hit volumes',()=>{
 for(const [width,height] of [[1300,630],[320,590],[350,590]]){
  const camera=cameraFor(width,height),raycaster=new THREE.Raycaster(),boxes=[];
  for(const node of nodes){
   const pos=width<600?portraitPositions[node.id]:node.position;
   const target=new THREE.Vector3(...pos).add(new THREE.Vector3(0,.75,0));
   const projected=target.clone().project(camera);
   assert.ok(Math.abs(projected.x)<.95&&Math.abs(projected.y)<.95&&Math.abs(projected.z)<1,node.id+' fits '+width);
   const mesh=new THREE.Mesh(new THREE.BoxGeometry(2.1,1.65,1.75));mesh.position.copy(target);mesh.updateMatrixWorld();
   raycaster.setFromCamera(new THREE.Vector2(projected.x,projected.y),camera);
   assert.ok(raycaster.intersectObject(mesh).length,node.id+' raycast');
   const corners=[];
   for(const dx of [-1.05,1.05])for(const dy of [-.75,.9])for(const dz of [-.875,.875])corners.push(new THREE.Vector3(pos[0]+dx,dy,pos[2]+dz).project(camera));
   const box={id:node.id,x1:Math.min(...corners.map(c=>c.x)),x2:Math.max(...corners.map(c=>c.x)),y1:Math.min(...corners.map(c=>c.y)),y2:Math.max(...corners.map(c=>c.y))};
   assert.ok(box.x1>-1&&box.x2<1&&box.y1>-1&&box.y2<1,node.id+' icon bounds');boxes.push(box);
  }
  for(const a of boxes)for(const b of boxes)if(a!==b)assert.ok(a.x2<=b.x1||b.x2<=a.x1||a.y2<=b.y1||b.y2<=a.y1,a.id+' silhouette overlaps '+b.id);
 }
});
test('each edge endpoint is an existing component and direction is meaningful',()=>{
 const ids=new Set(nodes.map(n=>n.id));
 for(const [from,to] of edges){assert.ok(ids.has(from)&&ids.has(to));assert.notEqual(from,to);}
 assert.deepEqual(edges.filter(([a,b])=>a==='laptop'&&b==='verify').length,1);
});

