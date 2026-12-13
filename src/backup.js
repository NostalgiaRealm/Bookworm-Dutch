import {BookwormEngine} from './engine.js';
import {addProfile,defaultSettings} from './storage.js';

const copy=value=>JSON.parse(JSON.stringify(value));
const fail=()=>{throw new Error('Dit bestand bevat geen geldige Bookworm-back-up.')};
const finite=(n,min=0)=>typeof n==='number'&&Number.isFinite(n)&&n>=min;
export function validateSave(value,dictionary){
  const engine=new BookwormEngine({dictionary,state:value}),state=engine.serialize();
  if(!engine.selectPath(state.selected))fail();
  if(state.board.some(t=>!Number.isSafeInteger(t.id)||!finite(t.heat??0))||new Set(state.board.map(t=>t.id)).size!==52)fail();
  if(!state.randomState||state.randomState.words?.length!==624||state.randomState.words.some(n=>!Number.isInteger(n)||n<0||n>0xffffffff)||!Number.isInteger(state.randomState.index)||state.randomState.index<0||state.randomState.index>624)fail();
  for(const key of ['elapsedMs','elapsed','actionClock','nextId','moves','words','shuffleCount','bonusCount'])if(state[key]!==undefined&&!finite(state[key]))fail();
  if(typeof state.gameId!=='string'||!state.gameId||state.gameOver)fail();
  state.paused=false;return state;
}
function checkedWord(value){
  if(!value)return {word:'',score:0};
  if(typeof value.word!=='string'||value.word.length>104||!/^[A-Z]*$/.test(value.word)||!finite(value.score??0))fail();
  return {word:value.word,score:value.score??0};
}
export function parseBackup(text,dictionary){
  let data;try{data=JSON.parse(text)}catch{fail()}
  if(data?.format!=='bookworm-dutch-backup'||data.version!==1||data.library?.version!==1)fail();
  return validateLibrary(data.library,dictionary);
}

// The archived JavaScript site stores a library directly, without a backup
// envelope. Validation restores both modes without doing any word lookups.
export function readClassicLibrary(storage){
  try{
    const source=JSON.parse((storage??localStorage).getItem('bookworm-nl-classic-v1'));
    if(source?.version!==1)return null;
    const library=validateLibrary(source,[]);
    return library.profiles.length||library.scores.length?library:null;
  }catch{return null}
}

function validateLibrary(source,dictionary){
  if(!Array.isArray(source.profiles)||source.profiles.length>100||!Array.isArray(source.scores)||source.scores.length>10000)fail();
  const ids=new Set();
  const profiles=source.profiles.map(p=>{
    if(!p||typeof p.id!=='string'||!p.id||ids.has(p.id)||typeof p.name!=='string'||!p.name.trim())fail();ids.add(p.id);
    const saves={};for(const mode of ['classic','action'])if(p.saves?.[mode]){saves[mode]=validateSave(p.saves[mode],dictionary);if(saves[mode].mode!==mode)fail()}
    return {id:p.id,name:p.name.trim().slice(0,24),saves,hints:Array.isArray(p.hints)?p.hints.filter(h=>typeof h==='string').slice(0,100):[],hideTutorial:Boolean(p.hideTutorial),tutorialSeen:Boolean(p.tutorialSeen),...(typeof p.showHints==='boolean'?{showHints:p.showHints}:{})};
  });
  const scores=source.scores.map(s=>{
    if(!s||typeof s.gameId!=='string'||typeof s.name!=='string'||!['classic','action'].includes(s.mode)||!finite(s.score)||!Number.isInteger(s.level)||s.level<1)fail();
    return {gameId:s.gameId,profileId:s.profileId,name:s.name.slice(0,24),mode:s.mode,score:s.score,level:s.level,bestWord:checkedWord(s.bestWord),longestWord:checkedWord(s.longestWord),elapsed:finite(s.elapsed)?s.elapsed:0,date:finite(s.date)?s.date:0,...(['Classic','Action','Best','Longest'].includes(s.nativeTable)?{nativeTable:s.nativeTable}:{})};
  });
  const settings={...defaultSettings};for(const key of ['music','sound'])if(finite(source.settings?.[key]))settings[key]=Math.min(1,source.settings[key]);for(const key of ['fullscreen','cursor','hints'])if(typeof source.settings?.[key]==='boolean')settings[key]=source.settings[key];
  return {version:1,profiles,scores,settings,active:ids.has(source.active)?source.active:profiles[0]?.id??null};
}
export function serializeBackup(library){return JSON.stringify({format:'bookworm-dutch-backup',version:1,exportedAt:new Date().toISOString(),library},null,2)}
// Imports add copies. A backup can never silently replace a local player's saves.
export function mergeBackup(target,source,{settings=false}={}){
  const ids=new Map(),names=new Map(),games=new Map();
  for(const incoming of source.profiles){
    const base=incoming.name.trim().slice(0,24)||'Speler';let name=base,n=2;
    while(target.profiles.some(p=>p.name.toLocaleLowerCase('nl')===name.toLocaleLowerCase('nl'))){const suffix=` (${n++})`;name=base.slice(0,24-suffix.length)+suffix}
    const p=addProfile(target,name);ids.set(incoming.id,p.id);names.set(incoming.id,name);
    p.saves=copy(incoming.saves??{});p.hints=copy(incoming.hints??[]);p.hideTutorial=Boolean(incoming.hideTutorial);p.tutorialSeen=Boolean(incoming.tutorialSeen);if(typeof incoming.showHints==='boolean')p.showHints=incoming.showHints;
    for(const s of Object.values(p.saves)){const old=s.gameId;s.gameId=`${p.id}-${old}`;games.set(old,s.gameId)}
  }
  for(const score of source.scores??[]){
    const s=copy(score),profileId=ids.get(s.profileId);s.name=names.get(s.profileId)??s.name;s.profileId=profileId??s.profileId;s.gameId=games.get(s.gameId)??`${profileId??'import'}-${s.gameId}`;
    if(!target.scores.some(existing=>existing.gameId===s.gameId))target.scores.push(s);
  }
  target.scores.sort((a,b)=>b.score-a.score);
  if(settings)Object.assign(target.settings,source.settings);
  target.active=ids.get(source.active)??target.active;
  return {profiles:source.profiles.length,scores:source.scores?.length??0};
}
