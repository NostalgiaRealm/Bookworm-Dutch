/**
 * Isolated, read-only AVD with Android Chrome set up, a fresh reverse port
 * for each run, and the site's actual production export on the host.
 *
 * adb -s emulator-5580 forward tcp:9229 localabstract:chrome_devtools_remote
 * adb -s emulator-5580 reverse tcp:4173 tcp:4173
 * node scripts/check-phone-210.mjs --serial emulator-5580 --cdp http://127.0.0.1:9229 \
 *   --url http://127.0.0.1:4173/bookwormdutch/ --out release/qa210/phone
 * Supply --classic and the /classic/ URL for the JavaScript edition. Use
 * --layout-only for a short functional check without performance measurements.
 */
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {parseArgs} from 'node:util';
import {mkdir, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {chromium} from 'playwright';
import {Player, words, boardFingerprint} from './play-player.mjs';

const {values:options} = parseArgs({options:{
  serial:{type:'string',default:process.env.BOOKWORM_ANDROID_SERIAL},
  cdp:{type:'string',default:process.env.BOOKWORM_ANDROID_CDP || 'http://127.0.0.1:9229'},
  url:{type:'string',default:process.env.BOOKWORM_TEST_URL}, out:{type:'string'},
  classic:{type:'boolean'}, 'performance-only':{type:'boolean'}, 'layout-only':{type:'boolean'},
}});
const {serial,classic=false} = options;
const perf = !options['layout-only'];
const url = new URL(options.url);
const out = resolve(options.out || 'release/qa210/phone-'+Date.now());
const local = u => u.protocol==='http:' && ['localhost','127.0.0.1'].includes(u.hostname) && u.port;
assert.ok(local(url) && local(new URL(options.cdp)) && url.pathname.endsWith('/'), 'Use forwarded HTTP loopback ports');
assert.match(serial ?? '',/^emulator-\d+$/,'Use a disposable emulator, never a personal device');
const adb = (...args) => execFileSync('adb',['-s',serial,...args],{encoding:'utf8',timeout:20000}).trim();
const shell = (...args) => adb('shell',...args);
const prop = key => shell('getprop',key);
assert.equal(prop('ro.kernel.qemu') || prop('ro.boot.qemu'),'1');
assert.ok(adb('forward','--list').split('\n').some(line=>line.startsWith(serial+' tcp:'+new URL(options.cdp).port+' localabstract:chrome_devtools_remote')), 'CDP port is not forwarded to this AVD');
assert.ok(adb('reverse','--list').includes('tcp:'+url.port+' '),'Missing reverse port');
await mkdir(out,{recursive:true});
const report = {
  status:'running', started:new Date().toISOString(), url:url.href, edition:classic?'classic':'recomp',
  device:{serial,model:prop('ro.product.model'),android:prop('ro.build.version.release'),
    abi:prop('ro.product.cpu.abi'),size:shell('wm','size'),density:shell('wm','density')},
  layouts:[], events:[], errors:[], warnings:[], requests:[], heap:[], retained:[], loads:{},
};
const save = () => writeFile(join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
const now = () => Math.round(performance.now());
const wait = ms => new Promise(resolve=>setTimeout(resolve,ms));
let browser,page,cdp,player,phase='setup',originTime=now(),sampleTimer;
const restore = [];
function setting(namespace,key,value) {
  const prior = shell('settings','get',namespace,key);
  restore.unshift(()=>prior==='null' ? shell('settings','delete',namespace,key) : shell('settings','put',namespace,key,prior));
  shell('settings','put',namespace,key,value);
}
async function shot(name) {
  // Playwright's screenshot helper can clear an external metrics override.
  const {data} = await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await writeFile(join(out,name+'.png'),Buffer.from(data,'base64'));
}
const frames = () => page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
const send = (method,params={}) => cdp.send(method,params);
const view = () => page.evaluate(()=>({
  width:innerWidth,height:innerHeight,dpr:devicePixelRatio,full:!!document.fullscreenElement,
  pixels:[document.querySelector("#screen").width,document.querySelector("#screen").height],
  visualWidth:visualViewport.width,visualHeight:visualViewport.height,screen:screen.orientation?.type,
}));

// Attached CDP contexts lack the Playwright hasTouch option. Send real touch
// events through Android Chrome, retaining the shared player's board gestures.
class Phone extends Player {
  async press(selector) {
    await wait(selector.includes('profile-form') ? 750 : 180);
    await page.waitForFunction(selector=>{
      const el = document.querySelector(selector);
      if (!el || el.disabled) return false;
      const r = el.getBoundingClientRect();
      return r.width>0 && r.height>0 && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    },selector,{timeout:25000});
    const box = await page.locator(selector).boundingBox();
    await this.pointer('down',{x:box.x+box.width/2,y:box.y+box.height/2});
    await wait(55);
    await this.pointer('up');
    await frames();
  }
  async clear() {
    // The original landscape layout has no clear button. A drag released
    // outside the grid clears the selection, including an invalid word.
    if (!await page.locator('#control-clear').isVisible()) {
      const first = (await this.state()).selected[0];
      if (first===undefined) return;
      const [point] = await this.points([first]);
      await this.pointer('down',point);
      await this.pointer('move',{x:8,y:8});
      await this.pointer('up');
      assert.deepEqual((await this.state()).selected,[]);
    } else await super.clear();
  }
}

function inspectTargets() {
  const nodes = [...document.querySelectorAll(document.querySelector('[role=dialog]')
    ? '[role=dialog] input, [role=dialog] button' : '#controls .hit')];
  const rects = nodes.map(t => t.getBoundingClientRect());
  const overlaps=[],clipped=[],blocked=[];
  let minWidth=Infinity,minHeight=Infinity,tiles=0;
  for (const [i,r] of rects.entries()) {
    const id = nodes[i].id;
    if (nodes[i].matches('[data-tile]')) {
      tiles++;
      minWidth=Math.min(minWidth,r.width);
      minHeight=Math.min(minHeight,r.height);
    }
    const v=visualViewport;
    if (r.x<v.offsetLeft-.5 || r.y<v.offsetTop-.5 || r.right>v.offsetLeft+v.width+.5 || r.bottom>v.offsetTop+v.height+.5) clipped.push(id);
    for (const dx of [.08,.5,.92]) for (const dy of [.08,.5,.92]) {
      const actual = document.elementFromPoint(r.x+r.width*dx,r.y+r.height*dy);
      if (!nodes[i].contains(actual)) blocked.push([id,dx,dy,actual?.id]);
    }
    for (let j=i+1;j<rects.length;j++) {
      const b=rects[j];
      if (Math.min(r.right,b.right)-Math.max(r.left,b.left)>.25 &&
          Math.min(r.bottom,b.bottom)-Math.max(r.top,b.top)>.25) overlaps.push([id,nodes[j].id]);
    }
  }
  return {count:nodes.length,tiles,minWidth,minHeight,overlaps,clipped,blocked};
}
async function targets(label,dialog=false) {
  await frames();
  const data = {label,...await view(),...await page.evaluate(inspectTargets)};
  report.layouts.push(data);
  await shot(label);
  await save();
  assert.ok(data.count>0);
  assert.equal(data.tiles,dialog?0:52);
  assert.deepEqual(data.overlaps,[],label+' overlaps');
  assert.deepEqual(data.clipped,[],label+' off-screen');
  assert.deepEqual(data.blocked,[],label+' covered targets');
}
async function rotate(landscape) {
  const s = boardFingerprint(await player.state());
  shell('settings','put','system','user_rotation',landscape?'1':'0');
  await page.waitForFunction(expected=>(innerWidth>innerHeight)===expected,landscape,{timeout:12000});
  await wait(650);
  await frames();
  await player.unpause();
  assert.deepEqual(boardFingerprint(await player.state()),s);
}
async function checkLayout() {
  phase='layout';
  await rotate(false);
  await targets('portrait');
  await player.invalidAndBacktrack();
  await player.press('#control-options');
  await targets('portrait-options',true);
  await rotate(true);
  await targets('landscape-options',true);
  const supported = await page.evaluate(()=>document.fullscreenEnabled);
  report.fullscreen = {supported,states:[await view()]};
  if (supported) {
    for (let i=0;i<2;i++) {
      const was = (await view()).full;
      if (await page.locator('#fullscreen').isChecked()!==was) {
        // The browser may have exited fullscreen during rotation.
        await player.press('#fullscreen');
      }
      await player.press('#fullscreen');
      await page.waitForFunction(old=>!!document.fullscreenElement!==old,was);
      await wait(400);
      report.fullscreen.states.push(await view());
    }
  }
  await player.press('#return');
  await targets('landscape');
  await player.invalidAndBacktrack();
  await rotate(false);
  await targets('portrait-return');
  await player.invalidAndBacktrack();
  const before = await player.state();
  const move = words(before).find(m=>m.path.some(i=>before.board[i].type==='fire'));
  await player.playWord(move);
  await player.leave();
  const library = await player.library();
  const saved = library.profiles.find(p=>p.id===library.active).saves.classic;
  assert.ok(saved.score>before.score && saved.gameId===before.gameId);
  report.final = {score:saved.score, gameId:saved.gameId, moves:saved.moves};
}

async function meterNetwork() {
  const requests = new Map();
  cdp.on('Network.requestWillBeSent', e=>{
    if (!e.request.url.startsWith('http')) return;
    const entry = {phase,url:e.request.url,ms:now()-originTime};
    if (new URL(entry.url).origin!==url.origin) report.errors.push('External request '+entry.url);
    report.requests.push(entry);
    requests.set(e.requestId,entry);
  });
  cdp.on('Network.requestServedFromCache',e=>{
    const row = requests.get(e.requestId);
    if (row) row.cached=true;
  });
  cdp.on('Network.responseReceived',e=>{
    const row = requests.get(e.requestId);
    if (!row) return;
    row.status=e.response.status;
    row.cached ||= e.response.fromDiskCache;
    if (e.response.timing) row.headerMs = e.response.timing.receiveHeadersEnd-e.response.timing.sendEnd;
    if (row.status>=400) report.errors.push(row.status+' '+row.url);
  });
  cdp.on('Network.loadingFinished',e=>{
    const row = requests.get(e.requestId);
    if (row) { row.bytes=e.encodedDataLength;row.durationMs=now()-originTime-row.ms; }
  });
  cdp.on('Network.loadingFailed',e=>{
    const row = requests.get(e.requestId);
    if (row) {
      row.error=e.errorText;
      if (!e.canceled) report.errors.push(e.errorText+' '+row.url);
    }
  });
  await send('Network.enable');
}
async function memory(label=phase,retained=false) {
  if (retained) await send('HeapProfiler.collectGarbage');
  const sample = {label,ms:now()-originTime,...await send('Runtime.getHeapUsage')};
  report.heap.push(sample);
  if (retained) report.retained.push(sample);
  return sample;
}
function sample() {
  sampleTimer = setInterval(()=>{
    memory().catch(e=>report.errors.push(e.message));
  },250);
}
async function calibration() {
  return page.evaluate(()=>{
    let x = 1;
    const durations=[];
    for (let n=0;n<5;n++) {
      const t=performance.now();
      for (let i=0;i<350000;i++) x = Math.sqrt(x+i+1);
      durations.push(performance.now()-t);
    }
    return {medianMs:durations.slice(1).sort((a,b)=>a-b)[1],durations,x};
  });
}
async function throttle(enabled) {
  const cpu = enabled ? 8 : 1;
  const network = {offline:false,latency:enabled ? 100 : 0,
    downloadThroughput:enabled ? 5000000/8 : -1, uploadThroughput:enabled ? 2000000/8 : -1};
  if (enabled) {
    report.conditions = {cpu,network,normal:await calibration()};
    await send('Emulation.setDeviceMetricsOverride',{width:800,height:360,screenWidth:800,screenHeight:360,
      deviceScaleFactor:2,mobile:true,screenOrientation:{type:'landscapePrimary',angle:90}});
  } else await send('Emulation.clearDeviceMetricsOverride');
  await send('Network.emulateNetworkConditions',network);
  await send('Emulation.setCPUThrottlingRate',{rate:cpu});
  if (enabled) report.conditions.throttled = await calibration();
}

// Read the changing opacity of the burning tile's 71x71 glow in the game
// renderer. Only count when the resulting surface is copied to the screen.
// This measures unique submitted animation frames, not physical scanouts.
// No pixel reads, screenshots, heap probes, timers or synthetic rAF counts
// are included in the sampling interval.
async function fireTiming(index) {
  const tile = document.querySelector('#control-tile-'+index);
  const x = parseFloat(tile.style.left)-7, y = parseFloat(tile.style.top)-7;
  const display = document.querySelector('#screen').getContext('2d');
  const displayDraw = display.drawImage;
  let board,boardDraw,last,phase,submissions=0,glows=0;
  const times=[];
  const then=performance.now();
  function draw(sprite,left,top,w,h) {
    if (left===x && top===y && w===71 && h===71) {
      phase=Math.round(this.globalAlpha*255);
      glows++;
    }
    return boardDraw.apply(this,arguments);
  }
  display.drawImage=function(surface) {
    if (!board && surface instanceof HTMLCanvasElement) {
      board=surface.getContext('2d');
      boardDraw=board.drawImage;
      board.drawImage=draw;
    }
    const result = displayDraw.apply(this,arguments);
    submissions++;
    if (phase!==undefined && phase!==last) {
      times.push(performance.now()-then);
      last=phase;
    }
    phase=undefined;
    return result;
  };
  try { await new Promise(resolve=>setTimeout(resolve,7000)); }
  finally {
    display.drawImage=displayDraw;
    if (board) board.drawImage=boardDraw;
  }
  const elapsedMs=performance.now()-then;
  const gaps=times.slice(1).map((t,i)=>t-times[i]).sort((a,b)=>a-b);
  return {elapsedMs,submissions,glows,unique:times.length,
    fps:times.length*1000/elapsedMs,p95GapMs:gaps[Math.floor(gaps.length*.95)],maxGapMs:gaps.at(-1),times};
}

async function loading(name,previous) {
  phase=name;
  const started=now();
  const data = report.loads[name]={};
  await player.open(url.href);
  data.menuMs=now()-started;
  if (!previous) await player.create('Telefoon');
  const s = await player.begin('classic',{resume:!!previous});
  if (previous) assert.deepEqual(boardFingerprint(s),previous);
  await player.drag([0]);
  await frames();
  assert.deepEqual((await player.state()).selected,[0]);
  data.firstGameplayMs=now()-started;
  data.view=await view();
  await player.clear();
  if (!previous) await player.settings();
  await memory();
}
async function levelTransition() {
  phase='level';
  const start = now();
  for (let i=0;i<12;i++) {
    const s = await player.state();
    const move = words(s)[0];
    const begin = now();
    const result = await player.playWord(move);
    if (result.level>s.level) {
      await player.drag([0]);
      await player.clear();
      report.loads.level = {wordToInteractiveMs:now()-begin, fromBoardMs:now()-start,level:result.level};
      return;
    }
  }
  throw Error('Level transition not reached');
}
async function exercise() {
  if (perf) {
    await throttle(true);
    sample();
  }
  originTime=now();
  await loading('cold');
  if (perf) {
    await levelTransition();
    phase='shuffle';
  }
  await player.shuffle();
  await wait(1800);
  const s = await player.state();
  const index = s.board.findIndex(tile=>tile.type==='fire');
  assert.ok(index>=0);
  const saved = boardFingerprint(s);
  await shot('fire');
  if (perf) {
    phase='fire';
    clearInterval(sampleTimer);
    const v = await view();
    assert.deepEqual([v.width,v.height,Math.round(v.dpr*100000)/100000],[800,360,2],'CPU benchmark requires an 800x360 DPR2 game');
    report.fire = {view:v, index,...await page.evaluate(fireTiming,index)};
    report.fire.atLeast30 = report.fire.fps>=30;
    await save();
    assert.ok(report.fire.unique>0,'Missing fire glow changes. Check renderer measurement points');
    sample();
    await player.leave();
    await page.goto('about:blank');
    await loading('warm',saved);
    clearInterval(sampleTimer);
    await throttle(false);
    await wait(750);
    phase='repeated';
    // Compare live allocations at the same idle fire board after real
    // save/menu/resume cycles, with explicit GC only outside timings.
    for (let i=0;i<=4;i++) {
      if (i) {
        await player.leave();
        await player.begin('classic',{resume:true});
        await player.drag([0]);
        await player.clear();
      }
      await wait(900);
      assert.deepEqual(boardFingerprint(await player.state()),saved);
      await memory('resume-'+i,true);
    }
  }
  if (!options['performance-only']) await checkLayout();
}

function summarize() {
  for (const [label,load] of Object.entries(report.loads)) {
    const requests=report.requests.filter(r=>r.phase===label);
    const header=requests.filter(r=>r.headerMs>0 && !r.cached).map(r=>r.headerMs).sort((a,b)=>a-b);
    load.requests=requests.length;
    load.cached=requests.filter(r=>r.cached).length;
    load.bytes=requests.reduce((sum,r)=>sum+(r.bytes||0),0);
    load.medianHeaderMs=header[Math.floor(header.length/2)];
  }
  if (report.heap.length) {
    const peak=report.heap.reduce((best,row)=>row.usedSize>best.usedSize?row:best);
    report.peak={...peak,headroomBytes:report.heapLimit-peak.usedSize};
  }
  if (report.retained.length) {
    const first=report.retained[0],last=report.retained.at(-1);
    report.liveGrowth={cycles:report.retained.length-1,bytes:last.usedSize-first.usedSize,
      backingBytes:last.backingStorageSize-first.backingStorageSize};
  }
}
try {
  assert.match(url.pathname,/^\/[a-zA-Z0-9._/-]*\/$|^\/$/);
  const marker = new URL('assets/icon-original.ico#phone-'+Date.now(),url).href;
  setting('system','accelerometer_rotation','0');
  setting('system','user_rotation',perf?'1':'0');
  setting('secure','show_ime_with_hard_keyboard','0');
  shell('am','start','-W','-a','android.intent.action.VIEW','-d',marker,'com.android.chrome');
  browser=await chromium.connectOverCDP(options.cdp);
  report.chrome=browser.version();
  for (let i=0;i<60 && !page;i++) {
    page=browser.contexts().flatMap(c=>c.pages()).find(p=>p.url()===marker);
    if (!page) await wait(150);
  }
  assert.ok(page,'Open Chrome in the disposable AVD and complete its first launch');
  await page.waitForLoadState('domcontentloaded');
  const available=await page.evaluate(()=>!localStorage.getItem('bookworm-nl-v1') && !localStorage.getItem('bookworm-nl-classic-v1'));
  assert.ok(available,'Use a new reversed port on this disposable AVD to protect existing libraries');
  cdp=await page.context().newCDPSession(page);
  report.browser=await send('Browser.getVersion');
  report.heapLimit=await page.evaluate(()=>performance.memory.jsHeapSizeLimit);
  await meterNetwork();
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('crash',()=>report.errors.push('Renderer crashed'));
  page.on('console',m=>{ if (['warning','error'].includes(m.type())) report.warnings.push(m.text().slice(0,320)); });
  player=new Phone(page,{classic,touch:true,onEvent:async (type,data)=>{
    report.events.push({phase,type,ms:now()-originTime,...data});
    if (type==='level-up') {
      await memory('level-up');
      await shot('level-up');
    }
  }});
  player.cdp=cdp;
  page.setDefaultNavigationTimeout(90000);
  await exercise();
  assert.deepEqual(report.errors,[]);
  report.status='passed';
} catch (error) {
  report.status="failed";
  report.failure=error.stack;
  if (page && !page.isClosed()) await shot('failure').catch(()=>{});
  process.exitCode=1;
} finally {
  clearInterval(sampleTimer);
  if (cdp && perf) await throttle(false).catch(e=>report.warnings.push(e.message));
  if (page) await page.close().catch(e=>report.warnings.push(e.message));
  if (browser) await browser.close().catch(e=>report.warnings.push(e.message));
  for (const reset of restore) try {reset();} catch (error) {report.warnings.push(error.message);}
  summarize();
  report.durationMs=now()-originTime;
  await save();
  console.log(JSON.stringify({out,status:report.status,failure:report.failure,loads:report.loads,
    fps:report.fire?.fps,atLeast30:report.fire?.atLeast30,peak:report.peak,liveGrowth:report.liveGrowth}));
}
