import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {startHub} from './server.mjs';
import {request} from 'node:http';
function getAsset(url, options = {}) {
 return new Promise((resolve, reject) => {
  const req = request(url, {...options, agent:false}, response => {
   const chunks=[]; response.on('data',chunk=>chunks.push(chunk));
   response.on('end',()=>resolve({status:response.statusCode, headers:new Headers(response.headers), arrayBuffer:async()=>Buffer.concat(chunks)}));
   response.on('error',reject);
  }); req.on('error',reject); req.end();
 });
}
const apps=process.env.AFP_APP_ROOT||'/home/mathis/hsg-battle-arena';
const root=new URL('.',import.meta.url);
const families=['home','game','usage','graphs','infrastructure','security'];
const asset=(id,size)=>id==='game'?resolve(apps,'game/public/assets/favicon-arena-'+size+'.png'):new URL('hub-assets/favicon-'+id+'-'+size+'.png',root);
const svg=id=>id==='home'?new URL('hub-assets/favicon.svg',root):id==='game'?resolve(apps,'game/public/assets/favicon-arena.svg'):id==='usage'?resolve(apps,'usage-dashboard/public/favicon.svg'):new URL('hub-assets/favicon-'+id+'.svg',root);
for(const id of families)test(id+' has safe, brand-aligned vector and correctly sized raster fallbacks',async()=>{
 const vector=await readFile(svg(id),'utf8');assert.match(vector,/viewBox="0 0 (32 32|64 64)"/);assert.ok(vector.includes('#031910')&&vector.includes('#39eea1'));assert.doesNotMatch(vector,/<(?:script|foreignObject|image|text|style)\b|\bon\w+=|(?:href|src)=|url\(/i);
 for(const size of [32,180]){const b=await readFile(asset(id,size));assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(b.readUInt32BE(16),size);assert.equal(b.readUInt32BE(20),size);}
});
test('all seven AFP HTML shells declare PNG, SVG and touch icons without remote dependencies',async()=>{
 const files=[new URL('index.html',root),...['game/public/index.html','game/public/admin.html','usage-dashboard/public/index.html','architecture-dashboard/public/index.html','architecture-dashboard/public/infrastructure.html','security-dashboard/public/index.html'].map(f=>resolve(apps,f))];
 for(const file of files){const html=await readFile(file,'utf8');const head=html.split('</head>')[0];const links=[...head.matchAll(/<link\b[^>]*\brel="(?:icon|apple-touch-icon)"[^>]*>/g)].map(m=>m[0]);assert.equal(links.length,3,String(file));assert.equal(links.filter(x=>x.includes('type="image/svg+xml"')&&x.includes('sizes="any"')).length,1);assert.equal(links.filter(x=>x.includes('type="image/png"')&&x.includes('sizes="32x32"')).length,1);assert.equal(links.filter(x=>x.includes('rel="apple-touch-icon"')&&x.includes('sizes="180x180"')).length,1);for(const link of links){assert.match(link,/href="\/(?:hub-assets|game\/assets|usage)\/favicon[^"?]*\.(svg|png)"/);}}
});
test('root ICO includes native 16, 32 and 48 pixel entries',async()=>{const b=await readFile(new URL('hub-assets/favicon.ico',root));assert.equal(b.readUInt16LE(0),0);assert.equal(b.readUInt16LE(2),1);assert.equal(b.readUInt16LE(4),3);assert.deepEqual([0,1,2].map(n=>[b[6+n*16],b[7+n*16]]),[[16,16],[32,32],[48,48]]);});
test('shared favicon routes have exact MIME/bytes, HEAD semantics and no wildcard access',async t=>{
 const server=await startHub(0,{getMetrics:async()=>({status:'unavailable',reason:'test'})});t.after(()=>new Promise(r=>server.close(r)));const origin='http://127.0.0.1:'+server.address().port;
 const files=[['/favicon.ico','favicon.ico','image/x-icon'],['/hub-assets/favicon.ico','favicon.ico','image/x-icon'],['/hub-assets/favicon.svg','favicon.svg','image/svg+xml']];for(const id of families.filter(x=>x!=='game')){if(!['home','usage'].includes(id))files.push(['/hub-assets/favicon-'+id+'.svg','favicon-'+id+'.svg','image/svg+xml']);for(const size of [32,180])files.push(['/hub-assets/favicon-'+id+'-'+size+'.png','favicon-'+id+'-'+size+'.png','image/png']);}
 for(const [path,file,type]of files){const r=await getAsset(origin+path);assert.equal(r.status,200,path);assert.equal(r.headers.get('content-type'),type,path);assert.equal(r.headers.get('x-content-type-options'),'nosniff');assert.deepEqual(Buffer.from(await r.arrayBuffer()),await readFile(new URL('hub-assets/'+file,root)));const head=await getAsset(origin+path,{method:'HEAD'});assert.equal(head.status,200);assert.equal(head.headers.get('content-type'),type);assert.equal((await head.arrayBuffer()).byteLength,0);assert.equal((await getAsset(origin+path+'?unlisted=1')).status,404);}
 for(const path of ['/FAVICONS.md','/favicon.test.mjs','/hub-assets/favicon-private.png','/hub-assets/favicon-security.svg.json'])assert.equal((await getAsset(origin+path)).status,404,path);
});
test('regenerated Graft viewers retain icons with an exact-image CSP exception only',async()=>{
 const {handle,GRAFT_VIEWER_PATH,graftViewerHeaders}=await import(resolve(apps,'usage-dashboard/src/handler.mjs'));
 for(const label of ['first export','regenerated export']){const html='<html><head><style>body{margin:0}</style></head><body><header class="appbar"></header><script>const label='+JSON.stringify(label)+'</script></body></html>';const response=await handle(new Request('https://afp.mclement.ch/usage'+GRAFT_VIEWER_PATH),{LOCAL_DEV:true},{[GRAFT_VIEWER_PATH]:{body:html,type:'text/html; charset=utf-8'}});assert.equal(response.status,200);const body=await response.text();assert.equal((body.match(/rel="(?:icon|apple-touch-icon)"/g)||[]).length,3);assert.match(body,/favicon-graphs\.svg/);const csp=response.headers.get('content-security-policy');assert.match(csp,/connect-src 'none'/);assert.match(csp,/script-src 'sha256-/);assert.doesNotMatch(csp,/unsafe-eval|script-src[^;]*unsafe-inline/);assert.match(csp,/img-src https:\/\/afp\.mclement\.ch\/hub-assets\/favicon-graphs\.svg https:\/\/afp\.mclement\.ch\/hub-assets\/favicon-graphs-32\.png https:\/\/afp\.mclement\.ch\/hub-assets\/favicon-graphs-180\.png;/);assert.equal(csp,graftViewerHeaders(body)['Content-Security-Policy']);}
});
