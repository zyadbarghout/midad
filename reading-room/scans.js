import {renderLeaf,previewText} from './leaf.js';
import {normalizeSearch} from './search-text.js';

const $=id=>document.getElementById(id);
let geometry=null;
const percent=v=>100*v+'%';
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

function readSelection(element){
  const selection=window.getSelection();
  if(!selection?.rangeCount||selection.isCollapsed)return;
  const range=selection.getRangeAt(0);
  if(!element.contains(range.commonAncestorContainer))return;
  const box=element.getBoundingClientRect();
  const rects=Array.from(range.getClientRects()).filter(r=>r.width>1&&r.height>1&&r.width<box.width*.99)
    .map(r=>[(r.left-box.left)/box.width,(r.top-box.top)/box.height,r.width/box.width,r.height/box.height].map(v=>Math.round(v*100000)/100000));
  if(!rects.length)return;
  return {text:selection.toString().trim().slice(0,2000),rects:rects.slice(0,400)};
}

export function printedReader({b,n,r,room,save,esc,pages}){
  const s=b.scan;
  const rows=Promise.resolve(positions(b,n));
  const related=s.study[n-1];
  const study=related||r.page||1;
  if(related)r.page=related;
  const previous=n>1?`<a class="btn" href="${scanLink(b,n-1)}">السابقة</a>`:'';
  const next=n<s.count?`<a class="btn" href="${scanLink(b,n+1)}">التالية</a>`:'';
  const nav=`${previous}<span>${n} / ${s.count}</span>${next}${related?`<a class="btn primary quick" href="#quiz/${b.id}/${study}">أسئلة الدرس</a>`:''}`;
  r.print={...(r.print||{}),page:n};
  r.lastView='scan';
  const file=r.print;
  file.notes??={};file.marks??={};
  save();
  room.innerHTML=`<div class="row heading"><div><a href="#library">المكتبة</a> / ${esc(b.author)}
      <h1>${esc(b.title)}</h1></div>
    <form class="pager" id="jump">${previous}<input id="number" aria-label="صفحة الملف المصوّر" type="number" required min="1" max="${s.count}" value="${n}"> من ${s.count} <button>انتقل</button>${next}</form></div>
    <div class="reading facsimile"><article class="page">
      <div class="row bar"><div class="pager"><button id="smaller" aria-label="تصغير">−</button><button id="fit" title="ملاءمة العرض"></button><button id="larger" aria-label="تكبير">+</button></div>
      <div class="pager"><button id="highlight" title="حدّد النص ثم اضغط هنا" disabled>تظليل</button><button id="area" aria-pressed="false">تحديد منطقة</button>
      <button id="focus" aria-pressed="false">تركيز</button></div></div>
      <div class="row load"><small id="loading" role="status">جارٍ جلب النسخة المصوّرة…</small><a target="_blank" rel="noopener noreferrer" href="${download(s)}#page=${n}">فتح PDF ↗</a></div>
      <div id="paper"><div id="leaf" aria-label="الصفحة المصوّرة ${n}"><span>${esc(b.title)}<br>تحميل الملف · ${Math.ceil(s.bytes/1048576)} م.ب</span></div></div>
      <div class="pager">${nav}</div></article>
      <aside><div class="panel study"><strong>النسخة المصوّرة · ص ${n}</strong>
      <small>${related?'أقرب صفحة في طبعة الدراسة · '+study:'لم نحدّد صفحة مطابقة. اختر صفحة من طبعة الدراسة.'}</small>
      ${related?`<a class="btn primary" href="#quiz/${b.id}/${study}">أسئلة الفهم · درس ${study}</a>`:''}
      <a class="btn" href="${studyLink(b,study)}">طبعة الدراسة · ص ${study}</a>
      <a class="btn" href="#topic/${b.id}">أسئلة حسب الموضوع</a>
      <small>تخصّ الأسئلة صفحات الدرس. المطابقة آلية تقريبية وقد تختلف الطبعات.</small></div>
      <label>ملاحظاتي على الصورة<textarea id="note" dir="auto" rows="4" placeholder="اكتب ملاحظة…">${esc(file.notes[n]||'')}</textarea></label>
      <div id="marks"></div>
      <small>حدّد النص ثم اختر «تظليل»، أو ارسم مستطيلاً عبر «تحديد منطقة». تبقى العلامات والملاحظات في هذا المتصفح.</small>
      <label>بحث في الكتاب<input type="search" id="find" placeholder="ابحث في نص الدراسة"></label><div id="matches"></div>
      <details><summary>الطبعة والمصدر</summary><p dir="auto">${esc(s.file)}</p>
      <a href="${archive(s)}" target="_blank" rel="noopener noreferrer">أرشيف الإنترنت ↗</a>
      <p>هذه النسخة محفوظة لدى أرشيف الإنترنت. ترقيم الصفحات بحسب ملف PDF ويشمل الغلاف. راجع الصورة عند نسخ النص آليًا فقد يخطئ التعرّف على الحروف.</p></details></aside></div>`;
  const leaf=$('leaf');
  $('jump').onsubmit=e=>{e.preventDefault();location.hash=scanLink(b,Number($('number').value));};
  $('note').oninput=e=>{if(e.target.value.trim())file.notes[n]=e.target.value;else delete file.notes[n];save();};
  const go=d=>{if(n+d>0&&n+d<=s.count)location.hash=scanLink(b,n+d);};
  document.onkeydown=e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.target.matches('input,textarea,select'))return;
    if(e.key==='ArrowLeft')go(1);
    if(e.key==='ArrowRight')go(-1);
    if(e.key==='Escape'&&$('area').getAttribute('aria-pressed')==='true')$('area').click();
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
    if(leaf.querySelector('img'))rows.then(text=>previewText(leaf,text));
    save();
  }
  scale();
  for(const [id,d] of [['larger',1],['smaller',-1],['fit',0]])$(id).onclick=()=>{
    file.zoom=d?Math.min(275,Math.max(75,(file.zoom||100)+25*d)):100;scale();
  };
  $('focus').onclick=()=>{
    const active=room.querySelector('.reading').classList.toggle('focused');
    $('focus').setAttribute('aria-pressed',active);$('focus').textContent=active?'إظهار الأدوات':'تركيز';
  };
  function rect(parent,[x,y,w,h]){
    const mark=document.createElement('i');
    Object.assign(mark.style,{left:percent(x),top:percent(y),width:percent(w),height:percent(h)});
    parent.append(mark);return mark;
  }
  function draw(){
    leaf.querySelector('.ink')?.remove();
    const ink=document.createElement('div');ink.className='ink';
    const list=file.marks[n]||[];
    for(const item of list)for(const r of item.rects)rect(ink,r);
    leaf.append(ink);
    $('marks').innerHTML=list.map((item,i)=>`<div class="mark-row"><span>${esc(item.text||'تظليل منطقة')}</span><button data-erase="${i}" aria-label="حذف التظليل ${i+1}">حذف</button></div>`).join('');
    for(const el of $('marks').querySelectorAll('button'))el.onclick=()=>{
      list.splice(Number(el.dataset.erase),1);save();draw();
    };
  }
  function add(mark){
    if(!mark)return;
    (file.marks[n]??=[]).push(mark);
    window.getSelection()?.removeAllRanges();save();draw();
  }
  let pending;
  document.onselectionchange=()=>{
    if(!leaf.isConnected)return;
    pending=readSelection(leaf);$('highlight').disabled=!pending;
  };
  $('highlight').onmousedown=e=>e.preventDefault();
  $('highlight').onclick=()=>add(pending);
  let start,preview;
  $('area').onclick=()=>{
    const drawing=leaf.classList.toggle('drawing');
    $('area').setAttribute('aria-pressed',drawing);
    start=null;preview?.remove();
  };
  function point(e){
    const box=leaf.getBoundingClientRect(),clip=v=>Math.max(0,Math.min(1,v));
    return [clip((e.clientX-box.left)/box.width),clip((e.clientY-box.top)/box.height)];
  }
  function bounds(e){
    const [x,y]=point(e);
    return [Math.min(start[0],x),Math.min(start[1],y),Math.abs(x-start[0]),Math.abs(y-start[1])];
  }
  leaf.onpointerdown=e=>{
    if(!leaf.classList.contains('drawing')||!leaf.querySelector('img,canvas')||!leaf.querySelector('.ink'))return;
    e.preventDefault();start=point(e);leaf.setPointerCapture(e.pointerId);
  };
  leaf.onpointermove=e=>{
    if(!start||!leaf.querySelector('.ink'))return;
    preview?.remove();preview=rect(leaf.querySelector('.ink'),bounds(e));
  };
  leaf.onpointerup=e=>{
    if(!start)return;
    const box=bounds(e);
    if(box[2]>.004&&box[3]>.003)add({rects:[box]});
    $('area').click();
  };
  leaf.onpointercancel=()=>{start=null;preview?.remove();};
  draw();
  const status=$('loading');
  const previewURL='https://archive.org/download/'+s.id+'/'+encodeURIComponent(s.file.replace(/(_text)?\.pdf$/i,''))+'/page/n'+(n-1)+'.jpg';
  let failed=false;
  const previewImage=new Image();
  previewImage.alt='صورة الصفحة '+n;previewImage.referrerPolicy='no-referrer';
  previewImage.onload=()=>{
    if(!leaf.isConnected||leaf.querySelector('canvas'))return;
    leaf.style.aspectRatio=previewImage.naturalWidth+' / '+previewImage.naturalHeight;
    leaf.replaceChildren(previewImage);draw();
    rows.then(text=>{if(leaf.isConnected)previewText(leaf,text);});
  };
  previewImage.onerror=()=>{
    if(previewImage.src===previewURL&&leaf.isConnected&&!leaf.querySelector('canvas'))
      previewImage.src='https://archive.org/download/'+s.id+'/page/n'+(n-1)+'.jpg';
  };
  const timer=setTimeout(()=>{if(leaf.isConnected&&!leaf.querySelector('canvas'))previewImage.src=previewURL;},700);
  renderLeaf('scan-'+b.id,n,leaf,()=>{
    if(!leaf.isConnected)return;
    failed=true;
    status.textContent='تعذّر تحميل ملف الأرشيف. جرّب مجددًا أو افتح طبعة الدراسة.';
    const retry=document.createElement('button');retry.textContent='إعادة المحاولة';retry.onclick=()=>location.reload();
    status.append(' ',retry);
    if(!leaf.querySelector('img'))leaf.querySelector('span')?.replaceChildren('النسخة المصوّرة غير متاحة حاليًا.');
  },{source:s,positions:rows,progress:value=>{if(status.isConnected&&!failed)status.textContent='تحميل ملف الأرشيف · '+value+'٪';},
    ready:layer=>{
      clearTimeout(timer);
      status.textContent=layer.querySelector('span')?'نص قابل للتحديد · راجع الصورة عند النسخ':'صورة فقط · استخدم تحديد منطقة';
      draw();
    }});
}
