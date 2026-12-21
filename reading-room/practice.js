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
export function browse({room,b,books,r,p,mode,chapters,pages,lookup,esc,seal,link,record,button,remember}){
  const unit=chapters.find(u=>u.start<=p&&p<=u.end);
  const byPage=mode==='pages';
  const position=byPage?p:chapters.indexOf(unit)+1;
  const count=byPage?b.pages:chapters.length;
  const target=n=>'#'+mode+'/'+b.id+'/'+(byPage?n:chapters[n-1].start);
  const start=byPage?'#bank/'+b.id+'/'+p:'#chapter/'+b.id+'/'+unit.start;
  const cards=byPage?pages[p-1]:[...unit.questions,...lookup(unit.review)];
  const score=byPage?r.bankScores?.[p]:r.chapterScores?.[unit.start];
  const retry=books.filter(v=>record(v).bankRetry?.length);
  const nav=(n,d,label)=>n>=1&&n<=count?`<a href="${target(n)}" aria-label="${label}">${icon(d)}</a>`:'';
  const status=n=>n===undefined?'':`<span class="rated">تقييمك ${n} من ${cards.length}</span>`;
  const question=(c,i)=>`<details class="prompt">
    <summary><span class="ordinal">${ar(i+1)}</span><span>${esc(c.prompt)}</span>${icon('plus')}</summary>
    <div><p class="arabic">${esc(c.quote)}</p><a href="${link(b,c.page)}">${icon('book')} قراءة الصفحة ${c.page}</a></div>
  </details>`;
  room.innerHTML=`<section class="bank">
    <div class="bank-top">
      <h1>بنك الأسئلة</h1>
      <label class="picker">${icon('book')}<select id="book-pick" aria-label="اختر كتابًا">${books.map(v=>`<option value="${v.id}" ${v.id===b.id?'selected':''}>${esc(v.title)}</option>`).join('')}</select>${icon('down')}</label>
      <label class="find">${icon('search')}<input type="search" id="bank-find" aria-label="ابحث في أسئلة الكتاب" placeholder="ابحث في أسئلة الكتاب"></label>
    </div>
    <div class="bank-layout">
      <div class="outline">
        <div class="switch">${Object.entries(modeName).map(([m,title])=>`<a href="#${m}/${b.id}/${p}" ${mode===m?'aria-current="page"':''}>${title}</a>`).join('')}</div>
        <div class="outline-list" id="outline">${byPage?`<form id="page-pick"><label>انتقل إلى صفحة<input type="number" min="1" max="${count}" value="${p}" required></label><button>انتقل</button></form>
          <div class="numbers">${Array.from({length:count},(_,i)=>`<a href="${target(i+1)}" ${p===i+1?'aria-current="page"':''} aria-label="صفحة ${i+1}">${i+1}</a>`).join('')}</div>`:
          chapters.map((u,i)=>`<div class="unit"><a href="${target(i+1)}" ${u===unit?'aria-current="page"':''}>${esc(u.title)}<small>${range(u)} ${status(r.chapterScores?.[u.start])}</small></a></div>`).join('')}
        </div>
        <label class="compact">${icon('list')}<select aria-label="${byPage?'اختر الصفحة':'اختر الفصل'}" id="jump-bank">${Array.from({length:count},(_,i)=>`<option value="${i+1}" ${position===i+1?'selected':''}>${byPage?'صفحة '+(i+1):esc(chapters[i].title)}</option>`).join('')}</select>${icon('down')}</label>
      </div>
      <div class="folio">
        <div id="preview">
          <div class="folio-head">${seal(false)}
            <div class="leaf-meta">${byPage?'الصفحة':'الفصل'} ${position} من ${count}${byPage?'':' · '+range(unit)}</div>
            <h2>${esc(unit.title)}</h2>
            <div class="folio-actions"><a class="ts-button" href="${start}">ابدأ الاختبار ${icon('left')}</a>
            <span>${ar(cards.length)} أسئلة</span>${status(score)}
            <div class="arrows">${nav(position-1,'right','السابق')}${nav(position+1,'left','التالي')}</div></div>
          </div>
          <div class="paper-body">${cards.map(question).join('')}</div>
        </div>
        <div id="found" hidden></div>
        <div class="folio-foot"><small>اضغط على السؤال لعرض الشاهد. الأسئلة مسوّدات بانتظار مراجعة المختصين.</small>
          <a href="${link(b,p)}">${icon('book')} افتح الكتاب</a></div>
      </div>
    </div>
    <section class="other"><h2>تمارين أخرى</h2><div class="pager">
      ${button('#quiz/'+b.id+'/'+p,'فهم الصفحة '+p)}
      ${button('#words/'+b.id+'/'+p,'اختيار من متعدد')}
      ${button('#topic/'+b.id,'حسب الموضوع')}
      ${r.studied.length?button('#practice/'+b.id,'مراجعة ما درست'):''}
      ${r.revisit?.length?button('#revisit/'+b.id,'أسئلة الفهم للمراجعة · '+r.revisit.length):''}
      ${r.missed?.length?button('#mistakes/'+b.id,'الأخطاء · '+r.missed.length):''}
    </div></section>
    ${retry.length?`<section class="other"><h2>للمراجعة لاحقًا</h2><div class="pager">${retry.map(v=>button('#retry/'+v.id,esc(v.title)+' · '+record(v).bankRetry.length)).join('')}</div></section>`:''}
    <small>الأرقام تخصّ طبعة الدراسة. جمعنا بعض الأبواب القصيرة في فصل واحد.</small>
  </section>`;
  $('book-pick').onchange=e=>{location.hash='#'+mode+'/'+e.target.value;};
  $('jump-bank').onchange=e=>{location.hash=target(Number(e.target.value));};
  if(byPage)$('page-pick').onsubmit=e=>{e.preventDefault();location.hash=target(Number(e.target.querySelector('input').value));};
  const list=$('outline'),selected=list.querySelector('[aria-current]');
  list.scrollTop=selected.getBoundingClientRect().top-list.getBoundingClientRect().top-list.clientHeight/3;
  remember({id:b.id,mode,p});
  let index;
  const input=$('bank-find');
  function search(){
    const term=normalizeSearch(input.value);
    $('preview').hidden=!!term;$('found').hidden=!term;
    if(!term)return;
    index??=[...chapters.flatMap(u=>u.questions.map(c=>({...c,unit:u}))),...pages.flat()]
      .map(c=>({...c,key:normalizeSearch(c.prompt+' '+(c.unit?.title||''))}));
    const matches=index.filter(c=>c.key.includes(term));
    $('found').innerHTML=`<div class="results-title"><strong role="status">نتائج البحث (${matches.length})</strong><button id="clear-find">مسح البحث</button></div><div class="paper-body" id="results"></div>`;
    $('clear-find').onclick=()=>{input.value='';search();input.focus();};
    if(!matches.length)$('results').textContent='لم نجد أسئلة مطابقة. جرّب كلمة أقصر أو اختر كتابًا آخر.';
    let n=0;
    function more(){
      const items=matches.slice(n,n+15);
      $('results').insertAdjacentHTML('beforeend',items.map((c,i)=>`<div class="hit">${question(c,n+i)}<a href="${c.unit?'#chapters/'+b.id+'/'+c.unit.start:'#pages/'+b.id+'/'+c.page}">${c.unit?esc(c.unit.title):'أسئلة الصفحة '+c.page}</a></div>`).join(''));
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
