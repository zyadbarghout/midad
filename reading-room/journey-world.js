// The map: where things stand, what blocks the way, and how the paper map is painted. The 3D view reads the same layout.
// Style follows Matrakçı Nasuh's city maps, which show places without human figures.
export const W=6400,H=4600,CELL=12.5;

// The doorstep of each place, and the size of the building above it.
export const places={
  workshop:{x:3180,y:1600,w:270,h:190}, hadith:{x:4380,y:980,w:420,h:260},
  fiqh:{x:4560,y:1800,w:440,h:220}, spring:{x:4180,y:2330,w:170,h:140},
  usul:{x:3560,y:780,w:440,h:180}, quran:{x:2860,y:860,w:300,h:250},
  aqida:{x:1200,y:900,w:220,h:220}, akhlaq:{x:1080,y:2300,w:210,h:180},
  lugha:{x:2900,y:2140,w:200,h:240}, seerah:{x:3980,y:3420,w:260,h:180},
  souq:{x:3700,y:1980,w:240,h:120}, dhikr:{x:5180,y:1420,w:300,h:150,deep:200}
};
export const STEP=30; // ground between a wall and its doorstep
// The player's own land, in squares: left, top, columns, rows and the size of a square. The road reaches its east side.
export const LAND={x:1060,y:1330,cols:14,rows:10,cell:60},landGate=[1950,1640];
export const roadY=x=>3900+40*Math.sin(x/300);
export const river=[[2380,-60],[2340,300],[2420,700],[2330,1100],[2130,1450],[2080,1800],[2200,2150],[2480,2450],[2900,2640],[3500,2700],[4200,2660],[4800,2740],[5400,2700],[5950,2740]];
export const BANK=62;
export const bridges=[[1994,1562,226,116],[2262,822,232,116],[3042,2545,116,232],[4442,2588,116,232]];
// The sea lies to the east, and a lake in the oasis.
export const coast=y=>5720+110*Math.sin(y/430)+60*Math.sin(y/190+1);
export const lakes=[[1000,3430,175],[560,1290,95]];
const caravan=[];
for(let x=5300;x>=480;x-=130)caravan.push([x,roadY(x)]);
export const roads=[
  [[3180,1640],[3370,1590],[3470,1470],[3800,1300],[4150,1120],[4380,1020]],
  [[3180,1640],[3450,1760],[3560,2010],[3700,2030],[4000,1980],[4300,1860],[4560,1840]],
  [[3180,1640],[3010,1610],[2980,1450],[3060,1200],[3250,1000],[3560,820]],
  [[3560,820],[3200,900],[2860,900]],
  [[2860,900],[2600,890],[2380,880],[2150,890],[1700,930],[1200,940]],
  [[3180,1640],[2800,1560],[2450,1600],[2106,1620],[1950,1640]],
  [[1950,1640],[1955,1950],[1700,2050],[1400,2060],[1235,2180],[1230,2310],[1080,2345]],
  [[1950,1640],[1955,1310],[1700,1130],[1450,1000],[1200,940]],
  [[1080,2340],[760,2280],[560,2050],[560,1600],[720,1200],[1200,940]],
  [[3180,1640],[3120,1880],[3070,2140],[2900,2185]],
  [[2900,2185],[3020,2360],[3100,2520],[3100,2800],[3260,3300],[3300,roadY(3300)]],
  [[4560,1840],[4320,2090],[4345,2300],[4180,2370],[4380,2470],[4500,2570],[4500,2850],[4260,3180],[4210,3420],[3980,3465]],
  [[4560,1840],[4850,1800],[5000,1560],[5180,1465]],
  [[4380,1020],[4720,1120],[4940,1330],[5000,1480],[5180,1465]],
  [[5180,1465],[5400,1700],[5470,2050],[5440,2320],[5100,2250],[4700,2130],[4320,2090]],
  [[3980,3460],[3980,3700],[3980,roadY(3980)]],
  [[1080,2340],[1090,2700],[1240,3100],[1270,3500],[1250,roadY(1250)]],
  [[5170,roadY(5170)],[5380,3700],[5480,3560]],
  caravan
];
// Hills: centre of the foot, width, height, pigment.
export const hills=[
  [330,480,520,260,'#d9a08f'],[800,360,460,220,'#b7a3c4'],[1250,300,420,190,'#d9bd7a'],[1760,360,420,200,'#a9bf9b'],[210,900,320,200,'#a9bf9b'],
  [3180,330,420,190,'#a9bf9b'],[3700,290,480,200,'#d9a08f'],[4200,330,460,210,'#b7a3c4'],[4860,400,520,240,'#d9bd7a'],[5330,330,380,180,'#a9bf9b'],
  [240,2700,340,210,'#d9a08f'],[250,3700,380,190,'#d9bd7a'],[560,4380,520,180,'#d9bd7a'],[1500,4420,560,170,'#d9a08f'],[2600,4440,520,170,'#d9bd7a'],[3700,4430,560,180,'#d9a08f'],[4800,4420,520,170,'#d9bd7a'],
  [2240,3180,360,150,'#d9bd7a'],[5060,3280,360,170,'#a9bf9b']
];
// Lands beyond the city. Reaching one for the first time pays a little.
export const regions={
  oasis:{name:'الواحة',x:1230,y:3420,r:330},camp:{name:'مضرب الخيام',x:2200,y:3640,r:300},harbour:{name:'الميناء',x:5480,y:2280,r:260},
  light:{name:'منارة الساحل',x:5480,y:3560,r:260},olives:{name:'كروم الزيتون',x:520,y:1760,r:300},hills:{name:'سفح التلال',x:900,y:600,r:300},dunes:{name:'الكثبان',x:3100,y:4180,r:330}
};
// What stands in those lands: shape, place, turn, scale, and the ground it takes up.
export const landmarks=[
  ['tent',2060,3560,.3,1,96,76],['tent',2230,3500,-.2,1.15,108,86],['tent',2390,3590,-.5,.95,92,72],['tent',1330,3280,.6,.9,88,70],['tent',800,3650,-.4,.95,92,72],['well',2240,3680,0,1,52,52],
  ['lighthouse',5590,3490,0,1,84,84],['pier',5700,2290,0,1,0,0],['tent',5330,2180,.2,.9,88,70],['well',1480,1190,0,1,52,52],['well',5180,2420,0,1,52,52],
  ['kiosk',980,640,0,1,96,96],['well',3420,3560,0,1,52,52]
];
export const leafSpots=[
  [5560,820],[2620,420],[420,1080],[1560,700],[4180,1520],[5480,1240],[3560,1560],[1880,2300],[420,2160],
  [860,3080],[2640,3040],[3700,3140],[4700,3150],[5560,3820],[4760,1420],
  [380,4080],[2980,1300],[3420,520],[4560,560],[2020,520],[5480,2120],[1800,1180],[2300,4220],[720,700],[740,3560]
];
export const gatherSpots=[[800,2170],[1370,2150],[830,2450],[1330,2360],[750,2330],[1440,2280]];

// Stands sit below the doorstep, first on the right. The seerah posts follow the caravan road.
export function stands(place,n){
  if(place==='seerah')return Array.from({length:n},(_,i)=>{const x=3760-i*215;return [x,Math.round(roadY(x))-14];});
  const {x,y}=places[place];
  // Many stands take two rows.
  if(n>7){const k=Math.ceil(n/2);return Array.from({length:n},(_,i)=>{const row=i<k?0:1,m=row?n-k:k;return [x+((m-1)/2-(i-row*k))*150,y+165+row*135];});}
  return Array.from({length:n},(_,i)=>[x+((n-1)/2-i)*(n>4?128:145),y+165]);
}

// Where the parts of a step stand. Most use the row above, a few use the world itself.
export const kings=[[2560,520],[5300,760],[640,2900],[330,1480],[5200,3560]];
export function spots(s){
  const n=s.stands?.length||0,{x,y}=places[s.at];
  if(s.layout==='lamps')return Array.from({length:n},(_,i)=>[2930-i*92,1500]);
  // Real bearings from Makkah, spread a little so the signs do not touch.
  if(s.layout==='compass')return [[-22,-240],[-150,-120],[150,-20],[5,150],[128,-150]].map(([a,b])=>[x+a,y+350+b]);
  if(s.layout==='kings')return kings;
  return stands(s.at,n);
}
// The balance stands here, and the gates before the door. The sundial is on the roof of the school of fiqh.
export const bench=at=>[places[at].x,places[at].y+(at==='dhikr'?300:185)];
export const gateAt=at=>[places[at].x,places[at].y+30];
export const dialAt=[places.fiqh.x,238,places.fiqh.y-STEP-140];

// How high the sun stands at an hour, in degrees. Below nought it has set.
// shortcut: one even day of twelve hours for every season, enough to teach the signs but never to pray by.
export const sunHeight=h=>h>=6&&h<=18?75*Math.sin(Math.PI*(h-6)/12):-40*Math.sin(Math.PI*((h>18?h-18:h+6)/12));
// The length of a shadow against the height of what casts it.
export const shadowOf=h=>1/Math.tan(sunHeight(h)*Math.PI/180);
// The hours a reader may stop the sun at for each sign in the sky.
export const signs={dawn:[4.18,4.65],zenith:[11.99,12.6],one:[15.76,16.16],two:[16.57,16.97],set:[17.99,18.4],red:[19.05,19.45],white:[19.68,20.2]};

// What a step pays. The figure doubles for the hands-on ones and for two steps in one, and work without a mistake adds ten.
export const wage=s=>s.was||!['read','sort','gather'].includes(s.type)?20:10;
// A reading marked «with» is played together with the one before it.
export const join=steps=>steps.reduce((out,s)=>{
  if(!s.with)return [...out,s];
  const a=out.pop();return [...out,{type:'pair',at:a.at,was:2,title:'ورقتان مختلطتان',pages:[a,s]}];
},[]);
// Where a player stood before some steps were joined. A step half done is played again.
export function movedStep(steps,old){let n=0;while(n<steps.length&&old>=(steps[n].was||1))old-=steps[n++].was||1;return n;}
// The one odd weight: every case still open is a weight and whether it is light (-1) or heavy (1).
// The balance keeps whichever answer leaves the most cases open, so a lucky guess never wins.
export const oddCases=s=>Array.from({length:s.count},(_,i)=>i).flatMap(i=>s.either?[[i,-1],[i,1]]:[[i,-1]]);
export function weighOdd(cases,side){
  const tip=([i,w])=>side[i]?(side[i]===1?w:-w):0,groups=[-1,1,0].map(t=>[t,cases.filter(c=>tip(c)===t)]);
  return groups.sort((a,b)=>b[1].length-a[1].length)[0];
}
export const oneOdd=cases=>new Set(cases.map(c=>c[0])).size===1;
// How many phrases differ between what was threaded and what the text says. The order is not asked for.
export const beadsOff=(say,said)=>say.filter(x=>!said.some(y=>y.phrase===x.phrase&&y.n===x.n)).length+said.filter(y=>!say.some(x=>x.phrase===y.phrase)).length;
export const goods=[
  {id:'lens',name:'عدسة',price:20,many:true,about:'تستعملها مرة واحدة. تستبعد جزءا خاطئا من النص، أو تترك لورقتك موضعين فقط، أو تكشف ورقة في غير موضعها.'},
  {id:'boots',name:'نعل السفر',price:80,about:'تمشي به أسرع.'},
  {id:'oil',name:'زيت المصباح',price:60,max:3,about:'يكشف المصباح مساحة أوسع من الخريطة. تشتريه ثلاث مرات.'},
  {id:'compass',name:'بوصلة الأوراق',price:120,about:'تدلك على أقرب ورقة متفرقة.'},
  {id:'sabil',name:'سبيل ماء',price:150,build:true,about:'يظهر قرب الورشة، ويشرب منه أهل المدينة.'},
  {id:'grove',name:'بستان مزهر',price:200,build:true,about:'أشجار مزهرة على الطريق من الورشة إلى السوق.'},
  {id:'lights',name:'قناديل الطريق',price:300,build:true,about:'تضيء طرق المدينة كلها في الليل.'},
  {id:'library',name:'دار الكتب',price:500,build:true,about:'دار صغيرة بقبة ذهبية، تُحفظ فيها النسخ التي أتممتها.'}
];
export const priceOf=(g,own)=>g.price*(g.max?(own||0)+1:1);

export function toLine(x,y,line){
  let best=1e9;
  for(let i=1;i<line.length;i++){
    const [ax,ay]=line[i-1],[bx,by]=line[i],dx=bx-ax,dy=by-ay;
    const t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy)));
    best=Math.min(best,Math.hypot(x-ax-t*dx,y-ay-t*dy));
  }
  return best;
}
// How far a spot lies from the water's edge. Below nought it is in the river, a lake or the sea.
export const shore=(x,y)=>Math.min(toLine(x,y,river)-BANK,(coast(y)-x)*.93,...lakes.map(([a,b,r])=>Math.hypot(x-a,(y-b)*1.25)-r*(1+.09*Math.sin(Math.atan2(y-b,x-a)*3+a))));
export const inside=(x,y,[rx,ry,w,h],m=0)=>x>rx-m&&x<rx+w+m&&y>ry-m&&y<ry+h+m;
export const ridges=hills.map(([x,y,w,h])=>[x-w*.44,y-h*.72,w*.88,h*.72]);
export const walls=[...Object.values(places).map(p=>[p.x-p.w/2,p.y-STEP-p.h,p.w,p.h]),...ridges,...landmarks.filter(l=>l[5]).map(([,x,y,,,w,h])=>[x-w/2,y-h/2,w,h])];
export function random(seed){return ()=>{seed=seed*16807%2147483647;return seed/2147483647;};}
// What the market builds in the city, and where.
export const built={sabil:[3500,1610],library:[2740,1440]};
export const grove=[[3530,1720],[3580,1660],[3640,1730],[3700,1670],[3760,1750],[3820,1690],[3640,1590],[3880,1770]].filter(p=>roads.every(l=>toLine(...p,l)>26));
// Places that must stay open: every leaf, flag, sign, lamp and stand, and what may be built later.
export const kept=[...leafSpots,...gatherSpots,...kings,...Object.values(built),...grove,...spots({at:'fiqh',layout:'compass'}),...spots({at:'workshop',layout:'lamps',stands:Array(6)}),...Object.keys(places).flatMap(p=>[7,9].flatMap(n=>stands(p,n))),...Object.values(regions).map(r=>[r.x,r.y])];
// The open ground before a place, wide and deep enough to see every stand.
const court=(p,x,y,m=0)=>Math.abs(x-p.x)<Math.max(y>p.y+60?400:290,p.w/2+40)+m&&y>p.y-STEP-m&&y<p.y+390+(p.deep||0)+m;
const own=[LAND.x,LAND.y,LAND.cols*LAND.cell,LAND.rows*LAND.cell];
// Whether a plot is clear of streets, water, forecourts and everything already standing.
function plot([x,y,w,h],street,gap){
  if(x<50||y<150||x+w>W-50||y+h>H-60||[...walls,...beds,...fields,own].some(([a,b,c,d])=>x<a+c+gap&&x+w>a-gap&&y<b+d+gap&&y+h>b-gap))return false;
  if(kept.some(([a,b])=>inside(a,b,[x,y,w,h],62)))return false;
  for(let i=0;i<=4;i++)for(let j=0;j<=4;j++){if(i%4&&j%4)continue;const a=x+w*i/4,b=y+h*j/4;if(shore(a,b)<34||roads.some(l=>toLine(a,b,l)<street))return false;}
  return true;
}
// The flower beds of the garden.
export const beds=[-1,1].flatMap(s=>[-190,20].map(dy=>[places.akhlaq.x+s*250-75,places.akhlaq.y+dy,150,120]));
// Fields of wheat, lavender and greens, in rows. Paths may cross their edges, so they are only drawn.
export const fields=[];
for(const [x,y,w,h,crop] of [[1500,2220,240,170,0],[1500,2430,240,150,1],[1780,2420,190,160,2],[1480,2640,260,150,2],[1780,2620,210,170,0],[3480,2380,220,150,0],[3230,2350,200,130,1],[4720,2380,230,160,1],[4980,2020,200,150,0],[4700,1980,190,110,2],[620,1840,0,0,0],[2560,1240,220,150,0],[2560,1050,200,130,2],[3560,1180,220,130,1],[5060,900,230,170,0],[5080,1090,200,110,1],[4180,2900,0,0,0],[3560,2860,240,170,0],[3560,3060,220,120,2],[1500,560,240,170,1],[1780,680,200,130,0]])if(w&&plot([x,y,w,h],34,16))fields.push([x,y,w,h,crop]);
// Long pools beside the forecourts.
export const pools=[[4702,1240,64,150],[3880,860,64,190],[4210,1500,64,150],[1390,640,64,150],[3060,1040,64,130],[5400,1420,64,170],[4870,1360,64,170],[2520,1980,64,170],[3180,2100,150,60],[4220,3500,64,150],[3660,3480,64,170],[3380,980,150,60]].filter(p=>{const ok=plot(p,34,40);if(ok)walls.push(p);return ok;});
// Plain homes fill the quarters around the great buildings. Each looks toward its street: 0 south, 1 east, 2 north, 3 west.
export const homeSizes=[[104,88],[122,82],[88,88],[96,108],[132,94]];
export const homes=[];
// Where the door of each kind of home is, left or right of its middle. A guest house stands open to whoever comes.
export const homeDoors=[-20,24,0,-18,30],isGuest=i=>i%3===0&&![15,24,36,48].includes(i);
export function doorOf({x,y,kind,s,turn}){const a=homeDoors[kind]*s,b=(homeSizes[kind][1]/2+26)*s;return [[x+a,y+b],[x+b,y-a],[x-a,y-b],[x-b,y+a]][turn];}
{
  const r=random(77),quarters=[[3180,1400,700],[3700,1700,560],[3560,1050,560],[4380,1350,560],[4560,2050,520],[4080,1900,480],[2860,1150,460],[2760,1800,480],[5180,1750,420],[3980,3300,440],[1500,1000,360],[1080,2000,420],[5250,2300,300],[3100,2350,340]];
  for(let i=0;i<30000&&homes.length<90;i++){
    const [cx,cy,d]=quarters[i%quarters.length],a=r()*7,k=Math.sqrt(r())*d*1.1,x=Math.round(cx+Math.cos(a)*k),y=Math.round(cy+Math.sin(a)*k),kind=Math.floor(r()*5),s=.88+r()*.26,tone=r();
    if(Object.values(places).some(p=>court(p,x,y,44))||walls.some(b=>inside(x,y,b,62)))continue;
    const near=(x,y)=>Math.min(...roads.map(l=>toLine(x,y,l))),d0=near(x,y);if(d0>330||d0<62)continue;
    const turn=[[0,30],[30,0],[0,-30],[-30,0]].map(([a,b],i)=>[near(x+a,y+b),i]).sort((a,b)=>a[0]-b[0])[0][1],size=homeSizes[kind].map(v=>v*s),[w,h]=turn%2?[size[1],size[0]]:size,box=[x-w/2,y-h/2,w,h];
    if(!plot(box,34,42))continue;
    homes.push({x,y,kind,s,turn,tone});walls.push(box);
  }
}

// Trees stand in groves with open ground between, and keep clear of roads, water, doorsteps, stands and leaves.
export const trees=[];
{
  const r=random(41),far=(a,b,d)=>Math.abs(a[0]-b[0])<d&&Math.hypot(a[0]-b[0],a[1]-b[1])<d,squares=new Map(),square=(x,y)=>Math.floor(x/100)+','+Math.floor(y/100);
  // Far enough apart to walk between any two.
  const plant=(x,y,kind,s,gap=kind==='cypress'?80:72)=>{
    if(x<40||x>W-40||y<110||y>H-40||walls.some(b=>inside(x,y,b,34))||beds.some(b=>inside(x,y,b,30))||fields.some(b=>inside(x,y,b,24))||inside(x,y,own,46)||Object.values(places).some(p=>court(p,x,y,-6)))return;
    for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)if((squares.get(square(x+i*100,y+j*100))||[]).some(t=>far(t,[x,y],gap)))return;
    if(kept.some(k=>far(k,[x,y],78))||shore(x,y)<26||roads.some(l=>toLine(x,y,l)<54))return;
    trees.push({x,y,kind,s});const k=square(x,y);squares.set(k,[...(squares.get(k)||[]),[x,y]]);
  };
  for(let j=0;j<7;j++)for(let i=0;i<4;i++){plant(330+i*82,1560+j*78,'olive',.95+r()*.2);plant(680+i*82,1500+j*78,'olive',.95+r()*.2);}
  for(const [x,y,n,spread] of [[1000,3430,46,300],[2200,3640,14,260],[3300,3980,10,260],[4600,3880,14,300],[3980,3640,10,420],[5400,3500,12,240],[1700,3700,8,260]])for(let i=0;i<n*5;i++){const a=r()*7,k=spread*(.35+.65*Math.sqrt(r()));if(i%5<4||r()<.4)plant(x+Math.cos(a)*k,y+Math.sin(a)*k,'palm',.85+r()*.4);}
  for(let g=0;g<420&&trees.length<760;g++){
    const cx=60+r()*(W-900),cy=140+r()*2900,k=r(),kind=k<.34?'cypress':k<.8?'round':'blossom',wide=90+r()*200;
    for(let i=0;i<13;i++){const a=r()*7,d=wide*Math.sqrt(r());plant(cx+Math.cos(a)*d,cy+Math.sin(a)*d,r()<.82?kind:'round',.82+r()*.42);}
  }
  trees.sort((a,b)=>a.y-b.y);
}
/* Where a body fits. journey-models.js marks every cell that holds something drawn, so what is seen and what stops a step are the same. */
export const BODY=18,FINE=8,LOW=12,HOP=34; // half the width of the traveller, the size of a cell, a step that is taken in passing, and one that is jumped
// How far each cell lies from the nearest marked one, in cells. Exact, by two sweeps of parabolas.
function spread(marked,w,h){
  const d=Float32Array.from(marked,v=>v?0:1e9),n=Math.max(w,h),f=new Float64Array(n),v=new Int32Array(n),z=new Float64Array(n+1);
  const sweep=(from,step,len)=>{
    for(let q=0;q<len;q++)f[q]=d[from+q*step];let k=0;v[0]=0;z[0]=-1e20;z[1]=1e20;
    for(let q=1;q<len;q++){let s;while((s=(f[q]+q*q-f[v[k]]-v[k]*v[k])/(2*(q-v[k])))<=z[k])k--;v[++k]=q;z[k]=s;z[k+1]=1e20;}
    k=0;for(let q=0;q<len;q++){while(z[k+1]<q)k++;d[from+q*step]=(q-v[k])**2+f[v[k]];}
  };
  for(let x=0;x<w;x++)sweep(x,w,h);for(let y=0;y<h;y++)sweep(y*w,1,w);
  return d.map(Math.sqrt);
}
// The way to the nearest edge from every cell, in units of the map: above nought in the open, below it inside something.
export function distances(marked,w,h,cell=FINE){const out=spread(marked,w,h),into=spread(marked.map(v=>v?0:1),w,h);return out.map((d,i)=>Math.min(500,(d?d-.5:.5-into[i])*cell));}
// A piece of ground: where it begins, its cells, how far each is from what stops a walk (clear) and what stops even a jump (tall), and how high it can be stood on (lift).
// The marks count 1 for what is stepped over by jumping and 2 for what is not.
export const fieldOf=(x,y,w,h,cell,marks,lift)=>({x,y,w,h,cell,clear:distances(marks.map(v=>v?1:0),w,h,cell),tall:distances(marks.map(v=>v>1?1:0),w,h,cell),lift});
const sample=({x,y,w,h,cell},grid,px,py)=>{
  const a=Math.max(0,Math.min(w-1.001,(px-x)/cell-.5)),b=Math.max(0,Math.min(h-1.001,(py-y)/cell-.5)),i=Math.floor(a),j=Math.floor(b),u=a-i,v=b-j,k=j*w+i;
  return (grid[k]*(1-u)+grid[k+1]*u)*(1-v)+(grid[k+w]*(1-u)+grid[k+w+1]*u)*v;
};
const over=(m,x,y)=>m&&x>m.x&&y>m.y&&x<m.x+m.w*m.cell&&y<m.y+m.h*m.cell;
const stand=(m,x,y)=>over(m,x,y)?m.lift[Math.floor((y-m.y)/m.cell)*m.w+Math.floor((x-m.x)/m.cell)]:0;
// Whoever is high enough passes over what is low, or stands on top of it.
const free=(m,x,y,up)=>{const d=sample(m,m.clear,x,y);return up>HOP-LOW||up>2&&d<=0&&stand(m,x,y)<=up+LOW?sample(m,m.tall,x,y):d;};
let town=null,mine=null,things=[];
export function useGround(field){town=field;outside.reset(field.open);}
// What the player has built: points of [x, y, height, whether it is too tall to jump on].
export function setBuilt(points){
  const m=64,x=LAND.x-m,y=LAND.y-m,w=Math.ceil((LAND.cols*LAND.cell+2*m)/FINE),h=Math.ceil((LAND.rows*LAND.cell+2*m)/FINE),marks=new Uint8Array(w*h),lift=new Float32Array(w*h);
  for(const [a,b,up,stop] of points){const k=Math.floor((b-y)/FINE)*w+Math.floor((a-x)/FINE);lift[k]=Math.max(lift[k],up);marks[k]=Math.max(marks[k],stop);}
  if(points.length)shutOff(marks,w,h,FINE,0); // a house is not hollow
  mine=points.length?fieldOf(x,y,w,h,FINE,marks,lift):null;outside.reset();
}
// What comes and goes, such as book-rests and gates, as circles of [x, y, radius].
export function setThings(list){things=list;outside.reset();}
export function clearance(x,y,up=0){
  let d=town?free(town,x,y,up):500;if(over(mine,x,y))d=Math.min(d,free(mine,x,y,up));
  for(const [a,b,r] of things)if(Math.abs(x-a)<r+60&&Math.abs(y-b)<r+60)d=Math.min(d,Math.hypot(x-a,y-b)-r);
  return d;
}
// How high the ground can be stood on here: a kerb, a paved square, the foot of a porch or a low wall.
export const liftAt=(x,y)=>Math.max(stand(town,x,y),stand(mine,x,y));
export const blocked=(x,y,clear=clearance,up=0)=>clear(x,y,up)<BODY-.6;
// Moves a body out of whatever it touches, along the shortest way. Null when it is stuck too deep.
export function settle(x,y,clear=clearance,up=0){
  for(let i=0;i<8;i++){
    const d=clear(x,y,up);if(d>=BODY-.5)return [x,y];
    const gx=clear(x+4,y,up)-clear(x-4,y,up),gy=clear(x,y+4,up)-clear(x,y-4,up),l=Math.hypot(gx,gy);if(l<.01)return null;
    x+=gx/l*(BODY-d);y+=gy/l*(BODY-d);
  }
  return blocked(x,y,clear,up)?null:[x,y];
}
// Walks a little way in short steps, so nothing thin is stepped over, and slides along what stands in the way.
export function slide(x,y,dx,dy,clear=clearance,up=0){
  const n=Math.max(1,Math.ceil(Math.hypot(dx,dy)/6));
  for(let i=0;i<n;i++){const to=settle(x+dx/n,y+dy/n,clear,up);if(!to)break;[x,y]=to;}
  return [x,y];
}
// Finds ways over a piece of ground, on a grid of its own. Only what can be reached from home is on it.
// Where most of the ground never changes, that part is given once (base), and only the squares that hold what comes and goes (changed) are looked at again.
export function paths(x0,y0,cols,rows,cell,clear,home,changed){
  let grid=null,base=null;const middle=n=>[x0+(n%cols+.5)*cell,y0+(Math.floor(n/cols)+.5)*cell],open=(c,r)=>c>=0&&r>=0&&c<cols&&r<rows&&grid[r*cols+c];
  const sides=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]],flood=(start,visit)=>{const queue=[start];for(let q=0;q<queue.length;q++){const n=queue[q],c=n%cols,r=Math.floor(n/cols);for(const [i,j] of sides)if(open(c+i,r+j)&&(!i||!j||open(c+i,r)&&open(c,r+j))&&visit((r+j)*cols+c+i,n))queue.push((r+j)*cols+c+i);}};
  const near=([x,y])=>{
    if(!grid&&base){
      grid=base.slice();
      for(const [ax,ay,bx,by] of changed())for(let r=Math.max(0,Math.floor((ay-y0)/cell));r<Math.min(rows,(by-y0)/cell);r++)for(let c=Math.max(0,Math.floor((ax-x0)/cell));c<Math.min(cols,(bx-x0)/cell);c++){const n=r*cols+c;if(grid[n]&&blocked(...middle(n),clear))grid[n]=0;}
    }
    if(!grid){grid=Uint8Array.from({length:cols*rows},(_,i)=>blocked(...middle(i),clear)?0:1);const from=near(home),seen=new Uint8Array(cols*rows);if(from>=0){seen[from]=1;flood(from,m=>!seen[m]&&(seen[m]=1));grid=seen;}}
    const c=Math.floor((x-x0)/cell),r=Math.floor((y-y0)/cell);
    for(let d=0;d<24;d++)for(let j=-d;j<=d;j++)for(let i=-d;i<=d;i++)
      if(Math.max(Math.abs(i),Math.abs(j))===d&&open(c+i,r+j))return (r+j)*cols+c+i;
    return -1;
  };
  return {
    reset(given){grid=null;base=given||base;},
    cells(){near(home);return grid;},
    // The nearest open ground, for a traveller who would otherwise stand in a wall.
    openAt:(x,y)=>{const n=near([x,y]);return n<0?null:middle(n);},
    // Breadth-first over the grid, as a list of points. Null when there is no way.
    route(from,to){
      const start=near(from),end=near(to);
      if(start<0||end<0)return null;
      const back=new Int32Array(cols*rows).fill(-1);back[start]=start;
      flood(start,(m,n)=>back[end]<0&&back[m]<0&&(back[m]=n,true));
      if(back[end]<0)return null;
      const path=[];for(let n=end;n!==start;n=back[n])path.push(middle(n));path.reverse();
      // Pull the way tight, so the walk runs straight wherever nothing stands between.
      const straight=([ax,ay],[bx,by])=>{const n=Math.ceil(Math.hypot(bx-ax,by-ay)/9);for(let i=1;i<=n;i++)if(blocked(ax+(bx-ax)*i/n,ay+(by-ay)*i/n,clear))return false;return true;};
      // The shortest way through its corners and every eighth point, where each turn counts as a hundred steps more.
      const bends=(p,i)=>i%8===7||i===path.length-1||!i||p[0]-path[i-1][0]!==path[i+1][0]-p[0]||p[1]-path[i-1][1]!==path[i+1][1]-p[1];
      const all=[from,...path.filter(bends)],cost=[0],prev=[0];
      for(let j=1;j<all.length;j++){
        const reach=i=>cost[i]+Math.hypot(all[j][0]-all[i][0],all[j][1]-all[i][1])+100;
        cost[j]=reach(j-1);prev[j]=j-1;
        // shortcut: looks back forty points only, enough for this map and quick on the longest walks.
        for(let i=Math.max(0,j-40);i<j-1;i++)if(reach(i)<cost[j]&&straight(all[i],all[j])){cost[j]=reach(i);prev[j]=i;}
      }
      const out=[];for(let n=all.length-1;n>0;n=prev[n])out.unshift(all[n]);
      return out;
    }
  };
}
const square=[0,0,W/CELL,H/CELL,CELL],start=[places.workshop.x,places.workshop.y+40];
export const outside=paths(...square,clearance,start,()=>[...things.map(([x,y,r])=>[x-r-BODY,y-r-BODY,x+r+BODY,y+r+BODY]),...(mine?[[mine.x,mine.y,mine.x+mine.w*mine.cell,mine.y+mine.h*mine.cell]]:[])]),{openAt,route}=outside;
// The squares of the bare city that can be walked on. The worker that builds the city works them out.
export const openGround=field=>paths(...square,(x,y)=>free(field,x,y,0),start).cells();
// Whatever a walk from one point cannot reach counts as filled, so nobody is ever set down behind a wall.
export function shutOff(marks,w,h,cell,from){
  const clear=distances(marks,w,h,cell),seen=new Uint8Array(w*h),queue=[from];seen[from]=1;
  while(queue.length){const k=queue.pop();for(const n of [k+1,k-1,k+w,k-w])if(!seen[n]&&clear[n]>=BODY-1){seen[n]=1;queue.push(n);}}
  for(let k=0;k<seen.length;k++)if(!seen[k]&&clear[k]>=BODY-1)marks[k]=2;
}
// The ground of a room, from the shape that was baked in Blender. Its middle is at nought.
export function roomGround({w,d,spots},each,cell=5){
  const x=-w/2-20,y=-d/2-20,cols=Math.ceil((w+40)/cell),rows=Math.ceil((d+64)/cell),marks=new Uint8Array(cols*rows),lift=new Float32Array(cols*rows);
  each((a,b,up,stop)=>{const i=Math.floor((a-x)/cell),j=Math.floor((b-y)/cell),k=j*cols+i;if(i<0||j<0||i>=cols||j>=rows)return;lift[k]=Math.max(lift[k],up);marks[k]=Math.max(marks[k],stop);});
  for(let k=0;k<marks.length;k++){const i=k%cols;if(k<cols||!i||i===cols-1||k>=marks.length-cols)marks[k]=2;}
  shutOff(marks,cols,rows,cell,Math.floor((spots.door[1]-y)/cell)*cols+Math.floor((spots.door[0]-x)/cell));
  // Books lie on the low things in a room, so nothing in it is jumped upon.
  return fieldOf(x,y,cols,rows,cell,marks,lift);
}
export function roomWalk({field,spots}){
  const clear=(a,b)=>free(field,a,b,0);
  return {clear,liftAt:(a,b)=>stand(field,a,b),...paths(field.x,field.y,Math.floor(field.w/2),Math.floor(field.h/2),field.cell*2,clear,spots.door)};
}

/* Painting */
const INK='#3b2d1e',GOLD='#c8963e',CREAM='#f6ecd2',LAPIS='#35568f',TURQUOISE='#4a9f9c',MALACHITE='#5b9068',VERMILION='#bd4b36',ROSE='#dca594';
function shape(g,fill,path,line=1.6){
  g.beginPath();path();g.fillStyle=fill;g.fill();
  if(line){g.lineWidth=line;g.strokeStyle=INK;g.stroke();}
}
const box=(g,x,y,w,h,fill,line)=>shape(g,fill,()=>g.rect(x,y,w,h),line);
function arch(g,cx,base,w,h,fill,line){
  shape(g,fill,()=>{
    g.moveTo(cx-w/2,base);g.lineTo(cx-w/2,base-h*.55);
    g.quadraticCurveTo(cx-w/2,base-h*.86,cx,base-h);g.quadraticCurveTo(cx+w/2,base-h*.86,cx+w/2,base-h*.55);
    g.lineTo(cx+w/2,base);g.closePath();
  },line);
}
function dome(g,cx,base,r,fill){
  box(g,cx-r*.92,base-r*.24,r*1.84,r*.24,CREAM);
  const b=base-r*.24;
  shape(g,fill,()=>{g.moveTo(cx-r*.86,b);g.bezierCurveTo(cx-r*1.2,b-r*.72,cx-r*.42,b-r*1.08,cx,b-r*1.42);
    g.bezierCurveTo(cx+r*.42,b-r*1.08,cx+r*1.2,b-r*.72,cx+r*.86,b);g.closePath();});
  g.lineWidth=1;g.strokeStyle='#fff6';
  for(const k of [-.5,0,.5]){g.beginPath();g.moveTo(cx+k*r,b-2);g.quadraticCurveTo(cx+k*r*1.3,b-r*.7,cx,b-r*1.36);g.stroke();}
  shape(g,GOLD,()=>{g.moveTo(cx-3,b-r*1.4);g.lineTo(cx,b-r*1.4-20);g.lineTo(cx+3,b-r*1.4);g.closePath();},1);
  shape(g,GOLD,()=>g.arc(cx,b-r*1.4-8,4,0,7),1);
}
function wall(g,x,y,w,h,fill){
  box(g,x,y,w,h,fill);
  g.strokeStyle='#3b2d1e24';g.lineWidth=1;g.beginPath();
  for(let r=0,j=y+11;j<y+h-3;j+=11,r++){g.moveTo(x,j);g.lineTo(x+w,j);for(let i=x+(r%2?9:18);i<x+w;i+=18){g.moveTo(i,j-11);g.lineTo(i,j);}}
  g.stroke();
}
function battlement(g,x,y,w,fill){for(let i=x;i<x+w-4;i+=13)shape(g,fill,()=>{g.moveTo(i,y);g.lineTo(i,y-7);g.lineTo(i+5,y-12);g.lineTo(i+10,y-7);g.lineTo(i+10,y);},1.1);}
function tiles(g,x,y,w,h,fill){
  box(g,x,y,w,h,fill);
  g.fillStyle='#ffe7ab';
  const n=Math.floor(w/(h*1.1)),s=w/n;
  for(let i=0;i<n;i++){
    const cx=x+s*(i+.5),cy=y+h/2,r=h*.34;
    for(const a of [0,Math.PI/4]){g.save();g.translate(cx,cy);g.rotate(a);g.fillRect(-r*.7,-r*.7,r*1.4,r*1.4);g.restore();}
    g.save();g.fillStyle=fill;g.beginPath();g.arc(cx,cy,r*.42,0,7);g.fill();g.restore();
  }
}
function tower(g,cx,base,w,h,fill,cap){
  wall(g,cx-w/2,base-h,w,h,fill);tiles(g,cx-w/2-3,base-h-13,w+6,13,LAPIS);dome(g,cx,base-h-13,w*.56,cap);
}
const paint={
  workshop(g,x,b){
    wall(g,x-135,b-120,190,120,'#efdcae');battlement(g,x-135,b-120,190,'#efdcae');
    wall(g,x+55,b-150,80,150,ROSE);dome(g,x+95,b-150,32,VERMILION);
    arch(g,x-40,b,64,92,LAPIS);arch(g,x-40,b,46,76,'#4b3524');
    for(const i of [-104,20])arch(g,x+i,b-42,26,40,TURQUOISE);arch(g,x+95,b-60,30,46,TURQUOISE);
    g.strokeStyle=INK;g.lineWidth=1.4;g.beginPath();g.moveTo(x-128,b-24);g.quadraticCurveTo(x-100,b-14,x-76,b-26);g.stroke();
    for(const i of [-122,-104,-88])box(g,x+i,b-22,12,18,'#fffaf0',1);
    shape(g,VERMILION,()=>{g.moveTo(x-82,b-96);g.lineTo(x+2,b-96);g.lineTo(x+10,b-78);g.lineTo(x-90,b-78);g.closePath();});
    for(const [i,c] of [[70,LAPIS],[90,VERMILION],[110,MALACHITE]]){shape(g,c,()=>{g.moveTo(x+i-6,b);g.lineTo(x+i-8,b-12);g.lineTo(x+i+8,b-12);g.lineTo(x+i+6,b);},1.2);}
  },
  hadith(g,x,b){
    wall(g,x-210,b-120,420,120,'#eddcb2');battlement(g,x-210,b-120,420,'#eddcb2');
    tiles(g,x-210,b-116,420,17,LAPIS);
    wall(g,x-82,b-168,164,168,CREAM);dome(g,x,b-168,64,LAPIS);
    dome(g,x-150,b-128,30,TURQUOISE);dome(g,x+150,b-128,30,TURQUOISE);
    arch(g,x,b,92,132,LAPIS);arch(g,x,b,72,112,'#f3d487');arch(g,x,b,44,78,'#4b3524');
    for(const i of [-180,-128,128,180])arch(g,x+i,b-22,34,58,TURQUOISE);
  },
  fiqh(g,x,b){
    wall(g,x-220,b-130,440,130,'#e9cfa0');battlement(g,x-220,b-130,440,'#e9cfa0');
    wall(g,x-62,b-182,124,182,CREAM);tiles(g,x-62,b-182,124,20,MALACHITE);battlement(g,x-62,b-182,124,CREAM);
    arch(g,x,b,92,146,MALACHITE);arch(g,x,b,52,86,'#4b3524');
    dome(g,x-145,b-138,36,MALACHITE);dome(g,x+145,b-138,36,MALACHITE);
    for(const s of [-1,1])for(let i=0;i<3;i++){arch(g,x+s*(92+i*46),b-12,30,48,'#cfe0cd');arch(g,x+s*(92+i*46),b-78,22,32,LAPIS);}
  },
  spring(g,x,b){
    dome(g,x,b-78,54,TURQUOISE);
    for(const i of [-58,-20,20,58])box(g,x+i-5,b-80,10,64,CREAM);
    tiles(g,x-68,b-84,136,14,LAPIS);
    shape(g,CREAM,()=>g.ellipse(x,b-14,84,22,0,0,7));shape(g,'#7fbccb',()=>g.ellipse(x,b-15,72,16,0,0,7),1.1);
    g.strokeStyle='#e9fbff';g.lineWidth=2.4;for(const k of [-20,-7,7,20]){g.beginPath();g.moveTo(x,b-58);g.quadraticCurveTo(x+k,b-66,x+k*1.3,b-16);g.stroke();}
  },
  usul(g,x,b){
    box(g,x-220,b-12,440,12,'#d9c08b');
    wall(g,x-212,b-150,424,34,'#f0e0b8');tiles(g,x-212,b-150,424,20,VERMILION);battlement(g,x-212,b-150,424,'#f0e0b8');
    for(let i=0;i<5;i++)arch(g,x-168+i*84,b-12,70,102,i%2?'#e2b7a3':'#cfdcc4');
    for(let i=0;i<6;i++){const c=x-210+i*84;box(g,c-7,b-116,14,104,CREAM);box(g,c-11,b-122,22,9,GOLD,1);box(g,c-11,b-18,22,7,GOLD,1);}
  },
  quran(g,x,b){
    wall(g,x-110,b-140,220,140,CREAM);tiles(g,x-110,b-140,220,20,TURQUOISE);
    dome(g,x,b-140,68,TURQUOISE);
    tower(g,x-130,b,38,186,'#efd9aa',VERMILION);tower(g,x+130,b,38,186,'#efd9aa',VERMILION);
    arch(g,x,b,86,112,GOLD);arch(g,x,b,68,96,LAPIS);arch(g,x,b,42,68,'#4b3524');
    for(const i of [-78,78])arch(g,x+i,b-20,30,62,MALACHITE);
  },
  aqida(g,x,b){
    shape(g,'#ead4a4',()=>{g.moveTo(x-108,b);g.lineTo(x-98,b-116);g.lineTo(x+98,b-116);g.lineTo(x+108,b);g.closePath();});
    tiles(g,x-98,b-116,196,18,LAPIS);dome(g,x,b-116,80,GOLD);
    arch(g,x,b,58,86,LAPIS);arch(g,x,b,40,68,'#4b3524');
    for(const i of [-70,70]){arch(g,x+i,b-14,34,62,ROSE);arch(g,x+i,b-14,20,44,TURQUOISE);}
  },
  akhlaq(g,x,b){
    for(const i of [-88,88])box(g,x+i-7,b-96,14,96,'#a9563f');
    box(g,x-104,b-14,208,14,'#d9c08b');
    shape(g,MALACHITE,()=>{g.moveTo(x-112,b-94);g.lineTo(x-60,b-136);g.lineTo(x+60,b-136);g.lineTo(x+112,b-94);g.closePath();});
    dome(g,x,b-134,28,ROSE);
    arch(g,x-46,b-14,60,74,'#f3e3bb');arch(g,x+46,b-14,60,74,'#f3e3bb');
    for(const i of [-46,46])for(let k=0;k<3;k++)shape(g,[VERMILION,ROSE,GOLD][k],()=>g.arc(x+i-14+k*14,b-24,6,0,7),1);
  },
  lugha(g,x,b){
    wall(g,x-100,b-104,200,104,'#ecd6a5');battlement(g,x-100,b-104,200,'#ecd6a5');
    wall(g,x-52,b-190,104,190,CREAM);tiles(g,x-56,b-196,112,16,VERMILION);dome(g,x,b-196,40,LAPIS);
    arch(g,x,b,46,72,'#4b3524');
    shape(g,LAPIS,()=>g.arc(x,b-126,30,0,7));g.fillStyle='#ffe7ab';g.font='700 34px Naskh,serif';g.textAlign='center';g.textBaseline='middle';g.fillText('ض',x-1,b-132);
    for(const i of [-76,76])for(const j of [0,46])box(g,x+i-13,b-88+j,26,30,TURQUOISE,1.2);
  },
  dhikr(g,x,b){
    for(const s of [-1,1]){wall(g,x+s*100-50,b-78,100,78,CREAM);dome(g,x+s*100,b-78,22,CREAM);for(const k of [-24,24])arch(g,x+s*100+k,b,32,56,'#cfe0cd');}
    wall(g,x-50,b-112,100,112,'#f0e0b8');tiles(g,x-50,b-112,100,15,TURQUOISE);dome(g,x,b-112,46,TURQUOISE);arch(g,x,b,58,86,'#f3e3bb');
  },
  souq(g,x,b){
    wall(g,x-120,b-86,240,86,'#e8c994');battlement(g,x-120,b-86,240,'#e8c994');
    for(let i=0;i<4;i++){arch(g,x-88+i*58.7,b,46,58,'#6b4a2f');shape(g,[VERMILION,LAPIS,GOLD,MALACHITE][i],()=>{const c=x-88+i*58.7;g.moveTo(c-28,b-62);g.lineTo(c+28,b-62);g.lineTo(c+32,b-46);g.lineTo(c-32,b-46);g.closePath();});}
  },
  seerah(g,x,b){
    for(const s of [-1,1]){wall(g,x+s*92-36,b-146,72,146,'#dfb981');battlement(g,x+s*92-36,b-146,72,'#dfb981');arch(g,x+s*92,b-66,26,44,VERMILION);}
    wall(g,x-58,b-172,116,60,'#e8c994');battlement(g,x-58,b-172,116,'#e8c994');tiles(g,x-58,b-150,116,16,TURQUOISE);
    shape(g,'#e6d2a2',()=>{g.rect(x-56,b-112,112,112);},0);arch(g,x,b,100,118,'#8a6440');arch(g,x,b,84,104,'#f0dfb6');
  }
};
function tree(g,{x,y,kind,s}){
  g.save();g.translate(x,y);g.scale(s,s);
  g.fillStyle='#3b2d1e1c';g.beginPath();g.ellipse(0,0,20,6,0,0,7);g.fill();
  if(kind==='palm'){
    g.strokeStyle='#8a6440';g.lineWidth=7;g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(5,-34,1,-64);g.stroke();
    for(let i=0;i<9;i++){const a=-Math.PI*(i/8);shape(g,i%2?'#5b8a55':'#74a264',()=>{g.moveTo(1,-64);g.quadraticCurveTo(1+Math.cos(a)*24,-80+Math.sin(a)*22,1+Math.cos(a)*42,-58+Math.sin(a)*26);g.quadraticCurveTo(1+Math.cos(a)*20,-66+Math.sin(a)*12,1,-64);},1);}
    for(const i of [-5,3])shape(g,VERMILION,()=>g.arc(i,-58,4,0,7),1);
  }else if(kind==='cypress'){
    box(g,-3,-12,6,12,'#8a6440',1);
    shape(g,'#3f7257',()=>{g.moveTo(0,-104);g.bezierCurveTo(20,-60,20,-22,0,-9);g.bezierCurveTo(-20,-22,-20,-60,0,-104);});
    g.strokeStyle='#a9cda066';g.lineWidth=1.4;for(const k of [-7,0,7]){g.beginPath();g.moveTo(k,-16);g.quadraticCurveTo(k*1.2,-50,0,-92);g.stroke();}
  }else{
    box(g,-4,-26,8,26,'#8a6440',1);
    const c=kind==='blossom'?'#e3b0a8':'#7fa968';
    for(const [i,j,r] of [[-15,-38,17],[15,-38,17],[0,-54,20],[0,-36,16]])shape(g,c,()=>g.arc(i,j,r,0,7),1.3);
    for(const [i,j,r] of [[-15,-38,15],[15,-38,15],[0,-54,18],[0,-36,16]])shape(g,c,()=>g.arc(i,j,r,0,7),0);
    for(const [i,j] of [[-17,-42],[-4,-60],[13,-46],[3,-38],[-8,-33],[18,-33],[8,-60]])shape(g,kind==='blossom'?'#fff6ee':VERMILION,()=>g.arc(i,j,2.8,0,7),.7);
  }
  g.restore();
}
function hill(g,[x,y,w,h,c]){
  for(const [dx,k,ww] of [[-.25,.72,.5],[.25,.8,.5],[0,1,.6]]){
    const cx=x+dx*w,top=y-h*k,l=cx-w*ww/2,r=cx+w*ww/2;
    const path=()=>{g.moveTo(l,y);g.bezierCurveTo(l+w*.02,y-h*k*.62,cx-w*.14,top+6,cx,top);g.bezierCurveTo(cx+w*.13,top+4,r-w*.02,y-h*k*.55,r,y);g.closePath();};
    shape(g,c,path);
    g.save();g.beginPath();path();g.clip();
    g.strokeStyle='#ffffff4d';g.lineWidth=7;for(let i=1;i<4;i++){g.beginPath();g.ellipse(cx,y+8,w*ww*.5*(1-i*.21),h*k*(1.02-i*.23),0,Math.PI,0);g.stroke();}
    g.restore();
  }
  for(let i=-2;i<3;i++){g.strokeStyle='#5b8a55';g.lineWidth=2;const cx=x+i*w*.17;g.beginPath();g.moveTo(cx-5,y-9);g.lineTo(cx,y);g.lineTo(cx,y-13);g.moveTo(cx,y);g.lineTo(cx+5,y-8);g.stroke();}
}
export function line(g,pts,color,width){
  g.beginPath();g.moveTo(...pts[0]);
  for(let i=1;i<pts.length-1;i++){const [a,b]=pts[i],[c,d]=pts[i+1];g.quadraticCurveTo(a,b,(a+c)/2,(b+d)/2);}
  g.lineTo(...pts.at(-1));g.strokeStyle=color;g.lineWidth=width;g.stroke();
}
// The garden's beds and channels.
function garden(g){
  for(const [x,y,w,h] of beds){
    box(g,x,y,w,h,'#a8c78c');box(g,x+9,y+9,w-18,h-18,'#c9dba9',1);
    for(let i=0;i<32;i++)shape(g,[VERMILION,GOLD,'#fff6ee',LAPIS][i%4],()=>g.arc(x+20+(i%8)*15.6,y+22+Math.floor(i/8)*25,3.6,0,7),.7);
  }
}
// The painted map in the corner.
export function paintWorld(scale){
  const canvas=document.createElement('canvas');canvas.width=W*scale;canvas.height=H*scale;
  const g=canvas.getContext('2d'),r=random(7);
  g.scale(scale,scale);g.lineCap=g.lineJoin='round';
  const ground=g.createLinearGradient(0,2700,0,3500);ground.addColorStop(0,'#d9dfb2');ground.addColorStop(1,'#efdcae');
  g.fillStyle=ground;g.fillRect(0,0,W,H);
  for(let i=0;i<260;i++){
    const x=r()*W,y=r()*H,s=120+r()*260,c=['#c3d3a0','#e9e2b4','#cfd9a8','#f0dcb0'][Math.floor(r()*4)];
    const wash=g.createRadialGradient(x,y,0,x,y,s);wash.addColorStop(0,c+'77');wash.addColorStop(.8,c+'44');wash.addColorStop(1,c+'00');
    g.fillStyle=wash;g.fillRect(x-s,y-s,s*2,s*2);
  }
  const edge=k=>{g.beginPath();g.moveTo(W+60,-60);for(let y=-60;y<=H+60;y+=40)g.lineTo(coast(y)+k,y);g.lineTo(W+60,H+60);g.closePath();},lake=(k,[x,y,r])=>{g.beginPath();g.ellipse(x,y,r+k,(r+k)/1.25,0,0,7);};
  for(const [k,c] of [[-14,'#efdcae'],[-3,INK],[0,'#8fc3d0'],[90,'#7fb6c8'],[260,'#6fa9bf']]){g.fillStyle=c;edge(k);g.fill();}
  for(const [x,y,w,h,k] of fields){box(g,x,y,w,h,['#e6cd84','#c3b4d6','#b5cf90'][k],2);g.strokeStyle='#3b2d1e2e';g.lineWidth=3;g.beginPath();for(let i=14;i<h;i+=16){g.moveTo(x,y+i);g.lineTo(x+w,y+i);}g.stroke();}
  shape(g,'#cfe0b0',()=>g.roundRect(LAND.x,LAND.y,LAND.cols*LAND.cell,LAND.rows*LAND.cell,20),3);
  for(const l of roads)line(g,l,'#b9975a55',46);
  for(const l of roads)line(g,l,'#f2e3bd',38);
  g.setLineDash([3,17]);for(const l of roads)line(g,l,'#b9975a88',2.5);g.setLineDash([]);
  line(g,river,'#3b2d1e',BANK*2+5);line(g,river,'#6fa9bf',BANK*2);line(g,river,'#8fc3d0',BANK*1.35);
  for(const l of lakes)for(const [k,c] of [[3,INK],[0,'#6fa9bf'],[-26,'#8fc3d0']]){g.fillStyle=c;lake(k,l);g.fill();}
  for(const [x,y,w,h] of bridges){
    const across=w>h;box(g,x,y,w,h,'#d8b27c');g.strokeStyle='#3b2d1e55';g.lineWidth=1.4;
    for(let i=12;i<(across?w:h);i+=13){g.beginPath();if(across){g.moveTo(x+i,y);g.lineTo(x+i,y+h);}else{g.moveTo(x,y+i);g.lineTo(x+w,y+i);}g.stroke();}
    if(across){box(g,x-4,y-8,w+8,10,'#a9563f');box(g,x-4,y+h-2,w+8,10,'#a9563f');}else{box(g,x-8,y-4,10,h+8,'#a9563f');box(g,x+w-2,y-4,10,h+8,'#a9563f');}
  }
  garden(g);for(const [x,y,w,h] of pools)box(g,x,y,w,h,'#8fc3d0');
  for(let i=0;i<4200;i++){
    const x=r()*W,y=r()*H;
    if(walls.some(b=>inside(x,y,b,6))||shore(x,y)<12||inside(x,y,own)||fields.some(b=>inside(x,y,b,8))||roads.some(l=>toLine(x,y,l)<26))continue;
    g.strokeStyle=y>3000?'#a9a25f':'#6d9a5c';g.lineWidth=1.5;g.beginPath();g.moveTo(x-4,y-6);g.lineTo(x,y);g.lineTo(x,y-9);g.moveTo(x,y);g.lineTo(x+4,y-6);g.stroke();
    if(r()<.42)shape(g,[VERMILION,GOLD,LAPIS,'#fff6ee',ROSE][Math.floor(r()*5)],()=>g.arc(x,y-10,2.6,0,7),.6);
  }
  const things=[...hills.map(h=>[h[1],()=>hill(g,h)]),...homes.map(({x,y,kind,s,turn,tone})=>{const [w,h]=turn%2?[homeSizes[kind][1]*s,homeSizes[kind][0]*s]:homeSizes[kind].map(v=>v*s);return [y+h/2,()=>{wall(g,x-w/2,y+h/2-62,w,62,tone<.5?'#f0e2c2':'#e3c698');arch(g,x,y+h/2,20,30,'#6b4a2f',1.1);if(kind%2)dome(g,x+w*.2,y+h/2-62,16,tone<.5?TURQUOISE:'#e9d3a8');}];}),...trees.map(t=>[t.y,()=>tree(g,t)]),
    ...Object.entries(places).map(([id,q])=>[q.y-STEP,()=>{g.fillStyle='#3b2d1e1c';g.save();g.translate(q.x,q.y-STEP);g.scale(1.55,1.55);g.beginPath();g.ellipse(0,0,q.w*.56,13,0,0,7);g.fill();paint[id](g,0,0);g.restore();}]),
    ...landmarks.filter(l=>l[0]!=='pier').map(([mesh,x,y])=>[y,()=>mesh==='tent'?shape(g,'#f0e0b8',()=>{g.moveTo(x-62,y+26);g.lineTo(x-14,y-54);g.lineTo(x+14,y-54);g.lineTo(x+62,y+26);g.closePath();},2.4):mesh==='lighthouse'?(wall(g,x-24,y-150,48,150,CREAM),dome(g,x,y-150,26,VERMILION)):(box(g,x-20,y-30,40,30,'#d9c08b'),dome(g,x,y-30,24,TURQUOISE))])];
  for(const [,draw] of things.sort((a,b)=>a[0]-b[0]))draw();
  return canvas;
}
