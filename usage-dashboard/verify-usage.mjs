import { chromium } from '/home/mathis/.npm-global/lib/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs/promises';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import assert from 'node:assert/strict';
import { handle, GRAFT_VIEWER_PATH } from './src/handler.mjs';
import { buildSnapshot, dailyRows, makeRange } from './src/telemetry.mjs';
const root=dirname(fileURLToPath(import.meta.url));
const evidence=process.env.EVIDENCE_DIR || join(root,'browser-evidence');
const fixturePath=process.env.SNAPSHOT_PATH || '/home/mathis/.openclaw/workspace/evidence/afp-usage-20261201/public-snapshot.json';
const installation=JSON.parse(await fs.readFile(fixturePath,'utf8'));
let snapshot=installation, fail=false;
const assets={};
for(const [name,type]of [['index.html','text/html'],['styles.css','text/css'],['app.js','text/javascript'],['graft-refresh.js','text/javascript'],['favicon.svg','image/svg+xml']]) assets['/'+name]={body:await fs.readFile(join(root,'public',name),'utf8'),type};
for(const [name,type]of [['graph.json','application/json'],['viewer.js','text/javascript'],['viewer.css','text/css']]) assets['/graft/'+name]={body:await fs.readFile(join(root,'graft-integration',name),'utf8'),type};
assets[GRAFT_VIEWER_PATH]={body:await fs.readFile(join(root,'graft-integration/viewer/index.html'),'utf8'),type:'text/html'};
const fontNames=new Set(['barlow-400.ttf','barlow-700.ttf','barlow-condensed-800.ttf']);
const env={LOCAL_DEV:true,USAGE:{get:async()=>fail?null:JSON.stringify(snapshot)},ACTIVE_AGENTS:async()=>({observedAt:new Date().toISOString(),status:'ok',agents:[{id:'main'}]}),GRAFT:{get:()=>({status:'unavailable',revision:null,generatedAt:null})}};
const server=process.env.LIVE_URL?null:createServer(async(req,res)=>{
 try{
  const font=req.url.startsWith('/hub-assets/')?req.url.slice(12):null;
  if(fontNames.has(font)){res.writeHead(200,{'Content-Type':'font/ttf'});res.end(await fs.readFile('/home/mathis/.openclaw/workspace/afp-hub/hub-assets/'+font));return;}
  const response=await handle(new Request('http://127.0.0.1'+req.url,{method:req.method}),env,assets);
  res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
 }catch(e){res.writeHead(500);res.end('Test server error');}
});
if(server)await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin=process.env.LIVE_URL || 'http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:'/home/mathis/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome',headless:true});
const results=[],failures=[],consoleErrors=[],assetErrors=[];
await fs.mkdir(evidence,{recursive:true});
async function check(name,fn){try{const detail=await fn();results.push({name,ok:true,...detail});}catch(e){failures.push({name,error:e.stack});}}
async function inspect(page){return await page.evaluate(()=>{
 const visible=e=>e.getBoundingClientRect().height&&e.getBoundingClientRect().width&&getComputedStyle(e).visibility!=='hidden';
 const controls=[...document.querySelectorAll('button,select,input[type=search],summary,.nav-link,.dashboard-home')].filter(visible).map(e=>({text:(e.getAttribute('aria-label')||e.textContent).trim().slice(0,60),height:e.getBoundingClientRect().height,width:e.getBoundingClientRect().width}));
 return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,fonts:document.fonts.check('800 30px "Barlow Condensed"')&&document.fonts.check('16px Barlow'),title:document.querySelector('h1').textContent,controls,smallControls:controls.filter(x=>x.height<43.9||x.width<43.9),currentNav:document.querySelector('.nav-link[aria-current=page]')?.getAttribute('href')};
});}
async function boot(page,path='/usage'){
 await page.goto(origin+path,{waitUntil:'domcontentloaded'});
 await page.locator('#app-shell:not([hidden])').waitFor({timeout:30000});
 await page.evaluate(()=>document.fonts.ready);
}
function listen(page){page.on('pageerror',e=>consoleErrors.push(e.message));page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text())});page.on('response',r=>{if(r.status()>=400&&!r.url().includes('/api/'))assetErrors.push({url:r.url(),status:r.status()})});}
try{
 for(const [device,width,height]of [['desktop',1440,1000],['laptop',1280,800],['tablet',768,1024],['mobile',390,844],['small-mobile',320,640]]){
  const context=await browser.newContext({viewport:{width,height},isMobile:width<500,hasTouch:width<500});
  const page=await context.newPage();listen(page);
  for(const section of ['','models','agents','skills','activity','graft'])await check(device+' '+(section||'overview'),async()=>{
   await boot(page,'/usage'+(section?'/'+section:''));
   const details=await inspect(page);
   if(section==='skills' && await page.locator('#installation-skill-inventory-rows tr td').count()) {
    const readability=await page.locator('#installation-skill-inventory-rows tr').first().evaluate(row=>{
     const name=row.cells[0],agents=row.cells[2],description=name.querySelector('p'),scroll=row.closest('.table-scroll');
     const range=document.createRange();range.selectNodeContents(name.firstChild);
     return {nameWidth:name.getBoundingClientRect().width,descriptionWidth:description?.getBoundingClientRect().width??null,agentWidth:agents.getBoundingClientRect().width,nameLines:range.getClientRects().length,scrollWidth:scroll.scrollWidth,clientWidth:scroll.clientWidth,overflow:getComputedStyle(scroll).overflowX};
    });
    details.skillInventoryReadability=readability;
    if(width<=390){
     assert.ok(readability.nameWidth>=220,'skill name column too narrow: '+JSON.stringify(readability));
     assert.ok(readability.descriptionWidth===null||readability.descriptionWidth>=190,'skill description too narrow');
     assert.ok(readability.agentWidth>=240,'attribution column too narrow');
     assert.equal(readability.nameLines,1,'first skill name must not split across tiny lines');
     assert.ok(readability.scrollWidth>readability.clientWidth && ['auto','scroll'].includes(readability.overflow),'wide table must scroll inside its region');
    }
   }
   if(['desktop','mobile'].includes(device)&&section!=='graft'&&!process.env.NO_SCREENSHOTS)await page.screenshot({path:join(evidence,device+'-'+(section||'overview')+'.png'),fullPage:true});
   assert.ok(details.scrollWidth<=width,'horizontal overflow '+details.scrollWidth+' > '+width);
   assert.ok(details.fonts,'Barlow fonts must load');
   assert.deepEqual(details.smallControls,[],'undersized visible controls');
   assert.equal(details.currentNav,'/usage'+(section?'/'+section:''));
   return details;
  });
  await context.close();
 }
 const context=await browser.newContext({viewport:{width:1440,height:1000}});const page=await context.newPage();listen(page);
 await check('keyboard navigation and filtering',async()=>{
  await boot(page);await page.keyboard.press('Tab');assert.equal(await page.evaluate(()=>document.activeElement.textContent.trim()),'Skip to content');await page.keyboard.press('Enter');assert.equal(await page.evaluate(()=>document.activeElement.id),'main');
  await page.locator('[data-period="1"]').click();assert.equal(new URL(page.url()).searchParams.get('period'),'1');
  const totals=await page.locator('#metric-tokens').innerText();
  await Promise.all([page.waitForResponse(r=>r.url().includes('/api/usage')),page.locator('#refresh-button').click()]);
  assert.equal(new URL(page.url()).searchParams.get('period'),'1');
  await page.locator('#reset-filters').click();assert.equal(await page.locator('[data-period="7"]').getAttribute('aria-pressed'),'true');
  await page.locator('.nav-link[href="/usage/models"]').click();assert.equal(new URL(page.url()).pathname,'/usage/models');
  await page.goBack();assert.equal(new URL(page.url()).pathname,'/usage');await page.goForward();assert.equal(new URL(page.url()).pathname,'/usage/models');
  await page.locator('#timeline-chart').focus();const initial=await page.locator('#timeline-chart').getAttribute('aria-valuenow');await page.keyboard.press('Home');assert.equal(await page.locator('#timeline-chart').getAttribute('aria-valuenow'),'0');await page.keyboard.press('ArrowRight');assert.equal(await page.locator('#timeline-chart').getAttribute('aria-valuenow'),'1');
  await page.locator('.timeline-panel .table-disclosure > summary').click();assert.ok(await page.locator('#daily-table-body tr').count());
  const row=page.locator('#model-chart .model-row').first();if(await row.count()){await row.click();assert.ok(new URL(page.url()).searchParams.get('model'));await page.locator('#model-detail:not([hidden])').waitFor();}
  await boot(page,'/usage/agents');const agent=page.locator('a.agent-token-row').first();if(await agent.count()){await agent.click();assert.ok(new URL(page.url()).searchParams.get('agent'));assert.ok(await page.locator('#installation-agents').isVisible());}
  await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('.loading-spinner')).animationName),'none');
  return {filterPreserved:true,backForward:true,chartKeyboard:true,detailLinks:true,reducedMotion:true,todayTokens:totals};
 });
 await context.close();
 if(server){
  const now=new Date(),range=makeRange(now,30),session={agentId:'main',key:'agent:main:dashboard:fixture',sessionId:'fixture-instance'};
  const usage={input:100,output:25,cacheRead:40,cacheWrite:5,totalTokens:170,totalCost:0.02,missingCostEntries:0};
  const report={aggregates:{byModel:[{provider:'openai',model:'fixture-model',count:2,totals:usage}],modelDaily:[{date:range.end,provider:'openai',model:'fixture-model',count:2,tokens:170,cost:0.02}]},totals:usage};
  const audit=[{eventId:'fixture-event',kind:'agent_run',action:'agent.run.finished',status:'succeeded',occurredAt:now.getTime()-1000,agentId:'main',sessionKey:session.key,sessionId:session.sessionId,runId:'fixture-run'}];
  snapshot=buildSnapshot({now,range,sessions:[session],rows:dailyRows(report,range),events:audit});
  snapshot.agents=[{id:'main',name:'Main',role:'Coordination',configuredModel:'fixture-model',runtime:'OpenClaw',scopedSessions:1,usageState:'observed'}];
  snapshot.agentDaily=[{...snapshot.daily[0],agentId:'main'}];
  snapshot.skillCatalog=[{id:'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',agentId:'main',name:'Research',description:'Investigate primary sources.',descriptionSource:'approved_public',source:'managed',eligible:true,disabled:false,modelVisible:true,userInvocable:false,observedReads:2,lastObservedAt:now.toISOString()}];
  snapshot.tasks=[{id:'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',agentId:'main',kind:'delegated_session',title:'Review product evidence',titleSource:'approved_label',summary:'Reviewed evidence and compared sources.',summarySource:'approved_metadata',status:'succeeded',statusSource:'session_lifecycle',observedAt:now.toISOString(),startedAt:null,endedAt:null,durationMs:5000,durationSource:'lifecycle_interval',model:'fixture-model',modelSource:'session_selection',categories:['Research'],observedRuns:1,observedToolSteps:3}];
  snapshot.requests[0].agentId='main';snapshot.requests[0].taskId='bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';snapshot.requests[0].observedToolSteps=3;snapshot.requests[0].categories=['Research'];
  const context=await browser.newContext({viewport:{width:390,height:844}});const page=await context.newPage();listen(page);
  for(const route of ['models','agents','skills','activity'])await check('scoped mobile '+route,async()=>{await boot(page,'/usage/'+route);assert.ok(!(await page.locator('body').getAttribute('class')||'').includes('installation-mode'));const info=await inspect(page);assert.ok(info.scrollWidth<=390);return info;});
  await check('scoped search and empty result recovery',async()=>{
   await boot(page,'/usage/skills');await page.locator('#skills-search').fill('zzzznomatch');await page.locator('#skills-clear-search:not([hidden])').waitFor();await page.locator('#skills-clear-search').click();assert.equal(await page.locator('#skills-search').inputValue(),'');
   await boot(page,'/usage/activity');await page.locator('#history-search').fill('zzzznomatch');await page.locator('#activity-clear-search:not([hidden])').waitFor();await page.locator('#activity-clear-search').click();assert.equal(await page.locator('#history-search').inputValue(),'');return {recoverable:true};
  });
  await check('failed refresh retains totals and recovers',async()=>{
   snapshot=installation;await boot(page);const before=await page.locator('#metric-tokens').innerText();fail=true;
   await Promise.all([page.waitForResponse(r=>r.url().includes('/api/usage')),page.locator('#refresh-button').click()]);await page.locator('#notice-title').filter({hasText:'Could not refresh'}).waitFor();assert.equal(await page.locator('#metric-tokens').innerText(),before);fail=false;
   await Promise.all([page.waitForResponse(r=>r.url().includes('/api/usage')),page.locator('#retry-button').click()]);await page.waitForFunction(()=>document.querySelector('#notice').hidden);return {retained:true,recovered:true};
  });
  await check('initial load failure remains recoverable',async()=>{
   fail=true;await boot(page);await page.locator('#notice-title').filter({hasText:'Could not load your usage'}).waitFor();assert.equal(await page.locator('#metric-tokens').innerText(),'—');assert.ok(await page.locator('.dashboard-home').isVisible());fail=false;
   await Promise.all([page.waitForResponse(r=>r.url().includes('/api/usage')),page.locator('#retry-button').click()]);await page.waitForFunction(()=>document.querySelector('#metric-tokens').textContent!=='—');return {recoverable:true,noFabricatedTotals:true};
  });
  await context.close();
 }
 const nojs=await browser.newContext({viewport:{width:390,height:844},javaScriptEnabled:false});const pageNojs=await nojs.newPage();await check('no JavaScript explanation',async()=>{await pageNojs.goto(origin+'/usage');assert.ok(await pageNojs.locator('.noscript-message').isVisible());assert.ok(await pageNojs.locator('.noscript-message .dashboard-home').isVisible());return {explicitExplanation:true};});await nojs.close();
 // API failure fixtures intentionally generate HTTP console errors; asset/JS failures are never accepted.
 const unexpectedConsoleErrors=consoleErrors.filter(x=>!x.includes('503 (Service Unavailable)'));
 if(unexpectedConsoleErrors.length)failures.push({name:'browser console',errors:unexpectedConsoleErrors});
 if(assetErrors.length)failures.push({name:'asset requests',errors:assetErrors});
 await fs.writeFile(join(evidence,'checks.json'),JSON.stringify({results,failures,consoleErrors,assetErrors},null,2));
 console.log(JSON.stringify({passed:results.length,failed:failures.length,failures,assets:assetErrors}));
 if(failures.length)process.exitCode=1;
}finally{await browser.close();if(server)await new Promise(resolve=>server.close(resolve));}
