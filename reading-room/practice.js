import {printPage} from './scans.js';

export function selection(b,input){
  const pdf=input.startsWith('pdf'),limit=pdf?b.scan?.count:b.pages;
  const text=input.replace(/^pdf/,'').trim().replace(/[٠-٩۰-۹]/g,c=>c.charCodeAt(0)%16);
  const match=/^(\d+)(?:\s*[-–—]\s*(\d+))?$/.exec(text);
  if(!match||!limit)return null;
  const from=Number(match[1]),to=Number(match[2]||match[1]);
  if(!from||to<from||to>limit)return null;
  const value=from===to?String(from):from+'-'+to;
  return {pdf,from,to,limit,value,key:(pdf?'pdf':'')+value};
}
export function source(b,page,scan=printPage(b,page)){
  return scan?{url:'#scan/'+b.id+'/'+scan,label:'PDF الأصلي · ص '+scan}:
    {url:'./'+b.id+'.pdf#page='+page,label:'PDF الدراسة · ص '+page};
}
export function questionSource(b,c){
  const ref=source(b,c.page,c.scan||null);
  if(c.scan)ref.url+='/'+(c.anchor||c.id);
  return ref;
}
export function readMore(b,c){
  const {url,label}=questionSource(b,c);
  return `<a href="${url}" target="_blank" rel="noopener">${icon('book')} اقرأ المزيد · ${label}</a>`;
}
import {normalizeSearch} from './search-text.js';

const $=id=>document.getElementById(id);
const paths={
  search:'M18 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 5 6',
  book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  left:'M20 12H4m7-7-7 7 7 7', right:'M4 12h16m-7-7 7 7-7 7',
  down:'m6 9 6 6 6-6', plus:'M5 12h14M12 5v14',
  check:'m4 12 5 5L20 6', list:'M4 6h12M4 12h12M4 18h12M20 6h.1M20 12h.1M20 18h.1',
  eye:'M2 12Q12 -3 22 12 12 27 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z'
};
export const icon=name=>`<svg class="qi" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
const range=u=>u.start===u.end?'ص '+u.start:'ص '+u.start+' – '+u.end;
const ar=n=>n.toLocaleString('ar-EG');
const modeName={chapters:'الفصول',pages:'الصفحات'};

// The chapter outline and the preview use the same question IDs as the quiz.
export const scoreKey=choice=>choice.pdf?'exact-'+choice.key:choice.key;
export function selectedCards(pages,choice,chapters=[]){
  const cards=choice.pdf
    ?[...pages.flat(),...chapters.flatMap(u=>u.questions)].filter(c=>c.scan>=choice.from&&c.scan<=choice.to).sort((a,b)=>a.scan-b.scan)
    :pages.slice(choice.from-1,choice.to).flat();
  return cards.map(c=>({...c,bank:true}));
}
export function browse({room,b,books,r,p,mode,choice,chapters,pages,lookup,esc,seal,link,record,button,remember}){
  const unit=chapters.find(u=>u.start<=p&&p<=u.end);
  const byPage=mode==='pages';
  const position=byPage?choice.from:chapters.indexOf(unit)+1;
  const count=byPage?choice.limit:chapters.length;
  const target=n=>'#'+mode+'/'+b.id+'/'+(byPage?(choice.pdf?'pdf':'')+n:chapters[n-1].start);
  const start=byPage?'#bank/'+b.id+'/'+choice.key:'#chapter/'+b.id+'/'+unit.start;
  const cards=byPage?selectedCards(pages,choice,chapters):[...unit.questions,...lookup(unit.review)];
  const available=choice?.pdf?[...new Set([...pages.flat(),...chapters.flatMap(u=>u.questions)]
    .map(c=>c.scan).filter(Boolean))].sort((a,b)=>a-b):[];
  const neighbors=available.length?[available.filter(n=>n<choice.from).at(-1),available.find(n=>n>choice.to)].filter(Boolean):[];
  const score=byPage?r.bankScores?.[scoreKey(choice)]:r.chapterScores?.[unit.start];
  const printed=printPage(b,p);
  const pageKey=byPage?choice.key:printed?'pdf'+printed:p;
  const retry=books.filter(v=>record(v).bankRetry?.length);
  const nav=(n,d,label)=>n>=1&&n<=count?`<a href="${target(n)}" aria-label="${label}">${icon(d)}</a>`:'';
  const status=n=>n===undefined?'':`<span class="rated">تقييمك ${n} من ${cards.length}</span>`;
  const question=(c,i)=>`<details class="prompt">
    <summary><span class="ordinal">${ar(i+1)}</span><span>${choice?.pdf&&choice.from!==choice.to?`<small>ص ${c.scan} · </small>`:''}${esc(c.prompt)}</span>${icon('plus')}</summary>
    <div><p class="arabic">${esc(c.quote)}</p>${readMore(b,c)}</div>
  </details>`;
  room.innerHTML=`<section class="bank">
    <div class="bank-top">
      <h1>بنك الأسئلة</h1>
      <label class="picker">${icon('book')}<select id="book-pick" aria-label="اختر كتابًا">${books.map(v=>`<option value="${v.id}" ${v.id===b.id?'selected':''}>${esc(v.title)}</option>`).join('')}</select>${icon('down')}</label>
      <label class="find">${icon('search')}<input type="search" id="bank-find" aria-label="ابحث في أسئلة الكتاب" placeholder="ابحث في أسئلة الكتاب"></label>
    </div>
    <div class="bank-layout">
      <div class="outline">
        <div class="switch">${Object.entries(modeName).map(([m,title])=>`<a href="#${m}/${b.id}/${m==='pages'?pageKey:p}" ${mode===m?'aria-current="page"':''}>${title}</a>`).join('')}</div>
        ${byPage?`<form id="page-pick">
          <label for="range">صفحة أو نطاق صفحات</label>
          <select id="edition" aria-label="ترقيم الصفحات">
            ${b.scan?`<option value="pdf" ${choice.pdf?'selected':''}>ملف PDF الأصلي (${b.scan.count})</option>`:''}
            <option value="" ${!choice.pdf?'selected':''}>طبعة الدراسة (${b.pages})</option>
          </select>
          <div><input id="range" dir="ltr" type="text" value="${choice.value}" placeholder="27–32" required><button class="primary">عرض</button></div>
          <small id="range-example"></small><small id="range-error" role="alert"></small>
        </form>`:`<div class="outline-list" id="outline">${chapters.map((u,i)=>`<div class="unit"><a href="${target(i+1)}" ${u===unit?'aria-current="page"':''}>${esc(u.title)}<small>${range(u)} ${status(r.chapterScores?.[u.start])}</small></a></div>`).join('')}
        </div>
        <label class="compact">${icon('list')}<select aria-label="${byPage?'اختر الصفحة':'اختر الفصل'}" id="jump-bank">${Array.from({length:count},(_,i)=>`<option value="${i+1}" ${position===i+1?'selected':''}>${byPage?'صفحة '+(i+1):esc(chapters[i].title)}</option>`).join('')}</select>${icon('down')}</label>`}
      </div>
      <div class="folio">
        <div id="preview">
          <div class="folio-head">${seal(false)}
            <div class="leaf-meta">${byPage?(choice.pdf?'PDF الأصلي':'طبعة الدراسة')+' · ص '+choice.value+' من '+count:'الفصل '+position+' من '+count+' · '+range(unit)}</div>
            <h2>${!cards.length?'لا توجد أسئلة مرتبطة بهذه الصفحات':byPage&&(choice.pdf||choice.to>choice.from)?esc(b.title):esc(unit.title)}</h2>
            <div class="folio-actions">${cards.length?`<a class="ts-button" href="${start}">ابدأ الاختبار ${icon('left')}</a>
            <span>${ar(cards.length)} ${cards.length>10?'سؤالًا':'أسئلة'}</span>`:'جرّب نطاقًا آخر أو اختر طبعة الدراسة.'}${status(score)}
            <div class="arrows">${nav(position-1,'right','السابق')}${nav((choice?.to??position)+1,'left','التالي')}</div></div>
          </div>
          <div class="paper-body">${choice?.pdf?`<small class="coverage">نعرض فقط الأسئلة التي وجدنا شاهدها في الصفحات المحددة. المطابقة آلية.</small>
            ${neighbors.length?`<div class="pager"><small>صفحات أخرى بأسئلة</small>${neighbors.map(n=>button(target(n),'ص '+n)).join('')}</div>`:''}`:''}<div id="preview-list"></div></div>
        </div>
        <div id="found" hidden></div>
        <div class="folio-foot"><small>اضغط على السؤال لعرض الشاهد. الأسئلة مسوّدات بانتظار مراجعة المختصين.</small>
          <a href="${source(b,p,choice?.pdf?choice.from:undefined).url}">${icon('book')} افتح الكتاب</a></div>
      </div>
    </div>
    ${choice?.pdf?'':`<section class="other"><h2>تمارين أخرى</h2><div class="pager">
      ${button('#quiz/'+b.id+'/'+p,'فهم الصفحة '+p)}
      ${button('#words/'+b.id+'/'+p,'اختيار من متعدد')}
      ${button('#topic/'+b.id,'حسب الموضوع')}
      ${r.studied.length?button('#practice/'+b.id,'مراجعة ما درست'):''}
      ${r.revisit?.length?button('#revisit/'+b.id,'أسئلة الفهم للمراجعة · '+r.revisit.length):''}
      ${r.missed?.length?button('#mistakes/'+b.id,'الأخطاء · '+r.missed.length):''}
    </div></section>`}
    ${retry.length?`<section class="other"><h2>للمراجعة لاحقًا</h2><div class="pager">${retry.map(v=>button('#retry/'+v.id,esc(v.title)+' · '+record(v).bankRetry.length)).join('')}</div></section>`:''}
    <small>ترقيم ملف PDF يشمل الغلاف. جمعنا بعض الأبواب القصيرة في فصل واحد.</small>
  </section>`;
  $('book-pick').onchange=e=>{location.hash='#'+mode+'/'+e.target.value;};
  let shown=0;
  function showMore(){
    const part=cards.slice(shown,shown+24);
    $('preview-list').insertAdjacentHTML('beforeend',part.map((c,i)=>question(c,shown+i)).join(''));
    shown+=part.length;
    if(shown<cards.length){
      $('preview-list').insertAdjacentHTML('beforeend','<button id="show-more">المزيد من الأسئلة</button>');
      $('show-more').onclick=e=>{e.target.remove();showMore();};
    }
  }
  showMore();
  if(byPage){
    function example(){
      const pdf=$('edition').value;
      const first=pdf?b.scan.start:1,last=Math.min(first+3,pdf?b.scan.count:b.pages);
      $('range-example').textContent='مثال: '+ar(first)+' أو '+ar(first)+'–'+ar(last);
    }
    example();
    $('edition').onchange=()=>{
      example();
      $('range').value=$('edition').value?(printed||b.scan.start):p;
      $('range-error').textContent='';
    };
    $('page-pick').onsubmit=e=>{
      e.preventDefault();
      const next=selection(b,$('edition').value+$('range').value);
      if(!next){$('range-error').textContent='أدخل صفحة أو نطاقًا تصاعديًا من 1 إلى '+($('edition').value?b.scan.count:b.pages);return;}
      $('range-error').textContent='';$('bank-find').value='';search();
      location.hash='#pages/'+b.id+'/'+next.key;
    };
  }else{
    $('jump-bank').onchange=e=>{location.hash=target(Number(e.target.value));};
    const list=$('outline'),selected=list.querySelector('[aria-current]');
    list.scrollTop=selected.getBoundingClientRect().top-list.getBoundingClientRect().top-list.clientHeight/3;
  }
  remember({id:b.id,mode,p,key:choice?.key});
  let index;
  const input=$('bank-find');
  if(choice?.pdf)input.placeholder='ابحث في أسئلة النطاق';
  function search(){
    const term=normalizeSearch(input.value);
    $('preview').hidden=!!term;$('found').hidden=!term;
    if(!term)return;
    index??=(choice?.pdf?cards:[...chapters.flatMap(u=>u.questions.map(c=>({...c,unit:u}))),...pages.flat()])
      .map(c=>({...c,key:normalizeSearch(c.prompt+' '+(c.unit?.title||''))}));
    const matches=index.filter(c=>c.key.includes(term));
    $('found').innerHTML=`<div class="results-title"><strong role="status">نتائج البحث (${matches.length})</strong><button id="clear-find">مسح البحث</button></div><div class="paper-body" id="results"></div>`;
    $('clear-find').onclick=()=>{input.value='';search();input.focus();};
    if(!matches.length)$('results').textContent='لم نجد أسئلة مطابقة. جرّب كلمة أقصر أو اختر كتابًا آخر.';
    let n=0;
    function more(){
      const items=matches.slice(n,n+15);
      $('results').insertAdjacentHTML('beforeend',items.map((c,i)=>`<div class="hit">${question(c,n+i)}<a href="${choice?.pdf?target(c.scan):c.unit?'#chapters/'+b.id+'/'+c.unit.start:'#pages/'+b.id+'/'+c.page}">${choice?.pdf?'PDF · ص '+c.scan:c.unit?esc(c.unit.title):'أسئلة الصفحة '+c.page}</a></div>`).join(''));
      n+=items.length;
      if(n<matches.length){
        $('results').insertAdjacentHTML('beforeend','<button id="more-results">المزيد من الأسئلة</button>');
        $('more-results').onclick=e=>{e.target.remove();more();};
      }
    }
    more();
  }
  $('found').onclick=e=>{
    if(e.target.closest('a')?.hash===location.hash){input.value='';search();input.focus();}
  };
  input.oninput=search;
}
