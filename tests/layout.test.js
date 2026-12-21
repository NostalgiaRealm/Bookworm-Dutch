import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PORTRAIT,boardToPortrait,portraitToBoard,fitStage,usePortrait,backingScale} from '../src/layout.js';
import {position} from '../src/engine.js';

test('mobile board maps all 52 visible touch targets without changing game coordinates',()=>{
  const stage=fitStage(390,844,true);
  for(let i=0;i<52;i++){
    const p=position(i),x=232+p.col*57,y=(p.col%2?11:40)+p.row*57;
    const mobile=boardToPortrait(x,y),back=portraitToBoard(mobile.x,mobile.y);
    assert.ok(Math.abs(x-back.x)<1e-9&&Math.abs(y-back.y)<1e-9);
    assert.ok(mobile.x>=0&&mobile.x+57*PORTRAIT.boardScale<=stage.width);
    assert.ok(mobile.y>=0&&mobile.y+57*PORTRAIT.boardScale<=stage.height);
    assert.ok(57*PORTRAIT.boardScale*stage.scale>=44);
  }
});
test('phone orientation preserves native desktop composition in landscape',()=>{
  assert.equal(usePortrait(390,844,'board'),true);
  assert.equal(usePortrait(844,390,'board'),false);
  assert.equal(usePortrait(390,844,'tutorial'),true);
  assert.equal(usePortrait(390,844,'scores'),true);
  assert.deepEqual(fitStage(844,390,false),{width:640,height:480,scale:390/480});
});

test('small landscape touch screens use 640x480 and restore portrait detail',()=>{
  assert.equal(backingScale(false,.75,5),1);
  assert.equal(backingScale(true,.75,5),2);
  assert.equal(backingScale(false,.75,0),2);
  assert.equal(backingScale(false,1.2,5),2);
});
