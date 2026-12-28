// Plays the story in a hidden browser from the first word to the last, faster than a person can.
//   node tests/gharib-play.mjs [what…] [--girl] [--clumsy]
// "what" is a chapter number (0 to 8) or the id of a side story; nothing means all of them.
// --clumsy also picks wrong answers first. The words that were shown are kept in artifacts/gharib/words-*.txt.
import {writeFileSync} from 'node:fs';
import {open,wait} from './gharib-browser.mjs';

// Runs inside the page. It sees what a player sees, and presses what a player presses.
async function bot(opt){
  const G=window.gharib.G,keys=window.gharib.keys,ui=await import('./ui.js'),play=await import('./play.js'),lands=await import('./lands.js'),tale=await import('./tale-b.js'),sidesFile=await import('./sides.js'),tale2=await import('./tale-c.js'),more=await import('./sides-b.js'),games2=await import('./games2.js'),{chapters}=await import('./chapters.js');
  const $=q=>document.querySelector(q),$$=q=>[...document.querySelectorAll(q)],seen=[],said=new Set(),tried=new Map(),pressed=new WeakSet(),story=G.story;let last='',still=0,palm=0,lampAt=0,wrongOnce=new Set();
  const note=t=>{t=t.trim();if(t&&!said.has(t)){said.add(t);seen.push(t);}};const click=b=>b&&b.click();const eastern=t=>+t.replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  const h=G.hero,at=(x,z,y)=>{const Y=y===undefined?G.world.floor(x,z,G.world.land(x,z)+.8):y;h.x=x;h.z=z;h.y=Y;h.vx=h.vz=h.vy=0;h.on=true;if(h.mode==='ride'&&h.mount){h.mount.x=x;h.mount.z=z;}if(h.mode==='sail'){h.boat.x=x;h.boat.z=z;h.boat.v=0;}};
  const toward=(x,z,y,step)=>{const d=Math.hypot(x-h.x,z-h.z);if(d<=step)return at(x,z,y);h.a=Math.atan2(x-h.x,z-h.z);const X=h.x+(x-h.x)/d*step,Z=h.z+(z-h.z)/d*step,L=G.world.land(X,Z);at(X,Z,d<8?y:L<0?Math.max(G.world.floor(X,Z,h.y+.6),1.9):undefined);};
  // Where the story sends the player, for tests/gharib-walk.mjs to try on foot.
  const spots=window.__spots=new Map(),spot=(kind,x,y,z,t)=>{if(h.mode==='walk'||kind==='put'){const k=[G.save.land,kind,x.toFixed(1),z.toFixed(1)].join();if(!spots.has(k))spots.set(k,{land:G.save.land,kind,x,y,z,text:t,room:y>60?G.world.solids.filter(c=>c.y0>60||c.y1>60&&c.y0>40).map(({x,z,y0,y1,w,d,c,s,r})=>({x,z,y0,y1,w,d,c,s,r})):undefined});}};const P=Object.getPrototypeOf(story.stage),put=P.put;P.put=function(x,z,a,y){put.call(this,x,z,a,y);spot('put',h.x,h.y,h.z,this.def?.id+' '+this.step);};
  const press=a=>{const k=a.label+(a.npc?.id||a.x);tried.set(k,(tried.get(k)||0)+1);if(story.stage&&!a.npc)spot('act',a.x,a.y??h.y,a.z,typeof a.label==='function'?a.label():a.label);a.fn();};
  const D=[[.0,.52],[.02,.63],[.17,.66],[.2,.56],[.31,.6],[.41,.63],[.53,.56]];let star=0;const turns=new Map();window.__tables=[{title:'علامات نادر',answer:1},{title:'عمود الماء',answer:1}];let was2=null;
  const sky=(a,b)=>{const {T}=window.__gfx,V=T.Vector3,R=420,N=Math.PI,P=new V(Math.sin(N)*Math.cos(.55)*R,Math.sin(.55)*R,Math.cos(N)*Math.cos(.55)*R),up=new V(0,1,0),e=new V().crossVectors(P,up).normalize(),n=new V().crossVectors(e,P).normalize();return P.clone().addScaledVector(e,a*R).addScaledVector(n,b*R).normalize();};window.__gfx=await import('./gfx.js');
  function panel(){const p=$('#play');if(p.hidden)return false;const title=p.querySelector('b')?.textContent||'';note(p.innerText.replace(/\s+/g,' '));
    const chain=tale.chains.find(c=>c.title===title);if(chain&&p.querySelector('table')){const b=$$('#play .slot');click(opt.clumsy&&!wrongOnce.has(title)?(wrongOnce.add(title),b[(chain.answer+1+b.length)%b.length]):chain.answer<0?b.at(-1):b[chain.answer]);return true;}
    if(p.querySelector('.rings')){const want=['غريب','أو','عابر','سبيل'];const cols=$$('#play .rings>div');for(const [i,c] of cols.entries())if(c.querySelector('b').textContent!==want[i]){click(c.querySelectorAll('button')[1]);return true;}click($('#play .go'));return true;}
    if(p.querySelector('.pages')){const words=$$('#play .w'),page=sidesFile.pages.find(q=>q.text===$('#play .page p').textContent);for(const [i] of page.wrong)if(!words[i].classList.contains('fixed')){click(words[i]);return true;}return true;}
    const table=[...tale2.ledgers,...more.terms,...window.__tables].find(c=>c.title===title);if(table&&$('#play .chain')){const b=$$('#play .slot');click(opt.clumsy&&!wrongOnce.has(title)?(wrongOnce.add(title),b[(table.answer+1)%b.length]):b[table.answer]);return true;}
    const torn=tale2.maps.find(c=>c.title===title);if(torn&&p.querySelector('.pipes')){const l=turns.get(title)||(()=>{const r=window.__gfx.dice(torn.seed),l=torn.rows.flatMap(q=>[...q]).map(()=>3-Math.floor(r()*3));turns.set(title,l);return l;})();const i=l.findIndex((n,k)=>n>0&&!$$('#play .pipes button')[k].disabled);if(i>=0){l[i]--;click($$('#play .pipes button')[i]);}return true;}
    const half=more.tiles.find(c=>c.title===title);if(half&&p.querySelector('.mirror')){const want=half.rows.flatMap(r=>[...r].reverse().map(Number)),n=turns.get(title)||0;let k=n,i=0;while(i<want.length&&k>=want[i]){k-=want[i];i++;}if(i<want.length){turns.set(title,n+1);click($$('#play .mirror button')[i]);}return true;}
    const split=[...sidesFile.splits,...tale2.jars].find(c=>c.title===title);if(split&&p.querySelector('.slot')){const rows=$$('#play .slot');for(const [i,r] of rows.entries())if(eastern(r.querySelector('b').textContent)<split.parts[i][1]){click(r.querySelectorAll('button')[1]);return true;}click($('#play .go'));return true;}
    return false;}
  async function lantern(p){const t=story.texts,when=$('#play b')?.textContent,id=Object.keys(t).find(k=>k.startsWith('d-')&&t[k].when===when);if(!id||!p.acts.length)return;const a=p.acts[lampAt%p.acts.length];if(Math.hypot(a.x-h.x,a.z-h.z)>.6){at(a.x,a.z,a.y);return;}const say=$('#play p')?.textContent||'';if(say.includes(t[id].say)||opt.clumsy&&!wrongOnce.has(when)&&say.startsWith('على')){wrongOnce.add(when);a.fn();lampAt=0;}else if(say.startsWith('على'))lampAt++;}
  return async function step(){
    const p=story.sideNow||story.main;const sheet=!$('#sheet').hidden;
    if(sheet){note($('#sheetBox').innerText.replace(/\s+/g,' '));const deck=$$('#sheetBox .deck button');if(G.debate&&deck.length){const want=[].concat(G.debate.answer),names=want.map(k=>(story.texts[k]||(items[k])).name);let b=deck.find(b=>names.includes(b.querySelector('span').textContent));if(!b)throw Error('no answer in hand: '+want);if(opt.clumsy&&!wrongOnce.has(G.debate.t)){wrongOnce.add(G.debate.t);b=deck.find(q=>q!==b)||b;}click(b);return 'pick';}
      if(p?.def.id==='build'&&!deck.length&&$('#sheetBox .list .go')){click($('#sheetBox .list .go'));return 'build';}click($('#sheetBox .go')||$('#sheetBox .close'));return 'sheet';}
    if($$('#choices button').length){note($('#talkText').textContent);const b=$$('#choices button');b.forEach(q=>note('   ◦ '+q.querySelector('span').textContent));const k=b.map(q=>q.textContent).join();const n=tried.get(k)||0;tried.set(k,n+1);click(b[(n+(opt.clumsy?1:0))%b.length]);return 'choice';}
    if(!$('#talk').hidden){const t=$('#talkName').textContent+': '+$('#talkText').textContent;note(t);$('#talk').click();$('#talk').click();return t;}
    if(!$('#duel').hidden){const c=G.debate;note('   « '+$('#claim p').textContent+' »');if(!c)return 'duel?';const k=c.t;if(!pressed.has(c)){pressed.add(c);click($('#duel [data-d=press]'));}else click($(`#duel [data-d=${c.answer?'show':'next'}]`));return k;}
    if(panel())return 'panel';
    if(G.locked)return 'locked '+$('#veilText').textContent;
    if(!p)return 'idle '+(story.idle||'');const g=p.goal,acts=p.acts.filter(a=>!a.off?.()),name=p.def.id+p.step;note('→ '+$('#goalText').textContent.replace(/[٠-٩]+\/[٠-٩]+/,''));
    if(play.aim.on&&p.def.id==='stars'){const v=star<7?sky(...D[star]):sky(0,0);play.aim.yaw=Math.atan2(v.x,v.z);play.aim.pitch=Math.asin(v.y);if(star<7){if(++tried.n%4===0||!tried.n){tried.n=1;star++;}}else{window.gharib.press('act');}return 'star '+star;}
    if(play.aim.on&&p.def.id==='arrows'){const pull=h.f.pull||0;play.aim.yaw=Math.PI/2+.029;play.aim.pitch=-.006;keys.act=pull<.97&&!(p.wait>0);p.wait=keys.act?0:(p.wait||12)-1;return 'bow';}keys.act=false;
    if(p.def.id.startsWith('lamps-')){await lantern(p);return 'lamp';}
    if(h.mode==='slide'||h.glide)return 'slide';
    // The games of the second part tell what they are doing in G.mini.
    const m=G.mini;if(m?.pull!==undefined){if(Math.abs(m.pull-.5)<.13)window.gharib.press('act');return 'pull '+$('#play small')?.textContent;}
    if(m?.fish!==undefined){keys.act=m.me+m.mv*.25<m.fish;return 'fish '+$('#meter i').style.width;}
    if(m?.beacon){const b=m.beacon,way=[[8,142],[13,121],[13,108],[6,96],[8,84],[10,74]],k=way.findIndex(q=>q[1]<b.z-6),q=way[k<0?way.length-1:k],d=Math.hypot(q[0]-b.x,q[1]-b.z)||1,L=Math.min(d,24);m.look(b.x+(q[0]-b.x)/d*L,b.z+(q[1]-b.z)/d*L);return 'beacon '+b.z.toFixed(0);}
    if(m?.kite){play.aim.yaw=Math.atan2(m.kite.v.x,m.kite.v.z)-m.gust;play.aim.pitch=Math.asin(m.kite.v.y);return 'kite '+$('#play b')?.textContent;}
    if(p.def.id==='gates'&&p.step===1&&p.acts[0]?.g){const g=p.acts[0].g,l=lands.channel,z=h.z+3.1;if(g.z-h.z<3){at(g.x,g.z,g.y);p.acts[0].fn();return 'gate '+g.z;}let i=1;while(i<l.length-1&&l[i][1]<z)i++;const t=(z-l[i-1][1])/(l[i][1]-l[i-1][1]);at(l[i-1][0]+(l[i][0]-l[i-1][0])*t,z,l[i-1][2]+(l[i][2]-l[i-1][2])*t);return 'run '+z.toFixed(0);}
    if(p.def.id==='gates'&&p.step===1&&g?.text?.startsWith('إلى آخر')){const l=lands.channel.at(-1);at(l[0],l[1]-1,l[2]);return 'end '+(++tried.end||(tried.end=0));}
    if(p.def.id==='under'&&p.step===0&&g?.hidden&&h.y>60){const r=window.__cave||(window.__cave=[[1,1],[2,1],[2,3],[1,3],[1,5],[4,5],[4,7],[1,7],[1,9],[6,9],[6,5],[12,5],[12,7],[13,7],[13,9]].map(([i,j])=>[(i-7)*4,(j-5)*4]));const q=r[0];if(!q)return 'cave end';if(Math.hypot(q[0]-h.x,q[1]-h.z)<.6)r.shift();else{const d=Math.hypot(q[0]-h.x,q[1]-h.z),k=Math.min(1,2/d);at(h.x+(q[0]-h.x)*k,h.z+(q[1]-h.z)*k,90);}return 'cave '+q;}
    if(p.def.id==='beads'&&p.step===0&&g?.hidden){const l=[[-168,-14],[-136,-22],[-104,-33],[-74,-47],[-46,-64],[-20,-85],[5,-107],[27,-131]],n=eastern($('#goalText').textContent.match(/([٠-٩]+)\/[٠-٩]+$/)?.[1]||'0');toward(...l[n],undefined,4);return 'bead '+n;}
    if(p.def.id==='kittens'&&p.step===1&&p.acts.length>1||p.def.id==='kittens'&&p.acts[0]?.label==='احمل الهرّة'){const a=p.acts[0];at(a.x,a.z,a.y);a.fn();return 'kitten';}
    if(p.acts.length>1&&p.acts[0].p?.look){const l=p.acts.map(a=>a.p),q=opt.clumsy&&!wrongOnce.has('pour'+l.length)?(wrongOnce.add('pour'+l.length),l.at(-1)):l.reduce((a,b)=>a.rank<b.rank?a:b);p.acts.find(a=>a.p===q).fn();return 'pour '+l.length;}
    if(p.def.id==='riddles'&&p.acts.length>3){const want={'آكل':'fire','لي أ':'jar','أقف':'flag','أمشي':'camel'},t=g?.text||'',k=Object.keys(want).find(k=>t.includes(k));p.acts.find(a=>a.id===want[k]).fn();return 'riddle '+k;}
    keys.act=false;
    if(p.def.id==='channels'&&p.step===1&&acts[0]?.label==='أغلق الساقية'){const v=parseFloat($('#meter i').style.width);at(acts[0].x,acts[0].z);if(v>54||opt.clumsy&&!wrongOnce.has('ch')){wrongOnce.add('ch');acts[0].fn();}return 'water '+v;}
    if(p.def.id==='palms'&&p.step===1&&!acts.some(a=>a.npc)){const q=[[30,60],[33,68],[42,72],[51,70],[36,54],[46,74],[28,66],[40,56],[55,64],[24,60],[38,76],[50,58]][palm%12];at(q[0],q[1]);palm++;const a=p.acts[0];G.api.tick(.03);if(!a.off())a.fn();return 'palm '+palm;}
    const open=acts.filter(a=>!a.npc||G.npcs.has(a.npc.id)||a.npc.f).sort((a,b)=>(tried.get(a.label+(a.npc?.id||a.x))||0)-(tried.get(b.label+(b.npc?.id||b.x))||0));
    if(open.length&&!['race','chase'].includes(p.def.id)){const a=open[0],n=a.npc,x=n?n.x:a.x,z=n?n.z:a.z,y=n?n.y:a.y;if(h.mode==='sail')h.mode='walk';if(!n&&!isFinite(x))throw Error('bad place');at(x+(n?.7:.2),z+(n?.7:.2),y);if(typeof a.label==='function')note('['+a.label()+']');else note('['+a.label+']');press(a);return a.label;}
    const board=p.def.id==='build'&&p.step===0&&G.acts.find(a=>a.label==='اقرأ لوح العمارة');if(board){at(-6,1.4);board.fn();return 'board';}
    if(p.def.id==='roofs'&&p.step===1&&g?.text.startsWith('اصعد')){at(26,64,9);return 'roof';}
    if(g&&(g.x||g.z||g.npc)){const n=g.npc,x=n?n.x:g.x,z=n?n.z:g.z,slow=p.def.id==='goats'?.12:p.def.id==='race'||h.mode==='ride'?.9:p.def.id==='roofs'?9:2.2;opt.slow=slow;if(!n&&p.def.id!=='roofs')spot('go',x,g.y??G.world.land(x,z),z,g.text);toward(x,z,p.def.id==='roofs'?g.y:h.mode==='walk'?g.y:undefined,slow*(opt.ticks||6));return 'go '+x.toFixed(0)+','+z.toFixed(0);}
    return 'waiting '+(g?.text||'');};
}

async function run(what,{girl=false,clumsy=false}={}){
  const b=await open({w:480,h:270}),t0=Date.now(),out={what,errors:b.errors};
  try{await b.send('Page.addScriptToEvaluateOnNewDocument',{source:'{const s=window.setTimeout;window.setTimeout=(f,ms,...a)=>s(f,(ms||0)/12,...a);window.__soon=s;}'});
    await b.go();const side=isNaN(what);
    out.end=await b.run(`const {chapters,sides,items}=await import('./chapters.js');window.items=items;const step=await (${bot})({clumsy:${clumsy},ticks:5});
      const learned=n=>[...chapters.slice(0,n).flatMap(c=>c.missions.flatMap(m=>m.steps.map(String))).join().matchAll(/(learn|item)\\('([\\w-]+)'\\)/g)];const c=${side?'sides.find(m=>m.id==='+JSON.stringify(what)+')':+what};if(c===undefined)throw Error('no such story');
      const n=${side}?({oasis:1,desert:2,harbour:3,mountain:4,city:5,valley:9})[c.land]:c,L=learned(n),save={...G.api.fresh(),name:'نور',girl:${girl},main:[${side}?5:n,0,0],flags:n>8||${side}&&c.land==='valley'?{flow:1,done:true}:{},coins:${side}?0:n*60,opened:['oasis','desert','harbour','mountain','city','valley'],cards:[...new Set(L.filter(q=>q[1]==='learn').map(q=>q[2]))],items:[...new Set(L.filter(q=>q[1]==='item').map(q=>q[2]))]};
      if(${side})save.main=[chapters.length,0,0];if(n===5&&!${side})save.coins=600;save.helped=n>3?sides.slice(0,9).map(m=>m.id):[];Object.assign(G.save,save);save.land=${side}?c.land:chapters[n].missions[0].land;G.save.land=save.land;$('#title').classList.add('gone');G.started=true;G.shot=null;G.hero.f.holder.visible=true;G.api.dressHero();if(n===0&&!${side})G.save.at=null;
      await G.story.travel(save.land);const from=G.save.coins;if(${side})G.story.begin(c);let idle=0,was='',count=0,trace=[];const end=()=>${side}?G.save.side[c.id]==='done':G.save.main[0]>n||!chapters[G.save.main[0]];
      const t0=performance.now();while(!end()){const r=await step();for(let i=0;i<5;i++)G.api.tick(.04);if(r===was)idle++;else{idle=0;was=r;}if(++count%200===0||!trace.length||trace.at(-1)!==r)trace.push(r);if(idle>450||performance.now()-t0>(+"${process.env.MAX||75000}"))throw Error('stuck at '+(G.story.sideNow||G.story.main)?.def.id+' '+(G.story.sideNow||G.story.main)?.step+' — '+trace.slice(-8).join(' | ')+' — goal '+$('#goalText').textContent+' — hero '+[G.hero.x,G.hero.y,G.hero.z].map(v=>v.toFixed(1))+' '+G.hero.mode+' — '+JSON.stringify({locks:G.locks.size,veil:$('#veil').className,talk:!$('#talk').hidden,sheet:!$('#sheet').hidden,play:!$('#play').hidden,duel:!$('#duel').hidden,shout:$('#shout')?.textContent,claim:$('#claim').className,slow:G.slow,dead:(G.story.sideNow||G.story.main)?.dead}));await new Promise(r=>window.__soon(r,1));}
      window.__done=true;return {coins:G.save.coins-from,cards:G.save.cards.length,items:G.save.items.length,steps:count};`.replace('return async function step','window.__seen=seen;return async function step'));
  }catch(e){out.failed=e.message.split('\n')[0];try{await b.shot('stuck-'+what);}catch{}}
  try{out.words=await b.run('return window.__seen||[]');writeFileSync(new URL(`../artifacts/gharib/spots-${what}.json`,import.meta.url),JSON.stringify(await b.run('return [...(window.__spots||new Map()).values()]')));writeFileSync(new URL(`../artifacts/gharib/words-${what}${girl?'-girl':''}.txt`,import.meta.url),out.words.join('\n'));}catch{}
  out.seconds=Math.round((Date.now()-t0)/1000);await b.close();return out;}

const args=process.argv.slice(2),flags={girl:args.includes('--girl'),clumsy:args.includes('--clumsy')};let list=args.filter(a=>!a.startsWith('--'));
if(!list.length)list=['0','1','2','3','4','5','6','7','8','goats','palms','beam','lamps-oasis','lost','race','arrows','lamps-desert','rumour','debt','lamps-harbour','copy','snowboy','lamps-mountain','oil','shares','lamps-city','kittens','riddles','fishing','letters','terms','mosaic','kite','lamps-valley'];
let bad=0;const jobs=[...list];const work=async()=>{while(jobs.length){const w=jobs.shift(),r=await run(w,flags);const odd=(r.words||[]).filter(t=>/[{}|]|undefined|NaN|null/.test(t));const ok=!r.failed&&!r.errors.length&&!odd.length;if(!ok)bad++;console.log(`${ok?'ok  ':'FAIL'} ${w} ${r.seconds}s ${r.end?JSON.stringify(r.end):''}${r.failed?'\n     '+r.failed:''}${r.errors.length?'\n     '+[...new Set(r.errors)].slice(0,3).join('\n     '):''}${odd.length?'\n     odd words: '+odd.slice(0,4).join(' / '):''}`);}};
await Promise.all([work(),work(),work()]);await wait(100);process.exit(bad?1:0);
