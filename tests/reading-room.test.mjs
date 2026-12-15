import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {topicQuestions} from '../reading-room/questions.js';
import {normalizeSearch} from '../reading-room/search-text.js';
import {createMidadServer} from '../tools/serve.mjs';

const file=name=>readFileSync(new URL('../reading-room/'+name,import.meta.url));
const json=name=>JSON.parse(file(name+'.json'));
const hash=name=>createHash('sha256').update(file(name)).digest('hex');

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