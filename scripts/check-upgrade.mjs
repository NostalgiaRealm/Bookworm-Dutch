/**
 * Isolated staging by default. Give the previously deployed tree (including
 * classic/) and the extracted combined candidate web ZIP as the arguments.
 * The live test additionally needs an explicit local deployment script.
 */
import {chromium} from 'playwright';
import {serve,hash} from './qa-host.mjs';
import {Player,boardFingerprint} from './play-player.mjs';
import {execFileSync} from 'node:child_process';
import {readFileSync,mkdirSync,writeFileSync,mkdtempSync} from 'node:fs';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';

const [previous,current,deploy] = process.argv.slice(2);
const live=!!deploy;
const dir=resolve(process.env.BOOKWORM_QA_DIR||'release/qa211',live?'live':'staging');
mkdirSync(dir,{recursive:true});
const host = live?null:await serve(previous,current);
const base = live?'https://games.nostalgiarealm.com/bookwormdutch/':host.url;
const data={base,live,tests:[],errors:[],validators:[],started:new Date().toISOString()};
const sessions=new Set();
function report(){writeFileSync(join(dir,'report.json'),JSON.stringify({...data,requests:host?.trace},null,2));}
function code(root,classic) {
  const bundle=readFileSync(join(root,classic?'classic':'','index.html'),'utf8').match(/src="[^"]*?([^\/"]+\.js)"/)[1];
  return {bundle,hash:hash(readFileSync(join(root,classic?'classic':'','assets',bundle)))};
}
async function inspect(ctx,run) {
  await ctx.addInitScript(()=>{
    window.upgradeSound={music:0, effects:0};
    const play=HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play=function(...args){
      this.addEventListener('timeupdate',()=>{if(!this.muted && this.currentTime>0 && this.volume>0)window.upgradeSound.music=Math.max(window.upgradeSound.music,this.currentTime)});
      return play.apply(this,args);
    };
    const start=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...args){
      const ret=start.apply(this,args);
      if(this.buffer?.duration && this.context.state==='running')window.upgradeSound.effects++;
      return ret;
    };
  });
  const page=ctx.pages()[0], cdp=await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  const sent=new Map(), log={version:ctx.browser()?.version(),http:[],audio:[]};
  run.launches.push(log);
  cdp.on('Network.requestWillBeSent',({requestId,request})=>{
    if(!/^https?:/.test(request.url))return;
    if(!request.url.startsWith(base))data.errors.push('Unexpected request '+request.url);
    const item={url:request.url,range:request.headers.Range??null,ifRange:request.headers['If-Range']??null};
    sent.set(requestId,item);log.http.push(item);
  });
  cdp.on('Network.responseReceived',({requestId,response:r})=>{
    const item=sent.get(requestId);if(!item)return;
    const h=Object.fromEntries(Object.entries(r.headers).map(([k,v])=>[k.toLowerCase(),v]));
    Object.assign(item,{status:r.status,cache:r.fromDiskCache??false,etag:h.etag??null,lastModified:h['last-modified']??null,
      contentRange:h['content-range']??null,expected:Number(h['content-length'])||null});
    if(r.status>=400)data.errors.push(r.url+' '+r.status);
  });
  cdp.on('Network.responseReceivedExtraInfo',({requestId,statusCode})=>{
    const item=sent.get(requestId);if(item)item.wireStatus=statusCode;
  });
  cdp.on('Network.loadingFinished',({requestId,encodedDataLength})=>{
    const item=sent.get(requestId);if(item)item.encodedTransfer=encodedDataLength;
  });
  cdp.on('Network.dataReceived',({requestId,dataLength})=>{
    const item=sent.get(requestId);if(item)item.decoded=(item.decoded??0)+dataLength;
  });
  page.on('pageerror',e=>data.errors.push(e.message));
  page.on('crash',()=>data.errors.push('crash'));
  return {page,log};
}
async function launch(test,root) {
  const {run}=test;
  const ctx=await chromium.launchPersistentContext(test.profile,{args:live?[]:['--ignore-certificate-errors-spki-list='+host.spki],viewport:{width:1024,height:768}});
  sessions.add(ctx);
  const {page,log}=await inspect(ctx,run);
  const p=new Player(page,{classic:run.classic});
  Object.assign(test,{p,ctx,page,log});
  const expected=code(root,run.classic);
  const bundle=page.waitForResponse(r=>r.url()===new URL('assets/'+expected.bundle,test.url).href)
    .then(r=>r.body()).then(hash).catch(()=>null);
  await p.open(test.url);
  log.receivedSha256=await bundle;
  assert.equal(log.receivedSha256,expected.hash,'Executed JavaScript differs from disk');
  log.script=await page.evaluate(()=>[...document.scripts].find(s=>s.type==='module').src.split('/').pop());
  assert.equal(log.script,expected.bundle);
  log.expectedSha256=expected.hash;
  return p;
}
async function close(t){
  await t.ctx.close();
  sessions.delete(t.ctx);
  report();
}
async function sound(t) {
  try {
    await t.page.waitForFunction(()=>window.upgradeSound.music>0 && window.upgradeSound.effects>0);
  } finally { t.log.audio.push(await t.page.evaluate(()=>window.upgradeSound)); }
}
async function setup(classic,profile) {
  const run={classic,profile,launches:[]};data.tests.push(run);
  const t={url:base+(classic?'classic/':''),run,profile:mkdtempSync(join(dir,profile+'-'))};
  const p=await launch(t,['clean','import'].includes(profile)?current:previous);
  await p.create('Test '+profile);
  await p.begin();
  run.settings=await p.settings();
  run.first=await p.playWord();
  await sound(t);
  run.scoreTable=(await p.library()).scores;
  run.saved=boardFingerprint(await p.state());
  await t.page.screenshot({path:join(dir,(classic?'classic-':'main-')+profile+'-before.png')});
  if(profile==='return')await close(t);
  report();
  return t;
}
async function exercise(t) {
  const {run}=t;
  if(run.profile==='return'){
    const p=await launch(t,current);
    const lib=await p.library();
    assert.equal(lib.settings.sound,run.settings.sound);
    assert.deepEqual(lib.scores,run.scoreTable);
    assert.equal(lib.profiles[0].name,'Test '+run.profile);
    await p.begin('classic',{resume:true});
  }
  const {p}=t;
  await p.unpause();
  assert.deepEqual(boardFingerprint(await p.state()),run.saved);
  run.next=await p.playWord();
  assert.ok(run.next.score>run.first.score);
  await p.leave();
  await p.begin('action');
  run.action=await p.playWord();
  await sound(t);
  await p.leave();
  const lib=await p.library();
  assert.equal(lib.profiles[0].saves.action.score,run.action.score);
  assert.equal(lib.profiles[0].saves.classic.score,run.next.score);
  await close(t);
  const after=await launch(t,current);
  const restored=await after.library();
  assert.deepEqual(restored.scores,lib.scores);
  assert.equal(restored.settings.sound,run.settings.sound);
  for(const mode of ['classic','action']){
    const s=await after.begin(mode,{resume:true});
    assert.deepEqual(boardFingerprint(s),boardFingerprint(lib.profiles[0].saves[mode]));
    (run.restartedMoves??=[]).push(await after.playWord());
    await sound(t);
    await after.leave();
  }
  await sound(t);
  await t.page.screenshot({path:join(dir,(run.classic?'classic-':'main-')+run.profile+'-after.png')});
  await close(t);
  run.result='passed';
  console.log(run.classic?'classic':'recomp',run.profile,run.first.score,run.next.score,run.action.score);
}
async function ranges() {
  const ctx=await chromium.launch({headless:true,args:['--ignore-certificate-errors-spki-list='+host.spki]});
  try {
    const page=await ctx.newPage();
    await page.goto(base,{waitUntil:'domcontentloaded'});
    const read=async(name,start,end,etag,root,expected)=>{
      const result=await page.evaluate(async({name,start,end,etag})=>{
        const headers={Range:'bytes='+start+'-'+end};
        if(etag)headers['If-Range']=etag;
        const r=await fetch(name,{headers,cache:'no-store'});
        const b=await r.arrayBuffer();
        const digest=await crypto.subtle.digest('SHA-256',b);
        return {code:r.status,length:b.byteLength,etag:r.headers.get('etag'),range:r.headers.get('content-range'),
          hash:[...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,'0')).join('')};
      },{name,start,end,etag});
      const original=readFileSync(join(root,name));
      assert.equal(result.code,expected);
      if(expected===206)assert.equal(result.range,'bytes '+start+'-'+end+'/'+original.length);
      const slice=expected===206?original.subarray(start,end+1):original;
      assert.equal(result.length,slice.length);
      assert.equal(result.hash,hash(slice));
      data.validators.push({name,start,end,ifRange:etag,...result});
      return result.etag;
    };
    const file='assets/music/action.ogg';
    assert.deepEqual(readFileSync(join(previous,file)),readFileSync(join(current,file)));
    const tag=await read(file,0,4095,null,previous,206);
    const html=await read('index.html',0,15,null,previous,206);
    host.state.current=true;
    await read(file,8192,12287,tag,current,206);
    await read('index.html',0,15,html,current,200);
    host.state.rev++;
    const tag2=await read(file,16384,20479,tag,current,200);
    await read(file,16384,20479,tag2,current,206);
    host.state.rev=0;
  } finally {await ctx.close();}
}
async function importClassic(){
  const t=await setup(true,'import');
  await t.p.leave();
  const src=await t.p.library();
  const p=new Player(t.page);
  await p.open(base);
  const target=await p.library();
  assert.equal(target.profiles[0].saves.classic.score,src.profiles[0].saves.classic.score);
  await p.begin('classic',{resume:true});
  await p.playWord();
  await p.leave();
  assert.deepEqual(await t.p.library(),src);
  await p.press('#control-profiles');await p.press('#backup');await p.press('#import-classic');
  await p.press('#import-confirm');
  assert.equal((await p.library()).profiles.length,2);
  assert.deepEqual(await t.p.library(),src);
  t.run.result='passed';
  await close(t);
}
try {
  const cases=[];
  for(const classic of [false,true]) for(const role of ['return','open'])cases.push(await setup(classic,role));
  if(live)execFileSync(resolve(deploy),[],{stdio:'inherit'});
  else await ranges();
  data.switched=new Date().toISOString();
  report();
  // Keep the remaining old tabs alive for independent verification if one
  // profile fails after the switch. No test creates a second deployment.
  async function check(name,run) {
    try { await run(); }
    catch (error) {
      data.errors.push(name+' '+error.message);
      console.error(name,error);
    } finally { report(); }
  }
  for(const t of cases) await check((t.run.classic?'classic ':'recomp ')+t.run.profile,()=>exercise(t));
  for(const classic of [false,true]) {
    await check(classic?'classic clean':'recomp clean',async()=>exercise(await setup(classic,'clean')));
  }
  await check('import',importClassic);
  assert.deepEqual(data.errors,[]);
  data.result='passed';
} finally {
  for(const ctx of sessions)await ctx.close();
  host?.close();
  report();
}
