import {normalizeSearch} from './search-text.js';
import {escapeHTML as esc} from './state.js';

// Shelves describe reading intent; page bookmarks remain separate annotations.
export function selectBooks(items,state,{query='',filter='all',category='',sort='recent',offline=new Map()}={}){
  const normalize=normalizeSearch;
  const words=normalize(query).split(/\s+/).filter(Boolean);
  const books=items.filter(b=>{
    const text=normalize([b.title,b.arabic,b.author,b.category,b.document?.source?.arabicAuthor,...(b.document?.source?.subjects||[])].join(' '));
    return words.every(w=>text.includes(w))&&(!category||b.category===category)&&(
      filter==='all'||filter==='favorites'&&state.favorites?.[b.id]||
      filter==='reading'&&state.pdfProgress[b.id]||filter==='audio'&&b.tracks.length||
      filter==='downloaded'&&offline.get(b.id)?.book||filter==='uploaded'&&b.uploaded||
      filter==='processing'&&['queued','processing'].includes(b.document?.status)||
      filter==='review'&&b.document&&b.document.reviewed<b.pages);
  });
  return books.sort((a,b)=>{
    if(sort==='title')return a.title.localeCompare(b.title);
    if(sort==='author')return a.author.localeCompare(b.author);
    if(sort==='pages')return a.pages-b.pages||a.title.localeCompare(b.title);
    return (state.pdfProgress[b.id]?.at||'').localeCompare(state.pdfProgress[a.id]?.at||'')||a.title.localeCompare(b.title);
  });
}

export function favoriteButton(b,state){
  const saved=!!state.favorites?.[b.id];
  return `<button class="btn btn-outline favorite-book" data-favorite-book="${b.id}" aria-pressed="${saved}" aria-label="${saved?'Remove':'Add'} ${esc(b.title)} ${saved?'from':'to'} favorites">${saved?'♥ Saved':'♡ Save for later'}</button>`;
}

export function continueShelf(items,state){
  const books=selectBooks(items,state,{filter:'reading'}).slice(0,4);
  if(!books.length)return '';
  return `<section class="continue-shelf" aria-labelledby="continue-title"><div class="section-head"><div><div class="eyebrow">YOUR READING ROOM</div><h2 id="continue-title">Pick up where you left off</h2></div></div><div class="continue-books">${books.map(b=>{
    const page=Math.min(b.pages,state.pdfProgress[b.id].page);
    return `<a class="continue-book" href="#pdf/${b.id}/${page}"><img src="${esc(b.cover)}" alt="" loading="lazy"><div><b>${esc(b.title)}</b><span>Resume page ${page} of ${b.pages}</span><progress value="${page}" max="${b.pages}" aria-label="Reading position, page ${page} of ${b.pages}"></progress></div></a>`;
  }).join('')}</div></section>`;
}

export function shelfControls(){
  return `<div class="library-shelves" role="group" aria-label="Library shelves">${[['all','All books'],['favorites','Saved for later'],['reading','Continue reading'],['downloaded','Downloaded'],['audio','With audio']].map(([id,label])=>`<button class="btn btn-outline" data-library-shelf="${id}" aria-pressed="${id==='all'}">${label}</button>`).join('')}</div><p id="library-results" class="reader-help" role="status"></p>`;
}
