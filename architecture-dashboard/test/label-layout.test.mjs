import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three.module.js';
import { nodes } from '../public/infrastructure-data.js';
import { packLabels } from '../public/label-layout.js';
import { bubbleCoordinates } from '../public/infrastructure-interactions.js';

// Noto Sans Bold 10px measured by Pillow getlength, rounded UP and inflated 15% for font substitution.
// The browser uses getBoundingClientRect of each real button instead of these fallback dimensions.
const fontWidths=[76,52,76,51,58,63,54,71,49,71,56,58];
function overlaps(a,b){return a.x<b.x+b.w && a.x+a.w>b.x && a.y<b.y+b.h && a.y+a.h>b.y;}
function projected(width,height,position,selected=null){
 const camera=new THREE.PerspectiveCamera(44,width/height,.1,100);camera.position.set(...position);camera.lookAt(.3,0,1.4);camera.updateProjectionMatrix();camera.updateMatrixWorld();
 return nodes.map((node,priority)=>{
  const p=new THREE.Vector3(...node.position);p.y+=1.48;p.project(camera);
  const x=(p.x+1)/2*width,y=(1-p.y)/2*height,corners=[];
  for(const dx of [-1.05,1.05])for(const dy of [0,1.65])for(const dz of [-.875,.875]){
   const v=new THREE.Vector3(node.position[0]+dx,node.position[1]+dy,node.position[2]+dz).project(camera);
   corners.push({x:(v.x+1)/2*width,y:(1-v.y)/2*height});
  }
  const left=Math.min(...corners.map(v=>v.x)),top=Math.min(...corners.map(v=>v.y));
  return {id:node.id,priority,selected:node.id===selected,x,y,w:width<600?Math.min(95,Math.max(44,Math.ceil(fontWidths[priority]*1.15+8))):Math.max(44,Math.ceil(fontWidths[priority]*1.27+14)),h:44,inView:Math.abs(p.x)<=1&&Math.abs(p.y)<=1&&p.z>=-1&&p.z<=1,icon:{x:left,y:top,w:Math.max(...corners.map(v=>v.x))-left,h:Math.max(...corners.map(v=>v.y))-top}};
 });
}
test('projected measured-font fallback: viewport, icon, label and bubble exclusions across camera states',()=>{
 const counts=[];
 for(const [width,height,position] of [[322,420,[25,25,34]],[360,420,[25,25,34]],[1200,680,[16,17,21]],[322,420,[16,17,21]],[322,420,[-15,22,38]],[322,420,[7,13,14]],[1200,680,[-12,18,27]],[1200,680,[7,13,14]]]){
  const items=projected(width,height,position);
  for(const expanded of [false,true]){
   const anchor=items[5],w=width<600?Math.min(290,width-16):320,h=width<600?310:380;
   const coords=bubbleCoordinates({left:0,top:0,width,height},{left:anchor.x-22,top:anchor.y-22,width:44,height:44,bottom:anchor.y+22},w,h);
   const bubble=expanded?{...coords,w,h}:null;
   const selected=bubble ? nodes[5].id:null;
   const candidates=items.map(i=>({...i,selected:i.id===selected}));
   const reserved=[{x:12,y:12,w:width<600?185:240,h:30},{x:12,y:height-38,w:width<600?240:360,h:30},...(bubble?[bubble]:[])];
   const packed=packLabels(candidates,width,height,reserved),shown=[...packed.values()].filter(Boolean);
   counts.push(`${width}x${height} ${position.join(',')} ${bubble?'expanded':'closed'}: ${shown.length}/12`);
   assert.equal(packed.size,12);
   for(const box of shown){assert.ok(box.w>=44&&box.h>=44);assert.ok(box.x>=5&&box.y>=5&&box.x+box.w<=width-5&&box.y+box.h<=height-5);}
   for(let i=0;i<shown.length;i++){
    for(let j=i+1;j<shown.length;j++)assert.equal(overlaps(shown[i],shown[j]),false,JSON.stringify({width,height,position,bubble,i,j}));
    for(const item of candidates.filter(i=>i.inView))assert.equal(overlaps(shown[i],item.icon),false,item.id+' sculpture occluded');
    for(const obstacle of reserved)assert.equal(overlaps(shown[i],obstacle),false,'caption/help/bubble occluded');
   }
   if(!bubble)assert.ok(shown.length>0,JSON.stringify({width,height,position,reason:'no room for a label'}));
   if(width===322&&bubble)assert.ok(shown.length<12,'progressively hide labels beside details');
  }
 }
 console.log('zero collisions; visible measured-font bounds:',counts.join(' | '));
});
