import test from 'node:test';
import assert from 'node:assert/strict';
import {visiblePages,turnTarget} from '../www/page-turn.js';

test('book spreads pair facing pages, preserve a single cover and handle the final page',()=>{
  assert.deepEqual(visiblePages(1,38,true),[1]);
  assert.deepEqual(visiblePages(10,38,true),[10,11]);
  assert.deepEqual(visiblePages(11,38,true),[10,11]);
  assert.deepEqual(visiblePages(38,38,true),[38]);
  assert.deepEqual(visiblePages(11,38,false),[11]);
});
test('next and previous turns never repeat a spread or skip a page at the cover/end',()=>{
  for(const count of [1,2,3,24,37,38]){
    let current=1,seen=[];
    while(true){seen.push(...visiblePages(current,count,true));const next=turnTarget(current,count,true,1);if(next===current)break;current=next;}
    assert.deepEqual(seen,Array.from({length:count},(_,i)=>i+1));
  }
  assert.equal(turnTarget(1,38,true,1),2);
  assert.equal(turnTarget(2,38,true,-1),1);
  assert.equal(turnTarget(10,38,true,1),12);
  assert.equal(turnTarget(12,38,true,-1),10);
  assert.equal(turnTarget(11,38,true,1),12);
  assert.equal(turnTarget(38,38,true,-1),36);
  assert.equal(turnTarget(36,38,true,1),38);
  assert.equal(turnTarget(38,38,true,1),38);
  assert.equal(turnTarget(10,38,false,1),11);
  assert.equal(turnTarget(11,38,false,-1),10);
});
