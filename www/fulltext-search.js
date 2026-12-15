import {escapeHTML as esc} from './state.js';
import {scopedURL,accountHeaders,mediaCacheName} from './account-scope.js';
import {normalizeSearch} from './search-text.js';
import {EDITIONS} from './editions.js';

export function passageMatches(text,query,mode='all'){
  const normalized=normalizeSearch(text),words=normalizeSearch(query).split(' ').filter(Boolean);if(!words.length)return false;
  if(mode==='phrase')return (' '+normalized+' ').includes(' '+words.join(' ')+' ');
  const tokens=new Set(normalized.split(' '));
  return mode==='any'?words.some(w=>tokens.has(w)):mode==='prefix'?words.every(w=>[...tokens].some(t=>t.startsWith(w))):words.every(w=>tokens.has(w));
}

async function offlineSearch(query,mode,reviewed,offset,signal){
  if(!('caches' in window))throw Error('Offline search needs saved page text on this device.');
  const cache=await caches.open(mediaCacheName()),requests=await cache.keys(),matches=[];let indexed=0;
  for(const request of requests){
    if(signal.aborted)throw new DOMException('Cancelled','AbortError');
    const match=new URL(request.url).pathname.match(/^\/api\/documents\/([^/]+)\/pages\/(\d+)$/);if(!match)continue;
    const response=await cache.match(request);let data;try{data=await response.json();}catch{continue;}
    if(!data.text?.trim())continue;indexed++;
    if(reviewed&&!data.reviewed||!passageMatches(data.text,query,mode))continue;
    const title=EDITIONS.find(b=>b.id===match[1])?.title||'Saved book';
    const paragraphs=data.text.split(/\n\s*\n/);const paragraph=paragraphs.find(p=>passageMatches(p,query,mode))||data.text;
    matches.push({documentId:match[1],page:Number(match[2]),title,excerpt:paragraph.slice(0,650),reviewed:!!data.reviewed,source:data.source});
  }
  matches.sort((a,b)=>a.title.localeCompare(b.title)||a.page-b.page);
  return {results:matches.slice(offset,offset+20),total:matches.length,indexedPages:indexed,cached:true};
}

export function fulltextPanel(){return `<details class="fulltext-panel"><summary>Search inside all my books</summary><p class="reader-help">Search extracted text across your account library. Arabic vowel marks, alef and ya variants are normalized. Pages awaiting extraction are not searchable.</p><form id="fulltext-form"><label>Words or quotation<input id="fulltext-query" type="search" maxlength="200" dir="auto" required placeholder="النية · طلب العلم · a remembered passage"></label><div class="catalog-search-options"><label>Match<select id="fulltext-mode"><option value="all">All words, any order</option><option value="phrase">Exact phrase</option><option value="any">Any word</option><option value="prefix">Word beginnings</option></select></label><label class="account-copy"><input id="fulltext-reviewed" type="checkbox"> Checked pages only</label><button class="btn btn-dark">Find passages</button></div></form><p id="fulltext-status" role="status"></p><div id="fulltext-results"></div><div class="recall-actions"><button id="fulltext-prev" class="btn btn-outline" hidden>Previous passages</button><button id="fulltext-next" class="btn btn-outline" hidden>More passages</button></div></details>`;}

export function mountFulltextSearch(area){
  const form=area.querySelector('#fulltext-form');if(!form)return()=>{};
  const events=new AbortController(),signal=events.signal,$=id=>area.querySelector('#'+id);let request,offset=0,query='';
  const search=async position=>{
    request?.abort();request=new AbortController();const active=request;offset=position;
    const params=new URLSearchParams({q:query,mode:$('fulltext-mode').value,reviewed_only:$('fulltext-reviewed').checked,limit:20,offset});
    $('fulltext-status').textContent='Searching extracted pages…';$('fulltext-results').setAttribute('aria-busy','true');
    try{
      let response,data;
      try{
        response=await fetch(scopedURL('/api/library/search?'+params),{headers:accountHeaders(),signal:active.signal});
        if(response.status>=500){response=null;throw Error('Document service unavailable.');}
      }
      catch(error){if(active.signal.aborted)throw error;data=await offlineSearch(query,$('fulltext-mode').value,$('fulltext-reviewed').checked,offset,active.signal);}
      if(response){data=await response.json();if(!response.ok)throw Error(typeof data.detail==='string'?data.detail:'Passages could not be searched.');}
      if(active.signal.aborted)return;
      $('fulltext-status').textContent=`${data.total} matching pages · ${data.indexedPages} pages ${data.cached?'saved on this device (offline search)':'indexed'}${data.total?' · results '+(offset+1)+'–'+(offset+data.results.length):''}`;
      $('fulltext-results').innerHTML=data.results.map(r=>`<a class="document-search-result" href="#pdf/${encodeURIComponent(r.documentId)}/${r.page}"><b dir="auto">${esc(r.title)} · PDF page ${r.page}</b><small>${r.reviewed?'Checked text':'Text needs checking'} · ${r.source==='embedded'?'PDF text layer':r.source==='ocr'?'OCR':'Transcription'}</small><p dir="auto">${esc(r.excerpt)}</p></a>`).join('')||'<p>No matching passages. Try Any word or Word beginnings, or extract more pages.</p>';
      $('fulltext-prev').hidden=offset===0;$('fulltext-next').hidden=offset+data.results.length>=data.total;
    }catch(error){if(!active.signal.aborted){$('fulltext-status').textContent=error.message==='Failed to fetch'?'Connect to the local Midad service to search across your books.':error.message;$('fulltext-results').innerHTML='';}}
    finally{if(request===active&&!signal.aborted)$('fulltext-results').removeAttribute('aria-busy');}
  };
  form.addEventListener('submit',event=>{event.preventDefault();query=$('fulltext-query').value.trim();if(query)search(0);},{signal});
  $('fulltext-prev').addEventListener('click',()=>search(Math.max(0,offset-20)),{signal});$('fulltext-next').addEventListener('click',()=>search(offset+20),{signal});
  return()=>{events.abort();request?.abort();};
}
