import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {BookwormEngine} from '../src/engine.js';
import {refillBoard} from '../src/native-board.js';

// Independent original-x86 results from tools/validation/native-board-unicorn.py.
// These values do not come from the JavaScript engine or its WebAssembly output.
const MT_SHA = '02f37ecb892c6c7305b0c83f8f870aa9f8c8124eb1cf1ab88acb4754e63af1ff';
const INITIAL = 'DPMADOGGFSCELECMNENHELDIWULRWJEMVMOKNHPLGAEFJTRFBTDG';
const REFILL = 'EDPMDOGLGFSCEECMNENHELDIWULRWJEMVMOKNHPLGAEFJTRFBTDG';
const FIRE_REFILL = 'TDPMDOGLGFSCEECMNENHELDIWULRWJEMVMOKNHPLGAEFJTRFBTDG';
const INITIAL_Y = [-666,-563,-459,-338,-214,-144,-81,-779,-682,-615,-497,-364,-262,-158,-68,-719,-622,-510,-401,-266,-180,-112,-718,-659,-587,-469,-371,-239,-156,-71,-683,-602,-502,-421,-332,-222,-90,-762,-639,-550,-456,-349,-287,-161,-75,-719,-616,-538,-417,-301,-180,-84];

function randomHash(state) {
  const bytes = new Uint8Array(624 * 4), view = new DataView(bytes.buffer);
  state.randomState.words.forEach((value, index) => view.setUint32(index * 4, value, true));
  return createHash('sha256').update(bytes).digest('hex');
}

test('native initial board and RNG match independently executed original x86', () => {
  const engine = new BookwormEngine({seed:14}), state = engine.state;
  assert.equal(state.board.map(tile => tile.letter).join(''), INITIAL);
  assert.deepEqual(state.board.map(tile => tile.type), Array(52).fill('normal'));
  assert.deepEqual(state.board.map(tile => tile.spawnY), INITIAL_Y);
  assert.equal(state.randomState.index, 116);
  assert.equal(randomHash(state), MT_SHA);
  assert.equal(state.lastLetter, 'T');
  assert.equal(state.fireBuffer, 5.25);
});

for (const fire of [false, true]) test(`native ${fire ? 'fire' : 'ordinary'} refill matches original x86 after two vacancies`, () => {
  const engine = new BookwormEngine({seed:14}), state = engine.state;
  // Port indices2,3,12 are native(c0,r3),(c0,r4),(c1,r5).
  state.board[2].type = 'fire';
  state.fireBuffer = fire ? -1 : 5.25;
  const oldIds = new Set(state.board.map(tile => tile.id));
  const removed = new Set([state.board[3].id, state.board[12].id]);
  const survivingFire = state.board[2].id;
  refillBoard(engine, removed);
  assert.equal(state.board.map(tile => tile.letter).join(''), fire ? FIRE_REFILL : REFILL);
  assert.deepEqual(state.board.map((tile, index) => tile.type === 'fire' ? index : -1).filter(index => index >= 0), fire ? [0,3] : [3]);
  assert.equal(state.board[3].id, survivingFire);
  assert.ok(state.board.every(tile => !removed.has(tile.id)));
  assert.deepEqual(state.board.filter(tile => !oldIds.has(tile.id)).map(tile => [tile.letter,tile.type,tile.spawnY]), [[fire ? 'T' : 'E', fire ? 'fire' : 'normal', -82], ['L','normal',-67]]);
  assert.equal(state.randomState.index, 129);
  assert.equal(randomHash(state), MT_SHA);
  assert.equal(state.lastLetter, 'L');
  assert.equal(state.lastRefillLevel, 1);
  assert.equal(state.fireBuffer, fire ? 4.25 : 5.25);
});

test('normal engine actions enter the translated deal, submit, bonus, burn, refill, reward and shuffle routines',async()=>{
  const {native}=await import('../src/recomp.js');
  const before=new Map(native.calls);
  const e=new BookwormEngine({dictionary:['BOEKEN'],bonusWords:['HET','UIT'],seed:14});
  [...'BOEKEN'].forEach((letter,i)=>{e.state.board[i].letter=letter;});
  e.state.bonusWord='BOEKEN';
  e.selectPath([0,1,2,3,4,5]);
  const result=e.submit();
  assert.equal(result.ok,true);
  assert.equal(result.bonus,1000);
  assert.equal(result.reward,'gold');
  assert.equal(e.scramble().ok,true);
  for(const address of [0x41d520,0x429120,0x41fbb0,0x4284c0,0x421870,0x421df0,0x424e30,0x425480,0x428730])
    assert.ok(native.calls.get(address)>(before.get(address)??0),address.toString(16));
});

test('native temporary allocations stay bounded when replaying the same hundred games',async()=>{
  const {native}=await import('../src/recomp.js');
  const memory=native.u8.buffer;
  function playBatch(){
    for(let seed=1;seed<=100;seed++){
      const e=new BookwormEngine({dictionary:['BOEKEN','HET'],bonusWords:['HET','EEN','ZEE','WIE'],seed});
      for(let turn=0;turn<20;turn++){
        const word=turn%2?'HET':'BOEKEN';
        [...word].forEach((letter,i)=>Object.assign(e.state.board[i],{type:'normal',letter}));
        e.state.bonusWord='HET';
        e.selectPath([...word].map((_,i)=>i));
        const result=e.submit();
        assert.ok(result.ok&&result.score>0);
        assert.equal(new Set(e.state.board.map(t=>t.id)).size,52);
      }
      assert.equal(e.scramble().ok,true);
    }
    return native.peakBytes;
  }
  const peak=playBatch();
  assert.ok(peak<65536);
  assert.equal(playBatch(),peak);
  assert.equal(playBatch(),peak);
  assert.equal(native.u8.buffer,memory);
});
