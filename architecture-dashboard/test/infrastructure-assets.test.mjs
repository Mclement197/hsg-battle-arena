import test from 'node:test';
import http from 'node:http';
function get(url){return new Promise((resolve,reject)=>{http.get(url,{agent:new http.Agent({proxyEnv:{}})},r=>{r.resume();r.on('end',()=>resolve({status:r.statusCode,type:r.headers['content-type']}));}).on('error',reject);});}
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from '../public/vendor/GLTFLoader.js';
import * as THREE from '../public/vendor/three.module.js';
import {edges,routePoints,nodes,portraitPositions} from '../public/infrastructure-data.js';
import {createDashboard} from '../src/server.mjs';
import {fixture} from './fixture.mjs';
test('Blender export contains six broad, bounded readable models without external dependencies',async()=>{
 const bytes=await readFile(new URL('../public/assets/infrastructure.glb',import.meta.url));assert.ok(bytes.length<160000);
 const json=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());assert.equal(json.asset.version,'2.0');assert.ok(!json.images);assert.ok(json.buffers.every(b=>!b.uri));
 const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 for(const id of ['browser','connector','hub','usage','graphs','verify']){const obj=scene.getObjectByName(id);assert.ok(obj,id);const box=new THREE.Box3().setFromObject(obj),size=box.getSize(new THREE.Vector3());assert.ok(size.x>1&&size.z>.65,id+' broad top silhouette');assert.ok(size.x<2.1&&size.z<1.75&&size.y<1.65,id+' inside hit target');obj.traverse(o=>{if(o.isMesh)assert.ok([...o.geometry.attributes.position.array].every(Number.isFinite));});}
});
test('local model and exact loader dependencies served; art and arbitrary models remain private',async t=>{
 const f=await fixture();t.after(f.cleanup);const app=await createDashboard({root:f.root,pollMs:60000});t.after(()=>app.close());const url=await app.listen();
 for(const asset of ['assets/infrastructure.glb','vendor/GLTFLoader.js','vendor/BufferGeometryUtils.js','vendor/SkeletonUtils.js']){const r=await get(url+'/'+asset);assert.equal(r.status,200);if(asset.endsWith('.glb'))assert.match(r.type,new RegExp('model/gltf-binary'));}
 for(const path of ['assets/other.glb','art/infrastructure.blend','art/build-infrastructure.py'])assert.equal((await get(url+'/'+path)).status,404);
});
test('request routing bypasses physical host and lanes avoid unrelated sculptures',()=>{
 assert.equal(edges.some(([a,b,t])=>t==='traffic'&&(a==='laptop'||b==='laptop')),false);
 for(const portrait of [false,true])for(const [a,b] of edges){const points=routePoints(a,b,portrait);for(const node of nodes.filter(n=>n.id!==a&&n.id!==b)){const p=portrait?portraitPositions[node.id]:node.position;for(let i=1;i<points.length;i++){const u=points[i-1],v=points[i],dx=v[0]-u[0],dz=v[2]-u[2],t=Math.max(0,Math.min(1,((p[0]-u[0])*dx+(p[2]-u[2])*dz)/(dx*dx+dz*dz)));assert.ok(Math.hypot(u[0]+t*dx-p[0],u[2]+t*dz-p[2])>1.05,a+' → '+b+' avoids '+node.id);}}}
});
