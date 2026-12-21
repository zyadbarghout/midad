import {normalizeSearch as norm} from '../reading-room/search-text.js';
import {editedCards} from './practice-edits.mjs';

// Locate a meaningful pivot in the actual edition. The question quotes a short
// cue on one side, while the evidence includes both sides of the pivot.
const rules=[
  ['speaker', /(?:قال|فقال|وقال|قالت) (?:ابن هشام|ابن إسحاق|ابن عباس|ابن عمر|أبو هريرة|أبو بكر|عائشة|مالك|أبو عيسى|أبو حنيفة|الشافعي|ابن شهاب|الجمهور|عمر بن الخطاب|الترمذي|البخاري)(?: رضي الله عنه[ما]*)?[:،] /gu,'إلى من نُسِب القول الذي يبدأ بـ«@» في هذه الصفحة؟','after',10],
  ['text', /(?:قال رسول الله|يقول رسول الله|فقال رسول الله|أن رسول الله|أن النبي|فقال النبي|عن النبي) صلى الله عليه وسلم(?: أنه قال| قال| يقول)?[:، ]+["«*@] */gu,'ما الفائدة التي تستخلصها من الحديث الذي فيه «@»، وبأيّ لفظ من الحديث تستدلّ عليها؟','after',8],
  ['analogy', /(?:مثل المؤمن|مثل المنافق|كمثل|فمثله|مثل الذي|مثل ما|إنما مثل|وهو بمنزلة) /gu,'ما وجه الشبه بين الطرفين في موضع «@»؟','right',9],
  ['restriction', /(?:فإنما|إنما|وإنما) /gu,'على أيّ شيء ينصبّ الحصر في قوله «@»؟','right',8],
  ['enumeration', /(?:على (?:ثلاثة|أربعة|خمسة) (?:أقسام|أوجه|أنواع|أضرب|أصناف|أقوال)|على ضربين|على وجهين|على قسمين|على نوعين) /gu,'كيف قسّم المصنّف ما يتحدث عنه في موضع «@»؟','left',9],
  ['explanation', /(?:وجه الدليل|ودليل ذلك|وحجة|والحجة|واحتج|فاحتج|وحجتهم|والدليل على ذلك) /gu,'بم استُدلّ في المسألة التي ورد فيها «@»؟','right',10],
  ['reason', /(?:و?سبب (?:اختلافهم|الخلاف|ذلك|اختلافهما)|والسبب في (?:ذلك|اختلافهم)|و?علة ذلك) /gu, 'ما التعليل الذي ساقه المؤلف بعد ذكر «@»؟', 'left',12],
  ['dispute', /(?:واختلفوا في|اختلف الفقهاء في|واختلف العلماء في|فقال قوم|فذهب قوم|وقال آخرون) /gu, 'في سياق «@»، ما وجه الخلاف، وما القول الذي تنقله الصفحة؟', 'right',9],
  ['agreement', /(?:واتفقوا على|وأجمعوا على|لا خلاف في|أجمع العلماء|واتفق العلماء) /gu, 'ما حدود الاتفاق المذكور في موضع «@»؟', 'right',10],
  ['law', /(?:ف?قال مالك|وقال (?:أبو حنيفة|الشافعي|مالك|الجمهور|أحمد)|وذهب (?:مالك|الجمهور|الشافعي))[:، ]+/gu, 'كيف تعرض الصفحة رأي صاحب القول في «@»؟', 'right',7],
  ['exception', /(?:إلا أن|إلا إذا|إلا من|إلا في|إلا ما|إلا لمن) /gu, 'ما الاستثناء الوارد بعد «@»، وكيف يقيّد المعنى؟', 'left',8],
  ['condition', /(?:فإذا|وإذا|إذا|فإن كان|وإن كان|فإن لم|وإن لم|ومن كان|من كان) /gu, 'ما الحالة المذكورة في «@»، وما الذي يرتبط بها في النص؟', 'right',7],
  ['reason', /(?:وذلك لأن|وذلك أن|وإنما ذلك|لأنه|لأنها|لأنهم|لأن|وذلك أنه|ولهذا|ولذلك) /gu, 'كيف يربط النص بين السبب والنتيجة في موضع «@»؟','left',7],
  ['definition', /(?:يعني|ومعناه|والمراد (?:به|هنا)|تفسيره|ومعنى ذلك|ومعناها)[:، ]+|أي: /gu, 'بم فسّر النص ما جاء في موضع «@»؟','left',8],
  ['gloss', /(?:قال ابن هشام|يقول ابن هشام|قال أبو عيسى|قال النووي|قال المصنف|قال المؤلف)[:، ]+/gu, 'ما الذي أضافه التعليق الذي يبدأ بعبارة «@»؟','right',7],
  ['variant', /(?:وفي رواية|وفي لفظ|وفي حديث|وفي روايته|وفي رواية أخرى|وفي لفظ آخر)[:، ]+/gu, 'ما مضمون الرواية التي أوردها المصنّف عقب «@»؟','left',9],
  ['source', /(?:رواه|وأخرجه|أخرجه|خرجه) (?:البخاري|مسلم|أبو داود|الترمذي|النسائي|أحمد|ابن ماجه|مالك|البيهقي|الحاكم|ابن حبان|الدارقطني|الطبراني|الشافعي|البزار|أبو يعلى)/gu, 'إلى من عُزي المقطع الذي ينتهي بعبارة «@»؟','left',7],
  ['sequence', /(?:فلما|ولما|فبينا|فبينما|وبينما|ثم لما|حتى إذا) /gu, 'كيف يتتابع ما يرويه النص بعد «@»؟','right',8],
  ['response', /(?:فقال له|فقالت له|فقال لي|فقلت له|فقلت لها|فقالوا له|قالوا له|فقال لهم|فقال لها)[:، ]+/gu, 'ماذا قال المتحدّث لمخاطبه بعد «@»؟','left',7],
  ['prayer', /(?:اللهم|ربنا آتنا|ربنا اغفر|رب اغفر|أعوذ بالله|أعوذ بك) /gu, 'بم توجّه الداعي إلى الله في المقطع الذي فيه «@»؟','right',9],
  ['report', /(?:نهى (?:النبي|رسول الله)|أمر (?:النبي|رسول الله)|لا يجوز|ويجوز|ولا يحل|ولا ينبغي|ويستحب|ولا يصح|ولا تجوز|ولا يجوز|ومن السنة) /gu, 'كيف تصوغ الحكم أو التوجيه الوارد في موضع «@» مع مراعاة سياقه؟','right',7],
  ['witness', /(?:قال الله تعالى|وقوله تعالى|وقال تعالى|قوله عز وجل|قال تعالى|لقوله تعالى|وقال الله عز وجل)[:، ]+/gu, 'بأيّ نصّ قرآني استشهد المصنّف بعد «@»؟','left',7],
  ['contrast', /(?:وأما|فأما|بخلاف|على خلاف|ولكنه|ولكنها|وأما إذا) /gu, 'ما المعنى الذي ينتقل إليه النص بعد «@»، وكيف يتصل بما قبله؟','left',5],
  ['transmission', /(?:أخبرنا|حدثنا|حدثني|أخبرني) /gu, 'بمن يبدأ إسناد الخبر الذي فيه «@» في هذه الصفحة؟','chain',5],
  ['speech', /(?:فقال|فقالت|فقلت|وقالوا|فقالوا|قالت|يقول|قال)[:، ]+/gu, 'ما مضمون الكلام المنقول في موضع «@»؟','speech',4]
];
const ends=/[.؟!|*@#«»"{}]/u;
const stop=/^[وف]?(?:من|في|و|على|إلى|أن|عن|إلا|ما|قال|بن|ابن|أبو|أبي|عبد|صلى|عليه|لم|لا|ثم|حتى|بين|إن|أو|هذا|إذا|قد|هو|هي|الذي|التي|لما|غير|ليس|لمّا|كانوا|رغم|بعض|أي|حين|مثل|دون|حيث|كان|يوم|متفق|بعد|عند|أيها|قالوا)$/u;
const negative=/^[وف]?(?:لا|لم|ليس|لن|غير|دون|إلا|ما|بغير|ليست)$/u;
const trivial=new Set(norm('صلى الله عليه وسلم رضي الله عنه عنها تعالى عز وجل قال فقال قالت حدثنا أخبرنا حدثني يقول رسول النبي كان عن بن ابن أبي عبد أن إن من في وما على الذي هذا هذه ذلك إلى ولا لهم').split(' '));
const history=new Set(['ibn-hisham','prophets-kathir']);
const law=new Set(['quduri','umdat-fiqh','bidayat-mujtahid','adab-fatwa']);
const technical=new Set(['nukhba','waraqat','usul-tafsir','alfiyya']);

function sampling(id){
  if(history.has(id))return [
    ['account','ما التفصيل الذي تحفظه من خبر «@»، وما اللفظ الذي يدل عليه؟'],
    ['context','في أيّ سياق وردت عبارة «@» في هذه الصفحة؟'],
    ['evidence','كيف تروي بأسلوبك ما ورد في المقطع الذي فيه «@»؟']];
  if(law.has(id))return [
    ['case','ما صورة المسألة التي ورد فيها «@»؟'],
    ['evidence','كيف تلخّص ما يقرّره النص في موضع «@» مع ذكر شاهد منه؟'],
    ['context','في أيّ سياق فقهي وردت عبارة «@»؟']];
  if(technical.has(id))return [
    ['concept','كيف تشرح بأسلوبك المقطع الذي ورد فيه «@»؟'],
    ['evidence','ما الفكرة التي يوضحها موضع «@»، وأيّ لفظ فيه يدل عليها؟'],
    ['context','بأيّ مسألة يتصل قول المصنّف «@»؟']];
  return [
    ['benefit','ما فائدة تستنبطها من المقطع الذي فيه «@»، وما شاهدها؟'],
    ['context','في أيّ سياق جاءت عبارة «@» في الصفحة؟'],
    ['evidence','كيف تلخّص معنى المقطع الذي ورد فيه «@» مستشهدًا بلفظ منه؟']];
}

function candidates(id,text,page){
  const words=[...text.matchAll(/\p{Script=Arabic}[\p{Script=Arabic}\p{M}]*/gu)]
    .map(m=>({s:m.index,e:m.index+m[0].length,w:m[0],key:norm(m[0])}));
  const n=words.length,result=[];
  const span=(i,j)=>text.slice(words[i].s,words[j-1].e);
  const gap=i=>i<=0||i>=n?'':text.slice(words[i-1].e,words[i].s);
  const boundary=i=>ends.test(gap(i))||/\d/u.test(gap(i));
  // Avoid running into the next numbered report when widening evidence.
  const breaks=new Set();
  for(let i=1;i<n;i++){
    if(/\d+\s*-\s*$/.test(gap(i))||(/\d+\s*$/.test(gap(i))&&/^(?:حدثنا|أخبرنا|حدثني|باب)$/.test(words[i].w))||
      (id==='arbain'&&words[i].w==='الحديث'&&words[i+1]?.w.startsWith('ال')))breaks.add(i);
  }
  function offer(kind,template,lo,hi,pivot,weight){
    if(lo<0||hi>n||hi-lo<3)return;
    // Never strip a preceding negation from a quoted cue.
    if(lo>0&&negative.test(words[lo-1].w)&&!boundary(lo))return;
    const cue=span(lo,hi);
    if(cue.length<14||cue.length>83||/[^\p{Script=Arabic}\p{M} ،,؛:]/u.test(cue))return;
    const terms=words.slice(lo,hi).filter(t=>t.key.length>=3&&!trivial.has(t.key));
    if(terms.length<2||stop.test(words[hi-1].w))return;
    const density=terms.length/(hi-lo);
    if(/(?:بسم الله الرحمن|حدثنا|أخبرنا|حدثني|أخبرني|عن أبي |عن ابن |الشيخ|العلامة|الحافظ أبو|صلى الله$|صلى الله عليه$| بن |(?:فقد|كأنما|ممن|وكذلك|إذ|وإذا|كما|منذ|إنما|فإن|وإن|وقد|ثم|أنها|كان|والذي|فقال|بينما|وبعضهم|فلم|عند|مع|بعد|قبل|عليه الصلاة|فقالوا|فقالت)$)/u.test(cue))return;
    const score=weight+density+(boundary(lo)?1:0)+(boundary(hi)?1:0)+
      (/[،,؛]/u.test(gap(hi))?1:0)-(/[،,؛]/u.test(cue)?0.7:0);
    // Keep enough of the clause on either side to check the answer.
    let a=Math.max(0,Math.min(pivot-12,lo-5)),b=Math.min(n,Math.max(pivot+24,hi+9));
    while(a>0&&lo-a<26&&!boundary(a))a--;
    while(b<n&&b-pivot<44&&!boundary(b))b++;
    for(let i=pivot;i>a;i--)if(breaks.has(i)){a=i;break;}
    for(let i=pivot+1;i<b;i++)if(breaks.has(i)){b=i;break;}
    if(a>lo||b<hi||b-a<9)return;
    if(a>0&&negative.test(words[a-1].w)&&!boundary(a))a--;
    if(['reply','reason','exception','witness','variant','sequence','response','definition','contrast','recall'].includes(kind)&&b-hi<4)return;
    const quote=span(a,b);
    result.push({kind,prompt:template.replace('@',cue),quote,score,at:words[pivot].s/text.length,cue});
  }
  for(const [kind,re,template,side,weight] of rules){
    for(const match of text.matchAll(re)){
      if(match.index&&/[\p{L}\p{M}]/u.test(text[match.index-1]))continue;
      const i=words.findIndex(w=>w.s===match.index);
      if(i<0||i+8>=n)continue;
      if(side==='after'){
        const j=words.findIndex(w=>w.s>=match.index+match[0].length);
        if(j>0)for(let l=5;l<=10;l++)offer(kind,template,j,j+l,i,weight);
      }else if(side==='chain'){
        // Keep the chain in the evidence. Use the start of the report as cue.
        const j=words.findIndex((w,k)=>k>=i+3&&k<i+23&&/[*@«]/u.test(gap(k)));
        if(j<0||!/\d/u.test(gap(i))||/(حدثنا|أخبرنا|حدثني)/u.test(span(i+1,j)))continue;
        for(let l=5;l<=10;l++)offer(kind,template,j,j+l,i,weight);
      }else if(side==='left'){
        if(/[|*@#]/u.test(gap(i)))continue;
        for(let l=4;l<=10;l++)offer(kind,template,i-l,i,i,weight);
      }else{
        const start=side==='speech'?i+1:i;
        if(side==='speech'&&/^(?:حدثنا|حدثني|أخبرنا|عن|ابن|أبو|رسول|النبي)$/u.test(words[start].w))continue;
        for(let l=5;l<=10;l++)offer(kind,template,start,start+l,i,weight);
      }
    }
  }
  // A direct question followed by a response in the same report.
  for(const m of text.matchAll(/(?:[«"*:،] |[«"])([^؟.!|*@#\d]{12,80})؟[»" ]* *(?:ف?قال|قلت|فأجاب)/gu)){
    const end=m.index+m[0].indexOf('؟'),i=words.findIndex(w=>w.e===end);
    const start=words.findIndex(w=>w.s>=m.index+m[0].indexOf(m[1]));
    if(start>=0&&i>=start+3&&i<n-6)offer('reply','بم أُجيب عن السؤال «@» في النص؟',start,i+1,i,13);
  }
  const styles=sampling(id);
  for(let i=0;i<n-6;i++){
    if(stop.test(words[i].w)&&!boundary(i))continue;
    const style=styles[(page+i)%styles.length];
    const l=6+(i+page)%4;
    offer(...style,i,i+l,i,1);
    if(i+12<n)offer('recall','كيف تتمّ العبارة التي تبدأ بـ«@» من لفظ الكتاب؟',i,i+l,i,0);
  }
  return result;
}

export function pageCards(id,{page,text},seen){
  if(id==='alfiyya'&&page===25)return [
    'ما الكلمة التي تدلّ على الاختيار في مدح الصحب؟',
    'ما الصفة التي تدلّ على البِرّ في الشطر الأول؟',
    'ما الحرف الذي عطف به الناظم الصحب على الآل؟',
    'كيف ترتّب الأوصاف الثلاثة بعد كلمة «وآله» كما نظمها ابن مالك؟'
  ].map(prompt=>({kind:'verse',prompt,quote:text}));
  const chosen=editedCards(id,{page,text}).map(c=>({...c,at:text.indexOf(c.quote)/text.length,cue:c.quote}));
  const pool=chosen.length===4?[]:candidates(id,text,page);
  while(chosen.length<4){
    let best,top=-Infinity;
    for(const c of pool){
      if(chosen.some(q=>q.quote===c.quote||q.cue.includes(c.cue)||c.cue.includes(q.cue)))continue;
      const distance=chosen.reduce((min,q)=>Math.min(min,Math.abs(c.at-q.at)),1);
      const score=c.score-Math.max(0,.23-distance)*48-(chosen.some(q=>q.kind===c.kind)?10:0);
      if(score>top&&!seen.has(norm(c.prompt))){top=score;best=c;}
    }
    if(!best)throw Error('Insufficient practice for '+id+' '+page);
    chosen.push(best);
  }
  return chosen.sort((a,b)=>a.at-b.at).map(({kind,prompt,quote})=>({kind,prompt,quote}));
}
