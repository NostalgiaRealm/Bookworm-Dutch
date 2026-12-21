import test from 'node:test';
import assert from 'node:assert/strict';
import {AudioManager} from '../src/audio.js';

function deferredClick() {
  const previous = globalThis.Audio;
  globalThis.Audio = class { canPlayType() { return 'probably'; } };
  let audio;
  try {
    audio = new AudioManager({sound:0.8, music:0.5});
  } finally {
    if (previous === undefined) delete globalThis.Audio;
    else globalThis.Audio = previous;
  }
  const starts = [];
  audio.context = {
    currentTime:0,
    destination:{},
    createGain() { return {gain:{}, connect(){}, disconnect(){}}; },
    createBufferSource() {
      return {
        connect(){}, disconnect(){},
        start(at) { starts.push(at); },
        stop() { this.onended?.(); },
      };
    },
  };
  audio.unlocked = true;
  // Every click shares the same pending decode, just as on a throttled host.
  const decode = Promise.withResolvers();
  audio.buffers.set('nextselect', decode.promise);
  return {audio, starts, finish:() => decode.resolve({})};
}

test('a late decode skips old clicks and plays a recent click only once', async () => {
  const {audio, starts, finish} = deferredClick();
  const clicks = [0, 0.04, 0.08, 3].map(time => {
    audio.context.currentTime = time;
    return audio.effect('nextselect');
  });
  audio.context.currentTime = 3.025;
  finish();
  await Promise.all(clicks);
  assert.deepEqual(starts, [3.025]);
  audio.context.currentTime = 4;
  await audio.effect('nextselect');
  await audio.effect('nextselect', 1, 125);
  assert.deepEqual(starts, [3.025, 4, 4.125]);
});

test('intentional delays use the scheduled time even if decoding takes a second', async () => {
  const {audio, starts, finish} = deferredClick();
  const future = audio.effect('nextselect', 1, 1250);
  audio.context.currentTime = 1;
  finish();
  await future;
  assert.deepEqual(starts, [1.25]);
});

for (const action of ['stop', 'mute']) {
  test(action + ' cancels pending effects without silencing later clicks', async () => {
    const {audio, starts, finish} = deferredClick();
    const pending = audio.effect('nextselect');
    if (action === 'stop') audio.stopEffects();
    else {
      audio.settings.sound = 0;
      audio.update();
      audio.settings.sound = 0.8;
      audio.update();
    }
    audio.context.currentTime = 0.025;
    finish();
    await pending;
    assert.deepEqual(starts, []);
    await audio.effect('nextselect');
    assert.deepEqual(starts, [0.025]);
  });
}
