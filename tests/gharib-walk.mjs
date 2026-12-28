// Can every place the story sends the player be reached on foot? Run the story bot first: it writes the places down.
//   node tests/gharib-play.mjs && node tests/gharib-walk.mjs [land…]
import {readdirSync,readFileSync} from 'node:fs';
import {open} from './gharib-browser.mjs';
const dir=new URL('../artifacts/gharib/',import.meta.url),all=readdirSync(dir).filter(f=>/^spots-.*\.json$/.test(f)).flatMap(f=>JSON.parse(readFileSync(new URL(f,dir),'utf8')).map(s=>({...s,story:f.slice(6,-5)})));
if(!all.length)throw Error('no places written down: run tests/gharib-play.mjs first');

// Runs inside the page: spreads out from the arrival point in half-metre steps, by the rules of moveHero in play.js.
async function flood(list){
  const {leaves}=await import('./chapters.js'),w=G.world,h=G.hero,L=w.size/2-9,S=.5,D=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
  const wet=(x,z,y)=>(w.pools||[]).some(q=>Math.abs(x-(q.x||0))<q.w/2&&Math.abs(z-(q.z||0))<q.d/2&&w.land(x,z)<q.level-.95&&y<q.level+.5);
  const stuck=(x,z,y)=>{const p={x,z,y};w.push(p,.5,1.65,.5);return Math.hypot(p.x-x,p.z-z)>.2;};
  const spread=(starts,jump)=>{const seen=new Set(),q=[],add=(i,j,y)=>{const k=(i+2048)*4096*64+(j+2048)*64+Math.max(0,Math.min(63,Math.round(y)+6));if(!seen.has(k)){seen.add(k);q.push(i,j,y);}};
    for(const [x,z,y] of starts)add(Math.round(x/S),Math.round(z/S),y);
    for(let n=0;n<q.length&&n<9e6;n+=3){const i=q[n],j=q[n+1],y=q[n+2],high=y>w.land(i*S,j*S)+.6;for(const r of jump&&high?[1,4,7,10]:[1])for(const [a,b] of D){const x=(i+a*r)*S,z=(j+b*r)*S;if(Math.abs(x)>L||Math.abs(z)>L)continue;const Y=w.floor(x,z,y,r>1?.8:jump?1.45:.55),g=w.land(x,z);if(wet(x,z,Y))continue;if(Y<g+.2&&Y>y&&(Y-y)/(S*Math.hypot(a,b))>(jump?1.6:.95))continue;if(stuck(x,z,Y))continue;add(i+a*r,j+b*r,Y);}}
    const near=new Map();for(let n=0;n<q.length;n+=3){const k=Math.floor(q[n]*S/4)+','+Math.floor(q[n+1]*S/4);(near.get(k)||near.set(k,[]).get(k)).push(n);}
    return s=>{const I=Math.floor(s.x/4),J=Math.floor(s.z/4);for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)for(const n of near.get((I+a)+','+(J+b))||[])if(Math.hypot(q[n]*S-s.x,q[n+1]*S-s.z)<2.1&&Math.abs(q[n+2]-s.y)<1.7)return true;return false;};};
  // Rooms such as the ship's lower deck exist only during their scene, so the bot wrote their walls and floor down.
  const room=list.find(s=>s.room&&s.kind==='act')||list.find(s=>s.room);for(const c of room?.room||[])w.firm(c);
  const start=[h.x,h.z,w.floor(h.x,h.z,h.y+.3)],puts=list.filter(s=>s.kind==='put').map(s=>[s.x,s.z,s.y]),want=[...list.filter(s=>s.kind!=='put'),...leaves[w.def.id].map(l=>({x:l[0],z:l[1],y:l[2]??w.land(l[0],l[1]),text:'hidden page',leaf:true}))];
  const walk=spread([start],false),from=spread([start,...puts],false),jump=spread([start,...puts],true),out=[];
  for(const s of want){if(walk(s))continue;const how=from(s)?'only from where the scene puts you':jump(s)?'needs a jump':'OUT OF REACH';out.push(`${how}: ${s.story||''} «${s.text}» at ${[s.x,s.y,s.z].map(v=>v.toFixed(1))}`);}
  return {count:want.length,out};}

let bad=0;const lands=process.argv.slice(2).length?process.argv.slice(2):['oasis','desert','harbour','mountain','city','valley','valley:wet'];
const one=async land=>{const b=await open({w:320,h:180});try{await b.go();const r=await b.run(`G.story.run=()=>{};$('#title').classList.add('gone');G.started=true;G.shot=null;G.hold=true;G.save.flags={flow:${land.endsWith(':wet')?1:0}};await G.story.travel('${land.split(':')[0]}');return (${flood})(${JSON.stringify(all.filter(s=>s.land===land.split(':')[0]))})`);const lost=r.out.filter(t=>t.startsWith('OUT'));bad+=lost.length;console.log(`${lost.length?'FAIL':'ok  '} ${land}: ${r.count} places, ${lost.length} out of reach`);for(const t of r.out)console.log('     '+t);}catch(e){bad++;console.log('FAIL '+land+' '+e.message);}await b.close();};
const jobs=[...lands],work=async()=>{while(jobs.length)await one(jobs.shift());};await Promise.all([work(),work(),work()]);process.exitCode=bad?1:0;
