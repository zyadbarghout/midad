// Sculpts the people and the animals of the story game: heads, hands, clothes, hats, hair, beards, and the five beasts of bones.js. Writes reading-room/gharib/folk.bin.
//   node tools/gharib-folk.mjs [part…]      with names, only those parts are made again, the rest is kept
// Each part is a solid described by a distance function. Its surface is found on a grid, thinned out, and given normals, soft shade and bone weights.
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {fileURLToPath} from 'node:url';
import os from 'node:os';
import {LEAN,ARM,UPPER,LOWER,EYE,EYE_R,HEAD_Y,HAND,names,herd,herdNames,right} from '../reading-room/gharib/bones.js';
const OUT=new URL('../reading-room/gharib/folk.bin',import.meta.url);

// ---- small mathematics ----
const {hypot,abs,min,max,sin,cos,PI,sqrt,atan2,floor}=Math,lerp=(a,b,t)=>a+(b-a)*t,clamp=(v,a=0,b=1)=>min(b,max(a,v)),smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t);};
const smin=(a,b,k)=>{const h=max(k-abs(a-b),0)/k;return min(a,b)-h*h*k*.25;},smax=(a,b,k)=>-smin(-a,-b,k);
const ell=(x,y,z,cx,cy,cz,rx,ry,rz)=>{const a=(x-cx)/rx,b=(y-cy)/ry,c=(z-cz)/rz,k=hypot(a,b,c),q=hypot(a/rx,b/ry,c/rz);return q<1e-9?-min(rx,ry,rz):k*(k-1)/q;};
const cone=(x,y,z,ax,ay,az,bx,by,bz,ra,rb)=>{const ux=bx-ax,uy=by-ay,uz=bz-az,t=clamp(((x-ax)*ux+(y-ay)*uy+(z-az)*uz)/(ux*ux+uy*uy+uz*uz));return hypot(x-ax-ux*t,y-ay-uy*t,z-az-uz*t)-lerp(ra,rb,t);};
const box=(x,y,z,cx,cy,cz,hx,hy,hz,r)=>{const a=abs(x-cx)-hx+r,b=abs(y-cy)-hy+r,c=abs(z-cz)-hz+r;return hypot(max(a,0),max(b,0),max(c,0))+min(max(a,b,c),0)-r;};
const chain=(x,y,z,pts,k=0)=>{let d=1;for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],q=cone(x,y,z,a[0],a[1],a[2],b[0],b[1],b[2],a[3],b[3]);d=k?smin(d,q,k):min(d,q);}return d;};
const grid=(()=>{let s=9176;const a=new Float32Array(4096);for(let i=0;i<4096;i++){s=s*48271%2147483647;a[i]=s/2147483647;}return a;})();
const noise=(x,y,z=0)=>{const i=floor(x),j=floor(y),k=floor(z),f=x-i,g=y-j,h=z-k,u=f*f*(3-2*f),v=g*g*(3-2*g),w=h*h*(3-2*h),q=(a,b,c)=>grid[((a&15)+((b&15)<<4)+((c&15)<<8))&4095];const L=c=>lerp(lerp(q(i,j,c),q(i+1,j,c),u),lerp(q(i,j+1,c),q(i+1,j+1,c),u),v);return lerp(L(k),L(k+1),w);};
// A curve through [y, a, b, …] rows, highest first.
const table=rows=>y=>{if(y>=rows[0][0])return rows[0].slice(1);for(let i=1;i<rows.length;i++)if(y>=rows[i][0]){const a=rows[i-1],b=rows[i],t=(a[0]-y)/(a[0]-b[0]),s=t*t*(3-2*t)*.5+t*.5;return a.slice(1).map((v,k)=>lerp(v,b[k+1],s));}return rows.at(-1).slice(1);};
// Round ridges with sharp valleys between them: how hanging cloth folds.
const pleat=w=>abs(sin(PI*w))**.75;

// ---- the head, seen from its own middle (0,0,0 is between the eyes) ----
const ex=EYE[0],ey=EYE[1]-HEAD_Y,ez=EYE[2];
function skull(x,y,z){const X=abs(x);
  let d=ell(X,y,z,0,.046,-.017,.0835,.0945,.104);d=smin(d,ell(X,y,z,0,-.022,.016,.0665,.092,.079),.05);
  d=smin(d,cone(X,y,z,.046,-.066,.004,.013,-.107,.057,.027,.0205),.035);d=smin(d,ell(X,y,z,0,-.108,.066,.0185,.0135,.0145),.02);// jaw and chin
  d=smin(d,ell(X,y,z,.043,-.03,.0585,.0255,.0245,.021),.032);// cheeks
  d=smin(d,cone(X,y,z,.006,.029,.0855,.048,.031,.0705,.0095,.0085),.022);return d;}// brow
function face(x,y,z){const X=abs(x);let d=skull(x,y,z);
  d=smax(d,-ell(X,y,z,ex,ey+.001,ez+.0225,.0215,.0145,.014),.016);// sockets
  d=smin(d,hypot(X-ex,y-ey,z-ez)-EYE_R-.0024,.0085);// lids
  const u=(X-ex)*1.02,v=y-ey+.06*(X-ex),up=.0076*(1-(u/.0168)**2),lo=.0058*(1-(u/.0168)**2);// the almond between them
  d=smax(d,-smax(max(v-up,-v-lo)*.8,ez-z+.002,.002),.0022);
  let n=cone(X,y,z,0,.021,.0845,0,-.02,.1055,.0072,.0098);n=smin(n,ell(X,y,z,0,-.0265,.1075,.0112,.0098,.0108),.009);n=smin(n,ell(X,y,z,.0118,-.0298,.0955,.0074,.0068,.0092),.0075);d=smin(d,n,.0125);// nose
  d=smax(d,-ell(X,y,z,.0062,-.0368,.1025,.0034,.0036,.005),.0035);
  d=smin(d,ell(X,y,z,0,-.062,.0745,.0305,.0225,.0225),.02);// round the mouth
  d=smax(d,-cone(X,y,z,0,-.041,.1055,0,-.0485,.1025,.0022,.0032),.007);
  let up2=smin(ell(X,y,z,.0072,-.0532,.0955,.0135,.0052,.0072),ell(X,y,z,.0165,-.0565,.088,.0105,.004,.0068),.006),low=smin(ell(X,y,z,0,-.0705,.0925,.0145,.0058,.0078),ell(X,y,z,.013,-.0675,.0875,.0115,.0045,.0068),.007);
  d=smin(d,up2,.0045);d=smin(d,low,.0055);
  d=smax(d,-smax(ell(X,y,z,0,-.0612,.09,.0218,.0046,.03),.062-z,.003),.002);// the mouth stands a little open here; the jaw closes it
  let e=ell(X*.98+z*.2,y+z*.12,z,.0815,-.004,-.012,.0085,.0285,.0175);e=smax(e,-ell(X*.98+z*.2,y+z*.12,z,.0925,.001,-.007,.0075,.0175,.0105),.004);e=smin(e,ell(X,y,z,.0775,-.028,-.004,.0065,.009,.007),.006);d=smin(d,e,.006);// ears
  return d;}
const neck=(x,y,z)=>cone(x,y*1,z*.95,0,-.075,-.028,0,-.2,-.03,.0465,.0505);
const lipCut=(x,y,z)=>{const X=abs(x);if(z<.07)return -.02;const w=1-(X/.0275)**2;const top=-.0478-.0014*cos(X/.0072*PI)*smooth(.0144,.004,X)-.0075*(X/.0275)**2,bot=-.0765+.0125*(X/.0275)**2;return min(top-y,y-bot,(.0272-X)*.6)*1;};
const headW=p=>{const y=p[1]-HEAD_Y,X=abs(p[0]),z=p[2],q=p[0]>=0?'L':'R';const n=smooth(-.085,-.135,y)*(1-smooth(.045,.075,z)*smooth(-.13,-.1,y));
  let j=smooth(-.0595,-.0625,y)*smooth(-.02,.03,z);if(z<.06||X>.03)j=smooth(-.045,-.085,y)*smooth(-.03,.045,z);const c=max(0,1-hypot((X-.023)/.016,(y+.061)/.014,(z-.087)/.022))**.6*.85;
  return{neck:n,jaw:(1-n)*j*(1-c),['lip'+q]:(1-n)*c,head:(1-n)*(1-j)*(1-c)};};
const local=f=>(x,y,z)=>f(x,y-HEAD_Y,z);

// ---- the body under the clothes ----
const cA=cos(LEAN),sA=sin(LEAN);
// World to the frame of an arm that hangs down: [out from the arm, height below the shoulder, forward]
const toArm=(x,y,z)=>{const X=abs(x)-ARM[0],Y=y-ARM[1];return[X*cA+Y*sA,-X*sA+Y*cA,z-ARM[2]];};
const trunk=table([[1.5,.055,.054,-.014],[1.472,.066,.061,-.012],[1.449,.1,.073,-.01],[1.42,.143,.085,-.008],[1.385,.166,.096,-.004],[1.32,.174,.107,.002],[1.24,.171,.113,.006],[1.15,.16,.109,.005],[1.07,.153,.105,.003],[.97,.168,.119,-.002],[.88,.18,.133,-.004],[.7,.192,.15,-.002],[.45,.212,.176,0],[.22,.236,.202,0],[.08,.25,.216,0]]);
const tube=(x,y,z,rx,rz,cz)=>{const a=x/rx,b=(z-cz)/rz,k=hypot(a,b);return(k-1)*lerp(min(rx,rz),max(rx,rz),.35)*(k>1?1:.9);};
const around=(x,z)=>atan2(x,z);
// Cloth over the trunk and down to the hem, with folds that grow towards the hem.
function drape(x,y,z,{out=0,fold=.013,n=11,seed=0,wide=1}={}){const [rx,rz,cz]=trunk(y),th=around(x,z),low=smooth(1.02,.3,y),w=lerp(1,wide,low);
  const f=fold*low*(pleat(th/PI/2*n+.9*noise(th*1.6+9+seed,y*1.1+seed)+seed)-.55)+.0045*smooth(1.36,1.12,y)*smooth(.98,1.08,y)*(noise(th*2.2+y*6+seed,y*13)-.5)*2;return tube(x,y,z,rx*w+out,rz*w+out,cz)-f;}
function sleeve(x,y,z,{out=0,end=.485,cuff=.07,seed=0}={}){const [a,b,c]=toArm(x,y,z),t=-b/end,B=clamp(-b,-.02,end+.03),r=lerp(.066,.052,smooth(0,.24,B))+(cuff-.052)*smooth(.24,end,B)+out,th=atan2(a,c);
  const el=smooth(.13,.24,B)*smooth(.36,.27,B),f=.0052*(el*(pleat(B*30+.6*sin(th)+seed)-.5)*2+smooth(.3,.46,B)*(pleat(th/PI/2*6+noise(th*2+seed,B*9)*1.4)-.5)*1.6+.5*smooth(.0,.1,B)*(noise(th*2+seed,B*16)-.5)*2);
  return{d:max(hypot(a,c*.96,max(0,b)*1.35)-lerp(r,.043+out,smooth(-.09,.01,b))-f,(-b-end)),t,b,end,r};}
// A joint and its half-turned helper: t runs from 0 (all above the joint) to 1 (all below it).
const joint=(W,k,t,above,half,below)=>{W[above]=(W[above]||0)+k*max(0,1-2*t);W[half]=(W[half]||0)+k*(1-abs(2*t-1));W[below]=(W[below]||0)+k*max(0,2*t-1);};
// What part of the body moves each bit of cloth.
export function clothW(p){const [x,y,z]=p,q=x>=0?'L':'R',[a,b,c]=toArm(x,y,z),t=-b,r=hypot(a,c),W={};
  let arm=smooth(-.05,.085,t)*smooth(.112,.074,r)*smooth(.07,.135,abs(x));if(t>.16&&r<.15)arm=max(arm,smooth(.15,.115,r));arm=clamp(arm);
  const cl=(1-arm)*smooth(1.3,1.4,y)*smooth(.05,.15,abs(x))*.7;joint(W,max(0,2*arm-1),smooth(UPPER-.08,UPPER+.08,t),'arm'+q,'elbow'+q,'fore'+q);W['shoulder'+q]=1-abs(2*arm-1);arm=max(0,2*arm-1)+W['shoulder'+q]*.5;W['shoulder'+q]*=.5;W['clav'+q]=cl;let rest=1-arm-cl;
  const nk=smooth(1.445,1.485,y)*rest;W.neck=nk;rest-=nk;const u=smooth(.985,.77,y)*rest;rest-=u;if(u>0){const l=hypot(x,z*1.15)||1,sx=x/l,sz=z*1.15/l;const f=u*sz*sz,b=smooth(.62,.42,y),n=sz>0?'front':'back',L=smooth(-.03,.03,x);for(const [s,k] of [['L',L],['R',1-L]]){W[n+s]=f*k*(1-b);W[n+'Low'+s]=f*k*b;}W['flank'+q]=u*sx*sx*(1-b);W['flankLow'+q]=u*sx*sx*b;}
  const s1=smooth(.95,1.07,y),s2=smooth(1.07,1.2,y),s3=smooth(1.2,1.34,y);W.hips=rest*(1-s1);W.spine=rest*s1*(1-s2);W.rib=rest*s2*(1-s3);W.chest=rest*s3;return W;}
const legW=p=>{const q=p[0]>=0?'L':'R',h=smooth(.84,.97,p[1]),f=smooth(.13,.07,p[1]),t=smooth(.075,.125,p[2])*f,W={hips:h};joint(W,(1-h)*(1-f),smooth(.6,.4,p[1]),'leg'+q,'knee'+q,'shin'+q);W['foot'+q]=(1-h)*f*(1-t);W['toe'+q]=(1-h)*f*t;return W;};
const only=n=>()=>({[n]:1});
const hatW=p=>{const y=p[1]-HEAD_Y,n=smooth(-.07,-.16,y);if(!n)return{head:1};const w=clothW(p);const o={head:1-n};for(const k in w)o[k]=(o[k]||0)+w[k]*n;return o;};

// ---- what is worn ----
// Clothes are hollow. Seen from far they are made solid, because thin cloth cannot be simplified well.
let solid=false;const scoop=(d,...cuts)=>{if(!solid)for(const c of cuts)d=smax(d,c,.004);return d;};
const robe=(hem,o={})=>{const f=(x,y,z)=>{const D=drape(x,y,z,o),s=sleeve(x,y,z,o);let d=smin(D,s.d,.055);const H=hem+.008*sin(around(x,z)*2+1);
    d=smax(d,H-y,.006);d=smax(d,y-1.492,.008);return scoop(d,-smax(D+.011,y-hem-.2,.05),-max(hypot(...toArm(x,y,z).filter((_,i)=>i!==1))-s.r+.009,s.b+s.end-.05));};
  // [trim, inside]
  f.cut=(x,y,z)=>{const D=drape(x,y,z,o),s=sleeve(x,y,z,o),arm=hypot(...toArm(x,y,z).filter((_,i)=>i!==1));const on=s.t>.55&&arm<s.r+.02;return[on?.034-(s.b+s.end):max(.04-(y-hem),-.3),on?s.r-.0055-arm:y<hem+.25?-(D+.0055):-.03];};return f;};
const coatOpen=table([[1.5,.058],[1.45,.05],[1.36,.042],[1.2,.046],[1.0,.058],[.7,.082],[.4,.108],[.1,.13]]);
const coat=(hem,o={})=>{const O={out:.017,fold:.017,n:9,seed:3,cuff:.094,end:.455,wide:1.05,...o};const open=(x,y,z)=>max(abs(x)-coatOpen(y)[0]*(o.open||1),-z);
  const body=(x,y,z)=>drape(x,y,z,O)-.014*smooth(.13,.04,abs(y-1.06));// room for the sash under it
  const f=(x,y,z)=>{const T=body(x,y,z),D=smin(T,sleeve(x,y,z,O).d,.055),s=sleeve(x,y,z,O);let d=smax(D,hem+.01*sin(around(x,z)*2)-y,.005);d=smax(d,y-1.497,.006);d=scoop(d,-(T+.0155),-(hypot(...toArm(x,y,z).filter((_,i)=>i!==1))-s.r+.0125+max(0,s.b+s.end-.03)*.55));d=smax(d,-open(x,y,z),.006);
    const rim=hypot(max(0,abs(open(x,y,z)-.006)-.004),max(0,abs(T+.002)-.004))-.0045;if(y>hem+.01&&y<1.485&&z>0)d=smin(d,rim,.006);return d;};
  f.cut=(x,y,z)=>{const s=sleeve(x,y,z,O),D=body(x,y,z),arm=hypot(...toArm(x,y,z).filter((_,i)=>i!==1)),on=s.t>.55&&arm<s.r+.02;return[on?.036-(s.b+s.end):max(.034-(y-hem),z>0?.026-open(x,y,z):-.03,y>1.4?y-1.478:-.03),on?s.r-.0055-arm:-(D+.0075)];};return f;};
const sash=(x,y,z)=>{const [rx,rz,cz]=trunk(y),th=around(x,z),mid=1.068+.012*sin(th+.6);let d=max(tube(x,y,z,rx+.0145,rz+.0145,cz)-.0045*(pleat((y+.012*sin(th*2+1))*46+.4*th)-.5)*2,0);d=hypot(d,max(0,abs(y-mid)-.031))-.006;d=smax(d,-(tube(x,y,z,rx-.004,rz-.004,cz)),.004);
  d=smin(d,ell(x,y,z,-.062,1.064,trunk(1.064)[1]+.02,.024,.027,.018),.014);for(const [X,L,s] of [[-.05,.3,0],[-.084,.23,2]]){const k=clamp((1.05-y)/L),Z=trunk(y)[1]+trunk(y)[2]+.02+.012*k-(X+.0)*0-abs(X)*.12,w=.014+.013*k;d=smin(d,box(x+.02*k*(s?1:-.3),y,z-.003*sin(x*260+s),X,1.05-L/2,Z,w,L/2,.0058,.005),.008);}return d;};
sash.cut=(x,y,z)=>[y<1.0?max(.026-(y-(x<-.067?.82:.75)),-.03):-.03,-.03];
const trousers=(x,y,z)=>{const X=abs(x);let d=chain(X,y,z,[[.075,.95,0,.08],[.088,.72,0,.076],[.092,.5,.006,.068],[.092,.27,.0,.069],[.092,.15,-.008,.057],[.092,.1,-.01,.045]],.03);const th=atan2(X-.092,z);d-=.006*smooth(.5,.18,y)*(pleat(th/PI/2*7+.8*noise(th+3,y*7))-.5)*2+.004*(pleat(y*26+sin(th))-.5)*smooth(.62,.52,y)*smooth(.38,.46,y)*2;return smax(d,y-.76,.01);};
trousers.cut=(x,y)=>[.022-abs(y-.115),-.03];
const shoe=(x,y,z)=>{const X=x-.092;let d=smin(ell(X,y,z,0,.046,-.035,.0385,.05,.05),ell(X,y,z,.002,.038,.045,.0415,.04,.08),.04);d=smin(d,ell(X,y,z,.004,.031,.112,.0415,.0305,.052),.035);d=smin(d,cone(X,y,z,.003,.032,.15,.002,.047,.183,.017,.006),.03);d=smin(d,cone(X,y,z,0,.08,-.014,0,.155,-.012,.044,.047),.025);d=smax(d,.002-y,.004);d=smax(d,y-.158,.006);return smin(d,smax(box(X,y,z,.002,.009,.045,.047,.009,.125,.006),ell(X,y,z,.002,.01,.045,.048,.09,.128),.004),.003);};
shoe.cut=(x,y,z)=>[y-.14+.012*sin(z*30),.0155-y];
const hand=(x,y,z)=>{const [a,b0,c]=toArm(x,y,z),k=1.06,A=a/k,B=(b0+UPPER+LOWER)/k,C=c/k;let d=cone(A,B,C*.9,0,.13,0,0,-.01,0,.031,.0225);d=smin(d,box(A,B,C,-.001,-.05,.0,.0135,.0425,.036,.013),.022);d=smin(d,ell(A,B,C,-.007,-.04,.022,.014,.03,.017),.014);
  for(const [z0,L,s] of [[.0285,.066,.004],[.0098,.074,.001],[-.0092,.069,-.002],[-.0272,.055,-.006]])d=smin(d,chain(A,B,C,[[0,-.082,z0,.0098],[-.004,-.082-L*.5,z0+s,.0088],[-.0165,-.082-L*.93,z0+s*1.4,.0076]],.004),.0052);
  d=smin(d,chain(A,B,C,[[-.006,-.018,.026,.0125],[-.013,-.052,.05,.0108],[-.02,-.083,.0555,.0088]],.006),.011);return d*k;};
// The forearm turns with the palm, a little more the nearer to the hand. The first finger and the thumb move by themselves.
const handW=p=>{const [,b0,c0]=toArm(...p),B=(b0+UPPER+LOWER)/HAND.k,C=c0/HAND.k,h=smooth(.03,-.012,B),W={foreL:(1-h)*smooth(.02,.12,B),wristL:(1-h)*smooth(.12,.02,B)};
  const th=smooth(-.004,.004,C-lerp(.0275,.0425,smooth(-.03,-.085,B)))*smooth(-.008,-.03,B),first=smooth(.0172,.0212,C)*(1-th),k=h*(1-th),f=smooth(-.066,-.094,B),t=smooth(-.106,-.128,B);
  W.handL=k*(1-f);W.indexL=k*f*first*(1-t);W.indexTipL=k*f*first*t;W.fingL=k*f*(1-first)*(1-t);W.tipL=k*f*(1-first)*t;const j=smooth(-.04,-.064,B);W.thumbL=h*th*(1-j);W.thumbTipL=h*th*j;return W;};

// ---- on the head ----
const lines=(x,y,z,n,a)=>a*(pleat(n)-.5)*2;
const cap=(x,y,z)=>{const k=clamp((y-.05)/.1);let d=tube(x,y,z,lerp(.0945,.086,k),lerp(.1135,.104,k),-.016);d=smax(d,y-.146-.012*(1-hypot(x,z+.016)/.09),.028);d=smax(d,.047+.16*max(0,-z)*.12-y,.004);return d-.0014*(pleat(around(x,z)*7)-.5);};
cap.cut=(x,y)=>[.022-(y-.047),.0005-(y-.0475)];
const turban=(x,y,z)=>{let d=ell(x,y,z,0,.1,-.016,.092,.088,.106);const wraps=[[.066,.0935,.019,.12],[.081,.1005,.0205,-.24],[.099,.1005,.021,.3],[.118,.096,.021,-.22],[.136,.084,.021,.24],[.151,.066,.02,-.16],[.163,.042,.02,.08]];
    wraps.forEach(([Y,R,r,tilt],i)=>{const a=tilt*(i%2?1:-1)*.6+.12,yy=y-Y-z*tan(-.1)-x*a,zz=(z+.016)*.875,q=hypot(x,zz)-R,phi=atan2(yy,q),th=atan2(x,zz),e=hypot(q/1.05,yy/1.22)-r-.0021*(pleat(phi*.8+th*.35+i*.4+.35*noise(th*1.5+i*3,i))-.5)*2-.003*(noise(th*1.4+i*3,i)-.5);d=smin(d,e,.0022);});return d;},tan=Math.tan;
const tailCloth=(x,y,z)=>{const k=clamp((.06-y)/.36),Z=-.118-.05*smooth(0,.35,k)+.03*k;return box(x-.012*sin(y*18),y,z-.0045*sin(x*170+y*9),0,-.11,Z,.026+.014*k,.17,.0072,.006);};
const wrapFace=(x,y,z)=>{const w=y>-.018?.0715:.0665;return max((hypot(x/w,(y+.018)/(y>-.018?.079:.088))-1)*.07,.0-z);};
const hijab=(x,y,z)=>{const X=abs(x);let d=ell(x,y,z,0,.037,-.02,.0985,.114,.123);d=smin(d,ell(x,y,z,0,-.062,.002,.087,.088,.098),.05);d=smin(d,cone(x,y,z*.94,0,-.12,-.006,0,-.2,-.01,.077,.09),.04);
  const Y=y+HEAD_Y,th=around(x,z),[rx,rz,cz]=trunk(min(Y,1.43)),drop=smooth(1.47,1.4,Y);let c=tube(x,y,z,rx+.02+.012*drop,rz+.022+.012*drop,cz+.004)-.0085*smooth(1.45,1.3,Y)*(pleat(th/PI/2*10+.8*noise(th*2,Y*4))-.5)*1.6;c=smax(c,1.235+.045*cos(th*1+.35)*-1+.02*sin(th*3)-Y,.008);c=smax(c,Y-1.475,.03);
  const R=hypot(x+.012,y+.105),fan=atan2(x+.012,-(y+.105));d-=.0042*(pleat(fan*2.6+R*9+.5*noise(x*18,y*18))-.5)*2*smooth(-.03,-.1,y)*smooth(-.06,.03,z)+.0024*(pleat(y*26+X*13)-.5)*2*smooth(.06,.0,z)*smooth(-.1,.02,y)+.003*(pleat(y*30-x*20)-.5)*smooth(-.1,-.13,y);
  d=smin(d,c,.042);return smax(scoop(d,-smax(c+.012,Y-1.33,.03)),-wrapFace(x,y,z),.0065);};
hijab.cut=(x,y,z)=>{const Y=y+HEAD_Y,th=around(x,z),[rx,rz,cz]=trunk(min(Y,1.43));return[max(z>.015&&y>-.02?.0105-wrapFace(x,y,z):-.03,Y<1.32?.022-(Y-(1.235-.045*cos(th+.35)+.02*sin(th*3))):-.03),Y<1.32?-(tube(x,y,z,rx+.032,rz+.034,cz+.004)+.007):-.03];};
const kefW=table([[.15,.02,.02,-.015],[.137,.074,.078,-.016],[.1,.0965,.112,-.017],[.05,.102,.12,-.018],[-.02,.106,.119,-.022],[-.09,.12,.113,-.028],[-.16,.155,.11,-.03],[-.22,.19,.12,-.024],[-.3,.203,.134,-.016],[-.42,.206,.144,-.012]]);
const keffiyeh=(x,y,z)=>{const [rx,rz,cz]=kefW(y),th=around(x,z),lo=smooth(.03,-.2,y);let d=tube(x,y,z,rx,rz,cz)-lo*.0105*(pleat(th/PI/2*13+1.1*noise(th*2+4,y*5))-.5)*1.7-.0016*(pleat(th*4)-.5)*(1-lo);d=smax(d,y-.148,.02);const back=smooth(.4,-.9,cos(th));d=smax(d,-.33-.1*back+.02*sin(th*5)-y,.006);
  const gap=.0735+max(0,-.05-y)*.42;d=smax(d,-max(abs(x)-gap-.006*sin(y*60),-(z+.012-max(0,-.1-y)*.4),y-.056+.12*x*x*20),.007);return scoop(d,-tube(x,y,z,rx-.016,rz-.016,cz));};
keffiyeh.cut=(x,y,z)=>{const [rx,rz,cz]=kefW(y),th=around(x,z);return[max(.02-(y+.33+.1*smooth(.4,-.9,cos(th))-.02*sin(th*5)),-.03),-(tube(x,y,z,rx,rz,cz)+.009)];};
const agal=(x,y,z)=>{let d=1;for(const [Y,R] of [[.088,.101],[.1025,.0985]]){const yy=y-Y+.1*(z+.016),q=hypot(x,(z+.016)*.86)-R;d=smin(d,hypot(q,yy)-.0075-.0009*sin(around(x,z)*42+yy*300),.003);}return d;};
// Hair grows in locks that lie along the skull.
const locks=(()=>{const L=[];for(let i=0;i<120;i++){const t=(i+.5)/120,yy=1-1.42*t,r=sqrt(max(0,1-yy*yy)),a=i*2.39996,v=[sin(a)*r,yy,cos(a)*r];const p=[v[0]*.082,.046+v[1]*.094,-.017+v[2]*.103];if(p[2]>.052&&p[1]<.1||p[2]>.02&&p[1]<.045||p[1]<-.035)continue;
  let f=[v[0]*.9+.42,-.22-.75*(1-yy),v[2]*.5+(p[1]>.09?.75:p[2]<0?-.35:.1)];const n=f[0]*v[0]+f[1]*v[1]+f[2]*v[2];f=f.map((c,k)=>c-n*v[k]);const l=hypot(...f)||1,s=.038+.02*grid[i*7];const lift=p[1]>.1?.0145:.0075;L.push([p.map((c,k)=>c+v[k]*.002),p.map((c,k)=>c+v[k]*lift+f[k]/l*s*.55),p.map((c,k)=>c+v[k]*(lift*.35)+f[k]/l*s-(k===1?.004:0)),.0135+.004*grid[i*3]]);}return L;})();
const hairline=(x,y,z)=>{const X=abs(x);const front=.0775-.02*smooth(.02,.055,X)-.012*(1-smooth(0,.03,abs(x+.02))),side=X>.05?lerp(front,-.012,smooth(.052,.03,z)):front,s=z>.03?lerp(side,front,smooth(.03,.06,z)):lerp(-.05,.012,smooth(-.05,.012,z)*smooth(-.09,.0,z));return s-y;};
const hair=(x,y,z)=>{let d=smax(skull(x,y,z)-.0085,hairline(x,y,z),.008);for(const [a,b,c,r] of locks){const m=hypot(x-b[0],y-b[1],z-b[2]);if(m>.075){d=min(d,max(d,0)<.0001?d:max(d,m-.045));continue;}d=smin(d,chain(x,y,z,[[...a,r],[...b,r*.78],[...c,.0025]]),.0062);}return d;};
const hairLow=(x,y,z)=>smax(skull(x,y,z)-.0055-.0016*(pleat(around(x,z)*9+y*20)-.5)*2,max(hairline(x,y,z),y-.068),.006);
const beardLine=X=>X<.012?-.0815:X<.032?lerp(-.0815,-.058,smooth(.012,.032,X)):lerp(-.058,.0,smooth(.034,.078,X));
const strands=(x,y,z,a)=>a*(pleat(around(x,z-.01)*8.5+y*16+1.2*noise(x*30,y*30,z*30))-.5)*2;
const jawHair=(x,y,z,t)=>{const X=abs(x);let d=skull(x,y,z)-t*smooth(.0,-.05,y)-.004-strands(x,y,z,.0017);d=smax(d,y-beardLine(X),.01);return smax(d,-z-.004+max(0,-y-.05)*.6,.012);};
const mane=(L,tip,n,seed,w=1)=>{const K=[];for(let i=0;i<n;i++){const u=(i+.5)/n*2-1,row=i%3,a=u*1.32,X=sin(a)*.064*w,Z=.02+cos(a)*.052+(row===1?-.02:0),Y=-.094+.05*abs(u)**1.7,g=grid[i*13+seed],len=L*(1-.52*abs(u)**1.5)*(.86+.24*g)*(row===2?.72:1);K.push([[X,Y,Z,.0185],[X*.86+(g-.5)*.012,Y-len*.42,Z+.012,.0165],[X*.5+(g-.5)*.02+tip*.2,Y-len*.78,Z+.008,.0095],[X*.3+(g-.5)*.022+tip,Y-len,Z+.002,.0018]]);}return K;};
const beard=(t,K)=>(x,y,z)=>{let d=jawHair(x,y,z,t);for(const k of K)d=smin(d,chain(x,y,z,k,.006)-strands(x,y,z,.0011),.0085);return d;};
const goat=(x,y,z)=>{let d=smax(jawHair(x,y,z,.008),abs(x)-.02,.012);for(const k of [[[0,-.1,.071,.0165],[.002,-.128,.078,.0125],[-.002,-.155,.078,.006],[.004,-.176,.072,.0015]],[[.011,-.098,.066,.0125],[.009,-.125,.071,.009],[.002,-.148,.072,.002]],[[-.011,-.098,.066,.0125],[-.009,-.125,.071,.009],[-.002,-.15,.072,.002]]])d=smin(d,chain(x,y,z,k,.006),.008);const X=abs(x);return smin(d,chain(X,y,z,[[.0285,-.056,.086,.0035],[.027,-.075,.079,.0042],[.0175,-.094,.077,.006]],.004),.005)-strands(x,y,z,.0009);};
const moustache=(curl)=>(x,y,z)=>{const X=abs(x);let d=chain(X,y,z,curl?[[.001,-.0425,.1045,.0042],[.0125,-.0465,.103,.0066],[.027,-.0535,.094,.0052],[.0395,-.05,.083,.0032],[.0445,-.0415,.079,.0014]]:[[.001,-.0425,.1045,.0042],[.0125,-.0465,.102,.0068],[.026,-.0545,.0935,.0056],[.0355,-.068,.0835,.0022]],.006);return d-.0008*(pleat(X*160+y*90)-.5)*2;};
const brow=(x,y,z)=>{const X=abs(x)-.0355,Y=y-(.0335-9*X*X+.05*X),t=clamp((X+.0215)/.043);const h=lerp(.0048,.0018,t);return smax(smax(skull(x,y,z)-.0052,-(skull(x,y,z)+.002),.001),smax(abs(Y)-h,abs(X)-.0225,.004),.0022)-.0005*(pleat(X*220+Y*120)-.5);};
const scarf=(x,y,z)=>{let d=1;for(const [Y,R,r,tx,tz] of [[1.462,.079,.0225,.1,.28],[1.488,.069,.0205,-.16,.2]]){const yy=y-Y+tz*(z+.01)*.6-tx*x,q=hypot(x,(z+.012)*.94)-R,phi=atan2(yy,q),th=around(x,z);d=smin(d,hypot(q/1.12,yy)-r-.0026*(pleat(phi*1.9+th*.7)-.5)*2-.003*(noise(th*2.2,Y*9)-.5)*2,.007);}return smin(d,ell(x,y,z,.03,1.447,.077,.02,.018,.016),.012);};
const scarfTail=(x,y,z)=>{let d=1;for(const [X,L,s] of [[-.03,.62,0],[.035,.5,2]]){const k=clamp((1.46-y)/L),Z=-.094-.115*smooth(0,.4,k)-.02*k;d=min(d,box(x-X-.014*sin(y*9+s)-X*.5*k,y,z-.0068*sin((x-X)*120+s+y*7),0,1.46-L/2,Z,.026+.016*k,L/2,.0082,.007));}return d;};
scarfTail.cut=(x,y)=>[max(.03-abs(y-(x<.0?.885:1.005)),-.03),-.03];
const tailW=p=>{const a=smooth(1.45,1.32,p[1]),b=smooth(1.12,.95,p[1]);return{chest:1-a,cape:a*(1-b),tail:a*b};};
const bag=(x,y,z)=>{const a=(z-.01)*cos(.25)-(x+.215)*sin(.25),b=(x+.215)*cos(.25)+(z-.01)*sin(.25);let d=box(b,y,a,0,.865,0,.034,.088,.098,.022);d=smin(d,box(b,y,a,-.012,.902,0,.029,.056,.104,.016),.004);const pts=[[-.2,.94,.04],[-.165,1.03,.095],[-.09,1.17,.128],[-.012,1.31,.122],[.062,1.415,.088],[.098,1.462,.016],[.085,1.45,-.05],[.03,1.36,-.103],[-.06,1.2,-.112],[-.15,1.03,-.09],[-.2,.94,-.03]];let s=1;for(let i=1;i<pts.length;i++){const p=pts[i-1],q=pts[i];s=min(s,cone(x,y,z,...p,...q,.0095,.0095));}return smin(d,s,.004);};
bag.cut=(x,y,z)=>{const b=(x+.215)*cos(.25)+(z-.01)*sin(.25);return[y<1&&b<-.02?.0105-hypot(y-.862,(z-.01)*cos(.25)-(x+.215)*sin(.25)):-.03,-.03];};
const bagW=p=>{const k=smooth(.93,1.02,p[1]),w=clothW(p),o={hips:1-k};for(const n in w)o[n]=(o[n]||0)+w[n]*k;return o;};

// ---- the parts: solid, box, grid step, triangles near and far, bone weights ----
const HB=[[-.1,-.215,-.14],[.1,.155,.13]],up=b=>b.map(([x,y,z])=>[x,y+HEAD_Y,z]),jaws=p=>{const w=headW(p),y=p[1]-HEAD_Y;if(y<-.1){const k=smooth(-.1,-.24,y)*.35;return{jaw:.75*(1-k),head:.25*(1-k),chest:k};}return{jaw:w.jaw+(w.lipL||0)*.5+(w.lipR||0)*.5+w.neck*.6,head:w.head+w.neck*.4+(w.lipL||0)*.5+(w.lipR||0)*.5};};
const onHead=(f,b,h,t,w=only('head'))=>{const g=local(f);if(f.cut)g.cut=local(f.cut);return[g,up(b),h,t,w];};
const headF=(x,y,z)=>smin(face(x,y,z),neck(x,y,z),.03);headF.cut=(x,y,z)=>[lipCut(x,y,z),z<.0985&&z>.055&&y>-.0675&&y<-.0555&&abs(x)<.021?ell(abs(x),y,z,0,-.0612,.07,.0222,.0055,.0265)*-1:-.03];
const browW=p=>({[p[0]>0?'browL':'browR']:1});
export const parts={
  head:[...onHead(headF,HB,.0022,[4600,1100],headW),p=>{const y=p[1]-HEAD_Y,X=abs(p[0]);return p[2]<.03?1:1+7*max(0,1-hypot((X-ex)/.028,(y-ey)/.02))+5*max(0,1-hypot(X/.034,(y+.061)/.024))+2.5*max(0,1-hypot(X/.022,(y+.028)/.02));}],
  brow:onHead(brow,[[-.07,.0,.02],[.07,.06,.115]],.0014,[320,90],browW),
  hand:[hand,[[.4,.78,-.06],[.62,1.12,.085]],.0021,[1300,260],handW],
  shoe:[shoe,[[.03,-.01,-.1],[.155,.17,.2]],.0032,[620,150],legW],
  trousers:[trousers,[[-.22,.08,-.13],[.22,1,.13]],.006,[1100,260],legW],
  robeLong:[robe(.105),[[-.66,.08,-.27],[.66,1.52,.27]],.0072,[5200,1150],clothW],
  robeShort:[robe(.43,{fold:.017,n:10,seed:5,wide:1.03}),[[-.66,.4,-.24],[.66,1.52,.24]],.0066,[4400,1000],clothW],
  coat:[coat(.16),[[-.68,.13,-.3],[.68,1.52,.3]],.0068,[6400,1300],clothW],
  coatWide:[coat(.16,{open:1.7,seed:8}),[[-.68,.13,-.3],[.68,1.52,.3]],.0068,[6000,1250],clothW],
  sash:[sash,[[-.2,.72,-.16],[.2,1.13,.2]],.0036,[1500,320],clothW],
  cap:onHead(cap,[[-.12,.03,-.15],[.12,.17,.12]],.0036,[700,420]),
  turban:onHead(turban,[[-.15,.02,-.17],[.15,.2,.14]],.0032,[2600,560]),
  tailCloth:onHead(tailCloth,[[-.07,-.3,-.2],[.07,.08,-.08]],.003,[420,110],p=>{const k=smooth(1.68,1.45,p[1]);return{head:1-k*.8,chest:k*.8};}),
  hijab:onHead(hijab,[[-.26,-.5,-.2],[.26,.17,.22]],.0044,[4600,950],hatW),
  keffiyeh:onHead(keffiyeh,[[-.25,-.47,-.2],[.25,.17,.2]],.0042,[4200,900],hatW),
  agal:onHead(agal,[[-.13,.05,-.15],[.13,.14,.12]],.0024,[900,200]),
  hair:onHead(hair,[[-.128,-.08,-.17],[.128,.18,.12]],.0026,[3400,700]),
  hairLow:onHead(hairLow,[[-.11,-.08,-.15],[.11,.08,.1]],.003,[900,200]),
  short:onHead(beard(.0085,[]),[[-.1,-.16,-.04],[.1,.03,.12]],.0026,[1500,340],jaws),
  long:onHead(beard(.012,mane(.15,0,19,40)),[[-.1,-.32,-.04],[.1,.03,.13]],.0028,[2600,520],jaws),
  huge:onHead(beard(.016,mane(.235,.004,25,90,1.14)),[[-.12,-.42,-.04],[.12,.03,.14]],.0031,[3200,620],jaws),
  goat:onHead(goat,[[-.06,-.2,.03],[.06,-.03,.12]],.0019,[1000,240],jaws),
  moustache:onHead(moustache(false),[[-.06,-.08,.06],[.06,-.025,.12]],.0016,[520,130]),
  curled:onHead(moustache(true),[[-.06,-.08,.06],[.06,-.025,.12]],.0016,[560,130]),
  scarf:[scarf,[[-.13,1.41,-.13],[.13,1.54,.12]],.0032,[1500,320],p=>({chest:.75,neck:.25})],
  scarfTail:[scarfTail,[[-.13,.8,-.27],[.13,1.49,-.07]],.0038,[900,200],tailW],
  bag:[bag,[[-.29,.75,-.14],[.13,1.5,.16]],.0036,[1500,340],bagW]};

// ---- animals: flesh round the bones, softly joined, and each bit of skin follows the bones it lies on ----
for(const [kind,a] of Object.entries(herd)){const u=1/a.big,segs=a.flesh.map(s=>[s[0],...s.slice(1,9).map(v=>v*u),s[9]||1]),near=(s,x,y,z)=>{const q=s[9];return cone(x/q,y,z,s[1]/q,s[2],s[3],s[5]/q,s[6],s[7],s[4]/q,s[8]/q)*q;},trunk=/^(hips|loin|chest|neck1)$/;
  const body=(x,y,z)=>{const X=abs(x);let d=9;for(const s of segs)d=smin(d,near(s,s[1]||s[5]?X:x,y,z),min(s[4],s[8])*(/1$/.test(s[0])?.9:.5)+.004*u);if(kind==='camel')d=smin(d,ell(x,y,z,0,.97,-.09,.09,.13,.17),.09);
    if(a.wool&&d<.1&&y>.3){const k=smooth(.52,.4,z)*smooth(.33,.42,y);d-=k*a.wool*(noise(x*17+3,y*17+5,z*17+9)*1.5-.35);}return max(d,-y);};
  const [nx,ny,nz,nr]=a.nose.map(v=>v*u),foot=segs.find(s=>s[0]==='fl4')[2]*.55,tail=segs.find(s=>s[0]==='tail3'),mane=kind==='donkey'?(x,y,z)=>min(.024-abs(x),(y-.98-(z-.36)*1.03)*.7-.05,.76-z,z-.2):()=>-1;
  body.cut=(x,y,z)=>[max(a.wool?max(.3-y,z-.5):foot-y,nr-hypot(x-nx,y-ny,z-nz),kind==='cat'?-1:tail[8]*1.5-hypot(x-tail[5],y-tail[6],z-tail[7]),mane(x,y,z),kind==='goat'?min(y-.94,.4-z+.05):-1,kind==='camel'?y-1.06:-1),
    kind==='donkey'?max(.105-hypot(x-nx,y-ny,z-nz),.765-y-max(0,abs(z)-.25)*2):kind==='cat'?max(.03-hypot(x,y-.272*2,z-.245*2),.33-y-max(0,abs(z)-.12)*2-(y<.2?1:0),y<.05?.05-y:-1):-1];
  const weigh=only=>p=>{const W={};for(const s of segs){if(only&&!only.test(s[0]))continue;const n=p[0]<0?right(s[0]):s[0],r=max(.004,lerp(s[4],s[8],.5)),q=max(.25,1+near(s,abs(p[0]),p[1],p[2])/r);W[n]=max(W[n]||0,q**-7);}return W;};
  const lo=[9,0,9],hi=[-9,-9,-9];for(const s of segs)for(const o of [1,5])for(let i=0;i<3;i++){lo[i]=min(lo[i],s[o+i]-s[o+3]-.05);hi[i]=max(hi[i],s[o+i]+s[o+3]+.05);}lo[0]=-hi[0];lo[1]=-.02;if(kind==='camel')hi[1]=1.16;
  parts['beast-'+kind]=[body,[lo,hi],(hi[2]-lo[2])/190,[kind==='camel'?4200:kind==='sheep'?3600:2800],weigh(),p=>p[2]>nz-nr*4||abs(body.cut(...p)[0])<.02*u?3:1];
  if(kind==='camel'){const line=(x,z)=>.7+.05*cos(z*9),rug=(x,y,z)=>smax(smax(body(x,y,z)-.017,line(x,z)-y,.02),abs(z+.075)-.19,.02);
    const seat=(x,y,z)=>{let d=rug(x,y,z);d=smin(d,ell(x,y,z,0,1.075,-.05,.105,.035,.15),.04);const X=abs(x);d=smin(d,chain(X,y,z,[[.05,1.0,.085,.013],[.012,1.13,.11,.013],[0,1.155,.112,.018]]),.012);return smin(d,chain(X,y,z,[[.06,1.0,-.19,.013],[.014,1.15,-.225,.013],[0,1.18,-.23,.018]]),.012);};
    seat.cut=(x,y,z)=>[max(line(x,z)+.032-y,y-1.125),-1];
    const packs=(x,y,z)=>{const X=abs(x);let d=smin(box(X,y,z,.205,.76,-.165,.045,.1,.075,.035),box(X,y,z,.2,.77,.0,.038,.075,.06,.03),.012);return min(d,smax(abs(body(x,y,z)-.022)-.006,max(abs(z+.165)-.012,.8-y),.005));};
    packs.cut=(x,y,z)=>[min(y-.79+abs(z+.165)*.25,.235-abs(x)+.05),-1];
    const B=[[-.28,.6,-.33],[.28,1.27,.17]];parts['beast-saddle']=[seat,B,.0052,[2600],weigh(/hips|loin|chest/),p=>abs(seat.cut(...p)[0])<.012?4:1];parts['beast-packs']=[packs,B,.0052,[1600],weigh(/hips|loin|chest/)];}}

// ---- from solid to surface ----
export function surface(f,[lo,hi],h){const n=lo.map((v,i)=>Math.ceil((hi[i]-v)/h)+1),[nx,ny,nz]=n,F=new Float32Array(nx*ny*nz),at=(i,j,k)=>i+nx*(j+ny*k),B=5;
  for(let K=0;K<nz;K+=B)for(let J=0;J<ny;J+=B)for(let I=0;I<nx;I+=B){const m=f(lo[0]+(I+B/2)*h,lo[1]+(J+B/2)*h,lo[2]+(K+B/2)*h),far=abs(m)>B*h*1.9;for(let k=K;k<min(nz,K+B);k++)for(let j=J;j<min(ny,J+B);j++)for(let i=I;i<min(nx,I+B);i++)F[at(i,j,k)]=far?m:f(lo[0]+i*h,lo[1]+j*h,lo[2]+k*h);}
  const id=new Int32Array(nx*ny*nz).fill(-1),P=[],T=[];
  for(let k=0;k<nz-1;k++)for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){let c=0,sx=0,sy=0,sz=0;const v=[];for(let q=0;q<8;q++)v.push(F[at(i+(q&1),j+(q>>1&1),k+(q>>2))]);for(let q=0;q<8;q++)for(const b of [1,2,4])if(!(q&b)&&(v[q]<0)!==(v[q|b]<0)){const t=v[q]/(v[q]-v[q|b]);sx+=(q&1)+(b===1?t:0);sy+=(q>>1&1)+(b===2?t:0);sz+=(q>>2)+(b===4?t:0);c++;}if(c){id[at(i,j,k)]=P.length/3;P.push(lo[0]+(i+sx/c)*h,lo[1]+(j+sy/c)*h,lo[2]+(k+sz/c)*h);}}
  const quad=(a,b,c,d,flip)=>{if(a<0||b<0||c<0||d<0)return;flip?T.push(a,c,b,a,d,c):T.push(a,b,c,a,c,d);};
  for(let k=1;k<nz-1;k++)for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){const s=F[at(i,j,k)]<0;if(s!==F[at(i+1,j,k)]<0)quad(id[at(i,j-1,k-1)],id[at(i,j,k-1)],id[at(i,j,k)],id[at(i,j-1,k)],!s);if(s!==F[at(i,j+1,k)]<0)quad(id[at(i-1,j,k-1)],id[at(i-1,j,k)],id[at(i,j,k)],id[at(i,j,k-1)],!s);if(s!==F[at(i,j,k+1)]<0)quad(id[at(i-1,j-1,k)],id[at(i,j-1,k)],id[at(i,j,k)],id[at(i-1,j,k)],!s);}
  return{P:Float64Array.from(P),T:Int32Array.from(T)};}
const grad=(f,x,y,z,e)=>{const g=[f(x+e,y,z)-f(x-e,y,z),f(x,y+e,z)-f(x,y-e,z),f(x,y,z+e)-f(x,y,z-e)],l=hypot(...g)||1;return[g[0]/l,g[1]/l,g[2]/l,l/2/e];};
const settle=(f,P,h,n=2)=>{for(let q=0;q<n;q++)for(let i=0;i<P.length;i+=3){const d=f(P[i],P[i+1],P[i+2]);if(abs(d)<1e-6)continue;const g=grad(f,P[i],P[i+1],P[i+2],h*.4),s=clamp(d/max(.35,g[3]),-h*.7,h*.7);P[i]-=g[0]*s;P[i+1]-=g[1]*s;P[i+2]-=g[2]*s;}};
// Takes away the edges that matter least until few enough triangles are left.
function thin({P,T},goal,care){const nv=P.length/3,Q=new Float64Array(nv*10),alive=new Uint8Array(T.length/3).fill(1),ring=Array.from({length:nv},()=>new Set()),ver=new Int32Array(nv);let left=T.length/3;
  const im=care?Float64Array.from({length:nv},(_,i)=>care([P[i*3],P[i*3+1],P[i*3+2]])):null;const nrm=(a,b,c)=>{const ux=P[b*3]-P[a*3],uy=P[b*3+1]-P[a*3+1],uz=P[b*3+2]-P[a*3+2],vx=P[c*3]-P[a*3],vy=P[c*3+1]-P[a*3+1],vz=P[c*3+2]-P[a*3+2];return[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx];};
  for(let t=0;t<left;t++){const [a,b,c]=[T[t*3],T[t*3+1],T[t*3+2]],n=nrm(a,b,c),l=hypot(...n);for(const v of [a,b,c])ring[v].add(t);if(l<1e-14)continue;const [x,y,z]=n.map(v=>v/l),d=-(x*P[a*3]+y*P[a*3+1]+z*P[a*3+2]),w=l/2;for(const v of [a,b,c]){const k=w*(im?im[v]:1);[x*x,x*y,x*z,x*d,y*y,y*z,y*d,z*z,z*d,d*d].forEach((q,i)=>Q[v*10+i]+=q*k);}}
  const cost=(a,b,x,y,z)=>{const q=i=>Q[a*10+i]+Q[b*10+i];return q(0)*x*x+2*q(1)*x*y+2*q(2)*x*z+2*q(3)*x+q(4)*y*y+2*q(5)*y*z+2*q(6)*y+q(7)*z*z+2*q(8)*z+q(9);};
  const heap=[];const push=e=>{let i=heap.push(e)-1;while(i){const p=i-1>>1;if(heap[p][0]<=e[0])break;heap[i]=heap[p];i=p;}heap[i]=e;},pop=()=>{const r=heap[0],e=heap.pop();if(heap.length){let i=0;for(;;){let c=i*2+1;if(c>=heap.length)break;if(c+1<heap.length&&heap[c+1][0]<heap[c][0])c++;if(heap[c][0]>=e[0])break;heap[i]=heap[c];i=c;}heap[i]=e;}return r;};
  const edge=(a,b)=>{const A=[P[a*3],P[a*3+1],P[a*3+2]],B=[P[b*3],P[b*3+1],P[b*3+2]],M=A.map((v,i)=>(v+B[i])/2);let best=null,c=1e9;for(const p of [M,A,B]){const k=cost(a,b,...p);if(k<c){c=k;best=p;}}const L=hypot(A[0]-B[0],A[1]-B[1],A[2]-B[2]);push([max(0,c)+1e-9*L*L*(im?max(im[a],im[b]):1),a,b,ver[a],ver[b],best]);};
  for(let t=0;t<left;t++)for(const [a,b] of [[T[t*3],T[t*3+1]],[T[t*3+1],T[t*3+2]],[T[t*3+2],T[t*3]]])if(a<b)edge(a,b);
  const near=v=>{const s=new Set();for(const t of ring[v])for(let k=0;k<3;k++)if(T[t*3+k]!==v)s.add(T[t*3+k]);return s;};
  while(left>goal&&heap.length){const [,a,b,va,vb,p]=pop();if(ver[a]!==va||ver[b]!==vb)continue;const na=near(a),nb=near(b);if(!na.has(b))continue;let com=0;for(const v of na)if(nb.has(v))com++;if(com!==2)continue;
    let bad=false;for(const [v,o] of [[a,b],[b,a]]){for(const t of ring[v]){const i=[T[t*3],T[t*3+1],T[t*3+2]];if(i.includes(o))continue;const n0=nrm(...i),q=i.map(k=>k===v?p:[P[k*3],P[k*3+1],P[k*3+2]]),u=q[1].map((c,k)=>c-q[0][k]),w=q[2].map((c,k)=>c-q[0][k]),n1=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]],l=hypot(...n0)*hypot(...n1);if(n0[0]*n1[0]+n0[1]*n1[1]+n0[2]*n1[2]<.25*l){bad=true;break;}}if(bad)break;}if(bad)continue;
    P[a*3]=p[0];P[a*3+1]=p[1];P[a*3+2]=p[2];for(let i=0;i<10;i++)Q[a*10+i]+=Q[b*10+i];if(im)im[a]=max(im[a],im[b]);for(const t of ring[b]){if(ring[a].has(t)){alive[t]=0;left--;for(let k=0;k<3;k++)ring[T[t*3+k]].delete(t);}else{for(let k=0;k<3;k++)if(T[t*3+k]===b)T[t*3+k]=a;ring[a].add(t);}}ring[b]=new Set();ver[a]++;ver[b]++;for(const v of near(a))v<a?edge(v,a):edge(a,v);}
  const map=new Map(),V=[],I=[];for(let t=0;t<alive.length;t++)if(alive[t])for(let k=0;k<3;k++){const v=T[t*3+k];if(!map.has(v)){map.set(v,map.size);V.push(P[v*3],P[v*3+1],P[v*3+2]);}I.push(map.get(v));}return{P:Float64Array.from(V),T:Int32Array.from(I)};}

export function make(name){const [f,b,h0,goals,weight,care]=parts[name],out=[],list=name.startsWith('beast-')?herdNames:names;
  for(const goal of goals){solid=out.length>0;const h=solid?h0*1.35:h0,raw=surface(f,b,h);if(raw.P.length<30)throw Error(name+' came out empty');settle(f,raw.P,h);const m=thin(raw,goal,care);settle(f,m.P,h*1.2,2);const n=m.P.length/3,pos=new Int16Array(n*3),nor=new Int8Array(n*4),cut=new Int16Array(n*2),bi=new Uint8Array(n*4),bw=new Uint8Array(n*4);
    for(let i=0;i<n;i++){const p=[m.P[i*3],m.P[i*3+1],m.P[i*3+2]],g=grad(f,...p,h*.55);for(let k=0;k<3;k++){pos[i*3+k]=Math.round(p[k]*16000);nor[i*4+k]=Math.round(g[k]*127);}
      let ao=0,w=1;for(let q=1;q<6;q++){const s=(name==='head'||h<.004?.0065:.014)*q;ao+=w*max(0,s-f(p[0]+g[0]*s,p[1]+g[1]*s,p[2]+g[2]*s))/s;w*=.72;}nor[i*4+3]=Math.round(clamp(1-ao*.42)*127);
      const c=f.cut?f.cut(...p):[-.03,-.03];cut[i*2]=Math.round(clamp(c[0],-1,1)*32767);cut[i*2+1]=Math.round(clamp(c[1],-1,1)*32767);
      const e=Object.entries(weight(p)).filter(q=>q[1]>.004).sort((a,b)=>b[1]-a[1]).slice(0,4),s=e.reduce((a,q)=>a+q[1],0);let l=255;e.forEach(([k,v],j)=>{const id=list.indexOf(k);if(id<0)throw Error('no bone '+k);const u=j===e.length-1?l:min(l,Math.round(v/s*255));l-=u;bi[i*4+j]=id;bw[i*4+j]=u;});}
    out.push({pos,nor,cut,bi,bw,idx:Uint16Array.from(m.T)});}
  return out;}

// ---- all parts at once, one worker for each core that can be spared ----
const read=()=>{if(!existsSync(OUT))return{};const b=readFileSync(OUT),n=b.readUInt32LE(0),head=JSON.parse(b.subarray(4,4+n).toString()),o={};for(const [k,l] of Object.entries(head))o[k]=l.map(q=>{let p=q.at;const take=(A,c)=>{const v=new A(b.buffer.slice(b.byteOffset+p,b.byteOffset+p+c*A.BYTES_PER_ELEMENT));p+=c*A.BYTES_PER_ELEMENT;return v;};return{pos:take(Int16Array,q.v*3),nor:take(Int8Array,q.v*4),cut:take(Int16Array,q.v*2),bi:take(Uint8Array,q.v*4),bw:take(Uint8Array,q.v*4),idx:take(Uint16Array,q.i)};});return o;};
function write(all){const plan=at=>{const h={};let p=at;for(const [k,l] of Object.entries(all))h[k]=l.map(m=>{const v=m.pos.length/3,i=m.idx.length,q={at:p,v,i};p+=v*22+i*2;p+=(4-p%4)%4;return q;});return[h,p];};let [h]=plan(0),n=JSON.stringify(h).length+400;n+=(4-n%4)%4;const [head,size]=plan(4+n),b=Buffer.alloc(size);b.writeUInt32LE(n,0);b.write(JSON.stringify(head).padEnd(n),4);for(const [k,l] of Object.entries(all))l.forEach((m,j)=>{let p=head[k][j].at;for(const a of [m.pos,m.nor,m.cut,m.bi,m.bw,m.idx]){Buffer.from(a.buffer,a.byteOffset,a.byteLength).copy(b,p);p+=a.byteLength;}});writeFileSync(OUT,b);return size;}
if(!isMainThread)parentPort.on('message',n=>{if(!n)process.exit(0);const t=Date.now();try{parentPort.postMessage({n,r:make(n),t:Date.now()-t});}catch(e){parentPort.postMessage({n,e:e.stack});}});
else if(process.argv[1]===fileURLToPath(import.meta.url)){const want=process.argv.slice(2),todo=want.length?want:Object.keys(parts),old=want.length?read():{},done={...old};todo.sort((a,b)=>parts[b][3][0]-parts[a][3][0]);
  await Promise.all(Array.from({length:min(todo.length,max(1,os.cpus().length-3),6)},()=>new Promise(ok=>{const w=new Worker(new URL(import.meta.url));const next=()=>{const n=todo.shift();w.postMessage(n||null);};w.on('message',m=>{if(m.e){console.error(m.n,m.e);process.exitCode=1;}else{done[m.n]=m.r;console.log(m.n.padEnd(11),m.r.map(q=>q.idx.length/3+' triangles').join(', '),(m.t/1000).toFixed(1)+' s');}next();});w.on('exit',ok);next();})));
  const sorted={};for(const k of Object.keys(parts))if(done[k])sorted[k]=done[k];console.log('folk.bin',(write(sorted)/1024).toFixed(0)+' KB');}
