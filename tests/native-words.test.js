import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {scoreWord, thresholdForLevel, nativePreview, chooseBonusWord} from '../src/native-words.js';
import {native} from '../src/recomp.js';

const tiles = (letters, types = []) => [...letters].map((letter, index) => ({letter, type: types[index] ?? 'normal'}));
function initialRandom() {
  const words = [4357];
  for (let i = 1; i < 624; i++) words.push(Math.imul(words[i - 1], 69069) >>> 0);
  return {words, index: 624};
}

test('native instructions calculate Dutch rewards, fire-only words and Qu', () => {
  const calls = native.calls.get(0x41e400) ?? 0;
  assert.equal(scoreWord(tiles('HET'), 1), 240);
  assert.equal(scoreWord(tiles('HET', ['green','gold'])), 720);
  assert.equal(scoreWord(tiles('HET', ['fire','fire','fire'])), 400);
  assert.equal(scoreWord(tiles('QA')), 480);
  assert.equal(scoreWord(tiles('HE')), 0);
  assert.equal(scoreWord([]), 0);
  assert.equal(native.calls.get(0x41e400), calls + 6);
});

test('native word validation searches both sides of the marshalled dictionary tree', () => {
  const calls = native.calls.get(0x41fdb0) ?? 0;
  const dictionary = new Set(['AAN','HET','HETE','QUA','ZOO']);
  for (const word of ['AAN','HET','HETE','ZOO']) assert.equal(nativePreview(tiles(word), 1, dictionary).valid, true, word);
  for (const word of ['AAA','HES','HETER','ZZZ']) assert.equal(nativePreview(tiles(word), 1, dictionary).valid, false, word);
  assert.deepEqual(nativePreview(tiles('QA'), 1, dictionary), {word:'QUA', valid:true, score:480});
  assert.deepEqual(nativePreview(tiles('HE'), 1, dictionary), {word:'HE', valid:false, score:0});
  assert.equal(nativePreview(tiles('HET'), 1, new Set()).valid, false);
  assert.equal(nativePreview(tiles('HET'), 1, dictionary).valid, true);
  assert.equal(native.calls.get(0x41fdb0), calls + 12);
});

test('native scoring leaves the cached vocabulary valid and handles the whole board', () => {
  const dictionary = new Set(['HET']);
  assert.equal(nativePreview(tiles('HET'), 1, dictionary).valid, true);
  assert.equal(scoreWord(tiles('QQQ')), 2580);
  assert.equal(nativePreview(tiles('HET'), 1, dictionary).valid, true);
  const full = Array.from({length:52}, () => ({letter:'Q',type:'normal'}));
  assert.equal(nativePreview(full, 1, dictionary).word, 'QU'.repeat(52));
  assert.equal(nativePreview(full, 1, dictionary).valid, false);
});

test('native level function reads its shipped threshold table and extended levels', () => {
  assert.equal(thresholdForLevel(1), 3000);
  assert.equal(thresholdForLevel(2), 7000);
  assert.equal(thresholdForLevel(42), 4300000);
  assert.equal(thresholdForLevel(43), 4800000);
  assert.equal(thresholdForLevel(44), 5300000);
});

test('native bonus rejection loop advances RNG on accepted and rejected candidates', () => {
  const accepted = initialRandom();
  assert.equal(chooseBonusWord(['HET'], 0, '', accepted), 'HET');
  assert.equal(accepted.index, 1);
  const rejected = initialRandom();
  assert.equal(chooseBonusWord(['HET'], 0, 'HET', rejected), 'HET');
  assert.equal(rejected.index, 1);
  const exhausted = initialRandom();
  assert.equal(chooseBonusWord(['TE','EN','IK'], 0, 'HET', exhausted), 'HET');
  assert.equal(exhausted.index, 3);
  const empty = initialRandom();
  const original = structuredClone(empty);
  assert.equal(chooseBonusWord([], 0, 'HET', empty), 'HET');
  assert.deepEqual(empty, original);
});

test('native dictionary lookup searches the full imported Dutch vocabulary', () => {
  const data = JSON.parse(readFileSync(new URL('../public/assets/data/dictionary.json', import.meta.url)));
  const dictionary = new Set(data.words);
  // Sample every initial, both tree extremes, and known Qu words without a
  // slow duplicate test of every vocabulary entry on each development run.
  const sample = new Set([data.words[0], data.words.at(-1), 'HET', 'QUA']);
  for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
    const word = data.words.find(word => word.startsWith(letter) && !word.includes('Q'));
    if (word) sample.add(word);
  }
  for (const word of sample) {
    const letters = word.replace(/QU/g, 'Q');
    assert.equal(nativePreview(tiles(letters), 1, dictionary).valid, true, word);
  }
});
