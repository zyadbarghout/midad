import test from 'node:test';
import assert from 'node:assert/strict';
import {BOOKS,LESSONS,getLesson} from '../www/content.js';
import {dayDifference,shiftDay,updateReviewPlan,computeStreak,escapeHTML} from '../www/state.js';
test('the catalogue uses unique book and lesson IDs',()=>{
  assert.equal(new Set(BOOKS.map(b=>b.id)).size,BOOKS.length);
  assert.equal(new Set(LESSONS.map(l=>l.id)).size,LESSONS.length);
  for(const l of LESSONS){assert(BOOKS.some(b=>b.id===l.bookId));assert(l.source.startsWith('https://'));assert(l.arabic.length>10);}
});
test('all quiz items cite a real available passage, have unique IDs and valid answers',()=>{
  const all=LESSONS.flatMap(l=>l.questions);
  assert.equal(new Set(all.map(q=>q.id)).size,all.length);
  for(const lesson of LESSONS){assert(getLesson(lesson.id));for(const q of lesson.questions){assert.equal(q.choices.length,4);assert(Number.isInteger(q.answer)&&q.answer>=0&&q.answer<4);assert(q.explanation.length>10);}}
});
test('date shifting handles leap years and daylight savings dates',()=>{
  assert.equal(shiftDay('2028-02-28',1),'2028-02-29');
  assert.equal(shiftDay('2026-03-28',2),'2026-03-30');
  assert.equal(dayDifference('2026-10-12','2026-10-13'),1);
});
test('reading streak tolerates a missing reading day today',()=>{
  assert.equal(computeStreak({a:{date:'2026-10-11'},b:{date:'2026-10-12'}},'2026-10-13'),2);
});
test('review schedule advances after correct recall and resets after mistakes',()=>{
  let plan=updateReviewPlan({},'q',true,'2026-10-13');
  assert.equal(plan.q.level,1);
  assert.equal(plan.q.due,'2026-10-15');
  plan=updateReviewPlan(plan,'q',false,'2026-10-15');
  assert.equal(plan.q.level,0);
  assert.equal(plan.q.due,'2026-10-16');
});
test('user-provided text is escaped before inserting into HTML',()=>{
  assert.equal(escapeHTML('<img src=x onerror="bad()">'),'&lt;img src=x onerror=&quot;bad()&quot;&gt;');
});

test('source scans are tied to cited edition metadata and immutable lesson ids',()=>{
  const scanned=LESSONS.filter(l=>l.scan);
  assert.ok(scanned.length>=1);
  for (const l of scanned){
    assert.ok(l.source.startsWith('https://'));
    assert.match(l.scan.image,/^https:\/\//);
    assert.match(l.scan.file,/^https:\/\//);
    assert.ok(l.scan.page>=1 && l.scan.page<=l.scan.pageCount);
    assert.ok(l.scan.credit?.length>25);
  }
  const grammar=LESSONS.find(l=>l.id==='ajurr-1');
  assert.equal(grammar.scan.page,10);
  assert.equal(grammar.scan.year,1866);
});

