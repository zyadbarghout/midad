import test from 'node:test';
import assert from 'node:assert/strict';
import {blankState,validateState} from '../www/state.js';
import {normalizedRect,highlightedText} from '../www/annotations.js';
import {speechEndpoint} from '../www/speech.js';

test('scan highlights normalize either drag direction and stay inside the page',()=>{
  assert.deepEqual(normalizedRect({x:.8,y:.7},{x:.2,y:.1}),{x:.2,y:.1,w:.6000000000000001,h:.6});
  assert.deepEqual(normalizedRect({x:-1,y:0},{x:3,y:2}),{x:0,y:0,w:1,h:1});
});
test('v2 data migrates and annotations plus linked notes round trip',()=>{
  const old=blankState();old.schemaVersion=2;delete old.highlights;delete old.settings.speechVoice;
  assert.equal(validateState(old).schemaVersion,3);assert.deepEqual(validateState(old).highlights,[]);
  const s=blankState();
  s.highlights=[{id:'h1',kind:'region',pdfId:'book',page:10,rect:{x:.1,y:.2,w:.5,h:.1},color:'yellow',createdAt:'2026-10-22T12:00:00Z'},{id:'h2',kind:'text',lessonId:'ajurr-1',start:0,end:6,quote:'الكلام',color:'rose',createdAt:'2026-10-22T12:00:00Z'}];
  s.notes=[{id:'n',text:'My reflection',lessonId:'ajurr-1',highlightId:'h2',createdAt:'2026-10-22T12:00:00Z'}];
  assert.deepEqual(validateState(JSON.parse(JSON.stringify(s))),s);
});
test('malformed highlight coordinates, IDs and text offsets cannot enter a backup',()=>{
  const s=blankState(),h={id:'h1',kind:'region',pdfId:'book',page:1,rect:{x:.8,y:0,w:.5,h:.1},color:'yellow',createdAt:'2026-10-22T12:00:00Z'};
  assert.throws(()=>validateState({...s,highlights:[h]}));
  assert.throws(()=>validateState({...s,highlights:[{...h,rect:{x:0,y:0,w:1,h:1},color:'" onerror=x'}]}));
  assert.throws(()=>validateState({...s,highlights:[{...h,kind:'text',lessonId:'lesson',start:4,end:1,quote:'abc'}]}));
});
test('text annotation markup preserves content, handles overlap and escapes HTML',()=>{
  const text='abc <tag> def',h={id:'h',kind:'text',start:4,end:9,quote:'<tag>',color:'yellow'};
  const html=highlightedText(text,[h]);assert.match(html,/&lt;tag&gt;<\/mark>/);assert.doesNotMatch(html,/<tag>/);
  assert.equal(highlightedText(text,[{...h,quote:'changed'}]),'abc &lt;tag&gt; def');
  assert.match(highlightedText('abcdef',[{...h,start:0,end:4,quote:'abcd'},{...h,id:'second',start:2,end:6,quote:'cdef'}]),/data-text-highlight="second"/);
});
test('speech service defaults to local VoiceTut and rejects unsafe URL schemes',()=>{
  assert.equal(speechEndpoint({}),'/api/speech');
  assert.equal(speechEndpoint({speechEndpoint:'   '}),'/api/speech');
  assert.equal(speechEndpoint({speechEndpoint:'https://speech.example.org/'}),'https://speech.example.org');
  assert.throws(()=>speechEndpoint({speechEndpoint:'javascript:bad()'}));
  assert.throws(()=>speechEndpoint({speechEndpoint:'http://public.example.org'}));
});
