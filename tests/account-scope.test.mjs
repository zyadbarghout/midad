import test from 'node:test';
import assert from 'node:assert/strict';
import {setAccountScope,studyStorageKey,documentCatalogKey,mediaCacheName} from '../www/account-scope.js';
import {blankState,loadState,saveState} from '../www/state.js';

test('account switching isolates notes, document catalogues and offline cache names',async()=>{
  const data=new Map();globalThis.localStorage={getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)};
  const a='a'.repeat(32),b='b'.repeat(32);
  try{
    await setAccountScope(a);const first=blankState();first.favorites.book=true;assert.equal(saveState(first),true);
    const firstKeys=[studyStorageKey(),documentCatalogKey(),mediaCacheName()];
    await setAccountScope(b);assert.deepEqual(loadState().favorites,{});
    assert.ok([studyStorageKey(),documentCatalogKey(),mediaCacheName()].every((value,index)=>value!==firstKeys[index]));
    await setAccountScope(a);assert.equal(loadState().favorites.book,true);
    await setAccountScope('guest');assert.equal(studyStorageKey(),'midad-prototype-v1');assert.equal(mediaCacheName(),'midad-media-v1');
  }finally{await setAccountScope('guest');delete globalThis.localStorage;}
});
