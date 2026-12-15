import {escapeHTML as esc} from './state.js';
import {EDITIONS} from './editions.js';
import {refreshDocuments,rawDocumentRequest} from './documents.js';
import {accountHeaders} from './account-scope.js';
import {accountInfo} from './accounts.js';
import {saveBookOffline} from './offline.js';
import {runtime} from './runtime.js';

export const libraryNav=active=>`<nav class="library-nav" aria-label="Library sections">${[['library','My books'],['discover','Discover books'],['excerpts','Study excerpts'],...(runtime.processing==='server'?[['prototype','Ten-book pilot']]:[])].map(([id,label])=>`<a href="#${id}" ${active===id?'aria-current="page"':''}>${label}</a>`).join('')}</nav>`;
const size=bytes=>bytes?(bytes/1048576).toFixed(1)+' MB':'Size at source';
const preferences={query:'',page:1,provider:'aco',field:'all',match:'all'};
const CORE_CATEGORIES=['all','حديث','فقه','السيرة','قصص الأنبياء','الصحابة'];

export function discoverPage(){
  return `<div class="page-heading"><div class="eyebrow">DISCOVER · ADD · STUDY</div><h1>A library beyond your shelves.</h1><p>Find Islamic and Arabic books from university collections. Choose an edition, keep the original PDF, and make it part of your study.</p></div>${libraryNav('discover')}<section class="catalog-intro"><div><span class="category">OUR PRIMARY SOURCE</span><h2>Classics to begin with. Sources to explore.</h2><p>Selected Islamic works from NYU partner libraries and free PDFs offered by IslamHouse. Check the source, edition, and available volumes before adding them to your account.</p><a href="https://aco.dlib.nyu.edu/about" target="_blank" rel="noopener noreferrer">About the collection ↗</a></div><div class="catalog-intro-note"><b>A good source, with the edition in view.</b><p>Some scans are old or contain marginal commentary. Source availability does not certify a text or its transcription.</p></div></section><div class="core-categories" role="group" aria-label="Selected book subjects"><button id="catalog-essential" class="btn btn-dark">Selected local collection</button>${CORE_CATEGORIES.map(c=>`<button class="btn btn-outline" data-core-category="${c}">${c==='all'?'All subjects':c}</button>`).join('')}</div><p class="catalog-attribution">Search the live NYU catalog for free Arabic PDFs, or Open Library for a wider catalog. These searches query external APIs, including books you have never saved.</p><div class="catalog-source-controls"><label for="catalog-provider">Search source</label><select id="catalog-provider"><option value="all">Both online catalogs</option><option value="aco">NYU ACO - free Arabic PDFs</option><option value="openlibrary">Open Library - worldwide catalog</option></select><button id="catalog-browse-online" class="btn btn-outline">Browse online books</button></div><form id="catalog-search" class="catalog-search"><label for="catalog-query">Search more free books by title, author or subject</label><div><input id="catalog-query" type="search" maxlength="160" placeholder="مثلاً: البيقونية · Hadith · Al-Ghazali" dir="auto"><button class="btn btn-dark">Search books</button></div></form><div class="catalog-search-options"><label>Search in<select id="catalog-field"><option value="all">Everything</option><option value="title">Book title</option><option value="author">Author</option><option value="subject">Subject</option></select></label><label>Match<select id="catalog-match"><option value="all">All words</option><option value="any">Any word</option><option value="phrase">Exact phrase</option></select></label><p class="reader-help">Arabic vowel marks and alef variants are normalized. Search both catalogs to broaden your results.</p></div><div class="catalog-topics" role="group" aria-label="Explore book subjects">${[['hadith','Hadith'],['fiqh','Fiqh & Usul'],['tafsir','Quran & Tafsir'],['Arabic grammar','Arabic language'],['Ghazali','Al-Ghazali']].map(([q,label])=>`<button class="btn btn-outline" data-catalog-query="${q}">${label}</button>`).join('')}<button class="text-link" id="catalog-starters">Starter selection</button></div><div class="section-head"><h2 id="catalog-heading">A starting shelf</h2><p id="catalog-status" role="status">Loading the selected editions…</p></div><div id="catalog-results" class="catalog-grid"></div><div class="catalog-pagination"><button id="catalog-prev" class="btn btn-outline" hidden>← Previous</button><span id="catalog-page"></span><button id="catalog-next" class="btn btn-outline" hidden>Next →</button></div><details class="catalog-other-sources"><summary>Other useful book collections</summary><p><a href="https://waqfeya.net/" target="_blank" rel="noopener noreferrer">Waqfeya ↗</a> has a broad Islamic PDF catalogue. Check each edition's permissions before importing a downloaded file.</p><p><a href="https://shamela.ws/" target="_blank" rel="noopener noreferrer">Shamela ↗</a> is useful for searchable text and references. Text editions may differ from a PDF scan.</p><p><a href="https://openiti.org/" target="_blank" rel="noopener noreferrer">OpenITI ↗</a> supports research with machine-readable Islamicate texts; it is a complementary text source.</p></details><dialog id="catalog-dialog" aria-labelledby="catalog-dialog-title"><div class="catalog-dialog-head"><h2 id="catalog-dialog-title">Edition details</h2><button id="catalog-close" class="btn btn-outline" aria-label="Close edition details">×</button></div><div id="catalog-detail"></div></dialog>`;
}

export function catalogCards(items){
  return items.map(b=>`<article class="catalog-card"><button class="catalog-cover" data-catalog-detail="${b.id}" aria-label="View edition ${esc(b.title)}"><img src="${esc(b.cover)}" alt="Original scan of ${esc(b.title)}" loading="lazy"></button><div class="catalog-card-info"><span class="category">${esc(b.category)}</span>${b.arabic?`<p class="catalog-arabic" lang="ar" dir="rtl">${esc(b.arabic)}</p>`:''}<h3>${esc(b.title)}</h3><p class="catalog-author">${esc(b.author||'Author not listed')}</p><small>${esc(b.provider)}${b.pages?' · '+b.pages+' pages':''}</small><div class="edition-actions"><button class="btn btn-dark" data-catalog-detail="${b.id}">${b.metadataOnly?'View availability':'View edition'}</button><span>${b.metadataOnly?'Catalog record':size(b.pdfs.find(p=>p.quality==='lo')?.bytes)}</span></div></div></article>`).join('');
}

export function coreCards(works){return works.map(work=>`<article class="catalog-card core-work" data-core-id="${work.id}"><button class="catalog-cover" data-core-work="${work.id}" aria-label="View ${esc(work.title)}"><img src="${esc(work.items?.[0]?.cover||'./icon.svg')}" alt="Source edition of ${esc(work.title)}" loading="lazy"></button><div class="catalog-card-info"><span class="category">${esc(work.category)} · ${esc(work.kind)}</span><h3 lang="ar" dir="rtl" class="core-title">${esc(work.title)}</h3><p lang="ar" dir="rtl">${esc(work.author)}</p><p class="core-coverage" lang="ar" dir="rtl">${esc(work.coverage)}</p><small>${work.editions.length} PDF ${work.editions.length===1?'volume':'volumes'} · ${work.items.filter(x=>x.prepared).length} ready on this service</small><button class="btn btn-dark" data-core-work="${work.id}">View & add volumes</button></div></article>`).join('');}

export function mountCatalog({notice,go}){
  const events=new AbortController(),signal=events.signal,$=id=>document.getElementById(id),dialog=$('catalog-dialog');
  let results=[],total=0,selected=null,busy=false,request=null,detailRequest=null,works=[];
  const requestJSON=async(path,options={})=>{
    const response=await fetch('/api/catalog'+path,{...options,signal:options.signal||signal,headers:{'Content-Type':'application/json',...accountHeaders()}});
    if(!response.ok){const body=await response.json().catch(()=>({}));throw Error(body.detail||'The book collection is unavailable. Start Midad and try again.');}
    const result=await response.json();
    if(result.requires_client_import)return (await import('./browser-documents.js')).importOnlinePDF(result,{signal:options.signal||signal,onProgress:text=>{const target=$('catalog-import-status')||$('core-add-status');if(target)target.textContent=text;}},rawDocumentRequest);
    return result;
  };
  const render=items=>{$('catalog-results').innerHTML=catalogCards(items)||'<p class="empty">No matching editions. Try an Arabic title, a shorter name, or a subject.</p>';};
  const essentials=async()=>{
    request?.abort();preferences.query='';preferences.page=1;$('catalog-query').value='';$('catalog-prev').hidden=true;$('catalog-next').hidden=true;$('catalog-page').textContent='';
    $('catalog-heading').textContent='Foundations & reference books';$('catalog-status').textContent='Loading the selected collection…';
    try{const data=await requestJSON('/collection');if(signal.aborted)return;works=data.works;}
    catch{try{works=(await (await fetch('./core-library.json',{signal})).json()).works;}catch{works=[];}}
    if(signal.aborted)return;$('catalog-results').innerHTML=coreCards(works);$('catalog-status').textContent=`${works.length} selected works · Hadith, Fiqh, Seerah, Prophets and Companions. View the edition and volume coverage before adding.`;
  };
  const showWork=work=>{
    selected=null;detailRequest?.abort();$('catalog-detail').innerHTML=`<h3 lang="ar" dir="rtl">${esc(work.title)}</h3><p lang="ar" dir="rtl">${esc(work.author)} · ${esc(work.kind)}</p><p class="core-coverage" lang="ar" dir="rtl">${esc(work.coverage)}</p><div class="core-volume-list">${work.items.map((item,index)=>`<article><div><b>PDF ${index+1} · ${item.pages||'?'} pages</b><p dir="auto">${esc(item.arabic||item.title||item.id)}</p><small>${esc(item.provider||'Source metadata available in edition details')} · ${size(item.storedBytes||item.pdfs?.[0]?.bytes)}</small></div><button class="btn btn-outline" data-catalog-detail="${item.id}">${item.inLibrary?'In my library':'Edition details'}</button></article>`).join('')}</div>${accountInfo.user?`<label class="account-copy"><input id="core-save-offline" type="checkbox" checked> Save these PDFs and available text on this device for offline reading</label><button id="core-add" class="btn btn-dark">Add ${work.editions.length===1?'book':'all '+work.editions.length+' volumes'} to my account</button>`:'<p>Sign in to add these books to your own library and save them offline.</p><a class="btn btn-dark" href="#account">Sign in / create account</a>'}<p id="core-add-status" role="status"></p>`;
    if(!dialog.open)dialog.showModal();
    $('core-add')?.addEventListener('click',async()=>{
      if(busy)return;busy=true;$('core-add').disabled=true;$('catalog-close').disabled=true;const offline=$('core-save-offline').checked;let first=null,offlineFailed=false;
      try{
        for(let index=0;index<work.editions.length;index++){
          $('core-add-status').textContent=`Adding volume ${index+1} of ${work.editions.length}…`;
          const result=await requestJSON('/import',{method:'POST',body:JSON.stringify({id:work.editions[index],quality:'lo'})});
          await refreshDocuments(signal);if(signal.aborted)return;first??=result.document.id;
          if(offline){try{await saveBookOffline(EDITIONS.find(b=>b.id===result.document.id),{signal,onProgress:()=>{$('core-add-status').textContent=`Saving volume ${index+1} of ${work.editions.length} offline…`;}});}catch(error){offlineFailed=true;$('core-add-status').textContent='Added to your account, but offline saving needs a retry: '+error.message;}}
        }
        if(offlineFailed){$('core-add-status').textContent='All volumes are in your account. Some offline copies could not be saved; retry from My library.';const link=document.createElement('a');link.href='#library';link.className='btn btn-outline';link.textContent='Open my library';$('catalog-detail').append(link);}
        else{notice(offline?'Book volumes added to your account and saved offline.':'Book volumes added to your account.');dialog.close();go(`pdf/${first}/1`);}
      }catch(error){if(!signal.aborted){$('core-add-status').textContent=error.message;$('core-add').disabled=false;}}
      finally{busy=false;if(!signal.aborted)$('catalog-close').disabled=false;}
    },{signal});
  };
  const starters=async()=>{
    request?.abort();preferences.query='';preferences.page=1;$('catalog-query').value='';$('catalog-heading').textContent='A starting shelf';
    $('catalog-prev').hidden=true;$('catalog-next').hidden=true;$('catalog-page').textContent='';
    try{const response=await fetch('./catalog-seed.json',{signal});const data=await response.json();if(signal.aborted)return;results=data.items;render(results);$('catalog-status').textContent='Selected source editions · Metadata checked '+data.checkedAt+'. Search to explore the wider collection.';}
    catch(error){if(!signal.aborted)$('catalog-status').textContent='Starter editions could not load. Search the collection above.';}
  };
  const search=async(page=1)=>{
    request?.abort();request=new AbortController();const active=request;signal.addEventListener('abort',()=>active.abort(),{once:true});
    preferences.query=$('catalog-query').value.trim();preferences.page=page;preferences.provider=$('catalog-provider').value;preferences.field=$('catalog-field').value;preferences.match=$('catalog-match').value;
    $('catalog-status').textContent='Searching online catalogs…';$('catalog-results').setAttribute('aria-busy','true');
    try{
      const data=await requestJSON('/search?'+new URLSearchParams({q:preferences.query,page,provider:preferences.provider,field:preferences.field,match:preferences.match}),{signal:active.signal});if(active.signal.aborted)return;
      results=data.items;total=data.total;render(results);$('catalog-heading').textContent=preferences.query?'Search results':'Browse the collection';
      $('catalog-status').textContent=`${total.toLocaleString()} matching volumes from ${data.provider}${data.metadataOnly?' (catalog records; source access varies)':''}${data.warnings?.length?' ? One source is unavailable; showing results from the other.':''}${data.stale?' · Showing saved results; the source is currently unreachable.':''}`;
      $('catalog-page').textContent='Page '+page;$('catalog-prev').hidden=page===1;$('catalog-next').hidden=!(data.hasMore??(page*data.pageSize<total));
    }catch(error){if(!active.signal.aborted){$('catalog-status').textContent=error.message;$('catalog-results').innerHTML='<div class="catalog-error">The online source could not be reached. Retry the search, choose another source, or open the selected collection above.</div>';}}
    finally{if(request===active&&!signal.aborted)$('catalog-results').removeAttribute('aria-busy');}
  };
  const deep=location.hash.split('/');if(deep[1]==='search'){preferences.query=decodeURIComponent(deep.slice(2).join('/'));preferences.page=1;}
  $('catalog-provider').value=preferences.provider;$('catalog-field').value=preferences.field;$('catalog-match').value=preferences.match;
  $('catalog-query').value=preferences.query;
  $('catalog-search').addEventListener('submit',event=>{event.preventDefault();search();},{signal});
  $('catalog-provider').addEventListener('change',()=>search(),{signal});
  for(const id of ['catalog-field','catalog-match'])$(id).addEventListener('change',()=>search(),{signal});
  $('catalog-browse-online').addEventListener('click',()=>{$('catalog-query').value='';search();},{signal});
  $('catalog-starters').addEventListener('click',starters,{signal});
  $('catalog-essential').addEventListener('click',essentials,{signal});
  $('catalog-prev').addEventListener('click',()=>search(preferences.page-1),{signal});$('catalog-next').addEventListener('click',()=>search(preferences.page+1),{signal});
  $('catalog-close').addEventListener('click',()=>{if(!busy)dialog.close();},{signal});
  dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();else detailRequest?.abort();},{signal});
  dialog.addEventListener('close',()=>detailRequest?.abort(),{signal});
  const showDetail=async id=>{
    const external=results.find(x=>x.id===id&&x.metadataOnly);
    if(external){$('catalog-detail').innerHTML=`<h3>${esc(external.title)}</h3><p>${esc(external.author)}</p><p class="reader-help">Open Library catalog record ${external.year?' ? '+external.year:''}. A catalog listing does not guarantee a free PDF. Follow the source to check reading or borrowing availability.</p><a class="btn btn-dark" href="${esc(external.source)}" target="_blank" rel="noopener noreferrer">Check availability at Open Library</a>`;if(!dialog.open)dialog.showModal();return;}
    selected=null;detailRequest?.abort();detailRequest=new AbortController();const active=detailRequest;signal.addEventListener('abort',()=>active.abort(),{once:true});
    $('catalog-detail').innerHTML='<p role="status">Loading edition, download options and source information…</p>';if(!dialog.open)dialog.showModal();
    try{
      const b=await requestJSON('/books/'+id,{signal:active.signal});if(active.signal.aborted)return;selected=b;
      const saved=EDITIONS.find(e=>e.document?.source?.id===id||(id==='columbia_aco003142'&&e.id==='ajurrumiyya-1866'));
      $('catalog-detail').innerHTML=`<p class="catalog-arabic" lang="ar" dir="rtl">${esc(b.arabic)}</p><h3>${esc(b.title)}</h3><p>${esc(b.author)}</p><dl class="edition-metadata"><dt>Library</dt><dd>${esc(b.provider)}</dd><dt>Edition</dt><dd>${esc(b.year||'Date not listed')} · ${b.pages} scan pages</dd><dt>Publisher</dt><dd>${esc(b.publisher||'Not listed')}</dd><dt>Subjects</dt><dd>${b.subjects.map(esc).join(' · ')}</dd><dt>Access</dt><dd>${b.rightsType==='publisher-free-download'?'Free PDF offered by the source; publisher rights retained':'Identified as public domain by the source library'}</dd></dl><a class="text-link" href="${esc(b.source)}" target="_blank" rel="noopener noreferrer">Inspect the original and source record ↗</a>${b.stale?'<p class="reader-help">Saved metadata: the source is currently unreachable. Downloads may need a retry.</p>':''}<label for="catalog-quality">PDF quality</label><select id="catalog-quality">${b.pdfs.map(p=>`<option value="${p.quality}" ${!p.importable?'disabled':''}>${esc(p.label)} · ${size(p.bytes)}${p.importable?'':' · above 100 MB limit'}</option>`).join('')}</select><p class="reader-help">The smaller file uses less space. Choose high resolution when available for finer Arabic type. Preview the scan at its source before adding it. Text recognition and narration are available after import.</p><label class="account-copy"><input id="catalog-save-offline" type="checkbox" ${accountInfo.user?'checked':''}> Save on this device for offline reading</label><button id="catalog-import" class="btn btn-dark" ${b.pages>(b.id.startsWith('islamhouse-')?10000:1000)||!b.pdfs.some(p=>p.importable)?'disabled':''}>${saved?'Open in my library':'Add PDF to my library'}</button><p id="catalog-import-status" role="status"></p><details><summary>Source rights statement</summary><p>${esc(b.rights)}</p></details>`;
      $('catalog-import').addEventListener('click',async()=>{
        if(saved){dialog.close();go(`pdf/${saved.id}/1`);return;}
        if(busy)return;busy=true;$('catalog-import').disabled=true;$('catalog-close').disabled=true;$('catalog-import-status').textContent='Downloading and checking the complete PDF. Larger books may take a moment…';
        try{
          const result=await requestJSON('/import',{method:'POST',body:JSON.stringify({id:selected.id,quality:$('catalog-quality').value})});
          await refreshDocuments(signal);if(signal.aborted)return;
          let offlineFailed=false;
          if($('catalog-save-offline').checked){try{await saveBookOffline(EDITIONS.find(e=>e.id===result.document.id),{signal});}catch(error){offlineFailed=true;}}
          notice(offlineFailed?'Book added; offline saving needs a retry from My library.':result.duplicate?'This edition is already in your library.':'Book added. Its source and edition details are retained.');dialog.close();go(`pdf/${result.document.id}/1`);
        }catch(error){if(!signal.aborted){$('catalog-import-status').textContent=error.message;$('catalog-import').disabled=false;}}
        finally{busy=false;if(!signal.aborted)$('catalog-close').disabled=false;}
      },{signal:active.signal});
    }catch(error){if(!active.signal.aborted)$('catalog-detail').innerHTML=`<p role="status">${esc(error.message)}</p><a href="https://sites.dlib.nyu.edu/viewer/books/${id}/1" target="_blank" rel="noopener noreferrer">View this edition at the source ↗</a>`;}
  };
  $('main-content').addEventListener('click',async event=>{
    const work=event.target.closest('[data-core-work]');if(work){const item=works.find(w=>w.id===work.dataset.coreWork);if(item)showWork(item);return;}
    const category=event.target.closest('[data-core-category]');if(category){request?.abort();if(!works.length)await essentials();if(signal.aborted)return;$('catalog-results').innerHTML=coreCards(category.dataset.coreCategory==='all'?works:works.filter(w=>w.category===category.dataset.coreCategory));$('catalog-heading').textContent=category.textContent;return;}
    const query=event.target.closest('[data-catalog-query]');if(query){$('catalog-query').value=query.dataset.catalogQuery;search();return;}
    const detail=event.target.closest('[data-catalog-detail]');if(detail)showDetail(detail.dataset.catalogDetail);
  },{signal});
  if(location.hash.split('/')[1]==='collection')essentials();else search(preferences.page);
  return()=>{events.abort();request?.abort();detailRequest?.abort();if(dialog.open)dialog.close();};
}
