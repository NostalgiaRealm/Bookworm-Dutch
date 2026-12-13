/** Browser state marshalling for the original Board pointer handlers. */
import {native} from './recomp.js';
import {prepareNativeWordContext, updateNativeWord} from './native-words.js';
import {COLUMN_OFFSETS as OFFSETS, TILE_TYPES as TYPES} from './game-data.js';

const BOARD = 0x600000, APP = 0x601000;
const BOARD_VTABLE = 0x607000, APP_VTABLE = 0x607200, BUTTON_VTABLE = 0x607400;
const TILES = 0x608000, SENTINEL = 0x60c000, NODES = 0x60c010, BUTTON = 0x60d000;
const EMPTY_DICTIONARY = new Set();
const put = (address, value) => { native.i32[address >>> 2] = value; };
const get = address => native.i32[address >>> 2];
let activeCall = null;

function cell(index) {
  if (!Number.isInteger(index) || index < 0 || index >= 52) return null;
  let col = 6;
  while (OFFSETS[col] > index) col--;
  const row = index - OFFSETS[col];
  return {col, row: row + (col % 2 === 0 ? 1 : 0), x: 233 + col * 57, y: (col % 2 ? 11 : 40) + row * 57};
}

// Only OS/widget effects cross the host boundary. List operations, adjacency,
// hit testing, word conversion, and dictionary lookup execute native code.
native.on(0x3f0100, () => 0); // Widget::MarkDirty(), ret 0
native.on(0x3f0110, (_, args) => { // App::PlaySample(id), ret 4
  activeCall?.sounds.push(args[0]);
  return 0;
});
native.on(0x3f0120, () => 0); // EnterButton::SetImage(image,state), ret 8
native.on(0x429120, (_, args) => { // SubmitWord(x,y), ret 8
  if (!activeCall) throw new Error('Native submit outside a pointer operation');
  activeCall.submitRequested = true;
  activeCall.submissionMode = get(BOARD + 0x194);
  activeCall.anchor = {x: args[0], y: args[1]};
  return 0;
});

function marshal(state, dictionary, mode, pressed) {
  native.reset();
  native.u8.fill(0, BOARD, 0x610000);
  put(BOARD, BOARD_VTABLE);
  put(APP, APP_VTABLE);
  put(BUTTON, BUTTON_VTABLE);
  put(BOARD_VTABLE + 0xac, 0x3f0100);
  put(BOARD_VTABLE + 0x70, 0x44cba0);
  put(APP_VTABLE + 0x94, 0x3f0110);
  put(BUTTON_VTABLE + 0x18, 0x3f0120);
  put(BOARD + 0x5c, APP);
  put(BOARD + 0x3f0, BUTTON);
  put(BOARD + 0x190, state.paused || state.gameOver ? 1 : 0);
  put(BOARD + 0x194, mode);
  native.u8[BOARD + 0x1e] = pressed ? 1 : 0;
  // Modal ownership is in the host. The native input-lock above blocks input;
  // its legacy pause counter is not used to unpause a browser dialog.
  put(BOARD + 0x438, 0);
  for (let index = 0; index < 52; index++) {
    const tile = state.board[index], location = cell(index), address = TILES + index * 0x100;
    if (!/^[A-Z]$/.test(tile?.letter) || !TYPES.includes(tile?.type)) throw new TypeError('Invalid native Bookworm tile');
    native.view.setFloat64(address + 8, location.x, true);
    native.view.setFloat64(address + 0x10, location.y, true);
    put(address + 0x30, location.col);
    put(address + 0x34, location.row);
    native.u8[address + 0xa4] = tile.letter.charCodeAt(0);
    native.u8[address + 0xb0] = tile.burning ? 1 : 0;
    put(address + 0xe8, TYPES.indexOf(tile.type));
    put(BOARD + 0x78 + (location.row * 7 + location.col) * 4, address);
  }
  const selected = state.selected;
  put(BOARD + 0x19c, SENTINEL);
  put(BOARD + 0x1a0, selected.length);
  put(SENTINEL, selected.length ? NODES : SENTINEL);
  put(SENTINEL + 4, selected.length ? NODES + (selected.length - 1) * 12 : SENTINEL);
  selected.forEach((index, ordinal) => {
    if (!cell(index)) throw new TypeError('Invalid native Bookworm selection');
    const node = NODES + ordinal * 12, tile = TILES + index * 0x100;
    put(node, ordinal + 1 < selected.length ? node + 12 : SENTINEL);
    put(node + 4, ordinal ? node - 12 : SENTINEL);
    put(node + 8, tile);
    native.u8[tile + 0xa6] = 1;
  });
  const context = {boardPtr: BOARD, level: state.level, mode: state.mode};
  prepareNativeWordContext(APP, BOARD + 0x1d8, context, dictionary);
  prepareNativeWordContext(APP, BOARD + 0x258, context, dictionary);
  updateNativeWord(BOARD + 0x1d8, BOARD + 0x198, APP);
}

function readSelection(state) {
  const selected = [];
  for (let node = get(SENTINEL); node !== SENTINEL; node = get(node)) {
    if (selected.length >= 52 || node < 0 || node + 12 > native.u8.length) throw new Error('Corrupt native selection list');
    const index = (get(node + 8) - TILES) / 0x100;
    if (!cell(index) || selected.includes(index)) throw new Error('Corrupt native selection tile');
    selected.push(index);
  }
  if (selected.length !== get(BOARD + 0x1a0)) throw new Error('Native selection count mismatch');
  state.selected = selected;
}

/** Execute one original handler. The UI retains pointer capture and submits after return. */
export function nativePointerEvent(state, phase, index, {mode = state.selected.length ? 1 : 0, clickCount = 1, dictionary = EMPTY_DICTIONARY} = {}) {
  if (activeCall) throw new Error('Reentrant native pointer operation');
  if (!['down','drag','up'].includes(phase)) throw new TypeError('Unknown native pointer phase');
  const location = cell(index), coordinates = location ? [location.x + 28, location.y + 28] : [-1,-1];
  marshal(state, dictionary, mode, phase !== 'down');
  const result = {mode, submitRequested: false, submissionMode: 0, anchor: null, sounds: []};
  activeCall = result;
  try {
    if (phase === 'down') native.call(0x423520, BOARD, [...coordinates, clickCount]);
    else if (phase === 'drag') native.call(0x423750, BOARD, coordinates);
    else {
      // The native window message dispatcher forwards release coordinates as
      // a final drag before MouseUp, even without an intervening move message.
      native.call(0x423750, BOARD, coordinates);
      native.call(0x429970, BOARD, [...coordinates, 1]);
    }
    readSelection(state);
    result.mode = get(BOARD + 0x194);
    return result;
  } finally { activeCall = null; }
}

/** Engine.select adapter; returns the selection changed by native Board code. */
export function selectTile(state, index, drag = false, dictionary = EMPTY_DICTIONARY, onSound) {
  if (state.gameOver || state.paused || !cell(index)) return state.selected;
  const result = nativePointerEvent(state, drag ? 'drag' : 'down', index, {dictionary});
  if (onSound) result.sounds.forEach(onSound);
  return state.selected;
}

export {marshal as marshalBoard, cell, BOARD, APP, TILES};
