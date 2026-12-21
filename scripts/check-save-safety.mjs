// node scripts/check-save-safety.mjs dist [--classic] [--baseline]
// Use --baseline only with the unmodified 2.0.1 export or the old isolated
// Classic export. Malformed data is restricted to fresh local Chromium contexts.
import assert from 'node:assert/strict';
import {resolve,join} from 'node:path';
import {mkdir,readFile} from 'node:fs/promises';
import {preview} from 'vite';
import {chromium} from 'playwright';

const classic=process.argv.includes('--classic'),baseline=process.argv.includes('--baseline');
const directory=resolve(process.argv.slice(2).find(arg=>!arg.startsWith('--'))??'dist');
const captures=process.env.BOOKWORM_SAVE_EVIDENCE;
const key=classic?'bookworm-nl-classic-v1':'bookworm-nl-v1';
const server=await preview({configFile:false,build:{outDir:directory},preview:{host:'127.0.0.1',port:0}});
const origin='http://127.0.0.1:'+server.httpServer.address().port;
const report={classic,baseline};
const errors=[];
let browser;

async function session(raw){
  const storageState=raw===undefined?undefined:{cookies:[],origins:[{origin,localStorage:[{name:key,value:raw}]}]};
  const context=await browser.newContext({storageState,viewport:{width:960,height:720}});
  context.setDefaultTimeout(12000);
  context.on('page',page=>page.on('pageerror',error=>errors.push(error.message)));
  return context;
}
async function open(context){
  const page=await context.newPage();
  await page.goto(origin);
  await page.locator('#control-start').waitFor();
  return page;
}
const click=(page,id)=>page.locator('#'+id).click();
const raw=page=>page.evaluate(key=>localStorage.getItem(key),key);
const board=page=>page.evaluate(()=>window.bookworm.getState());
async function enterBoard(page){
  await click(page,'control-start');
  await click(page,'control-classic');
  await click(page,'yes');
  await page.locator('#control-tile-0').waitFor();
  return board(page);
}
async function capture(page,name){
  if(!captures)return;
  await mkdir(captures,{recursive:true});
  await page.screenshot({path:join(captures,(classic?'classic':'recomp')+'-'+name+'.png')});
}
async function savedCopy(page){
  const [file]=await Promise.all([page.waitForEvent('download'),click(page,'save-copy')]);
  return readFile(await file.path(),'utf8');
}
try{
  browser=await chromium.launch();
  const context=await session(),old=await open(context),player=await open(context);
  await click(player,'control-start');
  await player.fill('#player-name','Roos');
  await player.locator('#profile-form button[type=submit]').click();
  await click(player,'control-classic');
  await player.check('#hide-tutorial');
  await click(player,'control-help-continue');
  await player.waitForFunction(()=>window.bookworm.getState()?.elapsedMs>1400);
  await click(player,'control-tile-0');
  assert.deepEqual((await board(player)).selected,[0]);
  await click(player,'control-leave');
  await click(player,'yes');
  const before=await raw(player),saved=JSON.parse(before);
  const game=saved.profiles[0].saves.classic;
  assert.equal(game.board.length,52);
  await Promise.all([old.waitForEvent('close'),old.close({runBeforeUnload:true})]);
  report.staleClosePreserved=(await raw(player))===before;
  assert.equal(report.staleClosePreserved,!baseline,'stale title tab closed over newer save');
  if(!baseline){
    await player.reload();
    const resumed=await enterBoard(player);
    assert.deepEqual(resumed.board,game.board);
    assert.equal(resumed.gameId,game.gameId);
    assert.deepEqual(resumed.selected,[0]);
    report.resumedAfterClose=true;
  }
  await context.close();

  saved.settings.fullscreen=false;
  const valid=JSON.stringify(saved);
  if(!baseline){
    const conflict=await session(valid);
    const stale=await open(conflict);
    await click(stale,'control-start');
    const active=await open(conflict);
    await enterBoard(active);
    await click(active,'control-options');
    await click(active,'hints');
    await stale.locator('#save-reload').waitFor();
    await capture(stale,'conflict');
    assert.equal(JSON.parse(await savedCopy(stale)).library.profiles[0].name,'Roos');
    const updated=await raw(active);
    await Promise.all([stale.waitForEvent('load'),click(stale,'save-reload')]);
    assert.equal(await raw(active),updated);
    assert.equal((await enterBoard(stale)).gameId,game.gameId);
    report.concurrentSettingsPreserved=true;
    await conflict.close();
  }

  game.board=[];
  const broken=await session(JSON.stringify(saved)),damaged=await open(broken);
  await click(damaged,'control-start');
  await click(damaged,'control-classic');
  await click(damaged,'yes');
  const afterFailure=JSON.parse(await raw(damaged)).profiles[0].saves.classic;
  report.failedResumePreserved=afterFailure.gameId===game.gameId && afterFailure.board.length===0;
  assert.equal(report.failedResumePreserved,!baseline,'failed resume unexpectedly replaced old board');
  if(!baseline){
    assert.deepEqual(afterFailure,game);
    assert.equal(await damaged.locator('#dialog-title').textContent(),'LADEN MISLUKT');
    await capture(damaged,'failed-resume');
    await click(damaged,'yes'); // Back to menu without replacing.
    await click(damaged,'control-classic');
    await click(damaged,'no'); // New game, then cancel confirmation.
    await click(damaged,'no');
    assert.deepEqual(JSON.parse(await raw(damaged)).profiles[0].saves.classic,game);
    await click(damaged,'control-classic');
    await click(damaged,'no');
    await click(damaged,'yes'); // Explicit replacement.
    const replacement=await board(damaged);
    assert.equal(replacement.board.length,52);
    assert.notEqual(replacement.gameId,game.gameId);
    await damaged.reload();
    assert.equal((await enterBoard(damaged)).gameId,replacement.gameId);
    report.replacedOnConfirmationAndResumed=true;
  }
  await broken.close();

  const bytes='{"version":1,"profiles":[',bad=await session(bytes),corrupt=await open(bad);
  await click(corrupt,'control-start');
  await corrupt.locator('#dialog-title').waitFor();
  report.unreadableLibraryPreserved=(await raw(corrupt))===bytes;
  assert.equal(report.unreadableLibraryPreserved,!baseline);
  if(!baseline){
    await capture(corrupt,'unreadable');
    assert.equal(await savedCopy(corrupt),bytes);
    await click(corrupt,'save-reset');
    await click(corrupt,'no');
    assert.equal(await raw(corrupt),bytes);
    await click(corrupt,'save-reset');
    await Promise.all([corrupt.waitForEvent('load'),click(corrupt,'yes')]);
    await click(corrupt,'control-start');
    await corrupt.locator('#player-name').waitFor();
    assert.deepEqual(JSON.parse(await raw(corrupt)).profiles,[]);
    report.downloadedExactBytesAndReset=true;
  }
  await bad.close();
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({...report,browser:browser.version()}));
}finally{
  await browser?.close();
  await server.close();
}
