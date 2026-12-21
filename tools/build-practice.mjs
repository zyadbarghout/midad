import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {normalizeSearch} from '../reading-room/search-text.js';
import {pageCards} from './page-practice.mjs';
import {chapters as hadith} from './chapter-hadith.mjs';
import {chapters as history} from './chapter-history.mjs';
import {chapters as texts} from './chapter-texts.mjs';

const room=new URL('../reading-room/',import.meta.url);
const read=name=>JSON.parse(readFileSync(new URL(name+'.json',room),'utf8'));
const check=process.argv.includes('--check');
const folder=new URL('practice/',room);
if(!check)mkdirSync(folder,{recursive:true});

// Review a spread of pages in addition to the questions written for the unit.
// Store references so corrections, comments and retries all use the same card.
function reviewIds(rows,questions,start,end){
  const pool=rows.slice(start-1,end).flat();
  const used=new Set(questions.map(q=>q.quote));
  const types=new Set();
  const ids=[];
  const general=new Set(['context','speech','recall','source','case','account']);
  const need=Math.max(0,5-questions.length);
  for(let i=0;i<need;i++){
    const target=start+Math.floor((i+.5)*(end-start+1)/need);
    function cost(c){
      return Math.abs(c.page-target)+Number(types.has(c.kind))*.9+Number(general.has(c.kind))*1.2+
        Number(c.page===start&&end>start)*.6+
        Number([...used].some(q=>q.includes(c.quote)||c.quote.includes(q)))*10;
    }
    const card=pool.reduce((a,b)=>cost(a)<=cost(b)?a:b);
    pool.splice(pool.indexOf(card),1);
    ids.push(card.id);used.add(card.quote);types.add(card.kind);
  }
  return ids;
}

let pageCount=0,unitCount=0,questionCount=0;
for(const {id,pages:count} of read('collection')){
  const source=read(id);
  assert.equal(source.length,count);
  const generate=['riyad','muwatta','adab','umdat-ahkam','bulugh','arbain','shamail'].includes(id)?hadith:
    ['ibn-hisham','prophets-kathir','quduri','umdat-fiqh','bidayat-mujtahid'].includes(id)?history:texts;
  const units=generate(id,source);
  assert.equal(units[0]?.start,1,id);
  const seen=new Set(read('comprehension/'+id).flat().map(c=>normalizeSearch(c.prompt)));
  const ids=new Set();
  function card(page,{kind='chapter',prompt,quote}){
    assert.ok(source[page-1]?.text.includes(quote)&&quote.trim(),id+' '+page+' '+quote);
    assert.ok(prompt.endsWith('؟')&&!seen.has(normalizeSearch(prompt)),id+' '+prompt);
    seen.add(normalizeSearch(prompt));
    // Keep progress independent of display order, and avoid attaching old
    // feedback to a different question after an editorial replacement.
    const key=createHash('sha256').update([id,page,kind,prompt].join('|')).digest('hex').slice(0,16);
    assert.ok(!ids.has(key),id+' '+prompt);
    ids.add(key);
    return {id:key,page,kind,prompt,quote};
  }
  const pages=source.map(p=>{
    const row=pageCards(id,p,seen).map(q=>card(p.page,q));
    assert.equal(new Set(row.map(c=>normalizeSearch(c.prompt))).size,4);
    pageCount+=row.length;
    return row;
  });
  const chapters=units.map(({title,start,questions:authored},i)=>{
    const end=(units[i+1]?.start??count+1)-1;
    assert.ok(title.trim()&&start<=end&&end<=count&&authored.length>=2,id+' '+title);
    const questions=authored.map(q=>{
      assert.ok(q.page>=start&&q.page<=end,id+' '+title+' '+q.page);
      return card(q.page,q);
    });
    unitCount++;questionCount+=questions.length;
    return {title,start,end,questions,review:reviewIds(pages,questions,start,end)};
  });
  const file=new URL(id+'.json',folder);
  // One line per row or chapter keeps editorial changes easy to inspect.
  const lines=items=>items.map(item=>JSON.stringify(item)).join(',\n');
  const json='{"status":"draft","pages":[\n'+lines(pages)+'\n],"chapters":[\n'+lines(chapters)+'\n]}\n';
  if(check)assert.ok(readFileSync(file,'utf8')===json,id+' practice bank is stale');
  else writeFileSync(file,json);
}
console.log({pageCount,unitCount,questionCount});
