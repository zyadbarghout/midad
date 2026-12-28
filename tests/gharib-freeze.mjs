// Can the player ever get stuck? First the cases that once froze the game, then a careless player with real keys.
//   node tests/gharib-freeze.mjs [cases] [0 to 8]      a number is a chapter for the careless player
import {open,wait} from './gharib-browser.mjs';
const cases={
 'main line speaks during a chat':`const s=S();(async()=>{await s.pause(.25);await s.say('sinan','كلام الحكاية.');s.free();})();await G.story.chat(G.npcs.get('elder'));`,
 'land left while someone was walking':`const s=S();(async()=>{s.enter();await s.walk('sinan',[[6,6],[-6,6],[6,6]],1.5);await s.say('sinan','وصلت.');s.free();})();await sleep(400);await G.story.travel('desert');`,
 'map used in the middle of a chat':`G.story.chat(G.npcs.get('elder'));await sleep(500);await G.story.travel('oasis');`,
 'someone re-placed while walking':`const s=S();(async()=>{s.enter();const w=s.walk('sinan',[[6,6],[-6,6]],1.5);await sleep(200);s.npc('sinan',[3,6],0);await w;s.free();})();`,
 'the E that ends a chat does not begin it again':`window.solo=true;G.story.offers=[];G.story.refresh();const n=G.npcs.get('elder');G.hero.x=n.x+.9;G.hero.z=n.z;`,
 'an error inside a chat':`G.story.safely(()=>G.story.chat({...G.npcs.get('elder'),id:'nobody'}));await sleep(300);`,
 'a debate that ends one mission, then the next one speaks':`const s=S();(async()=>{s.talking=true;await s.say('sinan','آخر كلمة في المناظرة.');s.talking=false;s.free();s.end();const n=S();await n.say('sinan','أول كلمة بعدها.');window.after=true;n.free();})();for(let i=0;i<40&&!window.after;i++)await sleep(150);if(!window.after)console.error('the next talk never came');`,
 'a card on the screen, E only':`const s=S();(async()=>{await s.learn(Object.keys(G.story.texts).find(id=>!G.save.cards.includes(id)&&!id.startsWith('d-')));})();`};
const args=process.argv.slice(2),doCases=!args.length||args.includes('cases'),chapters=args.length?args.filter(a=>/^\d$/.test(a)):['0','1','2','3','4','5','6','7','8'];let bad=0;const say=(ok,...t)=>{if(!ok)bad++;console.log(ok?'ok  ':'FAIL',...t);};
const begin=(b,main,opened)=>b.run(`$("#title").classList.add("gone");const {chapters}=await import('./chapters.js');const land=chapters[${main[0]}]?.missions[0].land||'oasis';const L=[...chapters.slice(0,${main[0]}).flatMap(c=>c.missions.flatMap(m=>m.steps.map(String))).join().matchAll(/(learn|item)\\('([\\w-]+)'\\)/g)];Object.assign(G.save,G.api.fresh(),{main:${JSON.stringify(main)},land,opened:${JSON.stringify(opened)},coins:200,cards:[...new Set(L.filter(q=>q[1]==='learn').map(q=>q[2]))],items:[...new Set(L.filter(q=>q[1]==='item').map(q=>q[2]))]});G.started=true;G.shot=null;$('#hud').hidden=false;G.hero.f.holder.visible=true;await G.story.travel(land);`);
// The only question that counts at the end: does the hero walk when W is held?
const walks=async b=>{for(let i=0;i<4;i++){const a=await b.run('return [G.hero.x,G.hero.z]');const code=['KeyW','KeyS','KeyA','KeyD'][i];await b.key(code,450);const c=await b.run('return [G.hero.x,G.hero.z]');if(Math.hypot(a[0]-c[0],a[1]-c[1])>.5)return true;}return false;};
const errorsOf=b=>[...new Set(b.errors)].map(e=>e.slice(0,260)).join(' | ');

async function runCase([name,code]){const b=await open({w:640,h:360});try{await b.go();await begin(b,[9,0,0],['oasis','desert','harbour']);
  await b.run(`const Pen=G.story.stage.constructor;window.S=()=>G.story.main=new Pen(G.story,{id:'test'},false);window.sleep=ms=>new Promise(r=>setTimeout(r,ms));for(const [id,x] of [['sinan',2],['elder',-2]])if(!G.npcs.has(id))G.story.stage.npc(id,[x,8],0);(async()=>{${code}})();`);
  let talks=0,shown=false;const solo=await b.run('return !!window.solo');for(let i=0;i<26;i++){await b.key('KeyE',40);await wait(170);const on=await b.run(`return !$('#talk').hidden`);if(on&&!shown)talks++;shown=on;if(solo&&talks&&!on)break;}if(solo){await wait(900);const again=await b.run(`return !$('#talk').hidden||!!G.locked`);say(talks===1&&!again,name,`talks ${talks}, open again ${again}`);await b.close();return;}say(await walks(b),name);}catch(e){say(false,name,e.message.slice(0,200));}await b.close();}

async function careless(n){const b=await open({w:640,h:360,patience:12000}),lands=['oasis','desert','harbour','mountain','city','valley'];let seed=+n*977+13;const rnd=()=>(seed=seed*48271%2147483647)/2147483647,pick=a=>a[rnd()*a.length|0];
  try{await b.go();await begin(b,[+n,0,0],lands);await b.run('G.slow=2');const end=Date.now()+42000;let was='',since=Date.now(),worst=0,where='',steps=new Set();
    while(Date.now()<end){const r=rnd();
      if(r<.5)await b.key('KeyE',30);else if(r<.6)await b.key(pick(['Space','Enter']),30);else if(r<.72)await b.key(pick(['KeyW','KeyA','KeyS','KeyD']),200);else if(r<.76)await b.key('Escape',30);else if(r<.79)await b.key(pick(['KeyJ','KeyM']),30);
      else if(r<.81)await b.run(`$('#tools [data-open=${pick(['book','map','menu'])}]').click()`);
      else if(r<.815)await b.run(`if($('#mapBox'))[...document.querySelectorAll('.lands button:not(:disabled)')][0]?.click();`);
      else if(r<.86)await b.run(`const c=$('#choices').children;if(c.length)c[${rnd()}*c.length|0].click();else if(!$('#duel').hidden)$$('#duelKeys button')[${rnd()}*4|0].click();else if(!$('#play').hidden){const q=$$('#play button');q[${rnd()}*q.length|0]?.click();}`);
      else if(r<.93)await b.run(`const g=G.goals[0];if(g&&!G.locked&&G.hero.mode==='walk'&&(g.x||g.z||g.npc))(await import('./play.js')).place(G.hero,(g.npc||g).x+.9,(g.npc||g).z+.9,0,(g.npc||g).y);`);
      else await b.run(`const q=G.acts.filter(a=>a.npc&&!a.off?.());const a=q[${rnd()}*q.length|0];if(a&&!G.locked&&G.hero.mode==='walk')(await import('./play.js')).place(G.hero,a.npc.x+.8,a.npc.z+.8,0,a.npc.y);`);
      const s=await b.run(`return JSON.stringify([$('#talk').hidden,$('#talkText').textContent,$('#sheet').hidden,$('#sheetBox').textContent.length,G.locked,G.hero.x.toFixed(1),G.hero.z.toFixed(1),G.save.main,$('#play').textContent.length,$('#claim p').textContent,G.save.land])`);
      steps.add(await b.run('return G.save.main.join()'));if(s!==was){was=s;since=Date.now();}if(Date.now()-since>worst){worst=Date.now()-since;where=s;}}
    // Close whatever is open, as a person would, and walk away.  A puzzle waits for its answer: that is not being stuck.
    await b.run('G.slow=1');let puzzle=false;for(let i=0;i<60;i++){const open=await b.run(`if(!$('#duel').hidden||!$('#play').hidden)return 'game';return G.locked||!$('#sheet').hidden?'talk':''`);if(!open)break;if(open==='game'){puzzle=true;break;}await b.key(await b.run(`return !$('#sheet').hidden&&!$('#sheet').dataset.lock?'Escape':'KeyE'`),40);await wait(200);}
    const free=puzzle||await b.run(`return G.hero.mode!=='walk'||G.still`)||await walks(b),errs=[...new Set(b.errors)].map(e=>e.slice(0,300));say(free&&!errs.length&&worst<9000,`careless player, chapter ${n}: ${steps.size} steps seen, longest wait ${(worst/1000).toFixed(1)} s${free?'':', STUCK '+await b.run('return JSON.stringify([G.locked,G.save.main,$("#talkText").textContent,$("#choices").innerText,$("#sheet").hidden,G.hero.mode,(await import("./ui.js")).waiting(),G.story.voice?.def.id,document.activeElement.textContent.slice(0,40)])')}`,errs.join(' | '),worst>9000?where:'');
  }catch(e){say(false,'chapter '+n,e.message.slice(0,300));}await b.close();}

const only=args.find(a=>/^case:/.test(a))?.slice(5);if(only)for(const k in cases)if(!k.includes(only))delete cases[k];
const jobs=[...(doCases||only?Object.entries(cases).map(c=>()=>runCase(c)):[]),...chapters.map(n=>()=>careless(n))],work=async()=>{while(jobs.length)await jobs.shift()();};
await Promise.all([work(),work(),work()]);process.exitCode=bad?1:0;
