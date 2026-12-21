import test from 'node:test';
import assert from 'node:assert/strict';
import {BookwormEngine} from '../src/engine.js';
import {addProfile,loadLibrary,recordScore,removeProfile,saveLibrary} from '../src/storage.js';
import {mergeBackup,readClassicLibrary} from '../src/backup.js';

const main='bookworm-nl-v1', classic='bookworm-nl-classic-v1';
function fixture(){
  const data=new Map();
  const storage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)};
  const original=loadLibrary(storage);
  addProfile(original,'Piet');
  const player=addProfile(original,'Jan');
  player.tutorialSeen=true;
  player.hideTutorial=true;
  player.showHints=false;
  player.hints=['fire'];
  original.settings.music=0.25;
  for(const mode of ['classic','action']){
    const engine=new BookwormEngine({mode,seed:mode==='classic'?123:456});
    engine.selectPath([0,1,2]);
    engine.tick(750);
    player.saves[mode]=engine.serialize();
  }
  recordScore(original,player,{...player.saves.action,gameId:'earlier',score:4200});
  data.set(classic,JSON.stringify(original));
  return {data,storage,original,start:()=>loadLibrary(storage,readClassicLibrary)};
}

test('Classic site seeds an empty recomp library with both resumable modes, preferences and scores',()=>{
  for(const visitedTitle of [false,true]){
    const {data,storage,start,original}=fixture();
    if(visitedTitle)saveLibrary(loadLibrary(storage),storage);
    const copy=start();
    assert.equal(copy.active,original.active);
    assert.deepEqual(copy.profiles.map(p=>p.name),['Piet','Jan']);
    const player=copy.profiles[1];
    assert.equal(player.hideTutorial,true);
    assert.equal(player.tutorialSeen,true);
    assert.equal(player.showHints,false);
    assert.deepEqual(player.hints,['fire']);
    assert.deepEqual(copy.scores,original.scores);
    assert.deepEqual(copy.settings,original.settings);
    for(const mode of ['classic','action']){
      const restored=new BookwormEngine({state:player.saves[mode]});
      assert.deepEqual(restored.serialize(),original.profiles[1].saves[mode]);
    }
    assert.deepEqual(JSON.parse(data.get(main)),copy);
    assert.equal(data.get(classic),JSON.stringify(original));
    player.saves.action.score=500;
    saveLibrary(copy,storage);
    assert.deepEqual(start(),copy);
    assert.equal(data.get(classic),JSON.stringify(original));
  }
});

test('existing 1.x or 2.0 data wins and explicit Classic import adds independently playable copies',()=>{
  const {data,storage,start,original}=fixture();
  const current=structuredClone(original);
  current.profiles[1].saves.action.score=7000;
  current.settings.music=0.8;
  saveLibrary(current,storage);
  const library=start();
  assert.deepEqual(library,current);
  const incoming=readClassicLibrary(storage);
  mergeBackup(library,incoming);
  assert.deepEqual(library.profiles.slice(0,2),current.profiles);
  const added=library.profiles[3];
  assert.equal(added.name,'Jan (2)');
  assert.equal(added.id,library.active);
  assert.notEqual(added.saves.action.gameId,current.profiles[1].saves.action.gameId);
  assert.deepEqual(added.saves.action.board,original.profiles[1].saves.action.board);
  assert.equal(library.settings.music,0.8);
  assert.equal(data.get(classic),JSON.stringify(original));
});

test('Classic does not repopulate deleted players or replace a scores-only library',()=>{
  const {storage,start,original}=fixture();
  const current=start();
  current.scores=[];
  removeProfile(current,current.active);
  assert.equal(current.active,current.profiles[0].id);
  removeProfile(current,current.active);
  assert.equal(current.active,null);
  saveLibrary(current,storage);
  assert.deepEqual(start().profiles,[]);
  const scoresOnly={...loadLibrary({getItem:()=>null}),scores:original.scores};
  assert.ok(saveLibrary(current,storage,scoresOnly));
  assert.deepEqual(start(),scoresOnly);
});

test('malformed Classic saves and unknown formats never become the main library',()=>{
  const {data,start,original}=fixture();
  original.profiles[1].saves.action.randomState.words=[];
  for(const raw of ['{','null','{"version":2}',JSON.stringify(original)]){
    data.set(classic,raw);
    assert.deepEqual(start().profiles,[]);
    assert.equal(data.has(main),false);
    assert.equal(data.get(classic),raw);
  }
});

test('a failed storage write leaves Classic untouched and can be retried on reload',()=>{
  const {data,start,storage,original}=fixture();
  const full={...storage,setItem(){throw Error('quota')}};
  assert.equal(loadLibrary(full,readClassicLibrary).active,original.active);
  assert.equal(data.has(main),false);
  assert.equal(data.get(classic),JSON.stringify(original));
  assert.equal(start().active,original.active);
  assert.equal(JSON.parse(data.get(main)).active,original.active);
});
