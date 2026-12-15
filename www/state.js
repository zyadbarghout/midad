import {runtime} from './runtime.js';
import {studyStorageKey} from './account-scope.js';
export function localDay(value = new Date()) {
  const d = new Date(value);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
export function shiftDay(ymd, days) {
  const [year,month,day] = ymd.split('-').map(Number);
  const d = new Date(Date.UTC(year, month-1, day+days, 12));
  return d.toISOString().slice(0,10);
}
export function dayDifference(a,b) {
  const toUTC = ymd => {const [y,m,d]=ymd.split('-').map(Number); return Date.UTC(y,m-1,d,12);};
  return Math.round((toUTC(b)-toUTC(a))/86400000);
}
export function blankState() {
  return {schemaVersion:3, reads:{}, readingEvents:[], bookmarks:{}, favorites:{}, notes:[], drafts:{}, highlights:[], pdfProgress:{}, pdfBookmarks:{}, audioProgress:{}, audioBookmarks:{}, quizHistory:[], reviewPlan:{}, studyCards:[],cardSchedule:{},recallSession:null,quizSession:null,settings:{fontScale:1, rate:1, audioRate:1, audioAutoNext:false, dark:false, readerMode:'book', scanView:'spread', speechProvider:'voicetut', speechBackend:runtime.defaultSpeechBackend, speechVoice:'Mohammed', speechEndpoint:'',allowOnlineSpeech:false,deviceVoice:''}};
}
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const safeId = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,160}$/.test(value) && !['__proto__','constructor','prototype'].includes(value);
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value;
export function validateState(input) {
  const saved=input?.format==='midad-backup'?input.state:input;
  if(!object(saved)||!Array.isArray(saved.notes)||!object(saved.reads)||!object(saved.settings)) throw Error('This is not a Midad study backup.');
  if(saved.schemaVersion!==undefined&&(!Number.isInteger(saved.schemaVersion)||saved.schemaVersion<1||saved.schemaVersion>3)) throw Error('This backup needs a supported version of Midad.');
  const s=blankState();
  const map=(name,valid)=>{if(saved[name]!==undefined&&!object(saved[name]))throw Error('Invalid '+name+' in backup.');for(const [key,value] of Object.entries(saved[name]||{})){if(!safeId(key)||!valid(value))throw Error('Invalid '+name+' entry.');s[name][key]=value;}};
  map('reads',v=>object(v)&&date(v.date));
  map('bookmarks',v=>typeof v==='boolean');
  map('favorites',v=>typeof v==='boolean');
  map('reviewPlan',v=>object(v)&&date(v.due)&&Number.isInteger(v.level)&&v.level>=0&&v.level<=5);
  map('drafts',v=>typeof v==='string'&&v.length<=50000);
  const timestamp=v=>v===undefined||(typeof v==='string'&&!Number.isNaN(Date.parse(v)));
  if(saved.highlights!==undefined&&!Array.isArray(saved.highlights))throw Error('Invalid highlights in backup.');
  const highlightIds=new Set();
  s.highlights=(saved.highlights||[]).map(h=>{
    if(!object(h)||!safeId(h.id)||highlightIds.has(h.id)||!['yellow','rose','blue','green','purple'].includes(h.color)||typeof h.createdAt!=='string'||!timestamp(h.createdAt))throw Error('Invalid highlight.');
    highlightIds.add(h.id);
    if(h.style!==undefined&&!['highlight','underline'].includes(h.style)||h.opacity!==undefined&&(!Number.isFinite(h.opacity)||h.opacity<.15||h.opacity>.8))throw Error('Invalid annotation style.');
    const appearance={...(h.style?{style:h.style}:{}),...(h.opacity!==undefined?{opacity:h.opacity}:{})};
    if(h.kind==='region'){
      const r=h.rect;
      if(!safeId(h.pdfId)||!Number.isInteger(h.page)||h.page<1||h.page>100000||!object(r)||![r.x,r.y,r.w,r.h].every(Number.isFinite)||r.x<0||r.y<0||r.w<=0||r.h<=0||r.x+r.w>1.000001||r.y+r.h>1.000001)throw Error('Invalid page highlight.');
      if(h.rects!==undefined&&(!Array.isArray(h.rects)||h.rects.length>500||h.rects.some(v=>!object(v)||![v.x,v.y,v.w,v.h].every(Number.isFinite)||v.x<0||v.y<0||v.w<=0||v.h<=0||v.x+v.w>1.000001||v.y+v.h>1.000001)))throw Error('Invalid text geometry.');
      if(h.quote!==undefined&&(typeof h.quote!=='string'||h.quote.length>50000))throw Error('Invalid annotation quotation.');
      return {id:h.id,kind:h.kind,pdfId:h.pdfId,page:h.page,color:h.color,rect:{x:r.x,y:r.y,w:r.w,h:r.h},createdAt:h.createdAt,...appearance,...(h.rects?{rects:h.rects.map(v=>({x:v.x,y:v.y,w:v.w,h:v.h}))}:{}),...(h.quote!==undefined?{quote:h.quote}:{})};
    }
    if(h.kind!=='text'||!safeId(h.lessonId)||!Number.isInteger(h.start)||!Number.isInteger(h.end)||h.start<0||h.end<=h.start||h.end>1000000||typeof h.quote!=='string'||h.quote.length>50000)throw Error('Invalid text highlight.');
    return {id:h.id,kind:h.kind,lessonId:h.lessonId,start:h.start,end:h.end,quote:h.quote,color:h.color,createdAt:h.createdAt,...appearance};
  });
  if(s.highlights.length>10000)throw Error('Too many highlights in backup.');
  map('pdfProgress',v=>object(v)&&Number.isInteger(v.page)&&v.page>=1&&v.page<=100000&&timestamp(v.at));
  map('pdfBookmarks',v=>Array.isArray(v)&&v.length<=10000&&v.every(p=>Number.isInteger(p)&&p>=1&&p<=100000));
  map('audioProgress',v=>object(v)&&Number.isFinite(v.time)&&v.time>=0&&v.time<86400&&timestamp(v.at));
  const audioMarkIds=new Set();
  map('audioBookmarks',v=>Array.isArray(v)&&v.length<=1000&&v.every(m=>{
    if(!object(m)||!safeId(m.id)||audioMarkIds.has(m.id)||!Number.isFinite(m.time)||m.time<0||m.time>=86400||typeof m.label!=='string'||m.label.length>240||typeof m.createdAt!=='string'||!timestamp(m.createdAt))return false;
    audioMarkIds.add(m.id);return true;
  }));
  if(saved.notes.length>10000)throw Error('This backup contains too many notes.');
  const ids=new Set();
  s.notes=saved.notes.map(n=>{if(!object(n)||!safeId(n.id)||ids.has(n.id)||typeof n.text!=='string'||n.text.length>50000||typeof n.createdAt!=='string'||Number.isNaN(Date.parse(n.createdAt))||!timestamp(n.updatedAt)||(n.highlightId!==undefined&&!safeId(n.highlightId)))throw Error('Invalid note in backup.');ids.add(n.id);if(n.pdfId&&(!safeId(n.pdfId)||!Number.isInteger(n.page)||n.page<1||n.page>100000))throw Error('Invalid note page.');return {id:n.id,text:n.text,lessonId:typeof n.lessonId==='string'?n.lessonId:'',createdAt:n.createdAt,...(n.updatedAt?{updatedAt:n.updatedAt}:{}),...(n.pdfId?{pdfId:n.pdfId,page:n.page}:{}),...(n.highlightId?{highlightId:n.highlightId}:{})};});
  s.readingEvents=saved.readingEvents||Object.entries(s.reads).map(([id,r])=>({id,date:r.date}));
  if(!Array.isArray(s.readingEvents)||s.readingEvents.some(e=>!object(e)||typeof e.id!=='string'||!date(e.date)))throw Error('Invalid reading history.');
  s.quizHistory=saved.quizHistory||[];
  if(!Array.isArray(s.quizHistory)||s.quizHistory.some(h=>!object(h)||!Number.isInteger(h.total)||h.total<1||!Number.isInteger(h.correct)||h.correct<0||h.correct>h.total||Number.isNaN(Date.parse(h.completedAt))||!Array.isArray(h.answers)||h.answers.some(a=>!object(a)||!safeId(a.id)||typeof a.correct!=='boolean')))throw Error('Invalid quiz history.');
  s.quizHistory=s.quizHistory.map(h=>({...h,modeLabel:({daily:'Today’s',past:'Past days',due:'Scheduled',all:'Mixed',cards:'Book cards'})[h.mode]||'Study'}));
  const cards=saved.studyCards||[],cardIds=new Set();
  if(!Array.isArray(cards)||cards.length>10000)throw Error('Invalid study cards.');
  s.studyCards=cards.map(c=>{
    if(!object(c)||!safeId(c.id)||cardIds.has(c.id)||!['recall','choice'].includes(c.type)||typeof c.front!=='string'||!c.front.trim()||c.front.length>10000||typeof c.back!=='string'||!c.back.trim()||c.back.length>50000||typeof c.createdAt!=='string'||!timestamp(c.createdAt))throw Error('Invalid study card.');
    cardIds.add(c.id);
    for(const k of ['quote','title','lessonId','pdfId'])if(c[k]!==undefined&&(typeof c[k]!=='string'||c[k].length>(k==='quote'?50000:500)))throw Error('Invalid card reference.');
    for(const k of ['lessonId','pdfId'])if(c[k]&&!safeId(c[k]))throw Error('Invalid card source identifier.');
    if(c.page!==undefined&&(!Number.isInteger(c.page)||c.page<1||c.page>100000))throw Error('Invalid card page.');
    if(c.type==='choice'&&(!Array.isArray(c.choices)||c.choices.length<2||c.choices.length>6||c.choices.some(v=>typeof v!=='string'||!v.trim()||v.length>1000)||!Number.isInteger(c.answer)||c.answer<0||c.answer>=c.choices.length))throw Error('Invalid card choices.');
    return {id:c.id,type:c.type,front:c.front,back:c.back,createdAt:c.createdAt,verified:c.verified===true,...Object.fromEntries(['quote','title','lessonId','pdfId','page'].filter(k=>c[k]!==undefined).map(k=>[k,c[k]])),...(c.type==='choice'?{choices:c.choices,answer:c.answer}:{})};
  });
  map('cardSchedule',v=>object(v)&&Number.isFinite(v.dueAt)&&v.dueAt>=0&&Number.isFinite(v.intervalDays)&&v.intervalDays>=0&&v.intervalDays<=36500&&Number.isInteger(v.repetitions)&&v.repetitions>=0&&Number.isInteger(v.lapses)&&v.lapses>=0);
  if(saved.recallSession){const r=saved.recallSession;if(!object(r)||!Array.isArray(r.ids)||r.ids.length>1000||r.ids.some(id=>!safeId(id))||!Number.isInteger(r.index)||r.index<0||r.index>r.ids.length||typeof r.revealed!=='boolean'||!Array.isArray(r.ratings)||r.ratings.some(v=>!safeId(v.id)||!['again','hard','good','easy'].includes(v.rating)))throw Error('Invalid recall session.');s.recallSession={ids:r.ids,index:r.index,revealed:r.revealed,ratings:r.ratings,choice:Number.isInteger(r.choice)?r.choice:null,mode:r.mode==='quiz'?'quiz':'review'};}
  if(saved.quizSession){const q=saved.quizSession;if(!object(q)||!Array.isArray(q.ids)||q.ids.length>100||q.ids.some(id=>!safeId(id))||!['daily','past','due','all','practice'].includes(q.mode)||!Number.isInteger(q.index)||q.index<0||q.index>q.ids.length||!Array.isArray(q.answers)||q.answers.some(a=>!object(a)||!safeId(a.id)||typeof a.correct!=='boolean'))throw Error('Invalid quiz session.');s.quizSession={mode:q.mode,ids:q.ids,index:q.index,selected:Number.isInteger(q.selected)?q.selected:null,answered:q.answered===true,answers:q.answers,completed:q.completed===true};}
  const p=saved.settings;
  s.settings={fontScale:Math.min(1.45,Math.max(.8,Number(p.fontScale)||1)),rate:[.8,1,1.2].includes(Number(p.rate))?Number(p.rate):1,dark:p.dark===true,readerMode:p.readerMode==='source'?'source':'book',scanView:p.scanView==='single'?'single':'spread',speechProvider:['voicetut','device','habibi','artst'].includes(p.speechProvider)?p.speechProvider:'voicetut',speechBackend:['device','space','local'].includes(p.speechBackend)?p.speechBackend:runtime.defaultSpeechBackend,speechVoice:typeof p.speechVoice==='string'&&/^[A-Za-z]{1,40}$/.test(p.speechVoice)?p.speechVoice:'Mohammed',speechEndpoint:typeof p.speechEndpoint==='string'?p.speechEndpoint.slice(0,2000):''};
  if(runtime.processing==='browser'&&s.settings.speechBackend==='local')s.settings.speechBackend='device';
  s.settings.allowOnlineSpeech=p.allowOnlineSpeech===true;
  s.settings.deviceVoice=typeof p.deviceVoice==='string'?p.deviceVoice.slice(0,200):'';
  s.settings.audioRate=[.75,.8,1,1.2,1.25,1.5,1.75,2].includes(Number(p.audioRate))?Number(p.audioRate):1;
  s.settings.audioAutoNext=p.audioAutoNext===true;
  return s;
}
export let storageWarning='';
export function loadState() {
  try {
    const raw=localStorage.getItem(studyStorageKey());
    const loaded=raw===null?blankState():validateState(JSON.parse(raw));
    storageWarning='';
    return loaded;
  } catch {storageWarning='Saved data could not be loaded. Export the recovery copy in Settings before making changes.';return blankState();}
}
export function saveState(s) { try {if(storageWarning)return false; localStorage.setItem(studyStorageKey(),JSON.stringify(s));if(typeof window!=='undefined')window.dispatchEvent(new Event('midad:state-saved'));return true; } catch { return false; } }
export function restoreState(s) {try{localStorage.setItem(studyStorageKey(),JSON.stringify(validateState(s)));storageWarning='';if(typeof window!=='undefined')window.dispatchEvent(new Event('midad:state-saved'));return true;}catch{return false;}}
export function recoveryData(){try{return localStorage.getItem(studyStorageKey())||'{}';}catch{return '{}';}}
export function recordReading(state,id,day=localDay()) {
  if(!state.readingEvents.some(e=>e.id===id&&e.date===day))state.readingEvents.push({id,date:day});
}
export function studiedPdfPages(state,editionId,pageCount=100000) {
  const prefix=editionId+'-page-';
  return [...new Set(state.readingEvents.filter(e=>e.id.startsWith(prefix)).map(e=>Number(e.id.slice(prefix.length))).filter(p=>Number.isInteger(p)&&p>=1&&p<=pageCount))].sort((a,b)=>a-b);
}
export function computeStreak(reads, reference=localDay()) {
  const days=new Set(Object.values(reads).map(v=>v.date).filter(Boolean));
  let cursor=days.has(reference)?reference:shiftDay(reference,-1);
  let streak=0;
  while(days.has(cursor) && streak<36500) {streak++;cursor=shiftDay(cursor,-1);}
  return streak;
}
export function updateReviewPlan(plan, questionId, correct, today=localDay()) {
  const old=plan[questionId]||{level:0};
  const level=correct?Math.min((old.level||0)+1,5):0;
  const intervals=[1,2,4,7,14,30];
  return {...plan,[questionId]:{level,due:shiftDay(today,intervals[level]),lastAttempt:today}};
}
export function escapeHTML(text='') {
  return String(text).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
