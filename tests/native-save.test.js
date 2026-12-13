import {refillBoard} from '../src/native-board.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BookwormEngine,indexAt,createRandomState} from '../src/engine.js';
import {importNativeSave,exportNativeSave,importNativeRegistry,exportNativeRegistry} from '../src/native-save.js';
const fixture=readFileSync(new URL('./fixtures/native-classic-v3.dat',import.meta.url));
test('original native v3 fixture imports all52 cells and round trips byte-for-byte',()=>{
 const result=importNativeSave(fixture,{profileName:'Proef'}),s=result.state;
 assert.equal(result.profileName,'Proef');assert.equal(s.mode,'classic');assert.equal(s.score,0);assert.equal(s.level,1);
 assert.equal(s.elapsedMs,6000);assert.equal(s.levelElapsedMs,6000);
 assert.equal(s.board.map(t=>t.letter).join(''),'ESINRECBECMOANTTDCAOGDSEKRJASOIDVSOTRKGENMUREHGEIADR');
 assert.deepEqual(s.selected,[24,23,31,39]);assert.equal(s.randomState.words.length,624);assert.equal(s.randomState.index,624);assert.equal(s.stats.sapphireCleared,0);
 assert.deepEqual(Buffer.from(exportNativeSave(s)),fixture);assert.equal(result.warnings.length,1);
});
test('native seconds retain current-level and total time after resume and export',()=>{
 const e=new BookwormEngine({dictionary:['HET'],seed:13});e.tick(60000);e.state.score=2900;[...'HET'].forEach((letter,i)=>e.state.board[i].letter=letter);e.selectPath([0,1,2]);e.submit();e.tick(5000);
 const first=importNativeSave(exportNativeSave(e.serialize(),{dictionary:['HET']})).state;assert.equal(first.elapsedMs,65000);assert.equal(first.levelElapsedMs,5000);
 const resumed=new BookwormEngine({state:first});resumed.tick(2000);const second=importNativeSave(exportNativeSave(resumed.serialize())).state;
 assert.equal(second.elapsedMs,67000);assert.equal(second.levelElapsedMs,7000);assert.equal(second.elapsed,67000);
});
test('fresh classic and action games export a complete native save independently of an imported document',()=>{
 for(const mode of ['classic','action']){const e=new BookwormEngine({mode,seed:729}),s=e.serialize(),b=exportNativeSave(s),loaded=importNativeSave(b).state;
  assert.equal(loaded.mode,mode);assert.equal(loaded.level,s.level);assert.equal(loaded.score,s.score);assert.deepEqual(loaded.board.map(t=>[t.letter,t.type]),s.board.map(t=>[t.letter,t.type]));assert.deepEqual(loaded.selected,[]);
 }
});
test('native export updates variable length words, tile types, fire damage, counters and action timing',()=>{
 const s=importNativeSave(fixture).state;s.mode='action';s.level=4;s.lastRefillLevel=3;s.score=18180;s.bonusWord='BOEK';s.bonusCount=7;s.rewardStreak=3;s.actionClock=1000;s.fireBuffer=1.75;
 s.board[0].type='fire';s.board[1].type='gold';s.board[1].heat=2;s.board[15].type='diamond';s.board[16].type='sapphire';s.pendingFire={tileId:s.board[indexAt(5,0)].id,remainingMs:2350};
 s.selected=[15,16];s.bestWord={word:'BOEKWORMEN',score:7770};s.longestWord={word:'LETTERKUNDIGE',score:9990};s.stats.words=43;s.stats.letters=185;s.stats.tiles=181;s.stats.burned=4;s.stats.bonusWords=7;s.stats.fireCleared=8;
 const imported=importNativeSave(exportNativeSave(s)).state;
 assert.equal(imported.mode,'action');assert.equal(imported.level,4);assert.equal(imported.score,18180);assert.equal(imported.bonusWord,'BOEK');assert.equal(imported.bonusCount,7);assert.equal(imported.fireBuffer,1.75);assert.equal(imported.actionClock,1000);assert.equal(imported.lastRefillLevel,1);
 assert.equal(imported.board[1].heat,2);assert.equal(imported.board[15].type,'diamond');assert.equal(imported.board[16].type,'sapphire');assert.deepEqual(imported.selected,[15,16]);assert.deepEqual(imported.bestWord,s.bestWord);assert.deepEqual(imported.longestWord,s.longestWord);assert.equal(imported.stats.words,43);assert.equal(imported.stats.burned,4);assert.equal(imported.pendingFire.remainingMs,2350);
});
test('native importer rejects truncation, invalid versions, oversized strings and trailing data',()=>{
 assert.throws(()=>importNativeSave(fixture.subarray(0,-1)),/Ongeldig/);const corrupt=Buffer.from(fixture);corrupt.writeUInt32LE(2,0);assert.throws(()=>importNativeSave(corrupt),/versie/);corrupt.writeUInt32LE(3,0);corrupt.writeUInt32LE(0x7fffffff,9);assert.throws(()=>importNativeSave(corrupt),/lengte/);assert.throws(()=>importNativeSave(Buffer.concat([fixture,Buffer.from([0])])),/extra/);
});
test('Wine registry imports only the game profiles and handles native NUL garbage',()=>{
 const reg=String.raw`WINE REGISTRY Version 2
[Software\\PopCap\\BookWorm]
"MusicVolume"=dword:00000032
"SfxVolume"=dword:00000055
[Software\\PopCap\\BookWorm\\Users]
"User"="Speler\0ignored"
[Software\\PopCap\\BookWorm\\Users\\Speler]
"Alias"="Speler\0ignored"
"ShowHelp"=dword:00000000
"ShowHints"=dword:00000001
[Software\\Unrelated]
"Alias"="Do not import"
`;
 const r=importNativeRegistry(reg);assert.deepEqual(r.profiles,[{name:'Speler',hideTutorial:true,showHints:true}]);assert.equal(r.activeName,'Speler');assert.deepEqual(r.settings,{music:.5,sound:.85});assert.deepEqual(r.scores,[]);
});
test('Windows UTF16 registry round trips settings, profiles and all four native record tables',()=>{
 const library={active:'a',profiles:[{id:'a',name:'Tést',hideTutorial:true,showHints:false}],settings:{music:.25,sound:.85,cursor:true,fullscreen:false},scores:[{name:'Tést',mode:'classic',score:4430,bestWord:{word:'GEEL',score:350},longestWord:{word:'LETTEREN',score:860}},{name:'Actie',mode:'action',score:12500}]};
 const bytes=exportNativeRegistry(library);assert.deepEqual([...bytes.subarray(0,2)],[255,254]);const r=importNativeRegistry(bytes);assert.deepEqual(r.profiles,[{name:'Tést',hideTutorial:true,showHints:false}]);assert.equal(r.settings.sound,.85);assert.equal(r.settings.fullscreen,false);assert.equal(r.scores.length,4);assert.equal(r.scores.find(s=>s.nativeTable==='Classic').score,4430);assert.equal(r.scores.find(s=>s.nativeTable==='Action').level,4);assert.deepEqual(r.scores.find(s=>s.nativeTable==='Best').bestWord,{word:'GEEL',score:350});assert.deepEqual(r.scores.find(s=>s.nativeTable==='Longest').longestWord,{word:'LETTEREN',score:860});
});
test('registry scores preserve UTF16 player names and invalid key names fail in Dutch',()=>{
 const name='Lezer 📚',r=importNativeRegistry(exportNativeRegistry({profiles:[{id:'a',name}],active:'a',scores:[{name,mode:'classic',score:400}]}));
 assert.equal(r.profiles[0].name,name);assert.equal(r.scores[0].name,name);assert.equal(r.activeName,name);
 assert.throws(()=>exportNativeRegistry({profiles:[{id:'a',name:'Rick\\Test'}]}),/spelersnaam/);
});
test('native longest word keeps first equal length word and tracks cleared tile types',()=>{
 const e=new BookwormEngine({dictionary:['EEN','KAS'],seed:1});
 for(const [word,types]of [['EEN',['normal','normal','normal']],['KAS',['green','gold','sapphire']]]){[...word].forEach((letter,i)=>Object.assign(e.state.board[i],{letter,type:types[i]}));e.selectPath([0,1,2]);assert.ok(e.submit().ok)}
 assert.equal(e.state.longestWord.word,'EEN');assert.equal(e.state.bestWord.word,'KAS');assert.equal(e.state.stats.tiles,6);assert.equal(e.state.stats.goldCleared,1);assert.equal(e.state.stats.sapphireCleared,1);
});
test('native bonus selection consumes rejected full-list draws and has a finite bound',()=>{
 // Native MT seed14 yields indices0,1,2 modulo3. Reject the wrong length,
 // reject the previous bonus, then accept KAS; all three draws must be consumed.
 const e=new BookwormEngine({dictionary:[],bonusWords:['BOEK','EEN','KAS'],seed:1});e.state.bonusWord='EEN';e.state.randomState=createRandomState(14);e._chooseBonus();assert.equal(e.state.bonusWord,'KAS');assert.equal(e.state.randomState.index,3);
 const small=new BookwormEngine({dictionary:[],bonusWords:['TE'],seed:1});small.state.randomState=createRandomState(14);small._chooseBonus();assert.equal(small.state.randomState.index,1);assert.equal(small.state.bonusWord,'');
});
test('Wine str(7) score lists keep decimal digits immediately after NUL escapes',()=>{
 const r=importNativeRegistry(String.raw`WINE REGISTRY Version 2
[Software\\PopCap\\BookWorm\\Scores]
"Classic"=str(7):"Speler\01234\0\0"
`);assert.equal(r.scores[0].name,'Speler');assert.equal(r.scores[0].score,1234);
});
test('two vacancies in one column use native bottom-first gaps without spawning a fire',()=>{
 const e=new BookwormEngine({seed:2}),s=e.state;
 s.fireBuffer=-1;
 const start=s.randomState.index;
 const result=refillBoard(e,new Set([s.board[0].id,s.board[1].id]));
 // Independent x86 execution of 424e30, comparison at 425010 uses the initial vacancy row.
 assert.deepEqual(s.board.slice(0,2).map(t=>[t.letter,t.type,t.spawnY]),[['T','normal',-234],['J','normal',-98]]);
 assert.equal(result.fireAdded,0);assert.equal(s.fireBuffer,4.25);assert.equal(s.randomState.index-start,13);
});
test('the first bonus appears after a word in level two',()=>{
 const e=new BookwormEngine({dictionary:['EEN'],bonusWords:['HET'],seed:4});const word=()=>{[...'EEN'].forEach((letter,i)=>Object.assign(e.state.board[i],{letter,type:'normal'}));e.selectPath([0,1,2]);e.submit()};e.state.score=2990;word();assert.equal(e.state.level,2);assert.equal(e.state.bonusWord,'');word();assert.equal(e.state.bonusWord,'HET');
});
