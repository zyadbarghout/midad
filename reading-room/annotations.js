// Annotations live above the PDF surface so PDF.js can replace its canvas
// without interrupting an edit. Coordinates are fractions of the printed leaf.
const $=id=>document.getElementById(id);
const colors={gold:'ذهبي',mint:'نعناعي',rose:'وردي',sky:'سماوي'};
const clamp=(v,min=0,max=1)=>Math.max(min,Math.min(max,v));
const unit=v=>Math.round(clamp(v)*100000)/100000;
const pct=v=>(v*100)+'%';
const boxOf=(r,b)=>[unit((r.left-b.left)/b.width),unit((r.top-b.top)/b.height),unit(r.width/b.width),unit(r.height/b.height)];
const icons={
  highlight:'M4 16l9-12 6 5-9 12-6-5ZM5 17l-3 4h7M12 6l6 5',
  area:'M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5M3 11v2m18-2v2M11 3h2m-2 18h2',
  pin:'M4 3h16v12l-6 6H4zM14 21v-6h6M8 8h8m-8 4h5',
  undo:'M16 4l5 5-5 5m5-5H9a6 6 0 0 0 0 12h4',
  focus:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  close:'M6 6l12 12M6 18 18 6',
  fold:'M5 12h14',resize:'M4 9 9 4M4 15 15 4M4 21 21 4',
  grip:'M12 2v20M2 12h20M9 5l3-3 3 3M5 9l-3 3 3 3m14-6 3 3-3 3m-10 7 3 3 3-3',
  next:'m15 6-6 6 6 6',prev:'m9 6 6 6-6 6'
};
export const icon=k=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round"><path d="${icons[k]}"/></svg>`;
export const toolsHTML=`<div class="annotate" role="group" aria-label="أدوات التعليق">
  <button id="highlight" aria-pressed="false" title="حدّد النص أو اسحب القلم فوقه">${icon('highlight')}تظليل</button>
  <button id="area" aria-pressed="false" aria-label="تحديد منطقة" title="تحديد منطقة">${icon('area')}<span>منطقة</span></button>
  <button id="pin" aria-pressed="false" title="أضف ملاحظة على الصفحة">${icon('pin')}ملاحظة</button>
  <div class="colors" role="group" aria-label="لون التظليل والملاحظة">${Object.entries(colors).map(([id,name])=>`<button data-color="${id}" aria-label="${name}" title="${name}"></button>`).join('')}</div>
  <button id="undo" aria-label="تراجع" title="تراجع عن آخر تعديل" disabled>${icon('undo')}</button>
</div>`;

function selectionMark(surface){
  const selection=window.getSelection();
  if(!selection?.rangeCount||selection.isCollapsed)return;
  const range=selection.getRangeAt(0);
  if(!surface.contains(range.commonAncestorContainer))return;
  const box=surface.getBoundingClientRect();
  const rects=Array.from(range.getClientRects()).filter(r=>r.width>1&&r.height>1&&r.width<box.width*.99)
    .map(r=>boxOf(r,box));
  if(rects.length)return {text:selection.toString().trim().slice(0,2000),rects:rects.slice(0,400)};
}

// Split full-line spans into word boxes as well as supporting word-level OCR.
// Group by baseline, then order each line from right to left.
function wordsOn(surface){
  const box=surface.getBoundingClientRect(),words=[];
  for(const span of surface.querySelectorAll('.textLayer span')){
    const node=span.firstChild;
    if(node?.nodeType!==Node.TEXT_NODE)continue;
    for(const match of node.data.matchAll(/\S+/gu)){
      const range=new Range();
      range.setStart(node,match.index);range.setEnd(node,match.index+match[0].length);
      const r=range.getBoundingClientRect();
      if(r.width<1||r.height<1)continue;
      const rect=boxOf(r,box);
      words.push({text:match[0],rect,mid:rect[1]+rect[3]/2});
    }
  }
  const lines=[];
  for(const w of words.sort((a,b)=>a.mid-b.mid)){
    const row=lines.at(-1);
    if(row&&w.mid-row[0].mid<=Math.max(w.rect[3],row[0].rect[3])*.55)row.push(w);
    else lines.push([w]);
  }
  return lines.flatMap(line=>line.sort((a,b)=>b.rect[0]-a.rect[0]));
}
function nearest(words,[x,y]){
  let best=-1,dist=Infinity;
  words.forEach(({rect:[l,t,w,h]},i)=>{
    const dx=Math.max(l-x,0,x-l-w),dy=Math.max(t-y,0,y-t-h);
    const d=dx*dx+5*dy*dy;
    if(dx<.04&&dy<.012&&d<dist){dist=d;best=i;}
  });
  return best;
}
// One highlighter stripe per line, leaving wide gaps and columns untouched.
function stripes(words){
  const stripes=[];
  for(const {rect:[x,y,w,h]} of words){
    const mid=y+h/2,last=stripes.at(-1);
    if(last&&Math.abs(last.mid-mid)<.012&&Math.abs(last.left-x-w)<.035){
      last.left=Math.min(last.left,x);last.right=Math.max(last.right,x+w);
      last.mid=(last.mid*last.count+mid)/(last.count+1);
      last.height=Math.max(h,last.height);last.count++;
    }else stripes.push({left:x,right:x+w,mid,height:h,count:1});
  }
  return stripes.map(({left,right,mid,height})=>{
    const h=clamp(height,.01,.024);
    return [unit(left),unit(mid-h/2),unit(right-left),unit(h)];
  });
}
export function stroke(words,start,end,area){
  const [a,b]=start,[x,y]=end;
  if(!area){
    const from=nearest(words,start),to=nearest(words,end);
    if(from>=0&&to>=0){
      const selected=words.slice(Math.min(from,to),Math.max(from,to)+1);
      return {text:selected.map(w=>w.text).join(' ').slice(0,2000),rects:stripes(selected)};
    }
  }
  // With missing or inaccurate OCR, a horizontal sweep still leaves ink.
  const h=area?Math.abs(y-b):Math.max(.018,Math.abs(y-b));
  if(Math.abs(x-a)<.004||h<.003)return;
  return {rects:[[unit(Math.min(x,a)),unit(clamp((b+y-h)/2,0,1-h)),unit(Math.abs(x-a)),unit(h)]]};
}

export function annotations({file,n,save,esc}){
  const leaf=$('leaf'),surface=$('surface'),ink=$('ink'),pins=$('pins');
  const marks=file.marks[n]??=[];
  file.pins??={};
  const notes=file.pins[n]??=[];
  const undo=[],tools=['highlight','area','pin'];
  let color=Object.hasOwn(colors,file.color)?file.color:'gold';
  let mode='',gesture,pending,words,wordsLayer;
  const hint=$('tool-hint');
  const hints={highlight:'اسحب فوق الكلمات أو انقر على كلمة لتظليلها. اضغط تظليل مجددًا للقراءة.',area:'اسحب مستطيلاً فوق الجزء الذي تريد تظليله.',pin:'انقر في أي مكان على الصفحة لتثبيت ملاحظة.'};
  let hintTimer;
  function tool(id){
    mode=id;gesture=null;
    leaf.classList.toggle('drawing',!!id);
    leaf.dataset.tool=id;
    for(const t of tools)$(t).setAttribute('aria-pressed',t===id);
    hint.textContent=hints[id]||'';
    hint.hidden=!id;
    clearTimeout(hintTimer);
    if(id)hintTimer=setTimeout(()=>{hint.hidden=true;},4600);
    paint();
  }
  function choose(id){
    color=file.color=id;
    for(const el of document.querySelectorAll('[data-color]'))el.setAttribute('aria-pressed',el.dataset.color===id);
    save();
  }
  for(const el of document.querySelectorAll('[data-color]'))el.onclick=()=>choose(el.dataset.color);
  choose(color);
  function paint(draft){
    ink.replaceChildren();
    for(const item of draft?[...marks,draft]:marks){
      for(const [x,y,w,h] of item.rects){
        const rect=document.createElement('i');
        rect.dataset.tint=item.color||'gold';
        Object.assign(rect.style,{left:pct(x),top:pct(y),width:pct(w),height:pct(h)});
        ink.append(rect);
      }
    }
  }
  function remember(reverse){
    undo.push(reverse);if(undo.length>60)undo.shift();
    $('undo').disabled=false;
  }
  $('undo').onclick=()=>{
    if(!undo.length)return;
    undo.pop()();$('undo').disabled=!undo.length;
    refresh();
  };
  function append(list,item){
    list.push(item);
    remember(()=>list.splice(list.indexOf(item),1));refresh();
  }
  function remove(list,i){
    const item=list.splice(i,1)[0];
    remember(()=>list.splice(i,0,item));refresh();
  }
  function listItems(){
    const items=$('marks');
    const count=marks.length+notes.length;
    $('annotationCount').textContent=count;
    items.innerHTML=notes.map((item,i)=>`<div class="mark-row" data-tint="${esc(item.color)}">
      <button data-open="${i}">${icon('pin')}<span>${esc(item.text||'ملاحظة '+(i+1))}</span></button>
      <button data-remove="${i}" aria-label="حذف الملاحظة ${i+1}">${icon('close')}</button></div>`).join('')+
      marks.map((item,i)=>`<div class="mark-row" data-tint="${esc(item.color||'gold')}">
      <button data-locate="${i}">${icon('highlight')}<span>${esc(item.text||'تظليل منطقة')}</span></button>
      <button data-erase="${i}" aria-label="حذف التظليل ${i+1}">${icon('close')}</button></div>`).join('');
    for(const el of items.querySelectorAll('[data-erase]'))el.onclick=()=>remove(marks,+el.dataset.erase);
    for(const el of items.querySelectorAll('[data-remove]'))el.onclick=()=>remove(notes,+el.dataset.remove);
    for(const el of items.querySelectorAll('[data-open]'))el.onclick=()=>openNote(+el.dataset.open);
    for(const el of items.querySelectorAll('[data-locate]'))el.onclick=()=>{
      const index=marks.slice(0,+el.dataset.locate).reduce((sum,m)=>sum+m.rects.length,0);
      const rect=ink.children[index];if(!rect)return;
      rect.scrollIntoView({block:'center',inline:'center'});
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
        rect.animate([{outline:'2px solid #134f3f'},{outline:'2px solid transparent'}],{duration:1300});
    };
  }
  function openNote(i){
    notes[i].closed=false;save();
    const card=pins.children[i];card.classList.remove('closed');
    card.querySelector('.toggle').setAttribute('aria-expanded','true');
    card.querySelector('.toggle').setAttribute('aria-label','طي الملاحظة');
    card.querySelector('textarea').focus({preventScroll:true});
    card.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  function renderNote(item,i){
    const card=document.createElement('div');
    card.className='page-note'+(item.closed?' closed':'');
    card.dataset.tint=item.color;
    card.innerHTML=`<div class="handle">
      <button class="toggle" aria-expanded="${!item.closed}" aria-label="${item.closed?'فتح':'طي'} الملاحظة">${icon('pin')}<span>${i+1}</span>${icon('fold')}</button>
      <button class="move" title="اسحب لنقل الملاحظة" aria-label="نقل الملاحظة">${icon('grip')}</button>
      <button class="delete" aria-label="حذف الملاحظة">${icon('close')}</button></div>
      <textarea dir="auto" aria-label="نص الملاحظة ${i+1}" placeholder="اكتب ملاحظتك…"></textarea>
      <button class="resize" title="اسحب لتغيير الحجم" aria-label="تغيير حجم الملاحظة">${icon('resize')}</button>`;
    pins.append(card);
    const text=card.querySelector('textarea'),toggle=card.querySelector('.toggle');
    text.value=item.text;
    text.oninput=()=>{item.text=text.value;save();listItems();};
    function position(){
      card.style.setProperty('--right',pct(item.right));
      card.style.setProperty('--top',pct(item.top));
      card.style.setProperty('--width',pct(item.w));
      card.style.setProperty('--height',pct(item.h));
    }
    position();
    let moved=false;
    toggle.onclick=e=>{
      if(moved&&e.detail){moved=false;return;}
      if(item.closed){openNote(i);return;}
      item.closed=true;card.classList.add('closed');
      toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','فتح الملاحظة');save();
    };
    text.onkeydown=e=>{if(e.key==='Escape'){toggle.click();toggle.focus();}};
    card.querySelector('.delete').onclick=()=>remove(notes,i);
    for(const handle of [card.querySelector('.resize'),card.querySelector('.move'),toggle]){
      const resize=handle.classList.contains('resize');
      let drag;
      function edit(old,dx,dy){
        const {width:w,height:h}=leaf.getBoundingClientRect();
        const minW=Math.min(152/w,1),minH=Math.min(104/h,1);
        item.right=unit(Math.min(old.right,1-Math.max(old.w,minW)));
        item.top=unit(Math.min(old.top,1-Math.max(old.h,minH)));
        if(item.closed){
          item.right=unit(clamp(old.right-dx/w,0,1-card.offsetWidth/w));
          item.top=unit(clamp(old.top+dy/h,0,1-card.offsetHeight/h));
        }else if(resize){
          item.w=unit(clamp(old.w-dx/w,minW,1-item.right));
          item.h=unit(clamp(old.h+dy/h,minH,1-item.top));
        }else{
          item.right=unit(clamp(item.right-dx/w,0,1-Math.max(old.w,minW)));
          item.top=unit(clamp(item.top+dy/h,0,1-Math.max(old.h,minH)));
        }
        position();
      }
      function snapshot(){const {top,right,w,h}=item;return {top,right,w,h};}
      function commit(old){
        if(!Object.entries(old).some(([k,v])=>v!==item[k]))return;
        remember(()=>Object.assign(item,old));save();
      }
      handle.onpointerdown=e=>{
        if(!e.isPrimary||e.button!==0)return;
        if(handle===toggle){
          moved=false;
          if(!item.closed)return;
        }
        handle.setPointerCapture(e.pointerId);
        drag={id:e.pointerId,x:e.clientX,y:e.clientY,old:snapshot()};
      };
      handle.onpointermove=e=>{
        if(drag?.id!==e.pointerId)return;
        const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
        if(handle===toggle){
          if(!moved&&Math.hypot(dx,dy)<5)return;
          moved=true;
        }
        edit(drag.old,dx,dy);
      };
      handle.onlostpointercapture=()=>{if(drag)commit(drag.old);drag=null;};
      handle.onkeydown=e=>{
        if(handle===toggle&&!item.closed)return;
        const dir={ArrowUp:[0,-10],ArrowDown:[0,10],ArrowRight:[10,0],ArrowLeft:[-10,0]}[e.key];
        if(dir){e.preventDefault();e.stopPropagation();const old=snapshot();edit(old,...dir);commit(old);}
      };
    }
  }
  function refresh(){
    paint();pins.replaceChildren();notes.forEach(renderNote);listItems();save();
  }
  function addNote([x,y]){
    const w=Math.min(.92,232/leaf.clientWidth),h=Math.min(.7,157/leaf.clientHeight);
    append(notes,{right:unit(clamp(1-x-.03,0,1-w)),top:unit(clamp(y-.015,0,1-h)),w,h,color,text:'',closed:false});
    openNote(notes.length-1);
  }
  function highlight(mark){
    window.getSelection()?.removeAllRanges();pending=null;
    append(marks,{...mark,color});
  }
  document.onselectionchange=()=>{
    if(!leaf.isConnected)return;
    pending=selectionMark(surface);
    $('highlight').classList.toggle('has-selection',!!pending);
  };
  for(const id of tools){
    $(id).onpointerdown=e=>{
      // Retain a native text selection while focus moves to the toolbar.
      if(e.isPrimary&&id==='highlight')pending=selectionMark(surface)||pending;
    };
    $(id).onmousedown=e=>e.preventDefault();
    $(id).onclick=()=>{
      const mark=selectionMark(surface)||pending;
      if(id==='highlight'&&mark){highlight(mark);tool('');return;}
      window.getSelection()?.removeAllRanges();tool(mode===id?'':id);
    };
  }
  function point(e){
    const box=leaf.getBoundingClientRect();
    return [unit((e.clientX-box.left)/box.width),unit((e.clientY-box.top)/box.height)];
  }
  // Place on click, after the pointer sequence. On touch screens creating a
  // card on pointerup would send the synthesized click to its collapse button.
  surface.onclick=e=>{
    if(mode!=='pin'||!surface.querySelector('canvas,img'))return;
    const at=point(e);tool('');addNote(at);
  };
  surface.onpointerdown=e=>{
    if(!mode||mode==='pin'||!e.isPrimary||e.button!==0||!surface.querySelector('canvas,img'))return;
    hint.hidden=true;
    e.preventDefault();surface.setPointerCapture(e.pointerId);
    const layer=surface.querySelector('.textLayer');
    if(mode==='highlight'&&(!words||wordsLayer!==layer)){
      wordsLayer=layer;words=wordsOn(surface);
    }
    gesture={id:e.pointerId,start:point(e)};
  };
  surface.onpointermove=e=>{
    if(gesture?.id!==e.pointerId)return;
    const draft=stroke(words,gesture.start,point(e),mode==='area');
    paint(draft&&{...draft,color});
  };
  surface.onpointerup=e=>{
    if(gesture?.id!==e.pointerId)return;
    const {start}=gesture;gesture=null;
    const mark=stroke(words,start,point(e),mode==='area');
    if(mark)highlight(mark);else paint();
    if(mode==='area')tool('');
  };
  surface.onpointercancel=()=>{gesture=null;paint();};
  tool('');notes.forEach(renderNote);listItems();
  return {cancel:()=>tool('')};
}
