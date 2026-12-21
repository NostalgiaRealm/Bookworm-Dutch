import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {boardButton} from '../src/tap.js';
test('the first tap after dragging submits exactly once, with or without a compatibility click',()=>{
  const el=new EventTarget();
  el.getBoundingClientRect=()=>({left:20,top:10,right:100,bottom:40});
  const send=(type,props={})=>el.dispatchEvent(Object.assign(new Event(type),{pointerId:5,pointerType:'touch',detail:1,isPrimary:true,clientX:21,clientY:11,...props}));
  let count=0;
  boardButton(el,()=>count++);
  send('pointerup');
  send('pointerdown');send('pointercancel');send('pointerup');
  send('pointerdown');send('pointerup',{clientX:100});
  assert.equal(count,0);
  send('pointerdown');send('pointerup');
  assert.equal(count,1);
  send('pointerdown');send('pointerup');send('click');
  assert.equal(count,2);
  send('click',{detail:0});send('click',{pointerType:'mouse'});
  assert.equal(count,4);
});

test('press feedback precedes submission and ignores secondary and synthetic clicks',()=>{
  const el=new EventTarget();
  el.getBoundingClientRect=()=>({left:0,top:0,right:100,bottom:40});
  const events=[];
  boardButton(el,()=>events.push('submit'),()=>events.push('press'));
  const send=(type,props={})=>el.dispatchEvent(Object.assign(new Event(type),{
    pointerId:1,pointerType:'mouse',button:0,detail:1,isPrimary:true,clientX:10,clientY:10,...props
  }));
  send('pointerdown',{button:2});
  send('pointerdown',{isPrimary:false,pointerType:'touch'});
  assert.deepEqual(events,[]);
  send('pointerdown');
  assert.deepEqual(events,['press']);
  send('pointerup');
  send('click');
  assert.deepEqual(events,['press','submit']);
  events.length=0;
  for(const type of ['pointerdown','pointerup','click']) send(type,{pointerType:'touch'});
  assert.deepEqual(events,['press','submit']);
  events.length=0;
  send('click',{detail:0});
  assert.deepEqual(events,['submit']);
});
