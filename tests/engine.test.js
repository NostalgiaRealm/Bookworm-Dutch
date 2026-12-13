import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {native} from '../src/recomp.js';
import { BookwormEngine, position, indexAt, neighbors, adjacent, scoreWord, thresholdForLevel, rankIndex, LETTER_VALUES } from '../src/engine.js';
const dictionary = JSON.parse(fs.readFileSync(new URL('../public/assets/data/dictionary.json', import.meta.url)));
const tile=(letter,type='normal')=>({letter,type});
function boardFor(engine,word,path=[0,1,2,3,4,5,6]) {
  engine.state.board.forEach(t=>{t.letter='X';t.type='normal';t.heat=0;});
  [...word].forEach((letter,n)=>{engine.state.board[path[n]].letter=letter;});
  engine.selectPath(path.slice(0,word.length));
}

test('original staggered board has 52 cells and symmetric hex adjacency',()=>{
  const e=new BookwormEngine({seed:123});
  assert.equal(e.state.board.length,52);
  for(let i=0;i<52;i++) {
    const {col,row}=position(i);assert.equal(indexAt(col,row),i);
    assert.ok(neighbors(i).length<=6);
    for(const n of neighbors(i))assert.ok(adjacent(n,i),`${i}↔${n}`);
  }
  assert.deepEqual(new Set(neighbors(0)),new Set([1,7,8]));
  assert.equal(indexAt(0,7),-1);assert.equal(indexAt(1,7),14);
  assert.equal(position(52),null);
});

test('Dutch original dictionary reconstructed across carried prefixes and accents',()=>{
  const words=new Set(dictionary.words);
  assert.equal(dictionary.sourceWords,176221);assert.equal(words.size,176221);
  for(const w of ['AAGJE','AAGJES','AAGTAPPEL','AAIING','BOEKENWORM','AARDAPPEL','WOORDEN','UBERHAUPT'])assert.ok(words.has(w),w);
  assert.equal(dictionary.bonusWords.length,1842);
  assert.ok(!words.has('QZXQZX'));
});

test('Dutch score uses letter values, displayed level, additive reward weights and factor 10',()=>{
  assert.equal(LETTER_VALUES.C,5);assert.equal(LETTER_VALUES.Q,10);
  assert.equal(scoreWord([tile('H'),tile('E'),tile('T')],1),240);
  assert.equal(scoreWord([tile('H','green'),tile('E','gold'),tile('T')],1),720);
  assert.equal(scoreWord([tile('Q'),tile('A')],1),480); // Q is QU; 10+4+1+1, three letters.
  assert.equal(scoreWord([tile('H','fire'),tile('E','fire'),tile('T','fire')],1),400);
  assert.equal(scoreWord([tile('H'),tile('E')],1),0);
});

test('selection backtracks, jumps and forbids reused tiles',()=>{
  const e=new BookwormEngine({dictionary,seed:3});
  boardFor(e,'HET');assert.equal(e.preview().word,'HET');assert.equal(e.preview().score,240);
  e.select(1);assert.deepEqual(e.state.selected,[0,1]);
  e.select(51);assert.deepEqual(e.state.selected,[51]);
  assert.equal(e.selectPath([0,1,0]),false);
  assert.equal(e.preview([0,1,0]).valid,false);
  e.clearSelection();assert.equal(e.preview().reason,'too-short');
});

test('valid words score once, collapse columns, refill, track stats and cross levels',()=>{
  const e=new BookwormEngine({dictionary,seed:5});boardFor(e,'HET');
  const ids=e.state.selected.map(i=>e.state.board[i].id);e.state.score=2900;
  const result=e.submit();assert.equal(result.ok,true);assert.equal(result.score,240);assert.equal(result.levelUp,true);
  assert.equal(e.state.level,2);assert.equal(e.state.score,3140);assert.equal(e.state.nextLevelScore,7000);
  assert.equal(e.state.board.length,52);assert.equal(new Set(e.state.board.map(t=>t.id)).size,52);
  assert.ok(e.state.board.every(t=>!ids.includes(t.id)));assert.equal(e.state.stats.words,1);
  assert.equal(e.state.bestWord.word,'HET');assert.equal(e.state.bonusWord,''); // Native reveals it after the first word played in level2.
  assert.equal(e.submit().ok,false);assert.equal(e.state.score,3140);
});

test('level book snapshots level words and time independently from game totals',()=>{
  const e=new BookwormEngine({dictionary:['HET','BOEK'],seed:17});e.state.score=2900;e.tick(65000);boardFor(e,'HET');
  const first=e.submit();assert.equal(first.levelSummary.bestWord.word,'HET');assert.equal(first.levelSummary.elapsedMs,65000);assert.equal(first.levelSummary.totalElapsedMs,65000);
  assert.equal(e.state.levelElapsedMs,0);assert.equal(e.state.levelStats.bestWord.word,'');e.setPaused(true);e.tick(1000);e.setPaused(false);e.tick(30000);e.state.score=6900;boardFor(e,'BOEK');
  const second=e.submit();assert.equal(second.levelSummary.bestWord.word,'BOEK');assert.equal(second.levelSummary.words,1);assert.equal(second.levelSummary.elapsedMs,30000);assert.equal(second.levelSummary.totalElapsedMs,95000);
  assert.equal(e.state.stats.words,2);assert.equal(e.state.elapsedMs,95000);assert.deepEqual(new BookwormEngine({dictionary:['HET','BOEK'],state:e.serialize()}).state.completedLevelStats,second.levelSummary);
});

test('bonus sequence awards original escalating values without replacing word score',()=>{
  const e=new BookwormEngine({dictionary,seed:7});
  for(const [count,bonus]of [[0,1000],[1,2000],[2,4000]]) {
    boardFor(e,'HET');e.state.bonusCount=count;e.state.bonusWord='HET';
    assert.equal(e.preview().bonus,bonus);
    const result=e.submit();assert.equal(result.bonus,bonus);assert.equal(result.score,result.wordScore+bonus);
    assert.equal(e.state.bonusCount,count+1);assert.notEqual(e.state.bonusWord,'HET');
  }
});

test('Q tile expands to QU in dictionary lookup and solver',()=>{
  const e=new BookwormEngine({dictionary:['QUA'],seed:7});boardFor(e,'QA',[0,1]);
  assert.equal(e.preview().word,'QUA');assert.equal(e.preview().valid,true);
  const found=e.findWords(10);assert.equal(found[0].word,'QUA');assert.equal(found[0].path.length,2);
});

test('classic clock is untimed and pause prevents both elapsed time and action fire',()=>{
  const classic=new BookwormEngine({dictionary,seed:99});const board=structuredClone(classic.state.board);
  classic.tick(60000);assert.deepEqual(classic.state.board,board);assert.equal(classic.state.elapsedMs,60000);
  const action=new BookwormEngine({dictionary,mode:'action',seed:99});action.setPaused(true);action.tick(100000);
  assert.equal(action.state.elapsedMs,0);assert.ok(action.state.board.every(t=>t.type!=='fire'));
  action.setPaused(false);assert.equal(action.tick(10000).changed,true);assert.equal(action.state.board.filter(t=>t.type==='fire').length,0);assert.ok(action.state.pendingFire);action.tick(3340);assert.equal(action.state.board.filter(t=>t.type==='fire').length,0);action.tick(10);assert.equal(action.state.board.filter(t=>t.type==='fire').length,1);
});

test('fire burns ordinary tiles, reward tiles resist, bottom flames end game',()=>{
  const e=new BookwormEngine({dictionary,mode:'action',seed:11});
  e.state.board.forEach(t=>{t.type='normal';t.heat=0;});
  e.state.board[0].type='fire';e.state.board[1].type='gold';
  const protectedId=e.state.board[1].id;
  e.tick(10000);assert.ok(e.state.board.some(t=>t.id===protectedId));assert.equal(e.state.board.find(t=>t.id===protectedId).heat,1);
  e.tick(10000);assert.ok(e.state.board.some(t=>t.id===protectedId));
  e.tick(10000);assert.ok(!e.state.board.some(t=>t.id===protectedId));
  e.state.board[6].type='fire';assert.equal(e.tick(10000).gameOver,false);assert.equal(e.tick(1000).gameOver,true);
});

test('scramble preserves fire and rerolls other letters with increasing penalty',()=>{
  const e=new BookwormEngine({dictionary,seed:12});const first=e.scramble();assert.equal(first.ok,true);assert.equal(first.fireAdded,1);
  assert.equal(e.state.stats.shuffles,1);assert.ok(e.state.board.some(t=>t.type==='fire'));
  e.state.board.slice(0,10).forEach(t=>t.type='fire');assert.equal(e.scramble().reason,'too-many-fires');
});

test('long words create rewards and combined gold rewards upgrade to sapphire',()=>{
  const e=new BookwormEngine({dictionary,seed:13});boardFor(e,'BOEKEN');
  assert.equal(e.submit().reward,'gold');
  boardFor(e,'HET');e.state.board[0].type='gold';e.state.board[1].type='gold';
  assert.equal(e.submit().reward,'sapphire');
});

test('serialized state keeps deterministic subsequent gameplay and rejects malformed saves',()=>{
  const a=new BookwormEngine({dictionary,seed:42});boardFor(a,'HET');
  const b=new BookwormEngine({dictionary,state:a.serialize()});
  assert.deepEqual(a.submit(),b.submit());assert.deepEqual(a.serialize(),b.serialize());
  const zero=a.serialize();zero.randomState.words.fill(0);
  assert.throws(()=>new BookwormEngine({dictionary,state:zero}),/Ongeldig opgeslagen spel/);
  const invalid=a.serialize();invalid.board.pop();assert.throws(()=>new BookwormEngine({dictionary,state:invalid}));
  assert.equal(thresholdForLevel(43),4800000);
});


test('rank follows original level thresholds and caps at the last localized rank',()=>{
  assert.equal(rankIndex(0),0);assert.equal(rankIndex(2999),0);assert.equal(rankIndex(3000),1);
  assert.equal(rankIndex(7000),2);assert.equal(rankIndex(100000000),31);
});

test('a submitted tile under a flame is removed without an additional burn in that column',()=>{
  const e=new BookwormEngine({dictionary,seed:45});boardFor(e,'HET',[1,2,3]);
  e.state.board[0].type='fire';const floor=e.state.board[4].id;
  e.submit();assert.equal(e.state.stats.burned,0);assert.ok(e.state.board.some(t=>t.id===floor));
});

test('bonus word replenishes the classic fire buffer by its letter count',()=>{
  const e=new BookwormEngine({dictionary,seed:56});boardFor(e,'HET');e.state.bonusWord='HET';
  e.submit();assert.equal(e.state.fireBuffer,6.75);
});

test('action time handling is independent of the render tick size',()=>{
  const a=new BookwormEngine({dictionary,mode:'action',seed:123});
  const b=new BookwormEngine({dictionary,state:a.serialize()});
  a.tick(50000);for(let i=0;i<500;i++)b.tick(100);
  assert.deepEqual(a.state,b.state);
});

test('action ignition is marked before collapse and follows the original tile',()=>{
  const e=new BookwormEngine({dictionary,mode:'action',seed:125});
  e.state.board.forEach(t=>{t.letter='A';t.type='normal';t.heat=0;});
  e.state.board[1].type='fire';
  const markedId=e.state.board[0].id;
  // Original MT seed18 first result1687915254 % (7*6285)=3084, column0.
  e.state.randomState=native.seed(18);
  e.tick(10000);
  assert.equal(e.state.pendingFire.tileId,markedId);
  assert.equal(e.state.board[1].id,markedId);
  e.tick(3350);assert.equal(e.state.board[1].type,'fire');
});

test('native action retry retains its weighted remainder when a reward is drawn',()=>{
  const e=new BookwormEngine({mode:'action',seed:126});
  e.state.board.forEach(t=>{t.letter='A';t.type='normal';});
  e.state.board[indexAt(1,0)].type='gold';
  // Original MT seed5 first result530851887 % (7*6285)=8217, column1.
  e.state.randomState=native.seed(5);
  e.state.actionClock=9990;e.tick(10);assert.equal(e.state.pendingFire.tileId,e.state.board[0].id);
  e.state.pendingFire=null;e.state.board[0].type='gold';
  e.state.randomState=native.seed(5);
  e.state.actionClock=9990;e.tick(10);assert.equal(e.state.pendingFire,null);
});

test('elapsed time stops on the losing action pulse for every tick size',()=>{
  const a=new BookwormEngine({dictionary,mode:'action',seed:127});
  a.state.board[6].type='fire';
  const b=new BookwormEngine({dictionary,state:a.serialize()});
  a.tick(50000);for(let i=0;i<500;i++)b.tick(100);
  assert.equal(a.state.elapsedMs,11000);assert.equal(a.state.gameOver,true);
  assert.deepEqual(a.state,b.state);
});

test('action bottom warning counts ten through zero and clearing danger cancels it',()=>{
  const e=new BookwormEngine({dictionary,mode:'action',seed:128});
  boardFor(e,'HET',[4,5,6]);e.state.board[6].type='fire';
  assert.deepEqual(e.tick(2000).events.filter(x=>x.type==='countdown').map(x=>x.seconds),[10,9]);
  assert.equal(e.state.dangerActive,true);assert.equal(e.state.dangerCountdown,8);
  e.submit();assert.equal(e.state.dangerActive,false);assert.equal(e.state.dangerCountdown,10);
  e.tick(9000);assert.equal(e.state.gameOver,false);
});

test('native level transitions advance once per word and restart the action cycle',()=>{
  const e=new BookwormEngine({dictionary,mode:'action',seed:129});
  e.tick(12000);assert.ok(e.state.pendingFire);
  boardFor(e,'HET');e.state.score=20000;
  const result=e.submit();assert.equal(result.levelUp,true);assert.equal(e.state.level,2);
  assert.equal(e.state.actionClock,0);assert.equal(e.state.pendingFire.remainingMs,3350);
  boardFor(e,'HET');e.submit();assert.equal(e.state.level,3);
});

test('the first refill after advancing a level suppresses the buffer fire',()=>{
  const e=new BookwormEngine({dictionary,seed:130});
  boardFor(e,'HET',[0,7,15]);e.state.level=2;e.state.fireBuffer=-4;e.state.lastRefillLevel=1;
  assert.equal(e.submit().fireAdded,0);assert.equal(e.state.lastRefillLevel,2);
  boardFor(e,'HET',[0,7,15]);assert.equal(e.submit().fireAdded,1);
});

test('a reward resets native burn resistance until the next refill primes it',()=>{
  const e=new BookwormEngine({dictionary,mode:'action',seed:108});boardFor(e,'BOEKEN');
  const target=indexAt(6,1);e.state.board[indexAt(6,0)].type='fire';
  const protectedId=e.state.board[target].id;// Seed 108 selects this cell in native 425480.
  assert.equal(e.submit().reward,'gold');assert.equal(e.state.board[target].resistancePending,true);
  e.tick(10000);assert.equal(e.state.board[target].heat,0);assert.equal(e.state.board[target].resistancePending,false);
  e.tick(20000);assert.equal(e.state.board.find(t=>t.id===protectedId).heat,2);
  e.tick(10000);assert.equal(e.state.board.some(t=>t.id===protectedId),false);
});
