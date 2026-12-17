import {getEdition} from './editions.js';
import {escapeHTML as esc, recordReading,localDay} from './state.js';
import {speechPanel,mountSpeech} from './speech.js';
import {normalizedRect,moveRect,resizeRect,annotationPopover} from './annotations.js';
import {renderWordLayer,renderOCRLayer,cancelWordLayer,scanSelection} from './pdf-selection.js';
import {documentTools,mountDocumentText,documentRequest,preparePageText} from './documents.js';
import {visiblePages,turnTarget,copyCanvas,curlPage} from './page-turn.js';
import {favoriteButton} from './library.js';
import {mountAudioTools,audioTools} from './audio-tools.js';
import {readerWorkspace,readalongPanel,listeningDock,mountReadListen} from './read-listen.js';
import {mediaCacheName} from './account-scope.js';
import {saveBookOffline} from './offline.js';

let libraryPromise;
const documents=new Map();
const preferences=new Map();
const library=()=>libraryPromise??=import('./vendor/pdfjs/build/pdf.mjs').then(pdf=>{pdf.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdfjs/build/pdf.worker.mjs',import.meta.url).href;return pdf;});
export const draftKey=(id,page)=>`pdf-${id}-${page}`;

function pageQuiz(b,page){
  const source=b.document?.source;
  return source?.studyCorpus&&/^[a-z0-9-]+$/.test(source.corpusId)
    ?'/reading-room/#quiz/'+source.corpusId+'/'+page:null;
}

export function pdfPage(id,page,state){
  const b=getEdition(id);if(!b)return '<div class="empty">This edition is unavailable. <a href="#library">Back to library</a></div>';
  page=Math.trunc(Math.min(b.pages,Math.max(1,Number(page)||state.pdfProgress[id]?.page||1)));
  return `<div class="pdf-heading"><div><a class="back-link" href="#library">← Full books</a><div class="eyebrow">${esc(b.category)} · ${esc(b.year)}</div><h1>${esc(b.title)}</h1><p lang="ar" dir="rtl">${esc(b.arabic)}</p></div><div class="edition-actions">${favoriteButton(b,state)}<a class="btn btn-outline" href="${b.file}" download>Download PDF</a></div></div>
    <div id="pdf-workspace" data-book="${b.id}" data-page="${page}" data-direction="${b.uploaded&&b.document?.language==='eng'?'ltr':'rtl'}" class="pdf-workspace">${readerWorkspace(state.settings)}
    <section class="pdf-main" aria-label="PDF reader">
      <div class="pdf-toolbar" aria-label="Reading controls"><button id="pdf-prev" class="btn btn-outline" ${page===1?'disabled':''} aria-label="Previous PDF page">←</button><form id="pdf-jump"><label for="pdf-page">Page</label><input id="pdf-page" type="number" inputmode="numeric" min="1" max="${b.pages}" value="${page}" aria-label="PDF page number"><span>of ${b.pages}</span><button class="btn btn-outline" type="submit">Go</button></form><button id="pdf-next" class="btn btn-outline" ${page===b.pages?'disabled':''} aria-label="Next PDF page">→</button><label class="zoom-label"><span class="sr-only">Page size</span><select id="pdf-zoom" aria-label="Page size"><option value="fit">Fit page</option><option value="1">Fit width</option><option value="1.25">125%</option><option value="1.5">150%</option><option value="2">200%</option></select></label><button id="reader-focus" class="btn btn-outline" aria-pressed="false" title="Distraction-free reading (F)">Focus mode</button></div>
      <div class="book-tools"><div class="reader-modes" role="group" aria-label="Book layout"><button id="book-spread-mode" class="reader-mode ${state.settings.scanView!=='single'?'active':''}" aria-pressed="${state.settings.scanView!=='single'}">Two pages</button><button id="book-single-mode" class="reader-mode ${state.settings.scanView==='single'?'active':''}" aria-pressed="${state.settings.scanView==='single'}">One page</button></div><button id="pdf-ocr-quality" class="btn btn-outline">OCR options</button><button id="pdf-select-text" class="btn btn-outline">Select text</button><button id="pdf-highlight-mode" class="btn btn-outline" aria-pressed="false">✎ Highlight area</button><label class="highlight-color-label">Ink <select id="pdf-highlight-color" aria-label="Highlight color"><option value="yellow">Honey</option><option value="rose">Rose</option><option value="blue">Sky</option><option value="green">Sage</option><option value="purple">Lavender</option></select></label></div>
      <p id="pdf-word-status" class="reader-help" role="status">Checking selectable text...</p><p id="highlight-help" class="reader-help">Turn with the arrows, swipe, or use ← / →. Choose Highlight area and drag over the scan to mark a passage.</p>
      <div class="pdf-canvas-wrap book-desk" id="pdf-stage" aria-busy="true" tabindex="0" aria-label="Book pages. Left arrow turns forward, right arrow turns back."><p id="pdf-status" role="status">Opening the original PDF…</p><div class="book-spread ${state.settings.scanView==='single'?'single-page':''}"><div class="pdf-leaf active-leaf"><div class="scan-paper"><canvas id="pdf-canvas" role="img" aria-label="Scanned page ${page} of ${esc(b.title)}" hidden></canvas><div id="pdf-word-layer" class="pdf-word-layer" aria-label="Selectable PDF text"></div><div id="pdf-highlights" class="scan-highlights" aria-label="Page highlights"></div><div id="pdf-draw-box" class="scan-draw-box" hidden></div></div><span class="scan-folio" id="pdf-primary-folio">${page} · YOUR OPEN PAGE</span></div><div class="pdf-leaf companion-leaf" ${page===b.pages?'hidden':''}><button id="companion-page" class="companion-page" aria-label="Focus page ${page+1} to annotate it"><canvas id="pdf-companion" role="img" aria-label="Scanned page ${page+1}" hidden></canvas></button><span class="scan-folio" id="pdf-companion-folio">${page+1} · CLICK TO STUDY</span></div></div></div>
      <div class="book-navigation"><button id="reader-back" class="book-nav-button" aria-label="Previous pages">← <span>Previous</span></button><div class="book-location"><output id="page-readout" aria-live="polite">Page ${page} of ${b.pages}</output><input id="pdf-scrubber" type="range" min="1" max="${b.pages}" value="${page}" aria-label="Browse book pages"></div><button id="reader-forward" class="book-nav-button" aria-label="Next pages"><span>Next</span> →</button></div>
      <div class="pdf-actions"><button id="pdf-bookmark" class="btn btn-outline" aria-pressed="${(state.pdfBookmarks[id]||[]).includes(page)}">${(state.pdfBookmarks[id]||[]).includes(page)?'★ Bookmarked':'☆ Bookmark page'}</button><button id="pdf-read" class="btn btn-dark">Mark page studied</button>${pageQuiz(b,page)?`<a id="pdf-page-quiz" class="btn btn-dark" target="_blank" rel="noopener" href="${pageQuiz(b,page)}">3 comprehension questions · Arabic reader</a>`:''}<button id="pdf-build-quiz" class="btn btn-outline">Build quiz from this page</button><button id="pdf-progress-quiz" class="btn btn-outline">Quiz my studied pages</button><button id="pdf-create-card" class="btn btn-outline">Create quiz card</button><button id="pdf-offline" class="btn btn-outline">Save book offline</button></div><p id="pdf-download-status" class="reader-help" role="status"></p>
      <p class="reader-help">Page numbers include covers. Mark areas on the original, or select words in the readable text below. Corrections change your text copy and preserve the PDF.</p>
      ${readalongPanel()}
      <details class="pdf-provenance"><summary>Edition, source & accessibility</summary><p>${esc(b.credit)}. ${esc(b.rights)}</p><p>Extracted text supports selection and screen readers. OCR is unverified until you review it against the original. Complex layouts and Arabic diacritics may contain recognition errors.</p><a href="${b.source}" target="_blank" rel="noopener noreferrer">View original source ↗</a></details>
    </section>
    <aside class="pdf-sidebar" data-tab="notes" aria-label="Study tools"><div class="study-tabs" role="tablist" aria-label="Study tools"><button id="study-notes-tab" role="tab" aria-selected="true" aria-controls="reader-notes-panel">Notes</button><button id="study-listen-tab" role="tab" aria-selected="false" aria-controls="reader-listen-panel">Listen</button></div><section class="side-panel" id="reader-notes-panel" role="tabpanel" aria-labelledby="study-notes-tab"><div class="eyebrow">YOUR REFLECTIONS</div><h2 id="pdf-notes-title">Notes on page ${page}</h2><div id="pdf-note-anchor" class="note-anchor" hidden><span>Note linked to selected highlight</span><button id="pdf-unlink-highlight" aria-label="Unlink selected highlight">×</button></div><label for="pdf-note">Your note</label><textarea id="pdf-note" rows="6" maxlength="50000" placeholder="Write a reflection, question or reminder…">${esc(state.drafts[draftKey(id,page)]||'')}</textarea><small id="pdf-draft-status" role="status">${state.drafts[draftKey(id,page)]?'Draft recovered on this device.':'Drafts save on this device as you type.'}</small><div class="pdf-note-buttons"><button id="pdf-save-note" class="btn btn-dark">Save note</button><button id="pdf-cancel-edit" class="btn btn-outline" hidden>Cancel edit</button></div><div id="pdf-notes"></div><h3>Page highlights</h3><div id="pdf-highlight-list"></div></section>
    <section class="side-panel" id="reader-bookmarks-panel"><h2>Bookmarked pages</h2><div id="pdf-bookmarks"></div></section>
    <div id="reader-listen-panel" role="tabpanel" aria-labelledby="study-listen-tab" hidden>${speechPanel(state.settings,state.drafts['tts-book-'+id]??state.drafts['tts-pdf-'+id+'-'+page]??'',true)}
    <section class="side-panel pdf-audio"><div class="eyebrow">LISTEN ALONG</div><h2>${b.tracks.length?'Arabic audiobook':'Audio availability'}</h2>${b.tracks.length?`<label for="pdf-track">Chapter recording</label><select id="pdf-track">${b.tracks.map(t=>`<option value="${t.id}">${t.title}</option>`).join('')}</select><audio id="book-audio" controls preload="metadata" aria-label="Arabic audiobook player"></audio>${audioTools(state.settings)}<p id="book-audio-status" role="status"></p><button id="audio-offline" class="btn btn-outline">Save audio offline · 16 MB</button><p>${b.audioNotice}</p><a href="${b.audioSource}" target="_blank" rel="noopener noreferrer">${b.audioCredit} ↗</a>`:'<p>No recorded audiobook is bundled for this document. Extract and review page text, then use VoiceTut to generate narration.</p><a href="#excerpts" class="text-link">Open narrated study excerpts →</a>'}</section>
    </div></aside>${documentTools(b,page)}${listeningDock(b)}</div>`;
}

export function mountPdf({getState,update,notice,go,draftCache=new Map()}){
  const area=document.getElementById('pdf-workspace');if(!area)return()=>{};
  const b=getEdition(area.dataset.book),rtl=area.dataset.direction!=='ltr';
  let pageNumber=Number(area.dataset.page),key=draftKey(b.id,pageNumber);
  const prefs=preferences.get(b.id)||{zoom:'fit',focus:false,tab:'notes',ink:'yellow'};preferences.set(b.id,prefs);
  const $=id=>area.querySelector('#'+id);
  const abort=new AbortController(), options={signal:abort.signal};
  let editKey='pdf-edit-'+b.id+'-'+pageNumber;
  let disposed=false,pdfDocument=null,editing=draftCache.get(editKey)??getState().drafts[editKey]??null,zoom=prefs.zoom,pdfPageObject=null;
  const tasks=new Set(),preparedPages=new Map();let drawVersion=0,turning=false,queuedPage=null,hasRendered=false;
  if(!getState().notes.some(n=>n.id===editing&&n.pdfId===b.id&&n.page===pageNumber))editing=null;
  $('pdf-note').value=draftCache.get(key)??getState().drafts[key]??'';
  if(editing){$('pdf-save-note').textContent='Update note';$('pdf-cancel-edit').hidden=false;}
  const on=(id,event,fn)=>$(id)?.addEventListener(event,fn,options);
  let speech=mountSpeech({area:area.querySelector('.speech-panel'),getState,update,notice,draftId:'tts-book-'+b.id,draftCache});
  $('pdf-prev').textContent=rtl?'\u2192':'\u2190';$('pdf-next').textContent=rtl?'\u2190':'\u2192';
  $('reader-back').innerHTML=(rtl?'\u2192':'\u2190')+' <span>Previous</span>';$('reader-forward').innerHTML='<span>Next</span> '+(rtl?'\u2190':'\u2192');
  $('pdf-stage').setAttribute('aria-label',rtl?'Book pages. Left arrow turns forward, right arrow turns back.':'Book pages. Right arrow turns forward, left arrow turns back.');
  const isSpread=()=>getState().settings.scanView!=='single'&&area.querySelector('.pdf-main').clientWidth>=620;
  const navigate=p=>{if(!turning&&Number.isInteger(p)&&p>=1&&p<=b.pages&&p!==pageNumber)go(`pdf/${b.id}/${p}`);};
  const step=direction=>navigate(turnTarget(pageNumber,b.pages,isSpread(),direction));
  on('pdf-prev','click',()=>step(-1));on('pdf-next','click',()=>step(1));
  on('reader-back','click',()=>step(-1));on('reader-forward','click',()=>step(1));
  on('companion-page','click',()=>navigate(visiblePages(pageNumber,b.pages,isSpread()).find(p=>p!==pageNumber)));
  on('pdf-jump','submit',e=>{e.preventDefault();const p=Number($('pdf-page').value);if(p<1||p>b.pages||!Number.isInteger(p)){notice(`Choose a page from 1 to ${b.pages}.`);return;}navigate(p);});
  on('pdf-scrubber','input',()=>{$('page-readout').textContent=`Go to page ${$('pdf-scrubber').value}`;});
  on('pdf-scrubber','change',()=>navigate(Number($('pdf-scrubber').value)));
  on('pdf-stage','keydown',e=>{if(['ArrowLeft','PageDown','ArrowRight','PageUp','Home','End'].includes(e.key)){e.preventDefault();if(e.key==='Home')navigate(1);else if(e.key==='End')navigate(b.pages);else step([rtl?'ArrowLeft':'ArrowRight','PageDown'].includes(e.key)?1:-1);}});
  const setTab=tab=>{prefs.tab=tab;area.querySelector('.pdf-sidebar').dataset.tab=tab;$('reader-notes-panel').hidden=tab!=='notes';$('reader-bookmarks-panel').hidden=tab!=='notes';$('reader-listen-panel').hidden=tab!=='listen';for(const name of ['notes','listen']){const button=$(`study-${name}-tab`);button.setAttribute('aria-selected',String(tab===name));button.tabIndex=tab===name?0:-1;}};
  for(const name of ['notes','listen'])on(`study-${name}-tab`,'click',()=>setTab(name));
  area.querySelector('.study-tabs').addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const tab=e.key==='Home'?'notes':e.key==='End'?'listen':prefs.tab==='notes'?'listen':'notes';setTab(tab);$(`study-${tab}-tab`).focus();}},options);
  let focusReturnY=0;
  const focus=enabled=>{const wasEnabled=document.body.classList.contains('reader-focus');if(enabled&&!wasEnabled)focusReturnY=scrollY;prefs.focus=enabled;document.body.classList.toggle('reader-focus',enabled);$('reader-focus').setAttribute('aria-pressed',String(enabled));$('reader-focus').setAttribute('aria-label',enabled?'Exit focus mode':'Focus mode');$('reader-focus').textContent=enabled?'Exit focus':'Focus mode';if(enabled&&!wasEnabled)scrollTo({top:0,behavior:'instant'});else if(!enabled&&wasEnabled)scrollTo({top:focusReturnY,behavior:'instant'});requestAnimationFrame(()=>{if(!disposed)draw();});};
  on('reader-focus','click',()=>focus(!prefs.focus));
  document.addEventListener('keydown',e=>{if(e.target.closest('input,textarea,select,[contenteditable=true]'))return;if(e.key==='Escape'&&prefs.focus){e.preventDefault();focus(false);}else if(e.key.toLowerCase()==='f'&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();focus(!prefs.focus);}},options);
  area.addEventListener('midad:listen',()=>{setTab('listen');if(prefs.focus)focus(false);},options);
  $('pdf-zoom').value=String(zoom);$('pdf-highlight-color').value=prefs.ink;
  on('pdf-highlight-color','change',()=>{prefs.ink=$('pdf-highlight-color').value;});setTab(prefs.tab);
  let swipeStart=null,panStart=null;
  on('pdf-stage','pointerdown',e=>{
    if(marking||e.button!==0||e.target.closest('.pdf-word-layer'))return;
    if(zoom!=='fit'&&zoom>1){if(e.pointerType==='mouse'&&e.target.closest('canvas'))panStart={x:e.clientX,y:e.clientY,left:$('pdf-stage').scrollLeft,top:$('pdf-stage').scrollTop};return;}
    if(!e.target.closest('button'))swipeStart={x:e.clientX,y:e.clientY};
  });
  on('pdf-stage','pointermove',e=>{if(!panStart)return;const dx=e.clientX-panStart.x,dy=e.clientY-panStart.y;if(Math.abs(dx)+Math.abs(dy)<5)return;e.preventDefault();$('pdf-stage').setPointerCapture(e.pointerId);$('pdf-stage').classList.add('is-panning');$('pdf-stage').scrollLeft=panStart.left-dx;$('pdf-stage').scrollTop=panStart.top-dy;});
  on('pdf-stage','pointerup',e=>{panStart=null;$('pdf-stage').classList.remove('is-panning');if(!swipeStart)return;const dx=e.clientX-swipeStart.x,dy=e.clientY-swipeStart.y;swipeStart=null;if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*1.4)step((dx>0?1:-1)*(rtl?1:-1));});
  on('pdf-stage','pointercancel',()=>{swipeStart=null;panStart=null;$('pdf-stage').classList.remove('is-panning');});
  for(const [id,mode] of [['book-spread-mode','spread'],['book-single-mode','single']])on(id,'click',()=>{if(update(s=>{s.settings.scanView=mode;})){$('pdf-stage').querySelector('.book-spread').classList.toggle('single-page',mode==='single');$('book-spread-mode').setAttribute('aria-pressed',String(mode==='spread'));$('book-single-mode').setAttribute('aria-pressed',String(mode==='single'));$('book-spread-mode').classList.toggle('active',mode==='spread');$('book-single-mode').classList.toggle('active',mode==='single');draw();}});
  const failure=()=>notice('Storage is full or unavailable. Your changes were not saved. Export a backup in Settings.');
  let anchorKey='pdf-anchor-'+b.id+'-'+pageNumber;
  let selectedHighlight=draftCache.get(anchorKey)??getState().drafts[anchorKey]??null,marking=false,dragStart=null;
  const pageHighlights=()=>getState().highlights.filter(h=>h.kind==='region'&&h.pdfId===b.id&&h.page===pageNumber);
  if(!getState().highlights.some(h=>h.id===selectedHighlight&&(h.pdfId===b.id&&h.page===pageNumber||h.lessonId===`pdftext-${b.id}-${pageNumber}`)))selectedHighlight=null;
  const paintHighlights=()=>{
    $('pdf-highlights').innerHTML=pageHighlights().flatMap((h,i)=>(h.rects||[h.rect]).map((r,j)=>`<button class="scan-highlight ink-${h.color} annotation-${h.style||'highlight'} ${h.id===selectedHighlight?'selected':''}" data-region-highlight="${h.id}" style="left:${r.x*100}%;top:${r.y*100}%;width:${r.w*100}%;height:${r.h*100}%;opacity:${h.opacity??.45}" aria-label="Highlight ${i+1}: annotation options">${j===0&&!h.rects?'<span class="annotation-resize" data-resize-highlight="'+h.id+'" aria-hidden="true"></span>':''}</button>`)).join('');
    $('pdf-highlight-list').innerHTML=pageHighlights().length?pageHighlights().map((h,i)=>`<div class="highlight-item ink-edge-${h.color}"><button data-region-highlight="${h.id}">Highlight ${i+1} · ${getState().notes.filter(n=>n.highlightId===h.id).length} notes</button><button data-region-delete="${h.id}" aria-label="Remove highlight ${i+1}">Remove</button></div>`).join(''):'<p class="reader-help">Use Highlight area and drag over the original page.</p>';
    $('pdf-note-anchor').hidden=!selectedHighlight;
  };
  const selectHighlight=id=>{selectedHighlight=id;if(id){setTab('notes');if(prefs.focus)focus(false);draftCache.set(anchorKey,id);}else draftCache.delete(anchorKey);update(s=>{if(id)s.drafts[anchorKey]=id;else delete s.drafts[anchorKey];});paintHighlights();};
  const regionEditor=annotationPopover({getState,update,paint:()=>{paintHighlights();area.dispatchEvent(new Event('midad:annotations-changed'));},notice,onDelete:()=>selectHighlight(null),onNote:id=>{selectHighlight(id);$('pdf-note').focus();},context:()=>({pdfId:b.id,page:pageNumber,title:b.title})});
  let nativeSelectionTimer,regionDrag=null;
  document.addEventListener('selectionchange',()=>{clearTimeout(nativeSelectionTimer);nativeSelectionTimer=setTimeout(()=>{const selection=scanSelection($('pdf-word-layer'));if(selection?.quote.trim())regionEditor.create({kind:'region',pdfId:b.id,page:pageNumber,rect:selection.rect,rects:selection.rects,quote:selection.quote},selection.anchor);},80);},options);
  let disposeText=mountDocumentText({b,page:pageNumber,getState,update,notice,draftCache,speech,selectHighlight,go});
  on('pdf-unlink-highlight','click',()=>selectHighlight(null));
  on('pdf-highlight-mode','click',()=>{marking=!marking;$('pdf-highlight-mode').setAttribute('aria-pressed',String(marking));$('pdf-highlights').classList.toggle('drawing',marking);$('pdf-highlights').closest('.scan-paper').classList.toggle('is-marking',marking);regionEditor.hide();$('highlight-help').textContent=marking?'Drag across the words on your open page. Each highlight saves on this device.':'Turn with the arrows, swipe, or use ← / →. Choose Highlight area to mark another passage.';});
  const point=e=>{const r=$('pdf-highlights').getBoundingClientRect();return {x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height};};
  const drawBox=r=>{const box=$('pdf-draw-box');box.hidden=false;box.style.cssText=`left:${r.x*100}%;top:${r.y*100}%;width:${r.w*100}%;height:${r.h*100}%`;};
  on('pdf-highlights','pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return;
    const mark=e.target.closest('[data-region-highlight]');
    if(!marking&&mark){
      const h=pageHighlights().find(h=>h.id===mark.dataset.regionHighlight);if(!h)return;
      const bounds=mark.getBoundingClientRect();selectHighlight(h.id);regionEditor.open(h.id,bounds);
      if(!h.rects){e.preventDefault();regionDrag={id:h.id,start:point(e),rect:{...h.rect},resize:!!e.target.closest('[data-resize-highlight]'),node:$('pdf-highlights').querySelector('[data-region-highlight="'+h.id+'"]'),moved:false};$('pdf-highlights').setPointerCapture(e.pointerId);}
      return;
    }
    if(!marking)return;e.preventDefault();regionEditor.hide();dragStart=point(e);$('pdf-highlights').setPointerCapture(e.pointerId);drawBox(normalizedRect(dragStart,dragStart));
  });
  on('pdf-highlights','pointermove',e=>{
    if(dragStart)drawBox(normalizedRect(dragStart,point(e)));
    if(regionDrag){const p=point(e),dx=p.x-regionDrag.start.x,dy=p.y-regionDrag.start.y;if(Math.abs(dx)+Math.abs(dy)<.002)return;regionDrag.moved=true;regionEditor.hide();const r=regionDrag.resize?resizeRect(regionDrag.rect,dx,dy):moveRect(regionDrag.rect,dx,dy);regionDrag.next=r;regionDrag.node.style.left=r.x*100+'%';regionDrag.node.style.top=r.y*100+'%';regionDrag.node.style.width=r.w*100+'%';regionDrag.node.style.height=r.h*100+'%';}
  });
  on('pdf-highlights','pointerup',e=>{
    if(regionDrag){const d=regionDrag;regionDrag=null;if(d.moved&&d.next){regionEditor.record(d.id);if(update(s=>{const h=s.highlights.find(h=>h.id===d.id);if(h)h.rect=d.next;}))paintHighlights();}const mark=$('pdf-highlights').querySelector('[data-region-highlight="'+d.id+'"]');if(mark)regionEditor.open(d.id,mark.getBoundingClientRect());return;}
    if(!dragStart)return;const rect=normalizedRect(dragStart,point(e));dragStart=null;$('pdf-draw-box').hidden=true;if(rect.w<.005||rect.h<.005)return;
    const id=crypto.randomUUID();regionEditor.record(id);if(update(s=>{s.highlights.push({id,kind:'region',pdfId:b.id,page:pageNumber,rect,color:$('pdf-highlight-color').value,style:'highlight',opacity:.45,createdAt:new Date().toISOString()});})){selectHighlight(id);const mark=$('pdf-highlights').querySelector('[data-region-highlight="'+id+'"]');regionEditor.open(id,mark.getBoundingClientRect());marking=false;$('pdf-highlight-mode').setAttribute('aria-pressed','false');$('pdf-highlights').classList.remove('drawing');$('pdf-highlights').closest('.scan-paper').classList.remove('is-marking');$('highlight-help').textContent='Click a saved highlight to change or remove it. Choose Highlight area to add another.';notice('Highlight saved. Click it to edit or remove it.');}else failure();
  });
  on('pdf-highlights','pointercancel',()=>{dragStart=null;regionDrag=null;$('pdf-draw-box').hidden=true;paintHighlights();});
  const saveDraft=()=>{const text=$('pdf-note').value;draftCache.set(key,text);if(editing)draftCache.set(editKey,editing);else draftCache.delete(editKey);const ok=update(s=>{s.drafts[key]=text;if(editing)s.drafts[editKey]=editing;else delete s.drafts[editKey];});$('pdf-draft-status').textContent=ok?'Draft saved on this device.':'Draft not saved — storage unavailable. Keep this page open and copy your text.';return ok;};
  on('pdf-note','input',saveDraft);
  const refreshNotes=()=>{
    const notes=getState().notes.filter(n=>n.pdfId===b.id&&n.page===pageNumber);
    $('pdf-notes').innerHTML=notes.length?notes.slice().reverse().map(n=>`<article class="note-card"><small>${new Date(n.updatedAt||n.createdAt).toLocaleDateString()}${n.highlightId?' · linked to a highlight':''}</small><p dir="auto">${esc(n.text)}</p><div class="note-actions"><button data-pdf-edit="${n.id}">Edit</button><button data-pdf-delete="${n.id}">Delete</button></div></article>`).join(''):'<p class="reader-help">No saved notes on this page yet.</p>';
    paintHighlights();
    const marks=getState().pdfBookmarks[b.id]||[];
    $('pdf-bookmarks').innerHTML=marks.length?marks.slice().sort((a,b)=>a-b).map(p=>`<a class="page-chip" href="#pdf/${b.id}/${p}" aria-label="Bookmarked page ${p}">${p}</a>`).join(''):'<p class="reader-help">Bookmark a page to return to it quickly.</p>';
  };
  area.addEventListener('midad:annotations-changed',refreshNotes,options);
  const resetEdit=()=>{editing=null;$('pdf-save-note').textContent='Save note';$('pdf-cancel-edit').hidden=true;};
  on('pdf-save-note','click',()=>{
    const text=$('pdf-note').value.trim();if(!text){notice('Write a note first.');return;}
    if(!update(s=>{if(editing){const n=s.notes.find(n=>n.id===editing);if(!n)throw Error('This note was changed in another tab.');n.text=text;n.updatedAt=new Date().toISOString();if(selectedHighlight)n.highlightId=selectedHighlight;else delete n.highlightId;}else{s.notes.push({id:crypto.randomUUID(),text,pdfId:b.id,page:pageNumber,lessonId:'',createdAt:new Date().toISOString(),...(selectedHighlight?{highlightId:selectedHighlight}:{})});}delete s.drafts[key];delete s.drafts[editKey];})){failure();return;}
    draftCache.delete(key);draftCache.delete(editKey);
    $('pdf-note').value='';resetEdit();$('pdf-draft-status').textContent='Note saved. Your notes are private to this browser.';refreshNotes();notice('Note saved on page '+pageNumber+'.');
  });
  on('pdf-cancel-edit','click',()=>{if(update(s=>{delete s.drafts[key];delete s.drafts[editKey];})){draftCache.delete(key);draftCache.delete(editKey);$('pdf-note').value='';resetEdit();}});
  area.addEventListener('click',e=>{
    const highlight=e.target.closest('[data-region-highlight]'),remove=e.target.closest('[data-region-delete]');
    if(highlight&&!marking){const bounds=highlight.getBoundingClientRect();selectHighlight(highlight.dataset.regionHighlight);regionEditor.open(highlight.dataset.regionHighlight,bounds);}
    if(remove)regionEditor.remove(remove.dataset.regionDelete,remove.getBoundingClientRect());
    const edit=e.target.closest('[data-pdf-edit]'),del=e.target.closest('[data-pdf-delete]');
    if(edit){if($('pdf-note').value&&!confirm('Replace the current draft with this saved note?'))return;const n=getState().notes.find(n=>n.id===edit.dataset.pdfEdit);if(!n)return;editing=n.id;selectHighlight(n.highlightId||null);$('pdf-note').value=n.text;$('pdf-save-note').textContent='Update note';$('pdf-cancel-edit').hidden=false;saveDraft();$('pdf-note').focus();}
    if(del&&confirm('Delete this note?')){if(update(s=>{s.notes=s.notes.filter(n=>n.id!==del.dataset.pdfDelete);if(editing===del.dataset.pdfDelete)delete s.drafts[editKey];})){if(editing===del.dataset.pdfDelete){draftCache.delete(editKey);resetEdit();}refreshNotes();notice('Note deleted.');}else failure();}
  },options);
  on('pdf-bookmark','click',()=>{if(!update(s=>{const marks=s.pdfBookmarks[b.id]||[];s.pdfBookmarks[b.id]=marks.includes(pageNumber)?marks.filter(p=>p!==pageNumber):[...marks,pageNumber];})){failure();return;}const marked=getState().pdfBookmarks[b.id].includes(pageNumber);$('pdf-bookmark').setAttribute('aria-pressed',String(marked));$('pdf-bookmark').textContent=marked?'★ Bookmarked':'☆ Bookmark page';refreshNotes();});
  on('pdf-read','click',()=>{if(update(s=>recordReading(s,`${b.id}-page-${pageNumber}`))){$('pdf-read').textContent='✓ Studied today';notice('Page added to today’s study activity.');}else failure();});
  on('pdf-progress-quiz','click',()=>go('review/'+b.id));
  if(getState().readingEvents.some(e=>e.id===`${b.id}-page-${pageNumber}`&&e.date===localDay()))$('pdf-read').textContent='✓ Studied today';
  refreshNotes();
  const download=async(files,button,label)=>{
    if(!('caches' in window)){notice('Offline downloads require HTTPS and browser storage.');return;}
    button.disabled=true;const status=$('pdf-download-status');
    try{const cache=await caches.open(mediaCacheName());for(let i=0;i<files.length;i++){if(disposed)return;status.textContent=`Saving ${label}: ${i+1} of ${files.length}…`;const response=await fetch(files[i]);if(!response.ok)throw Error('Download failed. Reconnect and try again.');await cache.put(files[i],response);}status.textContent=`${label} saved on this device. Browser storage can still be cleared; retain a backup.`;button.textContent=`${label} saved offline`;navigator.storage?.persist?.().catch(()=>{});}catch(e){status.textContent=e.name==='QuotaExceededError'?'Not enough storage. Free space and try again.':e.message;}finally{button.disabled=false;}
  };
  on('pdf-create-card','click',async()=>{let quote='';try{quote=(await documentRequest('/'+b.id+'/pages/'+pageNumber,{signal:abort.signal})).text;}catch{}if(!disposed)document.dispatchEvent(new CustomEvent('midad:create-card',{detail:{pdfId:b.id,page:pageNumber,title:b.title,quote}}));});
  on('pdf-build-quiz','click',async()=>{let quote='';try{quote=(await documentRequest('/'+b.id+'/pages/'+pageNumber,{signal:abort.signal})).text;}catch{}if(!disposed)document.dispatchEvent(new CustomEvent('midad:build-quiz',{detail:{pdfId:b.id,page:pageNumber,title:b.title,quote}}));});
  on('pdf-offline','click',async()=>{const button=$('pdf-offline');button.disabled=true;try{await saveBookOffline(b,{signal:abort.signal,onProgress:(n,total)=>{$('pdf-download-status').textContent=`Saving book: ${n} of ${total} files...`;}});if(!disposed){button.textContent='Book saved offline';$('pdf-download-status').textContent='Book and available text saved on this device.';}}catch(error){if(!disposed)$('pdf-download-status').textContent=error.message;}finally{if(!disposed)button.disabled=false;}});
  on('audio-offline','click',()=>download(b.tracks.map(t=>t.file),$('audio-offline'),'Audio'));
  if('caches' in window)caches.open(mediaCacheName()).then(async c=>{if(await c.match(b.file)&&!disposed)$('pdf-offline').textContent='Book saved offline';if(b.tracks.length&&(await Promise.all(b.tracks.map(t=>c.match(t.file)))).every(Boolean)&&!disposed)$('audio-offline').textContent='Audio saved offline';}).catch(()=>{});

  const audio=$('book-audio');
  const disposeAudio=mountAudioTools({area,b,getState,update,notice,signal:abort.signal});
  const disposeReadListen=mountReadListen({area,b,speech,getPage:()=>pageNumber,onMode:mode=>{if(mode==='listen')setTab('listen');else if(mode==='study')setTab('notes');requestAnimationFrame(()=>{if(!disposed)draw();});},prefs,go,notice,signal:abort.signal});
  const renderLeaf=async(number,width)=>{
    const cacheKey=`${number}-${Math.round(width*10)}-${devicePixelRatio}`;
    if(preparedPages.has(cacheKey))return preparedPages.get(cacheKey);
    const work=(async()=>{const page=await pdfDocument.getPage(number),natural=page.getViewport({scale:1}),viewport=page.getViewport({scale:width/natural.width}),ratio=Math.min(devicePixelRatio||1,2),canvas=document.createElement('canvas');
      if(disposed)throw new DOMException('Reader closed','AbortError');
      canvas.width=Math.floor(viewport.width*ratio);canvas.height=Math.floor(viewport.height*ratio);canvas.style.width=viewport.width+'px';canvas.style.height=viewport.height+'px';
      const task=page.render({canvasContext:canvas.getContext('2d'),viewport,transform:ratio===1?null:[ratio,0,0,ratio,0,0]});tasks.add(task);
      try{await task.promise;}finally{tasks.delete(task);}return {canvas,page,number};})();
    preparedPages.set(cacheKey,work);work.catch(()=>preparedPages.delete(cacheKey));
    while(preparedPages.size>8)preparedPages.delete(preparedPages.keys().next().value);
    return work;
  };
  const prepare=async number=>{
    const pages=visiblePages(number,b.pages,isSpread()),originals=await Promise.all(pages.map(p=>pdfDocument.getPage(p))),stage=$('pdf-stage'),style=getComputedStyle(stage);
    const available=Math.max(160,stage.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)),perPage=available/pages.length;
    const aspect=Math.max(...originals.map(p=>{const v=p.getViewport({scale:1});return v.height/v.width;}));
    const width=zoom==='fit'?Math.min(perPage,Math.max(260,innerHeight-250)/aspect):perPage*zoom;
    const rendered=await Promise.all(pages.map(p=>renderLeaf(p,width)));
    return {pages,rendered,width,primary:rendered.find(r=>r.number===number),other:rendered.find(r=>r.number!==number)};
  };
  const transfer=(target,source)=>{target.width=source.width;target.height=source.height;target.style.width=source.style.width;target.style.height=source.style.height;target.getContext('2d').drawImage(source,0,0);target.hidden=false;};
  const pageLayouts=new Map();
  let wordVersion=0;
  const updateWordLayer=async primary=>{
    const version=++wordVersion,number=primary.number,button=$('pdf-select-text');
    try{
      const native=await renderWordLayer({page:primary.page,canvas:$('pdf-canvas'),layer:$('pdf-word-layer'),pdfjs:await library(),signal:abort.signal});
      if(disposed||version!==wordVersion)return;
      if(native){button.textContent='Select text';$('pdf-word-status').textContent='Drag over PDF words to highlight them. Double-click selects a word.';return;}
      let data=pageLayouts.get(number);
      if(!data){try{data=await documentRequest('/'+b.id+'/pages/'+number,{signal:abort.signal});if(data.layout?.spans?.length)pageLayouts.set(number,data);}catch(error){data={layoutError:error.status===404?'This scan needs page recognition before words can be selected.':error.message};}}
      if(disposed||version!==wordVersion)return;
      if(data?.layout?.spans?.length){
        renderOCRLayer({layout:data.layout,canvas:$('pdf-canvas'),layer:$('pdf-word-layer')});
        button.textContent='Select text';$('pdf-word-status').textContent='Drag over recognized words to highlight them. Scan recognition and word alignment can contain errors.';
      }else{button.textContent='Recognize page text';$('pdf-word-status').textContent=data?.layoutError||'This is a scanned page. Recognize its words once to select and highlight directly on the PDF.';}
    }catch(error){if(!disposed&&version===wordVersion)$('pdf-word-status').textContent=error.message;}
  };
  area.addEventListener('midad:page-layout',event=>{
    const {page,data}=event.detail;
    if(data.layout?.spans?.length)pageLayouts.set(page,data);else pageLayouts.delete(page);
    if(page===pageNumber&&pdfPageObject&&hasRendered)updateWordLayer({number:page,page:pdfPageObject});
  },options);
  on('pdf-ocr-quality','click',()=>{
    area.querySelector('[data-workspace-mode=study]').click();if(prefs.focus)focus(false);
    const tools=$('document-tools');tools.querySelector('#extraction-utilities').open=true;
    const localPreview=tools.querySelector('.ocr-compare');if(localPreview)localPreview.open=true;
    tools.scrollIntoView({behavior:'smooth',block:'start'});
  });
  on('pdf-select-text','click',async()=>{
    marking=false;$('pdf-highlight-mode').setAttribute('aria-pressed','false');$('pdf-highlights').classList.remove('drawing');$('pdf-highlights').closest('.scan-paper').classList.remove('is-marking');regionEditor.hide();
    if($('pdf-word-layer').querySelector('span')){getSelection()?.removeAllRanges();$('pdf-stage').focus();notice('Drag across the words on your open PDF page.');return;}
    const number=pageNumber,button=$('pdf-select-text');button.disabled=true;
    try{
      const data=await preparePageText(b,number,{signal:abort.signal,needLayout:true,onProgress:text=>{if(number===pageNumber)$('pdf-word-status').textContent=text;}});
      if(disposed||number!==pageNumber)return;pageLayouts.set(number,data);
      renderOCRLayer({layout:data.layout,canvas:$('pdf-canvas'),layer:$('pdf-word-layer')});
      button.textContent='Select text';$('pdf-word-status').textContent=data.layout?.spans?.length?'Recognized words are ready. Drag to highlight; compare OCR with the scan.':'No words were detected. Try another OCR engine or use Highlight area.';
    }catch(error){if(!disposed&&number===pageNumber)$('pdf-word-status').textContent=error.message;}
    finally{if(!disposed)button.disabled=false;}
  });
  const apply=prepared=>{
    const spread=$('pdf-stage').querySelector('.book-spread');
    spread.dataset.pages=prepared.pages.join(',');
    spread.classList.toggle('single-page',prepared.pages.length===1);spread.classList.toggle('primary-is-second',prepared.other&&prepared.primary.number>prepared.other.number);spread.classList.toggle('primary-on-left',prepared.other&&(rtl?prepared.primary.number>prepared.other.number:prepared.primary.number<prepared.other.number));spread.style.width=prepared.width*prepared.pages.length+'px';
    transfer($('pdf-canvas'),prepared.primary.canvas);$('pdf-canvas').dataset.page=String(prepared.primary.number);pdfPageObject=prepared.primary.page;
    hasRendered=true;
    const companion=spread.querySelector('.companion-leaf');companion.hidden=!prepared.other;
    spread.style.setProperty('--leaf-height',Math.max(...prepared.rendered.map(r=>parseFloat(r.canvas.style.height)))+28+'px');
    if(prepared.other){transfer($('pdf-companion'),prepared.other.canvas);$('pdf-companion').dataset.page=String(prepared.other.number);$('pdf-companion-folio').textContent=`${prepared.other.number} · CLICK TO STUDY`;$('companion-page').setAttribute('aria-label',`Focus page ${prepared.other.number} to annotate it`);$('pdf-companion').setAttribute('aria-label','Scanned page '+prepared.other.number);}
    $('pdf-canvas').setAttribute('aria-label',`Scanned page ${prepared.primary.number} of ${b.title}`);$('pdf-primary-folio').textContent=`${prepared.primary.number} · YOUR OPEN PAGE`;
    $('page-readout').textContent=`${prepared.pages.length>1?'Pages '+prepared.pages.join('–'):'Page '+prepared.pages[0]} of ${b.pages}`;
    $('pdf-scrubber').value=String(pageNumber);$('pdf-scrubber').setAttribute('aria-valuetext',`Page ${pageNumber} of ${b.pages}`);
    $('pdf-stage').classList.toggle('fit-page',zoom==='fit');
    const zoomed=zoom!=='fit'&&zoom>1;$('pdf-stage').dataset.zoomed=String(zoomed);$('pdf-stage').style.touchAction=zoomed?'pan-x pan-y':'pan-y';
    paintHighlights();
    updateWordLayer(prepared.primary);
  };
  const setNavigation=()=>{
    for(const [ids,direction] of [[['pdf-prev','reader-back'],-1],[['pdf-next','reader-forward'],1]]){
      const target=turnTarget(pageNumber,b.pages,isSpread(),direction),pages=visiblePages(target,b.pages,isSpread());
      for(const id of ids){$(id).setAttribute('aria-label',`${direction>0?'Next':'Previous'} ${pages.length===2?'spread, pages '+pages.join(' and '):'page, '+pages[0]}`);$(id).title=$(id).getAttribute('aria-label');}
    }
    for(const id of ['pdf-prev','reader-back'])$(id).disabled=turning||pageNumber===1||!hasRendered;
    for(const id of ['pdf-next','reader-forward'])$(id).disabled=turning||visiblePages(pageNumber,b.pages,isSpread()).at(-1)===b.pages||!hasRendered;
    $('companion-page').disabled=turning;$('pdf-scrubber').disabled=turning;
    const spreadAvailable=area.querySelector('.pdf-main').clientWidth>=620;
    $('book-spread-mode').disabled=!spreadAvailable;$('book-spread-mode').title=spreadAvailable?'Show facing pages':'Two pages are available on wider screens';
    for(const [id,active] of [['book-spread-mode',isSpread()],['book-single-mode',!isSpread()]]){$(id).classList.toggle('active',active);$(id).setAttribute('aria-pressed',String(active));}
  };
  const draw=async()=>{
    if(disposed||!pdfDocument||turning)return;
    const version=++drawVersion;
    try{const prepared=await prepare(pageNumber);if(disposed||version!==drawVersion||turning)return;apply(prepared);$('pdf-status').hidden=true;$('pdf-stage').setAttribute('aria-busy','false');setNavigation();}
    catch(error){if(!disposed&&error.name!=='RenderingCancelledException'){$('pdf-stage').setAttribute('aria-busy','false');$('pdf-status').hidden=false;$('pdf-status').textContent='Could not render this page. Download the PDF above to read it.';}}
  };
  const openPageContext=number=>{
    disposeText();regionEditor.hide();cancelWordLayer($('pdf-word-layer'));
    pageNumber=number;key=draftKey(b.id,number);editKey=`pdf-edit-${b.id}-${number}`;anchorKey=`pdf-anchor-${b.id}-${number}`;
    if($('pdf-page-quiz'))$('pdf-page-quiz').href=pageQuiz(b,number);
    area.dataset.page=String(number);$('pdf-page').value=String(number);$('pdf-notes-title').textContent=`Notes on page ${number}`;
    editing=draftCache.get(editKey)??getState().drafts[editKey]??null;
    if(!getState().notes.some(n=>n.id===editing&&n.pdfId===b.id&&n.page===number))editing=null;
    $('pdf-note').value=draftCache.get(key)??getState().drafts[key]??'';$('pdf-save-note').textContent=editing?'Update note':'Save note';$('pdf-cancel-edit').hidden=!editing;
    $('pdf-draft-status').textContent=$('pdf-note').value?'Draft recovered on this device.':'Drafts save on this device as you type.';
    selectedHighlight=draftCache.get(anchorKey)??getState().drafts[anchorKey]??null;
    if(!getState().highlights.some(h=>h.id===selectedHighlight))selectedHighlight=null;
    const marked=(getState().pdfBookmarks[b.id]||[]).includes(number);$('pdf-bookmark').setAttribute('aria-pressed',String(marked));$('pdf-bookmark').textContent=marked?'★ Bookmarked':'☆ Bookmark page';
    $('pdf-read').textContent=getState().readingEvents.some(e=>e.id===`${b.id}-page-${number}`&&e.date===localDay())?'✓ Studied today':'Mark page studied';
    $('document-tools').outerHTML=documentTools(getEdition(b.id),number);
    disposeText=mountDocumentText({b:getEdition(b.id),page:number,getState,update,notice,draftCache,speech,selectHighlight,go});refreshNotes();
    if(!update(s=>{s.pdfProgress[b.id]={page:number,at:new Date().toISOString()};}))notice('Reading position could not be saved.');
    area.dispatchEvent(new CustomEvent('midad:pagechange'));
  };
  const changePage=async requested=>{
    const number=Math.trunc(Math.max(1,Math.min(b.pages,Number(requested)||1)));
    if(number===pageNumber&&!turning)return;
    if(turning||!pdfDocument||!hasRendered){queuedPage=number;return;}
    turning=true;++drawVersion;setNavigation();$('pdf-stage').setAttribute('aria-busy','true');
    const previous=pageNumber,oldPages=visiblePages(previous,b.pages,isSpread()),forward=number>previous;
    try{
      const prepared=await prepare(number);if(disposed)return;
      const newSpread=prepared.pages.join(',')!==oldPages.join(','),spread=$('pdf-stage').querySelector('.book-spread');
      const oldPrimary=copyCanvas($('pdf-canvas')),oldOther=$('pdf-companion').hidden?null:copyCanvas($('pdf-companion'));
      const oldPrimaryRect=$('pdf-canvas').getBoundingClientRect(),oldOtherRect=$('pdf-companion').getBoundingClientRect();
      const turningNumber=forward?oldPages.at(-1):oldPages[0],front=turningNumber===previous?oldPrimary:oldOther||oldPrimary;
      const pageRect=turningNumber===previous?oldPrimaryRect:oldOtherRect;
      const baseRect=spread.getBoundingClientRect(),rect={left:pageRect.left-baseRect.left,top:pageRect.top-baseRect.top,width:pageRect.width,height:pageRect.height};
      const position={x:scrollX,y:scrollY,top:$('pdf-stage').scrollTop,left:$('pdf-stage').scrollLeft};
      // Both destination leaves are installed together. The curved sheet is a
      // temporary overlay, never a recycled old leaf in the destination spread.
      apply(prepared);
      const back=forward?prepared.rendered[0].canvas:prepared.rendered.at(-1).canvas;
      if(newSpread){area.classList.add('is-turning');await curlPage({container:spread,front,back,rect,hinge:oldPages.length===2?baseRect.width/2:forward===rtl?rect.left+rect.width:rect.left,side:(forward?-1:1)*(rtl?1:-1),signal:abort.signal});}
      if(disposed)return;
      openPageContext(number);apply(prepared);
      $('pdf-stage').scrollTop=position.top;$('pdf-stage').scrollLeft=position.left;
      window.scrollTo({left:position.x,top:position.y,behavior:'instant'});
      if(document.activeElement===document.body)$('pdf-stage').focus({preventScroll:true});
    }catch(error){if(!disposed){notice('The next page could not load. Your current page is still open.');if(!queuedPage)history.replaceState(null,'',`#pdf/${b.id}/${previous}`);try{apply(await prepare(previous));}catch{}}}
    finally{turning=false;area.classList.remove('is-turning');if(!disposed){$('pdf-stage').setAttribute('aria-busy','false');setNavigation();const next=queuedPage;queuedPage=null;if(next!==null&&next!==pageNumber)changePage(next);}}
  };
  on('pdf-zoom','change',()=>{zoom=$('pdf-zoom').value==='fit'?'fit':Number($('pdf-zoom').value);prefs.zoom=zoom;draw();});
  let lastWidth=0,resizeTimer;
  const observer=new ResizeObserver(entries=>{const width=entries[0].contentRect.width;if(Math.abs(width-lastWidth)<2)return;lastWidth=width;clearTimeout(resizeTimer);resizeTimer=setTimeout(draw,120);});observer.observe($('pdf-stage'));
  setNavigation();
  (async()=>{
    try{const pdf=await library();if(disposed)return;
      if(!documents.has(b.id)){const base=new URL('./vendor/pdfjs/',import.meta.url);documents.set(b.id,pdf.getDocument({url:b.file,cMapUrl:base+'cmaps/',cMapPacked:true,standardFontDataUrl:base+'standard_fonts/',wasmUrl:base+'wasm/',isEvalSupported:false}).promise.catch(e=>{documents.delete(b.id);throw e;}));}
      const doc=await documents.get(b.id);if(disposed)return;pdfDocument=doc;pdfPageObject=await doc.getPage(pageNumber);if(disposed)return;await draw();focus(prefs.focus);if(queuedPage!==null){const next=queuedPage;queuedPage=null;changePage(next);}
      if(!update(s=>{s.pdfProgress[b.id]={page:pageNumber,at:new Date().toISOString()};}))notice('Reading position could not be saved. Browser storage is unavailable.');
    }catch(e){if(!disposed){$('pdf-stage').setAttribute('aria-busy','false');$('pdf-status').textContent='Unable to open this PDF. Reconnect and try again, or use Download PDF.';}}
  })();
  const dispose=()=>{regionEditor.dispose();clearTimeout(nativeSelectionTimer);disposeReadListen();disposeAudio();disposed=true;abort.abort();disposeText();speech.dispose();document.body.classList.remove('reader-focus');if(audio){audio.pause();audio.removeAttribute('src');audio.load();}for(const task of tasks)task.cancel();preparedPages.clear();observer.disconnect();clearTimeout(resizeTimer);};
  dispose.navigate=changePage;dispose.isTurning=()=>turning;dispose.bookId=b.id;return dispose;
}
