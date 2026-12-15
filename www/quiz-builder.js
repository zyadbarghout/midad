import {runtime} from './runtime.js';
import {studyAIRequest} from './study-ai.js';
import {escapeHTML as esc,studiedPdfPages} from './state.js';
import {LESSONS} from './content.js';
import {EDITIONS} from './editions.js';
import {scopedURL,mediaCacheName} from './account-scope.js';
import {accountHeaders} from './account-scope.js';
import {generateQuestions} from './quotation.js';
export {normalizeAnswer,generateQuestions} from './quotation.js';

export function quizBuilderPanel(){
  return `<section class="quiz-builder"><div class="eyebrow">BUILD A QUIZ</div><h2>Practice a passage, a chapter, or your highlights.</h2><p>Generate quotation questions locally, check them beside the source, then take a scored quiz or review with flashcards.</p><form id="quiz-builder-form"><div class="quiz-builder-controls"><label>Source<select id="quiz-source"><option value="excerpts">Six source-based study excerpts · ready offline</option><option value="highlights">My highlighted passages</option><option value="paste">Paste a passage</option>${EDITIONS.map(b=>`<option value="book:${esc(b.id)}">${esc(b.title)}</option>`).join('')}</select></label><label>Generator<select id="quiz-generator"><option value="quotation">Quotation practice - offline</option>${runtime.processing==='browser'?'':'<option value="gemma">Local AI question drafts</option>'}</select></label><label>Practice<select id="quiz-kind"><option value="choice">Multiple-choice quiz</option><option value="recall">Recall cards</option></select></label><label>Questions<select id="quiz-count"><option>1</option><option>3</option><option selected>4</option><option>5</option><option>10</option><option>20</option><option>30</option></select></label></div><div id="quiz-book-range" class="quiz-builder-controls" hidden><label>Practice from<select id="quiz-book-scope"><option value="range">A page range</option><option value="studied">Pages I marked studied</option></select></label><label data-quiz-range>From PDF page<input id="quiz-from" type="number" value="1" min="1" max="100000"></label><label data-quiz-range>Through PDF page<input id="quiz-through" type="number" value="10" min="1" max="100000"></label><label data-quiz-progress hidden>Optional focus<input id="quiz-topic" maxlength="200" dir="auto" placeholder="Words from the studied text"></label><p id="quiz-progress-summary" class="reader-help" data-quiz-progress hidden></p><label class="account-copy"><input id="quiz-reviewed-only" type="checkbox"> Use only text I have checked</label></div><label id="quiz-paste-label" hidden>Passage<textarea id="quiz-paste" maxlength="50000" rows="5" dir="auto" placeholder="Paste text you have checked against its source…"></textarea></label><button class="btn btn-dark" id="quiz-generate">Generate questions</button><p id="quiz-builder-status" role="status" class="reader-help">No API key needed. Questions test the wording of your passage; they do not infer religious rulings.</p></form><div id="quiz-preview"></div></section>`;
}

export function mountQuizBuilder({area,getState,update,go,notice,render,sourceContext={}}){
  const form=area.querySelector('#quiz-builder-form');if(!form)return()=>{};
  const controller=new AbortController(),signal=controller.signal,$=id=>area.querySelector('#'+id);let candidates=[];
  const status=text=>{$('quiz-builder-status').textContent=text;};
  const scopeChange=()=>{
    const studied=$('quiz-book-scope').value==='studied',book=EDITIONS.find(b=>b.id===$('quiz-source').value.slice(5));
    area.querySelectorAll('[data-quiz-range]').forEach(label=>label.hidden=studied);area.querySelectorAll('[data-quiz-progress]').forEach(label=>label.hidden=!studied);
    $('quiz-topic').closest('label').hidden=!studied||$('quiz-generator').value!=='gemma';
    $('quiz-progress-summary').textContent=book?`${studiedPdfPages(getState(),book.id,book.pages).length} pages marked studied. Opening a page does not mark it studied.`:'';
  };
  const sourceChange=()=>{const book=$('quiz-source').value.startsWith('book:');$('quiz-book-range').hidden=!book;$('quiz-paste-label').hidden=$('quiz-source').value!=='paste';candidates=[];$('quiz-preview').innerHTML='';scopeChange();};
  $('quiz-source').addEventListener('change',sourceChange,{signal});
  $('quiz-book-scope').addEventListener('change',scopeChange,{signal});
  $('quiz-generator').addEventListener('change',scopeChange,{signal});
  const preset=typeof location!=='undefined'&&location.hash.match(/^#review\/([\w-]+)$/);
  if(area.id==='main-content'&&preset&&EDITIONS.some(b=>b.id===preset[1])){
    $('quiz-source').value='book:'+preset[1];
    $('quiz-book-scope').value='studied';
    if(runtime.processing==='server')$('quiz-generator').value='gemma';
  }
  sourceChange();
  $('quiz-generator').addEventListener('change',async()=>{if($('quiz-generator').value==='quotation'){status('Quotation practice is available offline.');return;}status('Checking the local model…');try{const data=await studyAIRequest('status',{signal});if(!signal.aborted)status(data.available?data.model+' is ready. Up to 10 questions per request; every draft needs checking.':data.detail);}catch(error){if(!signal.aborted)status(error.message);}},{signal});
  const preview=()=>{
    $('quiz-preview').innerHTML=`<h3>Check your ${candidates.length} questions</h3><p class="reader-help">Compare the quotation with the original, edit any question below, and check each card you want to study. Unchecked cards can be saved as drafts.</p><div class="quiz-candidates">${candidates.map((c,i)=>`<article class="quiz-candidate"><label class="account-copy"><input type="checkbox" data-quiz-verified="${i}" ${c.verified?'checked':''}> ${c.verified?'Use this source-based question':'I checked this question and answer'}</label><label>Question<textarea data-quiz-front="${i}" dir="auto" maxlength="10000">${esc(c.front)}</textarea></label>${c.type==='choice'?`<ol type="A">${c.choices.map((v,index)=>`<li dir="auto">${esc(v)}${index===c.answer?' ✓':''}</li>`).join('')}</ol>`:`<p dir="auto"><b>Answer:</b> ${esc(c.back)}</p>`}<details><summary>${esc(c.title)}${c.page?' · PDF page '+c.page:''} · original quotation</summary><blockquote dir="auto">${esc(c.quote)}</blockquote>${c.pdfId?`<a href="#pdf/${c.pdfId}/${c.page}" target="_blank" rel="noopener">Compare with the original page ↗</a>`:c.lessonId?`<a href="#read/${c.lessonId}" target="_blank" rel="noopener">Open source passage ↗</a>`:''}</details><button type="button" class="text-link" data-quiz-remove="${i}">Remove question</button></article>`).join('')}</div><div class="recall-actions"><button type="button" class="btn btn-dark" data-generated-start>Save checked cards & start</button><button type="button" class="btn btn-outline" data-generated-draft>Save all as drafts</button></div>`;
  };
  form.addEventListener('submit',async event=>{
    event.preventDefault();const source=$('quiz-source').value;let passages=[];$('quiz-generate').disabled=true;status('Preparing questions…');
    candidates=[];$('quiz-preview').replaceChildren();
    try{
      if(source==='excerpts')passages=LESSONS.map(l=>({text:l.arabic,title:l.title,lessonId:l.id,verified:true}));
      if(source==='paste')passages=[{text:$('quiz-paste').value,title:'My checked passage',...sourceContext}];
      if(source==='highlights')passages=(getState().highlights||[]).filter(h=>h.quote?.trim()).map(h=>{const legacy=h.lessonId?.match(/^pdftext-(.+)-(\d+)$/),pdfId=h.pdfId||legacy?.[1],page=h.page||Number(legacy?.[2])||undefined;return {text:h.quote,pdfId,page,lessonId:pdfId?undefined:h.lessonId,title:EDITIONS.find(b=>b.id===pdfId)?.title||'My highlighted passage'};});
      if(source.startsWith('book:')){
        if($('quiz-book-scope').value==='studied'){
          const book=EDITIONS.find(b=>b.id===source.slice(5)),pages=studiedPdfPages(getState(),book.id,book.pages);
          if(!pages.length)throw Error('Mark at least one PDF page studied in the reader before generating a progress quiz.');
          if($('quiz-generator').value==='quotation'){
            const count=Number($('quiz-count').value),type=$('quiz-kind').value;
            const checked=$('quiz-reviewed-only').checked;
            const n=Math.min(pages.length,count);
            const selected=Array.from({length:n},(_,i)=>pages[Math.round(i*(pages.length-1)/Math.max(1,n-1))]);
            const groups=[];
            for(const page of selected){
              const url=scopedURL(`/api/documents/${encodeURIComponent(book.id)}/pages/${page}`);
              let response;
              try{
                response=await fetch(url,{headers:accountHeaders(),signal});
                if(response.status>=500)throw Error('Document service unavailable.');
              }catch(error){
                if(signal.aborted||!('caches' in window))throw error;
                response=await (await caches.open(mediaCacheName())).match(url);
              }
              if(!response?.ok)throw Error('A studied page is unavailable. Reconnect or save this book offline.');
              const saved=await response.json();
              if(saved.text?.trim()&&(!checked||saved.reviewed)){
                groups.push(generateQuestions([{text:saved.text,title:book.title,pdfId:book.id,page}],{count,type}));
              }
            }
            if(signal.aborted)return;
            for(let i=0;i<count&&candidates.length<count;i++){
              for(const group of groups)if(group[i]&&candidates.length<count)candidates.push(group[i]);
            }
            if(!candidates.length)throw Error('No eligible text on the sampled studied pages. Check their text or your reviewed-only filter.');
            preview();status(`${candidates.length} quotation drafts from ${new Set(candidates.map(c=>c.page)).size} of ${pages.length} studied pages. Check each answer before starting.`);return;
          }
          status('Retrieving text from your studied pages and drafting source-linked questions…');
          const data=await studyAIRequest('progress-quiz',{signal,body:{document_id:book.id,pages,topic:$('quiz-topic').value.trim(),reviewed_only:$('quiz-reviewed-only').checked,count:Math.min(10,Number($('quiz-count').value)),type:$('quiz-kind').value}});
          if(signal.aborted)return;candidates=data.cards;preview();status(`${candidates.length} drafts from ${data.usedPages.length} of your ${pages.length} studied pages. Check every answer against its source.`);return;
        }
        const id=source.slice(5),start=Number($('quiz-from').value),end=Number($('quiz-through').value);
        if(!Number.isInteger(start)||!Number.isInteger(end)||start<1||end<start||end-start>=100)throw Error('Choose a range of 1–100 PDF pages.');
        let response,data;
        try{
          response=await fetch(scopedURL(`/api/documents/${encodeURIComponent(id)}/study-passages?`+new URLSearchParams({start,end,reviewed_only:$('quiz-reviewed-only').checked})),{headers:accountHeaders(),signal});
          if(response.status>=500){response=null;throw Error('Document service unavailable.');}
        }
        catch(error){
          if(signal.aborted)throw error;if(!('caches' in window))throw error;
          const cache=await caches.open(mediaCacheName()),saved=[];
          for(let page=start;page<=end;page++){
            if(signal.aborted)return;
            const entry=await cache.match(scopedURL(`/api/documents/${encodeURIComponent(id)}/pages/${page}`));
            if(entry){const text=await entry.json();if(text.text?.trim()&&(!$('quiz-reviewed-only').checked||text.reviewed))saved.push({...text,page});}
          }
          data={title:EDITIONS.find(b=>b.id===id)?.title||'Saved book',passages:saved};
        }
        if(response){data=await response.json();if(!response.ok)throw Error(typeof data.detail==='string'?data.detail:'Book text could not be loaded. Extract the book first.');}
        passages=data.passages.map(p=>({...p,pdfId:id,title:data.title}));
      }
      if(signal.aborted)return;
      if($('quiz-generator').value==='gemma'){
        const sources=passages.filter(p=>p.text?.trim().length>=8).slice(0,20).map(p=>({text:p.text.slice(0,10000),title:(p.title||'My passage').slice(0,240),...(p.pdfId?{pdfId:p.pdfId,page:p.page||1}:p.lessonId?{lessonId:p.lessonId}:{})}));
        if(!sources.length)throw Error('Choose a longer passage or extract more book text first.');
        status('The local model is drafting questions from your passages. This may take a few minutes.');
        const data=await studyAIRequest('quiz',{signal,body:{passages:sources,count:Math.min(10,Number($('quiz-count').value)),type:$('quiz-kind').value}});
        if(signal.aborted)return;candidates=data.cards;
      }else candidates=generateQuestions(passages,{count:Number($('quiz-count').value),type:$('quiz-kind').value});
      if(!candidates.length){$('quiz-preview').innerHTML='';status('No usable passages found. Choose checked pages, extract the book, or paste a passage of at least six words.');return;}
      preview();status(`${candidates.length} questions prepared from ${passages.length} passages. Check them below before starting.`);
    }catch(error){if(!signal.aborted)status($('quiz-generator').value==='gemma'&&$('quiz-book-scope').value==='studied'?error.message+' Choose Quotation practice to review those same pages without AI.':error.message==='Failed to fetch'?'Book text needs the local service. Offline, use saved highlights, the included excerpts, or paste a passage.':error.message);}
    finally{if(!signal.aborted)$('quiz-generate').disabled=false;}
  },{signal});
  area.addEventListener('click',event=>{
    const button=event.target.closest('button');if(!button)return;
    if(button.dataset.quizRemove!==undefined){
      candidates.forEach((c,i)=>{c.front=area.querySelector(`[data-quiz-front="${i}"]`).value.trim();c.verified=area.querySelector(`[data-quiz-verified="${i}"]`).checked;});
      candidates.splice(Number(button.dataset.quizRemove),1);const checked=candidates.map(c=>c.verified);preview();checked.forEach((v,i)=>{area.querySelector(`[data-quiz-verified="${i}"]`).checked=v;});return;
    }
    if(!button.hasAttribute('data-generated-start')&&!button.hasAttribute('data-generated-draft'))return;
    const start=button.hasAttribute('data-generated-start');
    const cards=candidates.map((c,i)=>({...c,front:area.querySelector(`[data-quiz-front="${i}"]`).value.trim(),verified:start&&area.querySelector(`[data-quiz-verified="${i}"]`).checked})).filter(c=>c.front);
    const chosen=cards.filter(c=>c.verified);
    if(start&&!chosen.length){status('Check at least one question against its source before starting.');return;}
    if(start&&getState().recallSession&&!confirm('Replace the saved card session with this quiz?'))return;
    if(update(s=>{
      for(const c of cards){const existing=s.studyCards.find(x=>x.id===c.id);if(!existing)s.studyCards.push(c);else if(c.verified){Object.assign(existing,c);delete s.cardSchedule[c.id];}}
      if(start)s.recallSession={ids:chosen.map(c=>c.id),index:0,revealed:false,choice:null,ratings:[],mode:chosen.every(c=>c.type==='choice')?'quiz':'review'};
    })){notice(start?'Questions saved. Your session saves automatically.':'Draft questions saved. Check them in Manage cards.');if(start)go('cards');else render();}
  },{signal});
  return()=>controller.abort();
}

export function mountPassageQuiz({getState,update,go,notice}){
  let dialog,dispose;
  document.addEventListener('midad:build-quiz',event=>{
    dispose?.();dialog?.remove();const info=event.detail||{};
    dialog=document.createElement('dialog');dialog.className='passage-quiz-dialog';dialog.setAttribute('aria-label','Build a quiz from this passage');
    dialog.innerHTML=`<button class="btn btn-outline" data-close-passage>Close</button>${quizBuilderPanel()}`;document.body.append(dialog);
    dialog.querySelector('#quiz-source').value='paste';dialog.querySelector('#quiz-paste-label').hidden=false;dialog.querySelector('#quiz-paste').value=info.quote||'';
    dialog.querySelector('#quiz-source').closest('label').hidden=true;
    dispose=mountQuizBuilder({area:dialog,getState,update,sourceContext:{...(info.pdfId?{pdfId:info.pdfId,page:info.page||1}:{}),...(info.lessonId?{lessonId:info.lessonId}:{}),title:info.title||'My checked passage'},go:route=>{dialog.close();go(route);},notice,render:()=>dialog.close()});
    dialog.querySelector('[data-close-passage]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{dispose?.();dialog.remove();});dialog.showModal();
  });
  window.addEventListener('midad:account-changing',()=>dialog?.close());
}
