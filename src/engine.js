import {COLUMN_HEIGHTS, COLUMN_OFFSETS, TILE_COUNT, TILE_TYPES, LEVEL_THRESHOLDS, BONUS_SCORES} from './game-data.js';
import {native} from './recomp.js';
import {thresholdForLevel, scoreWord, nativePreview, chooseBonusWord} from './native-words.js';
import {selectTile} from './native-input.js';
import {stepNativeAction} from './native-action.js';
import {dealBoard, submitBoard, scrambleBoard, updateActionBoard} from './native-board.js';

export * from './game-data.js';
export {scoreWord,thresholdForLevel};

const ACTION_IGNITION_MS = 3350;
const clone = value => JSON.parse(JSON.stringify(value));
const emptyStats=()=>({score:0,words:0,letters:0,tiles:0,burned:0,fireCleared:0,greenCleared:0,goldCleared:0,sapphireCleared:0,diamondCleared:0,bonusWords:0,shuffles:0,bestWord:{word:'',score:0},longestWord:{word:'',score:0}});
const invalidSave=()=>{throw new Error('Ongeldig opgeslagen spel')};
function restoredWord(value) {
  if(value===undefined||value===null)return {word:'',score:0};
  if(typeof value!=='object'||Array.isArray(value)||typeof value.word!=='string'||!/^([A-Z]*)$/.test(value.word)||value.word.length>104||!Number.isFinite(value.score??0)||(value.score??0)<0)invalidSave();
  return {word:value.word,score:value.score??0};
}
function restoredStats(value) {
  if(value!==undefined&&value!==null&&(typeof value!=='object'||Array.isArray(value)))invalidSave();
  const result=emptyStats();
  for(const key of Object.keys(result)) {
    if(key==='bestWord'||key==='longestWord')result[key]=restoredWord(value?.[key]);
    else if(value?.[key]!==undefined) {
      if(!Number.isFinite(value[key])||value[key]<0)invalidSave();
      result[key]=value[key];
    }
  }
  return result;
}

export function createRandomState(seed) {
  return native.seed(seed);
}
export function nextRandomInt(randomState) {
  const value=native.call(0x4745a0,native.loadRandom(randomState));
  native.saveRandom(randomState);
  return value;
}

export function normalizeWord(word) {
  return String(word ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
}
export function position(index) {
  if (!Number.isInteger(index) || index < 0 || index >= TILE_COUNT) return null;
  let col = 6;
  while (COLUMN_OFFSETS[col] > index) col--;
  return {col, row:index-COLUMN_OFFSETS[col]};
}
export function indexAt(col, row) {
  return Number.isInteger(col) && col >= 0 && col < 7 && Number.isInteger(row) && row >= 0 && row < COLUMN_HEIGHTS[col] ? COLUMN_OFFSETS[col]+row : -1;
}
export function neighbors(index) {
  const p=position(index); if (!p) return [];
  const {col,row}=p;
  return [[col,row-1],[col,row+1],[col-1,row],[col+1,row],[col-1,row+(col%2?-1:1)],[col+1,row+(col%2?-1:1)]].map(([c,r])=>indexAt(c,r)).filter(i=>i>=0);
}
export function adjacent(a,b) {return neighbors(a).includes(b);}
export const tileText = tile => tile?.letter === 'Q' ? 'QU' : (tile?.letter ?? '');
export function rankIndex(score) {
  let rank=0;
  while(rank<31 && score>=LEVEL_THRESHOLDS[rank]) rank++;
  return rank;
}
export class BookwormEngine {
  constructor({dictionary=[],bonusWords,mode='classic',seed=Date.now(),state}={}) {
    const data=Array.isArray(dictionary)||dictionary instanceof Set ? {words:dictionary} : dictionary;
    this.dictionary=new Set([...data.words??[]].map(normalizeWord));
    this.bonusWords=[...new Set((bonusWords??data.bonusWords??[]).map(normalizeWord))];
    this._trie=null;
    if (state) {
      const restored=typeof state==='string'?JSON.parse(state):clone(state);
      if (restored.version!==1 || !Array.isArray(restored.board) || restored.board.length!==TILE_COUNT || restored.board.some(t=>!t || !/^[A-Z]$/.test(t.letter) || !TILE_TYPES.includes(t.type))) throw new Error('Ongeldig opgeslagen spel');
      if (!['classic','action'].includes(restored.mode) || !Number.isFinite(restored.score) || restored.score<0 || !Number.isInteger(restored.level) || restored.level<1) throw new Error('Ongeldig opgeslagen spel');
      this.state=restored;
      if(!this.state.randomState)this.state.randomState=createRandomState(this.state.rng);
      // An all-zero MT state would never escape the original repeated-letter loop.
      const {words,index}=this.state.randomState;
      if(!Array.isArray(words)||words.length!==624||!words.some(Boolean)||
         words.some(n=>!Number.isInteger(n)||n<0||n>0xffffffff)||
         !Number.isInteger(index)||index<0||index>624)invalidSave();
      this.state.selected=(restored.selected??[]).filter(i=>position(i));
      if(this.state.selected.length>52||new Set(this.state.selected).size!==this.state.selected.length)invalidSave();
      this.state.paused=false;
      this.state.dangerCountdown??=10;
      this.state.bestWord=restoredWord(this.state.bestWord);
      this.state.longestWord=restoredWord(this.state.longestWord);
      this.state.stats=restoredStats(this.state.stats);
      this.state.levelStats=restoredStats(this.state.levelStats);
      this.state.levelElapsedMs??=this.state.level===1?(this.state.elapsedMs??0):0;
      if(!Number.isFinite(this.state.levelElapsedMs)||this.state.levelElapsedMs<0)invalidSave();
      if(this.state.completedLevelStats) {
        const summary=this.state.completedLevelStats;
        for(const key of ['elapsedMs','totalElapsedMs'])if(!Number.isFinite(summary[key])||summary[key]<0)invalidSave();
        this.state.completedLevelStats={...restoredStats(summary),elapsedMs:summary.elapsedMs,totalElapsedMs:summary.totalElapsedMs};
      }
      this.state.lastRefillLevel??=this.state.level;
      this._syncDanger();
      this._updateProgress();
      return;
    }
    this.state={version:1,gameId:`${Date.now().toString(36)}-${(Number(seed)>>>0).toString(36)}`,mode:mode==='action'?'action':'classic',board:[],selected:[],score:0,level:1,elapsedMs:0,elapsed:0,gameOver:false,paused:false,bonusWord:'',bonusCount:0,moves:0,shuffleCount:0,words:0,bestWord:{word:'',score:0},longestWord:{word:'',score:0},stats:{words:0,letters:0,burned:0,fireCleared:0,bonusWords:0,shuffles:0},history:[],rng:(Number(seed)>>>0)||0x6d2b79f5,nextId:1,lastLetter:'',fireBuffer:5.25,firstRandomFire:true,rewardStreak:0,actionClock:0,currentLevelScore:0,nextLevelScore:3000};
    this.state.stats=emptyStats();this.state.levelStats=emptyStats();this.state.levelElapsedMs=0;
    this.state.randomState=createRandomState(seed);
    this.state.lastRefillLevel=1;
    dealBoard(this.state);
    this.state.pendingFire=null;
    this.state.dangerCountdown=10;this.state.dangerActive=false;
    this._updateProgress();
  }
  random() {
    return nextRandomInt(this.state.randomState)/2147483648;
  }
  randomInt(limit) {return limit>0?nextRandomInt(this.state.randomState)%limit:0;}
  _updateProgress() {
    this.state.rankIndex=Math.min(31,this.state.level-1);
    this.state.currentLevelScore=this.state.level===1?0:thresholdForLevel(this.state.level-1);
    this.state.nextLevelScore=thresholdForLevel(this.state.level);
    this.state.progress=Math.max(0,Math.min(1,(this.state.score-this.state.currentLevelScore)/(this.state.nextLevelScore-this.state.currentLevelScore)));
  }
  serialize() {return clone(this.state);}
  setPaused(paused) {this.state.paused=Boolean(paused);}
  clearSelection() {this.state.selected=[];return this.preview();}
  select(index,{drag=false,onSound}={}) {
    selectTile(this.state,index,drag,this.dictionary,onSound);
    return this.preview();
  }
  selectPath(path) {
    if(!Array.isArray(path)||path.some((p,i)=>!position(p)||path.indexOf(p)!==i||(i>0&&!adjacent(path[i-1],p)))) return false;
    this.state.selected=[...path];return true;
  }
  preview(path=this.state.selected) {
    const tiles=path.map(i=>this.state.board[i]).filter(Boolean);
    const legalPath=path.length===new Set(path).size&&path.every((p,i)=>position(p)&&(!i||adjacent(path[i-1],p)));
    const result=legalPath ? nativePreview(tiles,this.state.level,this.dictionary) :
      {word:tiles.map(tileText).join(''),valid:false,score:0};
    const {word,valid,score}=result;
    const bonus=valid&&word===this.state.bonusWord?BONUS_SCORES[Math.min(this.state.bonusCount,10)]:0;
    return {word,valid,score,bonus,reason:!legalPath?'invalid-path':word.length<3?'too-short':valid?'':'not-word',letterCount:word.length,tileCount:tiles.length};
  }
  _chooseBonus() {
    const s=this.state;
    s.bonusWord=chooseBonusWord(this.bonusWords,s.bonusCount,s.bonusWord,s.randomState);
  }
  _syncDanger() {
    const s=this.state;
    s.dangerActive=Array.from({length:7},(_,col)=>s.board[indexAt(col,COLUMN_HEIGHTS[col]-1)]).some(tile=>tile.type==='fire');
    if(!s.dangerActive&&s.dangerCountdown<10)s.dangerCountdown=10;
  }
  submit() {
    const s=this.state,preview=this.preview();
    if(s.gameOver||s.paused||!preview.valid) return {...preview,ok:false,reason:s.gameOver?'game-over':s.paused?'paused':preview.reason};
    const events=[],removed=s.selected.map(i=>clone(s.board[i]));
    const oldLevel=s.level,fireCleared=removed.filter(t=>t.type==='fire').length;
    const {score,fireAdded,reward,levelUp}=submitBoard(this,events);
    const bonus=score-preview.score;
    s.moves++;
    s.history.unshift({word:preview.word,score,bonus,level:s.level});s.history=s.history.slice(0,100);
    if(bonus)events.unshift({type:'bonus',score:bonus});
    if(!s.gameOver&&levelUp) {
      s.completedLevelStats={...clone(s.levelStats),elapsedMs:s.levelElapsedMs,totalElapsedMs:s.elapsedMs};
      s.level++;s.levelStats=emptyStats();s.levelElapsedMs=0;events.push({type:'level',level:s.level});
      if(s.mode==='action') {
        s.actionClock=0;
        if(s.pendingFire)s.pendingFire.remainingMs=ACTION_IGNITION_MS;
      }
    }
    if(s.level>=2&&!s.bonusWord&&(s.level>2||s.levelStats.words>=1))this._chooseBonus();
    this._syncDanger();
    this._updateProgress();
    events.unshift({type:'word',word:preview.word,score,fireCleared});
    const superBonus=removed.filter(t=>t.type==='diamond').length>=2;
    if(superBonus)events.push({type:'superbonus',reward});
    return {ok:true,word:preview.word,score,wordScore:preview.score,bonus,levelUp:s.level>oldLevel,levelSummary:s.level>oldLevel?clone(s.completedLevelStats):undefined,removed,fireAdded,fireCleared,reward,superBonus,events,gameOver:s.gameOver};
  }
  scramble() {
    const s=this.state;
    if(s.gameOver||s.paused)return {ok:false,reason:s.gameOver?'game-over':'paused'};
    if(s.board.filter(t=>t.type==='fire').length>=10)return {ok:false,reason:'too-many-fires'};
    const candidates=Array.from({length:7},(_,col)=>indexAt(col,0)).filter(i=>s.board[i].type==='normal');
    if(!candidates.length)return {ok:false,reason:'no-safe-tiles'};
    if(s.mode==='classic'&&s.board.some((t,i)=>t.type==='fire'&&position(i).row===COLUMN_HEIGHTS[position(i).col]-1))return {ok:false,reason:'would-lose'};
    const events=[];
    const {fireAdded:count}=scrambleBoard(this,events);
    this._syncDanger();
    events.push({type:'scramble',fireAdded:count});
    return {ok:true,fireAdded:count,events,gameOver:s.gameOver};
  }
  tick(milliseconds) {
    const s=this.state,events=[];
    if(s.gameOver||s.paused||!Number.isFinite(milliseconds)||milliseconds<=0)return {changed:false,gameOver:s.gameOver,events};
    if(s.mode!=='action') {
      s.elapsedMs+=milliseconds;s.elapsed=s.elapsedMs;s.levelElapsedMs+=milliseconds;
      return {changed:false,gameOver:s.gameOver,events};
    }
    let changed=false;
    this._syncDanger();
    // Advance native 10 ms updates. Save the fractional tick in actionClock so
    // both foreground catch-up and 60/120 Hz input use the same timeline.
    let remaining=milliseconds;
    while(remaining>0&&!s.gameOver) {
      const step=Math.min(remaining,10-(s.actionClock%10));
      remaining-=step;
      s.actionClock+=step;
      s.elapsedMs+=step;s.elapsed=s.elapsedMs;s.levelElapsedMs+=step;
      if(s.pendingFire)s.pendingFire.remainingMs=Math.max(0,s.pendingFire.remainingMs-step);
      if(s.actionClock%10!==0)break;
      const result=stepNativeAction({ticksRemaining:1001-s.actionClock/10,updateCount:Math.floor(s.elapsedMs/10),
        dangerActive:s.dangerActive,dangerCountdown:s.dangerCountdown,board:s.board,
        pendingTileId:s.pendingFire?.tileId,randomState:s.randomState});
      s.actionClock=(1000-result.ticksRemaining)*10;
      s.dangerCountdown=result.dangerCountdown;
      if(result.countdown!==null) {
        events.push({type:'countdown',seconds:result.countdown});changed=true;
      }
      if(result.pendingTileId==null)s.pendingFire=null;
      else if(result.markedIndex!==null)s.pendingFire={tileId:result.pendingTileId,remainingMs:ACTION_IGNITION_MS};
      for(const index of result.ignitedIndices) {
        s.board[index].type='fire';s.board[index].heat=0;
        events.push({type:'fire',index});changed=true;
      }
      if(result.burn || result.refresh) {
        if(result.burn)s.selected=[];
        updateActionBoard(this,events,result);
        changed=true;
      }
      this._syncDanger();
    }
    return {changed,gameOver:s.gameOver,events};
  }
  _buildTrie() {
    this._trie={};
    for(const word of this.dictionary) {
      let node=this._trie;
      for(const letter of word)node=node[letter]??(node[letter]={});
      node.$=word;
    }
  }
  findWords(limit=100) {
    if(limit<=0)return [];
    if(!this._trie)this._buildTrie();
    const found=new Map(),board=this.state.board;
    const visit=(index,node,path,seen)=>{
      for(const char of tileText(board[index])){node=node[char];if(!node)return;}
      path.push(index);seen.add(index);
      if(node.$&&!found.has(node.$))found.set(node.$,{word:node.$,path:[...path],score:scoreWord(path.map(i=>board[i]),this.state.level)});
      if(found.size<limit&&path.length<12)for(const next of neighbors(index))if(!seen.has(next))visit(next,node,path,seen);
      seen.delete(index);path.pop();
    };
    for(let index=0;index<TILE_COUNT&&found.size<limit;index++)visit(index,this._trie,[],new Set());
    return [...found.values()].sort((a,b)=>b.score-a.score);
  }
}
export default BookwormEngine;
