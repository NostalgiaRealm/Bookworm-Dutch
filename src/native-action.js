/**
 * Board-data adapter for bounded fragments of original Update (0x4256f0).
 * The WebAssembly instructions own the Action timer, bottom warning, weighted
 * marker and strict ignition decision. No gameplay replacement hooks are used.
 */
import {native} from './recomp.js';
import {COLUMN_HEIGHTS, COLUMN_OFFSETS, LETTER_FREQUENCIES, TILE_TYPES} from './game-data.js';

const BOARD = 0x780000, APP = 0x781000, LEX = 0x783000, TILES = 0x784000;
const TILE_BYTES = 0xf0;
const put = (address, value) => native.view.setInt32(address, value | 0, true);
const get = address => native.view.getInt32(address, true);

/**
 * Execute one native 10 ms update's Action decisions.
 * updateCount is Board+4c after its normal widget increment. ticksRemaining is
 * Board+3a8 (initially 1000). The caller owns elapsed-time accounting, selection,
 * burn/collapse and presentation. This function never mutates the JS tiles.
 * randomState is advanced only when the original weighted-marker path calls MT.
 */
export function stepNativeAction({ticksRemaining, dangerCountdown = 10,
  dangerActive = false, updateCount, boardState = 0, mode = 'action', board,
  pendingTileId = null, randomState}) {
  if (!Array.isArray(board) || board.length !== 52 ||
      !Number.isInteger(ticksRemaining) || !Number.isInteger(dangerCountdown) ||
      !Number.isInteger(updateCount)) throw new TypeError('Invalid native Action state');
  native.u8.fill(0, BOARD, BOARD + 0x500);
  native.u8.fill(0, APP, APP + 0x1600);
  native.u8.fill(0, LEX, LEX + 0x100);
  native.u8.fill(0, TILES, TILES + board.length * TILE_BYTES);
  put(BOARD + 0x4c, updateCount);
  put(BOARD + 0x5c, APP);
  put(BOARD + 0x6c, native.loadRandom(randomState));
  put(BOARD + 0x190, boardState);
  put(BOARD + 0x3a8, ticksRemaining);
  put(BOARD + 0x3ac, dangerCountdown);
  put(BOARD + 0x3c0, LEX);
  native.u8[LEX + 0xc5] = Number(dangerActive);
  put(APP + 0x11c4, mode === 'action' ? 1 : 0);
  for (let i = 0; i < LETTER_FREQUENCIES.length; i++) put(APP + 0x1188 + (65 + i) * 4, LETTER_FREQUENCIES[i]);

  for (let col = 0; col < 7; col++) for (let row = 0; row < COLUMN_HEIGHTS[col]; row++) {
    const index = COLUMN_OFFSETS[col] + row, tile = board[index];
    if (!/^[A-Z]$/.test(tile?.letter) || !TILE_TYPES.includes(tile?.type)) throw new TypeError('Invalid native Action tile');
    const pointer = TILES + index * TILE_BYTES;
    // Native stores a rectangular row-major 7x8 grid with an empty top cell in
    // each even column. The port stores only its 52 occupied cells by column.
    const nativeRow = row + (col % 2 === 0 ? 1 : 0);
    put(BOARD + 0x78 + (nativeRow * 7 + col) * 4, pointer);
    native.u8[pointer + 0xa4] = tile.letter.charCodeAt(0);
    native.u8[pointer + 0xbc] = Number(pendingTileId !== null && tile.id === pendingTileId);
    put(pointer + 0xe8, TILE_TYPES.indexOf(tile.type));
    put(pointer + 0xec, tile.heat ?? 0);
  }

  let countdown = null;
  if (boardState === 0) {
    const warning = native.fragment(0x4258cd, {esi:BOARD, ebx:10});
    if (warning.exit === 0x42590a) {
      countdown = get(BOARD + 0x3ac);
      native.fragment(0x425956, {esi:BOARD});
    }
  }

  const pulse = native.fragment(0x425b26, {esi:BOARD, eax:boardState});
  const burn = native.u8[pulse.sp + 0x21] !== 0;
  let refresh = native.u8[pulse.sp + 0x20] !== 0;
  let markedIndex = null, nextPending = null;
  const ignitedIndices = [];
  for (let index = 0; index < board.length; index++) {
    const pointer = TILES + index * TILE_BYTES;
    if (!native.u8[pointer + 0xbc]) continue;
    if (board[index].id !== pendingTileId) markedIndex = index;
    if ([0,2,4,5].includes(boardState)) {
      const ignition = native.fragment(0x425f12, {esi:BOARD, edi:pointer});
      if (ignition.exit === 0x425f5c) {ignitedIndices.push(index); refresh = true;}
    }
    if (native.u8[pointer + 0xbc]) nextPending = board[index].id;
  }
  native.saveRandom(randomState);
  return {ticksRemaining:get(BOARD + 0x3a8), dangerCountdown:get(BOARD + 0x3ac),
    countdown, burn, refresh, pendingTileId:nextPending, markedIndex, ignitedIndices};
}
