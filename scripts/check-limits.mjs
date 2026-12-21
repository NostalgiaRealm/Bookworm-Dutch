import {chromium} from 'playwright';
import {serve,hash} from './qa-host.mjs';
import {Player} from './play-player.mjs';
import {existsSync,readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';

const classic=process.argv.includes('--classic');
const baseline=process.argv.includes('--baseline');
const label=(classic?'classic':'recomp')+(baseline?'-before':'');
const folder=resolve(process.argv[2]), out=resolve(process.env.BOOKWORM_QA_DIR||'release/qa212','limits',label);
mkdirSync(out,{recursive:true});
let policy='normal', windowStart=0, requests=0;
const seen=new Set(), reports=[];
function refuse(path) {
  if(!/\.(?:png|json|wasm|bin|ogg|mp3)$/.test(path))return;
  if(policy==='normal')return;
  if(policy==='denied')return {code:429,retry:'1'};
  const now=Date.now();
  if (now-windowStart>=800) {windowStart=now;requests=0;}
  if(++requests>2) return {code:429};
  // Exercise an additional refusal at the title, deferred sound pack and
  // menu-to-board transition even when a host window just rolled over.
  const key=path.includes('/music/classic.')?'board':path.includes('/music/menu.')?'menu':
    path.includes('sounds-')?'background':path.endsWith('.wasm')?'wasm':path.includes('data-')?'data':'';
  if(key&&!seen.has(key)) {
    seen.add(key);
    if(key==='background')return {code:503,retry:new Date(now+2000).toUTCString()};
    if(key==='board'||key==='menu')return {code:429,retry:'1'};
    return {code:429};
  }
}
const host=await serve(null,folder,{refuse});
// Accept both the combined web ZIP and a standalone dist-classic build.
const url=classic && existsSync(join(folder,'classic','index.html'))?host.url+'classic/':host.url;
const browser=await chromium.launch();
try {
  for(const test of (baseline?['normal','limited']:['normal','limited','denied'])) {
    policy=test;windowStart=0;requests=0;
    const context=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:1024,height:768}});
    const page=await context.newPage(),p=new Player(page,{classic});
    const errors=[], received=[];
    const log={test,errors,started:Date.now(),trace:[]};
    reports.push(log);
    const start=host.trace.length;
    page.on('pageerror',err=>errors.push(err.message));
    page.on('response',res=>{
      if(!res.url().startsWith(host.url)||res.status()!==200)return;
      const relative=res.url().slice(host.url.length);
      const path=relative==='' || relative.endsWith('/') ? relative+'index.html' : relative;
      received.push(res.body().then(b=>({path,actual:hash(b),expected:hash(readFileSync(join(folder,path)))})).catch(e=>({path,error:e.message})));
    });
    try {
      if(baseline && test==='limited'){
        await page.goto(url,{waitUntil:'domcontentloaded'});
        await page.waitForTimeout(1700);
        assert.equal(await page.locator('#control-start').count(),0);
        assert.ok(host.trace.slice(start).some(t=>t.code===429));
        log.reproduced=true;
      } else {
        if(test==='denied') {
          await page.goto(url,{waitUntil:'commit'});
          const retry=page.locator('#download-status button');
          await retry.waitFor({timeout:26000});
          log.retry=await page.locator('#download-status').innerText();
          assert.match(log.retry,/429/);
          await page.screenshot({path:join(out,'retry.png')});
          policy='normal';
          await retry.click();
          await page.locator('#control-start').waitFor();
        } else {
          await p.start(url);
        }
        log.cold=host.trace.length-start;
        await p.press('#control-start');
        await p.create('Laden');
        const before=host.trace.length;
        const music=page.waitForResponse(r=>[200,206].includes(r.status()) && /music\/classic\.(ogg|mp3)$/.test(r.url()),{timeout:30000});
        await p.begin('classic');
        log.move=await p.playWord();
        const response=await music; if(!baseline)await response.finished();
        await page.waitForFunction(()=>!document.getElementById('download-status'));
        await page.waitForTimeout(650);
        log.transition=host.trace.length-before;
        const game=await p.state();
        // A newly drawn special tile can trigger a hint after the word animation.
        if (await page.locator('#no-hints').isVisible()) await p.press('#okay');
        await p.leave();
        assert.equal((await p.library()).profiles[0].saves.classic.score,game.score);
        if(test==='limited') {
          assert.deepEqual([...seen].sort(),(classic?['data','menu','background','board']:['data','menu','background','board','wasm']).sort());
          assert.ok(host.trace.slice(start).some(t=>t.code===503));
        }
        assert.deepEqual(errors,[]);
        const checked=await Promise.all(received);
        const bad=checked.filter(r=>r.error||r.expected!==r.actual);
        assert.deepEqual(bad,[]);
        log.checked=checked.length;
        assert.ok(log.checked>3);
      }
      log.status='passed';
    } finally {
      log.trace=host.trace.slice(start); log.ms=Date.now()-log.started;
      log.refusals=log.trace.filter(t=>[429,503].includes(t.code)).length;
      console.log(label,test,log.status,log.cold,log.transition,log.refusals,log.checked);
      writeFileSync(join(out,'report.json'),JSON.stringify(reports,null,2));
      await context.close();
    }
  }
} finally { await browser.close();host.close(); }
