import test from 'node:test';
import assert from 'node:assert/strict';
import {accountScope,setAccountScope,studyStorageKey} from '../www/account-scope.js';
import {blankState} from '../www/state.js';

const alice={id:'a'.repeat(32),name:'Alice',username:'alice'},bob={id:'b'.repeat(32),name:'Bob',username:'bob'};
async function fixture(t,respond){
  const originalFetch=globalThis.fetch,storage=new Map();
  globalThis.window=new EventTarget();
  globalThis.localStorage={getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,String(value)),removeItem:key=>storage.delete(key)};
  globalThis.fetch=respond;
  t.after(async()=>{await setAccountScope('guest');globalThis.fetch=originalFetch;delete globalThis.window;delete globalThis.localStorage;});
  const accounts=await import('../www/accounts.js?test='+t.name);
  return {accounts,storage};
}

test('a study service failure keeps the account confirmed by the session endpoint',async t=>{
  const {accounts,storage}=await fixture(t,async path=>path.endsWith('/session')?Response.json({user:alice,enabled:true}):Response.json({detail:'Unavailable'},{status:503}));
  storage.set('midad-active-account',JSON.stringify(bob));
  await accounts.initializeAccount();
  assert.equal(accountScope(),alice.id);
  assert.equal(accounts.accountInfo.user.id,alice.id);
  assert.equal(JSON.parse(storage.get('midad-active-account')).id,alice.id);
});

test('a delayed study read cannot overwrite the next account local copy',async t=>{
  let finish,started;const reading=new Promise(resolve=>started=resolve);
  const {accounts,storage}=await fixture(t,async path=>{
    if(path.endsWith('/session'))return Response.json({user:alice,enabled:true});
    started();return new Promise(resolve=>finish=resolve);
  });
  const initializing=accounts.initializeAccount();await reading;
  await setAccountScope(bob.id);const local=blankState();local.drafts.private='Bob keeps this';
  storage.set(studyStorageKey(),JSON.stringify(local));
  finish(Response.json({state:blankState(),revision:4}));await initializing;
  assert.deepEqual(JSON.parse(storage.get(studyStorageKey())),local);
  assert.equal(storage.has('midad-account-'+bob.id+'-revision'),false);
});

test('a delayed sync conflict cannot change the next account status',async t=>{
  let finish;
  const {accounts,storage}=await fixture(t,async(path,options)=>{
    if(path.endsWith('/session'))return Response.json({user:alice,enabled:true});
    if(options?.method==='PUT')return new Promise(resolve=>finish=resolve);
    return Response.json({state:blankState(),revision:0});
  });
  await accounts.initializeAccount();storage.set('midad-account-'+alice.id+'-dirty','true');
  const syncing=accounts.syncAccountStudy();
  await setAccountScope(bob.id);accounts.accountInfo.user=bob;accounts.accountInfo.status='Bob is signed in';
  finish(Response.json({detail:'Conflict'},{status:409}));await syncing;
  assert.equal(accounts.accountInfo.conflict,false);
  assert.equal(accounts.accountInfo.status,'Bob is signed in');
});
