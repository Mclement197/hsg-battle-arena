import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { nodes, edges, hostedIds, routePoints, hostingEdges, hostingRoutePoints } from '../public/infrastructure-data.js';

const source=await readFile(new URL('../public/infrastructure.js',import.meta.url),'utf8');
function harness({docked=false}={}){
 const document=new EventTarget(), map=new Map();
 class Element extends EventTarget{
  constructor(tag='div'){super();this.tag=tag;this.children=[];this.isConnected=true;this.hidden=false;this.attributes={};this.style={};this.classList={add(){}};}
  append(...children){for(const child of children){child.parent=this;this.children.push(child);}}
  prepend(child){child.parent=this;this.children.unshift(child);}
  replaceChildren(){for(const child of this.children)child.isConnected=false;this.children=[];}
  setAttribute(key,value){this.attributes[key]=value;}
  removeAttribute(key){delete this.attributes[key];}
  getAttribute(key){return this.attributes[key];}
  focus(){document.activeElement=this;}
  contains(other){for(let current=other;current;current=current.parent)if(current===this)return true;return false;}
  closest(selector){if(selector==='[hidden], details:not([open])'){for(let current=this;current;current=current.parent)if(current.hidden || current.tag==='details'&&!current.open)return current;}return null;}
  click(){this.dispatchEvent(new Event('click',{bubbles:true}));}
 }
 document.createElement=tag=>new Element(tag);document.createElementNS=(_,tag)=>new Element(tag);document.createTextNode=text=>Object.assign(new Element('text'),{textContent:text});
 document.querySelector=selector=>{if(!map.has(selector))map.set(selector,new Element());return map.get(selector);};
 const details=new Element('details'),summary=new Element('summary');details.append(summary);map.set('.node-picker summary',summary);
 const picker=document.querySelector('#node-list');details.append(picker);
 const bubble=document.querySelector('#node-bubble');bubble.hidden=true;
 const labels=document.querySelector('#scene-labels');
 const body=source.replace(/if\(rebuiltIds.has\(node.id\)\)g.add[^;]+;/, 'if(false){}').split('\n').filter(line=>!line.startsWith('import ')).join('\n').replace(/populate\(\);[\s\S]*?\.catch\(fallback\);/,'populate();\nreturn {select,toggle,closeBubble,objects,buttons};');
 const api=new Function('nodes','edges','hostedIds','routePoints','hostingEdges','hostingRoutePoints','document','THREE','packLabels','bubbleCoordinates','requestAnimationFrame','getComputedStyle',body)(nodes,edges,hostedIds,routePoints,hostingEdges,hostingRoutePoints,document,{},()=>{},()=>{},()=>1,()=>({position:docked?'static':'absolute'}));
 const key=key=>{const event=new Event('keydown',{cancelable:true});Object.defineProperty(event,'key',{value:key});document.dispatchEvent(event);return event;};
 return {document,api,details,summary,picker,bubble,labels,key,Element,map};
}
test('real list handlers open, navigate connection, and Escape restores original opener',()=>{
 const h=harness();h.details.open=true;
 const opener=h.api.buttons.get('browser');opener.focus();opener.click();
 assert.equal(h.bubble.hidden,false);assert.equal(h.document.querySelector('#node-title').textContent,nodes[0].name);
 const connection=h.document.querySelector('#connections').children[0].children[0];connection.focus();connection.click();
 assert.equal(h.document.activeElement,h.document.querySelector('#node-title'),'removed connection button cannot retain focus');
 assert.notEqual(h.document.querySelector('#node-title').textContent,nodes[0].name);
 h.key('Escape');assert.equal(h.bubble.hidden,true);assert.equal(h.document.activeElement,opener);
});
test('docked mobile details receive focus and close returns to the list opener',()=>{
 const h=harness({docked:true});h.details.open=true;
 const opener=h.api.buttons.get('connector');opener.focus();opener.click();
 assert.equal(h.bubble.hidden,false);
 assert.equal(h.document.activeElement,h.document.querySelector('#node-title'));
 h.key('Escape');assert.equal(h.bubble.hidden,true);assert.equal(h.document.activeElement,opener);
});
test('close never focuses hidden scene label or collapsed/filtered list',()=>{
 const h=harness(),label=new h.Element('button'),reset=h.document.querySelector('#reset-view');
 h.labels.append(label);
 h.api.objects.set('game',{userData:{label,halo:{material:{}}}});
 label.focus();h.api.select('game',label);label.hidden=true;
 h.key('Escape');assert.equal(h.document.activeElement,reset,'closed list is not a focus fallback');
 h.details.open=true;const list=h.api.buttons.get('game');list.focus();list.click();list.hidden=true;
 h.document.querySelector('#bubble-close').click();assert.equal(h.document.activeElement,reset,'filtered opener cannot retain focus');
 h.api.select('game',reset);h.key('Escape');assert.equal(h.document.activeElement,reset,'icon selection returns to stable visible control');
 reset.disabled=true;h.details.open=false;h.api.select('game',label);h.key('Escape');assert.equal(h.document.activeElement,h.summary,'context loss restores to accessible list control');
});


test('laptop lists all five hosted programs and reciprocal navigation restores the original opener',()=>{
 const h=harness({docked:true});h.details.open=true;const opener=h.api.buttons.get('laptop');opener.focus();opener.click();
 const rows=h.document.querySelector('#connections').children.filter(li=>li.attributes['data-relation']==='hosting');
 assert.deepEqual(rows.map(li=>li.children[0].textContent),['Runs here: Tunnel connector','Runs here: Project hub','Runs here: Battle Arena game','Runs here: Usage dashboard','Runs here: Source graphs']);
 rows[0].children[0].click();assert.equal(h.document.querySelector('#node-title').textContent,'Tunnel connector');
 const back=h.document.querySelector('#connections').children.find(li=>li.attributes['data-relation']==='hosting').children[0];
 assert.equal(back.textContent,'Runs on: Physical laptop');back.click();assert.equal(h.document.querySelector('#node-title').textContent,'Physical laptop');
 h.key('Escape');assert.equal(h.document.activeElement,opener);
});
