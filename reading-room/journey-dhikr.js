// The round of remembrance: which texts it draws on, where its stands of beads are put, and where its coins lie.
import {roads,places,LAND,inside,clearance,route,openAt} from './journey-world.js';

const far=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
// Every remembrance of the missions, each with the step that holds its phrases and counts.
export const allRounds=missions=>missions.flatMap(m=>m.steps.flatMap(s=>s.type==='beads'?s.rounds.map((r,k)=>({id:m.id+'.'+k,s,r})):[]));
// Open ground beside the roads, away from doors and from the player's land.
let spots;
export const halts=()=>spots??=roads.flat().reduce((out,[x,y])=>{
  const p=[[60,60],[-60,60],[60,-60],[-60,-60]].map(([a,b])=>[x+a,y+b]).find(p=>clearance(...p)>=62&&!Object.values(places).some(q=>far([q.x,q.y+90],p)<230)&&!inside(...p,[LAND.x,LAND.y,LAND.cols*LAND.cell,LAND.rows*LAND.cell],40)&&far(openAt(...p)||[0,0],p)<20);
  return p&&!out.some(q=>far(p,q)<420)?[...out,p]:out;
},[]);
// The next stand is a short walk from the last one, and never one of those already used.
export function nextHalt(from,used,random){
  const free=halts().filter(p=>!used.some(q=>far(p,q)<1)),near=free.filter(p=>far(p,from)>520&&far(p,from)<1500);
  return near.length?near[Math.floor(random()*near.length)]:free.sort((a,b)=>Math.abs(far(a,from)-900)-Math.abs(far(b,from)-900))[0];
}
// Coins along the way to the next stand.
export function trail(from,to,gap=150){
  const out=[];let left=110,last=from;
  for(const p of route(from,to)||[]){const d=far(last,p);for(;left<d;left+=gap)out.push([0,1].map(i=>Math.round(last[i]+(p[i]-last[i])*left/d)));left-=d;last=p;}
  return out.filter(p=>far(p,to)>90);
}
// Coins in a ring about a stand, where a walker can reach them.
export const scatter=([x,y],n)=>Array.from({length:n},(_,i)=>{const a=(i+.5)/n*Math.PI*2,p=[x+Math.cos(a)*78,y+Math.sin(a)*78];return (clearance(...p)>=16?p:openAt(...p)||p).map(Math.round);});
