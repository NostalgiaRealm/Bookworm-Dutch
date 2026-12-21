// Usage: node scripts/check-webkit-music.mjs <extracted combined web ZIP> [--intro]
// Use --live in place of the directory to verify both public routes.
// BOOKWORM_WEBKIT optionally supplies a local Playwright WebKit executable.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {webkit} from 'playwright';
import {Player, boardFingerprint} from './play-player.mjs';
import {serve} from './qa-host.mjs';

const root = process.argv[2];
const live = root === '--live';
assert.ok(root && (live || !root.startsWith('--')), 'Pass the combined web directory or --live');
const {music} = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', import.meta.url)));

// Observe the actual music gain after volume control. A playing flag or the
// largest media position alone missed the silent WebKit transitions.
function observeSongs() {
  const outputs = new WeakMap();
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function(target, ...args) {
    if (this instanceof AudioBufferSourceNode) outputs.set(this, target);
    return connect.call(this, target, ...args);
  };
  const start = AudioBufferSourceNode.prototype.start;
  const active = new Set();
  // WebKit can release a disconnected source without delivering its ended event.
  const stop = AudioBufferSourceNode.prototype.stop;
  AudioBufferSourceNode.prototype.stop = function(...args) {
    const result = stop.apply(this, args);
    if (!args[0] || args[0] <= this.context.currentTime) active.delete(this);
    return result;
  };
  let current, count = 0;
  AudioBufferSourceNode.prototype.start = function(...args) {
    const result = start.apply(this, args);
    if (this.buffer.duration < 5) return result; // All effects are shorter than 4 s.
    const gain = outputs.get(this);
    const analyser = this.context.createAnalyser();
    gain.connect(analyser);
    current = {analyser, volume:gain.gain, started:this.context.currentTime, duration:this.buffer.duration, loop:this.loop};
    count++;
    active.add(this);
    this.addEventListener('ended', () => active.delete(this), {once:true});
    return result;
  };
  window.readMusic = () => {
    if (!current) return null;
    const {analyser, started, duration, loop} = current;
    const samples = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(samples);
    const peak = samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
    return {count, active:active.size, duration, loop, peak, volume:current.volume.value, seconds:analyser.context.currentTime-started};
  };
}

async function check(browser, url, classic) {
  const context = await browser.newContext({ignoreHTTPSErrors:!live, viewport:{width:1024,height:768}});
  const report = {edition:classic ? 'classic' : 'recompiled', tracks:[], errors:[]};
  try {
    await context.addInitScript(observeSongs);
    const page = await context.newPage();
    page.on('pageerror', e => report.errors.push(e.message));
    const player = new Player(page, {classic});
    async function hear(name, seconds = 0.6) {
      const expected = music[name];
      const handle = await page.waitForFunction(({duration, seconds}) => {
        const s = window.readMusic();
        return s && s.active === 1 && Math.abs(s.duration-duration) < 0.15 &&
          s.seconds >= seconds && s.peak > 0.0001 && s;
      }, {duration:expected.duration, seconds}, {timeout:name === 'menu-loop' ? 110000 : 20000});
      const song = await handle.jsonValue();
      assert.equal(song.loop, expected.loop);
      report.tracks.push({name, ...song});
      return song;
    }
    await player.open(url);
    await player.create('Muziek');
    if (process.argv.includes('--intro')) {
      await hear('menu');
      await hear('menu-loop');
    }
    await player.begin();
    const board = await hear('classic', 3);
    await player.press('#control-options');
    const volume = page.locator('#music');
    await volume.press('Home');
    assert.equal(await volume.inputValue(), '0');
    await page.waitForFunction(() => {
      const song = window.readMusic();
      return song.volume === 0 && song.peak === 0;
    });
    await volume.press('End');
    const louder = await hear('classic', board.seconds + 0.2);
    assert.equal(louder.volume, 1);
    assert.equal(louder.count, board.count, 'Changing the volume restarted the track');
    await player.press('#return');
    await player.playWord();
    const saved = boardFingerprint(await player.state());
    await player.leave();
    await hear('menu');
    await player.begin('action');
    await hear('action', 2);
    await player.playWord();
    await player.leave();
    await player.open(url);
    const resumed = await player.begin('classic', {resume:true});
    assert.deepEqual(boardFingerprint(resumed), saved);
    await hear('classic', 3);
    await player.playWord();
    report.scores = [saved.score, (await player.state()).score];
    assert.ok(report.scores[1] > saved.score);
    await player.leave();
    assert.deepEqual(report.errors, []);
    console.log(JSON.stringify(report));
  } finally {
    await context.close();
  }
}

const host = live ? null : await serve(null, root);
const base = live ? 'https://games.nostalgiarealm.com/bookwormdutch/' : host.url;
try {
  const browser = await webkit.launch({executablePath:process.env.BOOKWORM_WEBKIT});
  try {
    await check(browser, base, false);
    await check(browser, base + 'classic/', true);
  } finally { await browser.close(); }
} finally { host?.close(); }
