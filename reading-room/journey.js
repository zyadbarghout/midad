import {W,H,STEP,LAND,landGate,places,regions,spots,bench,gateAt,dialAt,leafSpots,gatherSpots,roads,blocked,openAt,route,paintWorld,random,sunHeight,shadowOf,signs,wage,join,movedStep,oddCases,weighOdd,oneOdd,goods,priceOf,built,grove,setBuilt,setThings,clearance,liftAt,slide,settle,homes,doorOf,isGuest,beadsOff} from './journey-world.js';
import {catalogue,levels,kindOf,sizeOf,worth,levelOf,fits,squareAt,middleOf,thingAt,freeNear,pointsOf,readLand} from './journey-land.js';
import {createView,part,height} from './journey-3d.js';
import {inks,wear,readLook,sizeOfLook,figure,tint} from './journey-look.js';
import {allRounds,halts,nextHalt,trail,scatter} from './journey-dhikr.js';

const $=id=>document.getElementById(id),key='midad-journey-v1';
const esc=v=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const ar=n=>n.toLocaleString('ar-EG');
const dirhams=n=>`${ar(n)} ${n%100>2&&n%100<11?'دراهم':n%100>10?'درهما':'درهم'}`;
const count=n=>n===0?'لا شيء':n===.5?'نصف':n%1?ar(Math.floor(n))+' ونصف':ar(n);
// One, two, a few and many take different forms in Arabic.
const forms={'درهم':['درهمان','دراهم','درهما'],'وسق':['وسقان','أوسق','وسقا'],'مثقال':['مثقالان','مثاقيل','مثقالا']};
const measure=(n,u)=>{const k=Math.floor(n);if(!n)return 'لا شيء';if(n===.5)return 'نصف '+u;return (k===1?u+' واحد':k===2?forms[u][0]:ar(k)+' '+forms[u][k<11?1:2])+(n%1?' ونصف':'');};
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const folio=$('folio'),view=$('world'),over=$('over'),ctx=over.getContext('2d');
const load=async name=>{const r=await fetch('./'+name+'.json');if(!r.ok)throw Error(name);return r.json();};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),far=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);

let game,books,scene,small,save;
const fresh=()=>({x:places.workshop.x,y:places.workshop.y+40,active:null,progress:{},leaves:[],seen:[],visited:[],own:{lens:1},hour:9});
try{save={...fresh(),...JSON.parse(localStorage.getItem(key))};}catch{save=fresh();}
// shortcut: progress stays in this browser and is not in the notebook backup, add it to saved.js if the game is kept.
function store(){solids();try{localStorage.setItem(key,JSON.stringify(save));}catch{say('تعذّر حفظ التقدّم على هذا الجهاز.');}}

const mission=()=>game.missions.find(m=>m.id===save.active);
const at=m=>save.progress[m.id]??={step:0,begun:false,placed:[]};
const isDone=m=>(save.progress[m.id]?.step??0)>=m.steps.length;
const quireOf=m=>game.missions.filter(x=>x.quire===m.quire);
const byId=id=>game.missions.find(m=>m.id===id);
// The cards a gate asks for that the player has not earned yet.
const missing=m=>m.steps[0].asks.map(q=>byId(q.card)).filter(x=>!isDone(x));
// A gate opens its quire and needs cards from earlier ones. A binding mission reviews its quire, so it comes last.
function locked(m){
  if(m.gate)return missing(m).length>0;
  const gate=quireOf(m).find(x=>x.gate);
  if(gate&&!isDone(gate)&&!save.progress[m.id])return true;
  return Boolean(m.bind)&&quireOf(m).some(x=>!x.bind&&!isDone(x));
}
const why=m=>m.gate?'تحتاج إلى فائدة: '+missing(m).slice(0,2).map(x=>x.title).join('، ')+(missing(m).length>2?' وغيرهما':''):m.bind&&quireOf(m).some(x=>x.gate?isDone(x):true)?'تُفتح بعد إتمام مهام الكراس':'تُفتح بعد فتح الباب';
const bound=()=>game.missions.filter(m=>m.bind&&isDone(m)).length;
const rank=()=>['ناسخ','ورّاق','ورّاق','مجلّد','مجلّد','مجلّد','مجلّد','خازن الكتب'][bound()];
const cards=()=>game.missions.filter(m=>m.gain&&isDone(m));
// Gates still shut that will ask for this mission's card.
const askedAt=m=>game.missions.filter(g=>g.gate&&!isDone(g)&&g.steps[0].asks.some(q=>q.card===m.id));
// The next mission in the same quire, then in the whole manuscript.
const nextAfter=m=>[...(m?quireOf(m):[]),...game.missions].find(x=>!isDone(x)&&!locked(x));
const current=()=>{const m=mission();return m&&!isDone(m)?{m,p:at(m),s:m.steps[at(m).step]}:null;};
// Papers that belong somewhere. A few in the harder tasks belong nowhere and stay in the hand.
const real=s=>s.items.filter(i=>i.stand!==-1).length;
const size=s=>s.type==='sort'?real(s):(s.items||s.marks||s.rounds||s.asks||s.pages||[1]).length;
const progress=c=>c.s.type==='sort'||c.s.type==='gather'?c.p.placed.length:c.p.round||0;
// Papers still in the hand, in the player's order. Laid papers wait on a stand until they are sealed.
const laid=c=>c.p.put??={};
const queue=c=>{const left=c.s.items.map((_,i)=>i).filter(i=>!c.p.placed.includes(i)&&laid(c)[i]===undefined),k=left.length?(c.p.turn||0)%left.length:0;return [...left.slice(k),...left.slice(0,k)];};
const canSeal=c=>c.p.placed.length+Object.keys(laid(c)).length===real(c.s);
const at3d=c=>c?.p.begun&&['sun','pay','weigh','find','beads'].includes(c.s.type);
const deskSpot=c=>c.s.spot?c.s.spot:c.s.type==='sun'?[places.fiqh.x,places.fiqh.y]:bench(c.s.at);
// A shut gate stands before the door, so its work begins in front of it.
const shutAt=id=>game.missions.some(m=>m.gate&&m.at===id&&!isDone(m));
const doorstep=id=>[places[id].x,places[id].y+(shutAt(id)?66:0)];
const frontOf=s=>s.type==='gate'?[places[s.at].x,places[s.at].y+92]:doorstep(s.at);

/* Dirhams */
const bursts=[];
function earn(n,why){
  save.coins+=n;if(n>1&&!calm)bursts.push({x:who().x,z:who().y,t:clock+(folio.open?.3:0),n:Math.min(12,2+Math.ceil(n/3))});const el=document.createElement('i');el.className='coin-up';el.textContent=(n>0?'+':'−')+ar(Math.abs(n));$('purse').append(el);setTimeout(()=>el.remove(),1500);
  if(why)say(why,n>0);
}

// Coins on the ground are picked up by walking over them.
function pickUpCoins(){
  const left=save.loose.filter(p=>far(p,[save.x,save.y])>34),n=save.loose.length-left.length;if(!n)return;
  save.loose=left;earn(n);store();if(!left.length&&!save.walk)say('جمعت الدراهم كلها.',true);
}

/* Where the traveller stands. A room has its own floor, and the save keeps the spot before its door. */
let inside=null,opening=false,onward=false;
const who=()=>inside||save,floor=()=>inside?.room||{clear:clearance,liftAt,route,openAt},level=(x,z)=>inside?0:height(x,z);
const wayTo=to=>[...(floor().route([who().x,who().y],to)||[]),to];
function goTo(to){path=wayTo(to);arrive=true;}
const fade=()=>{if(!calm)view.animate([{opacity:0},{opacity:1}],420);};
// Papers and passages are read at the lectern of the house. Everything else begins at its door.
const readHere=c=>c&&!c.p.begun&&['read','pair'].includes(c.s.type);
async function enter(id,own){
  if(inside||opening)return;opening=true;leaveDesk();path=[];keys.clear();let room;
  try{room=await scene.room(id);}catch{return say('تعذّر فتح الباب. تحقق من اتصالك، ثم أعد المحاولة.',false);}finally{opening=false;}
  const [x,y]=room.spots.door,c=current();inside={id,own,room,x,y,zoom:1,back:[yaw,pitch]};yaw=0;pitch=.74;face=Math.PI;alt=0;view3=null;speed=0;lag=[0,0];fade();
  if(!own&&readHere(c)&&c.s.at===id)goTo(room.spots.desk);
  else say(own?kindOf({k:own}).name:id==='home'?'دار الضيافة':game.places[id].name);
}
function leave(){
  if(!inside)return;[yaw,pitch]=inside.back;inside=null;path=[];face=0;alt=0;view3=null;speed=0;[eyeX,eyeY]=[save.x,save.y];fade();
  if(onward){onward=false;goToGoal();}
}
// Walks to the golden mark by itself, out of a room first if it must.
function goToGoal(){
  const to=target();if(!to)return say(current()?'أنت بين المواضع. قف عند كل واحد منها واختر أوراقه.':'لا هدف لك الآن. اختر مهمة من الدفتر.');
  onward=Boolean(inside)&&to===inside.room.spots.door;goTo(to);
}
// What the player's buildings hold inside.
const roomOf={home0:'home',home1:'home',home2:'home',home4:'home',school:'fiqh',library:'hadith',spring:'spring',aqida:'aqida'};
const doors=homes.map((h,i)=>({p:doorOf(h),guest:isGuest(i)}));
function openRest(){
  show(`<h2>استراحة</h2><p>اجلس قليلا، ثم اخرج في الوقت الذي تختاره.</p><div class="choices">${[['الصباح',8],['الظهر',12.6],['الغروب',17.7],['الليل',21]].map(([name,h])=>`<button data-h="${h}">${name}</button>`).join('')}</div><button id="no">لاحقا</button>`);on('no',close);
  folio.querySelectorAll('[data-h]').forEach(el=>el.onclick=()=>{save.hour=Number(el.dataset.h);store();close();say('طاب يومك.');});
}
function openPermission(){show(`<h2>بيت له أهله</h2><p>لا يُدخل بيت حتى يأذن أهله. وفي المدينة دور ضيافة على أبوابها ستر أخضر وقنديل، بابها مفتوح لك.</p><p class="passage">${esc(game.permission.text)}</p>${source(game.permission)}<div class="choices"><button class="primary" id="no">انصرف</button></div>`);on('no',close);}

// Whatever comes and goes stands in the way for as long as it is there.
let lampRoads,solidNow='';
const lampsOnRoads=()=>lampRoads??=roads.flatMap(l=>{const out=[];let left=90;for(let i=1;i<l.length;i++){const [a,b]=[l[i-1],l[i]],d=far(a,b);let t=left;for(;t<d;t+=190){const x=a[0]+(b[0]-a[0])*t/d,y=a[1]+(b[1]-a[1])*t/d,k=out.length%2?34:-34;out.push([x-(b[1]-a[1])/d*k,y+(b[0]-a[0])/d*k]);}left=t-d;}return out;}).filter((p,i,a)=>!blocked(...p)&&Object.values(places).every(q=>far([q.x,q.y],p)>95)&&a.findIndex(q=>far(p,q)<110)===i);
function solids(){
  if(!scene)return;const c=current(),list=[],add=(x,y,r)=>list.push([x,y,r]),strand=([x,y])=>{add(x,y,24);for(const s of [-1,1])add(x+s*30,y+16,14);};
  if(c?.p.begun&&c.s.type==='sort')for(const [x,y] of spots(c.s))add(x,y,c.s.layout==='lamps'?8:c.s.layout==='kings'?17:c.s.layout==='compass'||c.s.at==='seerah'?13:23);
  if(c?.p.begun&&c.s.layout==='compass')add(places[c.s.at].x,places[c.s.at].y+350,12);
  if(c&&['pay','weigh','find'].includes(c.s.type)){const [x,y]=bench(c.s.at);add(x,y,36);for(const s of [-1,1])add(x+s*86,y,32);}
  else strand(bench('dhikr'));
  if(save.walk)strand(save.walk.spots[save.walk.k]);
  for(const m of game.missions)if(m.gate&&!isDone(m)){const [x,y]=gateAt(m.at);for(let k=-4;k<5;k++)add(x+k*18,y,14);}
  const own=save.own;if(own.sabil){const [x,y]=built.sabil;add(x,y-4,36);}if(own.library){const [x,y]=built.library;for(const a of [-32,0,32])for(const b of [-18,20])add(x+a,y+b,28);}
  if(own.grove)for(const [x,y] of grove)add(x,y,6);if(own.lights){const now=lampsOnRoads();for(const [x,y] of now)add(x,y,5);}
  const key=list.join();if(key!==solidNow){solidNow=key;setThings(list);}
}

/* Revealed map. Walking spreads colour over the paper. */
const mask=document.createElement('canvas'),M=8;mask.width=W/M;mask.height=H/M;
const maskInk=mask.getContext('2d');let maskNew=true;
const brush=document.createElement('canvas');brush.width=brush.height=128;
{
  const g=brush.getContext('2d'),r=random(5);
  for(let i=0;i<46;i++){
    const a=r()*7,d=r()*30,s=20+r()*14,x=64+Math.cos(a)*d,y=64+Math.sin(a)*d,b=g.createRadialGradient(x,y,0,x,y,s);
    b.addColorStop(0,'#000');b.addColorStop(.7,'#000a');b.addColorStop(1,'#0000');g.fillStyle=b;g.fillRect(0,0,128,128);
  }
}
const reveal=(x,y,r)=>{maskInk.drawImage(brush,(x-r)/M,(y-r)/M,r*2/M,r*2/M);maskNew=true;};
const lamp=()=>330+30*bound()+60*(save.own.oil||0);
const blots=[];
function explore(){
  if(inside)return;if(save.loose.length)pickUpCoins();
  const cell=Math.floor(save.x/50)+Math.floor(save.y/50)*200;
  if(!save.seen.includes(cell)){save.seen.push(cell);reveal(save.x,save.y,lamp());}
  for(const [id,p] of [...Object.entries(places),...Object.entries(regions)])if(!save.visited.includes(id)&&far([p.x,p.y],[save.x,save.y])<(p.r||230)){
    save.visited.push(id);blots.push({x:p.x,y:p.y-60,r:calm?700:120});if(p.name)earn(15,`اكتشفت ${p.name}. لك ${dirhams(15)}.`);else say('وصلت إلى '+game.places[id].name);store();
  }
}

/* Leaves of text */
const book=id=>books.find(b=>b.id===id);
const draft=()=>game.reviewer?'':'<span class="unread">مسودة لم يراجعها عالم بعد</span>';
const pageLink=(b,p)=>`<a href="./${b}.pdf#page=${p}" target="_blank" rel="noopener">اقرأ ص ${ar(p)}</a>`;
function source(q){
  const b=book(q.book),rows=[`${esc(b.title)}، ${esc(b.author)} · ${pageLink(b.id,q.page)}`];
  if(q.by)rows.push(esc(q.by));
  if(q.grade)rows.push('التخريج في الكتاب: '+esc(q.grade));
  if(q.umda)rows.push('شرط الكتاب ما اتفق عليه البخاري ومسلم، إلا القليل');
  if(q.also)rows.push(`وفي ${esc(book(q.also.book).title)} (ص ${ar(q.also.page)}): ${esc(q.also.quote)}`);
  return `<div class="source">${rows.map(r=>`<span>${r}</span>`).join('')}${draft()}</div>`;
}
const star='<svg class="star" viewBox="-50 -50 100 100" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="-30" y="-30" width="60" height="60" fill="#f2d485"/><rect x="-30" y="-30" width="60" height="60" transform="rotate(45)"/><circle r="17" fill="#35568f"/></svg>';
function show(html){folio.innerHTML=html;if(!folio.open)folio.showModal();folio.focus({preventScroll:true});folio.scrollTop=0;keys.clear();path=[];onward=false;}
const close=()=>folio.close();
const on=(id,run)=>{if($(id))$(id).onclick=run;};
let sayTimer;
function say(text,good){
  const el=$('say');el.textContent=text;el.className='strip'+(good?' good':'');el.hidden=false;
  clearTimeout(sayTimer);sayTimer=setTimeout(()=>{el.hidden=true;},good===undefined?3200:6500);
}
const miss=c=>{c.p.miss=(c.p.miss||0)+1;store();};
const kicker=({m,p})=>`<p class="kicker">${esc(m.title)} · ${ar(p.step+1)} من ${ar(m.steps.length)}</p>`;
const lensButton=()=>save.own.lens?`<button id="lens">العدسة (${ar(save.own.lens)})</button>`:'';
const cardHTML=(m,tag='div',extra='')=>`<${tag} class="card" ${extra}>${tag==='button'?'':`<b>${esc(m.gain.title)}</b>`}<span>${esc(m.gain.text)}</span></${tag}>`;

const doing={sort:c=>`معك ${ar(c.s.items.length)} أوراق${real(c.s)<c.s.items.length?'، وبعضها لا موضع له هنا':''}. قف عند كل موضع واختر أوراقه كلها، ثم اختم. ${c.s.layout==='lamps'?'ما وُضع خطأ يعود إلى يدك.':'أول ختم خاطئ يخبرك بعدد الأخطاء، ولا يعيّنها.'}`,gather:c=>`عدد الأوراق ${ar(c.s.items.length)}.`,
  sun:()=>'القرص على سطح المدرسة. اصعد إليه.',pay:()=>'الميزان في الساحة أمام الدار.',weigh:()=>'الميزان في الساحة أمام الدار.',find:()=>'الميزان في الساحة أمام السوق.',
  beads:()=>'المسبحة في الساحة أمام الروضة. تقرأ نص الذكر، ثم تطويه وتنظم حباته من حفظك.'};
function openStep(c){
  const {s,p}=c;
  if(s.type==='gate')return openGate(c);
  if(s.type==='read')return openRead(c);
  if(s.type==='pair')return openPair(c);
  {
    show(`${kicker(c)}<h2>${esc(s.title)}</h2><p>${esc(s.lead||'ابحث عن الأوراق حول البستان، واقرأ كل ورقة تجدها.')}</p>
      <p>${doing[s.type](c)}</p><p class="wage">أجرك ${dirhams(wage(s))}، وعشرة أخرى إن أتقنت العمل بلا خطأ.</p>
      <div class="choices"><button class="primary" id="go">ابدأ</button><button id="no">لاحقًا</button></div>`);on('no',close);
    on('go',()=>{p.begun=true;store();close();if(at3d(c))goTo(deskSpot(c));});return;
  }
}
// A single passage is read and then folded. The question comes after, and its parts lie face down in their places.
function openRead(c){
  const {s,p}=c;if(p.folded)return ask(c,[s],s,()=>finishStep(c));
  show(`${kicker(c)}<h2>${esc(s.lead)}</h2><p class="passage">${s.parts.map(t=>`<span class="part">${esc(t)}</span>`).join(' ')}</p>
    <div id="result">اقرأ، وانتبه إلى موضع كل جزء. يأتيك السؤال بعد أن تطوي الورقة.</div><div class="choices"><button class="primary" id="fold">اطوِ الورقة</button><button id="no">لاحقًا</button></div>`);
  on('no',close);on('fold',()=>{p.folded=true;store();openStep(c);});
}
// Two torn passages lie in one heap, unless they are too long or no reader could tell their order («whole»). Each is mended in the book's own order, and a strip out of place is never laid down. Then both are asked about.
function openPair(c){
  const {s,p}=c,done=p.mended||0,n=p.round||0,torn=!s.pages[0].whole&&s.pages.flatMap(g=>g.parts).length<=9;
  if(n===2)return recap(c);
  if(!torn||done===2)return ask(c,s.pages,s.pages[(n+p.step)%2],()=>p.round===2?finishStep(c):openStep(c),()=>{p.round=n+1;store();},n?'تابع':'السؤال الثاني');
  const page=s.pages[done],r=random(97+p.step*31+game.missions.indexOf(c.m)*7),strips=s.pages.flatMap((g,k)=>g.parts.map((t,i)=>({t,k,i,o:r()}))).filter(x=>x.k>=done).sort((x,y)=>x.o-y.o);let next=0;
  show(`${kicker(c)}<h2>${esc(page.lead)}</h2><p class="ask">${done?'والآن الورقة الثانية. اضغط أجزاءها بترتيب الكلام.':'اختلطت أجزاء ورقتين. ابدأ بهذه الورقة، واضغط أجزاءها وحدها بترتيب الكلام.'}</p>
    <p class="passage mended" id="mended" aria-live="polite"></p><div class="strips">${strips.map(x=>`<button data-k="${x.k}" data-i="${x.i}">${esc(x.t)}</button>`).join('')}</div>
    <div id="result" role="status">ابدأ بأول الكلام.</div><button id="no">لاحقًا</button>`);on('no',close);
  folio.querySelectorAll('[data-i]').forEach(el=>el.onclick=()=>{
    if(Number(el.dataset.k)!==done||Number(el.dataset.i)!==next){miss(c);$('result').textContent=next?'ليس هذا ما يلي. اقرأ آخر ما لصقته، وابحث عما يتصل به.':'ليس هذا أول الكلام في هذه الورقة.';el.classList.remove('shake');void el.offsetWidth;el.classList.add('shake');return;}
    $('mended').append(page.parts[next]+' ');el.remove();next++;$('result').textContent=`لصقت ${ar(next)} من ${ar(page.parts.length)}.`;
    if(next===page.parts.length){p.mended=done+1;store();openStep(c);}else folio.querySelector('[data-i]').focus({preventScroll:true});
  });
}
function ask(c,pages,q,go,won=()=>{},text='تابع'){
  const {p}=c,shut=pages.length===1,parts=pages.flatMap(g=>g.parts.map((t,i)=>({t,right:g===q&&i===g.answer})));let k=0;
  show(`${kicker(c)}${shut?`<h2>${esc(q.lead)}</h2>`:''}<p class="ask" id="ask">${esc(q.ask)}</p>
    ${pages.map(g=>`${shut?'':`<h3>${esc(g.lead)}</h3>`}<p class="passage" role="group" aria-label="${esc(g.lead)}">${g.parts.map(t=>`<button class="part ${shut?'shut':''}" data-i="${k++}">${shut?'الجزء '+ar(k):esc(t)}</button>`).join(' ')}</p>`).join('')}
    <div id="result" role="status">${shut?'الأجزاء مطوية في مواضعها. اكشف الجزء الذي فيه الجواب.':'اختر الجزء الذي يجيب عن السؤال من إحدى الورقتين.'}</div><div class="choices" id="tools">${parts.length>2?lensButton():''}${shut?'<button id="again">أعد القراءة (يذهب أجر الإتقان)</button>':''}<button id="no">لاحقًا</button></div>`);on('no',close);
  const all=[...folio.querySelectorAll('.part')],turn=i=>{all[i].textContent=parts[i].t;all[i].classList.remove('shut');all[i].disabled=true;};
  on('again',()=>{p.folded=false;miss(c);openStep(c);});
  on('lens',()=>{const i=parts.findIndex((x,n)=>!x.right&&!all[n].disabled);if(i<0)return;save.own.lens--;store();turn(i);all[i].classList.add('missed');$('result').textContent='استبعدت العدسة جزءا.';if(save.own.lens)$('lens').textContent=`العدسة (${ar(save.own.lens)})`;else $('lens').remove();});
  all.forEach((el,i)=>el.onclick=()=>{
    if(!parts[i].right){miss(c);turn(i);el.classList.add('missed');$('result').textContent='ليس هذا الجزء. أعد قراءة السؤال وجرّب غيره.';return;}
    all.forEach((_,n)=>turn(n));el.classList.add('found');$('tools').remove();won();
    $('result').innerHTML=`<p>${esc(q.note)}</p>`;
    folio.insertAdjacentHTML('beforeend',source(q)+`<div class="choices"><button class="primary" id="go">${text}</button></div>`);
    on('go',go);$('go').focus();$('go').scrollIntoView({block:'nearest'});
  });
}
function openGate(c){
  const {s,p}=c,n=p.round||0;if(n===s.asks.length)return recap(c);
  // The quire bound just before this gate lies open. One without a gate of its own is never the one before.
  const all=cards(),me=game.quires.findIndex(q=>q.id===c.m.quire),last=game.quires.findLastIndex((q,i)=>i<me&&(!i||game.missions.some(m=>m.gate&&m.quire===q.id)));
  show(`${kicker(c)}<h2>${esc(s.title)}</h2><p class="locks" aria-label="فتحت ${ar(n)} من ${ar(s.asks.length)}">${s.asks.map((_,i)=>`<i class="${i<n?'open':''}"></i>`).join('')}</p>
    ${n?'':`<p>${esc(s.lead)}</p>`}<p class="ask">${esc(s.asks[n].ask)}</p><div id="result" role="status">الفوائد هنا بلا عناوين. افتح الكراس الذي تظن الفائدة فيه، واخترها من نصها.</div>
    ${game.quires.filter(q=>all.some(m=>m.quire===q.id)).map(q=>`<details class="quire" ${game.quires[last]===q?'open':''}><summary><b>${esc(q.name)}</b><span>${ar(all.filter(m=>m.quire===q.id).length)} فوائد</span></summary><div class="cards">${all.filter(m=>m.quire===q.id).map(m=>cardHTML(m,'button',`data-card="${m.id}"`)).join('')}</div></details>`).join('')}
    <div class="choices"><button id="no">لاحقًا</button></div>`);on('no',close);
  folio.querySelectorAll('[data-card]').forEach(el=>el.onclick=()=>{
    if(![].concat(s.asks[n].card).includes(el.dataset.card)){miss(c);el.disabled=true;$('result').textContent='هذه الفائدة لا تجيب عن هذه الحال. أعد قراءتها وجرّب غيرها.';$('result').scrollIntoView({block:'center'});return;}
    p.round=n+1;store();const m=byId(el.dataset.card);
    show(`${kicker(c)}<h2>انفتح القفل</h2><p class="ask">${esc(s.asks[n].ask)}</p>${cardHTML(m)}${source(m.gain)}<div class="choices"><button class="primary" id="go">${p.round<s.asks.length?'القفل التالي':'ادفع الباب'}</button></div>`);
    on('go',()=>openStep(c));$('go').focus();
  });
}
// What the finished step showed, with its sources.
function recap(c){
  const {s}=c,list=rows=>`<ul class="recap">${rows.map(([name,lines,small])=>`<li><strong>${esc(name)}</strong>${lines.map(x=>`<span>${esc(x)}</span>`).join('')}${(small||[]).filter(Boolean).map(x=>`<small>${esc(x)}</small>`).join('')}</li>`).join('')}</ul>`;
  const body={
    sort:()=>list(s.stands.map((name,i)=>{const x=s.items.filter(x=>x.stand===i);return [name,x.map(y=>y.text),x.map(y=>y.reveal&&'«'+y.reveal+'»')];})),
    sun:()=>list(s.marks.map(k=>[k.name,[k.text]])),
    pay:()=>list(s.rounds.map(r=>[r.have,[r.text],['الواجب: '+measure(r.due,r.unit)]])),
    pair:()=>list(s.pages.map(q=>[q.lead,[q.parts[q.answer]],[q.ask,q.note]])),
    beads:()=>list(s.rounds.map(r=>[r.when,[r.text],[r.grade&&'التخريج في الكتاب: '+r.grade]])),
    weigh:()=>list(s.rounds.map(r=>[[r.a,r.b][r.heavy],[s.rules[r.rule]],['في الكفة الأخرى: '+[r.a,r.b][1-r.heavy]]])),
    find:()=>'',gate:()=>list(s.asks.map(q=>{const g=byId([].concat(q.card)[0]).gain;return [q.ask,[g.text],[`${book(g.book).title}، ص ${ar(g.page)}`]];}))
  }[s.type]();
  const items=s.type==='sort'?s.items.filter(i=>!i.own):s.type==='gate'||s.type==='find'?[]:s.pages||(s.marks||s.rounds).map(r=>({book:r.book,page:r.page}));
  const refs=[...new Map(items.map(i=>s.pages?i:{book:i.book||s.book,page:i.page||s.page,grade:i.grade}).map(i=>[i.book+i.page,i])).values()];
  // Many pages of one book fit in one line.
  const one=refs.length>3&&refs.every(r=>r.book===refs[0].book);
  show(`${kicker(c)}<h2>${esc(s.title)}</h2>${body}${s.note?`<p>${esc(s.note)}</p>`:''}
    ${one?`<div class="source"><span>${esc(book(refs[0].book).title)}، ${esc(book(refs[0].book).author)}</span><span>${refs.sort((a,b)=>a.page-b.page).map(r=>pageLink(r.book,r.page)).join('، ')}</span>${s.grade?`<span>التخريج في الكتاب: ${esc(s.grade)}</span>`:''}${draft()}</div>`
      :refs.map((r,i)=>source(s.pages?r:{...r,grade:r.grade??(i?undefined:s.grade),also:i?undefined:s.also,umda:i?undefined:s.umda})).join('')}
    <div class="choices"><button class="primary" id="go">تابع</button></div>`);
  on('go',()=>c.walk?close():finishStep(c));
}
function finishStep({m,p,s}){
  const clean=!p.miss,pay=wage(s)+(clean?10:0),last=p.step+1===m.steps.length;leaveDesk();
  p.step++;p.begun=false;p.placed=[];p.put={};p.turn=0;p.round=0;p.miss=0;p.mended=0;p.folded=false;p.find=undefined;p.earned=(p.earned||0)+pay;earn(pay);store();
  if(!last){close();say(`${clean?'أتقنت العمل. ':''}أجرك ${dirhams(pay)}. التالي: ${game.places[m.steps[p.step].at].name}`,true);return;}
  if(m.gate)gateOpened={at:m.at,t:clock};
  const done=game.missions.filter(isDone).length,all=done===game.missions.length,quire=game.quires.find(q=>q.id===m.quire),mine=quireOf(m),next=nextAfter(m),used=askedAt(m);
  show(`${m.gain?'':star}<h2 style="text-align:center">${all?'اكتمل المخطوط':m.bind?'جُلّد '+esc(quire.name):m.gate?'انفتح '+esc(m.title):'اكتملت مهمة «'+esc(m.title)+'»'}</h2>
    ${m.gain?`<p>كسبت فائدة تبقى في حقيبتك:</p>${cardHTML(m)}${source(m.gain)}${used.length?`<p class="wage">ستحتاج إليها عند ${used.map(g=>esc(g.title)).join('، وعند ')}.</p>`:''}`:''}
    <p>${all?'جلّدت الكراريس كلها. أنت الآن خازن الكتب.'+(save.leaves.length<game.leaves.length?' ما زالت في العالم أوراق متفرقة يمكنك البحث عنها.':''):m.bind?`أتممت ${ar(bound())} من ${ar(game.quires.length)} كراريس، ورتبتك الآن: ${rank()}. زاد نور مصباحك، وصار يكشف مساحة أوسع من الخريطة.`:m.gate?`${esc(quire.about)} مهام ${esc(quire.name)} مفتوحة لك الآن.`:`${esc(quire.name)}: أتممت ${ar(mine.filter(isDone).length)} من ${ar(mine.length)} مهام.`}</p>
    <p class="wage">أجر المهمة ${dirhams(p.earned)}، ومعك الآن ${ar(save.coins)}.</p>
    <div class="choices">${next?`<button class="primary" data-start="${next.id}">المهمة التالية: ${esc(next.title)}</button>`:''}<button id="yard-go">ابنِ في أرضك</button><button id="go">الدفتر</button><button id="walk">تجوّل</button></div>`);
  save.active=null;store();wireRows();on('yard-go',openYard);on('go',openBook);on('walk',close);
}
function start(m){leaveDesk();save.active=m.id;at(m);store();close();say('مهمتك: '+m.title);}
const missionRow=m=>`<li class="${m.gate?'gate':''}"><div><b>${esc(m.title)}</b><small>${m.branches.map(esc).join(' · ')}</small></div>
  ${isDone(m)?'<span class="done">اكتملت</span>':locked(m)?`<small>${esc(why(m))}</small>`:save.active===m.id?`<button data-visit="${m.id}">انتقل إلى موضعها</button>`:`<button data-start="${m.id}">${save.progress[m.id]?'تابع':'ابدأ'}</button>`}</li>`;
function wireRows(){
  folio.querySelectorAll('[data-start]').forEach(el=>el.onclick=()=>{
    const m=byId(el.dataset.start);
    if(save.progress[m.id])return start(m);
    const used=askedAt(m),best=m.steps.reduce((n,s)=>n+wage(s)+10,0);
    show(`<p class="kicker">${m.branches.map(esc).join(' · ')}</p><h2>${esc(m.title)}</h2><p>${esc(m.intro)}</p>
      <p>${m.steps.length>2?ar(m.steps.length)+' مراحل، تبدأ':m.steps.length>1?'مرحلتان، تبدأ':'مرحلة واحدة'} في ${esc(game.places[m.steps[0].at].name)}. أجرها يصل إلى ${dirhams(best)}.</p>
      ${used.length?`<p class="wage">فائدة هذه المهمة تُطلب منك لاحقا عند ${used.map(g=>esc(g.title)).join('، وعند ')}.</p>`:''}
      <div class="choices"><button class="primary" id="go">اقبل المهمة</button><button id="no">ليس الآن</button></div>`);
    on('go',()=>start(m));on('no',close);
  });
  // Also the way through the game for anyone who cannot steer the map.
  folio.querySelectorAll('[data-visit]').forEach(el=>el.onclick=()=>{const c=current();jump(c.p.begun&&target()||frontOf(c.s));close();});
}
function jump([x,y]){leaveDesk();leaveYard();inside=null;onward=false;path=[];speed=alt=0;[save.x,save.y]=openAt(x,y)||[x,y];[eyeX,eyeY]=[save.x,save.y];view3=null;explore();store();fade();}
function openPlace(id){
  if(id==='souq')return openMarket();
  const place=game.places[id],here=game.missions.filter(m=>m.at===id&&!locked(m));
  show(`<h2>${esc(place.name)}</h2><p>${esc(place.about)}</p>
    ${here.length?`<ul class="missions">${here.map(missionRow).join('')}</ul>`:'<p>لا مهمة لك هنا الآن، لكن الطريق قد يمر بهذا المكان.</p>'}${id==='dhikr'?walkOffer():''}
    <div class="choices"><button id="no">أغلق</button></div>`);
  wireRows();on('no',close);wireWalk();
}
function openMarket(){
  const here=game.missions.filter(m=>m.at==='souq'&&!locked(m)),row=g=>{
    const have=save.own[g.id]||0,price=priceOf(g,have),full=!g.many&&have>=(g.max||1);
    return `<li><div><b>${esc(g.name)}${have&&(g.many||g.max)?` <small style="display:inline">(معك ${ar(have)})</small>`:''}</b><small>${esc(g.about)}</small></div>${full?`<span class="done">${g.build?'بُني':'معك'}</span>`:`<button data-buy="${g.id}" ${price>save.coins?'disabled':''}>${dirhams(price)}</button>`}</li>`;
  };
  show(`<h2>${esc(game.places.souq.name)}</h2><p>معك <b>${dirhams(save.coins)}</b>. تكسب الدراهم بالمهام وبجمع الأوراق المتفرقة، ولا تُشترى بمال حقيقي.</p>
    ${here.length?`<ul class="missions">${here.map(missionRow).join('')}</ul>`:''}
    <h3>أدوات الرحلة</h3><ul class="missions">${goods.filter(g=>!g.build).map(row).join('')}</ul>
    <h3>عمارة المدينة</h3><ul class="missions">${goods.filter(g=>g.build).map(row).join('')}</ul>
    <div class="choices"><button id="no">أغلق</button></div>`);
  wireRows();on('no',close);
  folio.querySelectorAll('[data-buy]').forEach(el=>el.onclick=()=>{
    const g=goods.find(x=>x.id===el.dataset.buy),price=priceOf(g,save.own[g.id]),top=folio.scrollTop;if(price>save.coins)return;
    save.own[g.id]=(save.own[g.id]||0)+1;earn(-price,g.build?'بُني في المدينة: '+g.name:'اشتريت: '+g.name);store();openMarket();folio.scrollTop=top;
  });
}
function openSatchel(){
  const all=cards(),tools=goods.filter(g=>!g.build&&save.own[g.id]);
  show(`<h2>الحقيبة</h2><p>رتبتك: <b>${rank()}</b> · معك <b>${dirhams(save.coins)}</b>${tools.length?' · '+tools.map(g=>esc(g.name)+(save.own[g.id]>1?` (${ar(save.own[g.id])})`:'')).join('، '):''}</p>
    ${read().length>1?`<p>${save.land.some(b=>kindOf(b).use)?'<button id="review" class="primary">راجع واكسب</button>':'ابنِ مجلس المراجعة في أرضك لتراجع ما قرأت وتكسب دراهم.'}</p>`:''}<h3>الفوائد</h3><p>${all.length?`جمعت ${ar(all.length)} من ${ar(game.missions.filter(m=>m.gain).length)}. تفتح بها أبواب الكراريس، فراجعها قبل أن تقف عند باب.`:'كل مهمة تتمّها تعطيك فائدة تحفظها هنا، ثم تحتاج إليها لتفتح أبواب الكراريس التالية.'}</p>
    ${game.quires.filter(q=>all.some(m=>m.quire===q.id)).map((q,i,a)=>`<details class="quire" ${i===a.length-1?'open':''}><summary><b>${esc(q.name)}</b></summary><div class="cards">${all.filter(m=>m.quire===q.id).map(m=>`<div class="card"><b>${esc(m.gain.title)}</b><span>${esc(m.gain.text)}</span><small>${esc(book(m.gain.book).title)} · ${pageLink(m.gain.book,m.gain.page)}</small></div>`).join('')}</div></details>`).join('')}
    <div class="choices"><button class="primary" id="no">أغلق الحقيبة</button><button id="dress">غيّر مظهرك</button></div>`);on('no',close);on('review',openReview);on('dress',()=>openDress(openSatchel));
}
function openBook(){
  const left=game.leaves.length-save.leaves.length,now=(mission()??nextAfter())?.quire;
  show(`<h2>دفتر الورّاق</h2>${game.quires.map((q,i)=>{
      const all=game.missions.filter(m=>m.quire===q.id);
      return `<details class="quire" ${q.id===now?'open':''}><summary><b>${esc(q.name)}</b><small>${esc(q.about)}</small><span>${ar(all.filter(isDone).length)} من ${ar(all.length)}</span></summary><ul class="missions">${all.map(missionRow).join('')}</ul></details>`;
    }).join('')}
    ${walkOffer()}
    <h2>الأوراق المتفرقة</h2><p>${left?`بقي في العالم ${ar(left)} من ${ar(game.leaves.length)}. كل ورقة بعشرة دراهم.`:'جمعت الأوراق كلها.'}</p>
    ${save.leaves.map(i=>`<div><p class="passage">${esc(game.leaves[i].text)}</p>${source(game.leaves[i])}</div>`).join('')}
    <div class="choices"><button class="primary" id="no">أغلق الدفتر</button><button id="reset">ابدأ من جديد</button></div>`);
  wireRows();on('no',close);wireWalk();
  on('reset',()=>{
    show(`<h2>هل تبدأ من جديد؟</h2><p>سيُحذف تقدّمك في الرحلة ودراهمك من هذا المتصفح. لن تتأثر ملاحظاتك في المكتبة.</p>
      <div class="choices"><button id="yes">احذف تقدّمي وابدأ</button><button class="primary" id="no">تراجع</button></div>`);
    on('no',openBook);on('yes',()=>{save=fresh();save.coins=0;store();location.reload();});
  });
}
function welcome(){
  const began=save.seen.length>1;
  show(`<h2>رحلة الورّاق</h2>
    <p>أنت ورّاق تجمع كتابًا تفرقت أوراقه. امشِ في المدينة، وادخل دور العلم، وأتمّ المهام من كتب الحديث والفقه والسيرة وغيرها. كلما مشيت عادت الألوان إلى الخريطة.</p>
    <p>كل مهمة تعطيك <b>دراهم</b> تبني بها في أرضك، و<b>فائدة</b> تحفظها في حقيبتك. احفظ الفوائد جيدا، فلن تفتح أبواب الكراريس التالية إلا بها.</p>
    <p>لا تجد في هذا العالم صورة لنبي ولا لصحابي. تلقاهم كما نقلتهم الكتب: بالنص ومصدره.</p>
    <p><small>${matchMedia('(pointer:coarse)').matches?'اضغط على مكان لتمشي إليه، وعلى باب لتدخله. اسحب لتدير النظر، وقرّب بإصبعين.':'امشِ بالأسهم أو <kbd>W A S D</kbd>، واقفز بـ<kbd>Space</kbd>، وادخل الأبواب بـ<kbd>Enter</kbd>، واضغط <kbd>G</kbd> لتمشي وحدك إلى الهدف. ولك أن تضغط بالفأرة على أي مكان. اضغط <kbd>H</kbd> لترى المفاتيح كلها.'}</small></p>
    ${game.reviewer?'':'<p><small>هذه نسخة أولية للتجربة. النصوص منقولة حرفيًا من طبعات مِداد، أما الأسئلة والتصنيف فلم يراجعها عالم بعد.</small></p>'}
    <div class="choices"><button class="primary" id="go">${began?'تابع الرحلة':'ابدأ الرحلة'}</button><button id="dress">صمّم شخصيتك</button></div>`);on('dress',()=>scene&&openDress(welcome));
  on('go',()=>{store();close();if(!began&&!save.active){save.active='niyya';at(mission());store();say('مهمتك الأولى: على نيّة. اتبع السهم الذهبي.');}});
}

/* The wardrobe. The mirror shows the traveller from all sides. */
let mirror=null;
function openDress(back=close){
  const look=save.look,ink=(w,i)=>`<label title="${i<0?w.none:inks[i][0]}"><input type="radio" name="${w.id}" value="${i}" ${look[w.id]===i?'checked':''} aria-label="${i<0?w.none:inks[i][0]}"><i style="--robe:${i<0?'transparent':inks[i][1]}">${i<0?'×':''}</i></label>`;
  mirror={turn:.5,held:false};
  show(`<h2>شخصيتك</h2><div class="dress"><div class="mirror"><canvas id="mirror" width="360" height="460" role="img" aria-label="صورة شخصيتك"></canvas><small>اسحب الصورة لتدير شخصيتك.</small></div>
    <div class="rows">${wear.map(w=>`<fieldset><legend>${w.name}</legend><div class="${w.of?'picks':'robes'}">${w.of?w.of.map((name,i)=>`<label><input type="radio" name="${w.id}" value="${i}" ${look[w.id]===i?'checked':''}><span>${name}</span></label>`).join(''):[...(w.none?[-1]:[]),...inks.keys()].map(i=>ink(w,i)).join('')}</div></fieldset>`).join('')}</div></div>
    <div class="choices"><button class="primary" id="go">تم</button></div>`);
  folio.querySelectorAll('input').forEach(el=>el.onchange=()=>{look[el.name]=Number(el.value);store();});on('go',back);
  const glass=$('mirror');glass.onpointerdown=e=>{glass.setPointerCapture(e.pointerId);mirror.held=e.clientX;};glass.onpointerup=glass.onpointercancel=()=>{mirror.held=false;};glass.onpointermove=e=>{if(mirror.held===false)return;mirror.turn+=(e.clientX-mirror.held)*.012;mirror.held=e.clientX;};
}
function drawMirror(dt){
  const c=$('mirror');if(!c||!folio.open){mirror=null;return;}if(mirror.held===false&&!calm)mirror.turn+=dt*.45;
  const at=[W/2,3000,H/2],items=figure(save.look,calm?0:Math.sin(clock*4)*.35).map(p=>({...p,x:at[0],y:at[1],z:at[2],r:mirror.turn,s:sizeOfLook(save.look),me:true}));
  picture(items,{focus:[at[0],at[1]+27,at[2]],eye:[at[0],at[1]+50,at[2]+150],fov:.5,lift:0,near:90,dist:150,ink:[0,0,0]},c);
}

/* What is within reach */
const paperName=c=>c.s.type==='pair'?'الورقتين':'الورقة';
function nearby(){
  if(desk||yard||opening)return null;
  const {x,y}=who(),d=p=>far(p,[x,y]),c=current(),found=[],sorting=c?.p.begun&&c.s.type==='sort';
  if(inside){
    const {desk:to,door}=inside.room.spots,{id,own}=inside,here=readHere(c)&&c.s.at===id&&!own;
    found.push({d:d(to),reach:62,...(id==='home'?{label:'استرح',run:openRest}:own==='school'?{label:'راجع ما قرأت',run:openReview}:own?{label:'افتح الدفتر',run:openBook}:here?{label:'اقرأ '+paperName(c),run:()=>openStep(current())}:{label:id==='souq'?'انظر في البضائع':'انظر في مهام الدار',run:()=>openPlace(id)})});
    found.push({d:Math.abs(x-door[0])+Math.max(0,door[1]-6-y)*2,reach:30,label:'اخرج',run:leave});
    return found.filter(f=>f.d<f.reach).sort((a,b)=>a.d-b.d)[0];
  }
  if(save.walk)found.push({d:d(save.walk.spots[save.walk.k])-20,reach:80,label:'خذ المسبحة',run:openHalt});
  if(sorting)spots(c.s).forEach((p,i)=>{
    found.push({d:d(p),reach:78,stand:i,...(open(c,i)?{label:c.s.ordered?'اختر ورقة الموضع '+c.s.stands[i]:'اختر أوراق: '+c.s.stands[i],run:()=>openStand(c,i)}:{})});
  });
  if(at3d(c))found.push({d:d(deskSpot(c)),reach:85,label:c.s.type==='sun'?'اصعد إلى القرص':c.s.type==='beads'?'خذ المسبحة':'قف عند الميزان',run:()=>openDesk()});
  if(c?.p.begun&&c.s.type==='gather')gatherSpots.forEach((p,i)=>{if(!c.p.placed.includes(i))found.push({d:d(p),reach:60,label:'التقط الورقة',run:()=>pick(c,i)});});
  leafSpots.forEach((p,i)=>{if(!save.leaves.includes(i))found.push({d:d(p),reach:60,label:'التقط الورقة',run:()=>keep(i)});});
  for(const [id,p] of Object.entries(places)){
    const step=c&&!c.p.begun&&c.s.at===id,name=game.places[id].name;
    if(step&&c.s.type==='gate'){found.push({d:d(frontOf(c.s)),reach:80,label:c.s.title,run:()=>openStep(current())});continue;}
    const shut=shutAt(id);
    found.push({d:Math.min(d([p.x,p.y]),d(doorstep(id)))+(at3d(c)&&c.s.at===id?60:0),reach:80,...(step&&!readHere(c)?{label:c.s.title,run:()=>openStep(current())}:shut&&!step?{label:'الباب مغلق',run:()=>openPlace(id)}:{label:step?`ادخل واقرأ ${paperName(c)}`:'ادخل '+name,run:()=>enter(id)})});
  }
  for(const q of doors)if(Math.abs(q.p[0]-x)<50&&Math.abs(q.p[1]-y)<50)found.push({d:d(q.p),reach:44,...(q.guest?{label:'ادخل دار الضيافة',run:()=>enter('home')}:{label:'استأذن',run:openPermission})});
  for(const b of save.land){const k=kindOf(b),room=roomOf[b.k];if(room||k.use)found.push({d:d(middleOf(b)),reach:46+30*Math.max(...sizeOf(b)),...(room?{label:'ادخل '+k.name,run:()=>enter(room,b.k)}:{label:'راجع في '+k.name,run:openReview})});}
  if(!at3d(c))found.push({d:d(bench('dhikr'))+30,reach:85,label:'خذ المسبحة',run:openBeads});
  if(d(landGate)<90)found.push({d:d(landGate),reach:90,label:'ابنِ في أرضك',run:openYard});
  return found.filter(f=>f.d<f.reach).sort((a,b)=>a.d-b.d)[0];
}
const laidAt=(c,i)=>Object.keys(laid(c)).filter(n=>laid(c)[n]===i).map(Number);
const open=(c,i)=>c.p.placed.length<real(c.s)&&!(c.s.ordered&&c.p.placed.some(n=>c.s.items[n].stand===i));
// Every paper that is not sealed yet lies open here, so one visit fills a stand. Pressing one that lies elsewhere brings it over.
function openStand(c,i){
  const put=laid(c),n=c.s.stands.length,left=c.s.items.map((_,k)=>k).filter(k=>!c.p.placed.includes(k)),next=c.s.layout==='kings'?undefined:Array.from({length:n-1},(_,k)=>(i+k+1)%n).find(k=>open(c,k));
  show(`${kicker(c)}<h2>${c.s.ordered?'الموضع ':''}${esc(c.s.stands[i])}</h2><p>${c.s.ordered?'اختر الورقة التي تقع في هذا الموضع.':'اختر كل ورقة موضعها هنا.'}</p>
    <div class="strips stand">${left.map(k=>`<button data-n="${k}">${esc(c.s.items[k].text)}<small></small></button>`).join('')}</div>
    <div class="choices"><button class="primary" id="seal-here">اختم</button>${next===undefined?'':`<button id="next-stand">الموضع التالي: ${esc(c.s.stands[next])}</button>`}<button id="no">تم</button></div>`);
  const mark=()=>{folio.querySelectorAll('[data-n]').forEach(el=>{const at=put[el.dataset.n];el.setAttribute('aria-pressed',at===i);el.lastChild.textContent=at===undefined||at===i?'':'عند: '+c.s.stands[at];});$('seal-here').hidden=!canSeal(c);};mark();
  folio.querySelectorAll('[data-n]').forEach(el=>el.onclick=()=>{
    const k=el.dataset.n;if(put[k]===i)delete put[k];else{if(c.s.ordered)for(const x of laidAt(c,i))delete put[x];put[k]=i;}
    store();mark();
  });
  on('no',close);on('seal-here',()=>{close();seal(c);});
  on('next-stand',()=>{close();goTo(spots(c.s)[next]);});
}
function seal(c){
  if(!canSeal(c))return;
  const put=laid(c),right=Object.keys(put).map(Number).filter(n=>c.s.items[n].stand===put[n]),wrong=Object.keys(put).length-right.length;
  // The first seal only tells how many are wrong. The lamps show the break themselves.
  if(wrong&&!c.p.miss&&c.s.layout!=='lamps'){miss(c);return say(`عدد الأوراق التي ليست في موضعها: ${ar(wrong)}. راجع المواضع وغيّر ما تشاء، ثم اختم.`,false);}
  c.p.put={};c.p.placed.push(...right);
  if(!wrong){store();return recap(c);}
  miss(c);
  if(c.s.layout==='lamps'){const n=lit(c);say(n?`سرى النور في ${ar(n)} من ${ar(c.s.stands.length)}، ثم انقطع. عاد إلى يدك ما ليس في موضعه.`:'لم يسرِ النور. عاد إلى يدك ما ليس في موضعه.',false);}
  else say(`${right.length?ar(right.length)+' في موضعها، و':''}${ar(wrong)} عادت إلى يدك. أعد قراءتها.`,false);
}
// How far the light runs along the chain before a link is missing.
const lit=c=>{let n=0;while(c.p.placed.some(k=>c.s.items[k].stand===n))n++;return n;};
function lens(c){
  if(!save.own.lens)return;const put=laid(c),n=queue(c)[0],item=c.s.items[n],k=c.s.stands.length;if(!canSeal(c)&&n===undefined)return;
  save.own.lens--;store();
  if(canSeal(c)){const x=Object.keys(put).find(x=>c.s.items[x].stand!==put[x]);return say(x===undefined?'العدسة: كل ورقة في موضعها.':`العدسة: ليست في موضعها «${c.s.items[x].text}».`,true);}
  if(item.stand<0)return say('العدسة: ليس لهذه الورقة موضع هنا.');
  const other=(item.stand+1+n%(k-1))%k,pair=[item.stand,other].sort((a,b)=>a-b).map(i=>c.s.stands[i]);
  say(k>2?`العدسة: موضعها «${pair[0]}» أو «${pair[1]}».`:`العدسة: موضعها «${c.s.stands[item.stand]}».`,true);
}
const leafCard=(kick,q,button='احفظها في الدفتر')=>`<p class="kicker">${kick}</p><p class="passage">${esc(q.text)}</p>${source(q)}<div class="choices"><button class="primary" id="go">${button}</button></div>`;
function pick(c,i){
  show(leafCard(`${esc(c.s.title)} · ${ar(c.p.placed.length+1)} من ${ar(c.s.items.length)}`,c.s.items[i]));
  on('go',()=>{c.p.placed.push(i);store();if(c.p.placed.length===c.s.items.length)finishStep(c);else close();});
}
function keep(i){show(leafCard('ورقة متفرقة',game.leaves[i],'احفظها في الدفتر وخذ عشرة دراهم'));on('go',()=>{save.leaves.push(i);earn(10);store();close();});}
function target(){
  const c=current();
  if(inside)return readHere(c)&&!inside.own&&c.s.at===inside.id?inside.room.spots.desk:c||save.walk?inside.room.spots.door:null;
  if(save.walk)return save.walk.spots[save.walk.k];
  if(!c)return null;
  if(!c.p.begun)return frontOf(c.s);
  if(at3d(c))return deskSpot(c);
  if(c.s.type==='gather')return gatherSpots.filter((_,i)=>!c.p.placed.includes(i)).sort((a,b)=>far(a,[save.x,save.y])-far(b,[save.x,save.y]))[0];
  // Lead to the stands, never to the right one.
  if(c.s.layout==='kings')return null;
  const row=spots(c.s);return row.some(p=>far(p,[save.x,save.y])<260)?null:row[0];
}
const nearestLeaf=()=>leafSpots.map((p,i)=>[p,i]).filter(([,i])=>!save.leaves.includes(i)).sort((a,b)=>far(a[0],[save.x,save.y])-far(b[0],[save.x,save.y]))[0]?.[0];

/* Work at the sundial and the balance. The controls are ordinary buttons, and the world answers them. */
let desk=null,tilt=0;
const benchOf=s=>s.spot||bench(s.at);
const button=(id,text,extra='')=>`<button id="${id}" ${extra}>${text}</button>`;
function openDesk(c=current()){if(progress(c)===size(c.s))return recap(c);desk={c,hour:9,side:[],lean:0,won:false,tries:0};path=[];keys.clear();drawDesk();}
/* A round of remembrance: four stands of beads about the city. The coins are for the words and numbers kept in mind and for the walk between the stands, never for the remembrance itself. */
const rounds=()=>allRounds(game.missions);
function walkOffer(){
  const w=save.walk;return `<h3>جولة الأذكار</h3><p>أربع محطات في المدينة، عند كل منها مسبحة وذكر من الكتب. تقرأ النص، ثم تنظم ألفاظه وعددها من حفظك، فتنتثر الدراهم حولك وعلى طريق المحطة التالية.</p><p><small>الدراهم في اللعبة على حفظك للنص ومشيك، لا على الذكر نفسه.</small></p>
    <div class="choices">${w?`<button id="walk-on">تابع: المحطة ${ar(w.k+1)} من ${ar(w.spots.length)}</button><button id="walk-stop">اترك الجولة</button>`:'<button id="walk-on">ابدأ جولة الأذكار</button>'}</div>`;
}
function wireWalk(){on('walk-on',()=>{if(!save.walk)startWalk();close();if(!inside)goToGoal();else say('اخرج من الدار، واتبع السهم الذهبي.');});on('walk-stop',()=>{save.walk=null;save.loose=[];store();close();say('تركت الجولة. لك أن تبدأ غيرها متى شئت.');});}
function startWalk(){
  const heard=save.heard??={},order=rounds().map(r=>({...r,o:(heard[r.id]||0)+Math.random()})).sort((a,b)=>a.o-b.o).slice(0,4),spots=[];
  for(let from=[save.x,save.y];spots.length<4;from=spots.at(-1))spots.push(nextHalt(from,spots,Math.random));
  save.loose=[];save.walk={k:0,spots,rounds:order.map(r=>r.id)};store();
}
function openHalt(){
  const w=save.walk,x=rounds().find(r=>r.id===w.rounds[w.k]);if(!x){save.walk=null;return store();}
  openDesk({walk:true,m:{title:'جولة الأذكار',steps:Array(4)},p:w.p??={},s:{...x.s,title:`جولة الأذكار، المحطة ${ar(w.k+1)}`,rounds:[x.r],spot:w.spots[w.k]}});
}
function halted(c){
  const w=save.walk,at=w.spots[w.k],last=w.k===w.spots.length-1;save.heard[w.rounds[w.k]]=(save.heard[w.rounds[w.k]]||0)+1;
  save.loose.push(...scatter(at,(c.p.miss?3:6)*(last?2:1)));w.p=undefined;w.k++;
  if(!last){save.loose.push(...trail([save.x,save.y],w.spots[w.k]));store();return say('أصبت. اجمع الدراهم من حولك، واتبعها إلى المحطة التالية.',true);}
  const list=w.rounds.map(id=>rounds().find(r=>r.id===id));save.walk=null;store();
  recap({walk:true,m:c.m,p:{step:3},s:{type:'beads',title:'ما مرّ بك في هذه الجولة',rounds:list.map(x=>x.r)}});
}
function openBeads(){
  show(`<h2>المسبحة</h2><p>سبّح بها ما شئت، أو ابدأ جولة في المدينة.</p><div class="choices"><button id="free">سبّح بالمسبحة</button></div>${walkOffer()}<button id="no">لاحقا</button>`);on('no',close);on('free',()=>{close();openCounter();});wireWalk();
}
// A string of beads for whoever wants one. It asks for nothing, counts for nothing in the game, and is not kept.
function openCounter(){desk={c:{s:{type:'count',at:'dhikr'},p:{},m:{}},n:0};path=[];keys.clear();deskHTML(`<p class="arabic" id="told" role="status">${ar(0)}</p>${button('tell','حبة','class="primary"')}<p class="tip">سبّح ما شئت. هذه المسبحة لك وحدك: لا أجر لها في اللعبة، ولا يُحفظ عددها.</p>`);on('tell',()=>{desk.n++;put('told',ar(desk.n));});}
function leaveDesk(){desk=null;$('desk').hidden=true;}
function deskHTML(html){const el=$('desk');el.hidden=false;el.innerHTML=html+`<div class="choices last">${button('leave','ابتعد')}</div>`;on('leave',leaveDesk);}
function nextRound(){
  const {c}=desk;c.p.round=(c.p.round||0)+1;store();Object.assign(desk,{won:false,side:[],lean:0,tries:0,first:undefined,rule:undefined,shut:false,said:undefined,phrase:undefined});
  if(c.p.round===size(c.s)){leaveDesk();c.walk?halted(c):recap(c);}else drawDesk();
}
const skyText=h=>{const a=sunHeight(h);return a>=0?`الشمس ظاهرة، والظل ${ar(Math.round(shadowOf(h)*100)/100)} من طول العمود`:h<12?(a<-24?'ليل':a<-18.4?'بياض قائم كالعمود في المشرق':a<-10?'بياض معترض في الأفق':'حمرة في المشرق'):a>-11.5?'غاب القرص، وفي المغرب حمرة':a>-17.8?'ذهبت الحمرة وبقي بياض':'ذهب البياض';};
function drawDesk(){
  const {c}=desk,s=c.s,n=c.p.round||0,head=`<small>${esc(s.title)} · ${ar(n+1)} من ${ar(size(s))}</small>`,r=(s.rounds||[])[n];
  if(s.type==='sun'){
    const k=s.marks[n];
    deskHTML(`${head}<p><b>${esc(k.name)}</b></p><p class="arabic">${esc(k.text)}</p>${desk.tries?`<p class="tip">${esc(k.ask)}</p>`:''}
      <label class="sun">المشرق<input id="hour" type="range" min="3.4" max="20.6" step=".02" value="${desk.hour}" aria-label="موضع الشمس">المغرب</label>${button('here','هنا','class="primary"')}`);
    const put=()=>{desk.hour=Number($('hour').value);$('hour').setAttribute('aria-valuetext',skyText(desk.hour));};
    $('hour').oninput=put;put();
    on('here',()=>{const [a,b]=signs[k.when];if(desk.hour<a||desk.hour>b){miss(c);const again=desk.tries++;drawDesk();return say(!again?'ليست هذه هي العلامة. أعد قراءة النص، وانظر إلى السماء وظل العمود.':desk.hour<a?'لم تظهر العلامة بعد. حرّك الشمس نحو المغرب.':'مرّت العلامة. أرجع الشمس قليلا نحو المشرق.',false);}say('أصبت: '+k.name,true);const h=desk.hour;nextRound();if(desk)desk.hour=h;});
  }else if(s.type==='pay'){
    const sum=s.weights.reduce((t,w,i)=>t+[0,w,-w][desk.side[i]||0],0);
    deskHTML(`${head}<p><b>${esc(r.have)}</b></p><p class="arabic">${esc(r.text)}</p>
      ${desk.won?`<p class="tip">الواجب: ${measure(r.due,r.unit)}</p>${button('next','تابع','class="primary"')}`
        :`<div class="weights" role="group" aria-label="الصنجات">${s.weights.map((w,i)=>`<button data-w="${i}" data-side="${desk.side[i]||0}">${count(w)}<small>${['خارج','كفتك','مع المال'][desk.side[i]||0]}</small></button>`).join('')}</div><p class="tip">اضغط الصنجة لتنقلها: كفتك، ثم مع المال، ثم خارج الميزان.</p>${button('here','اختم','class="primary"')}`}`);
    $('desk').querySelectorAll('[data-w]').forEach(el=>el.onclick=()=>{const i=Number(el.dataset.w);desk.side[i]=((desk.side[i]||0)+1)%3;desk.lean=0;drawDesk();$('desk').querySelector(`[data-w="${i}"]`).focus();});
    on('here',()=>{if(sum!==r.due){miss(c);desk.lean=sum>r.due?1:-1;return say(sum>r.due?'أكثر من الواجب. أعد قراءة النص.':'أقل من الواجب. أعد قراءة النص.',false);}desk.won=true;desk.lean=0;say('استوى الميزان.',true);drawDesk();$('next').focus();});
    on('next',nextRound);
  }else if(s.type==='beads'){
    const said=desk.said??=[],color=k=>`rgb(${beadInk[k%beadInk.length].map(x=>Math.round(x*255))})`;
    if(!desk.shut){deskHTML(`${head}<p><b>${esc(r.when)}</b></p><p class="arabic">${esc(r.text)}</p><p class="tip">احفظ الألفاظ وعدد كل منها، ثم اطوِ النص.</p>${button('fold','اطوِ النص','class="primary"')}`);return on('fold',()=>{desk.shut=true;drawDesk();});}
    deskHTML(`${head}<p><b>${esc(r.when)}</b></p>${said.length?`<ul class="said">${said.map(x=>`<li><i style="--bead:${color(x.phrase)}"></i>${esc(s.phrases[x.phrase])} × ${ar(x.n)}</li>`).join('')}</ul>`:''}
      ${desk.phrase===undefined?`<div class="weights wide" role="group" aria-label="الألفاظ">${s.phrases.map((x,i)=>`<button class="arabic" data-phrase="${i}">${esc(x)}</button>`).join('')}</div>`
        :`<p class="arabic">${esc(s.phrases[desk.phrase])}</p><div class="weights" role="group" aria-label="العدد">${s.counts.map(n=>`<button data-n="${n}">${ar(n)}</button>`).join('')}</div>`}
      <div class="choices">${button('here','اختم','class="primary"')}${desk.phrase===undefined?said.length?button('undo','أزل الأخير'):'':button('undo','لفظ آخر')}${button('again','اقرأ النص ثانية (يذهب أجر الإتقان)')}</div>`);
    $('desk').querySelectorAll('[data-phrase]').forEach(el=>el.onclick=()=>{desk.phrase=Number(el.dataset.phrase);drawDesk();$('desk').querySelector('[data-n]').focus();});
    $('desk').querySelectorAll('[data-n]').forEach(el=>el.onclick=()=>{desk.said=[...said.filter(x=>x.phrase!==desk.phrase),{phrase:desk.phrase,n:Number(el.dataset.n)}];desk.phrase=undefined;drawDesk();$('here').focus();});
    on('undo',()=>{if(desk.phrase===undefined)said.pop();desk.phrase=undefined;drawDesk();});on('again',()=>{miss(c);desk.shut=false;desk.phrase=undefined;drawDesk();});
    on('here',()=>{const off=beadsOff(r.say,said);if(!off){if(!c.walk){save.loose.push(...scatter(bench(c.s.at),3));say('أصبت. اجمع الدراهم من حول المسبحة.',true);}return nextRound();}miss(c);say(said.length?`لم يكتمل بعد. ${off===1?'موضع واحد يخالف النص':off===2?'موضعان يخالفان النص':ar(off)+' مواضع تخالف النص'}، في لفظ أو عدد.`:'انظم اللفظ الأول وعدده.',false);});
  }else if(s.type==='weigh'){
    const pick=(k,i,x,more='')=>`<button ${more} data-${k}="${i}" aria-pressed="${desk[k]===i}">${esc(x)}</button>`;
    deskHTML(`${head}<p><b>أيهما يُقدَّم؟</b></p><div class="weights wide">${[r.a,r.b].map((x,i)=>pick('first',i,x)).join('')}</div>
      <p><b>وبأي قاعدة؟</b></p><div class="weights wide">${s.rules.map((x,i)=>pick('rule',i,x,'class="arabic"')).join('')}</div>${button('here','اختم','class="primary"')}`);
    for(const k of ['first','rule'])$('desk').querySelectorAll(`[data-${k}]`).forEach(el=>el.onclick=()=>{desk[k]=Number(el.dataset[k]);desk.lean=0;drawDesk();$('desk').querySelector(`[data-${k}="${desk[k]}"]`).focus();});
    on('here',()=>{
      if(desk.first===undefined||desk.rule===undefined)return say('اختر الدليل المقدَّم والقاعدة معا.');
      if(desk.first!==r.heavy||desk.rule!==r.rule){miss(c);return say('لم يصح الحكم. الخطأ في الدليل أو في القاعدة أو فيهما، فانظر في أخصّ قاعدة بهذين الدليلين.',false);}
      say('أصبت: '+s.rules[r.rule],true);const lean=r.heavy?-1:1;nextRound();if(desk)desk.lean=lean;});
  }else{
    const f=c.p.find??={left:oddCases(s),side:Array(s.count).fill(0),log:[]},on1=k=>f.side.map((x,i)=>x===k?i:-1).filter(i=>i>=0),[R,L]=[on1(1),on1(2)],spent=f.log.length>=s.most,sure=oneOdd(f.left),odd=s.either?'المخالفة':'الناقصة';
    deskHTML(`${head}<p class="tip">${spent?(sure?'نفدت الوزنات. أشر إلى '+odd+'.':'نفدت الوزنات، وما زال الاحتمال في أكثر من واحدة.'):`بقيت لك ${ar(s.most-f.log.length)} من ${ar(s.most)} وزنات. اضغط الصنجة لتنقلها: يمين، ثم يسار، ثم خارج الميزان.`}</p>
      <div class="weights" role="group" aria-label="الصنجات">${f.side.map((k,i)=>`<button data-w="${i}" data-side="${k}">${ar(i+1)}<small>${desk.point?'هذه؟':['خارج','يمين','يسار'][k]}</small></button>`).join('')}</div>
      ${f.log.length?`<ol class="log">${f.log.map(x=>`<li>${x}</li>`).join('')}</ol>`:''}
      <div class="choices">${spent&&!sure?button('again','أعد من البداية','class="primary"'):`${spent?'':button('here','زن','class="primary"')}${button('point',desk.point?'ارجع إلى الوزن':'أشر إلى '+odd,`aria-pressed="${Boolean(desk.point)}"`)}`}</div>`);
    const names=a=>a.map(i=>ar(i+1)).join('، ');
    $('desk').querySelectorAll('[data-w]').forEach(el=>el.onclick=()=>{const i=Number(el.dataset.w);
      if(desk.point){if(sure&&f.left[0][0]===i){say(`كشفتها. هذه هي ${odd}.`,true);c.p.find=undefined;leaveDesk();c.p.round=1;store();return recap(c);}
        miss(c);return say(f.left.some(x=>x[0]===i)?'قد تكون هي، لكن وزناتك لا تثبت ذلك بعد. ما زالت معها غيرها.':'هذه سليمة. راجع وزناتك.',false);}
      f.side[i]=(f.side[i]+1)%3;desk.lean=0;drawDesk();$('desk').querySelector(`[data-w="${i}"]`).focus();});
    on('here',()=>{
      if(!R.length||R.length!==L.length)return say('اجعل في الكفتين عددا متساويا من الصنجات.');
      const [tip,left]=weighOdd(f.left,f.side);f.left=left;desk.lean=-tip;f.log.push(`${names(R)} مقابل ${names(L)}: ${tip?(tip>0?'اليسرى':'اليمنى')+' أخفّ':'استوتا'}`);store();drawDesk();});
    on('point',()=>{desk.point=!desk.point;drawDesk();});
    on('again',()=>{miss(c);c.p.find=undefined;desk.point=false;desk.lean=0;store();drawDesk();if(s.either)say('ابدأ بأربع مقابل أربع.');});
  }
}

/* The player's own land. A thing is chosen, moved over the squares and set down. Taking it away gives its price back. */
let yard=null;const born=new Map(),pictures=new Map(),toDraw=[];
function openYard(){leaveDesk();close();path=[];keys.clear();$('map').classList.remove('large');$('open-map').setAttribute('aria-pressed',false);if(!pictures.size)for(const k of catalogue){const c=document.createElement('canvas');c.width=c.height=150;pictures.set(k.id,c);toDraw.push(k);}yard={zoom:1};document.body.classList.add('building');drawPanel();}
function leaveYard(){if(!yard)return;yard=null;document.body.classList.remove('building');$('yard').hidden=true;$('open-yard').setAttribute('aria-pressed',false);if(blocked(save.x,save.y))[save.x,save.y]=openAt(save.x,save.y)||landGate;store();}
const without=i=>save.land.filter((_,n)=>n!==i),others=()=>without(yard.moving);
function choose(b,more={}){const spot=freeNear(without(more.moving),b);if(!spot)return say('لا مكان لهذا في أرضك الآن.',false);Object.assign(yard,{picked:undefined,moving:undefined},more,spot);drawPanel();}
function pickUp(i){Object.assign(yard,{k:undefined,moving:undefined,picked:i<0?undefined:i});drawPanel();}
function setDown(){
  const b={k:yard.k,x:yard.x,y:yard.y,r:yard.r},kind=kindOf(b),before=levelOf(save.land),moved=yard.moving!==undefined;
  if(!fits(others(),b))return say('هذا المكان مشغول. اختر مكانا آخر.',false);
  if(!moved&&kind.price>save.coins)return say('لا تكفي دراهمك.',false);
  save.land=[...others(),b];born.set(b,clock);setBuilt(pointsOf(save.land,scene.outlines));if(moved)return store(),pickUp(save.land.length-1);
  earn(-kind.price);store();const now=levelOf(save.land);
  if(now>before)say(`صارت أرضك ${levels[now][0]}. ${catalogue.some(k=>k.level===now)?'انفتحت لك أبنية جديدة.':''}`,true);
  // Small things are set down in rows, so the next one is ready at once.
  if(kind.price<=save.coins&&kind.w*kind.d===1){const next=freeNear(save.land,{...b,x:b.x+(b.x+1<LAND.cols?1:0)});if(next){Object.assign(yard,next);return drawPanel();}}
  pickUp(-1);
}
function takeAway(){const b=save.land[yard.picked],{name,price}=kindOf(b);save.land=save.land.filter(x=>x!==b);setBuilt(pointsOf(save.land,scene.outlines));earn(price,`أزلت ${name}، وعاد إليك ثمنه.`);store();pickUp(-1);}
function turnIt(){
  if(yard.k){const b=squareAt(...middleOf(yard),{...yard,r:(yard.r+1)%4});Object.assign(yard,{x:b.x,y:b.y,r:b.r});return drawPanel();}
  const old=save.land[yard.picked],rest=without(yard.picked),b=[1,2,3].map(n=>({...old,r:(old.r+n)%4})).find(b=>fits(rest,b));
  if(!b||b.r===old.r)return;save.land[yard.picked]=b;setBuilt(pointsOf(save.land,scene.outlines));store();
}
function drawPanel(){
  const el=$('yard'),n=levelOf(save.land),sum=worth(save.land),next=levels[n+1],b=yard.k?yard:save.land[yard.picked],kind=b&&kindOf(b);el.hidden=false;$('open-yard').setAttribute('aria-pressed',true);
  const top=el.querySelector('.shelf')?.scrollLeft;
  el.innerHTML=kind?`<p><b>${esc(kind.name)}</b>${yard.k&&yard.moving===undefined?` · ${dirhams(kind.price)} · معك ${ar(save.coins)}`:''}</p><small>${yard.k?'اضغط على مربع لتنقله إليه، واضغط عليه مرة أخرى ليُبنى.':esc(kind.about||'')}</small>
    <div class="choices">${yard.k?button('set-down',yard.moving===undefined?'ابنِه هنا':'ضعه هنا','class="primary"'):button('move-it','انقله','class="primary"')}${button('turn-it','أدره')}${yard.k?'':button('take-away',`أزله واسترد ${ar(kind.price)}`)}${button('back','رجوع')}</div>`
    :`<p><b>أرضك: ${levels[n][0]}</b> <span>${next?`بقي ${dirhams(next[1]-sum)} من البناء لتصير ${next[0]}`:'بلغت أرضك أعلى درجة'}</span></p>
    <div class="shelf">${catalogue.map(k=>{const shut=k.level>n;return `<button data-k="${k.id}" ${shut||k.price>save.coins?'disabled':''}><i></i><b>${esc(k.name)}</b><small>${shut?'عند: '+levels[k.level][0]:dirhams(k.price)}</small></button>`;}).join('')}</div>
    <div class="choices"><small>${save.land.length?'اضغط على ما بنيته لتنقله أو تزيله.':'اختر أول ما تبنيه. ثمنه يعود إليك إن أزلته.'}</small>${button('out','اخرج من البناء')}</div>`;
  el.querySelectorAll('[data-k]').forEach(x=>{x.firstChild.append(pictures.get(x.dataset.k));x.onclick=()=>choose(squareAt(LAND.x+LAND.cols*LAND.cell/2,LAND.y+LAND.rows*LAND.cell/2,{k:x.dataset.k,x:0,y:0,r:0}));});
  if(top&&el.querySelector('.shelf'))el.querySelector('.shelf').scrollLeft=top;
  on('out',leaveYard);on('back',()=>pickUp(-1));on('set-down',setDown);on('turn-it',turnIt);on('take-away',takeAway);on('move-it',()=>choose(save.land[yard.picked],{moving:yard.picked}));
}
function aimYard(sx,sy){const p=scene.pick(sx,sy);if(!p)return false;const b=squareAt(...p,yard),same=b.x===yard.x&&b.y===yard.y;Object.assign(yard,{x:b.x,y:b.y});return same;}
function pressYard(sx,sy){
  if(yard.k){if(aimYard(sx,sy))setDown();return;}
  const p=scene.pick(sx,sy);pickUp(p?thingAt(save.land,...p):-1);
}
function yardKey(e){
  if(e.target.closest?.('button,a,input')&&['Enter','Space'].includes(e.code))return;
  if(e.code==='Escape')yard.k||yard.picked!==undefined?pickUp(-1):leaveYard();
  else if(e.code==='KeyR'&&(yard.k||yard.picked!==undefined))turnIt();
  else if(steers.has(e.code))keys.add(e.code);
  else if(yard.k&&e.code.startsWith('Arrow')){const [a,b]=move[e.code],[x,y]=middleOf(yard);Object.assign(yard,squareAt(x+a*LAND.cell,y+b*LAND.cell,yard));}
  else if(yard.k&&['Enter','Space'].includes(e.code))setDown();else return;
  e.preventDefault();
}
const flat=(w,d)=>new Float32Array([w,0,0,0,0,1,0,0,0,0,d,0,0,0,0,1]);
function drawYard(items,glows){
  const put=(b,more)=>{const k=kindOf(b),[x,z]=middleOf(b),age=clock-(born.get(b)??-9),s=(k.s||1)*(calm||age>.35?1:.55+.45*Math.sin(Math.min(1,age/.35)*1.9)/Math.sin(1.9));items.push({mesh:k.id,x,z,y:height(x,z)+(more?.y||0),r:b.r*Math.PI/2,s,...(['cypress','round','palm','blossom'].includes(k.id)?{sway:1}:{}),...(more?.ghost?{ghost:true}:{})});if(k.id==='roadLamp')glows.push([x,72,z,1.3]);if(k.id==='lighthouse')glows.push([x,178,z,1.6]);};
  save.land.forEach((b,i)=>{if(!yard||i!==yard.moving)put(b);});
  if(!yard)return;
  const mark=(b,tint)=>{const [w,d]=sizeOf(b),[x,z]=middleOf(b);items.push({mesh:'cover',x,z,y:1,r:0,part:flat(w*LAND.cell-4,d*LAND.cell-4),tint,ghost:true});};
  items.push({mesh:'plots',x:LAND.x+LAND.cols*LAND.cell/2,y:0,z:LAND.y+LAND.rows*LAND.cell/2,ghost:true});
  if(yard.k){mark(yard,fits(others(),yard)?[.55,.82,.62]:[.88,.46,.38]);put(yard,{y:5});}else if(save.land[yard.picked])mark(save.land[yard.picked],[.95,.78,.42]);
}
// A small picture of each thing for the shelf: it is drawn once, high in the empty air, and copied.
function picture(items,cam,canvas){
  // In a tall window the picture is only as high as the window is wide, so the lens is opened to fit all of it.
  const k=canvas.width/canvas.height,h=Math.min(view.height,view.width/k),w=h*k;
  scene.draw({items,glows:[],hour:10.2,time:0,lamp:[0,-900,0],clear:false,cam:{...cam,fov:2*Math.atan(Math.tan(cam.fov/2)*view.height/h)}});
  canvas.getContext('2d').drawImage(view,(view.width-w)/2,(view.height-h)/2,w,h,0,0,canvas.width,canvas.height);
}
function drawPicture(k){
  const size=Math.max(k.w,k.d)*LAND.cell,tall={cypress:140,palm:130,round:125,blossom:125,olive:105,roadLamp:88,tower:215,lighthouse:215,aqida:330,spring:200,library:150}[k.id]||size*.85,far=Math.max(size*1.25,tall)*2.35,at=[W/2,3000,H/2];
  picture([{mesh:k.id,x:at[0],y:at[1],z:at[2],r:0,s:k.s||1}],{focus:[at[0],at[1]+tall*.42,at[2]],eye:[at[0]+far*.5,at[1]+tall*.45+far*.42,at[2]+far*.76],fov:.5,lift:0,near:Math.max(170,far*.5),dist:far},pictures.get(k.id));
}

/* Reviewing what was read. Two passages lie open, and the question is about one of them. */
const read=()=>game.missions.flatMap(m=>m.steps.slice(0,save.progress[m.id]?.step||0).flatMap((s,i)=>s.type==='read'?[{q:s,id:m.id+i}]:s.type==='pair'?s.pages.map((q,k)=>({q,id:m.id+i+'.'+k})):[]));
const PAID=3,reward=()=>2+levelOf(save.land)+(save.land.some(b=>b.k==='school')?2:0);
function openReview(){
  const all=read(),seen=save.reviewed??={};if(all.length<2)return say('أتمّ مهمة أو اثنتين أولا، ثم عد لتراجع ما قرأت.');
  const order=[...all].sort((a,b)=>(seen[a.id]||0)-(seen[b.id]||0)),count=Math.min(5,order.length),c={m:{title:'مجلس المراجعة',steps:Array(count)},p:{step:0}};let sum=0;
  const next=()=>{
    if(c.p.step===count){show(`<h2>انتهت المراجعة</h2><p>${sum?`كسبت ${dirhams(sum)}، ومعك الآن ${ar(save.coins)}.`:'لم تكسب دراهم هذه المرة.'}</p><p>كل جواب صحيح من أول مرة بـ${dirhams(reward())}. يزيد الأجر كلما ارتفعت درجة أرضك، ولكل سؤال أجر في ${ar(PAID)} مراجعات.</p><div class="choices"><button class="primary" id="more">راجع أيضا</button><button id="yard-go">ابنِ في أرضك</button><button id="no">اخرج</button></div>`);on('more',openReview);on('yard-go',openYard);on('no',close);return;}
    const {q,id}=order[c.p.step],other=order[(c.p.step+1+Math.floor(order.length/2))%order.length].q,pages=other===q?[q,order.find(x=>x.q!==q).q]:[q,other];c.p.miss=0;
    ask(c,(id.length+c.p.step)%2?pages:pages.reverse(),q,next,()=>{const n=seen[id]||0;seen[id]=n+1;if(!c.p.miss&&n<PAID){sum+=reward();earn(reward());}c.p.step++;store();});
  };next();
}

/* Input */
const keys=new Set(),fingers=new Map();let path=[],arrive=false,yaw=0,pitch=.7,dist=900,drag=0,spread=0,sight=1;
const move={ArrowUp:[0,-1],KeyW:[0,-1],ArrowDown:[0,1],KeyS:[0,1],ArrowLeft:[-1,0],KeyA:[-1,0],ArrowRight:[1,0],KeyD:[1,0]};
// Keys that work for as long as they are held: they turn, near and tilt the view, and hurry the walk.
const steers=new Set(['KeyQ','KeyE','KeyZ','KeyX','Equal','Minus','NumpadAdd','NumpadSubtract','PageUp','PageDown','ShiftLeft','ShiftRight']);
const sights=[['قريب',520,.5],['معتاد',900,.7],['بعيد',1700,.86],['من أعلى',1500,1.25]];
function zoom(k){if(yard)yard.zoom=clamp(yard.zoom*k,.45,1.3);else if(inside)inside.zoom=clamp(inside.zoom*k,.45,1.25);else dist=clamp(dist*k,...ZOOM);}
function steer(dt){
  const on=(...list)=>list.some(k=>keys.has(k))?1:0,turn=on('KeyE')-on('KeyQ'),near=on('KeyX','Minus','NumpadSubtract')-on('KeyZ','Equal','NumpadAdd'),tip=on('PageUp')-on('PageDown');
  if(turn)yaw+=turn*dt*1.7;if(near)zoom(Math.exp(near*dt*1.3));if(tip)pitch=clamp(pitch+tip*dt*.8,.42,1.25);if(inside)yaw=clamp(yaw,-1,1);
}
const keyList=[['W A S D أو الأسهم','امشِ'],['Space','اقفز'],['Shift','أسرع'],['Enter أو F','ادخل، واقرأ، والتقط'],['G','امشِ وحدك إلى الهدف'],['Q و E','أدر النظر'],['Z و X','قرّب وأبعد'],['PageUp و PageDown','ارفع النظر واخفضه'],['V','بدّل بُعد النظر'],['M','الخريطة. اختر مكانا زرته بالأسهم، واضغط Enter لتنتقل إليه'],['B','الدفتر'],['C','الحقيبة'],['P','مظهرك'],['N','ابنِ في أرضك'],['1–9','اختر من الخيارات المعروضة'],['Esc','أغلق أو ارجع أو اخرج من الدار'],['H','هذه القائمة']];
function openKeys(){show(`<h2>المفاتيح</h2><dl class="keys">${keyList.map(([k,t])=>`<dt>${k.split(' أو ').map(x=>x==='الأسهم'?x:x.split(' و ').map(y=>`<kbd dir="ltr">${y}</kbd>`).join(' و ')).join(' أو ')}</dt><dd>${t}</dd>`).join('')}</dl><div class="choices"><button class="primary" id="no">أغلق</button></div>`);on('no',close);}
// The choices on an open page or desk carry numbers. A digit picks one, and Enter goes on.
const choicesOf=el=>[...el.querySelectorAll('button,summary')].filter(b=>b.offsetParent&&!b.classList.contains('primary')&&!['no','leave','lens','again','reset'].includes(b.id)).slice(0,9);
for(const el of [folio,$('desk')])new MutationObserver(()=>{el.querySelectorAll('[data-key]').forEach(b=>delete b.dataset.key);choicesOf(el).forEach((b,i)=>{b.dataset.key=i+1;});}).observe(el,{childList:true,subtree:true,attributes:true,attributeFilter:['open','hidden']});
function pickKey(el,e){
  if(e.ctrlKey||e.metaKey||e.altKey||e.repeat)return false;
  const n=/^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1],b=n?choicesOf(el)[n-1]:['Enter','NumpadEnter'].includes(e.code)&&!e.target.closest?.('button,a,summary,select')?[...el.querySelectorAll('button.primary:enabled')].find(b=>b.offsetParent):null;
  if(!b)return false;e.preventDefault();b.click();return true;
}
folio.addEventListener('keydown',e=>pickKey(folio,e));
const act=()=>{const n=nearby();if(n?.run){path=[];n.run();}};
addEventListener('keydown',e=>{
  if(folio.open||!scene||e.ctrlKey||e.metaKey||e.altKey)return;
  if(yard)return yardKey(e);
  if(e.code==='Escape'&&desk)return leaveDesk();
  if(desk){if(!e.target.closest?.('input'))pickKey($('desk'),e);return;}
  const large=$('map').classList.contains('large');
  if(large&&mapKey(e))return e.preventDefault();
  if(move[e.code]||steers.has(e.code)){keys.add(e.code);if(move[e.code]){path=[];onward=false;}e.preventDefault();return;}
  if(e.target.closest?.('button,a,input')&&['Enter','Space'].includes(e.code)&&e.target!==$('act'))return;
  if(['Enter','NumpadEnter','KeyF'].includes(e.code)){e.preventDefault();if(!e.repeat)act();}
  else if(e.code==='Space'){e.preventDefault();hop();}
  else if(e.code==='Escape'&&inside)leave();
  else if(!e.repeat)({KeyB:openBook,KeyC:openSatchel,KeyM:toggleMap,KeyG:goToGoal,KeyP:()=>openDress(),KeyH:openKeys,KeyN:()=>inside||openYard(),KeyV(){
    if(inside){inside.zoom=inside.zoom<.8?1:.6;return;}sight=(sight+1)%sights.length;const [name,d,p]=sights[sight];dist=d;pitch=p;say('النظر: '+name);}})[e.code]?.();
});
addEventListener('keyup',e=>keys.delete(e.code));
addEventListener('blur',()=>keys.clear());
view.onpointerdown=e=>{if(!scene)return;view.focus({preventScroll:true});try{view.setPointerCapture(e.pointerId);}catch{}fingers.set(e.pointerId,[e.clientX,e.clientY]);if(fingers.size===1)drag=0;spread=0;};
view.onpointermove=e=>{
  const old=fingers.get(e.pointerId);if(!old){if(yard?.k&&e.pointerType==='mouse')aimYard(e.clientX,e.clientY);return;}
  const dx=e.clientX-old[0],dy=e.clientY-old[1];fingers.set(e.pointerId,[e.clientX,e.clientY]);drag+=Math.hypot(dx,dy);
  if(fingers.size>1){const [a,b]=[...fingers.values()],d=far(a,b);if(spread)zoom(spread/d);spread=d;}
  else if(drag>9&&!desk){yaw-=dx*.0045;if(inside)yaw=clamp(yaw,-1,1);pitch=clamp(pitch+dy*.003,.42,1.25);}
};
view.onpointerup=e=>{const tap=fingers.size===1&&drag<=9;fingers.delete(e.pointerId);if(tap&&yard)pressYard(e.clientX,e.clientY);else if(tap&&!desk)go(e.clientX,e.clientY);};
view.onpointercancel=e=>fingers.delete(e.pointerId);
view.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(e.deltaY*.001));},{passive:false});
function go(sx,sy){
  if(inside){
    const {desk:a,door:b}=inside.room.spots,hit=[[a,24],[[b[0],b[1]+16],10]].find(([p,h])=>{const q=scene.project(p[0],h,p[1]);return q&&Math.hypot(q.x-sx,q.y-sy)<46;}),to=hit?.[0]||scene.pick(sx,sy,true);
    if(!to)return;path=wayTo(to);arrive=Boolean(hit);if(!hit){path.pop();marker={x:path.at(-1)?.[0]??inside.x,y:path.at(-1)?.[1]??inside.y,t:clock};}return;
  }
  const c=current(),hits=[];
  // Pressing a building, a stand or a leaf walks there and opens it. The signs of a task show through walls, so they come first.
  const small=[...(c?.p.begun&&c.s.type==='sort'?spots(c.s):[]),...(at3d(c)?[deskSpot(c)]:[]),...(save.walk?[save.walk.spots[save.walk.k]]:[]),bench('dhikr'),...(c?.p.begun&&c.s.type==='gather'?gatherSpots.filter((_,i)=>!c.p.placed.includes(i)):[]),...leafSpots.filter((p,i)=>!save.leaves.includes(i)&&far(p,[save.x,save.y])<420)];
  for(const p of small){const q=scene.project(p[0],24+height(...p),p[1]);if(q&&Math.abs(q.x-sx)<44&&Math.abs(q.y-sy)<52)hits.push({p,far:q.far-(leafSpots.includes(p)?300:1e5)});}
  for(const [id,p] of Object.entries(places)){
    const z=p.y-STEP,box=[[-1,0],[1,0],[-1,p.h*.8],[1,p.h*.8]].map(([a,h])=>scene.project(p.x+a*p.w*.46,h,z));if(box.some(q=>!q))continue;
    const xs=box.map(q=>q.x),ys=box.map(q=>q.y);if(sx>Math.min(...xs)&&sx<Math.max(...xs)&&sy>Math.min(...ys)&&sy<Math.max(...ys))hits.push({p:doorstep(id),far:box[0].far});
  }
  for(const q of doors)if(far(q.p,[save.x,save.y])<900){const a=scene.project(q.p[0],30+height(...q.p),q.p[1]);if(a&&Math.abs(a.x-sx)<20&&Math.abs(a.y-sy)<30)hits.push({p:q.p,far:a.far});}
  for(const b of save.land)if(kindOf(b).use||roomOf[b.k]){const p=middleOf(b),q=scene.project(p[0],30,p[1]);if(q&&Math.hypot(q.x-sx,q.y-sy)<50)hits.push({p:openAt(...p),far:q.far});}
  let hit=hits.sort((a,b)=>a.far-b.far)[0]?.p;
  if(hit&&c&&!c.p.begun&&c.s.type==='gate'&&hit[0]===places[c.s.at].x)hit=frontOf(c.s);
  const to=hit||scene.pick(sx,sy);if(!to)return;
  arrive=Boolean(hit);path=route([save.x,save.y],to)||[];if(arrive)path.push(to);else marker={x:path.at(-1)?.[0]??save.x,y:path.at(-1)?.[1]??save.y,t:clock};
}
on('act',act);on('hop',hop);on('open-yard',()=>yard?leaveYard():openYard());on('open-keys',openKeys);on('open-book',()=>openBook());on('goal',()=>openBook());on('open-satchel',()=>openSatchel());on('purse',()=>openSatchel());
on('swap',()=>{const c=current();c.p.turn=(c.p.turn||0)+1;store();});
on('seal',()=>seal(current()));on('hand-lens',()=>lens(current()));
// Places that were visited can be gone to at once, with a press or with the arrow keys and Enter.
let picked=0;
const known=()=>[...Object.entries({...places,...regions}).filter(([id])=>save.visited.includes(id)).map(([id,q])=>({name:q.name||game.places[id].name,p:q.r?[q.x,q.y]:[q.x,Math.max(q.y+STEP+10,doorstep(id)[1])]})),{name:'أرضك',p:landGate}];
const toggleMap=()=>{const large=$('map').classList.toggle('large');$('open-map').setAttribute('aria-pressed',large);if(large){const all=known(),me=[save.x,save.y];picked=all.indexOf([...all].sort((a,b)=>far(a.p,me)-far(b.p,me))[0]);say('اضغط على مكان زرته لتنتقل إليه، أو على أي موضع لتمشي إليه. وبالمفاتيح: الأسهم ثم Enter.');}};
function mapKey(e){
  const all=known(),way=move[e.code];
  if(['Enter','NumpadEnter'].includes(e.code)){toggleMap();jump(all[picked].p);return true;}
  if(e.code==='Escape'){toggleMap();return true;}if(!way)return false;
  // The nearest place on the side the arrow points to.
  const from=all[picked].p,best=all.map((q,i)=>{const d=[q.p[0]-from[0],q.p[1]-from[1]],on=d[0]*way[0]+d[1]*way[1],off=Math.abs(d[0]*way[1])+Math.abs(d[1]*way[0]);return {i,on,cost:on+off*2};}).filter(q=>q.on>20).sort((a,b)=>a.cost-b.cost)[0];
  if(best)picked=best.i;say(all[picked].name);return true;
}
on('open-map',toggleMap);
// A press on a place that was visited goes there at once. Anywhere else is walked to.
$('map').onclick=e=>{
  if($('map').classList.contains('large')&&!desk){
    const r=$('map').getBoundingClientRect(),p=[(e.clientX-r.left)/r.width*W,(e.clientY-r.top)/r.height*H],near=(q,d)=>far(q,p)<d,c=current(),to1=known().find(q=>near([q.p[0],q.p[1]-60],150));
    if(to1){toggleMap();return jump(to1.p);}
    if(inside){inside=null;view3=null;fade();}
    const to=[...(c?.p.begun&&c.s.type==='sort'?spots(c.s):[]).filter(q=>near(q,70)),...Object.values(places).filter(q=>near([q.x,q.y-60],130)).map(q=>[q.x,q.y])][0]||p;
    path=route([save.x,save.y],to)||[];arrive=false;view.focus({preventScroll:true});
  }
  toggleMap();
};
folio.addEventListener('close',()=>{
  view.focus({preventScroll:true});
  // Escape or a reload on the summary must not strand a finished step.
  const c=current();if(c&&c.s.type!=='read'&&c.s.type!=='gather'&&progress(c)===size(c.s))recap(c);
});

/* Drawing */
const ZOOM=[380,2400];
let dpr=1,rush=1,face=Math.PI,stride=0,swing=0,speed=0,aim=[0,-1],rise=0,clock=0,last=0,moved=0,eyeX=0,eyeY=0,marker=null,gateOpened=null,view3=null;
let alt=0,fall=0,air=false,lag=[0,0],stuck=0; // height of the feet above the ground, and what is left of a push that is shown softly
function resize(){dpr=Math.min(2,devicePixelRatio||1);over.width=Math.round(innerWidth*dpr);over.height=Math.round(innerHeight*dpr);scene.resize();}
function hop(){if(air||folio.open||desk||yard||opening)return;air=true;fall=300;}
// Falls to the ground, climbs what is low in passing, and is pushed out softly of whatever has appeared or was landed in.
function stand(dt){
  const b=who(),f=floor(),base=f.liftAt(b.x,b.y);
  if(air){fall-=930*dt;alt+=fall*dt;if(fall<0&&alt<=base){alt=Math.max(alt,base-9);air=false;fall=0;}}
  else if(base<alt-14)air=true;else alt+=(base-alt)*(1-Math.exp(-dt*16));
  const up=inside?0:alt;
  if(blocked(b.x,b.y,f.clear,up)){const to=settle(b.x,b.y,f.clear,up)||f.openAt(b.x,b.y);if(to){lag=[lag[0]+b.x-to[0],lag[1]+b.y-to[1]];[b.x,b.y]=to;}}
  const k=Math.exp(-dt*13);lag=[lag[0]*k,lag[1]*k];
}
function walk(dt){
  const b=who(),f=floor(),me=[b.x,b.y];let dx=0,dy=0,passed=0,want=1,haste=1;
  for(const k of keys)if(move[k]){dx+=move[k][0];dy+=move[k][1];}
  if(dx||dy){
    // The view comes round slowly after whoever walks sideways, so one hand is enough.
    if(!inside&&!calm&&dy<=0)yaw-=dx*dt*(dy?.35:.6);
    [dx,dy]=[dx*Math.cos(yaw)+dy*Math.sin(yaw),dy*Math.cos(yaw)-dx*Math.sin(yaw)];
    const d=Math.hypot(dx,dy),k=1-Math.exp(-dt*13);aim=[aim[0]+(dx/d-aim[0])*k,aim[1]+(dy/d-aim[1])*k];haste=1.12;
  }else if(path.length){
    while(path.length>1&&far(path[0],me)<24)path.shift();
    if(path.length===1&&(far(path[0],me)<7||stuck>.12)){path=[];stuck=0;speed=.3;if(arrive){arrive=false;act();}return;}
    // Aim at a point a little way along the path, which rounds the corners, and slow down before the end.
    let room=inside?20:46,from=me,left=0;path.forEach((p,i)=>{const d=far(p,from);left+=d;if(room>=0){const k=Math.min(1,room/(d||1));[dx,dy,passed]=[from[0]+(p[0]-from[0])*k-me[0],from[1]+(p[1]-from[1])*k-me[1],i];room-=d||1e-3;}from=p;});
    want=Math.min(1,left/48+.25);haste=1+.6*clamp((left-300)/500,0,1);aim=[dx,dy];
  }else want=0;
  if(keys.has('ShiftLeft')||keys.has('ShiftRight'))haste=Math.max(haste,1.65);
  speed+=(want-speed)*(1-Math.exp(-dt*(want?7:11)));
  if(!want&&speed<.06){speed=0;stuck=0;return;}
  const len=Math.hypot(...aim)||1,pace=(save.own.boots?1.3:1)*290*dt*(inside?.6:1)*(rush+=(haste-rush)*(1-Math.exp(-dt*4))),step=Math.min(pace*speed,path.length?len:1e9),up=inside?0:alt;
  const go=(x,y)=>{[b.x,b.y]=slide(me[0],me[1],x*step,y*step,f.clear,up);return far([b.x,b.y],me);};
  let done=go(aim[0]/len,aim[1]/len);
  if(done<step*.3&&path.length){const d=far(path[0],me)||1;done=go((path[0][0]-me[0])/d,(path[0][1]-me[1])/d);passed=0;}
  stuck=path.length&&done<step*.3?stuck+dt:0;if(stuck>.5&&path.length>1){path.shift();stuck=0;}
  if(inside&&b.y>inside.room.d/2+12)return leave();
  if(done<1e-3)return;
  if(passed&&step===len)path.splice(0,passed);
  const way=Math.atan2(b.x-me[0],b.y-me[1]);face+=Math.atan2(Math.sin(way-face),Math.cos(way-face))*(1-Math.exp(-dt*11));
  stride+=done;moved+=done;explore();
  if(moved>400){moved=0;store();}
}
const beadInk=[[.36,.68,.66],[.87,.55,.42],[.93,.75,.42],[.62,.56,.82],[.55,.74,.50],[.42,.58,.78]];
const LEVEL=127; // the beam of the balance above the ground
function build(){
  const items=[],glows=[],b=who(),me=[b.x,b.y],c=current(),near=(p,r)=>far(p,me)<r,add=(mesh,x,z,more)=>items.push({mesh,x,z,r:0,...more,y:level(x,z)+(more?.y||0)}),shine=(x,y,z,w)=>glows.push([x,level(x,z)+y,z,w]),bob=k=>calm?0:Math.sin(clock*2.2+k)*3;
  const paper=(x,z,k)=>{add('page',x,z,{y:40+bob(k),r:clock*(calm?0:.8)+k,s:1.05});shine(x,40,z,.8);};
  // The traveller
  swing=Math.sin(stride/13)*speed*(air?.4:1);
  const y=level(b.x,b.y)+alt+(air?0:Math.abs(swing)*1.6),x=b.x+lag[0],z=b.y+lag[1],s=sizeOfLook(save.look);
  if(!['beads','count'].includes(desk?.c.s.type))for(const p of figure(save.look,swing,air?clamp(1-Math.abs(fall)/420,.35,1):0))items.push({...p,x,y,z,r:face,s,me:true});
  for(let i=bursts.length;i--;){const q=bursts[i],t=clock-q.t;if(t>1.1){bursts.splice(i,1);continue;}if(t>0)for(let k=0;k<q.n;k++){const a=k/q.n*6.28+q.t,r=8+t*46;add('coin',q.x+Math.cos(a)*r,q.z+Math.sin(a)*r,{y:Math.max(6,44+110*t-165*t*t),r:clock*6+k,s:.62*(1-Math.max(0,t-.75)/.4),ghost:true});}}
  if(marker&&clock-marker.t<.9)add('ring',marker.x,marker.y,{y:3,s:8+18*(clock-marker.t),tint:[.95,.72,.25],ghost:true});
  if(inside){
    const {desk:to}=inside.room.spots;if(readHere(c)&&!inside.own&&c.s.at===inside.id)add('page',to[0],to[1],{y:58+bob(0),r:Math.sin(clock)*.5,s:.8});
    return {items,glows:inside.room.lamps.map(([x,y,z,w])=>[x,y,z,w])};
  }
  for(const [x,z] of save.loose)if(near([x,z],1600)){add('coin',x,z,{y:21+bob(x+z)*.7,r:clock*(calm?0:2.4)+x,s:1.7});add('ring',x,z,{y:3,s:13,tint:[1,.72,.16],ghost:true});}
  // Papers, stands and their work
  leafSpots.forEach((p,i)=>{if(!save.leaves.includes(i)&&near(p,1500))paper(...p,i);});
  if(c?.p.begun&&c.s.type==='gather')gatherSpots.forEach((p,i)=>{if(!c.p.placed.includes(i))paper(...p,i);});
  if(c?.p.begun&&c.s.type==='sort'){
    const light=c.s.layout==='lamps'?lit(c):0;
    spots(c.s).forEach(([x,z],i)=>{
      const done=c.p.placed.some(n=>c.s.items[n].stand===i),here=laidAt(c,i).length;
      if(c.s.layout==='lamps'){add('lampPost',x,z);if(i<light){add('flame',x,z);shine(x,82,z,1.6);}else if(done)shine(x,82,z,.3);if(here)add('page',x,z,{y:116+bob(i)});return;}
      add(c.s.layout==='kings'?'banner':c.s.layout==='compass'||c.s.at==='seerah'?'milestone':'rest',x,z);
      if(c.s.layout||c.s.at==='seerah'){if(here||done)add('page',x,z,{y:(c.s.layout==='kings'?128:82)+bob(i),r:done?0:Math.sin(clock+i)*.4,s:.9});}
      else if(done)add('book',x,z);else if(here)add('page',x,z,{y:62+bob(i),r:Math.sin(clock+i)*.4,s:.9});
      if(done)shine(x,60,z,.6);
    });
  }
  if(c?.p.begun&&c.s.layout==='compass')add('milestone',places[c.s.at].x,places[c.s.at].y+350,{s:.8});
  // The sundial on the roof. Its rings mark the shadow at noon, then every half rod beyond it. The player counts them.
  const sun=c?.p.begun&&c.s.type==='sun';
  if(near([dialAt[0],dialAt[2]],3000)){
    const [x,y,z]=dialAt;add('dial',x,z,{y,s:.5});add('rod',x,z,{y,s:.5});
    if(sun)[0,.5,1,1.5,2].forEach((k,i)=>add('ring',x,z,{y:y+2.4,s:21*(shadowOf(12)+k),tint:i%2?[.2,.34,.56]:[.75,.28,.18],ghost:true}));
  }
  // A string of beads: one bead for each time a phrase is said, in the colour of its phrase.
  const strand=([x,z],mine)=>{
    const free=mine&&desk?.c.s.type==='count',told=mine&&desk?.c.s.type==='beads'?(desk.said||[]).flatMap(q=>Array(q.n).fill(beadInk[q.phrase%beadInk.length])):[],n=free||!told.length?33:Math.max(33,told.length),turn=free?desk.turn=(desk.turn||0)+(desk.n-(desk.turn||0))*.16:0;
    add('beadStand',x,z);for(let i=0;i<n;i++){const a=((i+.5+turn)/n)*Math.PI*2*(n>33?.985:.96)+.1,rx=42,ry=60;add('bead',x+Math.sin(a)*rx,z+20,{y:92+Math.cos(a)*ry,s:n>50?.72:1.05,tint:told[i]||(told.length?[.93,.88,.78]:beadInk[0])});}
  };
  if(near(bench('dhikr'),2500)&&!(at3d(c)&&!['beads','count'].includes(c.s.type)&&c.s.at==='dhikr'))strand(bench('dhikr'),!desk?.c.walk);
  if(save.walk){const at=save.walk.spots[save.walk.k];if(near(at,2500)){strand(at,desk?.c.walk);shine(at[0],100,at[1]+10,1.4);}}
  if(c&&['pay','weigh','find'].includes(c.s.type)){
    const [x,z]=bench(c.s.at),a=tilt*.2,ends=[1,-1].map(s=>[x+s*86*Math.cos(a),LEVEL+s*86*Math.sin(a)]);
    add('scaleBase',x,z);add('scaleBeam',x,z,{part:part(0,LEVEL,0,0,0,a)});for(const [ex,ey] of ends)add('scalePan',ex,z,{y:ey-2});
    const load=(end,list)=>list.forEach(([s,t],i)=>{const k=i/Math.max(3,list.length)*6.28;add('weight',ends[end][0]+Math.cos(k)*(list.length>1?17:0),z+Math.sin(k)*(list.length>1?17:0),{y:ends[end][1]-77,s,tint:t});});
    const brass=[.86,.66,.28],iron=[.45,.47,.52];
    if(desk&&c.s.type==='find'&&c.p.find)[1,2].forEach((k,e)=>load(e,c.p.find.side.flatMap(v=>v===k?[[.9,brass]]:[])));
    if(desk&&c.s.type==='pay'){const on=k=>c.s.weights.flatMap((w,i)=>desk.side[i]===k?[[.6+w*.1,brass]]:[]);load(1,on(1));load(0,[[1.5,iron],...on(2)]);}
    if(desk&&c.s.type==='weigh'){load(0,[[1.3,brass]]);load(1,[[1.3,iron]]);}
  }
  // Gates that are still shut, and the one that has just opened.
  for(const m of game.missions)if(m.gate){
    const [x,z]=gateAt(m.at),t=gateOpened?.at===m.at?(folio.open&&clock-gateOpened.t<4?Math.min(1.6,clock-gateOpened.t):clock-gateOpened.t):0;
    if((isDone(m)&&!t)||t>6||!near([x,z],3000))continue;
    const y=-190*clamp((t-4)/2,0,1),a=1.9*clamp(t/1.6,0,1);add('gate',x,z,{y,s:.8});for(const s of [1,-1])add('leaf',x-s*43,z,{y,s:.8,part:part(0,0,0,0,s>0?-a:a+Math.PI)});
  }
  // What the player's dirhams have built
  const own=save.own;
  if(own.sabil){const [x,z]=built.sabil;add('sabil',x,z);shine(x,60,z+18,1);}
  if(own.library){const [x,z]=built.library;add('library',x,z);shine(x,50,z+58,1);}
  if(own.grove)grove.forEach(([x,z],i)=>add('blossom',x,z,{r:i,s:1.05,sway:1}));
  if(own.lights)for(const p of lampsOnRoads())if(near(p,1500)){add('roadLamp',...p);shine(p[0],70,p[1],1.3);}
  drawYard(items,glows);
  // The water wheel turns with the river, and two boats lie at their ropes.
  const t=calm?0:clock;items.push({mesh:'wheel',x:2168,y:34,z:1300,part:part(0,0,0,t*.35)});for(const [x,z,r] of [[2090,1900,1.5],[3650,2690,.1],[5760,2235,.1],[5790,2350,-.15],[6010,2000,.7],[5960,1300,.4],[6080,3200,-.6],[1010,3480,.5]])if(near([x,z],3200))items.push({mesh:'boat',x,y:-7+Math.sin(t*1.1+x)*1.2,z,s:1.15,r:r+Math.sin(t*.4+x)*.05});
  glows.sort((a,b)=>far([a[0],a[2]],me)-far([b[0],b[2]],me));
  return {items,glows};
}
function camera(dt){
  const ease=1-Math.exp(-dt*(calm?60:6)),sun=desk?.c.s.type==='sun',tall=innerHeight>innerWidth;
  const b=who();if(inside&&!view3)[eyeX,eyeY]=[b.x,b.y];eyeX+=(b.x-eyeX)*(1-Math.exp(-dt*9));eyeY+=(b.y-eyeY)*(1-Math.exp(-dt*9));
  let want={x:eyeX,y:34+level(eyeX,eyeY)+alt*.4,z:eyeY,yaw,pitch,dist:dist*(tall?1.35:1),lift:0};
  if(inside){
    // The whole room fits the window where it can. In a narrow window the view follows the traveller.
    const {w,d}=inside.room,k=innerWidth/innerHeight,far=clamp(Math.max((w+50)/(.575*k),(d+190)/.62),500,980)*inside.zoom,loose=clamp(1-.575*k*far/(w+70),0,.8);
    want={x:eyeX*Math.max(loose,1-inside.zoom),y:26,z:-8+(eyeY+8)*Math.max(.12,1-inside.zoom),yaw,pitch,dist:far,lift:0};
  }else
  if(sun){
    // Face the sunrise, look down on the dial at noon, then face the sunset.
    const t=clamp((desk.hour-12)/5.2,-1,1),low=Math.abs(t)**3;
    want={x:dialAt[0],y:dialAt[1]+6+30*low,z:dialAt[2],yaw:Math.sign(t)*Math.min(1,Math.abs(t)**1.6)*Math.PI/2,pitch:.95-.84*low,dist:(tall?500:325),lift:tall?.3:.4};
  }else if(desk){const [x,z]=benchOf(desk.c.s);want={x,y:72+height(x,z),z,yaw:0,pitch:.5,dist:tall?860:600,lift:tall?.36:.4};}
  if(yard){const x=LAND.x+LAND.cols*LAND.cell/2,z=LAND.y+LAND.rows*LAND.cell/2;want={x,y:0,z,yaw,pitch:Math.max(pitch,.62),dist:(tall?2300:1500)*yard.zoom,lift:tall?.3:.24};}
  if(!view3||(!desk&&!yard&&!view3.desk))view3={...want};
  else for(const k in want)view3[k]+=((k==='yaw'?Math.atan2(Math.sin(want.yaw-view3.yaw),Math.cos(want.yaw-view3.yaw)):want[k]-view3[k]))*ease;
  // Glide back to the traveller after leaving the balance or the dial.
  view3.desk=desk||yard?1:view3.desk&&Math.hypot(view3.x-want.x,view3.y-want.y,view3.z-want.z)+Math.abs(view3.dist-want.dist)>6?1:0;
  const v=view3,cp=Math.cos(v.pitch),x=v.x+Math.sin(v.yaw)*cp*v.dist,z=v.z+Math.cos(v.yaw)*cp*v.dist,y=v.y+Math.sin(v.pitch)*v.dist;
  // Rise over any hill that stands between the eye and the traveller.
  const out=!yard&&(!desk||desk.c.walk);let need=0;if(out)for(let t=.25;t<1.01;t+=.125)need=Math.max(need,(height(clamp(v.x+(x-v.x)*t,0,W),clamp(v.z+(z-v.z)*t,0,H))+26-v.y)/t+v.y-y);
  // Near the eye it also rises over roofs, so the view never goes inside a building.
  if(out&&!inside)for(const t of desk?[.3,.44,.58,.72,.86,1]:[.72,.86,1]){const px=v.x+(x-v.x)*t,pz=v.z+(z-v.z)*t,own=save.land.reduce((n,b)=>{const [mx,mz]=middleOf(b),r=30+30*Math.max(...sizeOf(b));return Math.abs(px-mx)<r&&Math.abs(pz-mz)<r?Math.max(n,scene.tops[b.k]+height(mx,mz)):n;},scene.roof(px,pz));if(own)need=Math.max(need,(own+42-v.y)/t+v.y-y);}
  rise+=((inside?0:need)-rise)*ease;
  return {focus:[v.x,v.y,v.z],eye:[x,y+rise,z],fov:.56,lift:v.lift,near:sun?170:0,dist:v.dist,ink:tint(inks[save.look.robe][1]).map(x=>x*.55+.4)};
}
// Each sign is drawn once and then only moved, so it does not shimmer as it comes nearer.
const signsDrawn=new Map();
function sign(text,fill,color){
  const k=text+fill;if(signsDrawn.has(k))return signsDrawn.get(k);if(signsDrawn.size>160)signsDrawn.clear();
  const c=document.createElement('canvas'),g=c.getContext('2d'),font='700 40px Naskh,serif';g.font=font;c.width=Math.ceil(g.measureText(text).width)+68;c.height=100;
  g.font=font;g.direction='rtl';g.textAlign='center';g.textBaseline='middle';g.shadowColor='#2c1c0c66';g.shadowBlur=9;g.shadowOffsetY=3;
  g.fillStyle=fill;g.beginPath();g.roundRect(10,12,c.width-20,72,14);g.fill();g.shadowColor='#0000';g.strokeStyle='#c8963e';g.lineWidth=2.2;g.beginPath();g.roundRect(14,16,c.width-28,64,11);g.stroke();
  g.fillStyle=color;g.fillText(text,c.width/2,50);signsDrawn.set(k,c);return c;
}
let figureAt=null; // where the traveller stands on the screen: a sign in front of them turns thin
function label(g,text,x,y,size=19,fill='#fdf6e4',color='#2c2418'){const c=sign(text,fill,color),k=size/40,w=c.width*k,h=c.height*k;g.globalAlpha=g===ctx&&figureAt&&Math.abs(x-figureAt.x)<w/2+12&&Math.abs(y-figureAt.y)<h/2+34?.22:1;g.drawImage(c,x-w/2,y-h/2,w,h);g.globalAlpha=1;}
function diamond(g,x,y,fill,s=11){
  g.fillStyle=fill;g.strokeStyle='#3b2d1e';g.lineWidth=1.5;g.beginPath();g.moveTo(x,y-s);g.lineTo(x+s*.8,y);g.lineTo(x,y+s);g.lineTo(x-s*.8,y);g.closePath();g.fill();g.stroke();
}
function arrow(to,color){
  const dx=to[0]-save.x,dy=to[1]-save.y,d=Math.hypot(dx,dy),y=height(save.x,save.y)+6;if(d<150)return;
  const a=scene.project(save.x+dx/d*44,y,save.y+dy/d*44),b=scene.project(save.x+dx/d*72,y,save.y+dy/d*72);if(!a||!b)return;
  ctx.save();ctx.translate((a.x+b.x)/2,(a.y+b.y)/2);ctx.rotate(Math.atan2(b.y-a.y,b.x-a.x));ctx.fillStyle=color;ctx.strokeStyle='#3b2d1e';ctx.lineWidth=1.6;
  ctx.beginPath();ctx.moveTo(17,0);ctx.lineTo(-10,-11);ctx.lineTo(-5,0);ctx.lineTo(-10,11);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
}
const tops={workshop:226,hadith:300,fiqh:276,spring:230,usul:200,quran:330,aqida:300,akhlaq:200,lugha:290,seerah:215,souq:120,dhikr:190};
function drawLabels(){
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,innerWidth,innerHeight);
  const c=current(),goal=target(),mini=innerWidth<700;
  figureAt=desk||yard||inside?null:scene.project(save.x,height(save.x,save.y)+alt+30,save.y);if(yard)return;
  if(inside){if(readHere(c)&&!inside.own&&c.s.at===inside.id){const [x,z]=inside.room.spots.desk,q=scene.project(x,86,z);if(q)diamond(ctx,q.x,q.y+(calm?0:Math.sin(clock*3)*4),'#e8b94a',13);}return;}
  if(desk){
    if(desk.c.s.type==='weigh'){const r=desk.c.s.rounds[desk.c.p.round||0],[x,z]=bench(desk.c.s.at);if(r)[r.a,r.b].forEach((t,i)=>{const s=i?-1:1,q=scene.project(x+s*86,34+s*17*tilt,z+34);if(q)label(ctx,t,q.x,q.y+(mini&&i?26:0),mini?12:16);});}
    return;
  }
  if(c?.p.begun&&c.s.type==='sort'){
    const row=spots(c.s);
    row.map((p,i)=>({p,i,q:scene.project(p[0],0,p[1])})).filter(o=>o.q&&(o.q.far<2600||c.s.layout==='kings')).sort((a,b)=>b.q.far-a.q.far).forEach(({p,i,q})=>{
      const y=height(...p),k=clamp(1250/q.far,.62,1.15),papers=[...c.p.placed.filter(n=>c.s.items[n].stand===i).map(n=>[n,'#dfeecb']),...laidAt(c,i).map(n=>[n,'#fff6d8'])];
      const s=scene.project(p[0],y-4,p[1]+16);if(s)label(ctx,c.s.stands[i],s.x,s.y+12,(row.length>5&&!c.s.ordered?16:18)*k);
      const h=scene.project(p[0],y+(c.s.layout==='kings'||c.s.layout==='lamps'?140:100),p[1]);
      if(h&&papers.length)papers.forEach(([n,fill],j)=>{const t=c.s.items[n].text;label(ctx,t.length>(mini?22:34)?t.slice(0,mini?20:32)+'…':t,h.x,h.y-j*27*k-(c.s.ordered&&i%2?30*k:0),14*k,fill);});
    });
  }
  if(c?.p.begun&&c.s.layout==='compass'){const q=scene.project(places[c.s.at].x,70,places[c.s.at].y+350);if(q)label(ctx,'مكة',q.x,q.y,17,'#35568f','#fffaf0');}
  for(const [id,p] of Object.entries(places)){
    const aim=goal&&c&&!save.walk&&goal[0]===p.x&&c.s.at===id;if(!save.visited.includes(id)&&!aim)continue;
    const q=scene.project(p.x,tops[id]+16,p.y-STEP-60);if(!q||q.far>5200||q.x<-80||q.x>innerWidth+80)continue;
    const k=clamp(1500/q.far,.6,1),y=q.far<1500?Math.max(q.y,mini?176:96):q.y,open=game.missions.some(m=>m.at===id&&!isDone(m)&&!locked(m)&&m.id!==save.active);
    label(ctx,game.places[id].name,q.x,y,20*k);
    if(aim)diamond(ctx,q.x,y-36*k+(calm?0:Math.sin(clock*3)*4),'#e8b94a',15*k);else if(open)diamond(ctx,q.x,y-32*k,'#35568f',11*k);
  }
  // Guest houses show their name from close by.
  for(const {p,guest} of doors)if(guest&&far(p,[save.x,save.y])<520){const q=scene.project(p[0],92+height(...p),p[1]);if(q)label(ctx,'دار ضيافة',q.x,q.y,15*clamp(1100/q.far,.6,1),'#dfeecb');}
  if(save.walk){const q=scene.project(goal[0],190+height(...goal),goal[1]);if(q&&q.far<5200)diamond(ctx,q.x,Math.max(q.y,96)+(calm?0:Math.sin(clock*3)*4),'#e8b94a',14*clamp(1500/q.far,.6,1));}
  if(goal)arrow(goal,'#e8b94a');
  if(save.own.compass&&nearestLeaf())arrow(nearestLeaf(),'#4a9f9c');
}
const paper=document.createElement('canvas');let mapDrawn=-1e3;
function drawMap(){
  const g=$('map').getContext('2d'),w=g.canvas.width,h=g.canvas.height,k=w/W,large=$('map').classList.contains('large'),goal=inside?null:target(),leaf=save.own.compass&&nearestLeaf();
  if(maskNew){
    maskNew=false;paper.width=w;paper.height=h;const p=paper.getContext('2d');p.drawImage(small,0,0,w,h);p.globalCompositeOperation='destination-in';p.drawImage(mask,0,0,w,h);
    p.globalCompositeOperation='destination-over';p.globalAlpha=.16;p.drawImage(small,0,0,w,h);p.globalAlpha=1;p.fillStyle='#f8efd8';p.fillRect(0,0,w,h);
  }
  g.drawImage(paper,0,0);
  for(const [id,p] of Object.entries(places))if(large&&save.visited.includes(id))label(g,game.places[id].name,p.x*k,p.y*k+16,19);
  if(large)label(g,'أرضك',(LAND.x+LAND.cols*LAND.cell/2)*k,(LAND.y+LAND.rows*LAND.cell/2)*k,19,'#dfeecb');if(large)for(const id of save.visited)if(regions[id])label(g,regions[id].name,regions[id].x*k,regions[id].y*k,16,'#f0e0b8');
  const c=current();if(c?.p.begun&&c.s.layout==='kings')spots(c.s).forEach((p,i)=>large?label(g,c.s.stands[i],p[0]*k,p[1]*k,19,'#e4ecf7'):diamond(g,p[0]*k,p[1]*k,'#35568f',24));
  if(leaf)diamond(g,leaf[0]*k,leaf[1]*k,'#4a9f9c',large?12:26);
  if(goal)diamond(g,goal[0]*k,goal[1]*k-(large?22:0),'#e8b94a',large?14:30);
  // A wedge for the way the view faces.
  const x=save.x*k,y=save.y*k,a=-yaw-Math.PI/2,r=large?46:110;g.fillStyle='#35568f44';g.beginPath();g.moveTo(x,y);g.arc(x,y,r,a-.5,a+.5);g.closePath();g.fill();
  if(large&&known()[picked]){const {p}=known()[picked];g.strokeStyle='#a93f2c';g.lineWidth=4;g.beginPath();g.arc(p[0]*k,p[1]*k+4,30,0,7);g.stroke();}
  g.fillStyle=inks[save.look.robe][1];g.strokeStyle='#fffaf0';g.lineWidth=large?4:8;g.beginPath();g.arc(x,y,large?10:24,0,7);g.fill();g.stroke();
}
// Only touch the page when something changed, so screen readers and layout stay quiet.
const put=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text;};
const hide=(id,yes)=>{if($(id).hidden!==yes)$(id).hidden=yes;};
function hud(){
  const c=current(),goal=target(),near=folio.open?null:nearby();
  put('goal-title',save.walk?'جولة الأذكار':c?c.m.title:'تجوال حر');
  put('goal-text',save.walk?`المحطة ${ar(save.walk.k+1)} من ${ar(save.walk.spots.length)}`:inside?(readHere(c)&&!inside.own&&c.s.at===inside.id?'الورقة على الكرسي في صدر الدار':c?'اخرج من الدار لتتابع':'انظر حولك، ثم اخرج من الباب'):!c?'اختر مهمة من الدفتر أو من دور العلم.':c.p.begun?c.s.title+(size(c.s)>1?` · ${ar(progress(c))} من ${ar(size(c.s))}`:''):
    (d=>d<80?'أنت عند ':'اذهب إلى ')(far(goal,[save.x,save.y]))+game.places[c.s.at].name);
  put('coins',ar(save.coins));put('unit',dirhams(save.coins).split(' ')[1]);
  const holding=c?.p.begun&&c.s.type==='sort'&&!folio.open;hide('hand',!holding);
  if(holding){
    const q=queue(c),ready=canSeal(c),here=near?.stand===undefined?[]:laidAt(c,near.stand);
    put('hand-text',ready?'وُزّعت الأوراق. راجعها، ثم اختم.':c.s.items[q[0]]?.text??'');
    put('hand-count',ready&&q.length?`بقي في يدك: ${q.map(n=>c.s.items[n].text).join('، ')}`:`في يدك ${ar(q.length)} · وضعت ${ar(Object.keys(laid(c)).length)} · خُتم ${ar(c.p.placed.length)}`);
    put('hand-here',here.length?'هنا: '+here.map(n=>c.s.items[n].text).join('، '):'');hide('hand-here',!here.length);
    hide('swap',ready||q.length<2);hide('seal',!ready);hide('hand-lens',!save.own.lens);put('hand-lens',`العدسة (${ar(save.own.lens||0)})`);
  }
  hide('hop',folio.open||Boolean(desk||yard));hide('act',!near?.run);if(near?.run)put('act',near.label);
}
let ahead=0;
function frame(now){
  const raw=(now-last)/1000||0,dt=Math.min(.05,raw);last=now;clock+=dt;scene.pace(Math.min(.2,raw));
  if(!folio.open&&!desk)steer(dt);
  if(!folio.open&&!desk&&!yard&&!opening){walk(dt);stand(dt);}else speed=0;
  // A day lasts twenty minutes, and the night passes faster. It stands still while a page is open.
  if(!calm&&!folio.open&&!desk)save.hour=(save.hour+dt/(save.hour>20||save.hour<5?20:60))%24;
  tilt+=((desk?.lean||0)-tilt)*(1-Math.exp(-dt*5));
  for(const b of blots){b.r+=dt*420;reveal(b.x,b.y,Math.min(700,b.r));}
  while(blots[0]?.r>700)blots.shift();
  if(yard&&toDraw.length)drawPicture(toDraw.shift());if(mirror)drawMirror(dt);
  // The room behind the nearest door is fetched ahead, so it opens at once.
  if(!inside&&now-ahead>600){ahead=now;const id=[...Object.entries(places).map(([id,p])=>[id,[p.x,p.y]]),...doors.filter(q=>q.guest).map(q=>['home',q.p])].find(([,p])=>far(p,[save.x,save.y])<420)?.[0];if(id)scene.room(id).catch(()=>{});}
  const cam=camera(dt),hour=desk?.c.s.type==='sun'?desk.hour:save.hour,near=desk?.c.s.type==='sun',b=who();
  scene.draw({...build(),cam,hour,time:calm?0:clock,lamp:near||[1,3].includes(save.look.hold)?[dialAt[0],-900,dialAt[2]]:[b.x+Math.sin(face)*13+Math.cos(face)*12,level(b.x,b.y)+alt+42,b.y+Math.cos(face)*13-Math.sin(face)*12],clear:!near,room:inside?.room,feet:[b.x,level(b.x,b.y)+alt,b.y]});
  drawLabels();hud();
  if(now-mapDrawn>160){mapDrawn=now;drawMap();}
  requestAnimationFrame(frame);
}
try{
  [game,books]=await Promise.all([load('journey'),load('collection'),document.fonts.load('700 20px Naskh')]);
  for(const m of game.missions)m.steps=join(m.steps);
  // Some steps were joined after the first version. What was finished stays finished.
  if(!save.v){for(const m of game.missions){const p=save.progress[m.id];if(p)save.progress[m.id]={step:movedStep(m.steps,p.step),begun:false,placed:[],earned:p.earned};}save.v=2;}
  save.own??={lens:1};
  // Progress made before there were dirhams is paid for.
  save.coins??=game.missions.reduce((n,m)=>n+m.steps.slice(0,save.progress[m.id]?.step||0).reduce((k,s)=>k+wage(s),0),0)+save.leaves.length*10;
  // The map grew, so an old position and the old trail no longer fit it. Places once visited stay revealed.
  if(save.v<3)Object.assign(save,{v:3,x:places.workshop.x,y:places.workshop.y+40,seen:[]});
  save.land=readLand(save.land);save.look=readLook(save.look,save.robe);save.loose=(Array.isArray(save.loose)?save.loose:[]).filter(p=>p?.every?.(Number.isFinite));if(!save.walk?.spots?.[save.walk.k])save.walk=null;
  if(!game.missions.some(m=>m.id===save.active))save.active=null;
  // The greeting is read while the city is built behind it.
  $('draft').hidden=Boolean(game.reviewer);welcome();
  try{scene=await createView(view,innerWidth<700||matchMedia('(pointer:coarse)').matches);}catch(e){close();put('goal-title','هذا المتصفح لا يدعم الرسم ثلاثي الأبعاد.');put('goal-text','جرّب متصفحا أحدث، أو فعّل تسريع الرسوم في الإعدادات.');throw e;}
  view.addEventListener('webglcontextlost',()=>{store();location.reload();});
  setBuilt(pointsOf(save.land,scene.outlines));solids();if(blocked(save.x,save.y))[save.x,save.y]=openAt(save.x,save.y)||[places.workshop.x,places.workshop.y+40];
  resize();addEventListener('resize',resize);[eyeX,eyeY]=[save.x,save.y];
  small=paintWorld(1020/W);
  for(const cell of save.seen)reveal(cell%200*50+25,Math.floor(cell/200)*50+25,lamp());
  for(const id of save.visited)reveal((places[id]||regions[id]).x,(places[id]||regions[id]).y-60,700);
  explore();requestAnimationFrame(t=>{last=t;frame(t);});
}catch(error){if(scene||!game)put('goal-title','تعذّر فتح الرحلة. أعد تحميل الصفحة.');console.error(error);}
