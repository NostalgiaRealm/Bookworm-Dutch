import {before, test} from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as settle} from 'node:timers/promises';

// download.js captures fetch once, when it creates the shared request queue.
// Keep the real queue and cache. Use a distinct track for each blocked request.
let AudioManager, request;
before(async () => {
  const original = globalThis.fetch;
  globalThis.fetch = url => request(url);
  try {
    ({AudioManager} = await import('../src/audio.js'));
  } finally {
    globalThis.fetch = original;
  }
});

function player(t, {hold, firstFailure} = {}) {
  const gate = Promise.withResolvers();
  request = async url => {
    const file = url.split('/').at(-1);
    if (file === hold) await gate.promise;
    // Let the test identify which download reached play().
    return {status:200, headers:new Headers(), arrayBuffer:async () => new TextEncoder().encode(file).buffer};
  };
  t.after(() => gate.resolve());

  const blobs = new Map(), playing = new Set(), attempts = [];
  let serial = 0, peak = 0;
  t.mock.method(URL, 'createObjectURL', blob => {
    const url = 'blob:music-' + ++serial;
    blobs.set(url, blob);
    return url;
  });
  t.mock.method(URL, 'revokeObjectURL', url => blobs.delete(url));
  const original = globalThis.Audio;
  t.after(() => {
    if (original === undefined) delete globalThis.Audio;
    else globalThis.Audio = original;
  });
  globalThis.Audio = class extends EventTarget {
    currentTime = 0;
    loop = false;
    volume = 1;
    get paused() { return !playing.has(this); }
    canPlayType(type) { return /^audio\/(ogg|mpeg)/.test(type) ? 'probably' : ''; }
    removeAttribute(key) { delete this[key]; }
    load() { this.pause(); this.currentTime = 0; }
    pause() { playing.delete(this); }
    play() {
      attempts.push(blobs.get(this.src).text());
      if (firstFailure && attempts.length === 1) {
        if (firstFailure === 'both') this.finish('error');
        return Promise.reject(new DOMException('Unsupported codec', 'NotSupportedError'));
      }
      playing.add(this);
      peak = Math.max(peak, playing.size);
      return Promise.resolve();
    }
    finish(type) {
      this.pause();
      if (type === 'error') this.error = {code:3};
      const event = new Event(type);
      this.dispatchEvent(event);
      this['on' + type]?.(event);
    }
  };
  const audio = new AudioManager({music:0.6, sound:0.8});
  audio.unlocked = true;
  return {
    audio, playing, release:gate.resolve,
    current() {
      assert.equal(playing.size, 1);
      assert.equal(peak, 1, 'tracks overlapped');
      return [...playing][0];
    },
    attempts:() => Promise.all(attempts),
  };
}

test('menu intro hands off to its loop, board tracks loop and game over plays once', async t => {
  const p = player(t);
  p.audio.playMusic('menu');
  await settle();
  assert.equal(p.current().loop, false);
  p.current().finish('ended');
  await settle();
  assert.equal(p.current().loop, true);
  for (const track of ['classic', 'classic-danger', 'classic-gameover']) {
    p.audio.playMusic(track);
    await settle();
    p.audio.playMusic(track);
    await settle();
    assert.equal(p.current().loop, track !== 'classic-gameover');
  }
  p.current().finish('ended');
  await settle();
  assert.equal(p.playing.size, 0);
  assert.deepEqual(await p.attempts(), [
    'menu.ogg', 'menu-loop.ogg', 'classic.ogg', 'classic-danger.ogg', 'classic-gameover.ogg',
  ]);
});

test('a late board download cannot start after switching to the danger track', async t => {
  const p = player(t, {hold:'action.ogg'});
  p.audio.playMusic('action');
  await settle();
  p.audio.playMusic('action-danger');
  p.release();
  await settle();
  assert.deepEqual(await p.attempts(), ['action-danger.ogg']);
  assert.equal(p.current().loop, true);
});

test('a paused download stays silent and resumes with the current volume', async t => {
  const p = player(t, {hold:'scores.ogg'});
  p.audio.playMusic('scores');
  await settle();
  p.audio.pause();
  p.audio.settings.music = 0.25;
  p.audio.update();
  p.release();
  await settle();
  assert.deepEqual(await p.attempts(), []);
  p.audio.resume();
  await settle();
  assert.equal(p.current().volume, 0.25);
  p.current().currentTime = 8;
  p.audio.pause();
  assert.equal(p.playing.size, 0);
  p.audio.settings.music = 0;
  p.audio.update();
  p.audio.resume();
  await settle();
  assert.equal(p.current().currentTime, 8);
  assert.equal(p.current().volume, 0);
});

test('a media error tries the alternate format once, keeping the track non-looping', async t => {
  const p = player(t);
  t.mock.method(console, 'warn', () => {});
  p.audio.playMusic('action-gameover');
  await settle();
  p.current().finish('error');
  await settle();
  assert.equal(p.current().loop, false);
  p.current().finish('error');
  await settle();
  assert.equal(p.playing.size, 0);
  assert.deepEqual(await p.attempts(), ['action-gameover.ogg', 'action-gameover.mp3']);
});

for (const [firstFailure, reason] of [
  ['rejection', 'a codec rejection alone'],
  ['both', 'a media error and rejection for the same source'],
]) {
  test(reason + ' starts exactly one fallback', async t => {
    const p = player(t, {firstFailure});
    p.audio.playMusic('classic');
    await settle();
    assert.deepEqual(await p.attempts(), ['classic.ogg', 'classic.mp3']);
    assert.equal(p.current().loop, true);
  });
}

function browserPlayer(t, {userAgent = 'AppleWebKit/605.1.15 Version/26.0 Safari/605.1.15', decode} = {}) {
  const nav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {configurable:true, value:{userAgent}});
  t.after(() => {
    if (nav) Object.defineProperty(globalThis, 'navigator', nav);
    else delete globalThis.navigator;
  });
  const p = player(t);
  const decoded = [], starts = [], live = new Set();
  p.audio.context = {
    state:'running', destination:{},
    suspend() { this.state = 'suspended'; },
    resume() { this.state = 'running'; },
    async decodeAudioData(bytes) {
      const file = new TextDecoder().decode(bytes);
      decoded.push(file);
      await decode?.(file);
      return {file};
    },
    createGain() { return {gain:{value:1}, connect() {}, disconnect() {}}; },
    createBufferSource() {
      return {
        connect(node) { this.output = node; },
        disconnect() {},
        start() { starts.push(this); live.add(this); },
        stop() { live.delete(this); },
        end() { live.delete(this); this.onended?.(); },
      };
    },
  };
  return {...p, decoded, starts, live};
}

test('WebKit decodes only one song at a time and plays only the latest request', async t => {
  const gate = Promise.withResolvers();
  const p = browserPlayer(t, {decode:file => file === 'classic.ogg' ? gate.promise : undefined});
  p.audio.playMusic('menu');
  await settle();
  const queuedEnd = p.starts[0].onended;
  p.audio.playMusic('classic');
  await settle();
  assert.equal(p.live.size, 0, 'old track kept playing during decode');
  p.audio.playMusic('action');
  await settle();
  p.audio.playMusic('action-danger');
  queuedEnd();
  await settle();
  assert.deepEqual(p.decoded, ['menu.ogg', 'classic.ogg']);
  gate.resolve();
  await settle();
  assert.deepEqual(p.decoded, ['menu.ogg', 'classic.ogg', 'action-danger.ogg']);
  assert.deepEqual(p.starts.map(s => s.buffer.file), ['menu.ogg', 'action-danger.ogg']);
  assert.equal(p.live.size, 1);
  assert.deepEqual(await p.attempts(), []);
});

test('WebKit hands off to the menu loop and resumes without restarting or losing volume', async t => {
  const p = browserPlayer(t);
  p.audio.playMusic('menu');
  await settle();
  const intro = p.starts[0];
  assert.equal(intro.loop, false);
  intro.end();
  p.audio.pause();
  await settle();
  assert.equal(p.audio.context.state, 'suspended');
  assert.equal(p.starts.length, 1, 'a paused loop started');
  p.audio.settings.music = 0.25;
  p.audio.update();
  p.audio.resume();
  await settle();
  const loop = p.starts[1];
  assert.equal(loop.buffer.file, 'menu-loop.ogg');
  assert.equal(loop.loop, true);
  assert.equal(loop.output.gain.value, 0.25);
  p.audio.pause();
  p.audio.resume();
  p.audio.playMusic('menu');
  await settle();
  assert.equal(p.audio.context.state, 'running');
  assert.equal(p.starts.length, 2);
  assert.deepEqual([...p.live], [loop]);
});

test('WebKit retries failed Ogg decoding with MP3 and never replays a finished game-over cue', async t => {
  const p = browserPlayer(t, {decode(file) {
    if (file.endsWith('.ogg')) throw new DOMException('Bad Ogg', 'EncodingError');
  }});
  p.audio.playMusic('classic-gameover');
  await settle();
  assert.deepEqual(p.decoded, ['classic-gameover.ogg', 'classic-gameover.mp3']);
  assert.equal(p.starts[0].buffer.file, 'classic-gameover.mp3');
  assert.equal(p.starts[0].loop, false);
  p.starts[0].end();
  p.audio.pause();
  p.audio.resume();
  await settle();
  assert.equal(p.starts.length, 1);
  assert.equal(p.live.size, 0);
});

test('Chromium keeps media playback even with AppleWebKit in its user agent', async t => {
  const p = browserPlayer(t, {userAgent:'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36'});
  p.audio.playMusic('classic');
  await settle();
  assert.deepEqual(await p.attempts(), ['classic.ogg']);
  assert.deepEqual(p.decoded, []);
});
