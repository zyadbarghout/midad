import {escapeHTML as esc} from './state.js';
import {scopedURL,accountHeaders,accountScope} from './account-scope.js';
import {refreshDocuments} from './documents.js';
import {normalizeSearch} from './search-text.js';

export function studyCorpusPage(){
  return `<div class="page-heading"><div class="eyebrow">MIDAD · OPENITI</div>
    <h1>Arabic study editions</h1>
    <p>Choose a book, mark pages studied in the reader, then draft questions from those pages.</p></div>
    <section class="wide-panel">
    <p id="corpus-status" role="status">Checking the prepared library…</p>
    <button id="corpus-add-all" class="btn btn-dark" disabled>Add all study books</button>
    <a class="btn btn-outline" href="/reading-room/" target="_blank" rel="noopener">Open Arabic reader &amp; page quizzes</a>
    <a class="btn btn-outline" href="#library">Open my library</a>
    <a class="btn btn-outline" href="#account">My account</a>
    <p class="reader-help">These study PDFs use new page numbers. We checked word order against the OpenITI transcriptions. Sources, punctuation, diacritics and quiz drafts still need review. Adapted under CC BY-NC-SA 4.0.</p>
    <input id="corpus-search" type="search" dir="auto" class="field" placeholder="Search by title or author" aria-label="Search by title or author">
    </section><div id="corpus-books" class="settings-grid" style="margin-top:20px;overflow-wrap:anywhere"></div>`;
}

export function mountStudyCorpus({notice,go}){
  const events=new AbortController(),signal=events.signal,$=id=>document.getElementById(id);
  const owner=accountScope();
  let books=[],busy=false;
  const request=async(path='',method='GET')=>{
    if(owner!==accountScope())throw Error('The active account changed. Reload your library.');
    const response=await fetch(scopedURL('/api/library/corpus'+path),{method,signal,headers:accountHeaders()});
    const data=await response.json();
    if(response.status===401)throw Error('Sign in or create a local account to add study editions.');
    if(!response.ok)throw Error(data.detail||'The study library is unavailable.');
    return data;
  };
  const pending=()=>books.filter(b=>b.ready&&!b.documentId);
  function draw(){
    const query=normalizeSearch($('corpus-search').value);
    const matches=books.filter(b=>normalizeSearch([b.title,b.author,b.version,b.id].join(' ')).includes(query));
    const remaining=pending().length;
    $('corpus-add-all').disabled=busy||!remaining;
    $('corpus-add-all').textContent=remaining?`Add all remaining books (${remaining})`:'No books to add';
    $('corpus-books').innerHTML=matches.map(b=>`<article class="wide-panel">
      <h2 dir="auto">${esc(b.title)}</h2><p dir="auto">${esc(b.author)}</p>
      <p>${b.ready?`${b.quality.pages} study pages · ${b.quality.words.toLocaleString()} source words checked`:'Preparation is pending'}</p>
      ${b.quality?.sourceIssues?.includes('MISSING_PARTS')?'<p>OpenITI flags missing material in this transcription.</p>':''}
      <details><summary>Edition and provenance</summary><p dir="auto">${esc(b.edition)}</p><p>${esc(b.version)}</p>
      <p>${esc(b.quality?.sourceIssues?.join(', ')||'No assessment recorded')}</p>
      ${b.quality?.unmappedSourceWords?'<p>Some original page references are unavailable.</p>':''}</details>
      ${b.documentId?`<a class="btn btn-dark" href="#pdf/${esc(b.documentId)}/1">Read book</a>
      <a class="btn btn-outline" href="#review/${esc(b.documentId)}">Quiz my studied pages</a>`:
      b.ready?`<button data-add="${esc(b.id)}" class="btn btn-dark" ${busy?'disabled':''}>Add and read</button>`:''}</article>`).join('')||'<p>No matching books.</p>';
  }
  async function add(selected,single=false){
    if(busy||!selected.length)return;
    busy=true;draw();
    try{
      for(const [index,book] of selected.entries()){
        $('corpus-status').textContent=`Adding book ${index+1} of ${selected.length}…`;
        const result=await request('/'+encodeURIComponent(book.id)+'/import','POST');
        if(signal.aborted)return;
        book.documentId=result.document.id;
      }
      await refreshDocuments(signal);
      if(signal.aborted||accountScope()!==owner)return;
      notice('Study books added. Mark a page studied to practice.');
      go(single?'pdf/'+selected[0].documentId+'/1':'library');
    }catch(error){if(!signal.aborted)$('corpus-status').textContent=error.message;}
    finally{busy=false;if(!signal.aborted)draw();}
  }
  request().then(data=>{
    if(signal.aborted)return;
    books=data.books;draw();
    $('corpus-status').textContent=`${data.ready} of ${books.length} editions ready. Existing books and corrections are kept.`;
  }).catch(error=>{if(!signal.aborted)$('corpus-status').textContent=error.message;});
  $('corpus-search').addEventListener('input',draw,{signal});
  $('corpus-add-all').addEventListener('click',()=>add(pending()),{signal});
  $('corpus-books').addEventListener('click',event=>{
    const button=event.target.closest('button[data-add]');
    if(button)add(pending().filter(b=>b.id===button.dataset.add),true);
  },{signal});
  return()=>events.abort();
}
