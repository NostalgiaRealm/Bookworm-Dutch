// Run against the extracted combined web ZIP or the public game.
// Identify decoded Ogg samples by their byte length and first 40 bytes.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { Player, words } from './play-player.mjs';
import { serve } from './qa-host.mjs';

const target = process.argv[2];
assert.ok(target, 'Pass the extracted web ZIP directory or --live');
const before = process.argv.includes('--before');
const names = {};
for (const file of readdirSync('public/assets/sounds/')) {
  if (!file.endsWith('.ogg')) continue;
  const bytes = readFileSync('public/assets/sounds/' + file);
  const key = bytes.length + ':' + Array.from(bytes.subarray(0, 40)).join();
  assert.ok(!(key in names), 'Ambiguous Ogg signature for ' + file);
  names[key] = file.slice(0, -4);
}
const host = target === '--live' ? null : await serve(null, target);
const base = host?.url ?? 'https://games.nostalgiarealm.com/bookwormdutch/';
const browser = await chromium.launch({args:host ? ['--ignore-certificate-errors-spki-list=' + host.spki] : []});
try {
  for (const classic of [false, true]) for (const touch of [false, true]) {
    const ctx = await browser.newContext({hasTouch:touch, viewport:touch ? {width:390,height:844} : {width:1000,height:750}});
    const page = await ctx.newPage();
    await page.addInitScript(names => {
      const tags = new WeakMap();
      const decode = BaseAudioContext.prototype.decodeAudioData;
      BaseAudioContext.prototype.decodeAudioData = function(data, ...args) {
        const name = names[data.byteLength + ':' + Array.from(new Uint8Array(data, 0, 40)).join()];
        return decode.call(this, data, ...args).then(buffer => {
          tags.set(buffer, name);
          return buffer;
        });
      };
      window.sounded = [];
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function(...args) {
        const result = start.apply(this, args);
        if (this.context.state === 'running') window.sounded.push(tags.get(this.buffer));
        return result;
      };
    }, names);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const player = new Player(page, {classic,touch});
    const url = classic ? base + 'classic/' : base;
    try {
      await player.open(url);
      await player.create('Leesproef');
      await player.begin();
      await page.waitForFunction(() => window.bookworm.getState().elapsedMs >= 1800);
      const state = await player.state();
      const w = words(state).find(x => x.word.length === 3 && x.path.length === 3 &&
        x.path.every(i => state.board[i].type === 'normal'));
      assert.ok(w, 'Expected a three-letter word on normal tiles');
      await page.evaluate(() => window.sounded = []);
      for (const pt of await player.points(w.path)) {
        await player.pointer('down', pt);
        await player.pointer('up');
        await page.waitForTimeout(140);
      }
      assert.deepEqual((await player.state()).selected, w.path);
      await player.press('#control-submit');
      await page.waitForTimeout(1300);
      const sounds = await page.evaluate(() => window.sounded);
      const cues = ['buttonclick','nextselect','wordcomplete','up1','up2','up3'];
      assert.deepEqual(sounds.filter(x => cues.includes(x)), [
        'nextselect','nextselect','nextselect', ...(before ? [] : ['buttonclick']),
        'wordcomplete','up1','up2','up3'
      ]);
      if (await page.locator('#okay').isVisible()) await player.press('#okay');
      const s = await player.state();
      await player.leave();
      await player.open(url);
      const next = await player.begin('classic', {resume:true});
      assert.ok(s.score > 0);
      assert.equal(next.score, s.score);
      assert.deepEqual(next.board.map(t => t.letter), s.board.map(t => t.letter));
      assert.deepEqual(errors, []);
      console.log(JSON.stringify({classic,touch,word:w.word,score:s.score,sounds,restored:true,errors}));
    } finally { await ctx.close(); }
  }
} finally {
  await browser.close();
  host?.close();
}
