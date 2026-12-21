/**
 * Usage: node scripts/play-route.mjs --url https://localhost:8443/bookwormdutch/
 *       --browser chromium --out release/qa210/play/CASE [--smoke] [--classic]
 *       [--touch] [--seek-qu 24] [--channel chrome] [--headed]
 * This test never passes a chosen board, clock, game ID or save to the page.
 * The word finder and optional lookahead only examine copies outside the browser.
 */
import assert from 'node:assert/strict';
import {parseArgs} from 'node:util';
import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {chromium, firefox, webkit} from 'playwright';
import {Player, words, tryMove, pathFor, boardFingerprint} from './play-player.mjs';
import {position} from '../src/engine.js';

const {values:options} = parseArgs({options:{
  url:{type:'string'}, out:{type:'string'}, browser:{type:'string',default:'chromium'},
  classic:{type:'boolean'}, touch:{type:'boolean'}, smoke:{type:'boolean'},
  'seek-qu':{type:'string',default:'0'}, channel:{type:'string'}, headed:{type:'boolean'},
}});
const {url, browser, touch=false, classic=false, smoke=false} = options;
const engine = {chromium,firefox,webkit}[browser];
assert.ok(url && engine, '--url is required and --browser must be chromium, firefox or webkit');
assert.ok(!touch || browser==='chromium', '--touch requires Chromium for native touch drags');
const attempts = Number(options['seek-qu']);
assert.ok(Number.isInteger(attempts) && attempts>=0 && attempts<=100, '--seek-qu takes a maximum of 0 to 100 real new games');
const out = resolve(options.out ?? 'release/qa210/play/'+Date.now());
await mkdir(out,{recursive:true});
const profile = await mkdtemp(join(out,'profile-'));
const start = Date.now();
const report = {url,browser,edition:classic?'classic':'recomp',input:touch?'touch':'mouse',scope:smoke?'smoke':'full',
  started:new Date(start).toISOString(), status:'running', events:[], errors:[], warnings:[], network:[], sessions:[]};
const evidence = () => writeFile(join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
const sessionOptions = {
  executablePath:browser==='webkit'?process.env.BOOKWORM_WEBKIT:undefined,
  args:browser==='chromium'?['--enable-precise-memory-info']:[],
  headless:!options.headed, channel:options.channel, hasTouch:touch, deviceScaleFactor:1,
  viewport:touch ? {width:844,height:390} : {width:1024,height:768},
  ignoreHTTPSErrors:['127.0.0.1','localhost','[::1]'].includes(new URL(url).hostname),
};
let context, page, player;

// Passive meters. Observe the actual effects at the destination connection and
// advancing music playback. Do not fetch test samples or replace the audio path.
function audioProbe() {
  const meter = window.routeAudio = {peak:0, connections:0, music:false, seconds:0};
  // The longest effect is under 4 s. The shortest music track is 7.8 s.
  // Observe each gain separately so music cannot satisfy the effects check.
  const songs = new WeakSet(), meters = new Map(), buffer = new Float32Array(2048);
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function(...args) {
    const value = connect.apply(this,args);
    if (this instanceof AudioBufferSourceNode && this.buffer?.duration > 5) songs.add(args[0]);
    if (args[0] === this.context.destination) {
      const song = songs.has(this);
      if (!meters.has(song)) meters.set(song, this.context.createAnalyser());
      const analyser = meters.get(song);
      connect.call(this, analyser);
      if (song) analyser.startTime = this.context.currentTime;
      else meter.connections++;
    }
    return value;
  };
  setInterval(() => {
    for (const [song, node] of meters) {
      node.getFloatTimeDomainData(buffer);
      if (song) {
        if (buffer.some(v => v !== 0)) {
          meter.music = true;
          meter.seconds = Math.max(meter.seconds, node.context.currentTime - node.startTime);
        }
      } else {
        for (const v of buffer) meter.peak = Math.max(meter.peak,Math.abs(v));
      }
    }
  },50);
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function(...args) {
    this.addEventListener('timeupdate', () => {
      if (this.volume>0 && !this.muted && !this.paused && this.currentTime>0) {
        meter.music = true;
        meter.seconds = Math.max(meter.seconds,this.currentTime);
      }
    });
    return play.apply(this,args);
  };
}
async function capture(type,data={},picture=true) {
  const entry = {type,ms:Date.now()-start,...data};
  report.events.push(entry);
  if (picture) {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    entry.image = String(report.events.length).padStart(3,'0')+'-'+type+'.png';
    await page.screenshot({path:join(out,entry.image),timeout:10000});
  }
  if (browser==='chromium') {
    entry.heap = await page.evaluate(() => performance.memory && {
      used:performance.memory.usedJSHeapSize, allocated:performance.memory.totalJSHeapSize,
      limit:performance.memory.jsHeapSizeLimit,
    });
  }
  await evidence();
}
async function launch() {
  context = await engine.launchPersistentContext(profile,sessionOptions);
  if (process.env.BW_TOUCH_EVENTS) await context.addInitScript(()=>{
    window.inputTrace=[];
    for(const ev of ['pointerdown','pointerup','click','pointercancel','touchend']) document.addEventListener(ev,e=>{
      inputTrace.push([e.type,e.target.id,e.clientX,e.clientY,document.querySelector('.toast')?.textContent]);
    },true);
  });
  await context.addInitScript(audioProbe);
  page = context.pages()[0] ?? await context.newPage();
  const session = {version:context.browser()?.version(),requests:0,origin:new URL(url).origin};
  report.sessions.push(session);
  page.on('pageerror', e => report.errors.push(e.message));
  page.on('crash', () => report.errors.push('Renderer crashed'));
  page.on('console', m => {
    if (['warning','error'].includes(m.type())) report.warnings.push(m.text().slice(0,320));
  });
  page.on('request', r => {
    if (!r.url().startsWith('http')) return;
    session.requests++;
    if (new URL(r.url()).origin!==session.origin) report.errors.push('External dependency '+r.url());
  });
  page.on('requestfailed', r => {
    // Switching tracks can cancel the preceding media before decoding ends.
    if (!r.url().startsWith('http')) return;
    const message = r.failure()?.errorText;
    report.network.push({url:r.url(),error:message});
    if (r.resourceType()!=='media') report.errors.push(message+' '+r.url());
  });
  page.on('response', r => {
    if (r.status()>=400) report.errors.push(r.status()+' '+r.url());
  });
  player = new Player(page,{classic,touch,onEvent:async (type,data) => {
    await capture(type,data,type!=='word' || data.bonus>0 || data.fire>0 || data.gems>0 || data.mode==='action');
  }});
  await player.open(url);
  session.scripts = await page.evaluate(()=>[...document.scripts].map(s=>s.src).filter(Boolean));
  session.fullscreen = await page.evaluate(()=>({supported:document.fullscreenEnabled,active:!!document.fullscreenElement}));
}
async function close() {
  const session = report.sessions.at(-1);
  try {
    await page.waitForFunction(()=>window.routeAudio.peak>0 && window.routeAudio.music,null,{timeout:5000});
  } finally { session.audio = await page.evaluate(()=>window.routeAudio); }
  await context.close();
  context = null;
}
async function fullscreen() {
  const {active,supported} = report.sessions[0].fullscreen;
  // A browser may disable the Fullscreen API or reject the entry gesture.
  // Distinguish those restrictions from a working enter/exit round trip.
  if (!supported || !active) return;
  const before = boardFingerprint(await player.state());
  await player.press('#control-options');
  for (const enabled of [false,true,false]) {
    await player.press('#fullscreen');
    await page.waitForFunction(value=>Boolean(document.fullscreenElement)===value,enabled);
    await capture(enabled?'fullscreen':'windowed');
    assert.equal((await player.library()).settings.fullscreen,enabled);
  }
  await player.press('#return');
  assert.deepEqual(boardFingerprint(await player.state()),before);
}
async function resize(width,height) {
  const expected = boardFingerprint(await player.state());
  await page.setViewportSize({width,height});
  await page.waitForFunction(({width,height}) => innerWidth===width && innerHeight===height &&
    document.querySelector('#game').classList.contains('portrait')===(width<height && width<760),{width,height});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  const bounds = await page.locator('.tile-hit').evaluateAll(nodes => {
    const r = nodes.map(t => t.getBoundingClientRect());
    return {count:r.length,minWidth:Math.min(...r.map(t=>t.width)),
      inside:r.every(t=>t.x>=-0.5 && t.y>=-0.5 && t.right<=innerWidth+.5 && t.bottom<=innerHeight+.5),
      overlaps:r.filter((a,i)=>r.slice(i+1).some(b=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>.25 &&
        Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>.25)).length};
  });
  await capture('resize',{width,height,...bounds});
  assert.equal(bounds.count,52);
  assert.ok(bounds.inside);
  assert.equal(bounds.overlaps,0);
  assert.deepEqual(boardFingerprint(await player.state()),expected);
}

const gem = t => ['gold','sapphire','diamond'].includes(t.type);
const usedGem = move => move.used.some(type=>gem({type}));
const hasQu = m => m.word.includes('QU');
const accented = new Map(Object.entries({
  EEN:'één',CAFE:'café',IDEEEN:'ideeën',ZEEEN:'zeeën',REEEL:'reëel',UBERHAUPT:'überhaupt',
  CREME:'crème',PRIVE:'privé',FIANCE:'fiancé',ENQUETE:'enquête',COUPE:'coupé',
  COOPERATIE:'coöperatie',SKIEN:'skiën',
}));
function choose(s,seen) {
  const choices = words(s);
  assert.ok(choices.length,'No legal moves found');
  const target = choices.find(m=>m.word===s.bonusWord);
  if (!seen.bonus && target) return target;
  if (!seen.quWord && choices.some(hasQu)) return choices.find(hasQu);
  if (!seen.accentWord && choices.some(m=>accented.has(m.word))) return choices.find(m=>accented.has(m.word));
  const consumeGem = choices.find(m=>m.path.some(i=>gem(s.board[i])));
  if (!seen.bonus && s.level>=2) {
    // Look ahead at possible plays on a copy. The chosen bonus word is
    // initially unknown and may not be reachable from the present layout.
    const frontier = [];
    for (const m of choices.slice(0,60)) {
      const after = tryMove(s,m);
      if (after.gameOver || !after.bonusWord) continue;
      if (pathFor(after,after.bonusWord)) return m;
      if (frontier.length<10) frontier.push([m,after]);
    }
    for (const [m,after] of frontier) {
      for (const n of words(after).slice(0,32)) {
        const next = tryMove(after,n);
        if (!next.gameOver && next.bonusWord && pathFor(next,next.bonusWord)) return m;
      }
    }
  }
  if (!seen.gemUsed && consumeGem) return consumeGem;
  if (!seen.gem) return choices.find(m=>m.word.length>=6) ?? choices[0];
  return choices[0];
}
function lose(s) {
  // A real loss is quickest by using tiles below the fire and leaving the
  // flame itself intact. This is a strategy, not an edit to the save.
  const columns = s.board.flatMap((t,i)=>t.type==='fire' ? [position(i)] : []);
  const rank = ({path,score}) => {
    if (path.some(i=>s.board[i].type==='fire')) return -1e6;
    const support = columns.map(f=>path.filter(i=>position(i).col===f.col && position(i).row>f.row).length);
    return 10000*Math.max(0,...support)-score;
  };
  return words(s).sort((a,b)=>rank(b)-rank(a))[0];
}
async function representative() {
  const seen = report.coverage = {};
  for (let turn=0;turn<30;turn++) {
    const s = await player.state();
    if (s.gameOver) break;
    const index = s.board.findIndex(t=>t.letter==='Q');
    if (!seen.qu && index>=0) {
      await player.drag([index]);
      const text = await page.locator('#announcer').textContent();
      assert.equal(text,'QU');
      await capture('qu',{index,text});
      seen.qu = true;
      await player.clear();
    }
    if (!seen.shuffle && seen.bonus && seen.gem && (seen.gemUsed || turn>=9)) {
      await player.shuffle();
      seen.shuffle = true;
      seen.fire = true;
      continue;
    }
    const choice = seen.shuffle ? lose(s) : choose(s,seen);
    const move = await player.playWord(choice);
    seen.levelUp ||= move.level>1;
    seen.quWord ||= hasQu(move);
    seen.accentWord ||= accented.get(move.word);
    seen.gem ||= move.gems>0 || usedGem(move);
    seen.gemUsed ||= usedGem(move);
    seen.bonus ||= move.bonus>0;
    seen.fire ||= move.fire>0;
  }
  const done = await player.state();
  assert.ok(done.gameOver,'No natural loss after 30 turns');
  await player.book(true);
  await page.locator('#control-score-continue').waitFor();
  const lib = await player.library();
  const earned = lib.scores.find(row=>row.gameId===done.gameId);
  assert.equal(earned?.score,done.score);
  assert.equal(lib.profiles[0].saves.classic,undefined);
  await checkScores(earned);
  await player.press('#control-score-continue');
  const retry = await player.begin();
  assert.notEqual(retry.gameId,done.gameId);
  await player.playWord();
  await capture('retry',{gameId:retry.gameId});
  for (const key of ['levelUp','bonus','gem','shuffle','fire']) assert.ok(seen[key],key+' missing');
}
async function checkScores(earned) {
  const rows = await page.locator('#controls ol').allTextContents();
  assert.equal(rows.length,4);
  assert.ok(rows[0].includes(earned.name+': '+earned.score+' punten'));
  await capture('scores',{rows});
}

try {
  await launch();
  const name = 'Zoë Één';
  await player.create(name);
  await player.begin();
  assert.ok(report.events.some(e=>e.type==='tutorial'),'Missing first-time tutorial');
  const settings = await player.settings();
  await fullscreen();
  // Optionally try new games through the regular menu to seek a rare Qu tile.
  // This is restricted to this test's brand new disposable profile.
  if (!smoke && attempts) {
    for (let n=0;n<attempts;n++) {
      if (words(await player.state()).some(hasQu)) break;
      await player.leave();
      await player.begin('classic',{restart:true});
    }
  }
  await resize(touch?390:960,touch?844:640);
  await player.invalidAndBacktrack();
  if (touch) {
    await resize(844,390);
    await player.invalidAndBacktrack();
    await resize(390,844);
  }
  if (smoke) await player.playWord();
  else await representative();
  const savedClassic = boardFingerprint(await player.state());
  await player.leave();
  await player.begin('action');
  for (let i=0;i<3;i++) await player.playWord();
  const savedAction = boardFingerprint(await player.state());
  await player.leave();
  const before = await player.library();
  assert.deepEqual(boardFingerprint(before.profiles[0].saves.classic),savedClassic);
  assert.deepEqual(boardFingerprint(before.profiles[0].saves.action),savedAction);
  await close();
  await launch();
  const after = await player.library();
  const otherKey = classic ? 'bookworm-nl-v1' : 'bookworm-nl-classic-v1';
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),otherKey),null,'Unexpected write to other edition');
  assert.equal(after.active,before.active);
  assert.equal(after.profiles[0].name,name);
  assert.equal(after.profiles[0].showHints,false);
  assert.equal(after.profiles[0].hideTutorial,true);
  assert.equal(after.settings.sound,settings.sound);
  assert.deepEqual(after.scores,before.scores);
  assert.deepEqual(boardFingerprint(after.profiles[0].saves.action),savedAction);
  if (!smoke) {
    await player.press('#control-hall');
    await checkScores(after.scores[0]);
    await player.press('#control-score-continue');
  }
  const resumed = await player.begin('classic',{resume:true});
  assert.deepEqual(boardFingerprint(resumed),savedClassic);
  await capture('resume',{player:name,before:savedClassic,verifiedAction:savedAction});
  await player.playWord();
  await close();
  assert.deepEqual(report.errors,[]);
  report.status = 'passed';
} catch (error) {
  report.status = 'failed';
  report.failure = error.stack;
  if (process.env.BW_TOUCH_EVENTS) console.log(await page.evaluate(()=>inputTrace.slice(-18)));
  if (page && !page.isClosed()) await page.screenshot({path:join(out,'failure.png'),timeout:5000}).catch(()=>{});
  throw error;
} finally {
  if (context) await context.close().catch(()=>{});
  await rm(profile,{recursive:true,force:true});
  report.duration = Date.now()-start;
  await evidence();
  console.log(JSON.stringify({out,status:report.status,seconds:Math.round(report.duration/1000),
    coverage:report.coverage,errors:report.errors,warnings:report.warnings.length}));
}
