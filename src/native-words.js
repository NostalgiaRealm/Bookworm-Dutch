/**
 * Data marshalling for the original Dutch x86 word routines.
 * The native instructions perform selection-to-word conversion, dictionary tree
 * lookup, scoring, level thresholds and bonus selection. No gameplay hooks are
 * registered here. See original-game-decompiled/ and docs/rules-evidence.md.
 */
import {native} from './recomp.js';
import {TILE_TYPES as TYPES, LETTER_VALUES} from './game-data.js';

const WORD = 0x640000;
const BOARD = 0x641000;
const APP = 0x642000;
const LIST = 0x644000;
const LIST_HEAD = 0x644010;
const LIST_NODES = 0x644100;
const TILES = 0x645000;
const DICTIONARY_BEGIN = 0x1000000;
const DICTIONARY_END = 0x2000000;
const BONUS_BEGIN = 0x680000;
const BONUS_END = 0x700000;
const NODE_BYTES = 0x48;
const STRING_BYTES = 0x1c;
const VALUES = Object.values(LETTER_VALUES);
const EMPTY_DICTIONARY = new Set();
let dictionaryCache;
let bonusCache;

const put = (address, value) => native.view.setUint32(address, value >>> 0, true);
const get = address => native.view.getUint32(address, true);
const align = size => (size + 3) & ~3;

function boundedAllocator(begin, end) {
  let next = begin;
  return size => {
    const address = next;
    next += align(size);
    if (next > end) throw new RangeError('Native Bookworm dictionary exceeds its reserved memory');
    native.u8.fill(0, address, next);
    return address;
  };
}

/** MSVC 32-bit string: allocator +0, inline bytes/pointer +4, size +14, cap +18. */
export function writeString(address, text, allocate = n => native.alloc(n), minimumCapacity = 15) {
  native.u8.fill(0, address, address + STRING_BYTES);
  const capacity = Math.max(15, minimumCapacity, text.length);
  const data = capacity < 16 ? address + 4 : allocate(capacity + 1);
  if (capacity >= 16) put(address + 4, data);
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code > 255) throw new TypeError('Native Bookworm strings must contain single-byte characters');
    native.u8[data + i] = code;
  }
  native.u8[data + text.length] = 0;
  put(address + 0x14, text.length);
  put(address + 0x18, capacity);
}

export function readNativeString(address) {
  const size = get(address + 0x14);
  const data = get(address + 0x18) < 16 ? address + 4 : get(address + 4);
  if (size > 65536 || data + size > native.u8.length) throw new RangeError('Invalid native Bookworm string');
  let result = '';
  for (let i = 0; i < size; i++) result += String.fromCharCode(native.u8[data + i]);
  return result;
}

function prepareDictionary(dictionary = EMPTY_DICTIONARY) {
  if (dictionaryCache?.source === dictionary && dictionaryCache.size === dictionary.size) return dictionaryCache;
  // The engine supplies its normalized Set; sorting lays out the native
  // read-only search tree, without replacing the native comparison or lookup.
  const words = [...dictionary].sort();
  const allocate = boundedAllocator(DICTIONARY_BEGIN, DICTIONARY_END);
  const head = allocate(NODE_BYTES);
  const nodes = allocate(words.length * NODE_BYTES);
  put(head, head); put(head + 4, head); put(head + 8, head);
  native.u8[head + 0x44] = 1;
  native.u8[head + 0x45] = 1;
  for (let i = 0; i < words.length; i++) {
    const address = nodes + i * NODE_BYTES;
    writeString(address + 0x0c, words[i], allocate);
    writeString(address + 0x28, words[i], allocate);
    native.u8[address + 0x44] = 1;
  }
  function branch(first, last, parent) {
    if (first >= last) return head;
    const middle = (first + last) >>> 1;
    const address = nodes + middle * NODE_BYTES;
    put(address + 4, parent);
    put(address, branch(first, middle, address));
    put(address + 8, branch(middle + 1, last, address));
    return address;
  }
  put(head + 4, branch(0, words.length, head));
  if (words.length) {
    put(head, nodes);
    put(head + 8, nodes + (words.length - 1) * NODE_BYTES);
  }
  dictionaryCache = {source: dictionary, size: dictionary.size, head, count: words.length};
  return dictionaryCache;
}

/**
 * Initialize a caller-owned App/Board/Word context. Does not reset the shared
 * scratch allocator, overwrite other App fields, or change selection state.
 * Callers initialize both Board+1d8 and Board+258 with the same explicit boardPtr.
 */
export function prepareNativeWordContext(appPtr, wordPtr, {boardPtr = wordPtr - 0x1d8, level = 1, mode = 'classic'} = {}, dictionary) {
  const tree = dictionary === undefined && dictionaryCache ? dictionaryCache : prepareDictionary(dictionary);
  put(appPtr + 0x10c0, boardPtr);
  put(appPtr + 0x11c4, mode === 'action' ? 1 : 0);
  put(appPtr + 0x11cc, 1);
  put(appPtr + 0x11d4, tree.head);
  put(appPtr + 0x11d8, tree.count);
  for (let i = 0; i < VALUES.length; i++) put(appPtr + 0x11f0 + (65 + i) * 4, VALUES[i]);
  for (let code = 0; code < 256; code++) native.u8[appPtr + 0x135c + code] = code >= 97 && code <= 122 ? code - 32 : code;
  put(boardPtr + 0x5c, appPtr);
  put(boardPtr + 0x434, Math.max(0, Math.floor(level) - 1));
  native.u8.fill(0, wordPtr, wordPtr + 0x80);
  put(wordPtr + 4, appPtr);
  // A board holds at most 52 Qu tiles: capacity 127 covers every selection and
  // avoids entering the original C++ exception allocator during ordinary play.
  for (const offset of [0x08, 0x24, 0x40]) writeString(wordPtr + offset, '', n => native.alloc(n), 127);
  return wordPtr;
}

/** Run the original selected-list conversion and native dictionary validator. */
export function updateNativeWord(wordPtr, selectedListPtr, appPtr) {
  native.call(0x41fcd0, wordPtr, [selectedListPtr]);
  native.call(0x41fdb0, wordPtr, [appPtr + 0x11d0]);
  return {word: readNativeString(wordPtr + 8), valid: native.u8[wordPtr + 0x5c] !== 0, score: get(wordPtr + 0x7c)};
}

function marshalSelection(tiles, level, dictionary) {
  if (!Array.isArray(tiles) || tiles.length > 52) throw new RangeError('A Bookworm selection contains at most 52 tiles');
  native.reset();
  prepareNativeWordContext(APP, WORD, {boardPtr: BOARD, level}, dictionary);
  put(LIST + 4, LIST_HEAD);
  put(LIST + 8, tiles.length);
  put(LIST_HEAD, tiles.length ? LIST_NODES : LIST_HEAD);
  put(LIST_HEAD + 4, tiles.length ? LIST_NODES + (tiles.length - 1) * 12 : LIST_HEAD);
  for (let i = 0; i < tiles.length; i++) {
    const tile = tiles[i];
    const address = TILES + i * 0xf0;
    const node = LIST_NODES + i * 12;
    if (!/^[A-Z]$/.test(tile?.letter) || !TYPES.includes(tile?.type)) throw new TypeError('Invalid native Bookworm tile');
    native.u8.fill(0, address, address + 0xf0);
    native.u8[address + 0xa4] = tile.letter.charCodeAt(0);
    put(address + 0xe8, TYPES.indexOf(tile.type));
    put(node, i + 1 < tiles.length ? node + 12 : LIST_HEAD);
    put(node + 4, i ? node - 12 : LIST_HEAD);
    put(node + 8, address);
  }
}

export function scoreWord(tiles, level = 1) {
  marshalSelection(tiles, level);
  native.call(0x41fcd0, WORD, [LIST]);
  return get(WORD + 0x7c);
}

export function nativePreview(tiles, level = 1, dictionary = EMPTY_DICTIONARY) {
  marshalSelection(tiles, level, dictionary);
  const result = updateNativeWord(WORD, LIST, APP);
  return {...result, score: result.valid ? result.score : 0};
}

export function thresholdForLevel(level) {
  return native.call(0x41cca0, 0, [Math.max(0, Math.floor(level) - 1)]) >>> 0;
}

export function prepareBonusWords(words) {
  if (bonusCache?.source === words && bonusCache.count === words.length) return bonusCache;
  const allocate = boundedAllocator(BONUS_BEGIN, BONUS_END);
  const begin = allocate(words.length * STRING_BYTES);
  words.forEach((word, index) => writeString(begin + index * STRING_BYTES, word, allocate));
  bonusCache = {source: words, begin, end: begin + words.length * STRING_BYTES, count: words.length};
  return bonusCache;
}

/** The native rejection loop chooses the word and advances the supplied MT state. */
export function chooseBonusWord(words, bonusCount, previousWord, randomState) {
  native.reset();
  const vector = prepareBonusWords(words);
  put(BOARD + 0x5c, APP);
  put(BOARD + 0x6c, native.loadRandom(randomState));
  put(BOARD + 0x2f8, Math.max(0, Math.floor(bonusCount)));
  put(APP + 0x11e0, vector.begin);
  put(APP + 0x11e4, vector.end);
  put(APP + 0x11e8, vector.end);
  for (let code = 0; code < 256; code++) native.u8[APP + 0x135c + code] = code >= 97 && code <= 122 ? code - 32 : code;
  writeString(APP + 0x1230, previousWord ?? '', n => native.alloc(n), 127);
  native.call(0x421870, BOARD);
  native.saveRandom(randomState);
  return readNativeString(APP + 0x1230);
}
