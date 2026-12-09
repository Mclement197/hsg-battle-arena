import { chromium } from '/home/mathis/.npm-global/lib/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import { startHub } from './server.mjs';
import fs from 'node:fs/promises';
const root=process.env.EVIDENCE_DIR || '/home/mathis/.openclaw/workspace/evidence/afp-home-20261201';
const server=process.env.LIVE_URL ? null : await startHub(0);
const browser=await chromium.launch({executablePath:'/home/mathis/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome',headless:true});
const origin=process.env.LIVE_URL || 'http://127.0.0.1:'+server.address().port;
const errors=[], requests=[], results=[];
await fs.mkdir(root,{recursive:true});
try {
  for (const [name,width,height] of [['desktop',1440,1000],['laptop',1280,800],['tablet',768,1024],['mobile',390,844],['small-mobile',320,640]]) {
    const context=await browser.newContext({viewport:{width,height},isMobile:width<500,hasTouch:width<500});
    const page=await context.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    page.on('response',r=>{if(r.status()>=400)requests.push({status:r.status(),url:r.url()})});
    await page.goto(origin,{waitUntil:'networkidle'});
    await page.evaluate(()=>document.fonts.ready);
    const result=await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight,fonts:document.fonts.check('800 30px "Barlow Condensed"')&&document.fonts.check('16px Barlow'),images:[...document.images].map(i=>({src:i.getAttribute('src'),loaded:i.complete&&i.naturalWidth>0,natural:[i.naturalWidth,i.naturalHeight]})),links:[...document.querySelectorAll('a')].map(a=>({href:a.getAttribute('href'),width:a.getBoundingClientRect().width,height:a.getBoundingClientRect().height})),title:document.querySelector('h1').textContent}));
    if(result.scrollWidth>width)throw new Error(name+' horizontal overflow');
    if(!result.fonts||result.images.some(i=>!i.loaded))throw new Error(name+' missing assets');
    if(name==='desktop'||name==='mobile')await page.screenshot({path:root+'/'+name+'.png',fullPage:true});
    if(name==='desktop') {
      await page.keyboard.press('Tab');
      result.firstFocus=await page.evaluate(()=>document.activeElement.textContent);
      await page.keyboard.press('Enter');
      await page.keyboard.press('Tab');
      result.focusAfterSkip=await page.evaluate(()=>document.activeElement.getAttribute('href'));
      await page.locator('.repo-logo').scrollIntoViewIfNeeded();
      await page.mouse.move(1350,500);
      await page.waitForFunction(()=>document.querySelector('.cat-pupil').getAttribute('transform'));
      result.pupilTracking=await page.locator('.cat-pupil').first().getAttribute('transform');
      await page.emulateMedia({reducedMotion:'reduce'});
      await page.waitForFunction(()=>document.querySelector('.cat-pupil').getAttribute('transform')===null);
      result.reduced=await page.evaluate(()=>({pupil:document.querySelector('.cat-pupil').getAttribute('transform'),animation:getComputedStyle(document.querySelector('.intro-rule span')).animationName}));
    }
    results.push({name,...result});
    await context.close();
  }
  const context=await browser.newContext({viewport:{width:390,height:844},javaScriptEnabled:false});
  const page=await context.newPage();
  await page.goto(origin,{waitUntil:'networkidle'});
  results.push({name:'no-javascript',links:await page.locator('a').count(),metrics:await page.locator('.repo-metrics').innerText()});
  await fs.writeFile(root+'/browser-checks.json',JSON.stringify({errors,requests,results},null,2));
  console.log(JSON.stringify({errors,requests,viewports:results.map(x=>({name:x.name,width:x.width,scrollWidth:x.scrollWidth,fonts:x.fonts,firstFocus:x.firstFocus,focusAfterSkip:x.focusAfterSkip,reduced:x.reduced}))}));
  if(errors.length||requests.length)process.exitCode=1;
} finally {await browser.close();if(server)await new Promise(r=>server.close(r));}
