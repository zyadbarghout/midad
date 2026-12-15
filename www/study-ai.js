import {escapeHTML as esc} from './state.js';
import {scopedURL,accountHeaders} from './account-scope.js';

export async function studyAIRequest(path,{signal,body}={}){
  let response;
  try{response=await fetch(scopedURL('/api/library/ai/'+path),{signal,method:body?'POST':'GET',headers:{'Content-Type':'application/json',...accountHeaders()},...(body?{body:JSON.stringify(body)}:{})});}
  catch(error){if(error.name==='AbortError')throw error;throw Error('Local AI needs the Midad service and Ollama. Quotation practice remains available offline.');}
  const data=await response.json();if(!response.ok)throw Error(typeof data.detail==='string'?data.detail:'The study model could not complete this request.');return data;
}

export function studyAIPanel(){return `<details class="study-ai-panel"><summary>Ask this book · local AI</summary><p class="reader-help">Answers use extracted passages from this book, with quotations linked to their PDF pages. Compare answers with the source.</p><p data-ai-status role="status">Checking local AI…</p><form data-ai-form><label>Your question<input data-ai-question type="text" dir="auto" required minlength="3" maxlength="500" placeholder="Ask about a passage or topic"></label><label class="account-copy"><input data-ai-reviewed type="checkbox" checked> Use only pages I have checked</label><button class="btn btn-outline" data-ai-ask disabled>Ask this book</button></form><div data-ai-answer aria-live="polite"></div></details>`;}

export function mountStudyAI({area,book,signal}){
  const form=area.querySelector('[data-ai-form]');if(!form)return;
  const status=area.querySelector('[data-ai-status]'),button=area.querySelector('[data-ai-ask]'),answer=area.querySelector('[data-ai-answer]');
  studyAIRequest('status',{signal}).then(data=>{if(signal.aborted)return;button.disabled=!data.available;status.textContent=data.available?`${data.model} is ready. Your text stays on the Midad service.`:data.detail;}).catch(error=>{if(!signal.aborted)status.textContent=error.message;});
  form.addEventListener('submit',async event=>{
    event.preventDefault();button.disabled=true;status.textContent='Finding passages and preparing an answer…';answer.replaceChildren();
    try{
      const data=await studyAIRequest('ask',{signal,body:{question:area.querySelector('[data-ai-question]').value.trim(),document_id:book.id,reviewed_only:area.querySelector('[data-ai-reviewed]').checked}});
      if(signal.aborted)return;
      answer.innerHTML=`<p class="study-ai-answer" dir="auto">${esc(data.answer)}</p>${data.citations.map(c=>{const source=data.sources.find(s=>s.id===c.source_id);return source?`<blockquote dir="auto">${esc(c.quote)}<footer><a href="#pdf/${encodeURIComponent(source.documentId)}/${source.page}">${esc(source.title)} · PDF page ${source.page}</a> · ${source.reviewed?'Checked text':'Text needs checking'}</footer></blockquote>`:'';}).join('')}`;
      status.textContent=data.model?`Answer drafted with ${data.model}. Check its quotations below.`:'No supporting passages found.';
    }catch(error){if(!signal.aborted)status.textContent=error.message;}
    finally{if(!signal.aborted)button.disabled=false;}
  },{signal});
}
