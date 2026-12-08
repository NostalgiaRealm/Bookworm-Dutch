import test from 'node:test';
import assert from 'node:assert/strict';
import {bookMotion,BOOK_ENTRANCE_MS} from '../src/book-motion.js';
import {nativeTimeText} from '../src/dialog-art.js';
test('book time uses native optional days/hours and padded minutes/seconds',()=>{
  assert.equal(nativeTimeText(7000),'00:07');assert.equal(nativeTimeText(3607000),'01:00:07');assert.equal(nativeTimeText(86407000),'1:00:00:07');
});
test('native book falls, tilts, bounces then reveals header and footer',()=>{
  assert.deepEqual(bookMotion(0),{y:-150,angle:0,reveal:0});
  assert.ok(bookMotion(100).y>-174);assert.ok(bookMotion(100).angle<0);
  let bounced=false;for(let t=10;t<BOOK_ENTRANCE_MS;t+=10)if(bookMotion(t).y<bookMotion(t-10).y&&t>100)bounced=true;
  assert.ok(bounced);assert.deepEqual(bookMotion(BOOK_ENTRANCE_MS+1000),{y:75,angle:0,reveal:1});
  assert.ok(BOOK_ENTRANCE_MS>1000&&BOOK_ENTRANCE_MS<3000);
});
