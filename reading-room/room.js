import {browse,icon,selection,selectedCards,source,questionSource,scoreKey,readMore} from './practice.js';
import {normalizeSearch} from './search-text.js';
import {topicQuestions} from './questions.js';
import {captureTurn} from './page-turn.js';
import {printedReader,printPage,answerIndex} from './scans.js';
import {renderLeaf,closeLeaf} from './leaf.js';

const $=id=>document.getElementById(id);
const room=$('room'),key='midad-reading-room-v1';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const colors=['#145747','#863d36','#293b59','#694533','#4e546e','#2c595e','#713445','#39442e'];
const sections={
  'الحديث':['riyad','muwatta','adab','umdat-ahkam','bulugh','arbain','shamail','nukhba'],
  'الفقه':['quduri','umdat-fiqh','bidayat-mujtahid','waraqat','adab-fatwa'],
  'القرآن':['tibyan','usul-tafsir','ahl-quran'],
  'السيرة والقصص':['ibn-hisham','prophets-kathir'],
  'علوم أخرى':['bustan','tahawiyya','alfiyya','akhlaq','bidaya-hidaya','munqidh']
};
let books=[],state={},token=0,filter='',query='',cache=null;
function warn(text){$('alert').hidden=false;$('alert').textContent=text;}
try{state=JSON.parse(localStorage.getItem(key))||{};}
catch{warn('تعذّر فتح سجل الدراسة. احفظ نسخة من ملاحظاتك قبل إغلاق النافذة.');}
function save(){
  try{localStorage.setItem(key,JSON.stringify(state));}
  catch{warn('تعذّر حفظ التغييرات على هذا الجهاز. صدّر الملاحظات قبل إغلاق الصفحة.');}
}
function record(b){return state[b.id]??={page:1,studied:[],notes:{}};}
function link(b,p=record(b).page){return '#study/'+b.id+'/'+p;}
function resume(b){
  const r=record(b);
  return !b.scan?link(b):'#scan/'+b.id+'/'+(r.lastView==='study'?printPage(b,r.page)||b.scan.start:r.print?.page||b.scan.start);
}
const button=(href,label)=>`<a class="btn" href="${href}">${label}</a>`;
const missing=b=>b.issues.includes('MISSING_PARTS')?'<p class="warn">يشير المصدر إلى نقص في مقدمة هذه النسخة وخاتمتها.</p>':'';
function seal(n){
  const ring=(r,k)=>Array.from({length:k},(_,i)=>`<path transform="rotate(${i*360/k})" d="M0 -${r} L${r*.19} -${r*.51} 0 -${r*.26} -${r*.19} -${r*.51}Z"/>`).join('');
  return `<svg aria-hidden="true" viewBox="-110 -110 220 220" fill="none" stroke="currentColor" stroke-width="${n?1:.45}"><circle r="104"/><circle r="99"/>${ring(99,16)}${ring(53,8)}<circle r="15"/><circle r="8"/>${n?'':ring(84,16)}</svg>`;
}
async function pages(b){
  if(cache?.id===b.id)return cache.data;
  const response=await fetch('./'+b.id+'.json');
  if(!response.ok)throw Error('تعذّر فتح الكتاب. أعد المحاولة عند توفر الاتصال.');
  const data=await response.json();
  if(data.length!==b.pages)throw Error('ملف الكتاب غير مكتمل.');
  cache={id:b.id,data};return data;
}
function library(){
  const last=books.find(b=>b.id===state.last);
  room.innerHTML=`<section class="hero">${seal(false)}<small>مكتبة الدراسة &nbsp; / &nbsp; ${books.length} كتابًا</small>
    <h1>مكتبة التراث العربي</h1><p>اختر كتابًا، ودوّن خواطرك، وراجع ما درست.</p>
    ${last?`<a href="${resume(last)}">تابع قراءة ${esc(last.title)}</a>`:''}</section>
    <div class="tools"><input type="search" id="search" value="${esc(query)}" placeholder="ابحث عن كتاب أو مؤلف" aria-label="ابحث عن كتاب أو مؤلف">
    <div class="filters">${['',...Object.keys(sections)].map(s=>`<button data-section="${s}">${s||'الكل'}</button>`).join('')}</div></div>
    <div id="titles" class="grid"></div>`;
  function draw(){
    for(const el of room.querySelectorAll('[data-section]'))el.setAttribute('aria-pressed',el.dataset.section===filter);
    $('titles').innerHTML=books.filter(b=>(!filter||sections[filter].includes(b.id))&&
      normalizeSearch([b.title,b.author,b.version,b.id].join(' ')).includes(normalizeSearch(query))).map(b=>{
      const num=record(b).studied.length;
      return `<a class="volume" href="${resume(b)}"><div class="cover" style="--hue:${colors[books.indexOf(b)%colors.length]}">${seal(true)}<b>${esc(b.title)}</b><span>${esc(b.author)}</span></div>
        <strong>${esc(b.title)}</strong><small>${b.pages} صفحة دراسية${num?' · درست '+num:''}${b.issues.includes('MISSING_PARTS')?' · نسخة ناقصة':''}</small></a>`;
    }).join('')||'<p>لا توجد نتائج مطابقة.</p>';
  }
  $('search').oninput=e=>{query=e.target.value;draw();};
  room.querySelectorAll('[data-section]').forEach(el=>el.onclick=()=>{filter=el.dataset.section;draw();});
  draw();
}
async function reader(b,p,t){
  const data=await pages(b);if(t!==token)return;
  const current=data[p-1],r=record(b);
  r.page=p;r.lastView='study';state.last=b.id;save();
  const prev=p>1?button(link(b,p-1),'السابقة'):'';
  const next=p<b.pages?button(link(b,p+1),'التالية'):'';
  room.innerHTML=`<div class="row"><div><a href="#library">المكتبة</a> / ${esc(b.author)}<h1>${esc(b.title)}</h1></div>
    <form class="pager" id="jump">${prev}<input type="number" aria-label="الصفحة" id="number" required min="1" max="${b.pages}" value="${p}"> من ${b.pages} <button>انتقل</button>${next}</form></div>
    ${missing(b)}
    <div class="reading"><article class="page">
    <div class="row bar"><div class="pager"><button id="smaller" aria-label="تصغير">−</button>
    <button id="fit">ملاءمة</button><button id="larger" aria-label="تكبير">+</button></div>
    <div class="pager"><button id="mode">النص المرن</button><a class="btn" target="_blank" rel="noopener" href="./${b.id}.pdf#page=${p}">فتح PDF ↗</a></div></div>
    <div id="paper"><div id="leaf" aria-label="صفحة ${p}"><span>جارٍ فتح طبعة الكتاب…</span></div></div>
    <p id="text" class="arabic" hidden>${esc(current.text)}</p>
    <div class="pager">${prev} ص ${p} ${next}<a class="btn quick primary" href="#quiz/${b.id}/${p}">اختبر نفسك</a></div></article>
    <aside><div class="panel study"><div class="row"><strong>طبعة الدراسة</strong><small id="progress"></small></div>
    <progress id="meter" aria-label="تقدّم الدراسة" max="${b.pages}"></progress>
    ${b.scan?button('#scan/'+b.id+'/'+(printPage(b,p)||r.print?.page||b.scan.start),'النسخة المصوّرة'):''}
    <button id="study"></button>
    <a class="btn primary" href="#quiz/${b.id}/${p}">أسئلة الفهم · ٣ أسئلة</a>
    ${button('#bank/'+b.id+'/'+p,'تدريب إضافي · ٤ أسئلة')}
    <small id="score"></small>
    ${button('#chapters/'+b.id+'/'+p,'تصفّح بنك الأسئلة')}
    ${button('#words/'+b.id+'/'+p,'اختيار من متعدد')}
    ${button('#topic/'+b.id,'أسئلة حسب الموضوع')}
    ${button('#practice/'+b.id,'مراجعة ما درست')}</div>
    <label>ملاحظاتي على الصفحة<textarea rows="5" id="note" dir="auto" placeholder="اكتب ملاحظة أو تصحيحًا…">${esc(r.notes[p]||'')}</textarea></label>
    <small>تُحفظ الملاحظات تلقائيًا في هذا المتصفح فقط. يمكنك تصديرها من الدفتر.</small>
    <label>بحث داخل الكتاب<input type="search" id="find" placeholder="ابحث في النص"></label><div id="matches"></div>
    <details><summary>النسخة والإحالات</summary><p dir="auto">${esc(b.edition)}</p><p>${esc(current.sourceRefs.join(' · ')||'لا توجد أرقام صفحات أصلية مسجلة.')}</p>
    <a dir="ltr" href="${esc(b.source)}">${esc(b.version)}</a><p dir="ltr">${esc(b.issues.join(', '))}</p></details>
    <small>النص قيد المراجعة. أرقام الصفحات تخص طبعة مِداد.</small></aside></div>`;
  $('jump').onsubmit=e=>{e.preventDefault();location.hash=link(b,Number($('number').value));};
  function show(){
    const marked=r.studied.includes(p);
    $('study').textContent=marked?'✓ تمّت الدراسة':'أنهيت دراسة الصفحة';
    $('study').setAttribute('aria-pressed',marked);
    $('progress').textContent='درست '+r.studied.length+' من '+b.pages;
    $('meter').value=r.studied.length;
    $('score').textContent=[
      r.understood?.[p]!==undefined?'الفهم · '+r.understood[p]+' من 3':'',
      r.bankScores?.[p]!==undefined?'التدريب الإضافي · '+r.bankScores[p]+' من 4':''
    ].filter(Boolean).join(' · ');
  }
  $('study').onclick=()=>{r.studied=r.studied.includes(p)?r.studied.filter(x=>x!==p):[...r.studied,p];save();show();};
  let reflow=Boolean(state.reflow);
  function scale(){
    $('text').style.setProperty('--size',(state.size||24)+'px');
    $('leaf').style.width=(state.zoom||100)+'%';
    $('fit').textContent=(reflow?(state.size||24)+' px':(state.zoom||100)+'٪');
    $('fit').title='العودة إلى الحجم الأصلي';
  }
  function display(){
    $('mode').textContent=reflow?'طبعة الكتاب':'النص المرن';
    $('paper').hidden=reflow;$('text').hidden=!reflow;
    scale();
    if(reflow)closeLeaf(b.id);
    else renderLeaf(b.id,p,$('leaf'),()=>{
      if(t!==token)return;
      reflow=true;display();
      warn('تعذّر عرض طبعة الكتاب هنا. يمكنك قراءة النص المرن أو فتح ملف PDF.');
    });
  }
  $('mode').onclick=()=>{state.reflow=reflow=!reflow;save();display();};
  for(const [id,d] of [['larger',1],['smaller',-1],['fit',0]])$(id).onclick=()=>{
    if(reflow)state.size=d?Math.min(48,Math.max(18,(state.size||24)+2*d)):24;
    else state.zoom=d?Math.min(250,Math.max(75,(state.zoom||100)+25*d)):100;
    save();scale();
  };
  display();
  document.onkeydown=e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.target.matches('input,textarea,select'))return;
    if(e.key==='ArrowLeft'&&p<b.pages)location.hash=link(b,p+1);
    if(e.key==='ArrowRight'&&p>1)location.hash=link(b,p-1);
  };
  $('note').oninput=e=>{if(e.target.value.trim())r.notes[p]=e.target.value;else delete r.notes[p];save();};
  let index;
  $('find').oninput=e=>{
    const term=normalizeSearch(e.target.value);
    if(!term){$('matches').textContent='';return;}
    index??=data.map(s=>normalizeSearch(s.text));
    const hits=[];
    index.forEach((value,i)=>{
      const start=value.indexOf(term);
      if(start>=0)hits.push(`<a href="${link(b,i+1)}">ص ${i+1} · …${esc(value.slice(Math.max(start-20,0),start+term.length+30))}…</a>`);
    });
    $('matches').innerHTML=hits.join('')||'لم يُعثر على النص.';
  };
  show();
}
function notes(){
  const rows=books.flatMap(b=>Object.entries(record(b).notes).map(([p,note])=>({title:b.title,page:p,note,url:new URL(link(b,p),location.href).href})));
  for(const b of books){
    for(const c of Object.values(record(b).comments||{})){
      const path=c.chapter?'#chapter/'+b.id+'/'+c.chapter:(c.bank?'#bank/':'#quiz/')+b.id+'/'+c.page;
      rows.push({title:b.title+' · سؤال فهم',page:c.page,note:c.prompt+'\n'+c.note,url:new URL(path,location.href).href});
    }
    const file=record(b).print;
    if(!file)continue;
    for(const n of new Set([...Object.keys(file.notes),...Object.keys(file.marks),...Object.keys(file.pins||{})])){
      const note=[file.notes[n],...(file.pins?.[n]||[]).map(item=>item.text),...(file.marks[n]||[]).map(m=>m.text?'«'+m.text+'»':'تظليل منطقة')].filter(Boolean).join('\n');
      if(note)rows.push({title:b.title+' · النسخة المصورة',page:n,note,url:new URL('#scan/'+b.id+'/'+n,location.href).href});
    }
  }
  room.innerHTML=`<div class="row"><h1>دفتر الملاحظات</h1><button id="export" ${rows.length?'':'disabled'}>تصدير الملاحظات</button></div>
    <p>تبقى الملاحظات في هذا المتصفح. يمكنك إرسال الملف الذي تصدّره إلى صاحب المشروع للمراجعة.</p>
    ${rows.map(r=>`<article class="panel"><a href="${esc(r.url)}">${esc(r.title)} · ص ${r.page}</a><p dir="auto" style="white-space:pre-wrap">${esc(r.note)}</p></article>`).join('')||'<p class="panel">لا توجد ملاحظات بعد. افتح كتابًا واكتب ملاحظتك بجانب الصفحة.</p>'}`;
  $('export').onclick=()=>{
    const file=new Blob([rows.map(r=>[r.title+' · ص '+r.page,r.url,r.note].join('\n')).join('\n\n')],{type:'text/plain;charset=utf-8'});
    const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download='midad-notes.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  };
}
async function topic(b,t){
  const data=await pages(b);if(t!==token)return;
  const r=record(b);
  room.innerHTML=`<section class="panel"><div class="row"><h2>أسئلة حسب الموضوع</h2>${button(resume(b),'العودة للكتاب')}</div>
    <p>${esc(b.title)} · اكتب كلمة أو عبارة قصيرة بلفظ الكتاب. نبحث في المقاطع ثم نبني حتى أربعة تمارين من سياق العبارة، داخل المتصفح.</p>
    <form id="retrieve"><label>الموضوع <input required maxlength="80" id="term" placeholder="مثال: الصلاة"></label>
    <select id="scope" aria-label="نطاق البحث"><option value="all">الكتاب كله</option><option value="studied" ${r.studied.length?'':'disabled'}>ما درست فقط (${r.studied.length})</option></select>
    <button class="primary">ابدأ المراجعة</button></form><p id="message" role="status"></p></section>`;
  $('retrieve').onsubmit=async e=>{
    e.preventDefault();
    const selected=new Set(r.studied),term=$('term').value;
    const source=$('scope').value==='all'?data:data.filter(x=>selected.has(x.page));
    $('message').textContent='جارٍ البحث في المقاطع…';
    await new Promise(resolve=>setTimeout(resolve,30));
    if(t!==token)return;
    const items=topicQuestions(source,term);
    if(items.length)run(b,items,'مراجعة موضوع · '+term);
    else $('message').textContent='لم نجد مقطعًا كافيًا يطابق هذه الكلمات. جرّب لفظًا أقصر أو وسّع نطاق البحث.';
  };
}
async function practice(b,t,page=null,mistakes=false,words=false){
  if(!b){
    const prefs=state.bankView,book=books.find(v=>v.id===(prefs?.id||state.last))||books[0];
    const current=prefs?.id===book.id;
    return extraPractice(book,t,current&&prefs.mode==='pages'?'pages':'chapters',current?prefs.p:record(book).page,current?prefs.key:undefined);
  }
  const r=record(b);
  const response=await fetch((words?'./questions/':'./comprehension/')+b.id+'.json');
  if(!response.ok)throw Error('تعذّر فتح ملف الأسئلة. أعد المحاولة.');
  const [bank,index]=await Promise.all([response.json(),answerIndex(b)]);
  if(t!==token)return;
  const row=p=>bank[p-1].map((c,j)=>{
    const id=p+'-'+j,anchor=(words?'w':'q')+id;
    return {...c,page:p,id,anchor,scan:index[anchor]?.[0]};
  });
  if(page)return run(b,row(page),'أسئلة الصفحة '+page,page);
  const items=mistakes?((words?r.missed:r.revisit)||[]).flatMap(id=>{
    const [p,i]=id.split('-').map(Number);return row(p)[i]||[];
  }):r.studied.flatMap(row);
  if(!items.length){
    room.innerHTML=`<div class="panel"><h2>${mistakes?'لا توجد أخطاء للمراجعة':'لم تحدّد أي صفحة بعد'}</h2>
      <p>يمكنك اختبار نفسك مباشرة أو اختيار «أنهيت دراسة الصفحة» أثناء القراءة لإضافتها إلى المراجعة.</p>
      <div class="row">${button('#quiz/'+b.id+'/'+r.page,'أسئلة الصفحة')}${button(resume(b),'العودة للكتاب')}</div></div>`;return;
  }
  for(let i=items.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));[items[i],items[j]]=[items[j],items[i]];
  }
  run(b,items.slice(0,8),mistakes?'مراجعة الأخطاء':'مراجعة ما درست');
}
let bankCache;
async function extraPractice(b,t,view,p,key){
  if(bankCache?.id!==b.id){
    const response=await fetch('./practice/'+b.id+'.json');
    if(!response.ok)throw Error('تعذّر فتح بنك الأسئلة الإضافي.');
    const [{pages,chapters},index]=await Promise.all([response.json(),answerIndex(b)]);
    for(const c of [...pages.flat(),...chapters.flatMap(u=>u.questions)])c.scan=index[c.id]?.[0];
    if(t!==token)return;
    const cards=new Map();
    for(const row of pages)for(const c of row)cards.set(c.id,{...c,bank:true});
    for(const unit of chapters)for(const c of unit.questions)cards.set(c.id,{...c,bank:true,chapter:unit.start});
    bankCache={id:b.id,pages,chapters,cards};
  }
  const {pages,chapters,cards}=bankCache;
  const r=record(b);
  const lookup=ids=>ids.map(id=>cards.get(id)).filter(Boolean);
  let choice;
  if(view==='pages'||view==='bank'){
    const scan=printPage(b,p);
    choice=selection(b,key||(scan?'pdf'+scan:String(p)));
    if(!choice){
      room.innerHTML=`<div class="panel">نطاق الصفحات غير صالح. ${button('#pages/'+b.id,'اختيار الصفحات')}</div>`;
      return;
    }
    const selected=selectedCards(pages,choice,chapters);
    p=selected[0]?.page||1;
    if(view==='bank'&&selected.length){
      const label=choice.pdf?'PDF الأصلي':'طبعة الدراسة';
      return run(b,selected,label+' · ص '+choice.value,p,null,choice);
    }
    view='pages';
  }
  if(view==='retry'){
    const items=lookup(r.bankRetry||[]);
    if(items.length)return run(b,items.slice(0,8),'مراجعة البنك الإضافي');
    room.innerHTML=`<section class="panel"><h2>لا توجد أسئلة للمراجعة</h2>${button('#chapters/'+b.id,'أسئلة الفصول')}</section>`;
    return;
  }
  if(view==='chapter'){
    const unit=chapters.find(u=>p>=u.start&&p<=u.end);
    const ids=unit.questions.map(c=>c.id).concat(unit.review);
    return run(b,lookup(ids),unit.title,null,unit.start);
  }
  browse({room,b,books,r,p,mode:view,choice,chapters,pages,lookup,esc,seal,link,record,button,
    remember:selection=>{state.bankView=selection;save();}});
}
function run(b,items,title,page,chapter,choice){
  const r=record(b),size=items.length;
  const open=!items[0].choices,extra=items[0].bank;
  const history=chapter?'chapterScores':extra?'bankScores':open?'understood':'scores';
  const misses=extra?'bankRetry':open?'revisit':'missed';
  const review=(extra?'#retry/':open?'#revisit/':'#mistakes/')+b.id;
  let i=0,score=0;
  const answers=new Map(),drafts=new Map(),revealed=new Set();
  function show(){
    const c=items[i];
    if(!c){
      if(page||chapter){r[history]??={};r[history][choice?scoreKey(choice):page||chapter]=score;save();}
      room.innerHTML=`<section class="panel finish"><small>${esc(b.title)} · ${esc(title)}</small><h1>${open?'تقييمك':'نتيجتك'} ${score} من ${size}</h1>
        <div class="row">${button(source(b,page||chapter||r.page,choice?.pdf?choice.from:undefined).url,'تابع الدراسة')}
        ${open&&page&&!extra?button('#bank/'+b.id+'/'+page,'تدريب إضافي · ٤ أسئلة'):''}
        ${open?button('#chapters/'+b.id+(chapter?'/'+chapter:''),'أسئلة الفصول'):''}
        ${choice&&choice.to<choice.limit?button('#bank/'+b.id+'/'+(choice.pdf?'pdf':'')+(choice.to+1),'اختبار الصفحة التالية'):''}
        ${r.lastView==='scan'?button(resume(b),'العودة للصورة'):''}
        ${!choice&&page&&page<b.pages?button(source(b,page+1).url,'الصفحة التالية'):''}
        ${r[misses]?.length?'<button id="missed">مراجعة الأسئلة ('+r[misses].length+')</button>':''}
        <button id="again">إعادة الاختبار</button>${button('#practice','بنك الأسئلة')}</div></section>`;
      $('again').onclick=()=>run(b,items,title,page,chapter,choice);
      if($('missed'))$('missed').onclick=()=>location.hash===review?route():location.hash=review;
      return;
    }
    if(open){
      const path=chapter?'#chapters/'+b.id+'/'+chapter:page?'#pages/'+b.id+'/'+(choice?.key||page):'#practice';
      room.innerHTML=`<section class="quiz session">
        <div class="session-bar"><a href="${path}">${icon('right')} بنك الأسئلة</a>
        <a href="${questionSource(b,c).url}" target="_blank" rel="noopener">${icon('book')} ${esc(b.title)} · ${questionSource(b,c).label}</a></div>
        <div class="sheet">
          <div class="sheet-top"><span>${esc(title)}</span><span>السؤال ${i+1} من ${size}</span></div>
          <div class="steps" aria-label="تصفّح الأسئلة">${items.slice(Math.max(0,i-3),i+4).map((_,k)=>{const j=k+Math.max(0,i-3);return `<button data-q="${j}" aria-label="السؤال ${j+1}${answers.has(j)?answers.get(j)?'، فهمت':'، للمراجعة':''}" ${j===i?'aria-current="step"':''} class="${answers.has(j)?answers.get(j)?'done':'later':''}">${j+1}</button>`}).join('')}</div>
          <h2 tabindex="-1">${esc(c.prompt)}</h2>
          <label for="draft">إجابتك <small>اختيارية، وتُحذف عند مغادرة الاختبار</small></label>
          <textarea id="draft" rows="3" placeholder="اكتب ما تذكّرته هنا…">${esc(drafts.get(i))}</textarea>
          <button id="reveal" class="primary" ${revealed.has(i)?'hidden':''}>${icon('eye')} عرض الشاهد</button>
          <div id="evidence" ${revealed.has(i)?'':'hidden'}>
            <div class="excerpt"><strong>الشاهد من الكتاب</strong><p class="arabic">${esc(c.quote)}</p></div>
            <div class="row"><button id="got" class="primary">${icon('check')} فهمت</button><button id="review">أحتاج إلى مراجعة</button>
            ${readMore(b,c)}</div></div>
        </div>
        <div class="session-end"><small>${extra?'مسوّدة بانتظار مراجعة المختصين.':'سؤال أُعدّ بمساعدة Qwen وقد يخطئ.'} التقييم ذاتي.</small>
        <details><summary>ملاحظة على السؤال</summary><textarea rows="2" id="comment" placeholder="تُحفظ في الدفتر على هذا الجهاز وتُدرج في التصدير.">${esc(r.comments?.[c.id]?.note||'')}</textarea></details></div></section>`;
      $('draft').oninput=e=>drafts.set(i,e.target.value);
      function move(j){
        i=j;show();window.scrollTo(0,0);
        room.querySelector('.quiz h2')?.focus({preventScroll:true});
      }
      room.querySelectorAll('[data-q]').forEach(step=>step.onclick=()=>move(Number(step.dataset.q)));
      $('comment').oninput=e=>{
        r.comments??={};
        if(e.target.value.trim())r.comments[c.id]={note:e.target.value,prompt:c.prompt,page:c.page,bank:c.bank,chapter:c.chapter};
        else delete r.comments[c.id];
        save();
      };
      $('reveal').onclick=()=>{
        revealed.add(i);$('reveal').hidden=true;$('evidence').hidden=false;
        $('got').focus({preventScroll:true});
        $('evidence').scrollIntoView({block:'nearest'});
      };
      for(const id of ['got','review'])$(id).onclick=()=>{
        const later=new Set(r[misses]||[]);
        if(id==='got')later.delete(c.id);else later.add(c.id);
        answers.set(i,id==='got');
        score=[...answers.values()].filter(Boolean).length;
        r[misses]=[...later];save();
        let next=(i+1)%size;
        while(answers.size<size&&answers.has(next))next=(next+1)%size;
        move(answers.size===size?size:next);
      };
      return;
    }
    room.innerHTML=`<section class="panel quiz"><div class="row"><a href="${questionSource(b,c).url}">${esc(b.title)}</a>
      <small>${esc(title)} · السؤال ${i+1} من ${size}</small></div>
      <progress max="${size}" value="${i+1}" aria-label="تقدّم الاختبار"></progress>
      <small>${c.kind==='reading'?'فهم المقروء':'مراجعة الألفاظ'} · ص ${c.page}</small>
      <h2>${esc(c.prompt)}</h2>
      ${c.context?' <p class="arabic excerpt">… '+esc(c.context)+' …</p>':''}
      <div class="answers">${c.choices.map(x=>`<button>${esc(x)}</button>`).join('')}</div>
      <p role="status" id="answer"></p><div id="feedback"></div></section>`;
    const buttons=room.querySelectorAll('.answers button');
    buttons.forEach((el,j)=>el.onclick=()=>{
      buttons.forEach(x=>x.disabled=true);buttons[c.answer].classList.add('right');
      if(j===c.answer)score++;else el.classList.add('wrong');
      if(c.id){
        const missed=new Set(r.missed||[]);
        if(j===c.answer)missed.delete(c.id);else missed.add(c.id);
        r.missed=[...missed];save();
      }
      $('answer').textContent=j===c.answer?'إجابة صحيحة':'الصواب هو «'+c.choices[c.answer]+'»';
      $('feedback').innerHTML=`<p class="arabic excerpt">${esc(c.quote).replace(esc(c.choices[c.answer]),x=>'<mark>'+x+'</mark>')}</p>
        <div class="row">${readMore(b,c)}<button class="primary" id="continue">${i+1<size?'السؤال التالي':'عرض النتيجة'}</button></div>`;
      $('continue').onclick=()=>{i++;show();window.scrollTo(0,0);};$('continue').focus();
    });
  }
  show();
}
function about(){
  room.innerHTML=`<div class="panel prose"><h1>عن مِداد</h1>
    <p>هذه نسخة تجريبية مجانية للقراءة والمراجعة. اقتصرنا على الكتب الدراسية المنشورة هنا، ويمكنك فتح رابط أي صفحة ومشاركته. الملاحظات والتقدم محفوظان في متصفحك فقط.</p>
    <p>تأتي صور الكتب وملفّاتها من أرشيف الإنترنت. قد يختلف المحقق والترقيم والمحتوى عن نسخة الدراسة. عند فتح نسخة مصوّرة يتصل المتصفح بالأرشيف ويحفظ الملف محليًا إن أمكن. حقوق كل طبعة تخص أصحابها.</p>
    <p>تستند طبعات الدراسة إلى نصوص <a href="https://github.com/OpenITI/RELEASE/tree/cfc4157a3cf2054c0888f133970a4eaa3e22e58c">OpenITI 2025.1.9</a>. أزلنا وسوم المتن والأقسام الموسومة بأنها تحريرية، وأعدنا تنضيد الكتب وترقيم صفحاتها واستخراج النص. تجد بيانات كل مصدر داخل الكتاب. النصوص المقتبسة والمعدلة متاحة بموجب <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</a>.</p>
    <p>تحققنا آليًا من ترتيب الكلمات مقارنة بالنص المنقول، مع استثناء التشكيل وعلامات الترقيم. قد توجد سقطات أو أخطاء في النسخ. راجع طبعة محققة قبل الاستشهاد. لكل صفحة دراسية ثلاثة أسئلة فهم أُعدّت مسبقًا بمساعدة Qwen، مع شواهد حرفية من الصفحة. تمت مراجعة بعض الأسئلة وتدقيق الشواهد آليًا. قد يخطئ السؤال في فهم السياق. تستخدم مراجعة الموضوع ترتيب BM25 وتوليدًا بالقوالب دون نموذج لغوي. راجع الشاهد قبل الاعتماد على أي جواب.</p>
    <p>يضيف بنك التدريب أربعة أسئلة لكل صفحة وأسئلة للفصول والوحدات. أعددناها بمساعدة الذكاء الاصطناعي وقوالب تستند إلى ألفاظ النص. الشواهد من طبعة الدراسة، والأسئلة وتقسيمات الفصول مسوّدات لم يراجعها مختصون بعد.</p>
    <p>تتوفر معالجة الصور ورفع الكتب وتوليد أسئلة جديدة في تطبيق مِداد المحلي. عارض الصفحات <a href="pdfjs/LICENSE">PDF.js</a>. الخط <a href="OFL.txt">Noto Naskh Arabic</a>.</p></div>`;
}
async function route(){
  const t=++token;
  const [view,id,number,answer]=location.hash.slice(1).split('/');
  const b=books.find(x=>x.id===id);
  document.onkeydown=null;document.onselectionchange=null;
  const p=Math.min(b?.pages||1,Math.max(1,parseInt(number,10)||1));
  const n=b?.scan&&(view==='scan'?Math.min(b.scan.count,Math.max(1,parseInt(number,10)||b.scan.start)):view==='read'?printPage(b,p):null);
  const turn=n?captureTurn(b.id,n):null;
  closeLeaf(n?'scan-'+b.id:['study','read'].includes(view)?b?.id:undefined);
  document.title=(b?b.title:'مكتبة الدراسة')+' · مِداد';
  for(const a of document.querySelectorAll('nav a:not(.brand)')){
    if(a.hash==='#'+(['read','study','scan'].includes(view)||!view?'library':['quiz','words','topic','mistakes','revisit','bank','pages','chapters','chapter','retry'].includes(view)?'practice':view))a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  }
  room.textContent='جارٍ التحميل…';window.scrollTo(0,0);
  try{
    if(n){state.last=b.id;printedReader({b,n,answer,r:record(b),room,save,esc,pages,turn});}
    else if(['read','study','scan'].includes(view)&&b)await reader(b,p,t);
    else if(view==='notes')notes();
    else if(['quiz','words'].includes(view)&&b)await practice(b,t,p,false,view==='words');
    else if(['bank','pages','chapters','chapter','retry'].includes(view)&&b)await extraPractice(b,t,view,number?p:record(b).page,number);
    else if(view==='topic'&&b)await topic(b,t);
    else if(['practice','mistakes','revisit'].includes(view))await practice(b,t,null,view!=='practice',view==='mistakes');
    else if(view==='about')about();
    else library();
  }catch(error){if(t===token)room.textContent=error.message;}
}
try{
  books=await (await fetch('./collection.json')).json();
  try{
    const scans=await (await fetch('./scans.json')).json();
    for(const b of books)b.scan=scans[b.id];
  }catch{warn('تعذّر تحميل فهرس المصوّرات. تتوفر طبعات الدراسة.');}
  window.addEventListener('hashchange',route);
  await route();
}catch{room.textContent='تعذّر تحميل المكتبة. تحقق من اتصالك ثم أعد تحميل الصفحة.';}
