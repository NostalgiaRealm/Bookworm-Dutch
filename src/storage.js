export const LIBRARY_KEY = 'bookworm-nl-v1';
export const defaultSettings = {music:0.5,sound:0.8,fullscreen:true,cursor:false,hints:true};

// Only this page needs its last observed bytes. Keep them out of save files,
// backups and the other edition's storage. Old clients don't write revisions.
const snapshots=new WeakMap();
const emptyLibrary=()=>({version:1,active:null,profiles:[],scores:[],settings:{...defaultSettings}});
const record=value=>value!==null && typeof value==='object' && !Array.isArray(value);
function decodeLibrary(raw){
  const value=JSON.parse(raw);
  const ids=new Set();
  if(value?.version!==1 || !Array.isArray(value.profiles) ||
      (value.settings!==undefined && !record(value.settings)) ||
      (value.scores!==undefined && (!Array.isArray(value.scores) || !value.scores.every(record))))throw Error('Ongeldige spelersgegevens');
  for(const p of value.profiles){
    if(!p || typeof p.id!=='string' || !p.id || ids.has(p.id) || typeof p.name!=='string' || !p.name.trim() ||
        (p.saves!==undefined && !record(p.saves)) || (p.hints!==undefined && !Array.isArray(p.hints)))throw Error('Ongeldige speler');
    ids.add(p.id);
    p.saves??={};
    p.hints??=[];
  }
  value.settings={...defaultSettings,...value.settings};
  value.scores??=[];
  return value;
}

export function loadLibrary(storage,readClassic,copyOnceFrom){
  let raw=null;
  try{
    storage??=localStorage;
    raw=storage.getItem(LIBRARY_KEY)??null;
  }catch{
    const library=emptyLibrary();
    snapshots.set(library,{raw,problem:'read'});
    return library;
  }
  let library;
  try{
    library=raw===null?emptyLibrary():decodeLibrary(raw);
  }catch{
    library=emptyLibrary();
    snapshots.set(library,{raw,problem:'damaged'});
    return library;
  }

  // Classic copies its sibling only when its key has never existed. Recomp
  // can also import into a previously visited, untouched title screen.
  let imported;
  if(raw===null && copyOnceFrom){
    try{
      const source=storage.getItem(copyOnceFrom);
      if(source!=null)imported=decodeLibrary(source);
    }catch{/* An invalid sibling is never written back or used as a seed. */}
  }else if(readClassic && !library.skipClassicImport && !library.profiles.length && !library.scores.length){
    imported=readClassic(storage);
  }
  if(imported)library=imported;
  snapshots.set(library,{raw});
  if(imported)saveLibrary(library,storage);
  return library;
}

export function libraryProblem(library,storage){
  const snapshot=snapshots.get(library);
  if(snapshot?.problem==='read')return 'read';
  try{
    if(((storage??localStorage).getItem(LIBRARY_KEY)??null)!==(snapshot?.raw??null))return 'changed';
  }catch{return 'read'}
  return snapshot?.problem??null;
}

export function damagedData(library){
  const snapshot=snapshots.get(library);
  return snapshot?.problem==='damaged'?snapshot.raw:null;
}

// After explicit confirmation only. A second window might have repaired the
// library since the warning appeared, in which case leave its bytes alone.
export function recoverLibrary(library,storage){
  if(libraryProblem(library,storage)!=='damaged')return false;
  const fresh={...emptyLibrary(),skipClassicImport:true};
  try{
    const raw=JSON.stringify(fresh);
    (storage??localStorage).setItem(LIBRARY_KEY,raw);
    snapshots.set(library,{raw});
    Object.assign(library,fresh);
    return true;
  }catch{return false}
}

// Imports pass their proposed merged copy as candidate. Compare against the
// loaded object, then apply the merge in the caller only if the write succeeded.
export function saveLibrary(library,storage,candidate=library){
  const snapshot=snapshots.get(library);
  try{
    const raw=JSON.stringify(candidate);
    const problem=libraryProblem(library,storage);
    if(problem && problem!=='write')return false;
    if(snapshot?.raw!==raw)(storage??localStorage).setItem(LIBRARY_KEY,raw);
    snapshots.set(library,{raw});
    return true;
  }catch{
    if(snapshot)snapshot.problem='write';
    return false;
  }
}

export function addProfile(library,name){
  name=name.trim().slice(0,24);
  if(!name)throw new Error('Voer een naam in.');
  if(library.profiles.some(p=>p.name.toLocaleLowerCase('nl')===name.toLocaleLowerCase('nl')))throw new Error('Deze naam is al in gebruik.');
  const profile={id:globalThis.crypto?.randomUUID?.()??`player-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`,name,saves:{},hints:[],createdAt:Date.now()};
  library.profiles.push(profile);library.active=profile.id;return profile;
}
export function removeProfile(library,id){
  library.profiles=library.profiles.filter(p=>p.id!==id);
  if(library.active===id)library.active=library.profiles[0]?.id??null;
  if(!library.profiles.length)library.skipClassicImport=true;
}
export function recordScore(library,profile,state){
  if(library.scores.some(s=>s.gameId===state.gameId))return;
  library.scores.push({gameId:state.gameId,profileId:profile.id,name:profile.name,mode:state.mode,score:state.score,level:state.level,bestWord:state.bestWord,longestWord:state.longestWord,elapsed:state.elapsed,date:Date.now()});
  library.scores.sort((a,b)=>b.score-a.score);
  // Preserve each independent table even when another mode has hundreds of larger scores.
  const leaders=new Map();
  for(const mode of ['classic','action'])for(const s of library.scores.filter(s=>s.mode===mode).slice(0,10))leaders.set(s.gameId,s);
  for(const field of ['bestWord','longestWord']){
    const seen=new Set(),sorted=[...library.scores].sort((a,b)=>field==='bestWord'?(b[field]?.score??0)-(a[field]?.score??0):(b[field]?.word?.length??0)-(a[field]?.word?.length??0));
    for(const s of sorted){const word=s[field]?.word;if(!word||seen.has(word))continue;seen.add(word);leaders.set(s.gameId,s);if(seen.size===3)break}
  }
  for(const s of library.scores){if(leaders.size>=300)break;leaders.set(s.gameId,s)}
  library.scores=[...leaders.values()].sort((a,b)=>b.score-a.score);
}
