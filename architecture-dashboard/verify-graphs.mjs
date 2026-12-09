const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
import fs from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {createDashboard} from './src/server.mjs';
const root=dirname(fileURLToPath(import.meta.url));
const evidence=process.env.EVIDENCE_DIR||join(root,'browser-evidence');
const live=process.env.LIVE_URL;
if (!live && !process.env.HUB_ASSETS_DIR) throw new Error('Set HUB_ASSETS_DIR to the existing hub font/assets directory for local visual verification.');
const app=live?null:await createDashboard({root:process.env.SOURCE_ROOT || dirname(root),basePath:'/graphs',pollMs:1000});
const origin=live||await app.listen();
const browser=await chromium.launch({...(process.env.CHROMIUM_EXECUTABLE ? {executablePath:process.env.CHROMIUM_EXECUTABLE} : {}),headless:true});
const results=[],failures=[],errors=[],failedAssets=[];
await fs.mkdir(evidence,{recursive:true});
async function check(name,fn){try{results.push({name,ok:true,...await fn()});}catch(e){failures.push({name,error:e.stack});}}
async function context(options){const ctx=await browser.newContext(options);if(!live)await ctx.route('**/hub-assets/*',async route=>{const name=new URL(route.request().url()).pathname.split('/').pop();if(!['barlow-400.ttf','barlow-700.ttf','barlow-condensed-800.ttf','favicon.svg','favicon-graphs.svg','favicon-graphs-32.png','favicon-graphs-180.png'].includes(name))return route.abort();await route.fulfill({status:200,contentType:name.endsWith('.ttf')?'font/ttf':name.endsWith('.png')?'image/png':'image/svg+xml',body:await fs.readFile(join(process.env.HUB_ASSETS_DIR,name))});});return ctx;}
function listen(page){page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});page.on('response',r=>{if(r.status()>=400&&!r.url().includes('/api/model'))failedAssets.push({status:r.status(),url:r.url()});});}
async function ready(page){await page.locator('#diagram:not([hidden])').waitFor();await page.waitForFunction(()=>document.querySelector('#diagram').complete&&document.querySelector('#diagram').naturalWidth>0);await page.evaluate(()=>document.fonts.ready);}
async function inspect(page){return page.evaluate(()=>{const nodes=[...document.querySelectorAll('button,input,select,summary,[data-view],.dashboard-home,#download,#svg-download')].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden');const tiny=nodes.map(e=>({label:(e.getAttribute('aria-label')||e.textContent).slice(0,60),height:e.getBoundingClientRect().height,width:e.getBoundingClientRect().width})).filter(e=>e.height<43.9||e.width<43.9);const canvas=document.querySelector('#canvas'),image=document.querySelector('#diagram');return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,fonts:document.fonts.check('800 30px "Barlow Condensed"')&&document.fonts.check('16px Barlow'),smallControls:tiny,canvasWidth:canvas.clientWidth,imageWidth:image.getBoundingClientRect().width,sourceLinks:document.querySelectorAll('#steps .source').length,current:document.querySelector('[data-view][aria-current=page]')?.dataset.view};});}
try{
for(const [device,width,height]of [['desktop',1440,1000],['laptop',1280,800],['tablet',768,1024],['mobile',390,844],['small-mobile',320,640]]){
 const ctx=await context({viewport:{width,height},isMobile:width<500,hasTouch:width<500});const page=await ctx.newPage();listen(page);await page.goto(origin+'/graphs/',{waitUntil:'networkidle'});await ready(page);
 for(const view of ['overview','game','component','sequence','class','usage'])await check(device+' '+view,async()=>{
  await page.locator('[data-view="'+view+'"]').click();await page.waitForFunction(view=>document.querySelector('[data-view][aria-current=page]')?.dataset.view===view,view);await ready(page);const info=await inspect(page);
  if((['desktop','mobile'].includes(device) || device==='laptop' && ['component','sequence','class'].includes(view))&&!process.env.NO_SCREENSHOTS){await page.screenshot({path:join(evidence,device+'-'+view+'.png'),fullPage:true});}
  if(view==='game'){assert.equal(await page.locator('#modes-list li').count(),3,'three model-backed modes');assert.ok((await page.locator('#rules-note').innerText()).includes('fighterStats'),'fallback stats caveat');}
  if(['component','sequence','class'].includes(view)){
    assert.equal(await page.locator('#presentation-points li').count(),5,'five presentation points');
    assert.equal(await page.locator('#presentation-points strong').count(),5,'five titled model explanations');
    assert.ok((await page.locator('#diagram-caption').innerText()).includes('UML'),'diagram-specific caption');
  }
  await page.locator('.component-evidence > summary').click();
  assert.ok(await page.locator('#steps').isVisible(), 'source evidence opens');
  assert.ok((await inspect(page)).scrollWidth<=width, 'expanded evidence stays in viewport');
  if(view==='class' && ['desktop','mobile'].includes(device) && !process.env.NO_SCREENSHOTS) await page.locator('.component-evidence').screenshot({path:join(evidence,device+'-class-evidence.png')});
  await page.locator('.component-evidence > summary').click();
  const scales=[];
  for(const scale of ['100','125','200']) {
    await page.locator('#zoom').selectOption(scale);
    const dimensions=await page.locator('#diagram').evaluate(img=>({natural:img.naturalWidth,actual:img.getBoundingClientRect().width}));
    assert.ok(Math.abs(dimensions.actual-dimensions.natural*Number(scale)/100)<1, 'true '+scale+'% intrinsic scale for '+device+' '+view);
    assert.ok((await inspect(page)).scrollWidth<=width, 'scaled diagram scrolls locally');
    scales.push({scale,...dimensions});
  }
  await page.locator('#zoom').selectOption('fit');
  info.scales=scales;
  assert.ok(info.scrollWidth<=width,'page overflow');assert.ok(info.fonts,'font loading');assert.deepEqual(info.smallControls,[],'44px targets');assert.equal(info.current,view);assert.ok(info.sourceLinks>0,'source metadata alternatives');assert.ok(info.imageWidth<=info.canvasWidth,'fit width must fit');return info;
 });await ctx.close();
}
const ctx=await context({viewport:{width:1280,height:900}}),page=await ctx.newPage();listen(page);
await check('navigation scale search and metadata',async()=>{
 await page.goto(origin+'/graphs/#game',{waitUntil:'networkidle'});await ready(page);for(const uml of ['component','sequence','class']){await page.goto(origin+'/graphs/#'+uml,{waitUntil:'networkidle'});await ready(page);assert.equal(await page.locator('[data-view][aria-current=page]').getAttribute('data-view'),uml);await page.locator('#zoom').selectOption('200');assert.equal(await page.locator('#canvas').getAttribute('class'),'canvas zoom-200');}await page.goto(origin+'/graphs/#game',{waitUntil:'networkidle'});await ready(page);assert.equal(await page.locator('[aria-current="page"][data-view]').getAttribute('data-view'),'game');
 await page.keyboard.press('Tab');assert.equal(await page.evaluate(()=>document.activeElement.textContent.trim()),'Skip to architecture');await page.keyboard.press('Enter');assert.equal(await page.evaluate(()=>document.activeElement.id),'main');
 await page.locator('[data-view="game"]').click();await page.waitForFunction(()=>document.querySelector('[data-view][aria-current=page]')?.dataset.view==='game');
 await page.locator('#zoom').selectOption('125');assert.equal(await page.locator('#canvas').getAttribute('class'),'canvas zoom-125');await page.locator('#zoom').selectOption('200');assert.equal(await page.locator('#canvas').getAttribute('class'),'canvas zoom-200');await page.locator('#zoom').selectOption('100');assert.equal(await page.locator('#canvas').getAttribute('class'),'canvas zoom-100');await page.locator('#zoom').selectOption('fit');
 // Open optional native disclosure around the source inventory before searching.
 await page.locator('#filter').evaluate(input=>{for(let p=input.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;});
 await page.locator('#filter').fill('engine.mjs');assert.ok((await page.locator('#files').innerText()).includes('engine.mjs'));await page.locator('#files details summary').first().click();const openPath=await page.locator('#files details[open]').first().getAttribute('data-path');
 const firstRevision=await page.locator('#checked').innerText();await page.waitForFunction(text=>document.querySelector('#checked').textContent!==text,firstRevision,{timeout:10000});assert.equal(await page.locator('#files details[open]').first().getAttribute('data-path'),openPath);assert.equal(await page.locator('#filter').inputValue(),'engine.mjs');
 const metaHref=await page.locator('#files .source').first().getAttribute('href');const metadata=await page.request.get(origin+metaHref.split('#')[0]);assert.equal(metadata.status(),200);const value=await metadata.json();assert.ok(value.path);assert.ok(!('body' in value)&&!('source' in value));
 await page.locator('#filter').fill('zzzz-no-source');assert.match(await page.locator('#files').innerText(),/No matching allowlisted files/);await page.locator('#filter').fill('');
 await page.locator('[data-view="usage"]').click();await page.goBack();assert.equal(new URL(page.url()).hash,'#game');
 return {deepLink:true,scale:true,search:true,emptyRecovery:true,metadataOnly:true,refreshKeepsSelection:true,back:true};
});
await check('native editable exports and SVG delivery',async()=>{
 for(const id of ['overview','game','component','sequence','class','usage','all']){const r=await page.request.get(origin+'/graphs/diagrams/'+id+'.drawio');assert.equal(r.status(),200);assert.match(r.headers()['content-disposition'],/attachment/);const text=await r.text();assert.match(text,/<mxfile/);await fs.writeFile(join(evidence,id+'.drawio'),text);}
 for(const id of ['overview','game','component','sequence','class','usage']){const r=await page.request.get(origin+'/graphs/diagrams/'+id+'.svg');assert.equal(r.status(),200);const svg=await r.text();assert.match(svg,/<svg/);await fs.writeFile(join(evidence,id+'.svg'),svg);}
 return {editablePages:7,svgViews:6};
});
if(!live)await check('manual regenerate preserves view scale and filter',async()=>{
 await page.goto(origin+'/graphs/#usage',{waitUntil:'networkidle'});await ready(page);await page.locator('#zoom').selectOption('125');await page.locator('#filter').evaluate(input=>{for(let p=input.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;});await page.locator('#filter').fill('app.js');
 const prior=await page.locator('#diagram').getAttribute('src');await page.locator('#regenerate:enabled').click();await page.waitForFunction(prior=>document.querySelector('#diagram').getAttribute('src')!==prior,prior,{timeout:15000});assert.equal(new URL(page.url()).hash,'#usage');assert.equal(await page.locator('#zoom').inputValue(),'125');assert.equal(await page.locator('#filter').inputValue(),'app.js');return {realBoundedRegeneration:true,controlsPreserved:true};
});
await ctx.close();
const nojs=await context({viewport:{width:390,height:844},javaScriptEnabled:false});const np=await nojs.newPage();await check('native navigation without JavaScript',async()=>{await np.goto(origin+'/graphs/');assert.ok(await np.locator('.dashboard-home').isVisible());assert.equal(await np.locator('[data-view]').count(),6);return {homeAndViewsPresent:true};});await nojs.close();
if(errors.length)failures.push({name:'console',errors});if(failedAssets.length)failures.push({name:'assets',errors:failedAssets});
await fs.writeFile(join(evidence,'checks.json'),JSON.stringify({results,failures,errors,failedAssets,fontHarness:!live},null,2));console.log(JSON.stringify({passed:results.length,failed:failures.length,failures}));if(failures.length)process.exitCode=1;
}finally{await browser.close();if(app)await app.close();}
