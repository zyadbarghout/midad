import test from 'node:test';
import assert from 'node:assert/strict';
import {blankState,validateState} from '../www/state.js';
import {scheduleCard,dueCards,mountReviewRoom} from '../www/review-room.js';
import {moveRect,resizeRect,highlightedText} from '../www/annotations.js';

const card=(id='card-1')=>({id,type:'recall',front:'What is the definition?',back:'The checked definition.',quote:'Source quotation.',pdfId:'doc-'+ 'a'.repeat(32),page:12,title:'A source book',verified:true,createdAt:'2026-10-22T09:00:00.000Z'});
test('Again is due in ten minutes while stronger recall receives longer intervals',()=>{
  const now=1000000000000;
  const again=scheduleCard(null,'again',now),hard=scheduleCard(null,'hard',now),good=scheduleCard(null,'good',now),easy=scheduleCard(null,'easy',now);
  assert.equal(again.dueAt,now+600000);assert.equal(again.lapses,1);
  assert.ok(hard.dueAt<good.dueAt&&good.dueAt<easy.dueAt);
  const next=scheduleCard(good,'good',now);assert.equal(next.intervalDays,5);assert.equal(next.repetitions,2);
  assert.throws(()=>scheduleCard(null,'unknown',now));
});
test('Due queue excludes unchecked cards and respects deck and exact due time',()=>{
  const state=blankState(),now=Date.now();state.studyCards=[card(),{...card('unchecked'),verified:false},{...card('other'),pdfId:'different-book'}];
  state.cardSchedule['card-1']=scheduleCard(null,'again',now);
  assert.deepEqual(dueCards(state,now).map(c=>c.id),['other']);
  assert.deepEqual(dueCards(state,now+600000,state.studyCards[0].pdfId).map(c=>c.id),['card-1']);
});

test('deleting a card keeps the current review position without skipping the following card',()=>{
  const originalConfirm=globalThis.confirm;globalThis.confirm=()=>true;
  try{
    for(const deleted of ['first','current']){
      const state=blankState();state.studyCards=['first','current','last'].map(id=>card(id));
      state.recallSession={ids:['first','current','last'],index:1,revealed:true,choice:1,ratings:[],mode:'review'};
      let click;const area={querySelector:()=>null,addEventListener(type,fn){if(type==='click')click=fn;}};
      const dispose=mountReviewRoom({area,getState:()=>state,update:fn=>{fn(state);return true;},render(){}});
      click({target:{closest:()=>({dataset:{cardDelete:deleted},hasAttribute:()=>false})}});
      assert.equal(state.recallSession.ids[state.recallSession.index],deleted==='first'?'current':'last');
      assert.equal(state.recallSession.revealed,deleted==='first');
      if(deleted==='current')assert.equal(state.recallSession.choice,null);
      dispose();
    }
  }finally{if(originalConfirm)globalThis.confirm=originalConfirm;else delete globalThis.confirm;}
});
test('Book-linked multiple-choice cards, schedules and revealed sessions survive backups',()=>{
  const state=blankState();state.studyCards=[{...card(),type:'choice',choices:['One','Two'],answer:1}];state.cardSchedule['card-1']=scheduleCard(null,'hard',0);
  state.recallSession={ids:['card-1'],index:0,revealed:true,choice:1,ratings:[]};
  state.quizSession={ids:['question-1'],mode:'practice',index:0,selected:2,answered:true,answers:[{id:'question-1',correct:false}],completed:false};
  const restored=validateState(JSON.parse(JSON.stringify(state)));assert.deepEqual(restored.studyCards,state.studyCards);assert.equal(restored.recallSession.revealed,true);assert.equal(restored.quizSession.answered,true);assert.equal(restored.cardSchedule['card-1'].dueAt,state.cardSchedule['card-1'].dueAt);
});
test('Invalid choices, rating schedules and annotation appearance are rejected before restore',()=>{
  for(const modify of [s=>{s.studyCards=[{...card(),type:'choice',choices:['One','Two'],answer:2}];},s=>{s.cardSchedule.bad={dueAt:-1,intervalDays:2,repetitions:0,lapses:0};},s=>{s.highlights=[{id:'h',kind:'text',lessonId:'lesson',start:0,end:4,quote:'text',color:'green',style:'script',createdAt:'2026-10-22T09:00:00Z'}];}]){const state=blankState();modify(state);assert.throws(()=>validateState(state));}
});
test('Underline, opacity and digital PDF selection geometry survive old-schema migration',()=>{
  const state=blankState();const h={id:'h',kind:'region',pdfId:'book',page:1,rect:{x:.1,y:.1,w:.5,h:.1},rects:[{x:.1,y:.1,w:.5,h:.1}],quote:'Actual selected words',color:'purple',style:'underline',opacity:.65,createdAt:'2026-10-22T09:00:00Z'};state.highlights=[h];assert.deepEqual(validateState(state).highlights[0],h);
  const html=highlightedText('<test>',[{id:'a',kind:'text',start:0,end:6,quote:'<test>',color:'green',style:'underline',opacity:.6}]);assert.ok(html.includes('&lt;test&gt;'));assert.ok(html.includes('annotation-underline'));
});
test('Dragging and resizing cannot push a scan annotation outside its page',()=>{
  const rect={x:.2,y:.3,w:.4,h:.2};assert.deepEqual(moveRect(rect,3,-3),{x:.6,y:0,w:.4,h:.2});assert.deepEqual(resizeRect(rect,3,3),{x:.2,y:.3,w:.8,h:.7});assert.ok(resizeRect(rect,-3,-3).w>0);
});
