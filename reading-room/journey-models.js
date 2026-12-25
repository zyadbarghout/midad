// The land, the buildings and everything that grows, built as triangles from code. journey-3d.js draws them.
// East is right, north is away from the viewer, and one unit is one unit of the map in journey-world.js.
import {W,H,STEP,LAND,landGate,places,hills,trees,bridges,roads,walls,ridges,pools,beds,fields,homes,homeSizes,landmarks,lakes,kings,leafSpots,kept,homeDoors,isGuest,shutOff,roomGround,coast,shore,inside,toLine,random,BODY,FINE,LOW,HOP,distances,fieldOf,openGround} from './journey-world.js';
import {catalogue} from './journey-land.js';

const TAU=Math.PI*2,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const rgb=h=>[parseInt(h.slice(1,3),16)/255,parseInt(h.slice(3,5),16)/255,parseInt(h.slice(5,7),16)/255];
const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t),unit=v=>{const l=Math.hypot(v[0],v[1],v[2])||1;return [v[0]/l,v[1]/l,v[2]/l];};

/* Materials. The number picks the surface that the shader paints. */
const [PLAIN,STONEWORK,PLASTER,TILES,GLAZE,METAL,TIMBER,LEAVES,FABRIC,LATTICE,BRIGHT,GROUND,WATER,ROCK]=Array(14).keys();
const paintOf=(hex,mat=PLAIN)=>({c:rgb(hex),mat});
const tone=(p,k)=>({...p,c:p.c.map(x=>clamp(x*k,0,1))}),blend=(a,b,t)=>({...a,c:mix(a.c,b.c,t)});
// One quiet family of colours: cream and sand walls, teal and terracotta roofs, sage plants.
const STONE=paintOf('#e2c8a0',STONEWORK),PALE=paintOf('#f1e2c6',STONEWORK),CLAY=paintOf('#cf9670',STONEWORK),LIME=paintOf('#fbf4e7',PLASTER),ROSE=paintOf('#ecc9b2',PLASTER),SAND=paintOf('#f2dfbd',PLASTER);
const COBALT=paintOf('#5a86b0',TILES),TURQ=paintOf('#5fb0a9',TILES),EMERALD=paintOf('#74aa8c',TILES),RUBY=paintOf('#cf8163',TILES);
const SKYDOME=paintOf('#57b3ac',GLAZE),BLUEDOME=paintOf('#5f8fbd',GLAZE),GREENDOME=paintOf('#76b096',GLAZE),REDDOME=paintOf('#d98f6b',GLAZE),WHITEDOME=paintOf('#fbf2e1',PLASTER);
const GOLD=paintOf('#dfae5c',METAL),WOOD=paintOf('#a87a55',TIMBER),DARK=paintOf('#6f5140',TIMBER),SCREEN=paintOf('#4f7580',LATTICE),INK=paintOf('#4b3a31');
const cloth=h=>paintOf(h,FABRIC),leaf=h=>paintOf(h,LEAVES),RED=cloth('#d27a5c'),BLUE=cloth('#6a93bd'),GREEN=cloth('#79ab88'),OCHRE=cloth('#e8c077'),CREAM=cloth('#fcf4e4');

// Move, then turn about each axis in the model's own space.
export function part(x=0,y=0,z=0,rx=0,ry=0,rz=0){
  const [a,b,c,d,e,f]=[Math.cos(rx),Math.sin(rx),Math.cos(ry),Math.sin(ry),Math.cos(rz),Math.sin(rz)];
  return new Float32Array([c*e+d*b*f,a*f,-d*e+c*b*f,0,-c*f+d*b*e,a*e,d*f+c*b*e,0,d*a,-b,c*a,0,x,y,z,1]);
}

/* The land */
const cell=(i,j)=>{let n=Math.imul(i,374761393)+Math.imul(j,668265263)|0;n=Math.imul(n^n>>>13,1274126177);return ((n^n>>>16)>>>0)/4294967295;};
const noise=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),v=g*g*(3-2*g),a=cell(i,j),b=cell(i+1,j),c=cell(i,j+1),d=cell(i+1,j+1);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;};
const fbm=(x,y)=>noise(x,y)*.56+noise(x*2.1+9.3,y*2.1+1.7)*.28+noise(x*4.3+3.1,y*4.3+5.9)*.16;
const roadGap=(x,z)=>{let d=1e9;for(const l of roads)d=Math.min(d,toLine(x,z,l));return d;};
const G=25,GX=W/G+1,GZ=H/G+1;let land=null;
const plotLand=[LAND.x,LAND.y,LAND.cols*LAND.cell,LAND.rows*LAND.cell];
// Level under streets, forecourts and homes, rolling between them, with real hills and a bed cut for the river.
function shapeLand(){
  land=new Float32Array(GX*GZ);const flat=[...homes.map(h=>[h.x,h.y,70]),...pools.map(([x,y,w,h])=>[x+w/2,y+h/2,Math.max(w,h)*.6]),...beds.map(([x,y,w,h])=>[x+w/2,y+h/2,95]),...[...kings,...leafSpots].map(([x,y])=>[x,y,24]),...landmarks.map(([,x,y])=>[x,y,60]),...fields.map(([x,y,w,h])=>[x+w/2,y+h/2,Math.max(w,h)*.6])];
  for(let j=0;j<GZ;j++)for(let i=0;i<GX;i++){
    const x=i*G,z=j*G,gap=roadGap(x,z),wet=shore(x,z),off=Math.hypot(Math.max(plotLand[0]-x,x-plotLand[0]-plotLand[2],0),Math.max(plotLand[1]-z,z-plotLand[1]-plotLand[3],0));let calm=smooth(34,190,gap)*smooth(6,190,wet)*smooth(0,130,Math.min(x,z,H-z))*smooth(20,200,off);
    if(calm>0)for(const p of Object.values(places))calm*=smooth(10,170,Math.hypot(Math.max(Math.abs(x-p.x)-Math.max(290,p.w/2+40),0),z<p.y?Math.max(p.y-60-p.h-z,0):Math.max(z-p.y-340,0)));
    if(calm>0)for(const [a,b,r] of flat)calm*=.12+.88*smooth(r,r+90,Math.hypot(x-a,z-b));
    let y=calm*(46*fbm(x/520,z/520)-6);
    for(const [hx,hy,w,h] of hills){const d=Math.hypot((x-hx)/(w*.6),(z-hy+h*.36)/(h*.66))*(.93+.16*noise(x/150,z/150));if(d<1)y=Math.max(y,h*.86*(1-smooth(0,1,d))*(.88+.24*noise(x/170+7,z/170))*smooth(26,120,gap));}
    land[j*GX+i]=y-40*smooth(12,-26,wet);
  }
}
export function height(x,z){
  for(const [bx,by,w,h] of bridges)if(inside(x,z,[bx,by,w,h],3)){const t=w>h?(x-bx)/w:(z-by)/h;return 4+15*Math.sin(clamp(t,0,1)*Math.PI);}
  if(!land)shapeLand();
  const a=clamp(x/G,0,GX-1.001),b=clamp(z/G,0,GZ-1.001),i=Math.floor(a),j=Math.floor(b),u=a-i,v=b-j,k=j*GX+i;
  return (land[k]*(1-u)+land[k+1]*u)*(1-v)+(land[k+GX]*(1-u)+land[k+GX+1]*u)*v;
}
// How green a spot is: meadows in the north, sand in the south and on the beach, and green again round the oasis.
const lushAt=(x,z)=>{if(beds.some(b=>inside(x,z,b)))return 1;const [a,b,r]=lakes[0],beach=smooth(20,170,(coast(z)-x)*.93);return clamp(.72+.5*(fbm(x/520+4,z/520)-.5)-1.05*smooth(2760,3260,z+160*(noise(x/420,z/420)-.5))+.95*smooth(r+230,r+40,Math.hypot(x-a,(z-b)*1.25)),0,1)*beach;};

/* Modelling. Triangles run counter-clockwise seen from outside. */
function model(build,size=0){
  const pos=[],look=[],along=[],given=new Map();let at={x:0,y:0,z:0,a:0,s:1,sin:0,cos:1};
  const m={dim:1,
    // Every point also knows how far along its own wall it lies, so courses and tiles run true. Round walls count it round the ring.
    tri(a,b,c,p){
      let us=p.us;if(!us){const x=(b[1]-a[1])*(c[2]-a[2])-(b[2]-a[2])*(c[1]-a[1]),z=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]),l=Math.hypot(x,z)||1;us=[a,b,c].map(v=>(v[0]*z-v[2]*x)/l);}
      along.push(...us);if(p.mid)[a,b,c].forEach((v,i)=>{const [x,y,z]=[v[0]-p.mid[0],(v[1]-p.mid[1])*1.2,v[2]-p.mid[2]];given.set(pos.length/3+i,[at.cos*x+at.sin*z,y,at.cos*z-at.sin*x]);});
      [a,b,c].forEach((v,i)=>{pos.push(at.x+at.s*(at.cos*v[0]+at.sin*v[2]),at.y+at.s*v[1],at.z+at.s*(at.cos*v[2]-at.sin*v[0]));look.push(p.each?p.c[i]:p.c[0],p.c[1],p.c[2],p.mat,m.dim*(p.ao??1));});
    },
    quad(a,b,c,d,p){m.tri(a,b,c,p);m.tri(a,c,d,p);},
    both(a,b,c,d,p){m.quad(a,b,c,d,p);m.quad(d,c,b,a,p);},
    move(x,y,z,a,s,draw){const old=at,t=at.a+a;at={x:at.x+at.s*(at.cos*x+at.sin*z),y:at.y+at.s*y,z:at.z+at.s*(at.cos*z-at.sin*x),a:t,s:at.s*s,sin:Math.sin(t),cos:Math.cos(t)};draw();at=old;},
    dark(k,draw){const old=m.dim;m.dim*=k;draw();m.dim=old;},
    box(x,y,z,w,h,d,p,taper=1,top=p){
      const a=x-w/2,b=x+w/2,c=z-d/2,e=z+d/2,t=(w-w*taper)/2,u=(d-d*taper)/2,q=[[a,y,e],[b,y,e],[b,y,c],[a,y,c],[a+t,y+h,e-u],[b-t,y+h,e-u],[b-t,y+h,c+u],[a+t,y+h,c+u]];
      m.quad(q[0],q[1],q[5],q[4],p);m.quad(q[1],q[2],q[6],q[5],p);m.quad(q[2],q[3],q[7],q[6],p);m.quad(q[3],q[0],q[4],q[7],p);m.quad(q[4],q[5],q[6],q[7],top);
    },
    // A profile of [radius, height] turned about the upright axis.
    lathe(x,y,z,profile,p,n=16,deep=1,lobes=0){
      const far=Math.max(...profile.map(q=>q[0])),u=i=>i/n*TAU*far,ring=(r,h,i)=>{const k=i%n,a=k/n*TAU,q=lobes&&k%2?r*(1-lobes):r;return [x+Math.cos(a)*q,y+h,z+Math.sin(a)*q*deep];};
      for(let j=1;j<profile.length;j++)for(let i=0;i<n;i++){
        const [r,h]=profile[j-1],[q,g]=profile[j],c=typeof p==='function'?p(j,i):p;
        const a=u(i),b=u(i+1);if(r>.05)m.tri(ring(r,h,i+1),ring(r,h,i),q>.05?ring(q,g,i):[x,y+g,z],{...c,us:[b,a,a]});if(q>.05)m.tri(r>.05?ring(r,h,i+1):[x,y+h,z],ring(q,g,i),ring(q,g,i+1),{...c,us:[b,a,b]});
      }
    },
    ball(x,y,z,r,p,n=10,flat=1){m.lathe(x,y,z,Array.from({length:7},(_,i)=>{const a=-Math.PI/2+Math.PI*i/6;return [i%6?Math.cos(a)*r:0,Math.sin(a)*r*flat];}),p,n);},
    // A round clump, darker beneath and lighter on top.
    clump(x,y,z,r,p,n=11,flat=.9){
      const v=(j,i)=>{const b=-Math.PI/2+Math.PI*j/6,a=i%n/n*TAU,k=r*(1+.05*Math.sin(a*3+x*.7+j)),c=j%6?Math.cos(b)*k:0;return [x+Math.cos(a)*c,y+Math.sin(b)*r*flat,z+Math.sin(a)*c];};
      for(let j=1;j<7;j++)for(let i=0;i<n;i++){const c={...tone(p,.74+.055*j),mid:[x,y,z]};if(j===1)m.tri(v(0,0),v(1,i),v(1,i+1),c);else if(j===6)m.tri(v(5,i+1),v(5,i),v(6,0),c);else m.quad(v(j-1,i+1),v(j-1,i),v(j,i),v(j,i+1),c);}
    },
    dome(x,y,z,r,p,ribs=.05){
      m.lathe(x,y,z,[[r*1.03,0],[r*1.03,r*.12],[r*.98,r*.15],[r*.98,r*.27],[r*1.02,r*.3],[r*1.02,r*.36]],j=>j===3?(p.mat===GLAZE?blend(COBALT,p,.25):PALE):PALE,24);
      m.lathe(x,y+r*.36,z,[[r*.93,0],[r*1.0,r*.14],[r*1.045,r*.32],[r*1.03,r*.52],[r*.95,r*.74],[r*.8,r*.96],[r*.6,r*1.16],[r*.38,r*1.33],[r*.17,r*1.47],[0,r*1.6]],p,ribs?40:24,1,ribs);
      m.lathe(x,y+r*1.9,z,[[r*.05,0],[r*.09,r*.05],[r*.03,r*.12],[r*.075,r*.2],[r*.03,r*.28],[r*.05,r*.33],[0,r*.6]],GOLD,10);
    },
    curve(w,h,n=7){ // a pointed arch from the right foot, over the top, to the left foot
      const half=Array.from({length:n+1},(_,i)=>{const t=i/n;return [w/2*(1-t*t*(.35+.65*t)),h*(.56+.66*t*(1-t)+.44*t*t)];});half[n][0]=0;
      return [[w/2,0],...half,...half.slice(0,-1).reverse().map(([x,y])=>[-x,y]),[-w/2,0]];
    },
    arch(x,y,z,w,h,deep,p){
      const q=m.curve(w,h).map(([a,b])=>[x+a,y+b]);
      for(let i=1;i<q.length;i++){const [a,b]=q[i-1],[c,d]=q[i];m.tri([x,y+h*.4,z+deep],[a,b,z+deep],[c,d,z+deep],p);if(deep>1)m.quad([a,b,z+deep],[a,b,z],[c,d,z],[c,d,z+deep],p);}
      m.tri([x,y+h*.4,z+deep],[q.at(-1)[0],q.at(-1)[1],z+deep],[q[0][0],q[0][1],z+deep],p);
    },
    // The face of a wall with an arched hole, and the thickness seen inside the hole.
    face(x,y,z,w,h,aw,ah,deep,p,inner=p,sill=0){
      const k=m.curve(aw,ah).map(([a,b])=>[x+a,y+sill+b]),q=(a,b,c,d)=>m.quad([...a,z],[...b,z],[...c,z],[...d,z],p),r=x+w/2,l=x-w/2,t=y+h;
      q([x+aw/2,y],[r,y],[r,t],[x+aw/2,t]);q([l,y],[x-aw/2,y],[x-aw/2,t],[l,t]);if(sill)q([x-aw/2,y],[x+aw/2,y],[x+aw/2,y+sill],[x-aw/2,y+sill]);
      for(let i=2;i<k.length-1;i++){const [a,b]=k[i-1],[c,d]=k[i];q([c,d],[a,b],[a,t],[c,t]);}
      m.dark(.8,()=>{for(let i=1;i<k.length;i++){const [a,b]=k[i-1],[c,d]=k[i];m.quad([a,b,z-deep],[a,b,z],[c,d,z],[c,d,z-deep],inner);}if(sill)m.quad([x-aw/2,y+sill,z],[x+aw/2,y+sill,z],[x+aw/2,y+sill,z-deep],[x-aw/2,y+sill,z-deep],inner);});
    },
    niche(x,y,z,w,h,aw,ah,deep,p,back,sill=0){m.face(x,y,z,w,h,aw,ah,deep,p,p,sill);m.dark(.72,()=>m.arch(x,y+sill,z-deep,aw,ah,.5,back));},
    // A ring of wedge stones in two colours round an arch.
    ring(x,y,z,aw,ah,t,p,q){const a=m.curve(aw,ah),b=m.curve(aw+t*2,ah+t);for(let i=1;i<a.length;i++)m.quad([x+a[i-1][0],y+a[i-1][1],z],[x+b[i-1][0],y+b[i-1][1],z],[x+b[i][0],y+b[i][1],z],[x+a[i][0],y+a[i][1],z],i%2?p:q);},
    crown(x,y,z,w,d,p){ // a plain rim round a roof, with a small knob at each corner
      for(const s of [-1,1]){m.box(x,y,z+s*(d/2-3),w,8,6,p);m.box(x+s*(w/2-3),y,z,6,8,d-12,p);for(const t of [-1,1]){m.box(x+s*(w/2-4),y+8,z+t*(d/2-4),9,5,9,p);m.ball(x+s*(w/2-4),y+15,z+t*(d/2-4),4.4,p,8);}}
    },
    // A block of masonry with a foot, a cornice and a crown.
    block(x,y,z,w,h,d,p,crown=true){
      m.box(x,y-14,z,w,h+14,d,p,1,tone(p,.93));m.box(x,y-14,z,w+7,23,d+7,tone(p,.87));m.box(x,y+h-9,z,w+4,3,d+4,tone(p,1.08));m.box(x,y+h-3,z,w+8,5,d+8,tone(p,1.05));if(crown)m.crown(x,y+h+2,z,w+4,d+4,p);
    },
    belt(x,y,z,w,h,d,p){m.box(x,y,z,w+2,h,d+2,p);for(const k of [-2,h-.5])m.box(x,y+k,z,w+4,2.5,d+4,GOLD);},
    window(x,y,z,w,h,frame=LIME,glass=SCREEN){m.arch(x,y,z,w+9,h+8,2.6,frame);m.arch(x,y+2,z+2.7,w,h,.4,glass);m.box(x,y-3,z+2.5,w+13,4,7,tone(frame,.94));},
    door(x,y,z,w,h,frame=COBALT){m.arch(x,y,z,w+16,h+12,3,frame);m.arch(x,y,z+3,w+5,h+4,1.2,GOLD);m.arch(x,y,z+4.2,w,h,.8,WOOD);m.box(x,y,z+5,1.6,h*.8,1.4,DARK);for(const s of [-1,1]){m.ball(x+s*5,y+h*.38,z+6.4,2,GOLD,7);for(let i=0;i<3;i++)m.box(x+s*w*.25,y+8+i*h*.2,z+4.9,w*.32,2,.8,DARK);}},
    // The great gateway: a tiled frame, and a deep vault that steps inward to the door.
    gateway(x,y,z,w,h,aw,ah,deep,tile,wall=PALE){
      m.face(x,y,z,w,h,aw,ah,1,wall);for(const s of [-1,1]){const e=x+s*w/2,v=[[e,y-14,z],[e,y-14,z-deep-22],[e,y+h,z-deep-22],[e,y+h,z]];m.quad(...(s>0?v:v.reverse()),wall);}
      m.quad([x-w/2,y+h,z],[x+w/2,y+h,z],[x+w/2,y+h,z-deep-22],[x-w/2,y+h,z-deep-22],tone(wall,.95));m.quad([x+w/2,y-14,z-deep-22],[x-w/2,y-14,z-deep-22],[x-w/2,y+h,z-deep-22],[x+w/2,y+h,z-deep-22],wall);
      for(const s of [-1,1]){m.box(x+s*(w/2-11),y,z+1,12,h-14,4,tile);for(const k of [-7,7])m.box(x+s*(w/2-11)+k,y,z+1.4,1.8,h-14,5,GOLD);}
      m.box(x,y+h-25,z+1,w-14,14,4.4,tile);for(const k of [-26.5,-11])m.box(x,y+h+k,z+1.4,w-12,1.8,5,GOLD);
      m.face(x,y,z+2,aw+22,ah+16,aw,ah,2,blend(tile,TURQ,.35),GOLD);
      const steps=6;for(let i=0;i<steps;i++){
        const a=1-.055*i,b=1-.055*(i+1),f=z-deep*i/steps,g=z-deep*(i+1)/steps,o=m.curve(aw*a,ah*a),n=m.curve(aw*b,ah*b),p=i%2?blend(tile,LIME,.12):LIME;
        m.dark(1-.07*i,()=>{for(let j=1;j<o.length;j++){m.quad([x+o[j-1][0],y+o[j-1][1],g],[x+o[j-1][0],y+o[j-1][1],f],[x+o[j][0],y+o[j][1],f],[x+o[j][0],y+o[j][1],g],p);m.quad([x+n[j-1][0],y+n[j-1][1],g],[x+o[j-1][0],y+o[j-1][1],g],[x+o[j][0],y+o[j][1],g],[x+n[j][0],y+n[j][1],g],i%2?LIME:blend(tile,LIME,.2));}});
      }
      const k=1-.055*steps;m.dark(.66,()=>m.arch(x,y,z-deep,aw*k,ah*k,.4,SAND));m.dark(.85,()=>{m.door(x,y,z-deep,aw*.44,ah*.46,COBALT);m.window(x,y+ah*.6,z-deep,aw*.24,ah*.16,LIME);});
      m.box(x,y-14,z+6,aw+30,16,16,tone(wall,.95));m.box(x,y+h-3,z-deep/2-11,w+8,5,deep+30,tone(wall,1.06));m.crown(x,y+h+2,z-deep/2-11,w+4,deep+26,wall);
    },
    column(x,y,z,h,r=5,p=LIME){m.box(x,y,z,r*3,5,r*3,PALE);m.lathe(x,y+5,z,[[r*1.25,0],[r*1.25,3],[r,5],[r*.9,h-22],[r*1.2,h-19],[r*1.9,h-10]],j=>j<3||j>4?GOLD:p,12);m.box(x,y+h-6,z,r*3.6,6,r*3.6,PALE);},
    turret(x,y,z,r,h,p,cap){m.lathe(x,y-14,z,[[r*1.15,0],[r*1.12,24],[r,26],[r*.94,h+8],[r*1.16,h+14],[r*1.16,h+20]],p,18);m.lathe(x,y+h*.72,z,[[r+.6,0],[r+.4,12]],COBALT,18);m.lathe(x,y+h+6,z,[[r*1.16,0],[0,1]],p,18);m.dome(x,y+h+6,z,r*.86,cap,.04);},
    pot(x,z,p,plant=leaf('#6f9a4c')){m.lathe(x,0,z,[[5,0],[8,6],[7,13],[8.5,15],[0,14]],p,12);m.clump(x,20,z,9,plant,7);}
  };
  build(m);
  return pack(pos,look,along,given,size);
}
// Packs triangles for the graphics card, with normals smoothed over gentle edges, in squares that can be skipped when out of view.
function pack(pos,look,along,given,size){
  const n=pos.length/3,flat=new Float32Array(n),head=new Map(),next=new Int32Array(n),keys=new Int32Array(n);
  for(let i=0;i<n;i+=3){const o=i*3,ax=pos[o+3]-pos[o],ay=pos[o+4]-pos[o+1],az=pos[o+5]-pos[o+2],bx=pos[o+6]-pos[o],by=pos[o+7]-pos[o+1],bz=pos[o+8]-pos[o+2],x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx,l=Math.hypot(x,y,z)||1;flat[i]=x/l;flat[i+1]=y/l;flat[i+2]=z/l;}
  for(let i=0;i<n;i++){const k=keys[i]=Math.imul(Math.round(pos[i*3]*4),73856093)^Math.imul(Math.round(pos[i*3+1]*4),19349663)^Math.imul(Math.round(pos[i*3+2]*4),83492791);next[i]=head.get(k)??-1;head.set(k,i);}
  const order=new Map();for(let i=0;i<n;i+=3){const k=size?Math.floor((pos[i*3]+pos[i*3+3]+pos[i*3+6])/3/size)*1000+Math.floor((pos[i*3+2]+pos[i*3+5]+pos[i*3+8])/3/size):0;(order.get(k)??order.set(k,[]).get(k)).push(i);}
  const buf=new ArrayBuffer(n*24),f=new Float32Array(buf),b=new Int8Array(buf),u=new Uint8Array(buf),w=new Int16Array(buf),chunks=[];let v=0;
  for(const list of order.values()){
    const c={start:v,count:list.length*3,lo:[1e9,1e9,1e9],hi:[-1e9,-1e9,-1e9]};
    for(const t of list){const nx=flat[t],ny=flat[t+1],nz=flat[t+2];for(let i=t;i<t+3;i++,v++){
      const x=pos[i*3],y=pos[i*3+1],z=pos[i*3+2];let [sx,sy,sz]=given.get(i)??[0,0,0];
      if(!given.has(i))for(let j=head.get(keys[i]);j>=0;j=next[j]){if(Math.abs(pos[j*3]-x)+Math.abs(pos[j*3+1]-y)+Math.abs(pos[j*3+2]-z)>.6||look[j*5+3]!==look[i*5+3])continue;const q=j-j%3,d=flat[q]*nx+flat[q+1]*ny+flat[q+2]*nz;if(d>.76){sx+=flat[q];sy+=flat[q+1];sz+=flat[q+2];}}
      const l=Math.hypot(sx,sy,sz)||1;f[v*6]=x;f[v*6+1]=y;f[v*6+2]=z;b[v*24+12]=sx/l*127;b[v*24+13]=sy/l*127;b[v*24+14]=sz/l*127;b[v*24+15]=look[i*5+3];w[v*12+10]=along[i]*16;
      for(let k=0;k<3;k++)u[v*24+16+k]=clamp(look[i*5+k],0,1)*255;u[v*24+19]=clamp(look[i*5+4],0,1)*255;
      c.lo=[Math.min(c.lo[0],x),Math.min(c.lo[1],y),Math.min(c.lo[2],z)];c.hi=[Math.max(c.hi[0],x),Math.max(c.hi[1],y),Math.max(c.hi[2],z)];
    }}
    chunks.push(c);
  }
  return {data:buf,count:n,chunks};
}

/* Buildings. The front is z=0 and the building runs back from it. */
const row=(m,x0,x1,n,draw)=>{for(let i=0;i<n;i++)draw(x0+(x1-x0)*(n>1?i/(n-1):.5),i);};
const drum=(m,x,y,z,r,h,cap,tile,n=10)=>{
  m.lathe(x,y,z,[[r*1.08,0],[r*1.08,6],[r,8],[r,h-12],[r*1.07,h-10],[r*1.07,h]],j=>j===5?tile:PALE,24);
  for(let i=0;i<n;i++){const a=(i+.5)/n*TAU;m.move(x+Math.sin(a)*r*.985,y+10,z+Math.cos(a)*r*.985,a,1,()=>m.window(0,0,0,r*.2,h-28));}
  m.dome(x,y+h,z,r*.98,cap);
};
const buildings={
  workshop(m){
    m.block(-38,0,-100,190,104,170,LIME);m.block(96,0,-62,78,148,112,ROSE);m.dome(96,152,-62,30,REDDOME);
    m.belt(96,118,-62,78,12,112,TURQ);m.door(-40,0,-15,46,74,COBALT);
    for(const x of [-104,26])m.window(x,40,-15,24,38);m.window(96,56,-6,24,38,LIME);
    // A timber balcony, a cloth over the door, sheets hung to dry and jars of ink.
    m.box(96,20,2,56,4,20,WOOD);
    for(let k=0;k<6;k++)m.both([-92+k*17,72,34],[-75+k*17,72,34],[-75+k*17,98,-14],[-92+k*17,98,-14],k%2?CREAM:RED);for(const x of [-90,8])m.box(x,0,32,3,73,3,WOOD);
    m.box(-122,0,24,3,46,3,WOOD);m.box(-62,0,24,3,46,3,WOOD);m.box(-92,45,24,62,1.6,1.6,DARK);for(const x of [-112,-94,-76])m.both([x-7,20,24],[x+7,20,24],[x+7,45,24],[x-7,45,24],CREAM);
    [[52,BLUE],[70,RED],[88,GREEN],[106,OCHRE],[124,CREAM]].forEach(([x,c],i)=>m.lathe(x,0,14,[[5,0],[9,6],[8,14],[4,18],[5.6,21],[0,20]],{...c,mat:GLAZE},12));
    m.block(-60,106,-140,80,34,60,ROSE);for(const [x,z] of [[-108,-50],[-52,-50],[-108,-96],[-52,-96]])m.box(x,106,z,4,40,4,WOOD);for(let i=0;i<6;i++)m.box(-80,146,-46-i*11,64,2.5,3,WOOD);for(const x of [-104,-84,-66])m.clump(x,150,-72,11,leaf('#6e9f4e'),8,.5);
    m.pot(-70,8,CLAY);m.pot(-10,8,CLAY);
  },
  hadith(m){
    m.block(0,0,-145,420,112,230,PALE);m.belt(0,92,-145,420,14,230,COBALT);
    for(const s of [-1,1])row(m,s*98,s*182,3,x=>m.niche(x,0,2,42,90,32,72,16,PALE,SCREEN,14));
    m.gateway(0,0,16,156,188,92,138,41,COBALT);
    drum(m,0,112,-160,68,46,SKYDOME,COBALT);for(const x of [-158,158])for(const z of [-88,-222])m.dome(x,114,z,26,SKYDOME);
    for(const s of [-1,1])m.turret(s*204,0,-20,17,150,PALE,SKYDOME);
  },
  fiqh(m){
    m.block(0,0,-118,440,124,204,SAND);m.belt(0,102,-118,440,14,204,EMERALD);
    for(const s of [-1,1])row(m,s*96,s*194,3,x=>{m.niche(x,0,-14,44,60,32,48,12,SAND,SCREEN,10);m.window(x,70,-15,18,24,LIME);});
    m.gateway(0,0,20,140,186,84,136,31,EMERALD);
    for(const x of [-162,162])for(const z of [-66,-174])m.dome(x,126,z,32,GREENDOME);
    // The terrace that carries the sundial.
    m.lathe(0,124,-140,[[106,0],[106,10],[99,12],[99,78],[107,84],[107,96],[99,98],[99,104],[96,110]],j=>j===6?EMERALD:PALE,32);m.lathe(0,234,-140,[[96,0],[0,0]],LIME,32);
    for(let i=0;i<16;i++){const a=(i+.5)/16*TAU;m.move(Math.sin(a)*98.6,136,-140+Math.cos(a)*98.6,a,1,()=>m.window(0,0,0,16,46));}
  },
  spring(m){
    m.lathe(0,-6,-70,[[92,0],[92,10],[86,10],[86,14]],PALE,8,.84);m.lathe(0,8,-70,[[78,0],[78,12],[66,12],[66,0]],LIME,8,.84);m.lathe(0,16,-70,[[67,0],[0,0]],{c:[1,0,0],mat:WATER},24,.84);
    for(let i=0;i<8;i++){const a=(i+.5)/8*TAU;m.column(Math.cos(a)*60,8,-70+Math.sin(a)*50,88,4.4);}
    for(let i=0;i<8;i++){const a=i/8*TAU+Math.PI/2;m.move(Math.cos(a)*56.5,56,-70+Math.sin(a)*47,Math.PI/2-a,1,()=>{for(const s of [0,Math.PI])m.move(0,0,0,s,1,()=>m.face(0,0,1.5,44,42,36,34,3,LIME,COBALT));});}
    m.lathe(0,96,-70,[[72,0],[78,4],[78,16],[70,20]],j=>j===2?COBALT:PALE,8,.86);m.lathe(0,116,-70,[[70,0],[0,0]],PALE,8,.86);m.dome(0,114,-70,52,SKYDOME);
    m.lathe(0,14,-70,[[9,0],[5,10],[4,24],[17,29],[15,33],[0,31]],GOLD,16);m.ball(0,48,-70,5,GOLD);
    for(let i=0;i<10;i++){const a=i/10*TAU;for(const [r,y,s] of [[5,50,1.7],[11,51,1.6],[18,46,1.5],[24,37,1.4],[28,26,1.3]])m.ball(Math.cos(a)*r,y,-70+Math.sin(a)*r,s,paintOf('#eafcff',PLASTER),5);}
  },
  usul(m){
    for(let i=0;i<3;i++)m.box(0,i*4-6,-90+i*2,452-i*10,10,192-i*10,tone(PALE,1-.03*i));
    m.block(0,6,-162,424,108,36,SAND,false);const stripe=(x,z,flip)=>{for(const [f,a] of flip?[[4.5,0],[4.5,Math.PI]]:[[4.5,0]])m.move(x,6,z,a,1,()=>{m.face(0,0,f,84,112,66,94,9,LIME,RUBY);m.ring(0,0,f+.7,66,94,11,CLAY,LIME);});};
    for(const z of [-8,-76])row(m,-168,168,5,x=>stripe(x,z,true));
    for(const z of [-8,-76])row(m,-210,210,6,x=>m.column(x,6,z+7,64,5.4,paintOf('#efe6d6',PLASTER)));
    m.box(0,118,-88,436,12,182,LIME);m.belt(0,122,-88,436,13,182,RUBY);m.crown(0,136,-88,438,184,LIME);
    row(m,-168,168,5,x=>m.window(x,30,-143,30,56));for(const x of [-168,-84,84,168])m.dome(x,134,-88,24,WHITEDOME,0);drum(m,0,130,-92,42,34,REDDOME,RUBY,8);
  },
  quran(m){
    m.block(0,0,-128,222,132,226,LIME);m.belt(0,108,-128,222,16,226,TURQ);
    for(const s of [-1,1]){m.niche(s*92,0,-13,38,100,26,82,10,LIME,SCREEN,12);for(const z of [-60,-128,-196])m.move(s*111,0,z,s*Math.PI/2,1,()=>m.window(0,24,.5,28,58,LIME));}
    m.gateway(0,0,20,130,176,80,128,30,TURQ,LIME);drum(m,0,132,-136,72,50,SKYDOME,TURQ,12);
    for(const x of [-132,132]){m.block(x,0,-24,38,40,38,PALE,false);m.lathe(x,40,-24,[[16,0],[14.5,60],[14.9,62],[14.7,76],[14.2,78],[13,150],[15,154],[21,164],[21,170],[11,171],[10.5,202],[13,206],[13,210]],j=>j===3?TURQ:j===8||j===9?GOLD:PALE,20);for(let i=0;i<10;i++){const a=i/10*TAU;m.box(x+Math.cos(a)*19.4,210,-24+Math.sin(a)*19.4,1.6,9,1.6,GOLD);}m.lathe(x,219,-24,[[20.4,0],[20.4,1.6],[18,1.6]],GOLD,20);m.dome(x,250,-24,13,SKYDOME,.04);}
  },
  aqida(m){
    // Eight sides, with a flat one to the front.
    m.move(0,0,-110,Math.PI/8,1,()=>{
    m.lathe(0,-12,0,[[119,0],[119,24],[112,28]],PALE,8);m.lathe(0,14,0,[[108,0],[102,96],[108,102],[108,116],[100,120]],j=>j===3?COBALT:PALE,8);m.lathe(0,134,0,[[100,0],[0,0]],PALE,8);
    for(let i=0;i<8;i++){const a=(i+.5)/8*TAU+Math.PI/8,q=a-Math.PI/8;if(Math.abs(Math.sin((q-Math.PI*5/8)/2))>.2)m.move(Math.cos(q)*97,20,Math.sin(q)*97,Math.PI/2-q,1,()=>{m.window(0,0,0,30,62);});m.turret(Math.cos(a-Math.PI/4)*108,0,Math.sin(a-Math.PI/4)*108,9,122,PALE,WHITEDOME);}
    });
    drum(m,0,134,-110,74,34,{...GOLD,mat:METAL},COBALT,12);m.gateway(0,0,26,100,142,60,100,23,COBALT);
  },
  akhlaq(m){
    for(let i=0;i<2;i++)m.box(0,i*6-8,-90,214-i*10,14,184-i*10,tone(PALE,1-.04*i));
    m.block(0,12,-158,188,82,34,ROSE,false);row(m,-58,58,3,x=>m.window(x,26,-140,28,46));
    for(const x of [-92,-31,31,92])m.column(x,12,-8,88,4.6,{...RUBY,mat:TIMBER});for(const x of [-92,92])m.column(x,12,-84,88,4.6,{...RUBY,mat:TIMBER});
    for(const x of [-61.5,0,61.5])m.face(x,60,-6,62,36,48,28,4,WOOD,DARK);
    m.box(0,96,-88,214,8,182,WOOD);m.belt(0,97,-88,214,6,182,EMERALD);m.box(0,104,-88,238,40,204,GREENDOME,.38,GREENDOME);m.box(0,102,-88,242,3,208,GOLD);m.dome(0,142,-88,24,REDDOME);
    for(const x of [-62,62]){m.pot(x,-16,CLAY,leaf('#c9524c'));m.pot(x*1.7,12,CLAY);}for(const x of [-31,31])m.move(x,0,2,0,1,()=>{m.box(0,84,0,.8,12,.8,DARK);m.clump(0,80,0,7,leaf('#7dae58'),7);});
  },
  lugha(m){
    m.block(0,0,-128,200,96,224,SAND);m.belt(0,78,-128,200,12,224,RUBY);m.block(0,0,-54,104,188,92,PALE);m.belt(0,160,-54,104,16,92,RUBY);m.dome(0,192,-54,40,BLUEDOME);
    m.gateway(0,0,17,84,132,50,90,20,RUBY);m.window(0,136,-7,20,18,LIME);
    // A tower that catches the wind, and shelves of books by the door.
    m.block(72,96,-190,34,72,34,PALE,false);for(const s of [-1,1])m.window(72+s*7,118,-172,7,38,LIME,INK);m.dome(72,168,-190,13,BLUEDOME,.04);for(const x of [-68])for(const z of [-150,-200])m.dome(x,98,z,20,WHITEDOME,0);
    for(const s of [-1,1]){m.box(s*76,14,-8,44,78,10,WOOD);m.dark(.7,()=>m.box(s*76,17,-3,40,72,1,DARK));for(let j=0;j<3;j++){m.box(s*76,16+j*24,-1,42,2,8,WOOD);for(let i=0;i<7;i++)m.box(s*76-17.5+i*5.8,18+j*24,-1,4.8,14+(i*7+j*3)%6,6,[RED,BLUE,GREEN,OCHRE,CREAM][(i+j*2)%5]);}}
  },
  seerah(m){
    for(const s of [-1,1]){m.block(s*95,0,-92,72,150,176,STONE);m.window(s*95,74,-3,22,40,LIME);m.belt(s*95,126,-92,72,12,176,TURQ);m.dome(s*95,154,-92,26,REDDOME);m.turret(s*62,0,-2,11,150,STONE,WHITEDOME);}
    m.face(0,0,-10,120,178,92,132,40,PALE,STONE);m.ring(0,0,-9,92,132,13,CLAY,LIME);m.dark(.5,()=>{m.box(0,0,-128,120,170,60,STONE);});m.dark(.75,()=>m.door(0,0,-97,58,86,TURQ));
    m.box(0,132,-60,118,46,100,PALE);m.belt(0,152,-60,118,14,100,TURQ);m.crown(0,180,-60,122,104,PALE);
    // Bales and jars of the caravans.
    for(const [x,z,c] of [[-112,14,OCHRE],[-94,18,RED],[-103,16,CREAM]])m.box(x,c===CREAM?13:0,z,16,13,13,c,.88);for(const x of [92,106,118])m.lathe(x,0,14,[[4,0],[9,10],[8,20],[4,25],[6,28],[0,27]],CLAY,12);
  },
  dhikr(m){
    // A low arcade with a quiet court before it, open to the sea air.
    for(let i=0;i<2;i++)m.box(0,i*5-7,-62+i*2,316-i*12,12,150-i*12,tone(PALE,1-.03*i));
    for(const s of [-1,1]){m.block(s*98,5,-72,104,62,112,LIME);m.dome(s*98,68,-72,25,WHITEDOME,0);row(m,s*98-26,s*98+26,2,x=>m.niche(x,5,-15,50,56,32,46,12,LIME,SAND));m.window(s*98,22,-15.5,.1,.1);}
    m.block(0,5,-70,100,92,124,PALE);m.face(0,5,-6,92,88,60,74,14,PALE,LIME);m.ring(0,5,-5,60,74,7,TURQ,LIME);m.dark(.8,()=>m.arch(0,5,-19,60,74,.5,SAND));m.dome(0,98,-70,42,SKYDOME);
    for(const s of [-1,1])m.pot(s*42,10,CLAY);
  },
  souq(m){
    m.block(0,0,-92,240,84,54,SAND);row(m,-92,92,5,(x,i)=>m.dome(x,86,-92,17,i%2?WHITEDOME:SKYDOME,i%2?0:.05));m.belt(0,66,-92,240,10,54,COBALT);
    row(m,-90,90,4,x=>m.niche(x,0,-64,58,62,42,54,14,SAND,INK));for(const x of [-118,-59,0,59,118])m.box(x,0,26,4,64,4,WOOD);
    [RED,BLUE,OCHRE,GREEN].forEach((c,i)=>{const x=-88.5+i*59;
      for(let k=0;k<6;k++){const a=x-29+k*9.7,p=k%2?CREAM:c;for(let j=0;j<4;j++){const y=t=>84-20*t-7*Math.sin(t*Math.PI),z=t=>-62+92*t;m.both([a,y((j+1)/4),z((j+1)/4)],[a+9.7,y((j+1)/4),z((j+1)/4)],[a+9.7,y(j/4),z(j/4)],[a,y(j/4),z(j/4)],p);}m.both([a,55,30],[a+9.7,55,30],[a+9.7,64.4,30],[a,64.4,30],p);}
      m.box(x,0,-8,48,20,24,WOOD);m.box(x,20,-8,50,3,27,DARK);m.move(x,0,2,0,1,()=>{m.box(0,54,0,.7,9,.7,DARK);m.ball(0,48,0,5,paintOf('#ffd27a',BRIGHT),8,1.25);m.box(0,53,0,5,2.5,5,GOLD);});
      if(i===0)for(let j=0;j<10;j++)m.move(x-18+j%5*9,23+Math.floor(j/5)*6,-8,0,1,()=>m.lathe(0,2.8,0,[[2.8,0],[2.8,.1]],CREAM,8)||m.box(0,0,0,5.4,5.4,18,j%2?CREAM:cloth('#ead2a0')));
      if(i===1)for(const j of [-16,-5,6,17])m.lathe(x+j,23,-8,[[3.6,0],[5.6,5],[4.6,10],[2.4,13],[3.6,15],[0,14]],{...[BLUE,GREEN,RED,OCHRE][(j+16)/11|0],mat:GLAZE},12);
      if(i===2)for(const j of [-15,0,15])m.lathe(x+j,23,-8,[[7,0],[7.6,5],[0,14]],[OCHRE,RED,cloth('#8a5a35')][(j+15)/15],14);
      if(i===3)for(let j=0;j<6;j++)m.box(x-15+j%3*15,23+Math.floor(j/3)*6,-8,12.5,5.6,17,[BLUE,RED,GREEN][j%3]);});
  }
};
// Homes stand about their own middle. The wall takes its colour from where it stands.
function home(m,k,t=0,guest=false){
  const [w,d]=homeSizes[k],h=[84,92,78,88,82][k],f=d/2,W1=t<.5?LIME:t<.72?SAND:t<.88?ROSE:paintOf('#fbf1df',PLASTER),FOOT=paintOf('#d8b88a',STONEWORK);
  const body=(x,y,z,w,h,d)=>{m.box(x,y,z,w,h,d,W1,1,tone(W1,.92));for(const s of [-1,1]){m.box(x,y+h,z+s*(d/2-2),w,6,4,W1);m.box(x+s*(w/2-2),y+h,z,4,6,d-8,W1);}for(let i=0;i<Math.floor(w/17);i++)m.box(x-w/2+12+i*17,y+h-9,z,3.4,3.4,d+7,WOOD);};
  body(0,-26,0,w,h+26,d);m.box(0,-26,0,w+4,34,d+4,FOOT);
  const dx=homeDoors[k];m.arch(dx,0,f,34,66,3,FOOT);m.arch(dx,0,f+3,27,59,.8,k%2?{...BLUE,mat:TIMBER}:WOOD);m.box(dx,0,f+4,1.2,48,1,DARK);m.ball(dx+5,26,f+5,1.8,GOLD,7);
  for(const x of [dx+36,dx-36])if(Math.abs(x)<w/2-12)m.window(x,34,f,14,26,W1);for(const s of [-1,1]){m.move(s*w/2,0,0,s*Math.PI/2,1,()=>{m.window(-d*.22,36,0,13,25,W1);m.window(d*.22,36,0,13,25,W1);});}
  m.move(0,0,-f,Math.PI,1,()=>m.window(0,36,0,15,26,W1));
  if(k===0){body(26,h,-14,44,30,50);m.dome(26,h+32,-14,17,WHITEDOME,0);m.window(26,h+6,11,12,16,W1);}
  if(k===1){for(const s of [-1,1])m.dome(s*28,h,-6,21,s<0?SKYDOME:WHITEDOME,s<0?.05:0);m.both([2,68,f+24],[50,68,f+24],[50,79,f],[2,79,f],RED);for(const x of [4,48])m.box(x,0,f+23,2,69,2,WOOD);}
  if(k===2){body(0,h,-8,w*.72,36,d*.66);m.box(0,h-2,f-7,40,3,26,WOOD);m.box(0,h+1,f-1,34,27,13,{...SCREEN},1);m.box(0,h+28,f-1,40,3,18,WOOD);}
  if(k===3){m.move(0,h,0,0,1,()=>{const n=9,r=w/2-8;for(let i=0;i<n;i++){const a=Math.PI*i/n,b=Math.PI*(i+1)/n,p=(t,z)=>[Math.cos(t)*r,Math.sin(t)*r*.62,z];m.quad(p(a,f-8),p(a,-f+8),p(b,-f+8),p(b,f-8),W1);for(const s of [-1,1])s>0?m.tri([0,0,f-8],p(a,f-8),p(b,f-8),W1):m.tri([0,0,-f+8],p(b,-f+8),p(a,-f+8),W1);}});}
  if(k===4){for(const [x,z] of [[-52,-30],[4,-30],[-52,24],[4,24]])m.box(x,h,z,3,34,3,WOOD);for(let i=0;i<8;i++)m.box(-24,h+34,-32+i*8.4,64,2,2.6,WOOD);for(const [x,z] of [[-44,-20],[-26,8],[-8,-14],[-36,14]])m.clump(x,h+38,z,12,leaf('#6f9d4b'),8,.5);for(let i=0;i<8;i++)m.box(-w/2+12,0,f+5+(7-i)*4,18,10*(i+1),10,FOOT);}
  // A guest house: a green cloth drawn aside at an open door, and a lamp beside it.
  if(guest){m.arch(dx,0,f+3.9,27,59,.3,INK);m.both([dx-14,12,f+6],[dx-6,8,f+8],[dx-3,60,f+5],[dx-14,60,f+5],GREEN);m.box(dx+22,58,f+6,2,2,14,DARK);m.box(dx+22,40,f+11,6,2,6,GOLD);m.ball(dx+22,47,f+11,4,paintOf('#ffe3a6',BRIGHT),8,1.2);m.box(dx+22,52,f+11,8,5,8,GOLD,.3);}
  m.pot(dx+29,f+9,CLAY,leaf(k%2?'#d0584c':'#6f9a4c'));if(k!==1)m.pot(dx-29,f+9,CLAY);
}
/* Things that repeat, or that come and go */
const blades=(m,p,n,tall,wide)=>{for(let i=0;i<n;i++){const a=i*2.4,r=1+i*.75,x=Math.cos(a)*r,z=Math.sin(a)*r,h=tall*(.65+.35*cell(i,3)),lx=Math.cos(a+.5)*h*.34,lz=Math.sin(a+.5)*h*.34,sx=Math.cos(a+1.4)*wide,sz=Math.sin(a+1.4)*wide,lo={...tone(p,.6),ao:.75},hi=tone(p,1.18);
  m.quad([x-sx,0,z-sz],[x+sx,0,z+sz],[x+lx*.4+sx*.7,h*.6,z+lz*.4+sz*.7],[x+lx*.4-sx*.7,h*.6,z+lz*.4-sz*.7],lo);m.tri([x+lx*.4-sx*.7,h*.6,z+lz*.4-sz*.7],[x+lx*.4+sx*.7,h*.6,z+lz*.4+sz*.7],[x+lx,h,z+lz],hi);}};
const things={
  grass(m){blades(m,leaf('#a3bf7a'),5,11,1.6);},reed(m){blades(m,leaf('#b9bd84'),7,30,1.5);},
  wheat(m){for(const x of [-7,0,7])m.box(x,0,0,5,15,13,leaf('#ffffff'),.7);},
  flower(m){blades(m,leaf('#a3bf7a'),3,9,1);for(let i=0;i<4;i++){const a=i*1.9;m.lathe(Math.cos(a)*6,6+i*1.6,Math.sin(a)*6,[[0,0],[4,2],[0,4]],{c:[1,1,1],mat:FABRIC},5);}},
  tent(m){m.lathe(0,-3,0,[[44,0],[42,24],[25,42],[3,66]],(j,i)=>j===1?(i%4<2?CREAM:tone(CREAM,.95)):i%4<2?CREAM:RED,16);m.lathe(0,20,0,[[43,0],[45,3],[42,6]],OCHRE,16);m.lathe(0,60,0,[[2,0],[1.4,18],[0,20]],WOOD,6);m.ball(0,79,0,3,GOLD,7);m.arch(0,0,40,24,30,3.4,DARK);},
  well(m){m.lathe(0,-4,0,[[22,0],[22,20],[17,20],[17,10]],PALE,14);m.lathe(0,10,0,[[17,0],[0,0]],{c:[1,0,0],mat:WATER},14);for(const s of [-1,1])m.box(s*18,14,0,4,38,4,WOOD);m.box(0,44,0,40,3,3,WOOD);m.box(0,50,0,52,16,34,RED,.2);m.box(0,26,0,1,18,1,DARK);m.lathe(0,20,0,[[4,0],[5,8],[0,8]],WOOD,9);},
  lighthouse(m){m.lathe(0,-8,0,[[40,0],[40,14],[30,18]],PALE,20);m.lathe(0,8,0,[[27,0],[24.5,40],[22,80],[20,120],[18,150]],j=>j%2?LIME:RED,20);m.lathe(0,156,0,[[18,0],[27,4],[27,10],[0,10]],PALE,20);m.lathe(0,166,0,[[11,0],[11,20],[0,20]],paintOf('#ffe3a6',BRIGHT),12);for(let i=0;i<6;i++){const a=i/6*TAU;m.box(Math.cos(a)*14,166,Math.sin(a)*14,2.4,20,2.4,WOOD);}m.dome(0,186,0,17,SKYDOME,0);m.door(0,8,25,20,32,TURQ);},
  pier(m){for(let i=0;i<20;i++)m.box(-110+i*12,-3,0,11,4,44,i%3?WOOD:tone(WOOD,1.07));for(let i=0;i<5;i++)for(const s of [-1,1]){m.lathe(-100+i*54,-40,s*21,[[4,0],[4,48],[0,50]],DARK,8);}m.box(80,1,-10,16,14,16,WOOD);m.box(62,1,-12,12,10,12,OCHRE);},
  kiosk(m){m.lathe(0,-6,0,[[50,0],[50,10],[46,14],[0,14]],PALE,8);for(let i=0;i<8;i++){const a=(i+.5)/8*TAU;m.column(Math.cos(a)*38,8,Math.sin(a)*38,56,3.2);}m.lathe(0,62,0,[[46,0],[49,4],[49,10],[42,14],[0,14]],j=>j===2?TURQ:PALE,8);m.dome(0,74,0,32,SKYDOME);m.box(0,8,0,40,3,28,RED);},
  // What the player can build
  paving(m){m.box(0,-3,0,59,4.4,59,tone(PALE,.98));m.box(0,1,0,43,.9,43,SAND);m.move(0,0,0,Math.PI/4,1,()=>m.box(0,1.4,0,20,.8,20,tone(CLAY,1.12)));},
  bedding(m){m.box(0,-3,0,54,9,54,PALE);m.box(0,5.4,0,46,1,46,paintOf('#a98a68'));[[-13,-13],[13,-13],[-13,13],[13,13],[0,0]].forEach(([x,z],i)=>{m.clump(x,9,z,9,leaf('#9cbf80'),8,.7);for(let k=0;k<4;k++){const a=k*1.57+i;m.ball(x+Math.cos(a)*5,14.5,z+Math.sin(a)*5,2.6,cloth(['#e58f7d','#f4d183','#b7a5d6','#fff7ea','#eeb0a8'][i]),6);}});},
  seat(m){for(const s of [-1,1])m.box(s*17,-2,0,5,14,15,PALE);m.box(0,12,0,46,3,17,WOOD);m.box(0,20,-8,46,9,2.4,WOOD);for(const s of [-1,1])m.box(s*18,14,-8,3,14,3,WOOD);},
  fence(m){m.box(0,-6,0,60,32,9,LIME);m.box(0,26,0,60,4,13,PALE);for(const s of [-1,1]){m.box(s*26,-6,0,12,42,13,PALE);m.ball(s*26,38,0,5,PALE,8);}},
  archway(m){for(const s of [-1,1])m.box(s*48,-6,0,22,78,22,PALE);m.face(0,0,9,76,86,62,74,18,PALE,LIME);m.move(0,0,0,Math.PI,1,()=>m.face(0,0,9,76,86,62,74,0,PALE));m.ring(0,0,9.8,62,74,7,TURQ,LIME);m.box(0,84,0,122,6,26,PALE);m.box(0,70,0,122,8,23,TURQ);for(const s of [-1,1])m.dome(s*48,90,0,11,SKYDOME,0);},
  fountain(m){m.lathe(0,-4,0,[[54,0],[54,18],[46,18],[46,8]],PALE,8);m.lathe(0,11,0,[[46,0],[0,0]],{c:[1,0,0],mat:WATER},16);m.lathe(0,6,0,[[9,0],[5,14],[5,24],[24,31],[25,35],[0,33]],LIME,16);m.lathe(0,38,0,[[4,0],[3,14],[12,18],[13,21],[0,20]],LIME,14);m.ball(0,62,0,4,GOLD,8);for(let i=0;i<9;i++){const a=i/9*TAU;for(const [r,y] of [[15,55],[20,47],[24,38]])m.ball(Math.cos(a)*r,y,Math.sin(a)*r,1.5,paintOf('#f4fdfd',PLASTER),5);}},
  school(m){m.block(0,0,-14,214,78,120,LIME);m.belt(0,58,-14,214,10,120,RUBY);for(const s of [-1,1]){row(m,s*52,s*88,2,x=>m.niche(x,0,47.5,34,58,24,46,9,LIME,SCREEN,8));m.dome(s*72,80,-14,24,WHITEDOME,0);}m.gateway(0,0,58,66,104,40,72,16,RUBY);m.dome(0,80,-24,36,REDDOME);for(const s of [-1,1])m.pot(s*44,70,CLAY);},
  tower(m){m.turret(0,0,0,22,150,PALE,REDDOME);m.door(0,0,21,18,32,COBALT);for(const y of [54,92])m.window(0,y,20,9,20,LIME);},
  plots(m){const w=LAND.cols*LAND.cell/2,h=LAND.rows*LAND.cell/2,p=paintOf('#fffaf0',BRIGHT);for(let i=0;i<=LAND.cols;i++)m.box(i*LAND.cell-w,1,0,1.6,.5,h*2,p);for(let j=0;j<=LAND.rows;j++)m.box(0,1,j*LAND.cell-h,w*2,.5,1.6,p);},
  cover(m){m.box(0,1.6,0,1,.6,1,{c:[1,1,1],mat:BRIGHT});},
  ...Object.fromEntries(homeSizes.map((_,k)=>['home'+k,m=>home(m,k,[.2,.8,.1,.6,.3][k])])),
  ...Object.fromEntries(['spring','aqida'].map(k=>[k,m=>m.move(0,0,places[k].h/2,0,1,()=>buildings[k](m))])),
  // Prayer beads hang from a stand. The longer bead closes the string.
  beadStand(m){m.lathe(0,-4,0,[[34,0],[34,8],[26,12],[8,16]],PALE,16);m.lathe(0,12,0,[[5,0],[3.4,20],[3,150],[6,154],[0,162]],WOOD,10);m.box(0,152,6,5,5,20,WOOD);m.ball(0,154,17,4,GOLD,8);},
  coin(m){const face=paintOf('#e3e6ea',METAL),rim=paintOf('#b98a35',METAL);for(const s of [1,-1]){const at=(a,r)=>[Math.cos(a)*r*s,Math.sin(a)*r,1.1*s];for(let i=0;i<18;i++){const a=i/18*TAU,b=(i+1)/18*TAU;m.tri([0,0,1.6*s],at(a,5.4),at(b,5.4),face);m.quad(at(a,5.4),at(a,7),at(b,7),at(b,5.4),rim);const p=(t,z)=>[Math.cos(t)*7*s,Math.sin(t)*7,z];if(s>0)m.quad(p(a,1.1),p(a,-1.1),p(b,-1.1),p(b,1.1),rim);}}},
  bead(m){m.ball(0,0,0,4,{c:[1,1,1],mat:GLAZE},9);},
  // A folding book-rest.
  rest(m){for(const s of [-1,1])for(const z of [-9,9]){m.move(0,0,z,0,1,()=>m.both([-s*20,0,1.6],[-s*13,0,1.6],[s*22,38,1.6],[s*15,38,1.6],WOOD));}
    for(const s of [-1,1]){const q=[[s*3,22,12],[s*24,41,12],[s*24,41,-12],[s*3,22,-12]];m.both(...(s>0?q:q.slice().reverse()),tone(WOOD,1.12));}m.box(0,-1,0,52,3,32,tone(PALE,.95));},
  book(m){for(const s of [-1,1]){const q=(h,z,w)=>[[s*.5,23+h,z],[s*w,43+h,z],[s*w,43+h,-z],[s*.5,23+h,-z]],o=v=>s>0?v:v.reverse();m.quad(...o(q(0,13,25)),RED);m.quad(...o(q(3,11.4,23)),CREAM);for(let i=0;i<4;i++)m.quad(...o([[s*4,27.4,7-i*4.4],[s*19,41.8,7-i*4.4],[s*19,41.8,6-i*4.4],[s*4,27.4,6-i*4.4]]),INK);}},
  page(m){const p=h=>paintOf(h,BRIGHT);m.box(0,-15,0,23,31,1.2,p('#f6ead0'));m.box(0,-13,.8,18,27,.4,p('#d9a441'));m.box(0,-12,1.1,16,25,.4,p('#fbf3e0'));for(let i=0;i<5;i++)m.box(0,-8+i*4.4,1.5,11,1,.3,p('#7a5a36'));m.box(0,-13,-.8,18,27,.4,p('#d9a441'));},
  mote(m){m.ball(0,0,0,1.2,paintOf('#ffdf94',BRIGHT),5);},
  lampPost(m){m.box(0,-4,0,18,9,18,PALE);m.lathe(0,5,0,[[4,0],[2.4,8],[2.2,60],[5,64],[5,68]],DARK,10);m.box(0,68,0,18,3,18,GOLD);for(const [x,z] of [[-7,-7],[7,-7],[-7,7],[7,7]])m.box(x,71,z,1.6,20,1.6,GOLD);m.box(0,91,0,20,9,20,GOLD,.12);m.ball(0,102,0,2.4,GOLD,8);},
  flame(m){m.ball(0,80,0,6,paintOf('#ffcf63',BRIGHT),10,1.35);},
  roadLamp(m){m.box(0,-4,0,12,8,12,PALE);m.lathe(0,4,0,[[2.6,0],[1.8,56],[4,60]],DARK,8);m.box(0,60,0,12,2,12,GOLD);m.lathe(0,62,0,[[3.4,0],[5.2,13],[0,13]],paintOf('#ffe3a6',BRIGHT),8);for(const [x,z] of [[-5,-5],[5,-5],[-5,5],[5,5]])m.box(x,62,z,1.1,14,1.1,DARK);m.box(0,76,0,15,2,15,DARK);m.box(0,78,0,12,8,12,{...GOLD},.1);},
  banner(m){m.box(0,-4,0,24,12,24,PALE);m.lathe(0,8,0,[[2.6,0],[2,122],[4,124],[0,134]],WOOD,9);for(let i=0;i<5;i++){const y=t=>4*Math.sin(t*4),z=t=>3*Math.sin(t*5);m.both([2+i*9,84+y(i/5),z(i/5)],[11+i*9,84+y((i+1)/5),z((i+1)/5)],[11+i*9,122+y((i+1)/5),z((i+1)/5)],[2+i*9,122+y(i/5),z(i/5)],i===2?OCHRE:BLUE);}m.box(0,16,16,30,24,13,WOOD);m.box(0,40,16,32,4,15,RED);},
  milestone(m){m.box(0,-4,0,28,10,28,PALE);m.box(0,6,0,18,46,18,LIME,.86);m.belt(0,30,0,16.6,9,16.6,COBALT);m.box(0,52,0,17,10,17,GREENDOME,.1);},
  dial(m){m.lathe(0,0,0,[[186,0],[186,5],[178,8],[172,8]],GOLD,64);m.lathe(0,7,0,[[172,0],[0,0]],LIME,64);for(let i=0;i<48;i++){const a=i/48*TAU;m.move(Math.cos(a)*159,7,Math.sin(a)*159,-a,1,()=>m.box(0,0,0,i%12?i%2?8:13:20,.8,i%12?2:5,i%12?WOOD:RED));}},
  // The rod is forty high. The rings count from its shadow at noon.
  rod(m){m.lathe(0,7,0,[[4,0],[3,33],[5,35],[0,39]],DARK,12);m.box(0,7,0,13,2,13,GOLD);},
  ring(m){for(let i=0;i<72;i++){const a=i/72*TAU,b=(i+1)/72*TAU,p=(t,r)=>[Math.cos(t)*r,0,Math.sin(t)*r];m.quad(p(b,1),p(a,1),p(a,.965),p(b,.965),{c:[1,1,1],mat:PLAIN});}},
  scaleBase(m){m.box(0,-4,0,78,10,50,PALE);m.box(0,6,0,60,5,36,WOOD);m.lathe(0,11,0,[[7,0],[4,8],[3.2,60],[5,64],[3.2,68],[3.2,112],[6,115],[6,121],[0,132]],GOLD,14);},
  scaleBeam(m){for(const s of [-1,1]){m.box(s*43,-3,0,86,6,6,GOLD);m.ball(s*86,0,0,5,{...RED,mat:GLAZE},10);}m.box(0,3,0,4,18,3,RED,.2);},
  scalePan(m){for(let i=0;i<3;i++){const a=i/3*TAU,x=Math.cos(a)*30,z=Math.sin(a)*30;for(const [d,e] of [[.7,0],[0,.7]])m.both([x-d,-70,z-e],[x+d,-70,z+e],[d,0,e],[-d,0,-e],DARK);}m.lathe(0,-78,0,[[0,0],[12,0],[28,3],[34,9],[32,9],[24,4],[0,3]],GOLD,24);},
  weight(m){m.lathe(0,0,0,[[0,0],[7,0],[7.6,2],[6,13],[3,14],[2.4,17],[4,19],[0,21]],{c:[1,1,1],mat:METAL},14);},
  gate(m){for(const s of [-1,1]){m.block(s*94,0,0,38,150,38,PALE);m.belt(s*94,122,0,38,12,38,COBALT);m.dome(s*94,153,0,15,SKYDOME,.05);}m.face(0,0,13,152,166,112,144,26,PALE,LIME);m.move(0,0,0,Math.PI,1,()=>m.face(0,0,13,152,166,112,144,0,PALE));m.ring(0,0,13.8,112,144,12,COBALT,LIME);m.box(0,166,0,160,16,34,COBALT);m.crown(0,182,0,160,34,PALE);},
  leaf(m){m.box(27,0,0,53,130,5,WOOD);for(const y of [14,60,106])m.box(27,y,0,53,5,6.4,GOLD);m.ball(46,64,4,4,GOLD,9);for(const y of [30,76])m.box(27,y,3,38,22,.8,EMERALD);},
  sabil(m){m.box(0,-4,0,78,14,58,PALE);m.block(0,10,-14,64,82,24,LIME);m.belt(0,74,-14,64,12,24,COBALT);m.arch(0,16,-2,44,54,3,TURQ);m.box(0,10,10,52,16,24,LIME);m.quad([-23,26.3,20],[23,26.3,20],[23,26.3,1],[-23,26.3,1],{c:[1,0,0],mat:WATER});for(const y of [30,37,44])m.ball(0,y,5+(46-y)*.2,1.8,paintOf('#eafcff',PLASTER),6);m.dome(0,96,-14,18,SKYDOME);},
  library(m){m.block(0,0,0,112,72,74,LIME);m.belt(0,52,0,112,11,74,RUBY);m.door(0,0,38,30,44,COBALT);for(const x of [-38,38])m.window(x,16,37.5,16,28);drum(m,0,72,0,26,20,{...GOLD},RUBY,8);},
  // A water wheel turning beside the river.
  wheel(m){for(let i=0;i<20;i++)m.move(0,0,0,0,1,()=>{const a=i/20*TAU,b=(i+1)/20*TAU,p=(t,r,x)=>[x,Math.sin(t)*r,Math.cos(t)*r];for(const x of [-7,7])for(const [r,q] of [[58,53],[34,31]])m.both(p(a,q,x),p(a,r,x),p(b,r,x),p(b,q,x),WOOD);m.both(p(a,60,-9),p(a,60,9),p(a,48,9),p(a,48,-9),DARK);if(i%2)for(const x of [-7,7])m.both(p(a-.03,58,x),p(a+.03,58,x),p(a+.2,4,x),p(a-.2,4,x),WOOD);});m.move(0,0,0,Math.PI/2,1,()=>m.box(0,-4,0,8,8,34,DARK));},
  boat(m){const n=9,at=(i,s)=>{const t=i/n*2-1;return [t*46,8+10*t*t,s*13*(1-t*t*t*t)];};for(let i=0;i<n;i++)for(const s of [-1,1]){const a=at(i,s),b=at(i+1,s),c=[a[0]*.86,-4,0],d=[b[0]*.86,-4,0],q=[c,d,b,a];m.both(...(s>0?q:q.reverse()),i%2?WOOD:tone(WOOD,.9));}m.box(0,3,0,60,2,14,tone(WOOD,1.1));m.box(4,3,0,2,64,2,DARK);m.both([6,16,0],[44,22,3],[8,64,0],[6,64,0],CREAM);}
};

// Plants and the traveller are modelled in Blender by tools/journey-props.py. Each corner is a place in sixteenths, a colour with its shade, and a surface.
export function readProps(file){
  const v=new DataView(file),n=v.getUint32(0,true),index=JSON.parse(new TextDecoder().decode(new Uint8Array(file,4,n)));
  return Object.fromEntries(Object.entries(index).map(([name,{at,faces}])=>{
    const pos=[],look=[];for(let i=0,o=4+n+at;i<faces*3;i++,o+=12){for(let k=0;k<3;k++)pos.push(v.getInt16(o+k*2,true)/16);for(let k=0;k<3;k++)look.push(v.getUint8(o+6+k)/255);look.push(v.getUint8(o+10),v.getUint8(o+9)/255);}
    return [name,pack(pos,look,new Float32Array(faces*3),new Map(),0)];
  }));
}

/* What never moves */
function terrain(m){
  const lush=Float32Array.from({length:GX*GZ},(_,k)=>lushAt(k%GX*G,Math.floor(k/GX)*G)),paint=(...q)=>{for(const t of [[0,1,2],[0,2,3]]){const p=t.map(i=>q[i]);m.tri(...p.map(([a,b])=>[a*G,land[b*GX+a],b*G]),{mat:GROUND,each:true,c:p.map(([a,b])=>lush[b*GX+a])});}};
  for(let j=0;j<GZ-1;j++)for(let i=0;i<GX-1;i++)paint([i,j+1],[i+1,j+1],[i+1,j],[i,j]);
}
function scenery(m){
  for(const [id,p] of Object.entries(places))m.move(p.x,0,p.y-STEP,0,1,()=>buildings[id](m));
  homes.forEach((h,i)=>m.move(h.x,height(h.x,h.y),h.y,h.turn*Math.PI/2,h.s,()=>home(m,h.kind,h.tone,isGuest(i))));
  for(const [mesh,x,y,a,s] of landmarks)m.move(x,mesh==='pier'?0:height(x,y),y,a,s,()=>things[mesh](m));
  for(const [x,y,w,h] of paved)for(const s of [0,1])m.move(x+20+s*(w-40),0,y+h-20,0,1,()=>{m.box(0,-4,0,30,18,30,PALE);m.box(0,13,0,24,1.6,24,paintOf('#a98a68'));m.clump(0,24,0,15,leaf('#9cbf80'),9);});
  // A low kerb round the player's land, open where the road comes in.
  {const [x,y,w,h]=plotLand;for(const s of [0,1])m.box(x+w/2,-3,y+s*h,w+14,9,8,PALE);m.box(x,-3,y+h/2,8,9,h,PALE);for(const [a,b] of [[y,landGate[1]-55],[landGate[1]+55,y+h]])m.box(x+w,-3,(a+b)/2,8,9,b-a,PALE);for(const s of [-1,1]){m.box(x+w,-4,landGate[1]+s*62,20,52,20,PALE);m.dome(x+w,48,landGate[1]+s*62,11,SKYDOME,0);}}
  for(const [x,y,w,h] of pools)m.move(x+w/2,height(x+w/2,y+h/2),y+h/2,0,1,()=>{for(const s of [-1,1]){m.box(s*(w/2-5),-14,0,10,20,h,PALE);m.box(0,-14,s*(h/2-5),w-20,20,10,PALE);}m.quad([-w/2+8,3,h/2-8],[w/2-8,3,h/2-8],[w/2-8,3,-h/2+8],[-w/2+8,3,-h/2+8],{c:[1,0,0],mat:WATER});m.lathe(0,-4,0,[[7,0],[5,8],[4,14],[10,18],[9,21],[0,20]],LIME,12);});
  for(const [x,y,w,h] of beds)m.move(x+w/2,height(x+w/2,y+h/2),y+h/2,0,1,()=>{for(const s of [-1,1]){m.box(s*(w/2-2),-10,0,4,16,h,PALE);m.box(0,-10,s*(h/2-2),w-8,16,4,PALE);}});
  for(const [x,y,w,h] of bridges){
    const across=w>h,long=across?w:h,wide=across?h:w,n=16,up=t=>4+15*Math.sin(t*Math.PI);
    m.move(x+w/2,0,y+h/2,across?0:Math.PI/2,1,()=>{
      for(let i=0;i<n;i++){const a=-long/2+long*i/n,b=a+long/n,p=up(i/n),q=up((i+1)/n);
        m.quad([a,p,wide/2],[b,q,wide/2],[b,q,-wide/2],[a,p,-wide/2],PALE);
        for(const s of [-1,1]){const z=s*wide/2,deep=t=>-30+34*Math.sin(clamp((t-.14)/.72,0,1)*Math.PI),v=[[a,deep(i/n),z],[b,deep((i+1)/n),z],[b,q+15,z],[a,p+15,z]],u=[[a,p,z-s*6],[b,q,z-s*6],[b,q+15,z-s*6],[a,p+15,z-s*6]],t=[[a,p+15,z],[b,q+15,z],[b,q+15,z-s*6],[a,p+15,z-s*6]];m.quad(...(s>0?v:v.reverse()),STONE);m.quad(...(s>0?u.reverse():u),STONE);m.quad(...(s>0?t:t.reverse()),PALE);}
        m.dark(.5,()=>m.quad([b,-30+34*Math.sin(clamp(((i+1)/n-.14)/.72,0,1)*Math.PI),wide/2],[a,-30+34*Math.sin(clamp((i/n-.14)/.72,0,1)*Math.PI),wide/2],[a,-30+34*Math.sin(clamp((i/n-.14)/.72,0,1)*Math.PI),-wide/2],[b,-30+34*Math.sin(clamp(((i+1)/n-.14)/.72,0,1)*Math.PI),-wide/2],STONE));}
      for(const s of [-1,1])for(const t of [0,1]){m.box(-long/2+long*t,-30,s*(wide/2-2),12,up(t)+50,12,PALE);m.dome(-long/2+long*t,up(t)+20,s*(wide/2-2),6,SKYDOME,0);}
    });
  }
}
// Dunes and mountains beyond the edge of the map, in one ring that rises with distance.
function beyond(m){
  const edge=[],step=68;for(let x=0;x<W;x+=step)edge.push([x,0]);for(let z=0;z<H;z+=step)edge.push([W,z]);for(let x=W;x>0;x-=step)edge.push([x,H]);for(let z=H;z>0;z-=step)edge.push([0,z]);
  const out=[0,70,190,380,640,940,1280,1640,2000,2400],rise=[0,6,20,34,70,150,250,300,200,-60];
  const p=(i,k)=>{const [x,z]=edge[i%edge.length],[a,,b]=unit([(x-W/2)/W,0,(z-H/2)/H]),q=x+a*out[k],r=z+b*out[k],ridge=1-Math.abs(noise(q/620+8,r/620)*2-1),dry=coast(r)-q,h=k?rise[k]*(.3+.5*ridge+.6*noise(q/900+3,r/900)):Math.min(0,height(x,z));return [q,k?h*smooth(60,700,dry)-3-40*smooth(40,-60,dry):h,r];};
  for(let i=0;i<edge.length;i++)for(let k=1;k<out.length;k++)m.quad(p(i+1,k-1),p(i+1,k),p(i,k),p(i,k-1),k<5?{c:Array(3).fill(lushAt(...p(i,0).filter((_,n)=>n!==1))),mat:GROUND}:{...paintOf(k<7?'#cdbfa6':'#c3b8bd'),mat:ROCK});
}

/* Everything the view needs, ready for the graphics card */
const hues=['#e58f7d','#f4d183','#b7a5d6','#fff7ea','#eeb0a8'].map(rgb);
// The paved forecourt of a place, as x, z, width, depth.
export const paved=Object.entries(places).map(([id,p])=>{const w=id==='akhlaq'?270:Math.max(400,p.w+60);return [p.x-w/2,p.y-STEP-p.h-14,w,p.h+STEP+14+(id==='hadith'||id==='dhikr'?350:id==='fiqh'?430:235)];});
// Copies of one model, gathered in squares so that far ones can be left out.
function crowd(list,size=420){
  const groups=new Map();for(const q of list){const k=Math.floor(q[0]/size)*100+Math.floor(q[2]/size);(groups.get(k)??groups.set(k,[]).get(k)).push(q);}
  const data=new Float32Array(list.length*8),chunks=[];let n=0;
  for(const g of groups.values()){const c={start:n,count:g.length,lo:[1e9,1e9,1e9],hi:[-1e9,-1e9,-1e9]};for(const q of g){data.set(q,n++*8);const r=70*q[4];c.lo=[Math.min(c.lo[0],q[0]-r),Math.min(c.lo[1],q[1]-10),Math.min(c.lo[2],q[2]-r)];c.hi=[Math.max(c.hi[0],q[0]+r),Math.max(c.hi[1],q[1]+140*q[4]),Math.max(c.hi[2],q[2]+r)];}chunks.push(c);}
  return {data,chunks};
}
function plants(phone){
  const r=random(97),sown={cypress:[],round:[],blossom:[],palm:[],olive:[],shrub:[],grass:[],reed:[],flower:[],stone:[],wheat:[]};
  trees.forEach((t,i)=>{const k=.93+r()*.13;sown[t.kind].push([t.x,height(t.x,t.y)-2,t.y,r()*TAU,t.s*1.08,k*(.97+.09*r()),k,k*.95]);});
  const clear=(x,z,m)=>!kept.some(([a,b])=>Math.abs(a-x)<60&&Math.abs(b-z)<60)&&!walls.some((b,i)=>!ridges.includes(b)&&inside(x,z,b,m))&&!paved.some(b=>inside(x,z,b,m-2))&&roadGap(x,z)>21+m;
  for(let i=0,n=phone?9000:20000;i<n;i++){
    const x=16+r()*(W-32),z=30+r()*(H-50),wet=shore(x,z),lush=lushAt(x,z),k=.93+r()*.14,a=r()*TAU,s=.75+r()*.6;
    if(wet<2||inside(x,z,plotLand,8)||fields.some(b=>inside(x,z,b,6)))continue;
    if(wet<18){if(lush>.2&&!bridges.some(b=>inside(x,z,b,16)))sown.reed.push([x,height(x,z)-1,z,a,s,k*.9,k,k*.8]);continue;}
    if(!clear(x,z,5))continue;
    const kind=r();
    // Flowers of one colour grow together in drifts.
    const drift=noise(x/210+3,z/210+8);
    if(kind<.022)sown.stone.push([x,height(x,z),z,a,s,k,k,k]);
    else if(kind<.07&&lush>.3)sown.shrub.push([x,height(x,z),z,a,s*.95,k,k,k*.95]);
    else if(lush>.45&&drift>.62&&kind<.75)sown.flower.push([x,height(x,z),z,a,s*1.1,...hues[Math.floor(noise(x/600+1,z/600)*5)]]);
    else if(lush>.35&&kind<.4)sown.grass.push([x,height(x,z)-.5,z,a,s,k,k,k]);
  }
  for(const [x,y,w,h] of beds)for(let i=0;i<10;i++)for(let j=0;j<8;j++){const a=x+12+i*(w-24)/9,b=y+12+j*(h-24)/7;sown.flower.push([a,height(a,b),b,r()*TAU,1.25,...hues[(Math.min(i,9-i)+Math.min(j,7-j))%5]]);}
  for(const [x,y,w,h,crop] of fields)for(let a=x+12;a<x+w-6;a+=24)for(let b=y+10;b<y+h-6;b+=19)sown.wheat.push([a,height(a,b)-1,b,0,1.05+r()*.12,...[[.92,.78,.45],[.74,.66,.86],[.62,.75,.47]][crop].map(v=>v*(.96+r()*.08))]);
  return sown;
}
/* Where a body fits */
// What a walking body would meet of some triangles, as points closer than half a cell: x, z, how high it can be stood on, and 0 for nothing in the way, 1 for what a jump clears, 2 for a wall.
const TALL=53;
export function outline({data,count},floor,s,each,gap=3.9){
  const f=new Float32Array(data),cut=(poly,y,side)=>poly.flatMap((a,i)=>{const b=poly[(i+1)%poly.length],p=(a[1]-y)*side,q=(b[1]-y)*side,t=p/(p-q);return [...(p>=0?[a]:[]),...((p>=0)!==(q>=0)?[a.map((v,k)=>v+(b[k]-v)*t)]:[])];});
  for(let i=0;i<count*6;i+=18){
    const y0=f[i+1]*s,y1=f[i+7]*s,y2=f[i+13]*s,g=floor((f[i]+f[i+6]+f[i+12])*s/3,(f[i+2]+f[i+8]+f[i+14])*s/3),hi=Math.max(y0,y1,y2)-g;if(hi<.6||Math.min(y0,y1,y2)-g>TALL)continue;
    let poly=[0,6,12].map(k=>[f[i+k]*s,f[i+k+1]*s,f[i+k+2]*s]);const stop=hi<=LOW?0:hi<=HOP?1:2;if(stop)poly=cut(cut(poly,g+LOW,1),g+TALL,-1);
    for(let k=2;k<poly.length;k++){
      const [a,b,c]=[poly[0],poly[k-1],poly[k]],n=Math.max(1,Math.ceil(Math.max(Math.hypot(b[0]-a[0],b[2]-a[2]),Math.hypot(c[0]-a[0],c[2]-a[2]),Math.hypot(b[0]-c[0],b[2]-c[2]))/gap));
      for(let u=0;u<=n;u++)for(let v=0;v<=n-u;v++){const at=d=>a[d]+(b[d]-a[d])*u/n+(c[d]-a[d])*v/n;each(at(0),at(2),stop<2?Math.max(0,at(1)-g):0,stop);}
    }
  }
}
const FX=W/FINE,FY=H/FINE;
function groundOf(town,sown){
  const marks=new Uint8Array(FX*FY),lift=new Float32Array(FX*FY),put=(x,z,up,stop)=>{const i=Math.floor(x/FINE),j=Math.floor(z/FINE),k=j*FX+i;if(i<0||j<0||i>=FX||j>=FY)return;lift[k]=Math.max(lift[k],up);marks[k]=Math.max(marks[k],stop);};
  outline(town,height,1,put);
  // Trunks, bushes and rocks. The crowns of the trees stand higher than any head. A bush can be jumped over but not stood on.
  for(const [kind,r,up] of [['cypress',14],['round',6],['blossom',6],['palm',7],['olive',10],['shrub',15,15],['stone',14,8]])for(const [x,,z,,s] of sown[kind])for(let a=0;a<12;a++)for(const k of [.3,.7,1])put(x+Math.cos(a/12*TAU)*r*s*k,z+Math.sin(a/12*TAU)*r*s*k,kind==='stone'?up*s:0,up?1:2);
  for(let j=0;j<FY;j++)for(let i=0;i<FX;i++){
    const x=(i+.5)*FINE,z=(j+.5)*FINE,k=Math.min(GZ-2,Math.floor(z/G))*GX+Math.min(GX-2,Math.floor(x/G));if(marks[j*FX+i]===2)continue;
    // Water, hillsides too steep to climb, and the edge of the map.
    if(x<8||z<44||x>W-8||z>H-8||Math.hypot(land[k+1]-land[k],land[k+GX]-land[k])>G*.85&&shore(x,z)>30||land[k]<2&&shore(x,z)<-4&&!bridges.some(b=>inside(x,z,b)))marks[j*FX+i]=2;
  }
  shutOff(marks,FX,FY,FINE,Math.floor((places.workshop.y+40)/FINE)*FX+Math.floor(places.workshop.x/FINE));
  const field=fieldOf(0,0,FX,FY,FINE,marks,lift);return {...field,open:openGround(field)};
}
// How high the city stands in each square of sixteen, so that the eye never goes inside a roof.
export const ROOF=16;
function roofOf({data,count}){
  const f=new Float32Array(data),n=Math.ceil(W/ROOF),top=new Float32Array(n*Math.ceil(H/ROOF));
  for(let i=0;i<count*6;i+=18){const y=Math.max(f[i+1],f[i+7],f[i+13]);if(y<40)continue;
    const [x0,x1,z0,z1]=[Math.min(f[i],f[i+6],f[i+12]),Math.max(f[i],f[i+6],f[i+12]),Math.min(f[i+2],f[i+8],f[i+14]),Math.max(f[i+2],f[i+8],f[i+14])].map(v=>Math.max(0,Math.floor(v/ROOF)));
    for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){const k=z*n+x;if(x<n&&k<top.length&&top[k]<y)top[k]=y;}}
  return top;
}
// A room that was built and lit in Blender: a header, the triangles, and ten bytes for each corner, its place in sixteenths and its point on the picture.
export function readRoom(file){
  const n=new DataView(file).getUint32(0,true),room=JSON.parse(new TextDecoder().decode(new Uint8Array(file,4,n))),index=new Uint32Array(file,4+n,room.count),corners=new Int16Array(file,4+n+room.count*4),flat=new Float32Array(room.count*6);
  index.forEach((c,i)=>{for(let k=0;k<3;k++)flat[i*6+k]=corners[c*5+k]/16;});
  return {...room,index,corners,field:roomGround(room,each=>outline({data:flat,count:room.count},()=>0,1,each,2.4))};
}
// The same for each thing the player can build, about its own middle.
export const outlines=meshes=>Object.fromEntries(catalogue.map(k=>{const all=new Map();outline(meshes[k.id],()=>0,k.s||1,(x,z,up,stop)=>{const at=[Math.round(x/4)*4,Math.round(z/4)*4],key=at+'',old=all.get(key)||[0,0,0,0];all.set(key,[...at,Math.max(up,old[2]),Math.max(stop,old[3])]);});return [k.id,[...all.values()]];}));
export function make(phone,props){
  if(!land)shapeLand();const town=model(scenery,330),sown=plants(phone),meshes={...Object.fromEntries(Object.entries(things).map(([k,f])=>[k,model(f)])),...readProps(props)};
  return {land,town,walk:groundOf(town,sown),roof:roofOf(town),outlines:outlines(meshes),tops:Object.fromEntries(catalogue.map(k=>{const f=new Float32Array(meshes[k.id].data);let top=0;for(let i=1;i<meshes[k.id].count*6;i+=6)top=Math.max(top,f[i]);return [k.id,top*(k.s||1)];})),ground:model(terrain,640),beyond:model(beyond,2400),
    water:model(m=>m.quad([-40,-9,H+2600],[W+5000,-9,H+2600],[W+5000,-9,-2600],[-40,-9,-2600],{c:[0,0,0],mat:WATER})),
    meshes,plants:Object.fromEntries(Object.entries(sown).map(([k,v])=>[k,crowd(v)]))};
}
export const useLand=a=>{land=a;};
// Runs as a worker of its own, so that building the city or a room never holds up the page.
if(typeof WorkerGlobalScope!=='undefined')onmessage=async({data:{phone,room}})=>{
  try{
    const file=await fetch(new URL(room?`./journey-rooms/${room}.bin`:'./journey-props.bin',import.meta.url));if(!file.ok)throw Error(file.url);
    const bytes=await file.arrayBuffer(),all=room?readRoom(bytes):make(phone,bytes),field=all.field||all.walk;
    postMessage({room,all},[field.clear.buffer,field.tall.buffer,field.lift.buffer,...(room?[bytes]:[all.land.buffer,...[all.town,all.ground,all.beyond,all.water,...Object.values(all.meshes)].map(m=>m.data),...Object.values(all.plants).map(p=>p.data.buffer)])]);
  }catch(e){postMessage({room,error:e.message});}
};
