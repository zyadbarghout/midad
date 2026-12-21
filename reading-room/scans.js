import {renderLeaf,previewText} from './leaf.js';
import {annotations,toolsHTML,icon} from './annotations.js';
import {prepareTurn} from './page-turn.js';
import {normalizeSearch} from './search-text.js';

const $=id=>document.getElementById(id);
let geometry=null;
let focusMode=false;
const scanLink=(b,n)=>'#scan/'+b.id+'/'+n;
const studyLink=(b,n)=>'#study/'+b.id+'/'+n;
const archive=s=>'https://archive.org/details/'+s.id;
const download=s=>'https://archive.org/download/'+s.id+'/'+encodeURIComponent(s.file);

function positions(b,n){
  if(!b.scan.positions)return;
  if(geometry?.id!==b.id)geometry={id:b.id,rows:fetch('./'+b.scan.positions).then(r=>r.json()).catch(()=>[])};
  return geometry.rows.then(rows=>rows[n-1]);
}

export function printPage(b,p){
  if(!b.scan)return null;
  if(p===1)return b.scan.start;
  const index=b.scan.study.indexOf(p);
  return index<0?null:index+1;
}

let answers;
export async function answerIndex(b){
  if(answers?.id===b.id)return answers.index;
  const response=await fetch('./answers/'+b.id+'.json');
  if(!response.ok)throw Error('تعذّر فتح فهرس الشواهد.');
  const index=await response.json();
  answers={id:b.id,index};
  return index;
}

function showAnswer(leaf,[,boxes]){
  const layer=document.createElement('div');
  layer.className='ink answer-highlight';
  layer.style.setProperty('--tint','#ffd32e');
  layer.setAttribute('aria-label','شاهد الإجابة');
  for(const [x,y,w,h] of boxes){
    const mark=document.createElement('i');
    Object.assign(mark.style,{left:x/100+'%',top:y/100+'%',width:w/100+'%',height:h/100+'%'});
    layer.append(mark);
  }
  leaf.append(layer);
  const toggle=$('answer-toggle');
  toggle.hidden=false;
  toggle.onclick=()=>{
    layer.hidden=!layer.hidden;
    toggle.textContent=layer.hidden?'إظهار الشاهد':'إخفاء الشاهد';
  };
  layer.firstChild.scrollIntoView({block:'center',inline:'nearest'});
}

export function printedReader({b,n,answer,r,room,save,esc,pages,turn}){
  const s=b.scan;
  const rows=Promise.resolve(positions(b,n));
  const related=s.study[n-1];
  const study=related||r.page||1;
  if(related)r.page=related;
  const previous=n>1?`<a class="btn" href="${scanLink(b,n-1)}">${icon('prev')}السابقة</a>`:'';
  const next=n<s.count?`<a class="btn" href="${scanLink(b,n+1)}">التالية${icon('next')}</a>`:'';
  const nav=`${previous}<span>${n} / ${s.count}</span>${next}<a class="btn primary quick" href="#bank/${b.id}/pdf${n}">أسئلة الصفحة</a>`;
  r.print={...(r.print||{}),page:n};
  r.lastView='scan';
  const file=r.print;
  file.notes??={};file.marks??={};
  save();
  room.innerHTML=`<div class="row heading"><div><a href="#library">المكتبة</a> / ${esc(b.author)}
      <h1>${esc(b.title)}</h1></div>
    <form class="pager" id="jump">${previous}<input id="number" aria-label="صفحة الملف المصوّر" type="number" required min="1" max="${s.count}" value="${n}"> من ${s.count} <button>انتقل</button>${next}</form></div>
    <div class="reading facsimile${focusMode?' focused':''}"><article class="page">
      <div class="bar" role="toolbar" aria-label="أدوات القراءة">
        ${toolsHTML}
        <div class="zoom">
          <button id="smaller" aria-label="تصغير">−</button><button id="fit" title="ملاءمة العرض"></button><button id="larger" aria-label="تكبير">+</button>
          <button id="focus" aria-label="تركيز" title="تركيز" aria-pressed="false">${icon('focus')}</button>
        </div>
        <div id="tool-hint" role="status" hidden></div>
      </div>
      <div class="row load"><button id="answer-toggle" hidden>إخفاء الشاهد</button><small id="loading" role="status">جارٍ جلب النسخة المصوّرة…</small><a target="_blank" rel="noopener noreferrer" href="${download(s)}#page=${n}">فتح PDF ↗</a></div>
      <div id="paper"><div id="leaf" data-book="${b.id}" data-number="${n}" aria-label="الصفحة المصوّرة ${n}">
        <div id="surface"><span>${esc(b.title)}<br>تحميل الملف · ${Math.ceil(s.bytes/1048576)} م.ب</span></div>
        <div class="ink" id="ink"></div><div id="pins"></div>
      </div></div>
      <div class="pager">${nav}</div></article>
      <aside><div class="panel study"><strong>النسخة المصوّرة · ص ${n}</strong>
      <small>${related?'طبعة الدراسة · درس '+study:'لم نحدّد صفحة مطابقة. اختر صفحة من طبعة الدراسة.'}</small>
      ${related?`<a class="btn" href="#quiz/${b.id}/${study}">أسئلة طبعة الدراسة · درس ${study}</a>`:''}
      <a class="btn primary" href="#bank/${b.id}/pdf${n}">اختبار الصفحة المصوّرة</a>
      <a class="btn" href="#pages/${b.id}/pdf${n}">تصفّح بنك الأسئلة</a>
      <a class="btn" href="${studyLink(b,study)}">طبعة الدراسة · ص ${study}</a>
      <a class="btn" href="#topic/${b.id}">أسئلة حسب الموضوع</a>
      <small>المطابقة بين الطبعتين تقريبية.</small></div>
      <div class="panel notebook"><div class="row"><strong>هوامش الصفحة</strong><small id="annotationCount"></small></div>
        <div id="marks"></div>
        <label>ملاحظاتي على الصورة<textarea id="note" dir="auto" rows="3" placeholder="ملاحظة عامة للصفحة…">${esc(file.notes[n]||'')}</textarea></label>
        <small>تُحفظ على هذا الجهاز · <a href="#notes">فتح الدفتر</a></small>
      </div>
      <label>بحث في الكتاب<input type="search" id="find" placeholder="ابحث في نص الدراسة"></label><div id="matches"></div>
      <details><summary>الطبعة والمصدر</summary><p dir="auto">${esc(s.file)}</p>
      <a href="${archive(s)}" target="_blank" rel="noopener noreferrer">أرشيف الإنترنت ↗</a>
      <p>هذه النسخة محفوظة لدى أرشيف الإنترنت. ترقيم الصفحات بحسب ملف PDF ويشمل الغلاف. راجع الصورة عند نسخ النص آليًا فقد يخطئ التعرّف على الحروف.</p></details></aside></div>`;
  const leaf=$('leaf'),surface=$('surface');
  const animate=prepareTurn(leaf,turn);
  let pending=answer;
  function beginTurn(){
    const turning=animate();
    if(!pending)return turning;
    pending=null;
    answerIndex(b).then(index=>{
      if(leaf.isConnected&&index[answer]?.[0]===n)showAnswer(leaf,index[answer]);
    }).catch(()=>{if(leaf.isConnected)$('loading').textContent='تعذّر تحميل تظليل الشاهد.';});
    return turning;
  }
  const editor=annotations({file,n,save,esc});
  $('jump').style.setProperty('--progress',100*n/s.count+'%');
  $('jump').onsubmit=e=>{e.preventDefault();location.hash=scanLink(b,Number($('number').value));};
  $('note').oninput=e=>{if(e.target.value.trim())file.notes[n]=e.target.value;else delete file.notes[n];save();};
  const go=d=>{if(n+d>0&&n+d<=s.count)location.hash=scanLink(b,n+d);};
  document.onkeydown=e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.target.matches('input,textarea,select'))return;
    if(e.key==='ArrowLeft')go(1);
    if(e.key==='ArrowRight')go(-1);
    if(e.key==='Escape')editor.cancel();
  };
  let queryVersion=0;
  $('find').oninput=async e=>{
    const term=normalizeSearch(e.target.value),current=++queryVersion;
    if(!term){$('matches').replaceChildren();return;}
    const source=await pages(b);if(!leaf.isConnected||current!==queryVersion)return;
    const hits=[];
    for(const entry of source){
      const text=normalizeSearch(entry.text),index=text.indexOf(term);
      if(index<0)continue;
      const link=printPage(b,entry.page);
      const target=link?scanLink(b,link):studyLink(b,entry.page);
      hits.push(`<a href="${target}">${link?'صورة '+link:'درس '+entry.page} · …${esc(text.slice(Math.max(index-18,0),index+term.length+30))}…</a>`);
      if(hits.length>=60)break;
    }
    $('matches').innerHTML=hits.join('')||'لم يُعثر على النص.';
  };
  function scale(){
    leaf.style.width=(file.zoom||100)+'%';
    $('fit').textContent=(file.zoom||100)+'٪';
    if(surface.querySelector('img'))rows.then(text=>previewText(surface,text));
    save();
  }
  scale();
  for(const [id,d] of [['larger',1],['smaller',-1],['fit',0]])$(id).onclick=()=>{
    file.zoom=d?Math.min(275,Math.max(75,(file.zoom||100)+25*d)):100;scale();
  };
  function focusLabel(){
    $('focus').setAttribute('aria-pressed',focusMode);
    $('focus').title=focusMode?'إظهار الأدوات':'تركيز';
    $('focus').setAttribute('aria-label',$('focus').title);
  }
  focusLabel();
  $('focus').onclick=()=>{
    focusMode=room.querySelector('.reading').classList.toggle('focused');
    focusLabel();scale();
  };
  const status=$('loading');
  const previewURL='https://archive.org/download/'+s.id+'/'+encodeURIComponent(s.file.replace(/(_text)?\.pdf$/i,''))+'/page/n'+(n-1)+'.jpg';
  let failed=false;
  const previewImage=new Image();
  previewImage.alt='صورة الصفحة '+n;previewImage.referrerPolicy='no-referrer';
  previewImage.onload=()=>{
    if(!leaf.isConnected||surface.querySelector('canvas'))return;
    surface.style.aspectRatio=previewImage.naturalWidth+' / '+previewImage.naturalHeight;
    surface.replaceChildren(previewImage);beginTurn();
    rows.then(text=>{if(leaf.isConnected)previewText(surface,text);});
  };
  previewImage.onerror=()=>{
    if(previewImage.src===previewURL&&leaf.isConnected&&!surface.querySelector('canvas'))
      previewImage.src='https://archive.org/download/'+s.id+'/page/n'+(n-1)+'.jpg';
  };
  const timer=setTimeout(()=>{if(leaf.isConnected&&!surface.querySelector('canvas'))previewImage.src=previewURL;},700);
  renderLeaf('scan-'+b.id,n,surface,()=>{
    if(!leaf.isConnected)return;
    failed=true;
    status.textContent='تعذّر تحميل ملف الأرشيف. جرّب مجددًا أو افتح طبعة الدراسة.';
    const retry=document.createElement('button');retry.textContent='إعادة المحاولة';retry.onclick=()=>location.reload();
    status.append(' ',retry);
    if(!surface.querySelector('img'))surface.querySelector('span')?.replaceChildren('النسخة المصوّرة غير متاحة حاليًا.');
  },{source:s,visible:beginTurn,positions:rows,progress:value=>{if(status.isConnected&&!failed)status.textContent='تحميل ملف الأرشيف · '+value+'٪';},
    ready:layer=>{
      clearTimeout(timer);
      status.textContent=layer.querySelector('span')?'نص قابل للتحديد · راجع الصورة عند النسخ':'صورة فقط · استخدم تحديد منطقة';
    }});
}
