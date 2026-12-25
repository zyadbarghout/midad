// The player's own land: what can be built, where it fits, and what the land is worth.
import {LAND} from './journey-world.js';

// w and d are squares. A thing opens once the land has reached its level.
export const catalogue=[
  {id:'home2',name:'بيت صغير',price:45,w:2,d:2,level:0},
  {id:'kiosk',name:'مجلس المراجعة',price:40,w:2,d:2,level:0,use:true,about:'تراجع فيه ما قرأت، وتكسب دراهم.'},
  {id:'paving',name:'ممشى',price:4,w:1,d:1,level:0},
  {id:'bedding',name:'حوض زهور',price:8,w:1,d:1,level:0},
  {id:'fence',name:'سور',price:8,w:1,d:1,level:0},
  {id:'cypress',name:'سرو',price:10,w:1,d:1,level:0},
  {id:'round',name:'شجرة ظليلة',price:12,w:1,d:1,level:0},
  {id:'palm',name:'نخلة',price:14,w:1,d:1,level:0},
  {id:'blossom',name:'شجرة لوز',price:14,w:1,d:1,level:0},
  {id:'seat',name:'مقعد',price:12,w:1,d:1,level:0},
  {id:'roadLamp',name:'قنديل',price:18,w:1,d:1,level:0},
  {id:'tent',name:'خيمة',price:30,w:2,d:2,level:1},
  {id:'well',name:'بئر',price:35,w:1,d:1,level:1},
  {id:'archway',name:'بوابة',price:40,w:2,d:1,level:1},
  {id:'home0',name:'بيت بقبة',price:75,w:2,d:2,level:1},
  {id:'home1',name:'بيت بمظلة',price:85,w:2,d:2,level:1,s:.92},
  {id:'home4',name:'بيت بعريشة',price:110,w:2,d:2,level:2,s:.86},
  {id:'fountain',name:'نافورة',price:120,w:2,d:2,level:2},
  {id:'tower',name:'برج',price:140,w:1,d:1,level:2},
  {id:'school',name:'مدرسة',price:280,w:4,d:3,level:3,use:true,about:'تراجع فيها أيضا، ويزيد أجر كل جواب درهمين.'},
  {id:'library',name:'دار كتب',price:300,w:2,d:2,level:3},
  {id:'spring',name:'قبة الماء',price:320,w:3,d:3,level:3},
  {id:'lighthouse',name:'منارة',price:380,w:2,d:2,level:4},
  {id:'aqida',name:'دار القبة',price:600,w:4,d:4,level:4}
];
export const levels=[['أرض خالية',0],['ضيعة',40],['قرية',200],['بلدة',600],['مدينة',1300]];
const kinds=new Map(catalogue.map(k=>[k.id,k]));
export const kindOf=b=>kinds.get(b.k);
export const sizeOf=b=>{const {w,d}=kindOf(b);return b.r%2?[d,w]:[w,d];};
export const worth=list=>list.reduce((n,b)=>n+kindOf(b).price,0);
export const levelOf=list=>levels.findLastIndex(([,from])=>worth(list)>=from);
export function fits(list,b){
  const [w,d]=sizeOf(b);if(b.x<0||b.y<0||b.x+w>LAND.cols||b.y+d>LAND.rows)return false;
  return list.every(o=>{const [ow,od]=sizeOf(o);return o.x>=b.x+w||o.x+ow<=b.x||o.y>=b.y+d||o.y+od<=b.y;});
}
// The square to put a thing on so that its middle lies nearest to a point of the world. It never leaves the land.
export function squareAt(px,py,b){
  const [w,d]=sizeOf(b),on=(p,from,n,max)=>Math.max(0,Math.min(max-n,Math.round((p-from)/LAND.cell-n/2)));
  return {...b,x:on(px,LAND.x,w,LAND.cols),y:on(py,LAND.y,d,LAND.rows)};
}
export const middleOf=b=>{const [w,d]=sizeOf(b);return [LAND.x+(b.x+w/2)*LAND.cell,LAND.y+(b.y+d/2)*LAND.cell];};
export const thingAt=(list,px,py)=>{const x=(px-LAND.x)/LAND.cell,y=(py-LAND.y)/LAND.cell;return list.findIndex(b=>{const [w,d]=sizeOf(b);return x>=b.x&&x<b.x+w&&y>=b.y&&y<b.y+d;});};
// The free square nearest to where a thing was wanted.
export function freeNear(list,b){
  let best=null,near=1e9;const [w,d]=sizeOf(b);
  for(let y=0;y<=LAND.rows-d;y++)for(let x=0;x<=LAND.cols-w;x++){const o={...b,x,y},far=Math.hypot(x-b.x,y-b.y);if(far<near&&fits(list,o)){best=o;near=far;}}
  return best;
}
// Where each thing meets a traveller, from the outline of its own shape: points of [x, y, how high it can be stood on, how it stops a step].
export const pointsOf=(list,outlines)=>list.flatMap(b=>{const [x,y]=middleOf(b),[c,s]=[[1,0],[0,1],[-1,0],[0,-1]][b.r];return outlines[b.k].map(([a,d,...more])=>[x+c*a+s*d,y-s*a+c*d,...more]);});
// A saved land may come from an older version, so whatever is unknown or does not fit is left out.
export const readLand=saved=>(Array.isArray(saved)?saved:[]).reduce((list,b)=>{const o=b&&{k:b.k,x:b.x,y:b.y,r:b.r};return o&&kinds.has(o.k)&&[o.x,o.y,o.r].every(Number.isInteger)&&fits(list,o)?[...list,o]:list;},[]);
