import test from 'node:test';
import assert from 'node:assert/strict';
import {BonusPanel,LexSpring,glowPhases,spinFrame,fallingY,floatingAlpha,particleState} from '../src/native-animation.js';
import {Renderer} from '../src/renderer.js';

test('Lex spring reaches the same pose at60Hz,144Hz and a single delayed frame',()=>{
  const run=step=>{const s=new LexSpring();s.advance(0);s.target(34,204);for(let t=step;t<1000;t+=step)s.advance(t);s.advance(1000);return [s.x,s.y,s.vx,s.vy,s.angle,s.angleVelocity];};
  assert.deepEqual(run(1000/60),run(1000/144));assert.deepEqual(run(1000/60),run(1000));
  assert.deepEqual(run(1000).slice(0,4),[34,204,0,0]);
});
test('frozen game clock preserves a voice and a feeding chain',()=>{
  const r=new Renderer({getContext:()=>({})});r.setTime(1000);r.reactSequence(23);const before={...r.reaction};
  r.lastBoard=new Map([[1,{x:400,y:200}],[2,{x:457,y:200}],[3,{x:514,y:200}]]);
  const animation=r.animateBoard([],[1,2,3].map(id=>({id,letter:'A',type:'normal'})));
  r.setTime(1000);assert.deepEqual(r.reaction,before);assert.equal(r.feeding.time,1000);
  assert.ok(animation.feedingDuration>500&&animation.feedingDuration<2500);assert.ok(r.feeding.eatingAt>0);
  assert.equal(r.busyUntil(),1000+animation.duration);assert.ok(animation.sounds.some(s=>s.name==='chomp'));
});
test('native fire uses independent60ms and80ms strip cycles',()=>{
  assert.deepEqual([glowPhases(59).fire1,glowPhases(59).fire2],[0,0]);
  assert.deepEqual([glowPhases(60).fire1,glowPhases(60).fire2],[1,0]);
  assert.deepEqual([glowPhases(80).fire1,glowPhases(80).fire2],[1,1]);
  assert.deepEqual([glowPhases(1200).fire1,glowPhases(1200).fire2],[0,0]);
});
test('native spin travels diagonally and finishes within100ticks',()=>{
  assert.ok(spinFrame(100,0,0)>0);assert.ok(spinFrame(100,6,7)<0);
  for(let c=0;c<7;c++)for(let r=0;r<8;r++)assert.ok(spinFrame(1000,c,r)>=8);
});
test('gravity and lifetime agree at precise native tick boundaries',()=>{
  assert.equal(fallingY(0,0,9),0);assert.equal(fallingY(0,0,10),.2);assert.equal(fallingY(0,0,100),11);
  assert.equal(floatingAlpha(1900),1);assert.equal(floatingAlpha(1950),.5);assert.equal(floatingAlpha(2000),0);
  const p={x:10,y:20,vx:1,vy:-2,gravity:.2,life:1,decay:.01,frames:6,time:0};
  const q=particleState(p,100);assert.equal(q.x,20);assert.equal(q.y,11);assert.equal(q.life,.9);
});
test('game-over transition begins600ms after readiness and finishes at1600ms',()=>{
  const r=new Renderer({getContext:()=>({})});r.setTime(1000);assert.equal(r.beginGameOver(2000),1600);
  assert.equal(r.gameOverTransition.charAt,2600);assert.equal(r.gameOverTransition.doneAt,3600);
  assert.equal(r.nativeParticles.length,700);assert.ok(r.nativeParticles.every(p=>p.time===2600&&p.vx===0&&p.vy===0));
});
test('burn preserves its column for770ms and refill honors the native spawn coordinate',()=>{
  const r=new Renderer({getContext:()=>({})});r.setTime(1000);
  r.lastBoard=new Map([[1,{column:0,x:232,y:40}],[2,{column:0,x:232,y:97}]]);
  r.previousTiles=new Map([[1,{id:1,letter:'A',type:'normal'}],[2,{id:2,letter:'B',type:'normal'}]]);
  const animation=r.animateBoard([{id:3,letter:'C',type:'normal',spawnY:-111},{id:1,letter:'A',type:'normal'}]);
  assert.equal(r.animations.get(3).fromY,-111);assert.equal(r.animations.get(1).time,1770);
  assert.equal(r.burning.length,1);assert.equal(r.nativeParticles.length,616);
  assert.ok(animation.sounds.filter(s=>s.name==='piece_hit').every(s=>s.delay>=770));
});
test('scramble blocks selection for the complete1000ms diagonal spin',()=>{
  const r=new Renderer({getContext:()=>({})});r.setTime(1000);
  r.lastBoard=new Map([[1,{column:0,x:232,y:40}]]);
  r.previousTiles=new Map([[1,{id:1,letter:'A',type:'normal'}]]);
  assert.equal(r.animateBoard([{id:1,letter:'B',type:'normal'}],[],[{type:'scramble'}]).duration,1000);
  assert.equal(r.busyUntil(),2000);
});
test('bonus completion preserves the score, synchronizes sequence12, and queues its native label',()=>{
  const r=new Renderer({getContext:()=>({})});r.setTime(1000);r.fonts.LockergnomeSmallColor={ascent:32};r.message={score:900,time:1000,x:400,y:220};
  const score=r.message,label=r.showBonus(500,'+500 BONUS!',1000);
  assert.equal(r.message,score);assert.equal(r.reaction.sequence,12);assert.equal(r.reaction.duration,520);
  assert.deepEqual(label,{text:'+500 BONUS!',y:280,time:1000});
  r.setTime(1000);assert.equal(r.countdownMessages[0].time,1000);
  assert.equal(r.showFloatingLabel('NEXT',270,1000).y,284);
  assert.equal(floatingAlpha(1950),.5);assert.equal(floatingAlpha(2000),0);
});
test('bonus panel exits and enters at2px every20ms without advancing on pause',()=>{
  const p=new BonusPanel();p.advance(0,'BOEK');p.advance(700,'BOEK');assert.equal(p.y,410);assert.equal(p.word,'BOEK');
  p.finish(700);p.advance(700,'TAAL');assert.equal(p.y,410);assert.equal(p.word,'');
  p.advance(1400,'TAAL');assert.equal(p.y,480);assert.equal(p.word,'TAAL');
  p.advance(2100,'TAAL');assert.equal(p.y,410);assert.equal(p.phase,'visible');
});
