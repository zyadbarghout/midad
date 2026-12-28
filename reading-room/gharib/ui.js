// What is written over the world: talk, choices, signs, the notebook, the map, the debate.
import {G,frame,act,head} from './play.js';
import * as sound from './sound.js';
import * as voice from './voice.js';
export const $=q=>document.querySelector(q);const wait=ms=>new Promise(r=>setTimeout(r,ms));
export const el=(tag,o={},...kids)=>{const e=document.createElement(tag);for(const k in o)k==='on'?e.addEventListener('click',o[k]):k in e&&k!=='list'?e[k]=o[k]:e.setAttribute(k,o[k]);e.append(...kids.filter(x=>x!==null&&x!==undefined));return e;};
// {he|she} follows the player's choice, {name} is the player's name.
export const say4=t=>t.replaceAll('{name}',G.save.name).replace(/\{([^{}|]*)\|([^{}|]*)\}/g,(_,m,f)=>G.save.girl?f:m);
export const digits=n=>String(n).replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[d]);

// A star of its own for every text, drawn from its name.
export function star(id,lit=true){let h=7;for(const c of id)h=(h*31+c.charCodeAt(0))>>>0;const r=k=>{h=(h*1103515245+12345)>>>0;return(h>>>9)%k;};const n=[8,10,12,16][r(4)],hue=[34,172,14,205,48,330][r(6)],skip=2+r(Math.max(1,n/2-2)),ring=(R,q,rot=0)=>{let d='';for(let i=0;i<n*2;i++){const a=rot+i*Math.PI/n,k=i%2?R*q:R;d+=(i?'L':'M')+(50+Math.sin(a)*k).toFixed(2)+' '+(50-Math.cos(a)*k).toFixed(2);}return d+'Z';};
  let web='';for(let i=0;i<n;i++){const a=i*2*Math.PI/n,b=a+skip*2*Math.PI/n;web+=`M${(50+Math.sin(a)*46).toFixed(2)} ${(50-Math.cos(a)*46).toFixed(2)}L${(50+Math.sin(b)*46).toFixed(2)} ${(50-Math.cos(b)*46).toFixed(2)}`;}const c=lit?`hsl(${hue} 85% 66%)`:'#6a6f92',e=lit?`hsl(${(hue+150)%360} 48% 46%)`:'#3c4164';
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="${ring(47,.8)}" fill="#0b0e20" stroke="${c}" stroke-width="1.2"/><path d="${web}" stroke="${c}" stroke-width=".7" opacity=".75"/><path d="${ring(33,.72,Math.PI/n)}" fill="${e}" stroke="${c}" stroke-width="1"/><path d="${ring(21,.62)}" fill="${c}"/><path d="${ring(10,.6,Math.PI/n)}" fill="#0b0e20"/></svg>`;}

// ---- talk ----
let next=null,typed=true,lineN=0;export const waiting=()=>!!next||$('#choices').children.length>0;const talk=$('#talk'),sheet=$('#sheet'),box=$('#sheetBox');
const advance=()=>{if(!next){if(!$('#choices').children.length)G.story?.hurry();return;}if(!typed){typed=true;for(const s of $('#talkText').children)s.style.animation='none',s.style.opacity=1;talk.classList.add('ready');return;}const n=next;next=null;n();};
talk.addEventListener('click',e=>{if(!e.target.closest('#choices'))advance();});
let cardAt=0;const go=['KeyE','Enter','Space'];
// A key that was used here goes no further. The E that ended a talk used to reach the world as well, and began the same talk again.
addEventListener('keydown',e=>{if(e.repeat)return;const mine=()=>{e.preventDefault();e.stopImmediatePropagation();};
  if(!sheet.hidden){// A card closes with E too, once there was a moment to see it.
    if(e.code==='KeyE'&&sheet.dataset.card&&!e.target.matches?.('input')){mine();if(performance.now()-cardAt>450)(box.contains(document.activeElement)&&document.activeElement.matches('button')?document.activeElement:box.querySelector('.go'))?.click();}return;}
  if(!$('#duel').hidden&&talk.hidden){const k={ArrowRight:'prev',ArrowLeft:'next',KeyQ:'press',KeyE:'show',Enter:'show'}[e.code];if(k){mine();$(`#duel [data-d=${k}]`).click();}return;}
  if(talk.hidden&&!(G.locked&&G.started&&$('#play').hidden))return;
  const b=[...$('#choices').children];if(!b.length){if(go.includes(e.code)){mine();advance();}return;}
  const k='1234567'.indexOf(e.key),on=b.indexOf(document.activeElement);
  if(k>=0&&b[k]){mine();b[k].click();}
  else if(go.includes(e.code)&&(on>=0||b.length===1)){mine();b[Math.max(0,on)].click();}
  else if(go.includes(e.code)){mine();b[0].focus();}
  else if(e.code==='ArrowDown'||e.code==='ArrowUp'){mine();b[(i=>(i+b.length)%b.length)(on<0?(e.code==='ArrowDown'?0:-1):on+(e.code==='ArrowDown'?1:-1))].focus();}});
// Is there something on the screen that wants the pointer? A plain line of talk does not: a click anywhere goes on.
export const clickable=()=>$('#choices').children.length>0||!$('#duel').hidden||$('#play').classList.contains('full')&&!$('#play').hidden;
export const goOn=()=>{if(!clickable()&&(!talk.hidden||G.locked)&&sheet.hidden)advance();};
export function film(on){document.body.classList.toggle('film',on);}
export function hush(){voice.hush();talk.hidden=true;$('#choices').replaceChildren();next=null;lineN++;}
// Everything a scene may have left on the screen.
export function clear(){hush();film(false);duel(false);duelPick=null;document.body.classList.remove('dueling');caption(null);meter(null);tip('');$('#cross').hidden=true;if(!sheet.hidden)closeSheet();}
export function line(name,text,o={}){return new Promise(ok=>{
  talk.hidden=false;talk.classList.toggle('tale',!!o.tale);talk.classList.remove('ready');$('#talkName').textContent=name||'';const p=$('#talkText');p.replaceChildren();const words=say4(text).split(' ');typed=false;let i=0;
  for(const w of words){const s=el('span',{textContent:w+' '});s.style.animationDelay=(i++*.042)+'s';p.append(s);}
  const n=words.length;if(o.voice)voice.speak(o.voice,text,o.f);
  const me=++lineN;// When nobody says anything more, the words do not stay on the screen.
  const mine=next=()=>{voice.hush();ok();setTimeout(()=>{if(me===lineN&&!waiting())talk.hidden=true;},260);};const t0=setTimeout(()=>{if(next===mine){typed=true;talk.classList.add('ready');}},n*42+180);void t0;});}
export function choose(list){return new Promise(ok=>{const box=$('#choices');next=null;document.exitPointerLock?.();talk.hidden=false;talk.classList.remove('ready');box.replaceChildren(...list.map((t,i)=>{const b=el('button',{on:e=>{e.stopPropagation();sound.tick();box.replaceChildren();ok(i);}},el('kbd',{textContent:digits(i+1)}),el('span',{textContent:say4(t)}));b.style.animationDelay=i*.06+'s';return b;}));});}

// ---- signs over the world ----
// Goals and hints speak to a girl as a girl: ordinary commands take a ي, the odd ones are listed.
const commands=new Set('انظر اسأل افتح خذ اصعد ابحث اقترب اتبع أشعل اركب كلّم انزل ارجع أخبر اسمع اطرق افحص اضغط قف ادخل اجلس اغرس احمل ضع ارفع انتظر استقبل اذهب اخرج اعبر اقفز ابن تكلّم تحدّث بشّر أسند ثبّت التقط الحق أغلق أرسل تمهّل واجه حيّ تزلّج أر مرّ سدّ خفّف عرّف حرّك انزلق خمّن تصفّح أتمم عمّر اجمع ساعد أسرع المس اصطد امش اسق احك أبعد أفلت ابتعد أضئ راقب استند اهبط أنزل عبّئ اسحب ارسم وجّه انتبه أصغ صِل طابق'.split(' ')),odd={سر:'سيري',عد:'عودي',اقرأ:'اقرئي',املأ:'املئي',املأها:'املئيها',أعطه:'أعطيه',أعد:'أعيدي',هات:'هاتي',واصل:'واصلي',اختر:'اختاري',قدها:'قوديها',اجمعهم:'اجمعيهم',اسأله:'اسأليه',أغلقها:'أغلقيها',باعد:'باعدي',اتبعه:'اتبعيه',أصغ:'أصغي',أبق:'أبقي',خذه:'خذيه',ارم:'ارمي',ناد:'نادي',املأه:'املئيه'};
export const command=t=>!G.save?.girl?say4(t):say4(t).replace(/[\u0621-\u0652]+/g,w=>{if(w==='وقف'||w==='ابن')return w;const b=w.replace(/[\u064e-\u0650\u0652]/g,'');for(const [p,r] of [['',b],[b[0],b.slice(1)]])if(!p||'وف'.includes(p)){if(odd[r])return p+odd[r];if(commands.has(r))return p+r+'ي';}return w;});
export const dirhams=n=>`${digits(n)} ${n%100>2&&n%100<11?'دراهم':n%100>10?'درهمًا':'درهم'}`;
export const toast=t=>{const d=el('div',{textContent:command(t)});$('#toasts').append(d);setTimeout(()=>d.remove(),3700);};
let tipT=0;export function tip(t,ms=9000){const e=$('#tip');clearTimeout(tipT);if(!t){e.hidden=true;return;}e.innerHTML=command(t);e.hidden=false;tipT=setTimeout(()=>e.hidden=true,ms);}
export function goal(chapter,text){const g=$('#goal');$('#goalChapter').textContent=chapter||'';const t=text?command(text):'';if($('#goalText').textContent!==t){$('#goalText').textContent=t;g.classList.remove('new');void g.offsetWidth;g.classList.add('new');}}
export function prompt(label){const p=$('#prompt');if(!label){p.hidden=true;return;}label=command(label);const s=p.querySelector('span');if(p.hidden||s.textContent!==label){s.textContent=label;p.hidden=false;p.style.animation='none';void p.offsetWidth;p.style.animation='';}}
export function meter(label,v,hot){const m=$('#meter');if(label===null||label===undefined){m.hidden=true;return;}m.hidden=false;m.classList.toggle('hot',!!hot);m.querySelector('span').textContent=label;m.querySelector('i').style.width=Math.max(0,Math.min(1,v))*100+'%';}
export function purse(n){const p=$('#purse');p.querySelector('b').textContent=n;p.classList.remove('up');void p.offsetWidth;p.classList.add('up');}
export async function veil(html,hold=0){const v=$('#veil');$('#veilText').innerHTML=html||'';v.classList.add('on');await wait(600+hold);}
export const unveil=async()=>{$('#veil').classList.remove('on');await wait(450);};
export async function shout(t,bad){const s=$('#shout');s.hidden=true;void s.offsetWidth;s.querySelector('b').textContent=t;s.classList.toggle('bad',!!bad);s.hidden=false;await wait(930);s.hidden=true;}

// ---- sheets ----
let closing=null;
export const sheetOpen=()=>!sheet.hidden;
export function openSheet(kids,{close=true,onclose,card=false,swap=false}={}){document.exitPointerLock?.();const was=closing;closing=null;if(!swap)was?.();sheet.hidden=false;sheet.dataset.card=card?'1':'';cardAt=performance.now();document.body.classList.add('sheet');box.replaceChildren(...(close?[el('button',{className:'close',textContent:'×',title:'إغلاق',on:()=>closeSheet()})]:[]),...kids);box.scrollTop=0;closing=onclose||null;sheet.dataset.lock=close?'':'1';box.querySelector('.go,.deck button,button:not(.close)')?.focus({preventScroll:true});}
export function closeSheet(v){if(sheet.hidden)return;sheet.hidden=true;document.body.classList.remove('sheet');const c=closing;closing=null;c?.(v);}
sheet.addEventListener('pointerdown',e=>{if(e.target===sheet&&!sheet.dataset.lock)closeSheet();});
export function proofCard(id,t,kids=[]){return el('article',{className:'proof',innerHTML:`${star(id)}<div class="t"></div><blockquote></blockquote><div class="by"></div><div class="src"></div><div class="mean"></div>`},...kids);}
export function fillProof(e,t,titles){e.classList.toggle('long',t.text.length>230);e.querySelector('.t').textContent=t.name;e.querySelector('blockquote').textContent=t.text;e.querySelector('.by').textContent=t.by||'';e.querySelector('.src').textContent=t.book?`${titles[t.book]}، صفحة ${digits(t.page)} من طبعة مداد${t.grade?` · ${t.grade}`:''}`:t.source||'';const m=e.querySelector('.mean');m.textContent=t.meaning||'';m.hidden=!t.meaning;return e;}

// ---- the debate ----
const lampSvg='<svg viewBox="0 0 40 40"><path class="f" d="M31 4c5 6 4 11 0 13-4-2-5-7 0-13z"/><path class="b" d="M6 22c8-3 20-3 27-2 2 0 2 3 0 4-3 1-5 3-7 7-1 2-3 3-5 3h-6c-3 0-5-1-6-3-2-4-4-5-7-4-3 1-4-4-1-5 2-1 4 0 5 0z"/></svg>';
export function lamps(n,all){$('#lamps').replaceChildren(...Array.from({length:all},(_,i)=>el('span',{className:i<n?'':'out',innerHTML:lampSvg})));}
export function duel(on){$('#duel').hidden=!on;}
export function claim(i,n,text){const c=$('#claim');$('#claimCount').textContent=`القول ${digits(i+1)} من ${digits(n)}`;c.querySelector('p').textContent=say4(text);c.classList.remove('in');void c.offsetWidth;c.classList.add('in');}
let duelPick=null;for(const b of document.querySelectorAll('#duelKeys button'))b.addEventListener('click',()=>{const d=duelPick;duelPick=null;d?.(b.dataset.d);});
export const duelKey=()=>{document.exitPointerLock?.();return new Promise(ok=>duelPick=ok);};
// A panel for a small game. It answers with whatever done() is given.
export function panel(make,{full=true}={}){const p=$('#play');document.exitPointerLock?.();hush();const k={};G.locks.add(k);p.classList.toggle('full',full);p.hidden=false;return new Promise(ok=>{const done=v=>{G.locks.delete(k);p.hidden=true;p.replaceChildren();ok(v);};p.replaceChildren(...[].concat(make(done)));p.querySelector('button')?.focus({preventScroll:true});});}
export function caption(kids){const p=$('#play');p.classList.remove('full');p.hidden=!kids;if(kids)p.replaceChildren(...[].concat(kids));else p.replaceChildren();}
export {wait,frame,act,head};
