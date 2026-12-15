import {runtime} from './runtime.js';
import {mountPassageQuiz} from './quiz-builder.js';
import {BOOKS,LESSONS,getBook,getLesson} from './content.js';
import {loadState,saveState,localDay,shiftDay,computeStreak,updateReviewPlan,escapeHTML as esc,validateState,restoreState,recoveryData,storageWarning,recordReading,studiedPdfPages} from './state.js';
import {EDITIONS,getEdition,editionCards} from './editions.js';
import {pdfPage,mountPdf} from './pdf-reader.js';
import {speechPanel,VOICETUT_VOICES,speechEndpoint} from './speech.js';
import {mountExcerpt,excerptPagination,selectionTools} from './excerpt-reader.js';
import {uploadPanel,mountLibrary,refreshDocuments} from './documents.js';
import {continueShelf} from './library.js';
import {discoverPage,mountCatalog,libraryNav} from './catalog.js';
import {initializeAccount,accountPage,mountAccount,accountInfo} from './accounts.js';
import {studyStorageKey,mediaCacheName,scopedURL} from './account-scope.js';
import {reviewWorkbench,cardsPage,mountReviewRoom,mountCardCapture} from './review-room.js';
import {studyCorpusPage,mountStudyCorpus} from './study-corpus.js';

await initializeAccount();
const root=document.getElementById('app');
let state=loadState();
let disposePdf=()=>{};
let disposeLibrary=()=>{};
let disposeCatalog=()=>{};
let disposeAccount=()=>{};
let disposeReview=()=>{};
let disposeCorpus=()=>{};
let renderedRoute=null;
const routePositions=new Map();
if('scrollRestoration' in history)history.scrollRestoration='manual';
document.querySelector('.skip-link')?.addEventListener('click',event=>{event.preventDefault();document.getElementById('main-content')?.focus();});
let excerptController=null;
let saveError=false;
const draftCache=new Map();
const continueReading=()=>{const book=EDITIONS.slice().sort((a,b)=>(state.pdfProgress[b.id]?.at||'').localeCompare(state.pdfProgress[a.id]?.at||''))[0];return `pdf/${book.id}/${state.pdfProgress[book.id]?.page||1}`;};
function updateState(change){
  const next=structuredClone(state);
  try{change(next);}catch(error){notice(error.message);return false;}
  if(!saveState(next)){saveError=true;showStorageStatus();return false;}
  state=next;saveError=false;showStorageStatus();return true;
}
function showStorageStatus(){const banner=document.getElementById('storage-status');if(banner){banner.hidden=!(saveError||storageWarning);banner.textContent=storageWarning||'Changes could not be saved. Keep this tab open, copy your draft, and export a backup in Settings.';}}
const activity=()=>state.readingEvents;
function fullLibrary(){return shell(`${heroTitle('MIDAD · YOUR READING ROOM','Books to study, space to reflect.','Bring your own PDFs. Read the original, work with the text, and keep your thoughts beside the page.')}${libraryNav('library')}<div class="library-discover-link"><span>Your books, notes and place in every text.</span>${runtime.processing==='server'?'<a class="btn btn-outline" href="#prototype">Arabic study editions</a>':''}<a class="btn btn-dark" href="#discover">Find more books</a></div>${continueShelf(EDITIONS,state)}${uploadPanel()}<div id="full-books" class="edition-grid">${editionCards(state)}</div><section class="wide-panel"><h2>Short study excerpts & quizzes</h2><p>Six cited passages and twelve editorial practice questions. Questions cover only these excerpts.</p><a href="#excerpts" class="btn btn-outline">Explore study excerpts →</a></section><p class="reader-help">Two historical PDFs are included. Discover offers more Islamic books. Signed-in libraries and study data belong to your Midad account; offline copies stay on this device. Keep both a library ZIP and a study JSON backup.</p>`,'Library');}
const hydrateQuiz=saved=>{
  if(!saved)return null;
  const questions=LESSONS.flatMap(l=>l.questions.map(q=>({...q,lessonId:l.id})));
  const items=saved.ids.map(id=>questions.find(q=>q.id===id)).filter(Boolean);
  if(items.length!==saved.ids.length)return null;
  return {...saved,items};
};
let activeQuiz=hydrateQuiz(state.quizSession);
const quizSnapshot=q=>q?{mode:q.mode,ids:q.items.map(i=>i.id),index:q.index,selected:q.selected,answered:q.answered,answers:q.answers,completed:q.completed===true}:null;
const persistQuiz=()=>updateState(s=>{s.quizSession=quizSnapshot(activeQuiz);});
mountCardCapture({getState:()=>state,update:updateState,notice,onSaved:()=>{if(route()==='review')render();}});
mountPassageQuiz({getState:()=>state,update:updateState,go,notice});
let editingNoteId=null;
let editingLessonId='';
let toastTimer=null;
const today=()=>localDay();
const countRead=()=>LESSONS.filter(l=>state.reads[l.id]).length;
const pdfPagesRead=()=>EDITIONS.reduce((n,b)=>n+studiedPdfPages(state,b.id,b.pages).length,0);
const totalStudied=()=>countRead()+pdfPagesRead();
const finishedToday=()=>activity().filter(x=>x.date===today()).length;
const totalAnswered=()=>state.quizHistory.reduce((sum,item)=>sum+item.total,0);
const totalCorrect=()=>state.quizHistory.reduce((sum,item)=>sum+item.correct,0);
const accuracy=()=>totalAnswered()?Math.round(100*totalCorrect()/totalAnswered()):0;
const progress=()=>Math.round(countRead()/LESSONS.length*100);
const earliestUnread=()=>LESSONS.find(l=>!state.reads[l.id])||LESSONS[0];
const dateLabel=d=>new Date(d+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'});
const lessonBook=l=>getBook(l.bookId);
const icon=(name,cls='')=>{
  const paths={home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',book:'<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2"/>',brain:'<path d="M12 18V5a3 3 0 0 0-6 0 4 4 0 0 0-2 7 4 4 0 0 0 3 7 3 3 0 0 0 5-1Zm0 0V5a3 3 0 0 1 6 0 4 4 0 0 1 2 7 4 4 0 0 1-3 7 3 3 0 0 1-5-1Z"/>',note:'<path d="M8 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3M8 9h7M8 13h5M17 3l4 4-7 7-4 1 1-4z"/>',chart:'<path d="M3 3v18h18M7 15v-4m5 4V7m5 8V5"/>',settings:'<path d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.05.05-2.83 2.83-.05-.05A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1.4 1.65V21h-4v-.08A1.7 1.7 0 0 0 8 19.4a1.7 1.7 0 0 0-1.87.34l-.05.05-2.83-2.83.05-.05A1.7 1.7 0 0 0 3.6 15 1.7 1.7 0 0 0 2 13.6H2v-3h.08A1.7 1.7 0 0 0 3.6 9a1.7 1.7 0 0 0-.34-1.87l-.05-.05 2.83-2.83.05.05A1.7 1.7 0 0 0 8 4.6 1.7 1.7 0 0 0 9.4 3h4A1.7 1.7 0 0 0 15 4.6a1.7 1.7 0 0 0 1.87-.34l.05-.05 2.83 2.83-.05.05A1.7 1.7 0 0 0 19.4 9a1.7 1.7 0 0 0 1.6 1.6H21v3h-.08A1.7 1.7 0 0 0 19.4 15z"/>',headphones:'<path d="M3 14v-3a9 9 0 0 1 18 0v3M3 14h4v7H5a2 2 0 0 1-2-2zm18 0h-4v7h2a2 2 0 0 0 2-2z"/>',play:'<path d="m8 5 12 7-12 7z"/>',pause:'<rect x="7" y="5" width="3" height="14"/><rect x="14" y="5" width="3" height="14"/>',check:'<path d="m5 12 4 4L19 6"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',arrow:'<path d="M5 12h14m-7-7 7 7-7 7"/>',bookmark:'<path d="M5 4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17l-7-5-7 5z"/>',search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',download:'<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>',external:'<path d="M14 3h7v7M10 14 21 3M21 14v7H3V3h7"/>',close:'<path d="M5 5l14 14M19 5 5 19"/>',spark:'<path d="m12 2 2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2z"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>',menu:'<path d="M3 6h18M3 12h18M3 18h18"/>'};
  return `<svg class="svgicon ${cls}" width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]||paths.book}</svg>`;
};
const nav=[['home','Overview','home'],['library','My library','book'],['discover','Discover books','search'],['review','Review & quizzes','brain'],['notes','My notebook','note'],['stats','My progress','chart']];
function route(){try{return decodeURIComponent(location.hash.replace(/^#\/?/,''))||'home';}catch{return 'home';}}
function go(r){if(location.hash==='#'+r)render();else location.hash=r;}
function commit(change){if(!updateState(change)){notice('Changes were not saved. Storage is unavailable. Export a backup in Settings.');return false;}render();return true;}
function notice(text){const target=document.getElementById('toast');if(!target)return;target.textContent=text;target.classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>target.classList.remove('visible'),2800);}
function shell(content,title='',subtitle=''){
  const current=route();
  const active=['pdf','book','read','excerpts'].includes(current.split('/')[0])?'library':current.split('/')[0];
  return `<div class="layout ${state.settings.dark?'theme-dark':''}">
    <aside class="sidebar">
      <a href="#home" class="brand"><div class="brand-symbol">۞</div><div><div class="brand-ar">مِداد <span>MIDAD</span></div><small>A JOURNEY IN KNOWLEDGE</small></div></a>
      <div class="sidebar-section">YOUR SPACE</div>
      <nav class="sidebar-nav">${nav.map(([id,label,i])=>`<a class="nav-link ${active===id?'active':''}" href="#${id}" ${active===id?'aria-current="page"':''}>${icon(i)}<span>${label}</span>${id==='review'&&dueCount()>0?`<em>${dueCount()}</em>`:''}</a>`).join('')}</nav>
      <div class="sidebar-bottom"><div class="sidebar-quote"><span class="quote-icon">✧</span><p>“The pursuit of knowledge is a journey, one page at a time.”</p><small>MIDAD STUDY</small></div><a class="nav-link" href="#account">${icon('home')}<span>${accountInfo.user?esc(accountInfo.user.name):'My account'}</span></a><a class="nav-link" href="#settings">${icon('settings')}<span>Settings</span></a></div>
    </aside>
    <div class="main-wrap"><header class="topbar"><div class="mobile-brand"><div class="brand-symbol">۞</div><b>مِداد</b></div><div class="breadcrumb">MY LEARNING SPACE <span>/</span> ${esc(title||'Overview')}</div><div class="top-actions"><span class="today-label">${new Date().toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'long'})}</span><a class="account-entry" href="#account" aria-label="My account">${accountInfo.user?esc(accountInfo.user.name):'Sign in'}</a></div></header>
      <main class="main-content" id="main-content" tabindex="-1"><div id="storage-status" class="storage-warning" role="alert" hidden></div>${activeQuiz&&activeQuiz.index<activeQuiz.items.length&&route()!=='quiz'?'<a class="resume-quiz" href="#quiz">Return to your unfinished review →</a>':''}${content}</main>
    </div>
    <nav class="mobile-nav">${[nav[0],nav[1],nav[3],nav[4],['settings','Settings','settings']].map(([id,label,i])=>`<a href="#${id}" class="${active===id?'active':''}">${icon(i)}<span>${label==='Review & quizzes'?'Review':label==='My notebook'?'Notes':label==='My library'?'Library':label}</span></a>`).join('')}</nav>
    <div id="toast" role="status"></div>
  </div>`;
}
function heroTitle(eyebrow,title,subtitle){return `<div class="page-heading"><div class="eyebrow">${eyebrow}</div><h1>${title}</h1><p>${subtitle}</p></div>`;}
function stat(iconName,value,label,detail){return `<div class="stat-card"><div class="stat-icon">${icon(iconName)}</div><div class="stat-big">${value}</div><div class="stat-label">${label}</div><div class="stat-detail">${detail}</div></div>`;}
function miniBook(book){
  const n=book.lessonIds.filter(id=>state.reads[id]).length;
  const available=book.lessonIds.length>0;
  return `<a href="#book/${book.id}" class="book-card"><div class="book-cover" style="--book-color:${book.color}"><div class="book-decoration">✦</div><div class="cover-ar" lang="ar" dir="rtl">${esc(book.title)}</div><span>مكتبة مداد</span></div><div class="book-meta"><span class="category">${book.category}</span><b>${esc(book.english)}</b><small>${esc(book.author)}</small><div class="book-progress">${available?`${n}/${book.lessonIds.length} demo passages read`:'Coming soon'}<span>${icon('arrow')}</span></div></div></a>`;
}
function home(){
  const featured=earliestUnread(), book=lessonBook(featured);
  return shell(`<div class="home-grid"><div class="home-main">
    <section class="hero"><div class="hero-art">۞</div><div class="hero-text"><span class="hero-eyebrow">السَّلَامُ عَلَيْكُمْ · WELCOME BACK</span><h1>Every page is<br><em>a step forward.</em></h1><p>Build knowledge that stays with you. Read the classics, reflect on their meaning, and return to what matters.</p><button class="btn btn-gold" data-go="${continueReading()}">Continue reading ${icon('arrow')}</button></div><div class="hero-flower">✺</div></section>
    ${continueShelf(EDITIONS,state)}<div class="section-head"><div><div class="eyebrow">YOUR JOURNEY</div><h2>Learning at a glance</h2></div><a href="#stats" class="text-link">View insights ${icon('arrow')}</a></div>
    <div class="stats-grid">${stat('book',totalStudied(),'Pages & passages studied',pdfPagesRead()+' PDF pages · '+countRead()+' excerpts')}${stat('brain',accuracy()+'%','Quiz accuracy',totalAnswered()+' answers recorded')}${stat('spark',computeStreak(activity()),'Day reading streak','Built one day at a time')}</div>
    <div class="section-head shelf-title"><div><div class="eyebrow">THE COLLECTION</div><h2>Explore the library</h2></div><a href="#library" class="text-link">View full books ${icon('arrow')}</a></div>
    <div class="edition-grid home-editions">${editionCards(state)}</div>
  </div><aside class="home-rail"><section class="daily-card"><div class="daily-head"><span class="eyebrow">TODAY'S PRACTICE</span><span class="pale-symbol">✧</span></div><h3>A little, every day.</h3><p>Meaningful learning grows through consistency.</p><div class="daily-progress"><div class="daily-number">${finishedToday()} <span>pages / passages today</span></div><div class="progress-track"><span style="width:${Math.min(100,finishedToday()*33.33)}%"></span></div><small>Suggested daily goal: 3 pages or passages</small></div><button class="btn btn-dark btn-full" data-go="review">Start daily review ${icon('arrow')}</button></section>
  <section class="up-next"><div class="eyebrow">UP NEXT</div><h3>Your next reading</h3><a href="#read/${featured.id}" class="next-lesson"><div class="next-icon" style="background:${book.color}">${esc(book.icon)}</div><div><b>${esc(featured.title)}</b><span>${esc(book.english)}</span></div>${icon('arrow')}</a><p>${countRead()===0?'For quizzes, read and mark one of the six study excerpts. Full PDF pages count toward your study activity.':'Your quizzes are based exclusively on passages you mark as read.'}</p></section>
  <section class="truth-card">${icon('check')} <div><b>Sources first.</b><p>Every study excerpt includes its reference. Practice questions link back to what you actually read.</p></div></section></aside></div>`,'Overview');
}
function library(){return shell(`${heroTitle('CURATED CLASSICAL TEXTS','Your library','A starting shelf of foundational works. Browse the short passages that unlock review questions. Two complete scanned editions are available in the full book library.')}<div class="library-tools"><div class="search-wrap">${icon('search')}<input id="book-search" type="search" placeholder="Search books, authors, topics, or Arabic titles" aria-label="Search books"></div><div class="chips" id="category-chips"><button class="chip selected" data-filter="All">All</button>${['Hadith','Fiqh','Adab','Arabic','Usul al-Fiqh','Seerah'].map(x=>`<button class="chip" data-filter="${x}">${x}</button>`).join('')}</div></div><div id="library-books" class="book-grid library-grid">${BOOKS.map(miniBook).join('')}</div><div id="library-empty" class="empty tiny-empty" hidden>No books match this search.</div><p class="disclaimer">Demo catalogue: six cited sample passages in eight book entries. These are short passages, separate from the two complete PDFs in Library.</p>`,'Library');}
function bookDetail(id){
  const b=getBook(id);if(!b)return notFound();
  const entries=b.lessonIds.map(getLesson).filter(Boolean);
  return shell(`<a href="#excerpts" class="back-link">← Back to study excerpts</a><div class="book-detail-hero"><div class="large-cover" style="--book-color:${b.color}"><span>✦</span><b lang="ar" dir="rtl">${esc(b.title)}</b><small>مكتبة مداد</small></div><div><span class="category">${b.category}</span><h1>${esc(b.english)}</h1><p class="arabic-sub" lang="ar" dir="rtl">${esc(b.title)}</p><div class="muted">${esc(b.author)}</div><p class="detail-desc">${esc(b.description)}</p><div class="progress-track narrow"><span style="width:${entries.length?entries.filter(l=>state.reads[l.id]).length/entries.length*100:0}%"></span></div><small>${entries.filter(l=>state.reads[l.id]).length} of ${entries.length} available preview passages read</small></div></div><section class="wide-panel"><div class="section-head"><div><div class="eyebrow">TABLE OF CONTENTS</div><h2>Study passages</h2></div></div>${entries.length?entries.map((l,i)=>`<a href="#read/${l.id}" class="lesson-row"><span class="lesson-index">${String(i+1).padStart(2,'0')}</span><span class="lesson-name"><b>${esc(l.title)}</b><small>${esc(l.location)}</small></span><span class="read-status ${state.reads[l.id]?'is-done':''}">${state.reads[l.id]?icon('check')+' Read':'Start reading'}</span>${icon('arrow')}</a>`).join(''):`<div class="empty">This book is on the planned collection list. No public sample has been imported yet. We will only add content after rights and text verification.</div>`}</section>`,'Library');
}
let speechOn=false;
function readPage(id){
  const l=getLesson(id);if(!l)return notFound();
  const b=lessonBook(l);const isRead=Boolean(state.reads[l.id]);
  const passageNotes=state.notes.filter(n=>n.lessonId===l.id);
  const sourceMode=state.settings.readerMode==='source';
  const speechModel=state.settings.speechProvider||'device';
  const providerNames={voicetut:'VoiceTut-TTS · synthetic narration',device:'Device Arabic voice',habibi:'Habibi-TTS · MSA',artst:'ArTST · Arabic'};
  return shell(`<a href="#book/${b.id}" class="back-link">← ${esc(b.english)}</a><div class="reading-layout"><article class="reader-panel"><div class="reader-top"><div><div class="eyebrow">${esc(b.category.toUpperCase())} · CLASSICAL READING</div><h1>${esc(l.title)}</h1><span class="reader-location">${esc(l.location)}</span></div><button class="icon-btn ${state.bookmarks[l.id]?'bookmark-on':''}" data-action="bookmark" data-id="${l.id}" title="Bookmark passage" aria-label="Bookmark passage" aria-pressed="${Boolean(state.bookmarks[l.id])}">${icon('bookmark')}</button></div>
    <div class="reading-control"><span>${icon('book')} BOOK EXPERIENCE</span><div><span class="muted">Text size</span><button data-action="font-minus" aria-label="Reduce Arabic font size">A−</button><button data-action="font-plus" aria-label="Increase Arabic font size">A+</button></div></div>
    <div class="reader-modes" role="group" aria-label="Reading style"><button class="reader-mode ${sourceMode?'':'active'}" data-action="reading-mode" data-id="book" aria-pressed="${!sourceMode}">${icon('book')} Book page</button><button class="reader-mode ${sourceMode?'active':''}" data-action="reading-mode" data-id="source" aria-pressed="${sourceMode}">${icon('external')} Original edition</button></div>
    ${sourceMode?`<section class="source-view" aria-label="Original edition of the book">${l.scan?`<div class="source-view-top"><span class="edition-pill">AUTHENTIC SCAN · ${l.scan.year}</span><span class="scan-folio">Scan page ${l.scan.page} / ${l.scan.pageCount}</span></div><figure class="real-scan"><img src="${esc(l.scan.image)}" alt="Genuine scanned page ${l.scan.page} of ${esc(b.english)} printed in ${l.scan.year}" loading="lazy" referrerpolicy="no-referrer"><figcaption>${esc(l.scan.credit)} · <a href="${esc(l.scan.pageUrl)}" target="_blank" rel="noopener noreferrer">Open this exact scanned page ↗</a></figcaption></figure><p class="source-note">The historic scanned image loads from Wikimedia Commons and requires an internet connection. It is not a simulated manuscript or the source of a verified modern transcription. The highlighted excerpt appears on this page, but spelling and orthography may differ from the modern text.</p><a class="btn btn-dark" href="${esc(l.scan.file)}" target="_blank" rel="noopener noreferrer">Browse all ${l.scan.pageCount} original pages ${icon('external')}</a>`:`<div class="scan-unavailable">${icon('book')}<h3>Scanned edition not imported yet</h3><p>We can show the source's online text now. A photograph or digitized original can be added only after matching an edition and confirming its reproduction rights.</p><a class="btn btn-outline" href="${esc(l.source)}" target="_blank" rel="noopener noreferrer">Read the source online ${icon('external')}</a></div>`}</section>`:
    `${selectionTools()}<div class="book-page-outer page-turn-surface"><section class="book-page" dir="rtl" lang="ar" style="font-size:${state.settings.fontScale*2.06}rem"><div class="book-page-running"><span>${esc(b.title)}</span><span>مِداد · نسخة للقراءة</span></div><div class="book-page-inner"><div class="book-arch">❦</div><p class="book-page-kicker">مِنْ مُخْتَارِ النُّصُوصِ</p><h2>${esc(l.titleAr)}</h2><div class="book-divider">❧</div><p class="book-main-text">${esc(l.arabic)}</p><div class="book-divider bottom-divider">✻</div></div><footer class="book-page-footer"><span>${esc(l.sourceLabel)}</span><span>مقتطف تجريبي</span></footer></section></div><p class="book-mode-note">Re-typeset for comfortable reading; this is not a photograph or an independently authenticated edition. Select <b>Original edition</b> to view a real scan where available.</p>`}
    ${excerptPagination(l.id)}<div class="audio-bar"><button class="audio-play" data-action="listen" data-id="${l.id}" aria-label="Play or stop audio">${icon(speechOn?'pause':'play')}</button><div class="audio-description"><b>${speechOn?'Playing this passage':'Listen to this passage'}</b><small>${esc(providerNames[speechModel])}${speechModel==='device'?' · available on this device':' · needs configured audio service'}</small></div><label for="audio-speed">Speed</label><select id="audio-speed" aria-label="Speech rate">${[0.8,1,1.2].map(v=>`<option value="${v}" ${Number(state.settings.rate)===v?'selected':''}>${v}×</option>`).join('')}</select></div>
    <div class="voice-chooser"><label for="speech-provider">Narration model</label><select id="speech-provider" aria-label="Select speech synthesizer"><option value="voicetut" ${speechModel==='voicetut'?'selected':''}>VoiceTut-TTS · neural narration</option><option value="device" ${speechModel==='device'?'selected':''}>Device Arabic voice · available</option>${runtime.processing==='browser'?'':`<option value="habibi" ${speechModel==='habibi'?'selected':''}>Habibi-TTS MSA · server</option><option value="artst" ${speechModel==='artst'?'selected':''}>ArTST Arabic · server</option>`}</select><a href="#settings" class="voice-config-link">Connect model ↗</a></div>
    <div class="explanation"><div class="eyebrow">STUDY CONTEXT · EDITORIAL SUMMARY</div><p>${esc(l.explanation)}</p></div>
    <div class="source-line">${icon('external')} Original reference: <a href="${esc(l.source)}" target="_blank" rel="noopener noreferrer">${esc(l.sourceLabel)}</a><span class="badge-light">Verified excerpt</span></div>
    <div class="reader-actions"><button class="btn ${isRead?'btn-subtle':'btn-dark'}" data-action="mark-read" data-id="${l.id}">${icon('check')} ${isRead?'Read · revisit anytime':'Mark passage as read'}</button><button class="btn btn-outline" data-go="review">Practice what I read ${icon('arrow')}</button></div>
  </article><aside class="study-side"><section class="side-panel"><div class="section-head"><div><div class="eyebrow">PERSONAL REFLECTIONS</div><h3>My notes</h3></div>${icon('note')}</div><p>Write something you want to remember. Your note stays attached to this passage.</p><div id="excerpt-note-anchor" class="note-anchor" hidden><span>Note linked to your highlight</span><button id="excerpt-unlink-highlight" aria-label="Unlink highlight">×</button></div><textarea id="note-input" aria-label="Note on this passage" maxlength="50000" placeholder="My thoughts on this passage…" rows="5"></textarea><button class="btn btn-dark btn-full" data-action="save-note" data-id="${l.id}">Save note</button><div id="excerpt-highlights" class="excerpt-highlights"></div><div class="notes-inline">${passageNotes.length?passageNotes.map(n=>`<div class="inline-note"><small>${dateLabel(localDay(n.createdAt))}</small><p>${esc(n.text)}</p><a href="#notes">View in notebook →</a></div>`).join(''):'<small>No notes for this passage yet.</small>'}</div></section>${speechPanel(state.settings,l.arabic)}<section class="side-panel source-tip">${icon('spark')}<h3>Reading with care</h3><p>Passages are short demo excerpts. Read the complete source to understand the surrounding context, especially for jurisprudential texts.</p></section></aside></div>`,'Reading');
}
function dueCount(){return Object.values(state.reviewPlan).filter(x=>x.due<=today()).length;}
function questionPool(mode){
  const readIds=mode==='practice'?LESSONS.map(l=>l.id):Object.keys(state.reads);
  const eligible=readIds.filter(id=>{
    const d=state.readingEvents.filter(e=>e.id===id).map(e=>e.date).sort().at(-1)||state.reads[id]?.date;
    if(mode==='daily')return d===today();
    if(mode==='past')return d<today();
    return true;
  });
  let questions=eligible.flatMap(id=>getLesson(id)?.questions.map(q=>({...q,lessonId:id}))||[]);
  if(mode==='due')questions=questions.filter(q=>state.reviewPlan[q.id]?.due<=today());
  // Favor questions with fewer attempts, then stable lesson order.
  const attempts=id=>state.quizHistory.reduce((n,h)=>n+(h.answers||[]).filter(a=>a.id===id).length,0);
  questions.sort((a,b)=>attempts(a.id)-attempts(b.id));
  return questions;
}
function review(){
  const daily=questionPool('daily').length,past=questionPool('past').length,due=questionPool('due').length,all=questionPool('all').length;
  const boxes=[['daily','Today’s reading','Recall what you studied today.',daily,'sun'],['past','Past days','Bring older passages back to mind.',past,'clock'],['due','Scheduled review','Questions ready for spaced repetition.',due,'brain'],['all','All my reading','A mixed quiz across your learning history.',all,'book']];
  return shell(`${heroTitle('LEARN · RECALL · RETAIN','Your review room','Reliable recall practice tied to the exact passages you have marked as read. Every explanation links to its source.')}${reviewWorkbench(state)}${activeQuiz?'<div class="review-session-banner"><a href="#quiz">Resume your saved quiz session</a></div>':''}<details class="sample-review" ${all?'open':''}><summary>Included excerpt quizzes</summary><div class="review-intro"><div class="review-emblem">✳</div><div><h3>Remember what you read.</h3><p>The sample quizzes below cover six cited excerpts. For your full books, build a quotation quiz above, use your highlights, or choose Build quiz in the reader. <a class="text-link" href="#excerpts">Choose a study excerpt →</a></p><p>The included sample questions are editorial. The quiz builder uses exact quotations from your sources, with local generation and grading.</p></div></div><div class="review-grid">${boxes.map(([id,label,desc,n,ic])=>`<section class="review-card"><div class="review-card-icon">${icon(ic)}</div><div class="eyebrow">${id==='due'?'SPACED PRACTICE':'RECALL SESSION'}</div><h3>${label}</h3><p>${desc}</p><div class="question-count">${n} <span>questions available</span></div><button class="btn ${n?'btn-dark':'btn-disabled'} btn-full" ${n?'':'disabled'} data-action="start-quiz" data-id="${id}">${n?'Start review':'Read to unlock'} ${icon('arrow')}</button></section>`).join('')}</div></details><div class="history-section"><div class="section-head"><div><div class="eyebrow">RECENT ACTIVITY</div><h2>Quiz history</h2></div></div>${historyRows(5)}</div>`,'Review');
}
function historyRows(limit=100){return state.quizHistory.length?`<div class="history-rows">${state.quizHistory.slice(-limit).reverse().map(q=>`<div class="history-row"><div class="history-symbol">${icon('check')}</div><div><b>${q.modeLabel} review</b><small>${dateLabel(localDay(q.completedAt))} · ${q.total} questions</small></div><div class="history-score">${q.correct}/${q.total} <span>${Math.round(q.correct/q.total*100)}%</span></div></div>`).join('')}</div>`:`<div class="empty">Your completed quizzes will appear here after your first review session.</div>`;}
function startQuiz(mode){
  const items=questionPool(mode).slice(0,6);
  if(!items.length){go('review');return;}
  if(activeQuiz&&activeQuiz.index<activeQuiz.items.length&&!confirm('Replace your unfinished review with a new session?')){go('quiz');return;}
  activeQuiz={mode,items,index:0,selected:null,answered:false,answers:[],completed:false};
  if(persistQuiz())go('quiz');
}
function quizPage(){
  if(!activeQuiz)return review();
  if(activeQuiz.index>=activeQuiz.items.length)return quizDone();
  const s=activeQuiz,q=s.items[s.index],l=getLesson(q.lessonId),b=lessonBook(l),result=s.answered;
  return shell(`<div class="quiz-page"><a href="#review" class="back-link">← Exit review</a><div class="quiz-header"><div class="eyebrow">${esc(b.english)} · RECALL PRACTICE</div><h1>Question ${s.index+1} <span>of ${s.items.length}</span></h1><div class="progress-track"><span style="width:${s.index/s.items.length*100}%"></span></div></div><section class="quiz-panel"><div class="quiz-label">${icon('brain')} FROM YOUR READING</div><h2>${esc(q.question)}</h2><div class="answer-list">${q.choices.map((o,i)=>`<button class="answer ${s.selected===i?'chosen':''} ${result&&i===q.answer?'correct':''} ${result&&s.selected===i&&i!==q.answer?'incorrect':''}" data-action="choose-answer" data-id="${i}" ${result?'disabled':''}><span>${String.fromCharCode(65+i)}</span><b>${esc(o)}</b>${result&&i===q.answer?icon('check'):''}</button>`).join('')}</div>${result?`<div class="answer-explanation"><b>${s.selected===q.answer?'✓ Correct!':'Learning moment'}</b><p>${esc(q.explanation)}</p><a href="${esc(l.source)}" target="_blank" rel="noopener noreferrer">Verify: ${esc(l.sourceLabel)} ↗</a></div>`:''}<div class="quiz-footer"><span>Original passage: <a href="#read/${l.id}">${esc(l.title)}</a></span><button class="btn btn-dark" ${s.selected===null?'disabled':''} data-action="${result?'next-question':'submit-answer'}">${result?'Next question':'Check answer'} ${icon('arrow')}</button></div></section></div>`,'Review');
}
function finishQuiz(){
  const quiz=activeQuiz;if(!quiz)return false;if(quiz.completed)return true;
  const correct=quiz.answers.filter(a=>a.correct).length;
  if(!updateState(s=>{s.quizHistory.push({completedAt:new Date().toISOString(),mode:quiz.mode,modeLabel:({daily:'Today’s',past:'Past days',due:'Scheduled',all:'Mixed'})[quiz.mode],total:quiz.items.length,correct,answers:quiz.answers});quiz.answers.forEach(a=>{s.reviewPlan=updateReviewPlan(s.reviewPlan,a.id,a.correct);});s.quizSession={...quizSnapshot(quiz),completed:true};})){notice('Quiz results could not be saved. Free browser storage and press Next question to retry.');return false;}
  quiz.completed=true;return true;
}
function quizDone(){
  const s=activeQuiz,correct=s.answers.filter(a=>a.correct).length;
  return shell(`<div class="result-page"><div class="result-mark">${icon('spark')}</div><div class="eyebrow">SESSION COMPLETE</div><h1>Knowledge grows<br>through revisiting.</h1><p>You answered <strong>${correct} of ${s.items.length}</strong> questions correctly. Your review schedule has been updated.</p><div class="result-percent">${Math.round(correct/s.items.length*100)}<span>% correct</span></div><div class="result-actions"><button class="btn btn-dark" data-action="close-quiz">Back to reviews ${icon('arrow')}</button><a href="#library" class="btn btn-outline">Explore more books</a></div></div>`,'Review');
}
function notesPage(){
  const editing=state.notes.find(n=>n.id===editingNoteId);
  return shell(`${heroTitle('WRITE · REFLECT · REMEMBER','My notebook','Your personal reflections, organized alongside the classical passages that inspired them.')}<div class="notebook-grid"><section class="wide-panel"><div class="section-head"><div><div class="eyebrow">${editing?'EDIT NOTE':'NEW REFLECTION'}</div><h2>${editing?'Refine your note':'Capture a thought'}</h2></div></div><label class="form-label" for="note-lesson">Linked passage</label><select class="field" id="note-lesson"><option value="">General study note</option>${LESSONS.map(l=>`<option value="${l.id}" ${editing?.lessonId===l.id?'selected':''}>${esc(l.title)} — ${esc(lessonBook(l).english)}</option>`).join('')}</select><label class="form-label" for="notebook-input">Your reflection</label><textarea id="notebook-input" maxlength="50000" rows="7" class="field" placeholder="Write your thoughts, questions, reminders, or reflections…">${editing?esc(editing.text):''}</textarea><div class="form-buttons"><button class="btn btn-dark" data-action="save-notebook">${editing?'Update note':'Save reflection'}</button>${editing?`<button class="btn btn-outline" data-action="cancel-edit">Cancel</button>`:''}</div></section><section class="wide-panel notebook-notes"><div class="section-head"><div><div class="eyebrow">YOUR COLLECTION</div><h2>Saved notes <span class="light-counter">${state.notes.length}</span></h2></div></div><div class="search-wrap note-search">${icon('search')}<input id="notes-search" placeholder="Search my notes" aria-label="Search notes"></div><div id="notes-list">${state.notes.length?state.notes.slice().reverse().map(n=>noteCard(n)).join(''):`<div class="empty">Your notebook is empty. Save a thought from any reading passage to begin.</div>`}</div></section></div>`,'Notes');
}
function noteCard(n){
  const l=getLesson(n.lessonId),b=getEdition(n.pdfId),title=b?`${b.title} · page ${n.page}`:l?.title||'General note';
  const link=b?`#pdf/${b.id}/${n.page}`:l?`#read/${l.id}`:'';
  return `<article class="note-card" data-search="${esc((n.text+' '+title).toLowerCase())}"><div class="note-head"><span>${icon('note')} ${esc(title)}${n.highlightId?' · highlighted passage':''}</span><small>${dateLabel(localDay(n.createdAt))}</small></div><p dir="auto">${esc(n.text)}</p><div class="note-actions">${link?`<a href="${link}">Go to ${b?'page':'passage'} →</a>`:'<span></span>'}<div>${b?`<a href="${link}">Edit on page</a>`:`<button data-action="edit-note" data-id="${n.id}">Edit</button>`}<button data-action="delete-note" data-id="${n.id}">Delete</button></div></div></article>`;
}
function stats(){
  const perBook=BOOKS.filter(b=>b.lessonIds.length).map(b=>({...b,count:b.lessonIds.filter(id=>state.reads[id]).length}));
  const dates=Array.from({length:7},(_,i)=>shiftDay(today(),i-6));
  return shell(`${heroTitle('A RECORD OF YOUR EFFORT','Your learning progress','Track the material you have actually read and the knowledge you have reviewed.')}<div class="stats-grid stats-wide">${stat('book',totalStudied(),'Pages & passages studied',pdfPagesRead()+' PDF pages · '+countRead()+' excerpts')}${stat('brain',accuracy()+'%','Review accuracy',totalAnswered()+' questions attempted')}${stat('spark',computeStreak(activity()),'Current streak','Consecutive reading days')}${stat('note',state.notes.length,'Saved reflections','Notes in your notebook')}</div><section class="wide-panel"><div class="eyebrow">COMPLETE EDITIONS</div><h2>Your book study</h2><p class="reader-help">Counts pages you explicitly mark studied. Repeated study keeps your streak going and counts each page once here.</p><div class="book-study-grid">${EDITIONS.map(b=>{const pages=studiedPdfPages(state,b.id,b.pages);return `<article class="book-study"><h3>${esc(b.title)}</h3><p>${pages.length} of ${b.pages} pages studied</p><div class="progress-track" role="progressbar" aria-label="${esc(b.title)} pages studied" aria-valuenow="${pages.length}" aria-valuemin="0" aria-valuemax="${b.pages}"><span style="width:${pages.length/b.pages*100}%"></span></div><a class="text-link" href="#pdf/${b.id}/${state.pdfProgress[b.id]?.page||1}">Continue ${state.pdfProgress[b.id]?'on page '+state.pdfProgress[b.id].page:'reading'} →</a></article>`;}).join('')}</div></section><div class="insights-grid"><section class="wide-panel"><div class="eyebrow">THE LAST SEVEN DAYS</div><h2>Reading activity</h2><div class="activity-chart">${dates.map(d=>{const n=activity().filter(x=>x.date===d).length;return `<div class="activity-day"><span class="bar-area"><span style="height:${Math.max(5,n/Math.max(3,...dates.map(x=>activity().filter(r=>r.date===x).length))*100)}%" title="${n} passages"></span></span><small>${new Date(d+'T12:00:00').toLocaleDateString('en-US',{weekday:'short'})}</small><b>${n}</b></div>`;}).join('')}</div></section><section class="wide-panel"><div class="eyebrow">BY COLLECTION</div><h2>Study excerpts</h2>${perBook.map(b=>`<div class="book-stat"><div><b>${esc(b.english)}</b><span>${b.count}/${b.lessonIds.length}</span></div><div class="progress-track"><span style="width:${b.count/b.lessonIds.length*100}%"></span></div></div>`).join('')}</section></div><section class="wide-panel"><div class="section-head"><div><div class="eyebrow">YOUR PRACTICE HISTORY</div><h2>Recent quizzes</h2></div></div>${historyRows(8)}</section>`,'Progress');
}
function settings(){return shell(`${heroTitle('YOUR EXPERIENCE','Settings & data','Personalize reading and manage your study backups.')}<div class="settings-grid"><section class="wide-panel"><h2>Reading preferences</h2><div class="settings-row"><div><b>Arabic text size</b><p>Adjust the size of classical Arabic excerpts.</p></div><div class="stepper"><button data-action="font-minus" aria-label="Reduce Arabic font size">−</button><span>${Math.round(state.settings.fontScale*100)}%</span><button data-action="font-plus" aria-label="Increase Arabic font size">+</button></div></div><div class="settings-row"><div><b>Dark reading theme</b><p>Use a darker interface during evening study.</p></div><button class="toggle ${state.settings.dark?'toggled':''}" data-action="toggle-dark" aria-label="Toggle dark theme" aria-pressed="${state.settings.dark}"><span></span></button></div><div class="settings-row"><div><b>Neural Arabic narration</b><p>VoiceTut-TTS is the default neural narrator. Start the local speech service to generate audio; generated clips are cached for replay. Habibi/ArTST remain optional adapters. Device speech requires an installed Arabic voice. The full Al-Ajurrumiyyah PDF also includes a recorded audiobook.</p></div><span class="status-pill">VoiceTut-TTS</span></div><div class="settings-voice"><label for="speech-endpoint">Speech service endpoint (optional)</label><input id="speech-endpoint" type="url" placeholder="Default Midad service" value="${esc(state.settings.speechEndpoint||'')}" autocomplete="off"><button class="btn btn-outline" data-action="save-speech-endpoint">Save endpoint</button><small>Leave blank to use the Midad service. ${runtime.deployment==='local'?'Start-VoiceTut.cmd starts it after setup.':''} A remote address receives the text you ask it to narrate. VoiceTut is trained primarily on Egyptian Arabic; check classical pronunciation.</small><label for="settings-voice">VoiceTut voice</label><select id="settings-voice">${VOICETUT_VOICES.map(v=>`<option ${v===state.settings.speechVoice?'selected':''}>${v}</option>`).join('')}</select><button id="check-voice" class="btn btn-outline">Check speech service</button><p id="voice-health" class="reader-help" role="status"></p></div></section><section class="wide-panel"><h2>Your data</h2><p class="settings-desc">Your notes, drafts, bookmarks and study history save on this device. When signed in, they also save to your Midad account. Open My account to check saving or resolve a conflict. Export a study backup and a PDF library ZIP to keep complete copies.</p><button class="btn btn-dark" data-action="export-data">${icon('download')} Export my data (JSON)</button><label class="backup-import" for="restore-file">Restore a Midad backup<input id="restore-file" type="file" accept=".json,application/json"></label><p class="reader-help">Backups include notes, highlights, drafts, saved books, page and audio bookmarks, reading and audio positions, listening preferences, and quiz history. Books and audio can be downloaded again from the library.</p><button class="btn btn-outline" data-action="recovery-export">Export raw recovery copy</button><button class="btn btn-outline" data-action="clear-downloads">Remove offline book & audio downloads</button><div class="legal-callout"><b>Keep a backup</b><p>Clearing browser storage removes offline downloads and can erase changes that have not reached your account. Check My account before clearing data and keep both backup types. ${runtime.deployment==='server'?'Your account is hosted by this Midad website.':'Accounts belong to your local Midad service; they are not cloud accounts.'}</p></div></section></div>`,'Settings');}
function notFound(){return shell(`<div class="empty big-empty"><h1>Passage not found</h1><p>This content is not available in the prototype.</p><a href="#library" class="btn btn-dark">Back to library</a></div>`,'Not found');}
function mountVoiceSettings(){
  const voice=document.getElementById('settings-voice'),button=document.getElementById('check-voice'),status=document.getElementById('voice-health');
  voice?.addEventListener('change',()=>{if(!updateState(s=>{s.settings.speechVoice=voice.value;}))notice('Voice preference could not be saved.');});
  button?.addEventListener('click',async()=>{
    button.disabled=true;status.textContent='Checking VoiceTut…';
    try{const settings={...state.settings,speechEndpoint:document.getElementById('speech-endpoint').value.trim()};const response=await fetch(speechEndpoint(settings)+'/health',{signal:AbortSignal.timeout(5000)});if(!response.ok)throw Error();const health=await response.json();status.textContent=health.voicetut_available?(health.loaded?'VoiceTut is loaded on '+health.device+'. Ready to generate.':'VoiceTut service is reachable. '+(health.local_available?'Local inference dependencies are installed; the first generation also checks model weights.':'Install local model weights or select hosted inference.')):'Speech service is running. Run tools/setup-voice.ps1 to install VoiceTut.';}
    catch{status.textContent='Could not reach VoiceTut. Start-VoiceTut.cmd starts the local service.';}
    finally{button.disabled=false;}
  });
}
function render(){
  const destination=route().split('/');
  if(destination[0]==='pdf'&&disposePdf.navigate&&disposePdf.bookId===destination[1]&&(disposePdf.isTurning()||Number(destination[2])!==Number(document.getElementById('pdf-workspace')?.dataset.page))){
    renderedRoute=route();disposePdf.navigate(destination[2]);return;
  }
  const r=route(),position=renderedRoute===r||(renderedRoute?.startsWith('read/')&&r.startsWith('read/'))?scrollY:routePositions.get(r)||0;
  if(renderedRoute)routePositions.set(renderedRoute,scrollY);
  if(speechOn)stopSpeech();
  excerptController?.dispose();excerptController=null;
  disposePdf();disposePdf=()=>{};
  disposeLibrary();disposeLibrary=()=>{};
  disposeCatalog();disposeCatalog=()=>{};
  disposeAccount();disposeAccount=()=>{};
  disposeReview();disposeReview=()=>{};
  disposeCorpus();disposeCorpus=()=>{};
  // Keep a running review when the reader opens its source passage.
  const [page,id]=r.split('/');
  const pages={home,library:fullLibrary,discover:()=>shell(discoverPage(),'Discover books'),prototype:()=>shell(studyCorpusPage(),'Study pilot'),account:()=>shell(accountPage(),'My account'),excerpts:library,review,notes:notesPage,stats,settings,cards:()=>shell(cardsPage(state),'Review')};
  root.innerHTML=page==='pdf'?shell(pdfPage(id,r.split('/')[2],state),'PDF reader'):page==='book'?bookDetail(id):page==='read'?readPage(id):page==='quiz'?quizPage():(pages[page]||notFound)();
  const key=page==='read'?'excerpt-'+id:page==='notes'?(editingNoteId?'edit-'+editingNoteId:'notebook'):null;
  const field=document.getElementById(page==='read'?'note-input':'notebook-input');
  if(key&&field)field.value=draftCache.get(key)??state.drafts[key]??(page==='notes'&&editingNoteId?state.notes.find(n=>n.id===editingNoteId)?.text:'')??'';
  if(page==='notes'&&editingNoteId)document.getElementById('note-lesson').value=editingLessonId;
  if(page==='pdf')disposePdf=mountPdf({getState:()=>state,update:updateState,notice,go,draftCache});
  if(page==='library')disposeLibrary=mountLibrary({getState:()=>state,notice});
  if(page==='discover')disposeCatalog=mountCatalog({notice,go});
  if(page==='prototype')disposeCorpus=mountStudyCorpus({notice,go});
  if(['review','cards'].includes(page))disposeReview=mountReviewRoom({area:document.getElementById('main-content'),getState:()=>state,update:updateState,go,notice,render});
  if(page==='account')disposeAccount=mountAccount({getState:()=>state,onChange:async()=>{state=loadState();draftCache.clear();editingNoteId=null;activeQuiz=hydrateQuiz(state.quizSession);saveError=false;try{await refreshDocuments();}catch{}render();},notice});
  root.querySelectorAll('a[href^="/api/"]').forEach(a=>a.setAttribute('href',scopedURL(a.getAttribute('href'))));
  if(page==='read')excerptController=mountExcerpt({id,getState:()=>state,update:updateState,notice,draftCache});
  if(page==='settings')mountVoiceSettings();
  showStorageStatus();
  document.title=`Midad · ${page==='home'?'Study companion':page.charAt(0).toUpperCase()+page.slice(1)}`;
  document.body.classList.toggle('dark-body',state.settings.dark);
  renderedRoute=r;
  window.scrollTo({top:position,behavior:'instant'});
}
let generatedPlayer=null;
let generatedUrl=null;
let ttsRequest=null;
function stopSpeech(){
  if('speechSynthesis' in window)window.speechSynthesis.cancel();
  if(ttsRequest){ttsRequest.abort();ttsRequest=null;}
  if(generatedPlayer){generatedPlayer.pause();generatedPlayer.src='';generatedPlayer=null;}
  if(generatedUrl){URL.revokeObjectURL(generatedUrl);generatedUrl=null;}
  speechOn=false;
}
function resetSpeechButton(){
  speechOn=false;
  const btn=document.querySelector('[data-action="listen"]');
  if(btn)btn.innerHTML=icon('play');
}
async function listen(id){
  if(speechOn){stopSpeech();render();return;}
  const lesson=getLesson(id);if(!lesson)return;
  const provider=state.settings.speechProvider||'device';
  if(provider==='voicetut'){excerptController?.speak(lesson.arabic);return;}
  if(provider==='device'){
    if(!('speechSynthesis' in window)){notice('Speech synthesis is not supported on this device.');return;}
    const utterance=new SpeechSynthesisUtterance(lesson.arabic);
    utterance.lang='ar-SA';utterance.rate=Number(state.settings.rate)||1;
    const available=window.speechSynthesis.getVoices();
    const arabic=available.find(v=>v.lang.toLowerCase().startsWith('ar'));
    if(!arabic){notice('No Arabic device voice is installed. The full Al-Ajurrumiyyah book has recorded audio in the library.');return;}utterance.voice=arabic;
    utterance.onend=resetSpeechButton;
    utterance.onerror=()=>{resetSpeechButton();notice('This device may need an installed Arabic text-to-speech voice.');};
    window.speechSynthesis.cancel();window.speechSynthesis.speak(utterance);speechOn=true;
    const btn=document.querySelector('[data-action="listen"]');if(btn)btn.innerHTML=icon('pause');
    notice(arabic?'Using an installed Arabic voice.':'Using device voice; Arabic pronunciation may vary.');
    return;
  }
  const base=(state.settings.speechEndpoint||'').trim().replace(/\/$/,'');
  if(!base){notice('Set up a neural speech endpoint in Settings first.');return;}
  let parsed;
  try {parsed=new URL(base);if(!['https:','http:'].includes(parsed.protocol)|| (parsed.protocol==='http:'&&!['localhost','127.0.0.1'].includes(parsed.hostname)))throw Error('invalid');}
  catch{notice('Use an HTTPS voice endpoint, or local HTTP on localhost.');return;}
  const controller=new AbortController();ttsRequest=controller;
  speechOn=true;
  const btn=document.querySelector('[data-action="listen"]');if(btn)btn.innerHTML=icon('pause');
  notice('Requesting narrated audio from your '+(provider==='habibi'?'Habibi-TTS':'ArTST')+' server…');
  try{
    const response=await fetch(base+'/v1/tts/synthesize',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({provider,text:lesson.arabic,lesson_id:id,language:'ar',style:'msa'}),signal:controller.signal});
    if(!response.ok)throw Error('Speech server returned '+response.status);
    const type=response.headers.get('Content-Type')||'';
    if(!type.startsWith('audio/'))throw Error('Speech server must return audio/wav or audio/mpeg');
    const blob=await response.blob();if(ttsRequest!==controller)return;
    generatedUrl=URL.createObjectURL(blob);generatedPlayer=new Audio(generatedUrl);
    generatedPlayer.playbackRate=Number(state.settings.rate)||1;
    generatedPlayer.onended=()=>{stopSpeech();resetSpeechButton();};
    generatedPlayer.onerror=()=>{stopSpeech();resetSpeechButton();notice('The generated audio could not be played.');};
    await generatedPlayer.play();
  }catch(err){
    if(controller.signal.aborted)return;
    stopSpeech();resetSpeechButton();notice(err.message||'Neural speech is unavailable.');
  }finally{if(ttsRequest===controller)ttsRequest=null;}
}
function saveNote(text,lessonId='',id=null){
  const value=text.trim();if(!value){notice('Write a note before saving.');return false;}
  if(value.length>50000){notice('Keep each note under 50,000 characters. Split this into several notes.');return false;}
  if(!updateState(s=>{
    if(id){const target=s.notes.find(n=>n.id===id);if(!target)throw Error('This note no longer exists.');target.text=value;if(target.lessonId!==lessonId)delete target.highlightId;target.lessonId=lessonId;target.updatedAt=new Date().toISOString();}
    else s.notes.push({id:crypto.randomUUID(),text:value,lessonId,createdAt:new Date().toISOString(),...(s.drafts['excerpt-anchor-'+lessonId]?{highlightId:s.drafts['excerpt-anchor-'+lessonId]}:{})});
    delete s.drafts[route().startsWith('read/')?'excerpt-'+lessonId:id?'edit-'+id:'notebook'];
  })){notice('Note was not saved. Copy your text or export a backup before leaving.');return false;}
  draftCache.delete(route().startsWith('read/')?'excerpt-'+lessonId:id?'edit-'+id:'notebook');editingNoteId=null;render();notice('Your note has been saved on this device.');return true;
}
root.addEventListener('click',event=>{
  const favorite=event.target.closest('[data-favorite-book]');
  if(favorite){
    const id=favorite.dataset.favoriteBook;
    if(!updateState(s=>{if(s.favorites[id])delete s.favorites[id];else s.favorites[id]=true;}))return;
    const saved=!!state.favorites[id];
    root.querySelectorAll('[data-favorite-book]').forEach(button=>{if(button.dataset.favoriteBook===id){button.setAttribute('aria-pressed',String(saved));button.textContent=saved?'♥ Saved':'♡ Save for later';button.setAttribute('aria-label',`${saved?'Remove':'Add'} ${getEdition(id)?.title||'book'} ${saved?'from':'to'} favorites`);}});
    document.dispatchEvent(new Event('midad-library-change'));
    if(!document.contains(favorite))root.querySelector(`[data-favorite-book="${id}"]`)?.focus({preventScroll:true});
    notice(saved?'Book saved for later.':'Book removed from saved shelf.');return;
  }
  const goTarget=event.target.closest('[data-go]');if(goTarget){go(goTarget.dataset.go);return;}
  const btn=event.target.closest('[data-action]');if(!btn)return;
  const action=btn.dataset.action,id=btn.dataset.id;
  if(action==='mark-read'){if(updateState(s=>{s.reads[id]={date:today(),at:new Date().toISOString()};recordReading(s,id);})){render();notice('Passage added to today’s reading history.');}}
  if(action==='bookmark'){if(updateState(s=>{s.bookmarks[id]=!s.bookmarks[id];})){render();notice(state.bookmarks[id]?'Passage bookmarked.':'Bookmark removed.');}}
  if(action==='font-minus'||action==='font-plus')commit(s=>{s.settings.fontScale=Math.min(1.45,Math.max(.8,Math.round((s.settings.fontScale+(action==='font-plus'?.1:-.1))*10)/10));});
  if(action==='reading-mode'){stopSpeech();commit(s=>{s.settings.readerMode=id;});}
  if(action==='listen')listen(id);
  if(action==='save-note')saveNote(document.getElementById('note-input').value,id);
  if(action==='save-notebook')saveNote(document.getElementById('notebook-input').value,document.getElementById('note-lesson').value,editingNoteId);
  if(action==='edit-note'){editingNoteId=id;editingLessonId=state.notes.find(n=>n.id===id)?.lessonId||'';render();document.getElementById('notebook-input')?.focus();}
  if(action==='cancel-edit'){const key='edit-'+editingNoteId;if(updateState(s=>{delete s.drafts[key];})){draftCache.delete(key);editingNoteId=null;render();}}
  if(action==='delete-note'){if(window.confirm('Delete this note?')&&updateState(s=>{s.notes=s.notes.filter(n=>n.id!==id);delete s.drafts['edit-'+id];})){draftCache.delete('edit-'+id);if(editingNoteId===id)editingNoteId=null;render();notice('Note deleted.');}}
  if(action==='toggle-dark')commit(s=>{s.settings.dark=!s.settings.dark;});
  if(action==='start-quiz')startQuiz(id);
  if(action==='choose-answer'&&activeQuiz&&!activeQuiz.answered){activeQuiz.selected=Number(id);if(persistQuiz())render();}
  if(action==='submit-answer'&&activeQuiz&&activeQuiz.selected!==null&&!activeQuiz.answered){const q=activeQuiz.items[activeQuiz.index];activeQuiz.answers.push({id:q.id,lessonId:q.lessonId,correct:activeQuiz.selected===q.answer});activeQuiz.answered=true;if(persistQuiz())render();else{activeQuiz.answers.pop();activeQuiz.answered=false;}}
  if(action==='next-question'&&activeQuiz&&activeQuiz.answered){activeQuiz.index++;if(activeQuiz.index===activeQuiz.items.length){if(!finishQuiz()){activeQuiz.index--;return;}}else{activeQuiz.selected=null;activeQuiz.answered=false;if(!persistQuiz())return;}render();}
  if(action==='close-quiz'){activeQuiz=null;if(persistQuiz())go('review');}
  if(action==='save-speech-endpoint'){const v=document.getElementById('speech-endpoint')?.value.trim()||'';if(v){try{const u=new URL(v);if(!['https:','http:'].includes(u.protocol)||(u.protocol==='http:'&&!['localhost','127.0.0.1'].includes(u.hostname)))throw Error();}catch{notice('Use HTTPS or local HTTP (localhost).');return;}}if(commit(s=>{s.settings.speechEndpoint=v;}))notice('Speech endpoint saved locally.');}
  if(action==='export-data'){
    const file=new Blob([JSON.stringify({format:'midad-backup',version:3,state,exportedAt:new Date().toISOString()},null,2)],{type:'application/json'});
    const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=`midad-study-${today()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);notice('Export file created.');
  }
});
// Source scans may be blocked by an offline browser or image host. Never substitute a synthetic page.
root.addEventListener('error',event=>{
  const img=event.target;
  if(!img.matches?.('.real-scan img'))return;
  img.hidden=true;
  const figure=img.closest('.real-scan');
  if(!figure||figure.querySelector('.scan-image-fallback'))return;
  const fallback=document.createElement('div');
  fallback.className='scan-image-fallback';
  fallback.innerHTML='<strong>Scan preview unavailable</strong><p>The authentic page image could not load here. You can still open the complete public-domain edition at Wikimedia Commons.</p>';
  figure.prepend(fallback);
},true);
root.addEventListener('change',event=>{
  if(event.target.id==='audio-speed'){if(updateState(s=>{s.settings.rate=Number(event.target.value);})&&speechOn){stopSpeech();notice('Playback speed updated. Press play to restart.');}}
  if(event.target.id==='speech-provider'){stopSpeech();if(commit(s=>{s.settings.speechProvider=event.target.value;}))notice('Narration engine selected.');}
  if(event.target.id==='note-lesson'&&editingNoteId)editingLessonId=event.target.value;
});
let selectedCategory='All';
root.addEventListener('play',event=>{if(event.target instanceof HTMLMediaElement){root.querySelectorAll('audio').forEach(audio=>{if(audio!==event.target)audio.pause();});if('speechSynthesis' in window)window.speechSynthesis.cancel();}},true);
root.addEventListener('input',event=>{
  if(['note-input','notebook-input'].includes(event.target.id)){
    const key=event.target.id==='note-input'?'excerpt-'+route().split('/')[1]:editingNoteId?'edit-'+editingNoteId:'notebook';
    draftCache.set(key,event.target.value);if(!updateState(s=>{s.drafts[key]=event.target.value;}))notice('Draft could not be saved. Keep this tab open and copy your text.');
  }
  if(event.target.id==='book-search'){filterBooks();}
  if(event.target.id==='notes-search'){
    const query=normalize(event.target.value);
    document.querySelectorAll('.note-card').forEach(card=>card.hidden=!normalize(card.dataset.search).includes(query));
  }
});
root.addEventListener('click',event=>{
  const chip=event.target.closest('[data-filter]');if(!chip)return;
  selectedCategory=chip.dataset.filter;
  document.querySelectorAll('[data-filter]').forEach(x=>x.classList.toggle('selected',x===chip));
  filterBooks();
});
function normalize(str){return String(str).toLowerCase().normalize('NFKD').replace(/[\u064b-\u065f\u0670]/g,'').replace(/[أإآ]/g,'ا').trim();}
function filterBooks(){
  const input=document.getElementById('book-search');if(!input)return;
  const query=normalize(input.value);let shown=0;
  document.querySelectorAll('#library-books .book-card').forEach((card,i)=>{
    const b=BOOKS[i];const ok=(selectedCategory==='All'||b.category===selectedCategory)&&normalize([b.title,b.english,b.author,b.category,b.description].join(' ')).includes(query);
    card.hidden=!ok;if(ok)shown++;
  });
  document.getElementById('library-empty').hidden=Boolean(shown);
}
window.addEventListener('hashchange',()=>{selectedCategory='All';render();});
window.addEventListener('beforeunload',event=>{if(saveError&&draftCache.size){event.preventDefault();event.returnValue='';}});
window.addEventListener('storage',event=>{
  if(event.key==='midad-active-account'){
    // Cookies are shared across tabs. Stop stale editors before they can save
    // one person's in-memory study data under another person's session.
    stopSpeech();disposePdf();disposeLibrary();disposeCatalog();disposeAccount();disposeReview();disposeCorpus();location.reload();return;
  }
  if(event.key===studyStorageKey()){state=loadState();showStorageStatus();notice('Study data updated in another tab. Reopen this page to see the latest notes.');}
});
root.addEventListener('change',async event=>{
  if(event.target.id!=='restore-file')return;
  const file=event.target.files[0];if(!file)return;
  try{if(file.size>15_000_000)throw Error('Backup is too large (15 MB maximum).');const restored=validateState(JSON.parse(await file.text()));if(!confirm(`Restore ${restored.notes.length} notes and saved study progress? This replaces the data on this device. Export your current data first.`))return;if(!restoreState(restored))throw Error('Restore failed. Your current data has not been replaced.');state=restored;draftCache.clear();editingNoteId=null;activeQuiz=null;saveError=false;render();notice('Backup restored successfully.');}catch(error){notice(error.message||'Invalid backup file.');}finally{event.target.value='';}
});
root.addEventListener('click',async event=>{
  if(event.target.closest('[data-action="recovery-export"]')){const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([recoveryData()],{type:'application/json'}));link.download='midad-recovery.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);}
  if(event.target.closest('[data-action="clear-downloads"]')&&confirm('Remove downloaded PDFs and audio? Your notes and reading history will remain.')){try{await caches.delete(mediaCacheName());notice('Offline book and audio downloads removed.');}catch{notice('Could not clear downloaded files.');}}
});
if('serviceWorker' in navigator && location.protocol!=='file:' && location.protocol!=='capacitor:'){
  const registerWorker=()=>navigator.serviceWorker.register('./service-worker.js').catch(()=>{});
  if(document.readyState==='complete')registerWorker();else window.addEventListener('load',registerWorker,{once:true});
}
render();
refreshDocuments().then(()=>{if(['home','stats'].includes(route().split('/')[0])||route().startsWith('pdf/doc-')&&!document.getElementById('pdf-workspace'))render();}).catch(()=>{});
