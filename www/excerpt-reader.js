import {getLesson,LESSONS} from './content.js';
import {escapeHTML as esc} from './state.js';
import {selectedTextRange,highlightedText,selectionPopover} from './annotations.js';
import {mountSpeech} from './speech.js';

export function excerptPagination(id){
  const i=LESSONS.findIndex(l=>l.id===id);
  return `<nav class="excerpt-pagination" aria-label="Study selection pages">${i>0?`<a href="#read/${LESSONS[i-1].id}">← Previous selection</a>`:'<span>Beginning of selections</span>'}<span>${i+1} / ${LESSONS.length}</span>${i<LESSONS.length-1?`<a href="#read/${LESSONS[i+1].id}">Next selection →</a>`:'<span>End of selections</span>'}</nav>`;
}
export function selectionTools(){return '<div id="selection-tools" class="selection-tools" hidden role="toolbar" aria-label="Selected text actions"><select id="text-highlight-color" aria-label="Text highlight color"><option value="yellow">Honey</option><option value="rose">Rose</option><option value="blue">Sky</option></select><button id="highlight-text" class="btn btn-outline">Highlight</button><button id="highlight-and-note" class="btn btn-dark">Highlight & note</button><button id="speak-selection" class="btn btn-outline">Listen to selection</button></div>';}

export function mountExcerpt({id,getState,update,notice,draftCache}){
  const lesson=getLesson(id),text=document.querySelector('.book-main-text'),side=document.querySelector('.study-side');
  const speech=mountSpeech({area:side?.querySelector('.speech-panel'),getState,update,notice,draftCache});
  if(!lesson||!text)return speech;
  const events=new AbortController(),$=id=>document.getElementById(id),anchorKey='excerpt-anchor-'+id;
  let selection=null,selectedHighlight=getState().drafts[anchorKey]||null;
  const on=(target,event,fn)=>target?.addEventListener(event,fn,{signal:events.signal});
  const highlights=()=>getState().highlights.filter(h=>h.kind==='text'&&h.lessonId===id);
  const anchor=highlightId=>{
    selectedHighlight=highlightId;
    if(!update(s=>{if(highlightId)s.drafts[anchorKey]=highlightId;else delete s.drafts[anchorKey];}))notice('Highlight link could not be saved.');
    $('excerpt-note-anchor').hidden=!highlightId;
  };
  const paint=()=>{
    text.innerHTML=highlightedText(lesson.arabic,highlights());
    $('excerpt-highlights').innerHTML=highlights().length?'<h3>Highlighted passages</h3>'+highlights().map(h=>`<article class="excerpt-highlight-card ink-edge-${h.color}"><blockquote dir="rtl" lang="ar">${esc(h.quote)}</blockquote><div class="highlight-buttons"><button data-annotate-text="${h.id}">Add a note</button><button data-speak-highlight="${h.id}">Listen</button><button data-delete-text="${h.id}">Remove highlight</button></div></article>`).join(''):'';
    $('excerpt-note-anchor').hidden=!selectedHighlight;
  };
  const selectionChanged=()=>{const range=selectedTextRange(text);if(range?.quote.trim()){selection=range;$('selection-tools').hidden=false;}else if(!document.activeElement?.closest('#selection-tools')){$('selection-tools').hidden=true;}};
  on(document,'selectionchange',selectionChanged);
  on($('selection-tools'),'pointerdown',e=>{if(e.target.closest('button'))e.preventDefault();});
  const saveHighlight=note=>{
    if(!selection?.quote.trim())return;
    const highlight={...selection,id:crypto.randomUUID(),kind:'text',lessonId:id,color:$('text-highlight-color').value,createdAt:new Date().toISOString()};
    if(!update(s=>s.highlights.push(highlight))){notice('Highlight could not be saved.');return;}
    anchor(highlight.id);window.getSelection()?.removeAllRanges();selection=null;$('selection-tools').hidden=true;paint();
    if(note)$('note-input').focus();notice(note?'Highlight saved. Write your linked note.':'Highlight saved on this device.');
  };
  on($('highlight-text'),'click',()=>saveHighlight(false));
  on($('highlight-and-note'),'click',()=>saveHighlight(true));
  on($('speak-selection'),'click',()=>{if(selection)speech.speak(selection.quote);});
  on($('excerpt-unlink-highlight'),'click',()=>anchor(null));
  const choose=e=>{
    const mark=e.target.closest('[data-text-highlight]'),note=e.target.closest('[data-annotate-text]'),play=e.target.closest('[data-speak-highlight]'),remove=e.target.closest('[data-delete-text]');
    if((mark&&!window.getSelection()?.toString())||note){anchor(note?.dataset.annotateText||mark.dataset.textHighlight);$('note-input').focus();}
    if(play){const h=highlights().find(h=>h.id===play.dataset.speakHighlight);if(h)speech.speak(h.quote);}
    if(remove)selectionEditor.popover.remove(remove.dataset.deleteText,remove.getBoundingClientRect());
  };
  on(text,'click',choose);on($('excerpt-highlights'),'click',choose);
  on(text,'keydown',e=>{if(['Enter',' '].includes(e.key)&&e.target.dataset.textHighlight){e.preventDefault();anchor(e.target.dataset.textHighlight);$('note-input').focus();}});
  paint();
  const selectionEditor=selectionPopover({element:text,getState,update,paint,notice,context:()=>({lessonId:id,title:lesson.title}),makeHighlight:range=>({kind:'text',lessonId:id,...range}),onDelete:()=>anchor(null),onNote:highlightId=>{anchor(highlightId);$('note-input').focus();}});
  return {speak:speech.speak,dispose(){selectionEditor.dispose();events.abort();speech.dispose();}};
}
