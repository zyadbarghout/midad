import {escapeHTML as esc} from './state.js';
import {favoriteButton} from './library.js';
import {documentCatalogKey,scopedURL} from './account-scope.js';
// Full, unmodified historical scans. Asset hashes and rights evidence: ASSET_SOURCES.md.
export const EDITIONS = [
  {
    id:'ajurrumiyya-1866', title:'Al-Ajurrumiyyah', arabic:'المقدمة الآجرومية', author:'Ibn Ajurrum', category:'Arabic grammar', year:'1866 · 1283 AH', pages:38,
    file:'./assets/books/ajurrumiyya-1866.pdf', cover:'./assets/books/ajurrumiyya-cover.webp', size:'2.8 MB', color:'#535f89',
    description:'A complete historical printing of the foundational Arabic grammar text. Includes the original introductory pages.',
    source:'https://sites.dlib.nyu.edu/viewer/books/columbia_aco003142/1', credit:'Columbia University Libraries · NYU Arabic Collections Online', rights:'Public domain, as identified by NYU Arabic Collections Online.',
    audioCredit:'Nicholas James Bridgewater · LibriVox, 2013 · CC0', audioSource:'https://archive.org/details/aladjrumiieh_1307_librivox',
    audioNotice:'Arabic narration follows the 1852 Perowne edition. Chapter divisions are not synchronized to this 1866 scan. Listen alongside the text; report pronunciation concerns to the beta owner.',
    tracks:[{id:'ajurr-a1',title:'Arabic · Chapters 1–8',file:'./assets/audio/ajurrumiyya-1.mp3'},{id:'ajurr-a2',title:'Arabic · Chapters 9–16',file:'./assets/audio/ajurrumiyya-2.mp3'},{id:'ajurr-a3',title:'Arabic · Chapters 17–26',file:'./assets/audio/ajurrumiyya-3.mp3'}]
  },
  {
    id:'dimyati-waraqat-1315', title:'Al-Dimyati on Al-Waraqat', arabic:'حاشية الدمياطي على شرح الورقات', author:'Ahmad al-Dimyati · with al-Mahalli’s commentary', category:'Usul al-Fiqh', year:'1315 AH · 1897–1898', pages:24,
    file:'./assets/books/dimyati-waraqat-1315.pdf', cover:'./assets/books/waraqat-cover.webp', size:'2.4 MB', color:'#856a80',
    description:'The complete historical commentary edition, with marginal commentary. This is not a standalone edition of the short matn.',
    source:'https://ar.wikisource.org/wiki/ملف:حاشية_الدمياطي_على_شرح_الورقات.pdf', credit:'Al-Matbaʿah al-Maymaniyyah, Egypt · Arabic Wikisource', rights:'Public-domain scan, as identified by Arabic Wikisource.', tracks:[]
  }
];
export const getEdition=id=>EDITIONS.find(b=>b.id===id);
export function setDocuments(items,persist=true){
  EDITIONS.splice(2);
  for(const b of EDITIONS)delete b.document;
  for(const item of items){
    if(!/^(doc-[a-f0-9]{32}|ajurrumiyya-1866|dimyati-waraqat-1315)$/.test(item.id)||!Number.isInteger(item.pages)||item.pages<1||item.pages>10000||typeof item.title!=='string')continue;
    const bundled=getEdition(item.id);
    if(bundled){bundled.document=item;continue;}
    const source=item.source&&/^([a-z]+_aco[0-9]{6,12}|islamhouse-[0-9]{1,12}|corpus-[a-z0-9-]+)$/.test(item.source.id)?item.source:null;
    EDITIONS.push({id:item.id,title:item.title,arabic:source?.arabic===item.title?'':source?.arabic||'',author:source?.author||'Your uploaded document',category:source?.category||'Your PDF',year:source?.year||'Private library',pages:item.pages,file:`/api/documents/${item.id}/file`,cover:`/api/documents/${item.id}/thumbnail`,size:(item.bytes/1048576).toFixed(1)+' MB',color:source?'#6d7b67':'#64716b',description:source?`From ${source.provider}. ${item.done||0} of ${item.pages} pages extracted · ${item.reviewed||0} reviewed`:`${item.done||0} of ${item.pages} pages extracted · ${item.reviewed||0} reviewed`,source:source?(source.id.startsWith('islamhouse-')?`https://islamhouse.com/ar/books/${source.id.split('-')[1]}`:`https://sites.dlib.nyu.edu/viewer/books/${source.id}/1`):`/api/documents/${item.id}/file`,credit:source?source.provider:'Uploaded by you. Original PDF retained without modification',rights:source?(source.rightsType==='publisher-free-download'?'Free PDF offered by the source; publisher rights are retained.':'Identified as public domain by the source library. Consult the original edition record.'):'Your file is stored in your private library. Confirm you have permission to use it.',tracks:[],uploaded:true,imported:!!source,document:item});
  }
  for(const edition of EDITIONS){
    const source=edition.document?.source;
    if(source?.studyCorpus&&source.id?.startsWith('corpus-')){
      edition.source=/^https:\/\/github\.com\/OpenITI\/RELEASE\/blob\/[a-f0-9]{40}\/data\/[A-Za-z0-9_./-]+$/.test(source.source)?source.source:'https://openiti.org/documentation/';
      edition.rights=source.license+' · Digital study edition with new PDF pagination. Source accuracy and diacritics need editorial review.';
    }
    edition.file=scopedURL(edition.file);edition.cover=scopedURL(edition.cover);
  }
  if(persist)try{localStorage.setItem(documentCatalogKey(),JSON.stringify(items));}catch{}
}
try{setDocuments(JSON.parse(localStorage.getItem(documentCatalogKey())||'[]'),false);}catch{}
export function editionCards(state,items=EDITIONS,offline=null){return items.map(b=>{
  const saved=offline?.get(b.id),page=Math.min(b.pages,state.pdfProgress[b.id]?.page||1);
  return `<article class="edition-card" data-edition="${b.id}"><a class="edition-cover" href="#pdf/${b.id}/${page}" style="--book-color:${b.color}"><img src="${esc(b.cover)}" alt="Title page of ${esc(b.title)}" loading="lazy"><span lang="ar" dir="rtl">${esc(b.arabic)}</span></a><div class="edition-info"><span class="category">${esc(b.category)} · FULL PDF</span><h2><a href="#pdf/${b.id}/${page}">${esc(b.title)}</a></h2><p>${esc(b.description)}</p><small>${esc(b.author)}<br>${b.pages} pages · ${esc(b.year)}${b.tracks.length?' · Arabic audiobook':''}${b.document?` · ${esc(b.document.status)} · ${b.document.done||0}/${b.pages} extracted`:''}</small><div class="edition-actions"><a class="btn btn-dark" href="#pdf/${b.id}/${page}">${state.pdfProgress[b.id]?'Resume page '+page:'Open book'} →</a>${favoriteButton(b,state)}</div>${offline?`<div class="offline-book-tools"><p>${saved?`${saved.book?'✓ PDF saved offline':'PDF requires connection'}${b.tracks.length?` · ${saved.audio?'✓ Audio saved':'Audio requires connection'}`:''}`:'Checking downloads…'}</p><div class="edition-actions"><button class="text-link" data-offline-book="${b.id}" data-kind="book" data-remove="${!!saved?.book}">${saved?.book?'Remove offline PDF':'Save PDF offline · '+esc(b.size)}</button>${b.tracks.length?`<button class="text-link" data-offline-book="${b.id}" data-kind="audio" data-remove="${!!saved?.audio}">${saved?.audio?'Remove offline audio':'Save audio offline'}</button>`:''}</div></div>`:''}</div></article>`;
}).join('');}
