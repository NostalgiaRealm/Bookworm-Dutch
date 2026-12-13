import test from 'node:test';
import assert from 'node:assert/strict';
import {native} from '../src/recomp.js';
import {stepNativeAction} from '../src/native-action.js';
import {COLUMN_OFFSETS} from '../src/game-data.js';

const board = () => Array.from({length:52}, (_, index) => ({id:index + 1, letter:'A', type:'normal', heat:0}));
const state = (overrides = {}) => ({ticksRemaining:1000, dangerCountdown:10,
  dangerActive:false, updateCount:1, board:board(), randomState:native.seed(1), ...overrides});

test('Action executes original 1000-tick pulse and strict 666 ignition boundary', () => {
  const nativeUpdatesBefore = native.calls.get(0x425b26) ?? 0;
  const input = state({ticksRemaining:2});
  let result = stepNativeAction(input);
  assert.equal(result.ticksRemaining, 1);
  assert.equal(result.burn, false);
  assert.equal(input.randomState.index, 624);
  result = stepNativeAction({...input, ticksRemaining:1});
  assert.equal(result.ticksRemaining, 1000);
  assert.equal(result.burn, true);
  assert.equal(result.refresh, true);
  assert.ok(COLUMN_OFFSETS.includes(result.markedIndex));
  assert.equal(input.randomState.index, 1);
  const pendingTileId = result.pendingTileId;
  result = stepNativeAction({...input, ticksRemaining:667, pendingTileId});
  assert.equal(result.ticksRemaining, 666);
  assert.deepEqual(result.ignitedIndices, []);
  result = stepNativeAction({...input, ticksRemaining:666, pendingTileId});
  assert.equal(result.ticksRemaining, 665);
  assert.deepEqual(result.ignitedIndices, [input.board.findIndex(tile => tile.id === pendingTileId)]);
  assert.equal(result.pendingTileId, null);
  assert.ok(input.board.every(tile => tile.type === 'normal'), 'adapter does not modify host tiles');
  assert.equal(native.calls.get(0x425b26), nativeUpdatesBefore + 4, 'each step entered the translated original fragment');
});

test('Action warning displays before decrement and native reset preserves values above ten', () => {
  const input = state({dangerActive:true, updateCount:100});
  let result = stepNativeAction(input);
  assert.equal(result.countdown, 10); assert.equal(result.dangerCountdown, 9);
  result = stepNativeAction({...input, updateCount:101});
  assert.equal(result.countdown, null); assert.equal(result.dangerCountdown, 10);
  result = stepNativeAction({...input, dangerCountdown:0});
  assert.equal(result.countdown, 0); assert.equal(result.dangerCountdown, -1); assert.equal(result.burn, true);
  result = stepNativeAction({...input, dangerActive:false, dangerCountdown:3});
  assert.equal(result.dangerCountdown, 10);
  result = stepNativeAction({...input, dangerActive:false, dangerCountdown:12});
  assert.equal(result.dangerCountdown, 12);
});

test('Action fragments retain native mode and board-state guards', () => {
  for (const override of [{mode:'classic'}, {boardState:2}, {boardState:4}, {boardState:5}]) {
    const input = state({ticksRemaining:1, dangerActive:true, updateCount:100, ...override});
    const original = structuredClone(input.randomState), result = stepNativeAction(input);
    assert.equal(result.ticksRemaining, 1);
    assert.equal(result.countdown, null);
    assert.equal(result.burn, false);
    assert.deepEqual(input.randomState, original);
  }
});

test('native pending ignition follows identity and does not recheck its reward type', () => {
  const input = state({ticksRemaining:666});
  input.board[15].type = 'gold';
  const result = stepNativeAction({...input, pendingTileId:input.board[15].id});
  assert.deepEqual(result.ignitedIndices, [15]);
  const absent = stepNativeAction({...input, pendingTileId:9999});
  assert.deepEqual(absent.ignitedIndices, []);
  assert.equal(absent.pendingTileId, null);
});

test('native weighted retry reuses its remainder and consumes exactly one MT result', () => {
  const input = state({ticksRemaining:1, randomState:native.seed(5)});
  input.board[COLUMN_OFFSETS[1]].type = 'gold';
  // First MT output530851887 %43995=8217 picks column1. Its residual -4353
  // survives the rejected gold tile, so retry starts by selecting column0.
  let result = stepNativeAction(input);
  assert.equal(result.markedIndex, 0);
  assert.equal(result.pendingTileId, input.board[0].id);
  assert.equal(input.randomState.index, 1);
  input.board[0].type = 'gold'; input.randomState = native.seed(5);
  result = stepNativeAction(input);
  assert.equal(result.markedIndex, null);
  assert.equal(result.pendingTileId, null);
  assert.equal(input.randomState.index, 1);
});
