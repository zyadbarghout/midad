// Does everyone stand on the ground, clear of walls and of each other? Looks at every land and at the opening of every mission.
//   node tests/gharib-stand.mjs [land…]
import {open} from './gharib-browser.mjs';
async function look(){
  const {chapters,sides}=await import('./chapters.js'),w=G.world,bad=new Set(),all=[...chapters.flatMap(c=>c.missions),...sides].filter(m=>m.land===w.def.id);
  const check=tag=>{const L=[...G.npcs.values(),...G.beasts],at=n=>` at ${n.x.toFixed(1)},${n.z.toFixed(1)} in ${tag}`;L.forEach((n,i)=>{
    if(w.about(n.x,n.z).some(c=>c.y0<n.y+1.3&&c.y1>n.y+.45&&w.over(c,n.x,n.z,.12)))bad.add(n.id+' stands in something solid'+at(n));
    const off=n.y-w.floor(n.x,n.z,n.y);if(Math.abs(off)>.12)bad.add(`${n.id} is ${off.toFixed(2)} m off the ground`+at(n));
    for(const o of L.slice(i+1))if(Math.hypot(n.x-o.x,n.z-o.z)<.6&&Math.abs(n.y-o.y)<1)bad.add(`${n.id} and ${o.id} share one place`+at(n));});};
  for(const m of [{id:'the land itself'},...all]){G.story.settle(w.def.id);m.set?.(G.story.stage);for(let i=0;i<12;i++)G.api.tick(.033);check(m.id);}
  return {count:all.length+1,bad:[...bad]};}
let bad=0;const jobs=process.argv.slice(2).length?process.argv.slice(2):['oasis','desert','harbour','mountain','city','valley'];
const work=async()=>{while(jobs.length){const land=jobs.shift(),b=await open({w:320,h:180});try{await b.go();const r=await b.run(`G.story.run=()=>{};$('#title').classList.add('gone');G.started=true;G.shot=null;G.hold=true;Object.assign(G.save,G.api.fresh(),{name:'نور',main:[9,0,0],opened:['oasis','desert','harbour','mountain','city','valley']});await G.api.enter('${land}');return (${look})();`);
  bad+=r.bad.length;console.log(r.bad.length?'FAIL':'ok  ',`${land}: ${r.count} scenes`);for(const s of r.bad)console.log('     '+s);}catch(e){bad++;console.log('FAIL',land,e.message);}await b.close();}};
await Promise.all([work(),work(),work()]);process.exitCode=bad?1:0;
