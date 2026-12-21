import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {stroke} from '../reading-room/annotations.js';
import {reversedOCR} from '../reading-room/leaf.js';
import {printPage} from '../reading-room/scans.js';
import {selection,source,selectedCards,questionSource} from '../reading-room/practice.js';
import {topicQuestions} from '../reading-room/questions.js';
import {normalizeSearch} from '../reading-room/search-text.js';
import {createMidadServer} from '../tools/serve.mjs';

const file=name=>readFileSync(new URL('../reading-room/'+name,import.meta.url));
const json=name=>JSON.parse(file(name+'.json'));
const hash=name=>createHash('sha256').update(file(name)).digest('hex');

test('PDF ranges select individual citations even when one lesson spans several scans',()=>{
  const b={id:'riyad',pages:278,scan:json('scans').riyad};
  const {pages,chapters}=json('practice/riyad'),answers=json('answers/riyad');
  for(const c of [...pages.flat(),...chapters.flatMap(u=>u.questions)])c.scan=answers[c.id]?.[0];
  const choose=key=>selectedCards(pages,selection(b,key),chapters);
  assert.deepEqual(choose('pdf٢٧ – ۳۰').map(c=>c.scan),[27,27,27,28,28,28,28,29,30]);
  assert.deepEqual(choose('pdf27').map(c=>c.id),pages[0].slice(0,3).map(c=>c.id));
  assert.equal(questionSource(b,choose('pdf28')[0]).url,'#scan/riyad/28/0a3bfb52665c33c0');
  assert.equal(choose('pdf1').length,0);
  assert.equal(choose('2-5').length,16);
  assert.equal(questionSource(b,{page:2}).url,'./riyad.pdf#page=2');
  assert.equal(source(b,2,29).url,'#scan/riyad/29');
  assert.equal(source({id:'waraqat'},4).url,'./waraqat.pdf#page=4');
  for(const key of ['','2.3','0','-1','1-','22-3','279','pdf545','pdf1e3'])
    assert.equal(selection(b,key),null);
});

test('all answer overlays are bounded by their PDF page',()=>{
  for(const [id,scan] of Object.entries(json('scans'))){
    for(const [page,boxes] of Object.values(json('answers/'+id))){
      assert.ok(Number.isInteger(page)&&page>=1&&page<=scan.count);
      assert.ok(boxes.length);
      for(const [x,y,w,h] of boxes)assert.ok(x>=0&&y>=0&&w>0&&h>0&&x+w<=10000&&y+h<=10000);
    }
  }
});

test('all released editions, question choices and exact citations agree',()=>{
  let total=0;
  const report=json('../prototype/room-report');
  assert.equal(report.books.length,24);
  for(const book of json('collection')){
    const {id}=book;
    const record=report.books.find(b=>b.id===id);
    assert.equal(hash(id+'.pdf'),record.pdfSha256);
    assert.equal(hash(id+'.json'),record.textSha256);
    const pages=json(id),bank=json('questions/'+id);
    assert.equal(pages.length,book.pages);
    assert.equal(bank.length,pages.length);
    for(const [index,row] of bank.entries()){
      assert.equal(row.length,4);
      assert.equal(new Set(row.map(c=>c.prompt+c.context)).size,4);
      for(const c of row){
        assert.equal(c.page,index+1);
        assert.equal(c.choices.length,4);
        assert.equal(new Set(c.choices.map(normalizeSearch)).size,4);
        assert.ok(pages[index].text.includes(c.quote));
        assert.ok(c.quote.includes(c.choices[c.answer]));
        if(c.kind==='recall')for(const [i,s] of c.choices.entries())
          assert.equal(normalizeSearch(pages[index].text).includes(normalizeSearch(s)),i===c.answer);
        total++;
      }
    }
  }
  assert.equal(total,12940);
});

test('Qwen prompts have distinct wording and exact same-page evidence',()=>{
  let count=0;
  for(const book of json('collection')){
    const pages=json(book.id),bank=json('comprehension/'+book.id);
    assert.equal(bank.length,pages.length);
    for(const [i,row] of bank.entries()){
      assert.equal(row.length,3);
      assert.equal(new Set(row.map(c=>normalizeSearch(c.prompt))).size,3);
      for(const {prompt,quote} of row){
        assert.match(prompt,/^[^؟]+؟$/u);
        assert.ok(quote.length&&pages[i].text.includes(quote));
        count++;
      }
    }
  }
  assert.equal(count,9705);
});

test('additional drafts cover every page and form source-linked chapter rounds',()=>{
  let pageQuestions=0,units=0,chapterQuestions=0;
  for(const {id,pages:count} of json('collection')){
    const source=json(id),bank=json('practice/'+id);
    const seen=new Set(json('comprehension/'+id).flat().map(c=>normalizeSearch(c.prompt)));
    const ids=new Set(),pageCards=new Map();
    assert.equal(bank.status,'draft');
    assert.equal(bank.pages.length,count);
    function check(c){
      assert.match(c.id,/^[0-9a-f]{16}$/);
      assert.ok(!ids.has(c.id));ids.add(c.id);
      assert.match(c.prompt,/؟$/u);
      assert.ok(!seen.has(normalizeSearch(c.prompt)),id+' '+c.prompt);
      seen.add(normalizeSearch(c.prompt));
      assert.ok(c.quote.trim()&&source[c.page-1].text.includes(c.quote),id+' '+c.page);
      if(!['chapter','reading','verse'].includes(c.kind)){
        const cue=c.prompt.match(/«([^»]+)»/u)?.[1];
        assert.ok(cue&&c.quote.includes(cue),c.prompt);
      }
    }
    for(const [i,row] of bank.pages.entries()){
      assert.equal(row.length,4);
      for(const c of row){
        assert.equal(c.page,i+1);
        check(c);pageCards.set(c.id,c);pageQuestions++;
      }
    }
    let start=1;
    for(const unit of bank.chapters){
      assert.ok(unit.title.trim());
      assert.equal(unit.start,start);
      assert.ok(unit.end>=start&&unit.end<=count);
      assert.ok(unit.questions.length>=2);
      for(const c of unit.questions){
        assert.equal(c.kind,'chapter');
        check(c);chapterQuestions++;
      }
      const round=unit.questions.concat(unit.review.map(key=>pageCards.get(key)));
      assert.equal(new Set(round.map(c=>c.id)).size,5);
      assert.equal(round.length,5);
      assert.ok(round.every(c=>c.page>=start&&c.page<=unit.end));
      start=unit.end+1;units++;
    }
    assert.equal(start,count+1);
  }
  assert.equal(pageQuestions,12940);
  assert.equal(units,363);
  assert.equal(chapterQuestions,733);
});

test('marker snaps in either direction and falls back to image ink',()=>{
  const words=[{text:'فإنما',rect:[.65,.31,.05,.02]},{text:'الأعمال',rect:[.55,.31,.08,.02]},
    {text:'بالنيات',rect:[.72,.35,.08,.02]}];
  const a=[.67,.32],b=[.75,.36];
  const mark=stroke(words,a,b,false);
  assert.equal(mark.text,'فإنما الأعمال بالنيات');
  assert.equal(mark.rects.length,2);
  assert.deepEqual(stroke(words,b,a,false),mark);
  assert.equal(stroke(words,a,a,false).text,'فإنما');
  assert.deepEqual(stroke([],a,[.58,.32],false).rects,[[.58,.311,.09,.018]]);
  assert.deepEqual(stroke(undefined,a,b,true).rects,[[.67,.32,.08,.04]]);
  assert.equal(stroke([],a,a,false),undefined);
});

test('scans have bounded references, pinned sources and separate pagination',()=>{
  const scans=json('scans');
  assert.equal(Object.keys(scans).length,24);
  for(const book of json('collection')){
    const s=scans[book.id];
    assert.match(s.sha256,/^[a-f0-9]{64}$/);
    assert.equal(new URL(s.url).origin,'https://archive.org');
    assert.equal(s.study.length,s.count);
    assert.equal(s.study[s.start-1],1);
    assert.ok(s.study.every(n=>Number.isInteger(n)&&n>=0&&n<=book.pages));
    const geometry=json('positions/'+book.id);
    assert.ok(geometry.length<=s.count);
    assert.ok(geometry[s.start-1].length>0,book.id);
  }
  assert.equal(printPage({scan:scans.muwatta},1),5);
  assert.equal(printPage({scan:scans.riyad},1),27);
  assert.equal(printPage({scan:scans.riyad},5000),null);
  assert.equal(reversedOCR(['باتك','هللا','لاق']),true);
  assert.equal(reversedOCR(['كتاب','الله','قال']),false);
});

test('topic exercises use only supplied pages and refuse absent evidence',()=>{
  const selected=json('riyad').slice(0,1);
  const items=topicQuestions(selected,'القُلُوب');
  assert.ok(items.length>0&&items.length<=4);
  for(const c of items){
    assert.equal(c.page,1);
    assert.ok(selected[0].text.includes(c.quote));
    assert.ok(c.context.includes('القلوب'));
    assert.ok(c.quote.includes(c.choices[c.answer]));
  }
  assert.deepEqual(topicQuestions(selected,'القُلُوب zzzz'),[]);
  assert.deepEqual(topicQuestions([], 'القُلُوب'),[]);
});

test('local reader serves the shipped PDF and restricts paths to public assets',async t=>{
  const server=createMidadServer();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port+'/reading-room/';
  assert.match(await (await fetch(base)).text(),/room\.js/);
  const page=await fetch(base+'riyad.pdf',{headers:{Range:'bytes=0-4'}});
  assert.equal(page.status,206);
  assert.equal(await page.text(),'%PDF-');
  assert.equal((await fetch(base+'..%2fpackage.json')).status,404);
});
