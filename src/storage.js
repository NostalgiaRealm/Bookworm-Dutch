const KEY = 'bookworm-nl-v1';
export const defaultSettings = {music:0.5,sound:0.8,fullscreen:true,cursor:false,hints:true};
export function loadLibrary(storage,readClassic){
  try{
    storage??=localStorage;
    const raw=storage.getItem(KEY);
    const value=raw==null?null:JSON.parse(raw);
    // Opening the title screen alone can leave an empty library. A deleted
    // last player, in contrast, must stay deleted when Classic still has it.
    const empty=raw==null || (value?.version===1 && !value.skipClassicImport &&
      Array.isArray(value.profiles) && !value.profiles.length &&
      Array.isArray(value.scores) && !value.scores.length);
    if(empty && readClassic){
      const imported=readClassic(storage);
      if(imported){
        saveLibrary(imported,storage);
        return imported;
      }
    }
    if(value?.version===1 && Array.isArray(value.profiles)) return {...value,profiles:value.profiles.filter(p=>p&&typeof p.id==='string'&&typeof p.name==='string').map(p=>({...p,saves:p.saves??{},hints:Array.isArray(p.hints)?p.hints:[]})),settings:{...defaultSettings,...value.settings},scores:Array.isArray(value.scores)?value.scores:[]};
  }catch{}
  return {version:1,active:null,profiles:[],scores:[],settings:{...defaultSettings}};
}
export function saveLibrary(library,storage){
  try{(storage??localStorage).setItem(KEY,JSON.stringify(library));return true}catch{return false}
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
