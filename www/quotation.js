import {normalizeSearch} from './search-text.js';

export const normalizeAnswer=normalizeSearch;
const hash=text=>{let a=2166136261,b=5381;for(const c of text){a=Math.imul(a^c.codePointAt(0),16777619);b=Math.imul(b,33)^c.codePointAt(0);}return (a>>>0).toString(36)+(b>>>0).toString(36);};

// Exact quotation practice: no language model, invented facts, or theological grading.
export function generateQuestions(passages,{count=10,type='choice'}={}){
  const chunks=[],seen=new Set();
  for(const source of passages){
    const paragraphs=String(source.text||'').slice(0,50000).split(/\n\s*\n|[.!?؟؛]+(?:\s|$)/u);
    for(const paragraph of paragraphs){
      const words=paragraph.match(/\S+/gu)||[];
      for(let offset=0;offset<words.length;offset+=45){
        const quote=words.slice(offset,offset+45).join(' ');if(quote.split(' ').length<6||quote.includes('\ufffd'))continue;
        const key=normalizeAnswer(quote);if(seen.has(key))continue;seen.add(key);
        const tokens=[...quote.matchAll(/\S+/gu)];
        const useful=tokens.map((t,i)=>({i,weight:normalizeAnswer(t[0]).length})).filter(t=>t.i>1&&t.i<tokens.length-2&&t.weight>=3);
        if(!useful.length)continue;
        useful.sort((a,b)=>b.weight-a.weight||Math.abs(a.i-tokens.length*.55)-Math.abs(b.i-tokens.length*.55));
        const index=useful[0].i,start=tokens[index].index,end=tokens[index+1].index+tokens[index+1][0].length;
        const answer=quote.slice(start,end);if(answer.length>500)continue;
        chunks.push({source,quote,answer,front:'Complete the exact quotation:\n'+quote.slice(0,start)+'[…]'+quote.slice(end),tokens,index});
      }
    }
  }
  return chunks.slice(0,Math.max(1,Math.min(30,count))).map((item,number)=>{
    const {source,quote,front,answer,tokens,index}=item;
    const pool=[...chunks.filter(x=>x!==item).map(x=>x.answer),...tokens.flatMap((_,i)=>i!==index&&i+1<tokens.length?[tokens[i][0]+' '+tokens[i+1][0]]:[])];
    const used=new Set([normalizeAnswer(answer)]),alternatives=[];
    for(const value of pool){const normalized=normalizeAnswer(value);if(normalized.length<3||used.has(normalized)||value.length>500)continue;used.add(normalized);alternatives.push(value);if(alternatives.length===3)break;}
    const choices=[answer,...alternatives];
    // Stable rotation avoids always placing the correct answer first.
    const rotate=(parseInt(hash(front).slice(0,4),36)+number)%choices.length;
    choices.push(...choices.splice(0,rotate));
    const kind=type==='choice'&&choices.length>1?'choice':'recall';
    return {id:'generated-'+hash([source.pdfId||source.lessonId||'',source.page||'',front,answer,kind].join('|')),type:kind,front,back:answer,quote,title:source.title||'Passage practice',...(source.pdfId?{pdfId:source.pdfId,page:source.page||1}:{}),...(source.lessonId?{lessonId:source.lessonId}:{}),verified:source.verified===true,createdAt:new Date().toISOString(),...(kind==='choice'?{choices,answer:choices.indexOf(answer)}:{})};
  });
}

