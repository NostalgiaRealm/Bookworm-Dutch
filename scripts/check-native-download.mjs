// Called only by validate-native-reader.py, on two synthetic .dat files in
// a temporary directory. Every import uses the normal game file chooser.
import assert from 'node:assert/strict';
import { readFile,writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { Player } from './play-player.mjs';
import { serve } from './qa-host.mjs';

const [folder,site]=process.argv.slice(2);
const host=site==='--live' ? null : await serve(null,site);
const root=host?.url ?? 'https://games.nostalgiarealm.com/bookwormdutch/';
const browser=await chromium.launch({args:host?['--ignore-certificate-errors-spki-list='+host.spki]:[]});
try {
  for(const classic of [false,true]) for(const mode of ['classic','action']){
    const edition=classic?'classic':'recomp';
    const url=classic?root+'classic/':root;
    const name=edition+'-'+mode;
    const ctx=await browser.newContext({acceptDownloads:true});
    const page=await ctx.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const player=new Player(page,{classic});
    const currentSave=async()=>{
      const library=await player.library();
      return library.profiles.find(p=>p.id===library.active).saves[mode];
    };
    const openFiles=async()=>{
      await player.press('#control-profiles');
      await player.press('#backup');
    };
    const download=async prefix=>{
      await openFiles();
      const event=page.waitForEvent('download');
      await player.press('#native-'+mode);
      const file=await event;
      assert.equal(file.suggestedFilename(),mode+'.dat');
      await file.saveAs(join(folder,prefix+name+'.dat'));
    };
    try {
      await player.open(url);
      await player.create('Leesproef');
      await openFiles();
      const chooser=page.waitForEvent('filechooser');
      await player.press('#import-backup');
      const input=join(folder,mode+'.dat');
      await (await chooser).setFiles(input);
      await page.locator('#import-name').fill('Leesproef '+mode);
      await player.press('#import-confirm');
      // A byte-identical download can reuse the raw file. Check the decoded
      // state separately, before resuming the game starts its clock.
      const imported=await currentSave();
      assert.equal(imported.mode,mode);
      assert.equal(imported.elapsedMs,125000);
      assert.equal(imported.levelElapsedMs,55000);
      assert.equal(imported.actionClock,mode==='action'?1720:0);
      assert.deepEqual(imported.selected,[0,1,2]);
      assert.deepEqual(imported.selected.map(i=>imported.board[i].letter),[...'HET']);
      assert.deepEqual(imported.selected.map(i=>imported.board[i].type),['normal','green','gold']);
      await download('roundtrip-');
      assert.deepEqual(await readFile(join(folder,'roundtrip-'+name+'.dat')),await readFile(input));

      // Relaunch the imported profile, explicitly play the word and save it.
      await player.open(url);
      const before=await player.begin(mode,{resume:true});
      assert.equal(before.score,4210);
      assert.equal(before.level,2);
      assert.deepEqual(before.selected,[0,1,2]);
      // The board ignores input while the initial tiles drop. Wait in game time.
      await page.waitForFunction(()=>window.bookworm.getState().elapsedMs>=126400);
      await player.press('#control-submit');
      await page.waitForFunction(()=>window.bookworm.getState().score>4210);
      const after=await player.state();
      assert.equal(after.history[0].word,'HET');
      assert.equal(after.level,2);
      assert.equal(after.score,5020);
      await player.press('#dialog-layer #okay');
      await player.leave();
      const saved=await currentSave();
      assert.equal(saved.score,after.score);
      assert.equal(saved.selected.length,0);
      await download('played-');
      await writeFile(join(folder,name+'.json'),JSON.stringify(saved));
      assert.deepEqual(errors,[]);
      console.log(name, browser.version(), 'HET',before.score,'->',saved.score);
    } finally { await ctx.close(); }
  }
} finally {
  await browser.close();
  host?.close();
}
