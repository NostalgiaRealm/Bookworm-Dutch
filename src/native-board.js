/** Marshal a saved board into the original 32-bit layout for one operation.
 * Pointers never cross the save boundary. Persistent identities belong to the host.
 */
import {native} from './recomp.js';
import {marshalBoard, cell, BOARD, APP, TILES} from './native-input.js';
import {writeString, readNativeString, prepareBonusWords} from './native-words.js';
import {LETTER_FREQUENCIES, TILE_TYPES, TILE_COUNT} from './game-data.js';

const TOTAL = 0x605000, LEVEL = TOTAL+0x100, DISPLAY = TOTAL+0x200;
const put = (address,value) => {native.i32[address>>>2] = value;};
const get = address => native.i32[address>>>2];
const bytes = native.u8;
const resistance = [1,2,3,0,4,5];
const statFields = ['score','words','letters','tiles','fireCleared','greenCleared','goldCleared',
  'sapphireCleared','diamondCleared','burned','shuffles','bonusWords'];
const slots = Array.from({length:TILE_COUNT}, (_,i) => {
  const {col,row} = cell(i);
  return BOARD+0x78+4*(row*7+col);
});

// Legacy widgets, replay log, particles, floaters and animations. The host
// already has a canvas/audio event queue and maintains portable history.
for (const addr of [0x3f0130,0x4428e0,0x47c6d0,0x47c7d0,0x445830,
                    0x423090,0x43cb90,0x4232c0,0x424490]) native.on(addr, () => 0);
native.on(0x43c670, self => self);
for (const addr of [0x485380,0x47a3c0]) native.on(addr, (_, [dst]) => {
  writeString(dst,'');
  return dst;
});

function writeStats(ptr, stats) {
  statFields.forEach((key,i) => put(ptr+8+4*i,stats[key]));
  for (const [offset,entry] of [[0x38,stats.bestWord],[0x58,stats.longestWord]]) {
    writeString(ptr+offset,entry.word);
    put(ptr+offset+28,entry.score);
  }
}
function readStats(ptr, stats) {
  statFields.forEach((key,i) => { stats[key] = get(ptr+8+4*i)>>>0; });
  for (const [offset,key] of [[0x38,'bestWord'],[0x58,'longestWord']]) {
    stats[key] = {word:readNativeString(ptr+offset),score:get(ptr+offset+28)>>>0};
  }
}
function randomContext(s) {
  put(BOARD+0x5c,APP);
  put(BOARD+0x6c,native.loadRandom(s.randomState));
  put(BOARD+0x400,7);
  put(BOARD+0x404,8);
  put(0x507228,s.lastLetter ? s.lastLetter.charCodeAt(0)-65 : -1);
  put(0x507288,s.lastRefillLevel-1);
  put(0x50d4b0,0);
  put(APP+0x1288,LETTER_FREQUENCIES.reduce((a,b)=>a+b,0));
  native.i32.set(LETTER_FREQUENCIES,(APP+0x128c)>>>2);
}
function saveRandom(s) {
  native.saveRandom(s.randomState);
  s.lastLetter = String.fromCharCode(65+get(0x507228));
  s.lastRefillLevel = get(0x507288)+1;
}
function prepare(engine) {
  const s = engine.state;
  marshalBoard(s,engine.dictionary,0,false);
  randomContext(s);
  put(get(BOARD)+0x28,0x3f0130);
  put(BOARD+0x158,DISPLAY);
  put(DISPLAY+0x60,DISPLAY+0x100);
  put(DISPLAY+0x100,DISPLAY+0x200);
  put(DISPLAY+0x200+0xb8,0x3f0130);
  bytes[APP+0x424] = 1; // activated Dutch edition
  for (let i=0; i<256; i++) bytes[APP+0x145c+i] = i>=97 && i<=122 ? i-32 : i;
  put(BOARD+0x318,TOTAL);
  put(BOARD+0x31c,LEVEL);
  writeStats(TOTAL,{...s.stats,score:s.score,words:s.words,bestWord:s.bestWord,
    longestWord:s.longestWord,shuffles:s.shuffleCount,bonusWords:s.bonusCount});
  writeStats(LEVEL,s.levelStats);
  put(BOARD+0x3ac,s.dangerCountdown);
  put(BOARD+0x1b8,s.rewardStreak);
  put(BOARD+0x3a4,s.board.filter(t=>t.type==='fire').length);
  bytes[BOARD+0x1b0] = Number(s.firstRandomFire);
  native.view.setFloat64(BOARD+0x1a8,s.fireBuffer,true);
  put(BOARD+0x2f8,s.bonusCount);
  const bonus = prepareBonusWords(engine.bonusWords);
  put(APP+0x11e0,bonus.begin);
  put(APP+0x11e4,bonus.end);
  put(APP+0x11e8,bonus.end);
  writeString(APP+0x1230,s.bonusWord);
  writeString(BOARD+0x2fc,s.bonusWord);
  s.board.forEach((t,index) => {
    const ptr = get(slots[index]);
    bytes[ptr+0xbc] = Number(s.pendingFire?.tileId === t.id);
    put(ptr+0xec,t.resistancePending ? 0 : Math.max(0,resistance[get(ptr+0xe8)]-(t.heat??0)));
  });
}

function collect(s, events, {shuffle=false,initial=false}={}) {
  const board = [];
  let fireAdded=0, reward=null, burned=false;
  // Complete deferred holes before snapshotting. The host queues burn animations.
  for (const slot of slots) {
    const ptr = get(slot);
    if (ptr && bytes[ptr+0xb0]) {
      const tile = s.board[(ptr-TILES)/0x100];
      events.push({type:'burn',tile:{...tile,heat:resistance[get(ptr+0xe8)]}});
      put(slot,0);
      burned = true;
    }
  }
  if (burned) native.call(0x424e30,BOARD);
  for (const [index,slot] of slots.entries()) {
    const ptr = get(slot);
    const previous = s.board[(ptr-TILES)/0x100];
    const kind = get(ptr+0xe8);
    const letter = String.fromCharCode(bytes[ptr+(shuffle && previous ? 0xa5 : 0xa4)]);
    const type = TILE_TYPES[kind];
    if (!ptr || !type || !/^[A-Z]$/.test(letter)) throw new Error('Invalid translated board cell '+index);
    const tile = previous ?? {id:s.nextId++};
    if (!initial && type==='fire' && tile.type!=='fire') {
      fireAdded++;
      if (!shuffle) events.push({type:'fire',index});
    }
    const awarded = bytes[BOARD+0x3c8] && bytes[ptr+0xd8] && kind>=2 && kind!==3;
    if (awarded) {
      reward = type;
      events.push({type:'reward',reward,index});
    }
    const remaining = get(ptr+0xec);
    if (awarded || (tile.resistancePending && !remaining && !shuffle)) tile.resistancePending=true;
    else if (tile.resistancePending) tile.resistancePending=false;
    tile.heat = !shuffle && remaining>0 ? Math.max(0,resistance[kind]-remaining) : 0;
    tile.type = type;
    tile.letter = letter;
    if (!previous) tile.spawnY = native.view.getFloat64(ptr+0x10,true);
    if (bytes[ptr+0xcc]) {
      s.gameOver=true;
      events.push({type:'gameover',index});
    }
    board.push(tile);
  }
  s.board=board;
  saveRandom(s);
  if (!initial) {
    s.fireBuffer=native.view.getFloat64(BOARD+0x1a8,true);
    s.firstRandomFire=Boolean(bytes[BOARD+0x1b0]);
    s.rewardStreak=get(BOARD+0x1b8);
    readStats(TOTAL,s.stats);
    readStats(LEVEL,s.levelStats);
    s.score=s.stats.score;
    s.words=s.stats.words;
    s.bonusCount=s.stats.bonusWords;
    s.shuffleCount=s.stats.shuffles;
    s.bestWord={...s.stats.bestWord};
    s.longestWord={...s.stats.longestWord};
    s.bonusWord=readNativeString(APP+0x1230);
  }
  return {fireAdded,reward,levelUp:get(BOARD+0x190)===5};
}

export function dealBoard(state) {
  native.reset();
  bytes.fill(0,BOARD,0x610000);
  randomContext(state);
  native.call(0x41d520,BOARD);
  collect(state,[],{initial:true});
}
export function submitBoard(engine,events) {
  prepare(engine);
  const s=engine.state, oldScore=s.score;
  native.call(0x429120,BOARD,[0,0]);
  const result=collect(s,events);
  s.selected=[];
  return {...result,score:s.score-oldScore};
}
export function scrambleBoard(engine,events) {
  prepare(engine);
  native.call(0x428730,BOARD);
  engine.state.selected=[];
  return collect(engine.state,events,{shuffle:true});
}
export function updateActionBoard(engine,events,{burn,refresh}) {
  prepare(engine);
  if (burn) native.call(0x421df0,BOARD,[1]);
  // Both ignition and full pulses prime resistance, even without vacancies.
  if (refresh) native.call(0x424e30,BOARD);
  return collect(engine.state,events);
}
export function refillBoard(engine,removed,events=[]) {
  prepare(engine);
  engine.state.board.forEach((t,i) => { if (removed.has(t.id)) put(slots[i],0); });
  native.call(0x424e30,BOARD);
  return collect(engine.state,events);
}
