import test from 'node:test';
import assert from 'node:assert/strict';
import {BookwormEngine} from '../src/engine.js';
import {SelectionGesture} from '../src/selection.js';

function setup(letters='HETS',dictionary=['HET','HETS']) {
  const engine=new BookwormEngine({seed:17,dictionary});
  engine.state.board.forEach(tile=>tile.letter='X');
  [...letters].forEach((letter,i)=>engine.state.board[i].letter=letter);
  return {engine,gesture:new SelectionGesture(engine)};
}

test('drag backtracking retains the hovered tile and can move forward again',()=>{
  const {engine,gesture}=setup();
  gesture.begin(0);gesture.move(1);gesture.move(2);
  assert.deepEqual(engine.state.selected,[0,1,2]);
  gesture.move(1);assert.deepEqual(engine.state.selected,[0,1]);
  gesture.move(0);assert.deepEqual(engine.state.selected,[0]);
  gesture.move(0);assert.deepEqual(engine.state.selected,[0]);
  gesture.move(1);gesture.move(2);assert.deepEqual(engine.state.selected,[0,1,2]);
  assert.equal(gesture.end(2),'submit');assert.equal(engine.state.score,0);
});

test('clicking the first tile of a path retains it but clicking the sole tile clears',()=>{
  const {engine,gesture}=setup();engine.selectPath([0,1,2]);
  gesture.begin(0);assert.deepEqual(engine.state.selected,[0]);assert.equal(gesture.end(0),'none');
  gesture.begin(0);assert.deepEqual(engine.state.selected,[]);assert.equal(gesture.end(0),'none');
  engine.select(0,{drag:true});assert.deepEqual(engine.state.selected,[]);
});

test('clicks branch from the nearest adjacent ancestor while drags reject nonneighbors',()=>{
  const {engine}=setup();engine.selectPath([0,1,2]);
  engine.select(8);assert.deepEqual(engine.state.selected,[0,1,8]);
  engine.selectPath([0,1,2]);engine.select(7);assert.deepEqual(engine.state.selected,[0,7]);
  engine.selectPath([0,1,2]);engine.select(7,{drag:true});assert.deepEqual(engine.state.selected,[0,1,2]);
  engine.select(51);assert.deepEqual(engine.state.selected,[51]);
});

test('dragging into an earlier adjacent tile trims loops without reusing cells',()=>{
  const {engine}=setup();engine.selectPath([0,1,8]);
  engine.select(0,{drag:true});assert.deepEqual(engine.state.selected,[0]);
  engine.select(8,{drag:true});assert.deepEqual(engine.state.selected,[0,8]);
  engine.select(8,{drag:true});assert.deepEqual(engine.state.selected,[0,8]);
  assert.notEqual(engine.preview().reason,'invalid-path');
});

test('pressing a valid tail can extend the word before submitting on release',()=>{
  const {engine,gesture}=setup();engine.selectPath([0,1,2]);
  gesture.begin(2);assert.deepEqual(engine.state.selected,[0,1,2]);assert.equal(engine.state.score,0);
  gesture.move(3);assert.equal(engine.preview().word,'HETS');assert.equal(engine.state.score,0);
  assert.equal(gesture.end(3),'submit');assert.equal(gesture.end(3),'none');assert.equal(engine.state.score,0);
});

test('a valid tail click submits once on release while an invalid tail click rejects',()=>{
  const {engine,gesture}=setup();engine.selectPath([0,1,2]);
  gesture.begin(2);assert.equal(gesture.end(2),'submit');assert.equal(gesture.end(2),'none');
  engine.selectPath([0,1]);gesture.begin(1);assert.equal(gesture.end(1),'reject');assert.deepEqual(engine.state.selected,[0,1]);
});

test('any different hit arms a drag even when it cannot extend the selection',()=>{
  const {engine,gesture}=setup();engine.selectPath([0,1,2]);
  gesture.begin(2);gesture.move(51);assert.deepEqual(engine.state.selected,[0,1,2]);assert.equal(gesture.end(51),'submit');
  engine.selectPath([0,1]);gesture.begin(1);gesture.move(51);assert.deepEqual(engine.state.selected,[0,1]);assert.equal(gesture.end(51),'none');
});

test('release coordinates apply the final drag hit even without a preceding move event',()=>{
  const {engine,gesture}=setup();gesture.begin(0);gesture.move(1);
  assert.equal(gesture.end(2),'submit');assert.deepEqual(engine.state.selected,[0,1,2]);assert.equal(engine.preview().word,'HET');
  gesture.begin(2);assert.equal(gesture.end(3),'submit');assert.equal(engine.preview().word,'HETS');
});

test('release over a nonneighbor arms a quiet drag without changing the path',()=>{
  const {engine,gesture}=setup(),anchors=[];
  const release=()=>gesture.end(51,point=>anchors.push(point));
  engine.selectPath([0,1]);gesture.begin(1);
  assert.equal(release(),'none');assert.deepEqual(engine.state.selected,[0,1]);
  assert.deepEqual(anchors,[]);
  engine.selectPath([0,1,2]);gesture.begin(2);
  assert.equal(release(),'submit');assert.deepEqual(engine.state.selected,[0,1,2]);
  assert.deepEqual(anchors,[{x:261,y:182}]);
});

test('releasing outside clears the selection without submitting or rejecting',()=>{
  const {engine,gesture}=setup();gesture.begin(0);gesture.move(1);gesture.move(2);
  assert.equal(gesture.end(-1),'clear');assert.deepEqual(engine.state.selected,[]);assert.equal(engine.state.score,0);
  gesture.begin(0);assert.equal(gesture.end(52),'clear');assert.deepEqual(engine.state.selected,[]);
});

test('cancellation preserves selection and prevents further movement or submission',()=>{
  const {engine,gesture}=setup();gesture.begin(0);gesture.move(1);gesture.move(2);
  gesture.cancel();gesture.move(3);assert.deepEqual(engine.state.selected,[0,1,2]);assert.equal(gesture.end(2),'none');
  gesture.begin(2);assert.equal(gesture.end(2),'submit');
});

test('two-tile QUA can be dragged or tail-clicked and submits only on release',()=>{
  const {engine,gesture}=setup('QA',['QUA']);gesture.begin(0);gesture.move(1);
  assert.equal(engine.preview().word,'QUA');assert.equal(engine.preview().tileCount,2);assert.equal(gesture.end(1),'submit');
  gesture.begin(1);assert.equal(gesture.end(1),'submit');assert.deepEqual(engine.state.selected,[0,1]);assert.equal(engine.state.score,0);
});

test('multiple clicks preserve multi-tile words for release and clear sole tiles',()=>{
  const {engine,gesture}=setup();engine.selectPath([0,1,2]);
  gesture.begin(0,2);assert.deepEqual(engine.state.selected,[0,1,2]);assert.equal(gesture.end(0),'submit');
  engine.selectPath([0,1]);gesture.begin(1,3);assert.deepEqual(engine.state.selected,[0,1]);assert.equal(gesture.end(1),'reject');
  engine.selectPath([0]);gesture.begin(1,2);assert.deepEqual(engine.state.selected,[]);assert.equal(gesture.end(1),'none');
});

test('an empty selection starts a new path regardless of click count',()=>{
  const {engine,gesture}=setup();assert.equal(gesture.begin(-1),false);assert.equal(gesture.end(0),'none');
  assert.equal(gesture.begin(0,2),true);assert.deepEqual(engine.state.selected,[0]);assert.equal(gesture.end(0),'none');
});
