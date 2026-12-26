import test from 'node:test';
import assert from 'node:assert/strict';
import {backoff,networkQueue} from '../src/download.js';
import {createHash} from 'node:crypto';

test('Retry-After dates, seconds, invalid dates and backoff ceiling', () => {
  const now=Date.UTC(2026,1,1);
  assert.equal(backoff('7',1,now),7000);
  assert.equal(backoff(new Date(now+4900).toUTCString(),0,now),4000);
  assert.equal(backoff('nonsense',2,now),4000);
  assert.equal(backoff('900',1),30000);
});
test('refusals pause every later game request and retry with an empty HTTP cache entry',async()=>{
  const results=[429,503,200,200],calls=[];
  const send=networkQueue({request:async(url,options)=>{
    calls.push([url,options.cache]);
    return new Response('abc',{status:results.shift()});
  },wait:async ms=>calls.push(ms)});
  await Promise.all([send('a'),send('b')]);
  assert.deepEqual(calls,[['a','default'],1000,['a','reload'],2000,['a','reload'],['b','default']]);
});
test('a permanently busy host stops at seven attempts and releases the queue',async()=>{
  const waits=[];
  const send=networkQueue({request:async url=>new Response('data',{status:url==='a'?503:200}),
    wait:async ms=>waits.push(ms)});
  await assert.rejects(send('a'),/HTTP 503/);
  assert.deepEqual(waits,[1000,2000,4000,8000,16000,30000]);
  assert.equal((await send('b')).byteLength,4);
});
test('a short body, wrong bytes or an unsolicited range cannot become game data',async()=>{
  const waits=[];
  const send=networkQueue({request:async url=>new Response('abc',{status:url==='partial'?206:200}),wait:async ms=>waits.push(ms)});
  const hash=createHash('sha256').update('abc').digest('hex');
  await assert.rejects(send('partial',[3,hash]),/HTTP 206/);
  await assert.rejects(send('short',[7,hash]),/onvolledig/);
  assert.deepEqual(waits,[1000,2000,4000,8000,16000,30000]);
  await assert.rejects(send('html',[3,'0'.repeat(64)]),/onjuiste/);
  assert.equal(new TextDecoder().decode(await send('right',[3,hash])),'abc');
});
test('a body that ends early is asked for again, past the cache, without the player',async()=>{
  const bodies=['ab','a','abc'],calls=[];
  const send=networkQueue({request:async(url,options)=>{calls.push(options.cache);return new Response(bodies.shift());},wait:async ms=>calls.push(ms)});
  const hash=createHash('sha256').update('abc').digest('hex');
  assert.equal(new TextDecoder().decode(await send('a',[3,hash])),'abc');
  assert.deepEqual(calls,['default',1000,'reload',2000,'reload']);
});
