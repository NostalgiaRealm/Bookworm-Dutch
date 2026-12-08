/** Pure, deterministic Bookworm Deluxe Dutch rules. See docs/rules-evidence.md. */
export const COLUMN_HEIGHTS = Object.freeze([7, 8, 7, 8, 7, 8, 7]);
export const COLUMN_OFFSETS = Object.freeze([0, 7, 15, 22, 30, 37, 45]);
export const TILE_COUNT = 52;
export const LETTER_VALUES = Object.freeze(Object.fromEntries([... 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((letter, i) => [letter, [1,3,5,2,1,4,3,4,1,4,3,3,3,1,1,3,10,2,2,2,4,4,5,8,8,4][i]])));
export const LETTER_FREQUENCIES = Object.freeze([6285,2664,2314,4655,12163,1959,4214,2528,5858,2004,3696,4859,2893,6862,5764,3113,300,6845,5409,6248,3061,2471,1849,300,300,1551]);
export const LEVEL_THRESHOLDS = Object.freeze([3000,7000,12000,18000,25000,34000,44000,56000,69000,80000,100000,120000,140000,160000,190000,220000,250000,290000,330000,380000,430000,490000,560000,630000,710000,800000,900000,1000000,1100000,1200000,1300000,1500000,1700000,1900000,2100000,2300000,2600000,2900000,3200000,3500000,3900000,4300000]);
export const BONUS_SCORES = Object.freeze([1000,2000,4000,6000,10000,15000,20000,25000,30000,40000,50000]);
export const TILE_TYPES = Object.freeze(['normal','green','gold','fire','sapphire','diamond']);
const REWARD_WEIGHT = {normal:0, green:2, gold:4, fire:0, sapphire:7, diamond:10};
const RESISTANCE = {normal:1, green:2, gold:3, fire:0, sapphire:4, diamond:5};
const FIRE_CHANCE = [0,0,0,2,3,4,6,8,12,16,24,32,30];
const FIRE_BUFFER = [5.25,4,3.5,3,2.5,2,1.8,1.6,1.5,1.4,1.3,1.2];
const WORD_BUFFER = [-0.5,0.35,1.45,1.85,3,4.75];
// Native controller: a 1000-update cycle, ignition after countdown drops below 666.
const ACTION_CYCLE_MS = 10000;
const ACTION_IGNITION_MS = 3350;
const BONUS_LENGTHS = [3,3,3,3,3,4,4,4,5,5];
const FREQUENCY_TOTAL = LETTER_FREQUENCIES.reduce((a,b)=>a+b,0);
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

// Bookworm's native 2003 MT19937 variant (sub_474560 and sub_4745a0).
export function createRandomState(seed) {
  const words=Array(624);words[0]=(Number(seed)>>>0)||4357;
  for(let i=1;i<624;i++)words[i]=Math.imul(words[i-1],69069)>>>0;
  return {words,index:624};
}
export function nextRandomInt(randomState) {
  const mt=randomState.words;
  if(randomState.index>=624) {
    for(let i=0;i<624;i++) {
      const y=(mt[i]&0x80000000)|(mt[(i+1)%624]&0x7fffffff);
      mt[i]=(mt[(i+397)%624]^(y>>>1)^((y&1)?0x9908b0df:0))>>>0;
    }
    randomState.index=0;
  }
  let y=mt[randomState.index++];
  y^=y>>>11;y^=(y<<7)&0x9d2c5680;y^=(y<<15)&0xefc60000;y^=y>>>18;
  return y&0x7fffffff;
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
export function thresholdForLevel(level) {
  const i=Math.max(0, Math.floor(level)-1);
  return LEVEL_THRESHOLDS[Math.min(i,41)] + Math.max(0,i-41)*500000;
}
export function rankIndex(score) {
  let rank=0;
  while(rank<31 && score>=LEVEL_THRESHOLDS[rank]) rank++;
  return rank;
}
export function scoreWord(tiles, level=1) {
  const word=tiles.map(tileText).join('');
  if (word.length<3) return 0;
  const value=[...word].reduce((n,c)=>n+(LETTER_VALUES[c]??0),0)+level;
  let factor=word.length+tiles.reduce((n,t)=>n+(REWARD_WEIGHT[t.type]??0),0);
  if (tiles.length && tiles.every(t=>t.type==='fire')) factor+=tiles.length-1;
  return 10*value*factor;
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
      this.state.selected=(restored.selected??[]).filter(i=>position(i));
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
    this.state.board=Array.from({length:TILE_COUNT},()=>this._newTile(false));
    this.state.pendingFire=null;
    this.state.dangerCountdown=10;this.state.dangerActive=false;
    this.state.lastRefillLevel=1;
    this._updateProgress();
  }
  random() {
    return nextRandomInt(this.state.randomState)/2147483648;
  }
  randomInt(limit) {return limit>0?nextRandomInt(this.state.randomState)%limit:0;}
  _pick(values) {return values[this.randomInt(values.length)];}
  _letter() {
    let result;
    do {
      let n=this.randomInt(FREQUENCY_TOTAL),i=0;
      while(i<25 && (n-=LETTER_FREQUENCIES[i])>=0) i++;
      result=String.fromCharCode(65+i);
    } while(result===this.state.lastLetter);
    this.state.lastLetter=result;
    return result;
  }
  _newTile(allowGreen=true) {
    const letter=this._letter(),type=allowGreen&&this.randomInt(20)===0?'green':'normal';
    return {id:this.state.nextId++,letter,type,heat:0};
  }
  _updateProgress() {
    this.state.rankIndex=Math.min(31,this.state.level-1);
    this.state.currentLevelScore=this.state.level===1?0:thresholdForLevel(this.state.level-1);
    this.state.nextLevelScore=thresholdForLevel(this.state.level);
    this.state.progress=Math.max(0,Math.min(1,(this.state.score-this.state.currentLevelScore)/(this.state.nextLevelScore-this.state.currentLevelScore)));
  }
  serialize() {return clone(this.state);}
  setPaused(paused) {this.state.paused=Boolean(paused);}
  clearSelection() {this.state.selected=[];return this.preview();}
  select(index,{drag=false}={}) {
    const s=this.state;
    if(s.gameOver||s.paused||!position(index)) return this.preview();
    const last=s.selected.at(-1);
    // Native drag (423750) only visits a different neighbor of the current tail.
    if(drag&&(last===undefined||last===index||!adjacent(last,index)))return this.preview();
    const existing=s.selected.indexOf(index);
    if(existing>=0) {
      // 4233b0 removes the suffix and re-appends the hovered tile. Only a click
      // on the sole selected tile clears it (423668); dragging never toggles it.
      s.selected=!drag&&s.selected.length===1?[]:s.selected.slice(0,existing+1);
    } else {
      // A click can branch from the nearest adjacent ancestor (4236d1).
      const anchor=s.selected.findLastIndex(selected=>adjacent(selected,index));
      s.selected=s.selected.slice(0,anchor+1);
      s.selected.push(index);
    }
    return this.preview();
  }
  selectPath(path) {
    if(!Array.isArray(path)||path.some((p,i)=>!position(p)||path.indexOf(p)!==i||(i>0&&!adjacent(path[i-1],p)))) return false;
    this.state.selected=[...path];return true;
  }
  preview(path=this.state.selected) {
    const tiles=path.map(i=>this.state.board[i]).filter(Boolean), word=tiles.map(tileText).join('');
    const legalPath=path.length===new Set(path).size&&path.every((p,i)=>position(p)&&(!i||adjacent(path[i-1],p)));
    const valid=legalPath&&word.length>=3&&this.dictionary.has(word);
    const score=valid?scoreWord(tiles,this.state.level):0;
    const bonus=valid&&word===this.state.bonusWord?BONUS_SCORES[Math.min(this.state.bonusCount,10)]:0;
    return {word,valid,score,bonus,reason:!legalPath?'invalid-path':word.length<3?'too-short':valid?'':'not-word',letterCount:word.length,tileCount:tiles.length};
  }
  _chooseBonus() {
    const length=BONUS_LENGTHS[Math.min(this.state.bonusCount,9)];
    // Native sub_421870 samples the full list and rejects unsuitable words.
    // The finite attempt count also handles small custom dictionaries safely.
    for(let tries=0;tries<this.bonusWords.length;tries++){
      const candidate=this._pick(this.bonusWords);
      if(candidate.length===length&&candidate!==this.state.bonusWord){this.state.bonusWord=candidate;return}
    }
  }
  _reward(tiles,length) {
    const counts=Object.fromEntries(TILE_TYPES.map(t=>[t,tiles.filter(x=>x.type===t).length]));
    let type=null;
    if(length>=11) type='diamond';
    else if(length===10) type=this.randomInt(2)?'diamond':'sapphire';
    else if(length===9) type='sapphire';
    else if(length===8) type=this.randomInt(2)?'sapphire':'gold';
    else if(length===7) type=this.randomInt(4)?'sapphire':'gold';
    else if(length===6) type='gold';
    else if(length===5&&this.randomInt(5)===0) type='gold';
    else if(length===4&&this.randomInt(100)===0) type='gold';
    if(counts.sapphire>=2||counts.gold>=3) type='diamond';
    else if(counts.gold>=2&&type!=='diamond') type='sapphire';
    else if(counts.green>=3) {
      const trial=this.randomInt(2)?'sapphire':'gold';
      if(TILE_TYPES.indexOf(type??'normal')<=TILE_TYPES.indexOf(trial))type=this.randomInt(2)?'sapphire':'gold';
    }
    this.state.rewardStreak=type?this.state.rewardStreak+1:0;
    if(this.state.rewardStreak>=5) type='diamond';
    else if(this.state.rewardStreak>=3&&type!=='diamond') type='sapphire';
    return type;
  }
  _collapse(removed,fireCount=0) {
    const s=this.state, newIndices=[];
    s.lastRefillLevel=s.level;
    for(let col=0;col<7;col++) {
      const old=Array.from({length:COLUMN_HEIGHTS[col]},(_,row)=>s.board[indexAt(col,row)]).filter(tile=>!removed.has(tile.id));
      const missing=COLUMN_HEIGHTS[col]-old.length;
      // 424f61 draws a spawn offset even when this column has no vacancies.
      let spawnY=-64-this.randomInt(64);const incoming=Array(missing);
      for(let row=missing-1;row>=0;row--){
        const tile=this._newTile(false);tile.spawnY=spawnY;
        if(fireCount>0&&row===0){tile.type='fire';tile.letter=this._letter();fireCount--}
        else if(this.randomInt(20)===0)tile.type='green';
        incoming[row]=tile;spawnY-=57+this.randomInt(80);
      }
      const column=[...incoming,...old];
      column.forEach((tile,row)=>{s.board[indexAt(col,row)]=tile;if(row<missing)newIndices.push(indexAt(col,row));});
    }
    this._primeFireResistance();
    return newIndices;
  }
  _primeFireResistance() {
    // Native refill initializes resistance below flames. Newly awarded tiles
    // reset that counter to zero until a subsequent refill initializes it.
    const board=this.state.board;
    for(let col=0;col<7;col++)for(let row=1;row<COLUMN_HEIGHTS[col];row++) {
      const tile=board[indexAt(col,row)];
      if(board[indexAt(col,row-1)].type==='fire'&&tile.resistancePending)tile.resistancePending=false;
    }
  }
  _advanceFire(events,excluded=new Set(),deferCollapse=false) {
    const s=this.state,remove=new Set();
    // Burn one layer per pulse. Reward tiles retain their remaining resistance.
    for(let col=0;col<7;col++) {
      for(let row=COLUMN_HEIGHTS[col]-1;row>=0;row--) {
        const index=indexAt(col,row),fire=s.board[index];
        if(fire.type!=='fire'||remove.has(fire.id)||excluded.has(fire.id)) continue;
        if(row===COLUMN_HEIGHTS[col]-1) {
          if(s.mode==='classic'||s.dangerCountdown<0) {s.gameOver=true;events.push({type:'gameover',index});}
          continue;
        }
        const below=s.board[indexAt(col,row+1)];
        if(below.type==='fire'||excluded.has(below.id)||below.resistancePending) continue;
        below.heat=(below.heat??0)+1;
        if(below.heat>=RESISTANCE[below.type]) {remove.add(below.id);s.stats.burned++;s.levelStats.burned++;events.push({type:'burn',tile:clone(below)});}
      }
    }
    if(!deferCollapse) this._collapse(remove);
    return remove;
  }
  _syncDanger() {
    const s=this.state;
    s.dangerActive=Array.from({length:7},(_,col)=>s.board[indexAt(col,COLUMN_HEIGHTS[col]-1)]).some(tile=>tile.type==='fire');
    if(!s.dangerActive)s.dangerCountdown=10;
  }
  _spawnFire(count,events) {
    let added=0;
    const available=Array.from({length:7},(_,col)=>indexAt(col,0)).filter(i=>this.state.board[i].type==='normal');
    while(added<count&&available.length) {
      const j=this.randomInt(available.length),index=available.splice(j,1)[0];
      this.state.board[index].type='fire';this.state.board[index].heat=0;
      events.push({type:'fire',index});added++;
    }
    return added;
  }
  _markActionFire() {
    // The native controller draws across all seven top cells before burning.
    // On an ineligible cell it retries from column zero with the same remainder.
    const s=this.state,top=Array.from({length:7},(_,col)=>s.board[indexAt(col,0)]);
    const weight=tile=>LETTER_FREQUENCIES[tile.letter.charCodeAt(0)-65];
    let remaining=this.randomInt(top.reduce((sum,tile)=>sum+weight(tile),0));
    for(let attempt=0;attempt<7;attempt++) {
      for(const tile of top) {
        remaining-=weight(tile);
        if(remaining<=0) {
          if(tile.type==='normal'||tile.type==='green')s.pendingFire={tileId:tile.id,remainingMs:ACTION_IGNITION_MS};
          break;
        }
      }
      if(s.pendingFire)return;
    }
  }
  submit() {
    const s=this.state,preview=this.preview();
    if(s.gameOver||s.paused||!preview.valid) return {...preview,ok:false,reason:s.gameOver?'game-over':s.paused?'paused':preview.reason};
    const events=[],removed=s.selected.map(i=>clone(s.board[i])),selectedIds=new Set(removed.map(t=>t.id));
    const oldLevel=s.level, bonus=preview.bonus, score=preview.score+bonus;
    const fireCleared=removed.filter(t=>t.type==='fire').length;
    let reward=null;
    s.score+=score;s.moves++;s.words++;s.stats.words++;s.stats.letters+=preview.word.length;s.stats.fireCleared+=fireCleared;
    if(preview.score>s.bestWord.score)s.bestWord={word:preview.word,score:preview.score};
    if(preview.word.length>s.longestWord.word.length)s.longestWord={word:preview.word,score:preview.score};
    s.stats.score=s.score;s.stats.bestWord=clone(s.bestWord);s.stats.longestWord=clone(s.longestWord);s.stats.tiles+=removed.length;
    const levelStats=s.levelStats;levelStats.score+=score;levelStats.words++;levelStats.letters+=preview.word.length;levelStats.tiles+=removed.length;levelStats.fireCleared+=fireCleared;
    for(const type of ['green','gold','sapphire','diamond']){const count=removed.filter(t=>t.type===type).length;s.stats[type+'Cleared']+=count;levelStats[type+'Cleared']+=count}
    if(preview.score>levelStats.bestWord.score)levelStats.bestWord={word:preview.word,score:preview.score};
    if(preview.word.length>levelStats.longestWord.word.length)levelStats.longestWord={word:preview.word,score:preview.score};
    s.history.unshift({word:preview.word,score,bonus,level:s.level});s.history=s.history.slice(0,100);
    if(bonus) {s.bonusCount++;s.stats.bonusWords++;s.levelStats.bonusWords++;this._chooseBonus();s.fireBuffer+=preview.word.length;s.firstRandomFire=true;events.push({type:'bonus',score:bonus});}
    const modifier=WORD_BUFFER[Math.min(5,preview.word.length-3)];
    if(!fireCleared||modifier>0)s.fireBuffer+=modifier;
    s.fireBuffer-=1;
    s.selected=[];
    // Native burn pass precedes collapse and skips the submitted letters.
    if(s.mode==='classic')for(const id of this._advanceFire(events,selectedIds,true))selectedIds.add(id);
    let fireAdded=0;
    if(s.mode==='classic'&&!s.gameOver) {
      let count=0;
      const chance=FIRE_CHANCE[Math.min(s.level-1,12)];
      if(chance>0&&this.randomInt(100)<chance) {if(s.firstRandomFire)s.firstRandomFire=false;else count++;}
      if(s.fireBuffer<0&&s.level<=s.lastRefillLevel){count++;s.fireBuffer+=FIRE_BUFFER[Math.min(s.level-1,11)];}
      fireAdded=Math.min(count,new Set([...selectedIds].map(id=>position(s.board.findIndex(t=>t.id===id)).col)).size);
    }
    const newIndices=this._collapse(selectedIds,fireAdded);
    for(const index of newIndices)if(s.board[index].type==='fire')events.push({type:'fire',index});
    reward=this._reward(removed,preview.word.length);
    if(reward) {
      const candidates=s.board.map((t,i)=>i).filter(i=>s.board[i].type==='normal'&&s.board[i].id!==s.pendingFire?.tileId);
      if(candidates.length) {const index=this._pick(candidates);s.board[index].type=reward;s.board[index].heat=0;s.board[index].resistancePending=true;events.push({type:'reward',reward,index});}
    }
    // Native submission requests one level transition; excess score carries on.
    if(!s.gameOver&&s.score>=thresholdForLevel(s.level)) {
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
    s.selected=[];s.shuffleCount++;s.stats.shuffles++;s.levelStats.shuffles++;
    const count=Math.min(s.shuffleCount,candidates.length);
    for(let n=0;n<count;n++){const index=candidates.splice(this.randomInt(candidates.length),1)[0];s.board[index].type='fire';s.board[index].heat=0;}
    // The native scramble rerolls all non-fire letters and removes their rewards.
    for(const tile of s.board)if(tile.type!=='fire'){tile.type='normal';tile.heat=0;tile.resistancePending=false;tile.letter=this._letter();}
    if(s.mode==='classic')this._advanceFire(events);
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
    // Process time boundaries in chronological order, including a large foreground delta.
    let remaining=milliseconds;
    while(remaining>0&&!s.gameOver) {
      const toPulse=ACTION_CYCLE_MS-s.actionClock;
      const toIgnition=s.pendingFire?Math.max(0,s.pendingFire.remainingMs):Infinity;
      const toWarning=s.dangerActive?1000-(s.elapsedMs%1000):Infinity;
      const step=Math.min(remaining,toPulse,toIgnition,toWarning);
      s.actionClock+=step;
      s.elapsedMs+=step;s.elapsed=s.elapsedMs;s.levelElapsedMs+=step;
      if(s.pendingFire)s.pendingFire.remainingMs-=step;
      remaining-=step;
      let burn=false;
      if(step===toWarning) {
        events.push({type:'countdown',seconds:s.dangerCountdown});changed=true;
        s.dangerCountdown--;
        if(s.dangerCountdown<0){s.selected=[];burn=true;}
      }
      if(s.pendingFire&&s.pendingFire.remainingMs<=0) {
        const index=s.board.findIndex(t=>t.id===s.pendingFire.tileId);
        if(index>=0&&['normal','green'].includes(s.board[index].type)) {s.board[index].type='fire';s.board[index].heat=0;this._primeFireResistance();events.push({type:'fire',index});changed=true;}
        s.pendingFire=null;
      }
      if(s.actionClock>=ACTION_CYCLE_MS) {
        s.actionClock=0;s.selected=[];this._markActionFire();burn=true;
      }
      if(burn){this._advanceFire(events);changed=true;}
      this._syncDanger();
      if(step===0&&toPulse>0&&toIgnition>0)break;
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
