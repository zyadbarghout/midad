import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {blankState,validateState,recordReading,computeStreak,saveState,restoreState,loadState,studiedPdfPages} from '../www/state.js';
import {EDITIONS} from '../www/editions.js';
test('v1 data migrates without losing notes or first reading dates',()=>{
  const saved={reads:{'ajurr-1':{date:'2026-10-18'}},settings:{dark:true},notes:[{id:'old-note',text:'العلم',lessonId:'ajurr-1',createdAt:'2026-10-18T12:00:00Z'}]};
  const migrated=validateState(saved);assert.equal(migrated.notes[0].text,'العلم');assert.deepEqual(migrated.readingEvents,[{id:'ajurr-1',date:'2026-10-18'}]);assert.deepEqual(migrated.pdfProgress,{});assert.equal(migrated.settings.dark,true);
});
test('rereading on another day preserves the previous activity and extends streaks',()=>{
  const s=blankState();recordReading(s,'ajurr-1','2026-10-18');recordReading(s,'ajurr-1','2026-10-18');recordReading(s,'ajurr-1','2026-10-19');assert.equal(s.readingEvents.length,2);assert.equal(computeStreak(s.readingEvents,'2026-10-19'),2);
});
test('page notes, draft, bookmarks and audio position survive export / import',()=>{
  const s=blankState();s.notes.push({id:'note-1',text:'العلم <script>',pdfId:'ajurrumiyya-1866',page:10,createdAt:'2026-10-19T12:00:00Z',lessonId:''});s.drafts['pdf-ajurrumiyya-1866-11']='Draft';s.pdfProgress['ajurrumiyya-1866']={page:11,at:'2026-10-19T12:00:00Z'};s.pdfBookmarks['ajurrumiyya-1866']=[10];s.audioProgress['ajurr-a1']={time:65,at:'2026-10-19T12:00:00Z'};
  assert.deepEqual(validateState(JSON.parse(JSON.stringify({format:'midad-backup',state:s}))),s);
});
test('malformed and future backups are rejected before replacing any data',()=>{
  assert.throws(()=>validateState({hello:'world'}));assert.throws(()=>validateState({...blankState(),schemaVersion:99}));assert.throws(()=>validateState({...blankState(),notes:[{id:'x',text:'a'}]}));assert.throws(()=>validateState({...blankState(),pdfProgress:{book:{page:-1}}}));assert.throws(()=>validateState({...blankState(),audioProgress:{track:{time:10,at:{}}}}));
  assert.throws(()=>validateState({...blankState(),drafts:JSON.parse('{"__proto__":"bad"}')}));
});
test('backup history labels cannot inject markup into the UI',()=>{
  const s=blankState();s.quizHistory=[{mode:'daily',modeLabel:'<img src=x onerror=bad()>',completedAt:'2026-10-19T12:00:00Z',total:1,correct:1,answers:[{id:'q',correct:true}]}];assert.equal(validateState(s).quizHistory[0].modeLabel,'Today’s');
});
test('quota failure reports failure and does not overwrite the prior backup',()=>{
  let stored=JSON.stringify(blankState());globalThis.localStorage={getItem:()=>stored,setItem:()=>{throw Error('Quota exceeded');}};assert.equal(saveState({...blankState(),notes:[]}),false);assert.equal(restoreState(blankState()),false);assert.equal(JSON.parse(stored).schemaVersion,3);delete globalThis.localStorage;
});
test('corrupt stored data is retained for recovery and protected from overwrite',()=>{
  let stored='{broken';globalThis.localStorage={getItem:()=>stored,setItem:(_,value)=>{stored=value;}};assert.equal(loadState().notes.length,0);assert.equal(saveState(blankState()),false);assert.equal(stored,'{broken');assert.equal(restoreState(blankState()),true);delete globalThis.localStorage;
});
test('each published edition has a real bundled PDF and every audio asset exists',async()=>{
  assert.equal(EDITIONS.length,2);
  for(const b of EDITIONS){const data=await readFile(new URL('../www/'+b.file,import.meta.url));assert.equal(data.subarray(0,5).toString(),'%PDF-');assert.ok(data.length>100000);assert.match(b.source,/^https:/);for(const t of b.tracks){const audio=await readFile(new URL('../www/'+t.file,import.meta.url));assert.ok(audio.length>100000);}}
});

test('studied PDF pages count unique valid pages across reading days',()=>{
  const s=blankState();
  for(const [id,day] of [['book-page-3','2026-10-18'],['book-page-3','2026-10-19'],['book-page-1','2026-10-19'],['book-page-999','2026-10-19'],['other-page-2','2026-10-19']])recordReading(s,id,day);
  assert.deepEqual(studiedPdfPages(s,'book',38),[1,3]);
});

test('backup validation rejects impossible days and invalid versions and timestamps',()=>{
  for(const day of ['2026-02-30','2026-13-01'])assert.throws(()=>validateState({...blankState(),reads:{lesson:{date:day}}}));
  assert.throws(()=>validateState({...blankState(),schemaVersion:'future'}));
  const n={id:'note',text:'test',createdAt:'2026-10-19T12:00:00Z',updatedAt:{}};
  assert.throws(()=>validateState({...blankState(),notes:[n]}));
});

test('valid external storage recovery clears an old corruption warning',()=>{
  let stored='null';globalThis.localStorage={getItem:()=>stored,setItem:(_,value)=>{stored=value;}};
  loadState();assert.equal(saveState(blankState()),false);assert.equal(stored,'null');
  stored=JSON.stringify(blankState());loadState();assert.equal(saveState(blankState()),true);
  delete globalThis.localStorage;
});
