import {test} from 'node:test';
import assert from 'node:assert/strict';
import {LIBRARY_KEY,loadLibrary,saveLibrary,addProfile,removeProfile,libraryProblem,damagedData,recoverLibrary} from '../src/storage.js';

function setup(){
  const data=new Map();
  const storage={getItem:key=>data.get(key)??null,setItem:(key,raw)=>data.set(key,raw)};
  return {storage,data,read:()=>loadLibrary(storage),raw:()=>data.get(LIBRARY_KEY)};
}

test('closing a stale tab cannot erase a second tab’s game, settings, or scores',()=>{
  const {storage,read,raw}=setup();
  const title=read(),current=read();
  const p=addProfile(current,'Ria');
  p.saves.classic={gameId:'eerste'};
  assert.ok(saveLibrary(current,storage));
  const stale=read();
  p.saves.classic.score=500;
  current.settings.hints=false;
  current.scores.push({gameId:'oud',score:4200});
  assert.ok(saveLibrary(current,storage));
  const latest=raw();
  stale.settings.fullscreen=false;
  for(const other of [title,stale]){
    assert.equal(libraryProblem(other,storage),'changed');
    assert.equal(saveLibrary(other,storage),false);
    assert.equal(saveLibrary(other,storage,structuredClone(other)),false);
    assert.equal(saveLibrary(structuredClone(other),storage),false);
    assert.equal(raw(),latest);
  }
  assert.deepEqual(read(),current);
});

test('a deleted player stays deleted after stale progress and imports',()=>{
  const {storage,read,raw}=setup();
  const current=read(),player=addProfile(current,'Bas');
  saveLibrary(current,storage);
  const old=read(),candidate=structuredClone(old);
  addProfile(candidate,'Brenda');
  removeProfile(current,player.id);
  saveLibrary(current,storage);
  const latest=raw();
  assert.equal(saveLibrary(old,storage,candidate),false);
  assert.equal(saveLibrary(old,storage),false);
  assert.equal(raw(),latest);
  assert.deepEqual(read().profiles,[]);
});

test('truncated, unknown and partially unreadable libraries are preserved through autosaves',()=>{
  const {storage,data,raw}=setup();
  for(const damaged of ['{','null','', '{"version":2,"profiles":[],"scores":[]}',
    '{"version":1,"profiles":[{"id":"a","name":"Roos"},null]}',
    '{"version":1,"profiles":[],"scores":"bad"}']){
    data.set(LIBRARY_KEY,damaged);
    const library=loadLibrary(storage,()=>assert.fail('Must not seed from Classic'));
    assert.equal(libraryProblem(library,storage),'damaged');
    assert.equal(damagedData(library),damaged);
    assert.equal(saveLibrary(library,storage),false);
    assert.equal(raw(),damaged);
    assert.equal(recoverLibrary(library,{...storage,setItem(){throw Error('quota')}}),false);
    assert.equal(raw(),damaged);
  }
});

test('confirmed recovery respects another window’s repair and never revives Classic saves',()=>{
  const {storage,data,read,raw}=setup();
  data.set(LIBRARY_KEY,'{');
  const stale=read(),current=read();
  assert.ok(recoverLibrary(current,storage));
  assert.equal(libraryProblem(current,storage),null);
  assert.equal(damagedData(current),null);
  assert.ok(loadLibrary(storage,()=>assert.fail('Must not reimport after reset')).skipClassicImport);
  addProfile(current,'Lies');
  assert.ok(saveLibrary(current,storage));
  const repaired=raw();
  assert.equal(recoverLibrary(stale,storage),false);
  assert.equal(raw(),repaired);
  assert.equal(read().profiles[0].name,'Lies');
});

test('denied reads and failed writes never bypass conflict checks',()=>{
  const {storage,read,raw}=setup();
  const denied=loadLibrary({...storage,getItem(){throw Error('private')}});
  assert.equal(saveLibrary(denied,storage),false);
  const current=read(),candidate=structuredClone(current);
  addProfile(candidate,'Marit');
  assert.equal(saveLibrary(current,{...storage,setItem(){throw Error('quota')}},candidate),false);
  assert.equal(libraryProblem(current,storage),'write');
  assert.deepEqual(current.profiles,[]);
  assert.equal(raw(),undefined);
  assert.ok(saveLibrary(current,storage,candidate));
  Object.assign(current,candidate);
  current.settings.music=0.25;
  assert.ok(saveLibrary(current,storage));
  assert.deepEqual(read(),current);
});

test('Classic copies the sibling exactly once, including after last-player deletion',()=>{
  const {storage,read,raw,data}=setup();
  const source=read();
  addProfile(source,'Tom');
  const sibling='sibling-key',original=JSON.stringify(source);
  data.set(sibling,original);
  const copy=loadLibrary(storage,undefined,sibling);
  assert.equal(raw(),original);
  removeProfile(copy,copy.active);
  assert.ok(saveLibrary(copy,storage));
  assert.deepEqual(loadLibrary(storage,undefined,sibling).profiles,[]);
  assert.equal(data.get(sibling),original);
});

test('the archived JavaScript edition keeps its own key and imports the main library only once',async()=>{
  const {readFile}=await import('node:fs/promises');
  const {patchClassicSaves}=await import('../scripts/classic-saves.mjs');
  const text=file=>readFile(new URL('../'+file,import.meta.url),'utf8');
  const {main,storage:source}=patchClassicSaves(await text('classic-src/main.js'),await text('src/storage.js'));
  assert.ok(main.includes("loadLibrary(undefined,undefined,'bookworm-nl-v1')"));
  assert.ok(main.includes('if(!save(merged))return;'));
  assert.ok(!main.includes('delete profile().saves[mode]'));
  const classic=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
  assert.equal(classic.LIBRARY_KEY,'bookworm-nl-classic-v1');
  const {storage,read,raw}=setup();
  const original=read();
  addProfile(original,'Lola');
  saveLibrary(original,storage);
  const old=raw(),start=()=>classic.loadLibrary(storage,undefined,LIBRARY_KEY);
  const current=start(),stale=start();
  assert.equal(current.profiles[0].name,'Lola');
  classic.removeProfile(current,current.active);
  assert.ok(classic.saveLibrary(current,storage));
  assert.equal(classic.saveLibrary(stale,storage),false);
  assert.deepEqual(start().profiles,[]);
  assert.equal(raw(),old);
});
