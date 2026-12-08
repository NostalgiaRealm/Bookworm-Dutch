import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadLibrary,saveLibrary,addProfile,recordScore} from '../src/storage.js';

test('profile settings and tutorial preference persist independently',()=>{
  const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
  const library=loadLibrary(storage),a=addProfile(library,'Jan');a.hideTutorial=true;a.tutorialSeen=true;
  const b=addProfile(library,'Anna');b.saves.action={gameId:'saved'};
  assert.throws(()=>addProfile(library,' JAN '));
  assert.equal(saveLibrary(library,storage),true);
  const restored=loadLibrary(storage);
  assert.equal(restored.profiles[0].hideTutorial,true);
  assert.equal(restored.profiles[1].hideTutorial,undefined);
  assert.equal(restored.profiles[1].saves.action.gameId,'saved');
  assert.equal(restored.settings.fullscreen,true);
});
test('independent score and word tables survive history pruning and duplicate submission',()=>{
  const library={scores:[]},profile={id:'p',name:'Speler'};
  const result={gameId:'action-best',mode:'action',score:10,level:1,bestWord:{word:'TEST',score:999999},longestWord:{word:'WOORDENBOEK',score:10}};
  recordScore(library,profile,result);recordScore(library,profile,result);
  for(let i=0;i<350;i++)recordScore(library,profile,{gameId:'classic-'+i,mode:'classic',score:10000+i,bestWord:{word:'BOS',score:100},longestWord:{word:'BOS',score:100}});
  assert.equal(library.scores.length,300);
  assert.equal(library.scores.filter(s=>s.gameId==='action-best').length,1);
  assert.equal(library.scores[0].gameId,'classic-349');
});
