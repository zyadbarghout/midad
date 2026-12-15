import {escapeHTML as esc} from './state.js';

export function normalizedRect(a,b){
  const clamp=n=>Math.max(0,Math.min(1,n));
  const x1=clamp(a.x),x2=clamp(b.x),y1=clamp(a.y),y2=clamp(b.y);
  return {x:Math.min(x1,x2),y:Math.min(y1,y2),w:Math.abs(x2-x1),h:Math.abs(y2-y1)};
}
export function highlightedText(text,highlights){
  const valid=highlights.filter(h=>h.kind==='text'&&text.slice(h.start,h.end)===h.quote);
  const cuts=[...new Set([0,text.length,...valid.flatMap(h=>[h.start,h.end])])].sort((a,b)=>a-b);
  return cuts.slice(0,-1).map((start,i)=>{const end=cuts[i+1],h=valid.filter(h=>h.start<=start&&h.end>=end).at(-1),part=esc(text.slice(start,end));return h?`<mark tabindex="0" role="button" aria-label="Edit annotation" class="text-highlight ink-${h.color} annotation-${h.style||'highlight'}" style="--annotation-opacity:${h.opacity??.45}" data-text-highlight="${esc(h.id)}">${part}</mark>`:part;}).join('');
}

export function moveRect(rect,dx,dy){return {...rect,x:Math.max(0,Math.min(1-rect.w,rect.x+dx)),y:Math.max(0,Math.min(1-rect.h,rect.y+dy))};}
export function resizeRect(rect,dx,dy){return {...rect,w:Math.max(.008,Math.min(1-rect.x,rect.w+dx)),h:Math.max(.008,Math.min(1-rect.y,rect.h+dy))};}

// A shared selection/editing pattern for excerpts, extracted text and scans.
export function annotationPopover({getState,update,paint,notice,onNote=()=>{},onDelete=()=>{},context=()=>({})}){
  const events=new AbortController(),signal=events.signal,host=document.createElement('div');
  host.className='annotation-popover';host.hidden=true;host.setAttribute('role','toolbar');host.setAttribute('aria-label','Annotation options');
  host.innerHTML=`<div class="annotation-swatches">${[['yellow','Honey'],['rose','Rose'],['blue','Sky'],['green','Sage'],['purple','Lavender']].map(([color,name])=>`<button type="button" class="annotation-swatch ink-${color}" data-ink="${color}" aria-label="${name}" title="${name}"></button>`).join('')}<button type="button" data-annotation-close aria-label="Close annotation options">×</button></div><div class="annotation-options"><label>Mark<select data-annotation-style><option value="highlight">Highlight</option><option value="underline">Underline</option></select></label><label>Opacity<input data-annotation-opacity aria-label="Annotation opacity" type="range" min="15" max="80" value="45"></label></div><div class="annotation-actions"><button data-annotation-save>Highlight</button><button data-annotation-note>Note</button><button data-annotation-card>Make card</button><button data-annotation-copy>Copy</button><button data-annotation-delete>Delete</button><button data-annotation-undo disabled>Undo</button></div><span class="annotation-feedback" role="status"></span>`;
  document.body.append(host);let selected=null,pending=null,undo=[],anchor=null,anchorScroll={x:0,y:0};
  const field=q=>host.querySelector(q),feedback=message=>field('.annotation-feedback').textContent=message;
  const hide=()=>{host.hidden=true;};
  const remove=(id,rect)=>{
    if(!getState().highlights.some(h=>h.id===id))return false;
    remember(id);
    if(!update(s=>{s.highlights=s.highlights.filter(h=>h.id!==id);s.notes.forEach(n=>{if(n.highlightId===id)delete n.highlightId;});})){undo.pop();notice('The highlight could not be removed.');return false;}
    selected=null;pending=null;window.getSelection()?.removeAllRanges();onDelete(id);paint();show(rect||anchor);
    field('[data-annotation-save]').disabled=true;feedback('Highlight removed. Notes kept. Use Undo to restore it.');notice('Highlight removed. Undo is available in annotation options.');return true;
  };
  const remember=(id=selected)=>{const highlights=getState().highlights,index=highlights.findIndex(h=>h.id===id);undo.push({id,index,highlight:index<0?null:structuredClone(highlights[index]),links:getState().notes.filter(n=>n.highlightId===id).map(n=>n.id)});if(undo.length>20)undo.shift();};
  const position=()=>{if(!anchor||host.hidden)return;const width=Math.min(340,innerWidth-20);host.style.width=width+'px';host.style.left=Math.max(10,Math.min(innerWidth-width-10,anchor.left+anchorScroll.x-scrollX+(anchor.width||0)/2-width/2))+'px';const height=host.offsetHeight;host.style.top=Math.max(10,Math.min(innerHeight-height-10,anchor.bottom+anchorScroll.y-scrollY+9))+'px';};
  const show=(rect)=>{anchor=rect;anchorScroll={x:scrollX,y:scrollY};window.dispatchEvent(new CustomEvent('midad:annotation-open',{detail:host}));host.hidden=false;field('[data-annotation-delete]').hidden=!selected;field('[data-annotation-delete]').textContent='Remove highlight';field('[data-annotation-save]').disabled=false;field('[data-annotation-save]').textContent=selected?'Save style':'Highlight';field('[data-annotation-undo]').disabled=!undo.length;feedback('');position();};
  const save=(changes={})=>{
    if(!selected&&!pending)return null;const id=selected||crypto.randomUUID();remember(id);
    const style={color:changes.color||getState().highlights.find(h=>h.id===selected)?.color||'yellow',style:field('[data-annotation-style]').value,opacity:Number(field('[data-annotation-opacity]').value)/100,...changes};
    if(!update(s=>{if(selected){const h=s.highlights.find(h=>h.id===selected);if(h)Object.assign(h,style);}else s.highlights.push({...pending,id,...style,createdAt:new Date().toISOString()});})){undo.pop();notice('The annotation could not be saved.');return null;}
    selected=id;pending=null;window.getSelection()?.removeAllRanges();paint();field('[data-annotation-delete]').hidden=false;field('[data-annotation-delete]').textContent='Remove highlight';field('[data-annotation-save]').textContent='Save style';field('[data-annotation-undo]').disabled=false;feedback('Saved');return id;
  };
  host.addEventListener('pointerdown',e=>{if(e.target.closest('button'))e.preventDefault();},{signal});
  host.addEventListener('click',async e=>{
    const button=e.target.closest('button');if(!button)return;
    if(button.hasAttribute('data-annotation-close'))hide();
    if(button.dataset.ink)save({color:button.dataset.ink});
    if(button.hasAttribute('data-annotation-save'))save();
    if(button.hasAttribute('data-annotation-note')){const id=selected||save();if(id){hide();onNote(id);}}
    if(button.hasAttribute('data-annotation-card')){
      const h=getState().highlights.find(h=>h.id===selected)||pending;
      if(h){document.dispatchEvent(new CustomEvent('midad:create-card',{detail:{...context(),...h,quote:h.quote||''}}));hide();}
    }
    if(button.hasAttribute('data-annotation-copy')){const h=getState().highlights.find(h=>h.id===selected)||pending;try{await navigator.clipboard.writeText(h?.quote||'');feedback(h?.quote?'Copied':'Area has no text. Add a transcription first.');}catch{feedback('Select the text and use your browser Copy command.');}}
    if(button.hasAttribute('data-annotation-delete')&&selected)remove(selected);
    if(button.hasAttribute('data-annotation-undo')){const previous=undo.pop();if(previous){if(update(s=>{s.highlights=s.highlights.filter(h=>h.id!==previous.id);if(previous.highlight)s.highlights.splice(Math.min(previous.index,s.highlights.length),0,previous.highlight);for(const note of s.notes){if(note.highlightId===previous.id)delete note.highlightId;if(previous.links.includes(note.id))note.highlightId=previous.id;}})){paint();hide();notice('Annotation change undone.');}else{undo.push(previous);notice('Undo could not be saved.');}}}
  },{signal});
  field('[data-annotation-style]').addEventListener('change',()=>{if(selected)save();},{signal});
  field('[data-annotation-opacity]').addEventListener('change',()=>{if(selected)save();},{signal});
  field('[data-annotation-opacity]').addEventListener('input',()=>{
    if(!selected)return;const opacity=Number(field('[data-annotation-opacity]').value)/100;
    document.querySelectorAll('[data-region-highlight],[data-text-highlight]').forEach(mark=>{if(mark.dataset.regionHighlight===selected)mark.style.opacity=String(opacity);if(mark.dataset.textHighlight===selected)mark.style.setProperty('--annotation-opacity',String(opacity));});
  },{signal});
  document.addEventListener('pointerdown',e=>{if(!host.contains(e.target)&&!e.target.closest('[data-text-highlight],[data-region-highlight]'))hide();},{signal});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')hide();if(!host.hidden&&selected&&['Delete','Backspace'].includes(e.key)&&!e.target.closest('input,textarea,select,[contenteditable=true]')){e.preventDefault();remove(selected);}},{signal});
  window.addEventListener('midad:annotation-open',e=>{if(e.detail!==host)hide();},{signal});
  window.addEventListener('resize',position,{signal});window.addEventListener('scroll',position,{signal});
  return {
    open(id,rect){selected=id;pending=null;const h=getState().highlights.find(h=>h.id===id);if(!h)return;field('[data-annotation-style]').value=h.style||'highlight';field('[data-annotation-opacity]').value=String((h.opacity??.45)*100);show(rect);},
    create(value,rect){selected=null;pending=value;show(rect);},
    record:remember,hide,remove,
    dispose(){events.abort();host.remove();}
  };
}

export function selectionPopover({element,makeHighlight,...options}){
  const popover=annotationPopover(options),events=new AbortController(),signal=events.signal;let timer;
  const capture=()=>{const selection=selectedTextRange(element);if(selection?.quote.trim())popover.create(makeHighlight(selection),window.getSelection().getRangeAt(0).getBoundingClientRect());};
  document.addEventListener('selectionchange',()=>{clearTimeout(timer);timer=setTimeout(capture,80);},{signal});
  element.addEventListener('pointerup',()=>{clearTimeout(timer);timer=setTimeout(capture,0);},{signal});
  element.addEventListener('click',e=>{const mark=e.target.closest('[data-text-highlight]');if(mark&&!window.getSelection()?.toString()){e.stopImmediatePropagation();popover.open(mark.dataset.textHighlight,mark.getBoundingClientRect());}},{signal,capture:true});
  element.addEventListener('keydown',e=>{const mark=e.target.closest('[data-text-highlight]');if(mark&&['Enter',' '].includes(e.key)){e.preventDefault();e.stopImmediatePropagation();popover.open(mark.dataset.textHighlight,mark.getBoundingClientRect());}},{signal,capture:true});
  return {dispose(){clearTimeout(timer);events.abort();popover.dispose();},popover};
}
export function selectedTextRange(element,selection=window.getSelection()){
  if(!selection||selection.isCollapsed||!selection.rangeCount)return null;
  const range=selection.getRangeAt(0);
  if(!element.contains(range.startContainer)||!element.contains(range.endContainer))return null;
  const before=range.cloneRange();before.selectNodeContents(element);before.setEnd(range.startContainer,range.startOffset);
  const start=before.toString().length,end=start+range.toString().length;
  return {start,end,quote:element.textContent.slice(start,end)};
}
