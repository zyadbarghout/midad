import test from 'node:test';
import assert from 'node:assert/strict';
import {generateQuestions,normalizeAnswer} from '../www/quiz-builder.js';
import {blankState,validateState} from '../www/state.js';
import {LESSONS} from '../www/content.js';
import {cardsPage} from '../www/review-room.js';
import {passageMatches} from '../www/fulltext-search.js';

test('Arabic quotation questions reconstruct the exact source and preserve references',()=>{
  const sources=LESSONS.map(l=>({text:l.arabic,lessonId:l.id,title:l.title,verified:true}));
  const cards=generateQuestions(sources,{count:20});assert.ok(cards.length>=6);
  for(const card of cards){
    assert.equal(card.type,'choice');assert.equal(new Set(card.choices.map(normalizeAnswer)).size,card.choices.length);
    assert.equal(card.choices[card.answer],card.back);
    assert.equal(card.front.replace('Complete the exact quotation:\n','').replace('[…]',card.back),card.quote);
    assert.ok(sources.some(s=>s.lessonId===card.lessonId));assert.equal(card.verified,true);
  }
  assert.ok(cards.some(c=>c.answer!==0));
  const state=blankState();state.studyCards=cards;state.recallSession={ids:cards.map(c=>c.id),mode:'quiz',index:1,revealed:true,choice:0,ratings:[]};
  assert.equal(validateState(state).recallSession.mode,'quiz');
});
test('Drafts from scans stay unchecked; different books do not deduplicate each other',()=>{
  const text='Read the original passage carefully before testing your memory with a quotation question.';
  const first=generateQuestions([{text,pdfId:'first-book',page:4}]),second=generateQuestions([{text,pdfId:'second-book',page:4}]);
  assert.equal(first[0].verified,false);assert.notEqual(first[0].id,second[0].id);
  assert.equal(first[0].id,generateQuestions([{text,pdfId:'first-book',page:4}])[0].id);
  assert.deepEqual(generateQuestions([{text:'bad \ufffd text'}]),[]);assert.deepEqual(generateQuestions([{text:'too short'}]),[]);
});
test('Arabic search normalization folds diacritics, alef, ya and Persian variants',()=>{
  assert.equal(normalizeAnswer('الأَرْبَعُون النَّوَوِيَّة'),normalizeAnswer('الاربعون النووية'));
  assert.equal(normalizeAnswer('إلى کِتاب یحيى'),normalizeAnswer('الي كتاب يحيي'));
});
test('Offline passage matching mirrors whole-word, phrase and prefix searches',()=>{
  assert.equal(passageMatches('الأربعون النَّوَوِيَّة في طلب العلم','النووية الاربعون'),true);
  assert.equal(passageMatches('careful reading builds knowledge','knowledge reading','phrase'),false);
  assert.equal(passageMatches('careful reading builds knowledge','careful reading','phrase'),true);
  assert.equal(passageMatches('careful reading builds knowledge','know read','prefix'),true);
  assert.equal(passageMatches('careful reading builds knowledge','know read','all'),false);
});
test('Scored book quizzes show next, source evidence, result details and retry misses',()=>{
  const state=blankState(),cards=generateQuestions(LESSONS.map(l=>({text:l.arabic,lessonId:l.id})),{count:2});state.studyCards=cards;
  state.recallSession={ids:cards.map(c=>c.id),mode:'quiz',index:0,revealed:true,choice:cards[0].answer,ratings:[]};
  assert.ok(cardsPage(state).includes('data-quiz-next'));assert.ok(cardsPage(state).includes('Original quotation'));
  state.recallSession.index=cards.length;state.recallSession.ratings=[{id:cards[0].id,rating:'again',correct:false},{id:cards[1].id,rating:'good',correct:true}];
  const html=cardsPage(state);assert.ok(html.includes('1 / 2 correct'));assert.ok(html.includes('Retry missed questions now'));assert.ok(html.includes('#read/'));
});
