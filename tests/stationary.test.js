import test from 'node:test';
import assert from 'node:assert/strict';
import {Renderer, tilePosition} from '../src/renderer.js';

test('settled faces keep tile order, positions and hot neighbors across cached frames', t => {
  const prior = globalThis.document;
  globalThis.document = {
    createElement(kind) {
      assert.equal(kind,'canvas');
      const ctx = {faces:[],scale(x,y){assert.deepEqual([x,y],[2,2]);}};
      return {getContext:()=>ctx};
    },
  };
  t.after(() => {
    if (prior===undefined) delete globalThis.document;
    else globalThis.document=prior;
  });
  const calls = [], glows = [];
  const screen = {
    drawImage(strip,x,y,w,h) {
      assert.equal(w*2,strip.width);
      assert.equal(h*2,strip.height);
      for(const [id,dx,dy] of strip.getContext().faces) calls.push([id,x+dx,y+dy]);
    },
  };
  const r = new Renderer({width:1280,getContext:()=>screen});
  r.tileFace = (ctx,tile,x,y) => (ctx===screen ? calls : ctx.faces).push([tile.id,x,y]);
  r.tileGlow = (_,i,p,x,y,time) => glows.push([i,time]);
  const board = Array.from({length:52}, (_,id)=>({id,type:'normal',letter:'A',heat:0,value:1}));
  board[8].type='fire';
  board[9].heat=1;
  board[51].type='diamond';
  const expected = board.map(({id}) => {
    const {x,y} = tilePosition(id);
    return [id,x,y];
  });
  for (const ms of [100,120]) {
    calls.length=0;
    glows.length=0;
    const before=r.strips;
    r.stationary(board,ms);
    assert.deepEqual(calls,expected);
    assert.deepEqual(glows,[[8,ms],[9,ms],[51,ms]]);
    if(before)assert.equal(before,r.strips);
  }
  for(const [key,value] of Object.entries({letter:'Q',value:8,type:'gold',heat:3,id:73})) {
    const before=r.strips;
    board[1][key]=value;
    r.stationary(board,140);
    assert.notEqual(before,r.strips);
    assert.equal(r.previousTiles.get(board[1].id)[key],value);
  }
  r.resetGame();
  assert.equal(r.strips,null);
  assert.equal(r.lastBoard.size,0);
});
