// Test the published build with a disposable user directory and pointer input.
// Wait for native fullscreen transitions before interacting with the next view.
import { _electron as electron } from 'playwright';
import { readFileSync, mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join,resolve } from 'node:path';
import assert from 'node:assert/strict';
import { Player, boardFingerprint } from './play-player.mjs';

const platform=process.platform==='darwin'?'mac':process.platform==='win32'?'win':'linux';
const target=platform+'-'+process.arch;
assert.equal(target,process.env.TARGET || target);
const exe=process.argv[2] || resolve('packaged',platform==='mac'
  ?'Bookworm Dutch.app/Contents/MacOS/Bookworm Dutch':'Bookworm Dutch.exe');
const profile=mkdtempSync(join(tmpdir(),'bookworm-smoke-'));
const directory=resolve(process.env.BOOKWORM_SMOKE_OUTPUT || 'validation');
mkdirSync(directory,{recursive:true});
const report={target,status:'failed',sessions:[]};
let app,page,session;
const screenshot=name=>page.screenshot({path:join(directory,name+'.png'),timeout:10000});
async function ready(full) {
  await page.waitForFunction(async desired=>document.visibilityState==='visible' &&
    window.desktop && await window.desktop.isFullscreen()===desired,full,{timeout:20000});
  // Cocoa's enter/leave animation can outlast the change to isFullScreen.
  await page.waitForTimeout(platform==='mac'?1500:450);
  await page.bringToFront();
  await page.waitForFunction(()=>document.hasFocus() && !document.hidden);
  assert.equal(await page.evaluate(()=>window.desktop.isFullscreen()),full);
}
async function key(keyCode) {
  await app.evaluate(({BrowserWindow},keyCode)=>{
    const win=BrowserWindow.getAllWindows()[0];
    win.focus();
    for(const type of ['keyDown','keyUp'])win.webContents.sendInputEvent({type,keyCode});
  },keyCode);
}
async function launch(resume) {
  session={resume,events:[],errors:[]};
  report.sessions.push(session);
  app=await electron.launch({executablePath:exe,args:['--user-data-dir='+profile],timeout:60000});
  page=await app.firstWindow();
  page.on('pageerror',err=>session.errors.push(err.message));
  page.on('crash',()=>session.errors.push('Renderer crashed'));
  session.version=await app.evaluate(({app})=>app.getVersion());
  assert.equal(session.version,JSON.parse(readFileSync('package.json')).version);
  await page.locator('#control-start').waitFor({timeout:60000});
  await ready(true);
  session.fullscreenOnStart=true;
  const p=new Player(page,{onEvent:async(type,data)=>session.events.push({type,...data})});
  await screenshot(resume?'return':'title');
  if(!resume){
    await key('F11');
    await ready(false);
    await key('F11');
    await ready(true);
    session.f11=true;
  }
  await p.press('#control-start');
  if(!resume)await p.create('Boeken');
  else await page.locator('#control-profiles').waitFor();
  await p.begin('classic',{resume});
  await p.unpause();
  return p;
}
async function close(){
  assert.deepEqual(session.errors,[]);
  await app.close();
  app=page=null;
}
try {
  let p=await launch(false);
  session.first=await p.playWord();
  await screenshot('board');
  await p.unpause();
  await key('Escape');
  await page.locator('#return').waitFor();
  await ready(true);
  await screenshot('options');
  session.escapePausesInFullscreen=true;
  await p.press('#return');
  await p.leave();
  const library=await p.library();
  const board=boardFingerprint(library.profiles[0].saves.classic);
  await close();
  p=await launch(true);
  assert.deepEqual(boardFingerprint(await p.state()),board);
  session.continued=await p.playWord();
  assert.ok(session.continued.score>board.score);
  await screenshot('continued');
  await p.leave();
  await close();
  report.status='passed';
} catch(error) {
  report.error=error.message;
  if(page)await screenshot('failure').catch(()=>{});
  console.error(error);
  process.exitCode=1;
} finally {
  writeFileSync(join(directory,'check.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify(report));
  if(app)await app.close().catch(()=>{});
}
