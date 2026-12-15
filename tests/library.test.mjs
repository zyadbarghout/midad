import test from 'node:test';
import assert from 'node:assert/strict';
import {blankState,validateState} from '../www/state.js';
import {selectBooks} from '../www/library.js';
import {saveBookOffline,saveOffline,removeOffline} from '../www/offline.js';
import {setAccountScope} from '../www/account-scope.js';

const books=[
  {id:'grammar',title:'Grammar',arabic:'الآجُرُّومِيَّة',author:'Zaid',category:'Arabic',pages:38,tracks:[{id:'track',file:'/a.mp3'}],file:'/a.pdf',cover:'/a.webp'},
  {id:'usul',title:'Foundations',arabic:'الورقات',author:'Ahmad',category:'Usul',pages:24,tracks:[],file:'/b.pdf',cover:'/b.webp'}
];

test('older backups gain empty shelves and listening defaults; new data round trips',()=>{
  const old=blankState();delete old.favorites;delete old.audioBookmarks;delete old.settings.audioRate;delete old.settings.audioAutoNext;
  const state=validateState(old);assert.deepEqual(state.favorites,{});assert.deepEqual(state.audioBookmarks,{});assert.equal(state.settings.audioRate,1);
  state.favorites.grammar=true;state.settings.audioRate=1.75;state.settings.audioAutoNext=true;
  state.audioBookmarks.track=[{id:'moment',time:65,label:'A useful point <test>',createdAt:'2026-10-22T10:00:00Z'}];
  assert.deepEqual(validateState(JSON.parse(JSON.stringify(state))),state);
});

test('malformed shelf and listening backups cannot replace valid study data',()=>{
  for(const favorites of [{book:'yes'},JSON.parse('{"__proto__":true}')])assert.throws(()=>validateState({...blankState(),favorites}));
  const mark={id:'moment',time:65,label:'note',createdAt:'2026-10-22T10:00:00Z'};
  for(const bad of [{...mark,time:-1},{...mark,time:Infinity},{...mark,label:'x'.repeat(241)},{...mark,createdAt:'bad'}])assert.throws(()=>validateState({...blankState(),audioBookmarks:{track:[bad]}}));
  assert.throws(()=>validateState({...blankState(),audioBookmarks:{a:[mark],b:[mark]}}));
});

test('shelves combine Arabic search, topic, favorites and actual downloaded files',()=>{
  const state=blankState();state.favorites.grammar=true;state.pdfProgress.usul={page:5,at:'2026-10-22T10:00:00Z'};
  assert.deepEqual(selectBooks(books,state,{query:'الاجرومية',filter:'favorites',category:'Arabic'}).map(b=>b.id),['grammar']);
  assert.deepEqual(selectBooks(books,state,{filter:'reading'}).map(b=>b.id),['usul']);
  assert.deepEqual(selectBooks(books,state,{filter:'audio'}).map(b=>b.id),['grammar']);
  assert.deepEqual(selectBooks(books,state,{filter:'downloaded',offline:new Map([['usul',{book:true}]])}).map(b=>b.id),['usul']);
  assert.deepEqual(selectBooks(books,state,{filter:'favorites',category:'Usul'}),[]);
  assert.deepEqual(books.map(b=>b.id),['grammar','usul']);
});

test('sorts use last opening time, title, author and page count',()=>{
  const state=blankState();state.pdfProgress.grammar={page:1,at:'2026-10-22T10:00:00Z'};
  assert.equal(selectBooks(books,state)[0].id,'grammar');
  for(const sort of ['title','author','pages'])assert.equal(selectBooks(books,state,{sort})[0].id,'usul');
});

test('offline uploads include cover and text snapshots; removal retains other books and audio',async()=>{
  const book={...books[0],document:{},pages:2},files=new Map([['/a.mp3',new Response('audio')],['/b.pdf',new Response('other book')]]),originalFetch=globalThis.fetch,requests=[];
  globalThis.caches={open:async()=>({put:async(key,value)=>files.set(key,value),delete:async key=>files.delete(key)})};
  globalThis.fetch=async url=>{requests.push(url);return url.includes('/export')?Response.json({pages:[{page:1,text:'First page'},{page:2,text:'Second page'}]}):Response.json({id:book.id});};
  try{
    await saveBookOffline(book);
    assert.ok(files.has(book.file));assert.ok(files.has(book.cover));
    assert.equal((await files.get('/api/documents/grammar/pages/2').json()).text,'Second page');
    assert.equal(requests.length,4);
    await removeOffline(book);assert.deepEqual([...files.keys()],['/a.mp3','/b.pdf']);
  }finally{globalThis.fetch=originalFetch;delete globalThis.caches;}
});

test('partial responses and storage failures never claim a successful offline save',async()=>{
  const originalFetch=globalThis.fetch;let puts=0;
  globalThis.caches={open:async()=>({put:async()=>{puts++;throw Object.assign(Error('full'),{name:'QuotaExceededError'});}})};
  try{
    globalThis.fetch=async()=>new Response('partial',{status:206});
    await assert.rejects(saveOffline(['/a.pdf']),/incomplete/);assert.equal(puts,0);
    globalThis.fetch=async()=>new Response('whole');
    await assert.rejects(saveOffline(['/a.pdf']),{name:'QuotaExceededError'});assert.equal(puts,1);
  }finally{globalThis.fetch=originalFetch;delete globalThis.caches;}
});

test('an account change during an offline download cannot cache the previous account response',async()=>{
  const originalFetch=globalThis.fetch;let puts=0;
  globalThis.location={origin:'https://midad.test'};
  globalThis.caches={open:async()=>({put:async()=>puts++})};
  try{
    await setAccountScope('a'.repeat(32));
    globalThis.fetch=async()=>{await setAccountScope('b'.repeat(32));return new Response('private PDF');};
    await assert.rejects(saveOffline(['/api/documents/book/file']),/account changed/i);
    assert.equal(puts,0);
  }finally{await setAccountScope('guest');globalThis.fetch=originalFetch;delete globalThis.caches;delete globalThis.location;}
});
