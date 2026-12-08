import test from 'node:test';
import assert from 'node:assert/strict';
import {BookwormEngine} from '../src/engine.js';
import {parseBackup,serializeBackup,mergeBackup} from '../src/backup.js';
import {defaultSettings} from '../src/storage.js';
const library=()=>({version:1,active:'rick',profiles:[{id:'rick',name:'Rick',saves:{classic:new BookwormEngine({seed:123}).serialize()},hints:['fire'],hideTutorial:true}],scores:[],settings:{...defaultSettings}});
test('portable backup preserves board, selection, RNG and tutorial preference',()=>{const source=library();source.profiles[0].saves.classic.selected=[0,1,2];const result=parseBackup(serializeBackup(source),[]);assert.deepEqual(result.profiles[0].saves,source.profiles[0].saves);assert.equal(result.profiles[0].hideTutorial,true)});
test('merge adds uniquely named profiles and preserves existing saves',()=>{const target=library(),saved=JSON.stringify(target.profiles[0]);mergeBackup(target,parseBackup(serializeBackup(target),[]));assert.equal(JSON.stringify(target.profiles[0]),saved);assert.equal(target.profiles[1].name,'Rick (2)');assert.notEqual(target.profiles[1].saves.classic.gameId,target.profiles[0].saves.classic.gameId);assert.equal(target.active,target.profiles[1].id)});
test('invalid save and unsupported backup cannot corrupt a library',()=>{assert.throws(()=>parseBackup('{}',[]));assert.throws(()=>parseBackup('{',[]));const bad=library();bad.profiles[0].saves.classic.randomState.words=[];assert.throws(()=>parseBackup(serializeBackup(bad),[]));bad.profiles[0].saves.classic=new BookwormEngine().serialize();bad.profiles.push({...bad.profiles[0]});assert.throws(()=>parseBackup(serializeBackup(bad),[]))});
test('native tables, both modes and per-player hints survive collision-safe backup merge',()=>{
  const target=library(),source=library(),p=source.profiles[0];p.showHints=false;p.tutorialSeen=true;p.saves.action=new BookwormEngine({mode:'action',seed:456}).serialize();
  source.scores=[{gameId:'native-Best-0',profileId:p.id,name:p.name,mode:'classic',nativeTable:'Best',score:0,level:1,bestWord:{word:'BOEK',score:400},longestWord:{word:'',score:0}}];
  mergeBackup(target,parseBackup(serializeBackup(source),[]));const added=target.profiles[1];
  assert.equal(added.name,'Rick (2)');assert.equal(added.showHints,false);assert.equal(added.tutorialSeen,true);assert.deepEqual(Object.keys(added.saves),['classic','action']);
  assert.equal(added.saves.action.mode,'action');assert.equal(target.scores[0].nativeTable,'Best');assert.equal(target.scores[0].name,added.name);assert.equal(target.scores[0].profileId,added.id);assert.equal(target.active,added.id);
});
test('older partial statistics are filled and malformed nested statistics rejected',()=>{
  const source=library(),s=source.profiles[0].saves.classic;s.levelStats={};s.stats={words:1};
  const saved=parseBackup(serializeBackup(source),[]).profiles[0].saves.classic;
  assert.deepEqual(saved.levelStats.bestWord,{word:'',score:0});assert.equal(saved.stats.words,1);assert.equal(saved.stats.greenCleared,0);
  const engine=new BookwormEngine({state:saved,dictionary:['HET']});[...'HET'].forEach((letter,i)=>engine.state.board[i].letter=letter);engine.selectPath([0,1,2]);assert.equal(engine.submit().ok,true);
  for(const bad of [{words:-1},{bestWord:{word:42,score:1}},{longestWord:{word:'HET',score:'bad'}},[],42]){s.levelStats=bad;assert.throws(()=>parseBackup(serializeBackup(source),[]));assert.throws(()=>new BookwormEngine({state:s}))}
});
