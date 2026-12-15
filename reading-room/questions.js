import {normalizeSearch as norm} from './search-text.js';

const common=new Set(norm('صلى الله عليه وسلم رضي الله عنه عنها قال فقال حدثنا حدثني عن بن ابن أبي عبد رسول على أن إن من في إلى الذي ولم ولا ثم إذا كان هذا وقد').split(' '));
const terms=s=>[...s.matchAll(/\p{Script=Arabic}+/gu)].map(m=>({word:m[0],start:m.index,end:m.index+m[0].length,key:norm(m[0])}));
const distinct=t=>t.key.length>=4&&!common.has(t.key);

export function card(page,kind,prompt,context,quote,choices,seed){
  const correct=choices[0];
  const options=choices.slice();
  for(let i=options.length-1;i>0;i--){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const j=Math.floor(seed/4294967296*(i+1));
    [options[j],options[i]]=[options[i],options[j]];
  }
  return {page,kind,prompt,context,quote,choices:options,answer:options.indexOf(correct)};
}

function span(text,tokens,i,j){
  return text.slice(tokens[i].start,tokens[j-1].end);
}

// Choose uninterrupted answer phrases. Distractors must come from the same
// edition and must never occur in the visible prompt or supporting excerpt.
export function phrasePool(pages){
  const pool=[];
  for(const {text} of pages){
    const tokens=terms(text);
    for(let i=0;i+3<=tokens.length;i+=3){
      const phrase=span(text,tokens,i,i+3);
      if(phrase.length>=12&&/^[\p{Script=Arabic} ]+$/u.test(phrase)&&tokens.slice(i,i+3).some(distinct))
        pool.push({phrase,key:norm(phrase)});
    }
  }
  return pool;
}

const instructions={
  gap:'ما العبارة التي تُتمّ النص في موضع الفراغ؟',
  after:'ما العبارة التي تلي هذا المقطع مباشرة؟',
  before:'ما العبارة التي تسبق هذا المقطع مباشرة؟',
  recall:'أيّ عبارة من هذه العبارات وردت في الصفحة؟'
};

export function exercise({text,page},pool,kind,seed,focus=[],previous=[]){
  const tokens=terms(text), candidates=[];
  const left=kind==='before'?0:kind==='after'?11:6;
  const right=kind==='after'?0:kind==='before'?11:6;
  const normalized=kind==='recall'?' '+norm(text)+' ':'';
  for(let i=left;i+3+right<=tokens.length;i++){
    const answer=span(text,tokens,i,i+3);
    if(!/^[\p{Script=Arabic} ]+$/u.test(answer)||answer.length<9)continue;
    const start=i-left,end=i+3+right;
    const quote=span(text,tokens,start,end);
    const visible=focus.length&&tokens.slice(start,i).concat(tokens.slice(i+3,end));
    if(focus.length&&!focus.every(k=>visible.some(t=>t.key===k)))continue;
    if(previous.some(c=>c.choices[c.answer]===answer)||quote.split(answer).length!==2)continue;
    const clean=!/[|#*0-9\[\]]/.test(quote);
    const score=(clean?6:0)+tokens.slice(i,i+3).filter(distinct).length*2+
      (distinct(tokens[i+2])?1:0)+(tokens[i].key.length>=3?1:0);
    candidates.push({answer,quote,i,score});
  }
  if(!candidates.length)return;
  // Vary the coverage across the four quarters of a page.
  const target=({gap:.18,after:.4,before:.64,recall:.86})[kind]*tokens.length;
  const priority=c=>c.score-Math.abs(c.i-target)*16/tokens.length;
  candidates.sort((a,b)=>priority(b)-priority(a));
  for(const {answer,quote} of candidates.slice(0,32)){
    if(norm(quote).split(norm(answer)).length!==2)continue;
    const context=kind==='recall'?'':quote.replace(answer,kind==='gap'?'ــــــــــ':'').trim();
    const seen=new Set(), options=[answer],source=normalized||norm(quote);
    for(let j=0;j<pool.length&&options.length<4;j++){
      const {phrase,key}=pool[(seed+j)%pool.length];
      if(seen.has(key)||source.includes(key)||key.includes(norm(answer))||Math.abs(phrase.length-answer.length)>6)continue;
      options.push(phrase);seen.add(key);
    }
    if(options.length===4)return card(page,kind,instructions[kind],context,quote,options,seed);
  }
}

// BM25 on short, overlapping passages. Require all query terms in the actual
// visible question, so a page hit elsewhere cannot be presented as evidence.
export function topicQuestions(pages,query){
  const keys=[...new Set(norm(query).split(' ').filter(Boolean))];
  if(!keys.length||keys.length>6)return [];
  const windows=[],df=keys.map(()=>0);
  for(const {page,text} of pages){
    const t=terms(text);
    for(let i=0;i<t.length;i+=32){
      const group=t.slice(i,i+48);
      if(group.length<14)continue;
      const tf=keys.map((k,j)=>{
        const count=group.filter(w=>w.key===k).length;
        if(count)df[j]++;
        return count;
      });
      windows.push({page,text:span(text,t,i,i+group.length),tf,length:group.length});
      if(i+48>=t.length)break;
    }
  }
  const mean=windows.reduce((sum,w)=>sum+w.length,0)/windows.length;
  const score=w=>w.tf.reduce((sum,f,j)=>sum+Math.log(1+(windows.length-df[j]+.5)/(df[j]+.5))*f*2.2/(f+1.2*(.25+.75*w.length/mean)),0);
  const hits=windows.filter(w=>w.tf.every(Boolean)).sort((a,b)=>score(b)-score(a));
  if(!hits.length)return [];
  const pool=phrasePool(pages.slice(0,12)),result=[];
  for(const h of hits.slice(0,40)){
    for(const kind of ['gap','after','before']){
      const c=exercise(h,pool,kind,7919*h.page+result.length*101,keys);
      if(!c||result.some(r=>r.page===c.page&&r.quote.split(' ').filter(x=>c.quote.split(' ').includes(x)).length>=8))continue;
      result.push(c);break;
    }
    if(result.length===4)break;
  }
  return result;
}
