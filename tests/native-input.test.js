import test from 'node:test';
import assert from 'node:assert/strict';
import {native} from '../src/recomp.js';
import {nativePointerEvent, selectTile} from '../src/native-input.js';

const dictionary = new Set(['HET','HETS','QUA']);
function fixture(letters = 'HETS') {
  const state = {board: Array.from({length:52}, (_, index) => ({letter:letters[index] ?? 'X',type:'normal'})), selected:[], level:1, mode:'classic', paused:false, gameOver:false};
  return state;
}
const offsets = [0,7,15,22,30,37,45];
function position(index) {
  let col = 6;
  while (offsets[col] > index) col--;
  return {col, row:index - offsets[col]};
}
function neighbors(a, b) {
  const p = position(a), q = position(b);
  const x = Math.abs(p.col-q.col), y = Math.abs(p.row+(p.col%2?0:.5)-q.row-(q.col%2?0:.5));
  return a !== b && (x === 0 && y === 1 || x === 1 && y === .5);
}

test('all 52 host cells hit their original native grid positions', () => {
  for (let index = 0; index < 52; index++) {
    const state = fixture();
    selectTile(state, index, false, dictionary);
    assert.deepEqual(state.selected, [index], `cell ${index}`);
  }
});

test('native drag adjacency agrees with the staggered board for every cell pair', () => {
  const state = fixture();
  for (let start = 0; start < 52; start++) for (let end = 0; end < 52; end++) {
    state.selected = [start];
    selectTile(state, end, true, dictionary);
    assert.deepEqual(state.selected, neighbors(start,end) ? [start,end] : [start], `${start} → ${end}`);
  }
});

test('native click repairs a branch while drag only truncates through an adjacent tile', () => {
  const state = fixture();
  state.selected = [0,1,2]; selectTile(state,8,false,dictionary);
  assert.deepEqual(state.selected,[0,1,8]);
  state.selected = [0,1,2]; selectTile(state,7,true,dictionary);
  assert.deepEqual(state.selected,[0,1,2]);
  selectTile(state,7,false,dictionary); assert.deepEqual(state.selected,[0,7]);
  state.selected = [0,1,8]; selectTile(state,0,true,dictionary);
  assert.deepEqual(state.selected,[0]);
  selectTile(state,51,false,dictionary); assert.deepEqual(state.selected,[51]);
});

test('original handlers execute with native word validation and list callbacks', () => {
  const state = fixture();
  native.calls.clear();
  nativePointerEvent(state,'down',0,{dictionary});
  nativePointerEvent(state,'drag',1,{mode:0,dictionary});
  nativePointerEvent(state,'drag',2,{mode:2,dictionary});
  nativePointerEvent(state,'drag',1,{mode:2,dictionary});
  const result = nativePointerEvent(state,'up',2,{mode:2,dictionary});
  assert.deepEqual(state.selected,[0,1,2]);
  assert.equal(result.submitRequested,true);
  assert.equal(result.submissionMode,2);
  assert.deepEqual(result.anchor,{x:261,y:182});
  // The compiler traces exported entry roots, not every internal direct call.
  for (const address of [0x423520,0x423750,0x429970,0x41d2d0,0x41fcd0,0x41fdb0,0x41e400,0x44cba0]) {
    assert.ok(native.calls.get(address)>0, `native routine 0x${address.toString(16)} was executed`);
  }
});

test('outside release and right button clear through original list cleanup', () => {
  const state = fixture(); state.selected=[0,1,2];
  const outside = nativePointerEvent(state,'up',-1,{mode:2,dictionary});
  assert.equal(outside.submitRequested,false); assert.deepEqual(state.selected,[]);
  state.selected=[0,1,2];
  const right = nativePointerEvent(state,'down',2,{clickCount:-1,dictionary});
  assert.equal(right.submitRequested,false); assert.deepEqual(state.selected,[]);
});

test('locked input and active burning cells retain the original native restrictions', () => {
  const state = fixture(); state.selected=[0]; state.paused=true;
  nativePointerEvent(state,'drag',1,{dictionary}); assert.deepEqual(state.selected,[0]);
  nativePointerEvent(state,'down',1,{dictionary}); assert.deepEqual(state.selected,[0]);
  nativePointerEvent(state,'up',1,{mode:2,dictionary}); assert.deepEqual(state.selected,[0]);
  state.paused=false; state.board[1].burning=true;
  nativePointerEvent(state,'drag',1,{dictionary}); assert.deepEqual(state.selected,[0]);
  state.board[1].burning=false;
  nativePointerEvent(state,'drag',1,{dictionary}); assert.deepEqual(state.selected,[0,1]);
});

test('repeated native pointer operations reuse bounded scratch memory', () => {
  const state = fixture();
  for (let repeat=0; repeat<100; repeat++) {
    state.selected=[];
    for (const index of [0,1,2,1,0,1,2]) selectTile(state,index,index!==0,dictionary);
    nativePointerEvent(state,'up',-1,{mode:2,dictionary});
    assert.deepEqual(state.selected,[]);
  }
  assert.ok(native.peakBytes < 4096, `native scratch peak ${native.peakBytes}`);
});

test('the translated widget chooses selection and valid bonus samples',()=>{
  for(const [type,final] of [['normal',13],['fire',13],['gold',15],['sapphire',15]]) {
    const state=fixture('HET');
    state.board[0].type=type;
    const samples=[];
    for(const index of [0,1,2]) selectTile(state,index,index>0,dictionary,id=>samples.push(id));
    assert.deepEqual(samples,[13,13,final]);
    const down=nativePointerEvent(state,'down',2,{dictionary});
    assert.deepEqual(down.sounds,[]);
  }
});
