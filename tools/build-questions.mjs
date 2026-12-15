import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {exercise,phrasePool,card} from '../reading-room/questions.js';
import {normalizeSearch as norm} from '../reading-room/search-text.js';
const room=new URL('../reading-room/',import.meta.url);
const load=name=>JSON.parse(readFileSync(new URL(name+'.json',room),'utf8'));
const openings=load('../prototype/opening-questions');
mkdirSync(new URL('questions/',room),{recursive:true});
const finalVerse=[
  ['بأي وصف ختم ابن مالك الشطر الأول؟','البررة','الخيرة','المنتخبين','الغر'],
  ['من الذين وصفهم الشاعر بالمنتخبين؟','وصحبه','وآله','وأهله','وولده'],
  ['ما آخر كلمة في هذا البيت؟','الخيرة','البررة','الكرام','الغر'],
  ['أي لفظ جاء بين «الغر» و«البررة»؟','الكرام','المنتخبين','الخيرة','وصحبه']
];
let total=0,attributions=0;
function attribution({page,text},seed){
  const names=['البخاري','مسلم','الترمذي','أبو داود','النسائي','ابن ماجه','أحمد','ابن حبان','البيهقي','مالك','الدارقطني','الحاكم'];
  const re=new RegExp('(?:رواه|أخرجه) ('+names.join('|')+')(?=[ .،,؛:)»]|$)','gu');
  for(const match of text.matchAll(re)){
    const before=text.slice(0,match.index).trim().split(' ').slice(-12).join(' ');
    if(before.length<40||/[0-9|#]/.test(before)||names.some(n=>before.includes(n)))continue;
    const start=text.lastIndexOf(before,match.index),end=match.index+match[0].length;
    const quote=text.slice(start,end);
    const alternatives=names.slice(seed%names.length).concat(names.slice(0,seed%names.length));
    const choices=[match[1],...alternatives.filter(n=>!quote.includes(n)&&!text.slice(end,end+50).includes(n)).slice(0,3)];
    if(choices.length<4)continue;
    attributions++;
    return card(page,'attribution','ما أول اسم ذكره المصنف في تخريج هذا المقطع بعد لفظ «'+match[0].split(' ')[0]+'»؟',before,quote,choices,seed);
  }
}

for(const {id,pages} of load('collection')){
  const data=load(id),pool=phrasePool(data);
  assert.equal(data.length,pages);
  const bank=data.map(p=>{
    const seed=p.page*6143;
    const cards=[];
    function manual([prompt,...choices]){
      const pos=p.text.indexOf(choices[0]);
      assert.ok(pos>=0,id+' missing '+choices[0]);
      const start=p.text.lastIndexOf(' ',Math.max(0,pos-80))+1;
      const end=p.text.indexOf(' ',pos+choices[0].length+65);
      return card(p.page,'reading',prompt,'',p.text.slice(start,end<0?undefined:end),choices,seed+cards.length*2017);
    }
    if(id==='alfiyya'&&p.page===25){
      for(const row of finalVerse)cards.push(manual(row));
    }else{
      if(p.page===1)cards.push(manual(openings[id]));
      else {
        const source=attribution(p,seed);
        if(source)cards.push(source);
      }
      for(const kind of ['gap','after','before','recall']){
        if(cards.length===4)break;
        const c=exercise(p,pool,kind,seed+cards.length*2017,[],cards);
        if(c&&!cards.some(x=>x.choices[x.answer]===c.choices[c.answer]))cards.push(c);
      }
    }
    assert.equal(cards.length,4,id+' page '+p.page);
    for(const c of cards){
      assert.ok(p.text.includes(c.quote)&&c.quote.includes(c.choices[c.answer]));
      assert.equal(new Set(c.choices.map(norm)).size,4);
      assert.ok(!c.context.includes(c.choices[c.answer]));
    }
    total+=cards.length;
    return cards;
  });
  writeFileSync(new URL('questions/'+id+'.json',room),JSON.stringify(bank));
}
console.log(total,'page questions checked, including',attributions,'attribution questions');
