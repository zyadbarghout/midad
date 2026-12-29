// People and animals: one skin each over a small skeleton, shaped by code and moved by code. All of them are invented.
import {T,U,material,lerp,clamp,damp,smooth} from './gfx.js';
import {bones as plan,names,LEAN,ARM,UPPER,LOWER,EYE,EYE_R,HEAD_Y,herd,herdNames,herdBones} from './bones.js';
const skinMat=material('folk',{side:T.DoubleSide});

// The bones stay out of the scene and are worked out only when the pose changes, so a crowd costs little.
function detach(mesh,list){const sk=new T.Skeleton(list);let posed=true;list[0].updateMatrixWorld(true);sk.calculateInverses();mesh.bind(sk,new T.Matrix4());mesh.bindMode='detached';const work=sk.update.bind(sk);sk.update=()=>{if(posed){posed=false;work();}};mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false;return()=>{list[0].updateMatrixWorld(true);posed=true;};}
class Rig{
  constructor(bones){this.b=bones;this.p=[];this.c=[];this.f=[];this.i=[];this.w=[];this.j=[];this.seams=[];}
  id(n){return Object.keys(this.b).indexOf(n);}
  vert(x,y,z,c,w,glow=0){this.p.push(x,y,z);this.c.push(c.r,c.g,c.b);this.f.push(0,glow);const e=typeof w==='string'?[[w,1]]:w;for(let k=0;k<4;k++){this.j.push(e[k]?this.id(e[k][0]):0);this.w.push(e[k]?e[k][1]:0);}return this.p.length/3-1;}
  add(g,color,w,m){const base=this.p.length/3,P=g.attributes.position,c=new T.Color(color),v=new T.Vector3();for(let i=0;i<P.count;i++){v.fromBufferAttribute(P,i);if(m)v.applyMatrix4(m);this.vert(v.x,v.y,v.z,c,typeof w==='function'?w(v):w);}if(g.index)for(let i=0;i<g.index.count;i++)this.i.push(base+g.index.getX(i));else for(let i=0;i<P.count;i++)this.i.push(base+i);}
  ball(x,y,z,rx,ry,rz,color,w,o={}){const q=this.plain?.68:1,g=new T.SphereGeometry(1,Math.max(5,Math.round((o.seg||14)*q)),Math.max(4,Math.round((o.rows||10)*q)));const m=new T.Matrix4().compose(new T.Vector3(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(o.a||0,o.b||0,o.c||0)),new T.Vector3(rx,ry,rz));this.add(g,color,w,m);}
  ring(x,y,z,R,r,color,w,o={}){const g=new T.TorusGeometry(R,r,this.plain?6:8,this.plain?14:20);const m=new T.Matrix4().compose(new T.Vector3(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(Math.PI/2+(o.a||0),o.b||0,o.c||0)),new T.Vector3(o.sx||1,o.sz||1,o.sy||1));this.add(g,color,w,m);}
  // Rings from the top down: [height, wide, deep, open in degrees at the front, forward, colour]. Makes robes, coats, hoods and beards.
  shell(rows,color,w,o={}){
    const seg=Math.max(6,Math.round((o.seg||20)*(this.plain?.7:1))),X=o.x||0,base=this.p.length/3,closed=rows.every(r=>!r[3]);
    rows.forEach((r,j)=>{const c=new T.Color(r[5]||color),open=(r[3]||0)*Math.PI/180;for(let i=0;i<=seg;i++){const a=closed?Math.PI+i/seg*Math.PI*2:open+(Math.PI*2-2*open)*i/seg,fold=o.fold?1+o.fold*Math.sin(a*o.folds)*(j/rows.length):1;const x=X+Math.sin(a)*r[1]*fold,z=(r[4]||0)+Math.cos(a)*r[2]*fold;const s=o.fold?.93+.07*Math.sin(a*o.folds+1.2):1;this.vert(x,r[0],z,new T.Color(c.r*s,c.g*s,c.b*s),typeof w==='function'?w({x,y:r[0],z}):w);}if(closed)this.seams.push(this.p.length/3-1-seg,this.p.length/3-1);});
    for(let j=0;j<rows.length-1;j++)for(let i=0;i<seg;i++){const a=base+j*(seg+1)+i,b=a+seg+1;this.i.push(a,b,a+1,a+1,b,b+1);}
    if(o.cap){const c=new T.Color(rows[0][5]||color),t=this.vert(X,rows[0][0]+(o.cap===true?.01:o.cap),rows[0][4]||0,c,typeof w==='function'?w({x:X,y:rows[0][0],z:0}):w);for(let i=0;i<seg;i++)this.i.push(t,base+i,base+i+1);}
  }
  mesh(){
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));g.setAttribute('color',new T.Float32BufferAttribute(this.c,3));g.setAttribute('fx',new T.Float32BufferAttribute(this.f,2));g.setAttribute('skinIndex',new T.Uint16BufferAttribute(this.j,4));g.setAttribute('skinWeight',new T.Float32BufferAttribute(this.w,4));g.setIndex(this.i);g.computeVertexNormals();
    // Close the seam at the back of each ring.
    const N=g.attributes.normal,na=new T.Vector3(),nb=new T.Vector3();for(let i=0;i<this.seams.length;i+=2){const [a,b]=[this.seams[i],this.seams[i+1]];na.fromBufferAttribute(N,a).add(nb.fromBufferAttribute(N,b)).normalize();N.setXYZ(a,na.x,na.y,na.z);N.setXYZ(b,na.x,na.y,na.z);}
    const names=Object.keys(this.b),bones={},list=names.map(n=>{const b=new T.Bone();b.name=n;bones[n]=b;return b;});
    names.forEach((n,k)=>{const [up,x,y,z]=this.b[n];if(up){const q=this.b[up];list[k].position.set(x-q[1],y-q[2],z-q[3]);bones[up].add(list[k]);}else list[k].position.set(x,y,z);list[k].userData.rest=list[k].position.clone();});
    const mesh=new T.SkinnedMesh(g,skinMat);return{mesh,bones,settle:detach(mesh,list)};
  }
}

// ---- people: put together from the parts that tools/gharib-folk.mjs sculpted ----
const humanMat=material('human');let folk=null;export const eye=new T.Vector3(); // where the camera is: far people are drawn with fewer triangles
export async function loadFolk(){const b=await (await fetch('folk.bin')).arrayBuffer(),n=new DataView(b).getUint32(0,true),h=JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,n)));folk={};
  for(const k in h)folk[k]=h[k].map(q=>{let p=q.at;const take=(A,c)=>{const v=new A(b,p,c);p+=c*A.BYTES_PER_ELEMENT;return v;};return{n:q.v,pos:take(Int16Array,q.v*3),nor:take(Int8Array,q.v*4),cut:take(Int16Array,q.v*2),bi:take(Uint8Array,q.v*4),bw:take(Uint8Array,q.v*4),idx:take(Uint16Array,q.i)};});}
const id=n=>names.indexOf(n),mirror=names.map(n=>/[a-z]L$/.test(n)&&names.includes(n.slice(0,-1)+'R')?id(n.slice(0,-1)+'R'):id(n)),onArm=names.map(n=>/^(arm|elbow|fore|wrist|hand|fing|tip|index|thumb)/.test(n)?1:/^shoulder/.test(n)?.8:/^clav/.test(n)?.55:0);
const bell=(x,y,z,cx,cy,cz,r)=>Math.exp(-((x-cx)**2+(y-cy)**2+(z-cz)**2)/(r*r)),shade=(c,k)=>new T.Color(c).multiplyScalar(k),sA=Math.sin(LEAN),cA=Math.cos(LEAN);

// The same sculpted face becomes many: every number moves one feature. 1 or 0 leaves it as it is.
function faceOf(p,f){const q=p[0]<0?-1:1,X=Math.abs(p[0]);let x=X,y=p[1]-HEAD_Y,z=p[2];
  const e=Math.exp(-(((X-EYE[0])/.027)**2+((y-EYE[1]+HEAD_Y)/.022)**2))*smooth(.03,.06,z);x=EYE[0]+(x-EYE[0])*(1+(f.eye-1)*e);y=EYE[1]-HEAD_Y+(y-EYE[1]+HEAD_Y)*(1+(f.eye-1)*e);
  const low=smooth(-.015,-.09,y);x*=1+(f.jaw-1)*low;if(y<0)y*=lerp(1,f.long,smooth(0,-.05,y));
  const c=bell(X,y,z,.05,-.036,.055,.034);x+=f.cheek*.0085*c;z+=f.cheek*.006*c;
  const n=bell(X*1.2,y,z,0,-.016,.104,.027);z+=(f.nose-1)*.022*n;y-=(f.nose-1)*.007*n*smooth(0,-.03,y);x*=1+(f.noseW-1)*n;if(f.hook)z+=f.hook*.006*bell(X,y,z,0,.004,.097,.013);
  const h=bell(X,y,z,0,-.108,.066,.03);z+=f.chin*.011*h;y-=f.chin*.006*h;const l=bell(X*.7,y,z,0,-.061,.095,.016);y+=(y+.061)*(f.lips-1)*l;z+=(f.lips-1)*.004*l;
  if(f.brow)z+=f.brow*.005*bell(X,y,z,.03,.03,.085,.024);return[x*q,y+HEAD_Y,z];}

function dress(o,far){ // every part a person wears: [part, colour, second colour, what it is, more]
  const l=[],put=(name,A,B,kind=0,m={})=>l.push([name,new T.Color(A),new T.Color(B),kind,m]),robe=o.stripe||o.robe,man=o.hat!=='hijab';
  const covered=o.hat!=='hair';put('head',o.skin,o.lip||(man?shade(o.skin,.74).lerp(new T.Color('#9a4438'),.35):shade(o.skin,.8).lerp(new T.Color('#b0433f'),.5)),1,{face:true,paint:true,crown:covered?1:2});put('brow',o.brow||(o.beardColor??o.hair),o.hair,3,{face:true});
  put('hand',o.skin,o.skin,1,{two:true});put('shoe',o.shoe,shade(o.shoe,.6),4,{two:true});put(o.short?'robeShort':'robeLong',o.robe,o.trim,o.stripe?5:.25,{cloth:true,under:!!o.coat});if(o.short)put('trousers',o.trousers||shade(o.robe,.72),o.trim,0,{cloth:true});
  if(o.sash)put('sash',o.sash,o.sashTrim||o.trim,0,{cloth:true});if(o.coat)put(o.coatOpen>40?'coatWide':'coat',o.coat,o.coatTrim||shade(o.coat,.7),0,{cloth:true});
  if(o.beard)put(o.beard,o.beardColor,o.beardColor,3,{face:true,strand:true});if(o.mustache||o.beard&&o.beard!=='goat')put(o.curl?'curled':'moustache',o.beardColor,o.beardColor,3,{face:true,strand:true});else if(o.beard==='goat')put('moustache',o.beardColor,o.beardColor,3,{face:true,strand:true});
  const h=o.hat;if(h==='turban'){put('turban',o.hatColor,o.hatColor,0,{hat:true});if(o.tail!==false)put('tailCloth',shade(o.hatColor,.95),o.hatColor,0);}if(h==='cap')put('cap',o.hatColor,o.hatTrim||o.trim,0,{hat:true});if(h==='keffiyeh'){put('keffiyeh',o.hatColor,o.hatTrim||shade(o.hatColor,.72),0);put('agal','#1d1917','#1d1917',4);}if(h==='hijab')put('hijab',o.hatColor,o.hatTrim||shade(o.hatColor,.78),0);
  if(h==='hair')put('hair',o.hair,o.hair,3,{strand:true});else if(h==='cap'||h==='turban')put('hairLow',o.beard?o.beardColor:o.hair,o.hair,3,{strand:true,crown:1});
  if(o.scarf){if(man)put('scarf',o.scarf,o.scarf,0);put('scarfTail',o.scarf,shade(o.scarf,1.5),0);}if(o.bag)put('bag',o.bag,'#d9b36a',4,{cloth:true});return l;}

const hidden=(g,k)=>{const x=Math.abs(g.pos[k*3]/16000),y=g.pos[k*3+1]/16000,z=g.pos[k*3+2]/16000,X=x-ARM[0],Y=y-ARM[1],b=X*sA-Y*cA;return y>.3&&(b>.0&&x>.2&&y>.9?b<.37:x>.105||z<0&&y<1.44);};
function build(o,face,far){
  const list=dress(o,far).map(q=>[folk[q[0]][far?1:0],...q]);let nv=0,ni=0;for(const q of list){const k=q[5].two?2:1;nv+=q[0].n*k;ni+=q[0].idx.length*k;}
  const es=far?6:16,er=far?5:11,small=far?0:1,eyeV=(es+1)*(er+1)*2,lidV=(9+1)*(5+1)*2*(1),teethV=small*22;nv+=eyeV+lidV+teethV;ni+=es*er*12+9*5*12+small*60;
  const P=new Float32Array(nv*3),N=new Int8Array(nv*4),C=new Float32Array(nv*3),B=new Float32Array(nv*3),L=new Float32Array(nv*4),J=new Uint8Array(nv*4),W=new Uint8Array(nv*4),I=nv>65535?new Uint32Array(ni):new Uint16Array(ni);let v=0,i=0;const G=o.girth-1,c=new T.Color();
  const set=(k,a,b,cut1,cut2,ao,kind)=>{C[k*3]=a.r;C[k*3+1]=a.g;C[k*3+2]=a.b;B[k*3]=b.r;B[k*3+1]=b.g;B[k*3+2]=b.b;L[k*4]=cut1;L[k*4+1]=cut2;L[k*4+2]=ao;L[k*4+3]=kind;};
  for(const [g,name,A,Bc,kind,m] of list)for(const side of m.two?[1,-1]:[1]){const base=v;
    for(let k=0;k<g.n;k++,v++){let p=[g.pos[k*3]/16000,g.pos[k*3+1]/16000,g.pos[k*3+2]/16000],nx=g.nor[k*4],nz=g.nor[k*4+2];
      if(m.cloth||name==='hand'){let arm=0;for(let j=0;j<4;j++)arm+=g.bw[k*4+j]/255*onArm[g.bi[k*4+j]];const [x,y,z]=p,q=x<0?-1:1,trunk=1-arm,b=smooth(.2,.75,y)*smooth(1.42,1.12,y)*.75+.25;
        if(G){const X=Math.abs(x)-ARM[0],Y=y-ARM[1],a=X*cA+Y*sA,t=G*.3*arm;p=[q*(Math.abs(x)*(1+G*b*trunk)+G*.05*arm+a*cA*t),y+a*sA*t,z*(1+G*b*trunk*(z>0?1.12:.9)+t)];}
        if(o.wide!==1&&y>.9)p[0]=p[0]-q*(1-o.wide)*.16*smooth(1.05,1.35,y)*Math.min(1,Math.abs(x)/.15);}
      if(m.face)p=faceOf(p,face);
      if(m.hat&&o.hatUp)p[1]+=o.hatUp;
      P[v*3]=p[0]*side;P[v*3+1]=p[1];P[v*3+2]=p[2];N[v*4]=nx*side;N[v*4+1]=g.nor[k*4+1];N[v*4+2]=nz;
      for(let j=0;j<4;j++){J[v*4+j]=side<0?mirror[g.bi[k*4+j]]:g.bi[k*4+j];W[v*4+j]=g.bw[k*4+j];}
      c.copy(A);const ao=g.nor[k*4+3]/127;
      if(m.paint){const x=Math.abs(p[0]),y=p[1]-HEAD_Y,z=p[2],red=bell(x,y,z,.045,-.03,.07,.024)*.5+bell(x,y,z,0,-.024,.11,.014)*.4+bell(x,y,z,.085,0,-.01,.02)*.35;c.r*=1+.1*red;c.g*=1-.17*red;c.b*=1-.16*red;
        const socket=bell(x,y,z,EYE[0],.008,.085,.021)*(z>.05?1:0)*(o.old?.34:.2);c.multiplyScalar(1-socket*.5);if(o.stubble){const s=smooth(-.045,-.075,y)*smooth(-.03,.03,z)*smooth(-.135,-.115,y);c.lerp(new T.Color('#3a332f'),s*.22);}}
      if(m.strand)c.multiplyScalar(.86+.28*((k*7919%101)/101));set(v,c,Bc,g.cut[k*2]/32767,g.cut[k*2+1]/32767,ao,kind);}
    for(let k=0;k<g.idx.length;k+=3){if(m.crown&&[0,1,2].every(q=>{const y=g.pos[g.idx[k+q]*3+1]/16000-HEAD_Y;return m.crown<2?y>.062:y>.112||y>-.015&&g.pos[g.idx[k+q]*3+2]/16000<-.035;}))continue;if(m.under&&hidden(g,g.idx[k])&&hidden(g,g.idx[k+1])&&hidden(g,g.idx[k+2]))continue;I[i]=base+g.idx[k];I[i+1]=base+g.idx[k+(side<0?2:1)];I[i+2]=base+g.idx[k+(side<0?1:2)];i+=3;}}
  // eyes that turn, lids that close, teeth behind the lips
  const ball=(su,sv,q,r,u0,u1,v0,v1,bone,paint)=>{const base=v,E=[EYE[0]*q,EYE[1],EYE[2]];for(let a=0;a<=su;a++)for(let b=0;b<=sv;b++,v++){const u=lerp(u0,u1,a/su),w=lerp(v0,v1,b/sv),d=[Math.sin(u)*Math.cos(w),Math.sin(w),Math.cos(u)*Math.cos(w)];for(let k=0;k<3;k++){P[v*3+k]=E[k]+d[k]*r;N[v*4+k]=d[k]*127;}J[v*4]=id(bone);W[v*4]=255;paint(v,d,w);}for(let a=0;a<su;a++)for(let b=0;b<sv;b++){const k=base+a*(sv+1)+b;I[i++]=k;I[i++]=k+sv+1;I[i++]=k+sv+2;I[i++]=k;I[i++]=k+sv+2;I[i++]=k+1;}};
  const white=new T.Color(o.blind?'#cfc8bd':'#f3ece2'),iris=new T.Color(o.blind?'#a9a39a':o.eyes),lash=new T.Color(o.hat==='hijab'?'#17100d':'#2a1c16'),lid=shade(o.skin,.93);
  for(const q of [1,-1]){const s=q>0?'L':'R';ball(es,er,q,EYE_R*face.eye,-1.5,1.5,-1.4,1.4,'eye'+s,(k,d)=>{const r=Math.hypot(d[0],d[1])*EYE_R;set(k,white,iris,.0103-r,o.blind?-.03:.0049-r,1-.5*smooth(.2,.55,d[1]),2);});
    ball(9,5,q,(EYE_R+.0011)*face.eye,-1.25,1.25,0,1.35,'lid'+s,(k,d,w)=>set(k,lid,lash,(o.hat==='hijab'?.0026:.0016)-w*EYE_R,-.03,1,1));}
  if(small){const base=v,t=new T.Color('#efe7da');for(let a=0;a<=10;a++)for(let b=0;b<2;b++,v++){const u=lerp(-.62,.62,a/10);P[v*3]=Math.sin(u)*.029;P[v*3+1]=HEAD_Y-(b?.0625:.052);P[v*3+2]=.0525+Math.cos(u)*.0275;N[v*4]=Math.sin(u)*127;N[v*4+2]=Math.cos(u)*127;J[v*4]=id('head');W[v*4]=255;set(v,t,t,-.03,-.03,.8,2.9);}for(let a=0;a<10;a++){const k=base+a*2;I[i++]=k;I[i++]=k+1;I[i++]=k+3;I[i++]=k;I[i++]=k+3;I[i++]=k+2;}}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(P,3));g.setAttribute('normal',new T.BufferAttribute(N,4,true));g.setAttribute('color',new T.BufferAttribute(C,3));g.setAttribute('tint',new T.BufferAttribute(B,3));g.setAttribute('look',new T.BufferAttribute(L,4));g.setAttribute('skinIndex',new T.BufferAttribute(J,4));g.setAttribute('skinWeight',new T.BufferAttribute(W,4,true));g.setIndex(new T.BufferAttribute(I.subarray(0,i),1));return g;}

const plainFace={eye:1,jaw:1,long:1,cheek:0,nose:1,noseW:1,hook:0,chin:0,lips:1,brow:0};
export function person(s={}){
  const o={skin:'#c98f66',robe:'#e9dcc3',trim:'#b98a4a',coat:null,sash:'#8d3f2f',hat:'turban',hatColor:'#f2ead9',beard:null,beardColor:'#2b2320',hair:'#2a1e18',eyes:'#3a2416',shoe:'#5a3a26',girth:1,height:1,child:false,...s};
  const she=o.hat==='hijab';o.wide??=she||o.child?.86:1;const face={...plainFace,...(she?{eye:1.07,jaw:.9,nose:.86,noseW:.88,lips:1.22,chin:-.25,brow:-.7,cheek:.35}:{brow:.35,chin:.15}),...(o.child?{eye:1.26,nose:.6,noseW:.88,jaw:1.02,cheek:1.4,long:.86,brow:-1.2,chin:-.7,lips:1.1}:{}),...(o.girth>1.2?{cheek:.9,jaw:1.1}:o.girth<.86?{cheek:-.7,jaw:.95}:{}),...o.face};
  const list=names.map(n=>{const b=new T.Bone();b.name=n;return b;}),bones=Object.fromEntries(names.map((n,k)=>[n,list[k]])),G=o.girth-1;
  names.forEach((n,k)=>{const [up,x,y,z]=plan[n];if(up){const q=plan[up];list[k].position.set(x-q[1],y-q[2],z-q[3]);bones[up].add(list[k]);}else list[k].position.set(x,y,z);if(/^(arm|shoulder)/.test(n)){const q=Math.sign(x);list[k].position.x+=q*(G*.05-(1-o.wide)*.16);list[k].rotation.z=q*LEAN;}list[k].userData.rest=list[k].position.clone();});
  const near=o.plain?null:build(o,face,false),low=build(o,face,true),mesh=new T.SkinnedMesh(near||low,humanMat);
  const settle=detach(mesh,list);
  const k=o.height*(o.child?.74:1),holder=new T.Group();holder.add(mesh);mesh.scale.setScalar(k);const big=o.head||(o.child?1.42:she?1.07:1.09);bones.head.position.y-=o.child?.03:.012;bones.neck.position.y-=o.child?.012:.004;bones.neck.scale.setScalar(o.child?1.12:1);bones.head.scale.setScalar(big/(o.child?1.12:1));
  return{holder,mesh,bones,settle,wait:0,spec:o,face,near,low,tall:1.9*k,ph:Math.random()*6,t:Math.random()*20,speed:0,vy:0,air:0,talk:0,talking:false,mouth:null,mood:'calm',blink:1+Math.random()*3,gaze:[0,0,0],act:null,actT:0,sit:0,ride:0,carry:0,slide:0,look:0,lookUp:0,turn:0,sway:0,squash:0,cloth:[[0,0,0],[0,0,0]],legs:[[0,0,0],[0,0,0]],grip:[[...hands.rest],[...hands.rest]],step:-1,side:Math.random()<.5?1:-1,kick:o.short?1:.62,go:0,run:0,k,kind:'man'};
}
export function dispose(f){for(const g of new Set([f.near,f.low,f.mesh.geometry]))g?.dispose();f.mesh.skeleton?.dispose();}

// ---- walking: a foot that stands stays where it is, and the body moves over it ----
let ground=null;export const standOn=fn=>ground=fn; // (x, z, y) → how high the feet stand there
const curve=(...r)=>v=>{let i=1;while(i<r.length-1&&v>r[i][0])i++;const [a,b]=[r[i-1],r[i]];return lerp(a[1],b[1],clamp((v-a[0])/(b[0]-a[0])));};
// By speed, in body lengths a second: the share of a step in which the foot stands, how far the body travels over it, how high it swings.
const stands=curve([0,.66],[1.2,.62],[2.2,.58],[3.2,.36],[5.4,.26],[9,.2]),reach=curve([0,.3],[.6,.5],[1.35,.7],[2.2,.78],[3.2,.76],[5.4,.86],[9,.95]),lift=curve([0,.05],[2.2,.075],[3.2,.13],[5.4,.24],[9,.34]);
const L1=Math.hypot(.42,.004),L2=Math.hypot(.415,.016),BEND=Math.atan2(.004,.42)+Math.atan2(.016,.415),FULL=L1+L2-.0016,TAU=Math.PI*2;
// From the hip to the ankle (outwards, up, forward): the swing of the thigh, its opening and the bend of the knee.
export function legTo(x,y,z){const D=Math.hypot(x,y,z)||1,d=clamp(D,.24,FULL),k=Math.acos(clamp((d*d-L1*L1-L2*L2)/(2*L1*L2),-1,1))-BEND,py=-.42-.415*Math.cos(k)+.016*Math.sin(k),pz=.004-.415*Math.sin(k)-.016*Math.cos(k);
  x*=d/D;y*=d/D;z*=d/D;const o=Math.asin(clamp(x/-py,-1,1));return[turnOf(Math.atan2(z,y)-Math.atan2(pz,py*Math.cos(o))),o,k];}
const turnOf=d=>{d%=TAU;return d>Math.PI?d-TAU:d<-Math.PI?d+TAU:d;};
// The ankle over its own footprint when the foot tips: up on the ball, or back on the heel.
const tipped=q=>q>0?[.02+.065*Math.cos(q)+.117*Math.sin(q),.117+.065*Math.sin(q)-.117*Math.cos(q)]:[.085*Math.cos(q)-.06*Math.sin(q),-.06+.085*Math.sin(q)+.06*Math.cos(q)];
// Steps of two legs or four. o.k: size, where 1 is a grown person; o.off: when in the round each leg begins; o.rest and o.line: where a leg [x, z, a] stands when idle and when walking, in world measure; o.pace: how high it swings; o.long: how far it steps.
function tread(f,dt,near,hold,o){const P=f.holder.position,A=f.holder.rotation.y,w=f.way,k=o.k,F=f.feet||=o.off.map((_,i)=>({q:i%2?-1:1,u:-1,tilt:0,roll:0,toe:0}));
  const level=(q,x,z)=>{q.tilt=0;if(!near||f.flat||!ground)return P.y;const y=ground(x,z,P.y);if(Math.abs(y-P.y)>.55*k)return P.y;const s=Math.sin(q.a)*.1*k,c=Math.cos(q.a)*.1*k,d=ground(x+s,z+c,P.y)-ground(x-s,z-c,P.y);if(Math.abs(d)<.13*k)q.tilt=Math.atan2(d,.2*k);return y;};
  if(hold||w.far||!F[0].from){F.forEach((q,i)=>{[q.x,q.z,q.a]=o.rest(q,i);q.y=level(q,q.x,q.z);q.from=[q.x,q.z,q.a,q.y,0];q.u=-1;q.roll=q.toe=0;});f.step=-1;}
  const v=Math.hypot(w.vx,w.vz),s=v/Math.sqrt(k),walk=!hold&&s>(f.step<0?.24:.13),share=stands(s),far=reach(s)*k*o.long,run=f.run,rate=v*share/far;
  if(!walk)f.step=-1;else if(f.step>=0)f.step=(f.step+dt*rate)%1;
  else{ // begin with the foot that is in the air, or with the one furthest behind
    let i=F.findIndex(q=>q.u>=0);const up=i<0?0:F[i].u;if(i<0){let m=1e9;F.forEach((q,j)=>{const [x,z]=o.line(q,j),d=(q.x-x)*w.vx+(q.z-z)*w.vz;if(d<m){m=d;i=j;}});}f.step=(share+up*(1-share)-o.off[i]+1)%1;}
  F.forEach((q,i)=>{const p=walk?(f.step+o.off[i])%1:0,down=walk&&p<share,air=(p-share)/(1-share);
    if(q.u<0&&(walk?!down:F.every(g=>g.u<0))){const [x,z,a]=o.rest(q,i);if(walk||Math.hypot(x-q.x,z-q.z)>.085*k||Math.abs(turnOf(a-q.a))>.42){q.u=0;q.late=walk?air:0;q.from=[q.x,q.z,q.a,q.y,q.roll];}}
    if(q.u>=0){let to;
      if(walk){q.u=down?1:Math.max(q.u,(air-q.late)/(1-q.late));const t=down?0:(1-p)/rate,[x,z]=o.line(q,i),e=.39*far/v;to=[x+w.vx*(t+e),z+w.vz*(t+e),A+q.q*.07+clamp(w.turn*t*.6,-.6,.6)];}
      else{q.u=Math.min(1,q.u+dt/.3);to=o.rest(q,i);}
      const u=q.u,m=u*u*(3-2*u),g=q.from,y=level(q,to[0],to[1]),step=Math.abs(y-g[3]);q.x=lerp(g[0],to[0],m);q.z=lerp(g[1],to[1],m);q.a=g[2]+turnOf(to[2]-g[2])*m;
      q.y=lerp(g[3],y,smooth(0,y>g[3]?.55:1,u))+Math.sin(Math.PI*u**lerp(.8,.55,run))*(walk?lift(s)*o.pace/(1+step*6):.045)*k+Math.sin(Math.PI*u)*step*(y>g[3]?.12:.3);
      const land=walk?lerp(-.3,-.04,run):0;q.roll=walk?lerp(lerp(g[4],run*1.35*o.pace,smooth(0,.3,u)*run),land,smooth(lerp(.05,.3,run),lerp(.8,.95,run),u)):lerp(g[4],0,m)+Math.sin(Math.PI*u)*.25;q.toe=-Math.max(0,q.roll)*smooth(.3,0,u);
      if(u>=1){[q.x,q.z,q.a]=to;q.y=y;q.u=-1;f.falls=(f.falls||0)+1;}}
    else{const n=p/share;q.roll=!walk?damp(q.roll,0,14,dt):n<.16?q.roll*(1-smooth(0,.16,n)):lerp(.95,1.1,run)*smooth(lerp(.48,.3,run),1,n)**1.25*smooth(.3,1.3,s);q.toe=-Math.max(0,q.roll);
      const [x,z]=o.line(q,i),d=Math.hypot(q.x-x,q.z-z)/k;if(d>.74){q.x=x+(q.x-x)*.74/d;q.z=z+(q.z-z)*.74/d;}}});return F;}
function feet(f,dt,near,hold){const P=f.holder.position,A=f.holder.rotation.y,k=f.k,sa=Math.sin(A),ca=Math.cos(A),at=(x,z,a)=>[P.x+(ca*x+sa*z)*k,P.z+(ca*z-sa*x)*k,a],fat=Math.max(0,f.spec.girth-1)*.05;
  // In the body's own measure: where the ankle is, how the foot is turned and tipped, and whether it is in the air.
  return tread(f,dt,near,hold||f.sliding,{k,off:[0,.5],pace:f.kick,long:1,line:q=>at(q.q*(.052+fat),0,A),rest:q=>f.sliding?at(q.q*.12,q.q*f.side>0?.5:.08,A):at(q.q*(.105+fat*2),q.q*.03*f.side,A+q.q*.17)}).map(q=>{const X=(q.x-P.x)/k,Z=(q.z-P.z)/k,a=turnOf(q.a-A),[h,b]=tipped(q.roll);
    return{x:ca*X-sa*Z+Math.sin(a)*b,y:q.u<0?(q.y-P.y)/k+h:Math.min((q.y-P.y)/k+h,(f.hip||.9)-.36),z:sa*X+ca*Z+Math.cos(a)*b,a,roll:q.roll-q.tilt,toe:q.toe,up:q.u>=0};});}
// How the body really moves, whatever it was told to do: nobody runs against a wall.
function follow(f,dt){const P=f.holder.position,A=f.holder.rotation.y,w=f.way||={x:P.x,y:P.y,z:P.z,a:A,vx:0,vz:0,turn:0,s:0,push:0},dx=P.x-w.x,dz=P.z-w.z;w.far=Math.hypot(dx,dz)>.9+Math.max(4,f.speed)*dt*2.2;
  if(!w.far){w.vx=damp(w.vx,dx/dt,22,dt);w.vz=damp(w.vz,dz/dt,22,dt);w.turn=damp(w.turn,turnOf(A-w.a)/dt,9,dt);}w.x=P.x;w.z=P.z;w.a=A;return w;}

// raise of the brows, their slant, corners of the mouth up and out, how open the eyes are
const moods={calm:[0,0,.0004,0,1],happy:[.003,.06,.0046,.0036,.8],angry:[-.0042,-.34,-.0022,-.001,.86],sad:[.002,.3,-.0034,-.0012,.8],afraid:[.0062,.24,-.001,.0014,1.22],sly:[.0005,-.16,.0026,.0012,.7]};
// Hands: three fingers and their tips, the first finger and its tip, the thumb over the palm, its bend, its tip.
const hands={rest:[.3,.42,.2,.3,.1,.1,.2],open:[.04,.06,-.02,.04,-.25,-.1,0],fist:[1.35,1.45,1.3,1.4,.55,.75,.7],point:[1.3,1.4,.02,.04,.55,.8,.6],hold:[.75,.7,.65,.65,.25,.35,.3],pinch:[.45,.5,.72,.75,.45,.6,.35],flat:[.02,.03,.02,.03,.1,.1,.05]};
// What an arm does: forward, outward, elbow, palm (up is positive), hand. A true after that: both arms do it. A seventh number turns the forearm across the body.
const beats=[[-.42,.14,-1.2,1.25,'open'],[-.36,.3,-1.15,.95,'open',true],[-.52,.04,-1.55,.45,'pinch'],[-.5,-.2,-1.95,.1,'flat'],[-.62,.06,-1.85,.05,'point'],[-.45,.16,-1.05,-.35,'flat'],[-.1,.08,-.6,.3,'rest'],[-.3,.36,-1.3,1.35,'open',true]],aside=[-.14,.1,-.62,.35,'rest'];
const Q=()=>new T.Quaternion(),q1=Q(),q2=Q(),q3=Q(),e1=new T.Euler(),v1=new T.Vector3(),hung=[LEAN,-LEAN].map(z=>Q().setFromEuler(new T.Euler(0,0,z)));
// Moves a person's bones. f.act is one gesture that runs once.
export function poseMan(f,dt){
  const P=f.holder.position,d2=eye.distanceTo(P);if(f.near||d2<7){if(!f.near&&d2<6.5)f.near=build(f.spec,f.face,false);const want=f.near&&d2<(f.mesh.geometry===f.near?17:15)?f.near:f.low;if(f.mesh.geometry!==want)f.mesh.geometry=want;}
  f.wait+=dt;f.skip=(f.skip||0)+1;if(f.skip<(d2>34?4:d2>19?3:d2>12?2:1))return;f.skip=0;dt=Math.max(f.wait,.001);f.wait=0;
  const b=f.bones,t=f.t+=dt,wind=U.uWind.value,e=(n,x,y,z,k=16)=>{const r=b[n].rotation;r.x=damp(r.x,x,k,dt);r.y=damp(r.y,y,k,dt);r.z=damp(r.z,z,k,dt);};
  const w=follow(f,dt),free=!(f.flying||f.sitting||f.riding||f.sliding);
  const s=free?Math.hypot(w.vx,w.vz)/f.k:0,seat=f.bench=damp(f.bench||0,f.sitting==='bench'?1:0,7,dt);w.push=damp(w.push,free?clamp((s-w.s)/dt*.014,-.16,.16):0,6,dt);w.s=s;
  const go=f.go=damp(f.go,clamp(s/1.1),9,dt),run=f.run=damp(f.run,smooth(2.3,3.7,s),7,dt),air=f.air=damp(f.air,f.flying?1:0,13,dt),sit=f.sit=damp(f.sit,f.sitting?1:0,7,dt),ride=f.ride=damp(f.ride,f.riding?1:0,12,dt),sl=f.slide=damp(f.slide,f.sliding?1:0,9,dt),ca=f.carry=damp(f.carry,f.carrying?1:0,8,dt),tk=f.talk=damp(f.talk,f.talking?1:0,6,dt);
  const plant=(1-smooth(0,.7,air))*(1-smooth(0,.6,sit))*(1-smooth(0,.6,ride)),F=feet(f,dt,d2<17,plant<.03),still=(1-go)*plant,old=f.spec.old?1:0,br=Math.sin(t*1.55),shift=Math.sin(t*.36+f.k*40)*still;
  // The step as waves: left foot ahead, the same a little later, left foot carrying, and twice in a step.
  if(f.step>=0)f.ph=f.step;const ph=f.ph*TAU,half=stands(s)*Math.PI,sn=Math.cos(ph),late=Math.cos(ph-.6),mid=Math.cos(ph-half),bounce=Math.cos(2*(ph-half)),W=go*lerp(.36,.86,run);
  f.squash=damp(f.squash,0,10,dt);const crouch=f.squash*.75+sl*.25,bow=f.bow=damp(f.bow||0,({bow:.5,strike:.7,reach:.24})[f.act]||0,7,dt);
  // The hips are carried by the legs: lowest when both feet stand, turned towards the foot ahead, dropping on the side that swings.
  const H=b.hips,yaw=-sn*(.09+.07*run)*go,roll=mid*.05*go*(1-run*.4)+shift*.05;let high=.914;F.forEach((q,i)=>{if(q.up&&f.step>=0)return;const x=i?-.092:.092,h=Math.hypot(q.x-x*Math.cos(yaw)-H.position.x,q.z+x*Math.sin(yaw)-H.position.z);high=Math.min(high,q.y+Math.sqrt(Math.max(.2,(FULL*.998)**2-h*h)));});high=lerp(Math.max(f.step<0?.56:.72,high),.5,sl);
  f.hip=damp(f.hip??high,high,high<(f.hip??high)?26:14,dt);const own=lerp(lerp(.94-crouch*.33,lerp(.28,.56,seat),sit),.94,ride);
  H.position.set(damp(H.position.x,(mid*.022*go*(1-run*.6)+shift*.032)*plant,14,dt),lerp(own,f.hip+.02-crouch*.33-bow*.03+br*.0022+(bounce*lerp(.006,-.03,run))*go,plant),damp(H.position.z,(-bow*.13-crouch*.05)*plant,8,dt));e('hips',bow*.35*plant,yaw,roll,18);
  // Planted feet lead the legs. In the air, on a mount and on the ground the legs take a pose of their own.
  const drag=clamp(s*.02)*(1-run*.4),up=w.up=damp(w.up||0,clamp((P.y-w.y)/dt/7+.45),9,dt);w.y=P.y;F.forEach((q,i)=>{const n=i?'R':'L',m=i?-1:1,g=f.legs[i];
    [lerp(lerp((i?lerp(-.15,.35,up):lerp(-.55,-1,up))*air,lerp(-1.42,-1.36,seat),sit),-1.12,ride)-crouch,lerp(lerp(.66,.12,seat)*sit,.42,ride)*m,lerp(lerp((i?lerp(.35,.9,up):lerp(.5,1.5,up))*air,lerp(2.2,1.28,seat),sit),1.05,ride)+crouch*1.9].forEach((v,j)=>g[j]=damp(g[j],v,24,dt));let [a,o,k]=g,y=0;
    if(plant>.001){v1.set(q.x,q.y,q.z).sub(H.position).applyQuaternion(q1.copy(H.quaternion).invert());v1.x-=m*.092;v1.y+=.02;y=clamp(q.a*.6,-.7,.7)+m*.04;const c=Math.cos(y),n=Math.sin(y),l=legTo(v1.x*c-v1.z*n,v1.y,v1.x*n+v1.z*c);a=lerp(a,l[0],plant);o=lerp(o,q.up?m*Math.max(m*l[1],-.05):l[1],plant);k=lerp(k,l[2],plant);y*=plant;}
    const thigh=b['leg'+n],shin=b['shin'+n];thigh.rotation.set(a,y,o,'YXZ');shin.rotation.x=k;b['knee'+n].rotation.x=k/2;
    // The sole keeps to the ground, whatever the leg does.
    q2.copy(H.quaternion).multiply(thigh.quaternion).multiply(shin.quaternion).invert().multiply(q3.setFromEuler(e1.set(q.roll,q.a,0,'YXZ')));b['foot'+n].quaternion.setFromEuler(e1.set(clamp(-(a+k)*.35,-.6,.6)*(1-sit)+air*.5,0,0,'XYZ')).slerp(q2,plant);b['toe'+n].rotation.x=lerp(air*.25,q.toe,plant);
    // The robe: a thigh pushes its own side ahead, a heel the back, and the flanks go half the way.
    const c=f.cloth[i],back=Math.max(a*.85,0),wv=Math.sin(t*2.3+f.k*9+i)*.012*wind,low=b['frontLow'+n].rotation,side=b['flankLow'+n].rotation;const f0=a<0?Math.max(a*1.03-.05*plant,-1.3-sl*.9):a*.2;c[0]=damp(c[0],f0,f0<c[0]?70:15,dt);c[1]=damp(c[1],back,14,dt);c[2]=damp(c[2],Math.max(0,(a+k)*.5-back),12,dt);
    b['front'+n].rotation.set(c[0]*(1-sit*.16),0,(o*.35+m*Math.max(0,-a)*.1)*(1-sit*.6));low.x=damp(low.x,lerp(lerp(-c[0]*.72,lerp(1.75,1.1,seat),sit),.75,ride),14,dt);b['back'+n].rotation.set(c[1]+drag*.5+wv,0,o*.3);b['backLow'+n].rotation.x=Math.min(.85,c[2]*.8)+drag*1.1+wv*2+sit*.3;
    b['flank'+n].rotation.set(a<0?c[0]*.95:a*.45,0,m*(.02+run*.05+air*.12+Math.max(0,-a)*.2*(1-sit))+o*.75);side.x=damp(side.x,lerp(clamp(k*.18,0,.3)-a*.6,lerp(1.5,1.05,seat),sit),12,dt);});
  // What the hands do while the owner talks changes every second or two. Whoever stands long folds the hands at times.
  const say=f.beat||={at:0,k:0,i:0};if((say.at-=dt)<0||tk>.3&&say.at>2.6){say.at=tk>.3?1+Math.random()*1.6:4+Math.random()*9;say.k=Math.random()*beats.length|0;if(Math.random()<.4)say.i=1-say.i;say.fold=tk<.3&&Math.random()<.4;}
  f.fold=damp(f.fold||0,say.fold&&go<.05&&!f.act?still*(1-tk)*(1-ca):0,3,dt);const g1=Math.sin(t*2.1)*Math.sin(t*.83+1),g2=Math.sin(t*3.3+2)*Math.sin(t*1.21),calm=old?.8:1,arms=[0,1].map(i=>{const m=i?-1:1,r={y:0,a:m*sn*W*.82+.03,z:.1+Math.max(0,f.spec.girth-1)*.22+run*.08,l:-.24-W*lerp(.3,1.15,run)-Math.max(0,-m*late)*W*.5,p:.15,h:run>.5?'hold':'rest',bend:-late*m*W*.25};
    const mix=r.mix=(v,k=v[5])=>{if(k<=0)return;r.a=lerp(r.a,v[0],k);r.z=lerp(r.z,v[1],k);r.l=lerp(r.l,v[2],k);r.p=lerp(r.p,v[3],k);r.y=lerp(r.y,v[6]||0,k);if(k>.5)r.h=v[4];};
    mix([i?-.35:-.5,.95,-.5,.3,'open'],air*.72);mix([-.5,.12,-.85,.1,'rest'],sit*(1-tk));if(i)mix([.35,.42,-.62,.1,'hold'],seat);mix([-.14,.17,-1.4,-.35,'rest',0,.86],f.fold);const B=beats[say.k],v=B[5]||say.i===i?B:aside;mix([(v[0]+g1*.07*m)*calm,v[1]+g2*.04,(v[2]+g2*.16)*calm,v[3],v[4]],tk);
    mix([-.62,.1,-.8,0,'fist'],ride);mix([i?-.6:.35,i?1:1.2,-.35,.3,'open'],sl);mix([-.88,-.02,-.82,.3,'hold'],ca);return r;});
  let hx=0,look=clamp(f.look,-1.1,1.1),sx=run*.16+go*.035+old*.07+w.push+bow*.8,quick=tk>.3?7:14;const [L,R]=arms;
  if(f.act){f.actT+=dt;const q=f.actT,n=f.act,D={wave:1.8,point:1.6,no:1.3,yes:1.1,bow:1.6,shrug:1.3,slam:.9,think:2.2,cheer:1.6,draw:99,reach:.9,strike:1.1,wipe:1.2}[n]||1.4,k=smooth(0,.25,q)*smooth(D,D-.35,q),u=Math.sin(q*6)*.15;quick=14;
    if(n==='wave'){R.mix([-2.5,.42-Math.sin(q*10)*.12,-.5+Math.sin(q*10)*.3,0,'open',k]);R.bend=0;}
    if(n==='point')R.mix([-1.42,.06,-.1,-.2,'point',k]);
    if(n==='slam'){R.mix([-2.5,.1,-.4,0,'fist',q<.28?smooth(0,.28,q):1-smooth(.28,.42,q)]);if(q>.28)R.mix([-1.3,.1,-.12,0,'fist',k]);sx+=k*.2;quick=30;}
    if(n==='no')look+=Math.sin(q*8.5)*.4*k;if(n==='yes')hx+=(.1+Math.sin(q*8.5)*.2)*k;
    if(n==='bow'){hx+=.2*k;R.mix([-.42,.24,-1.95,-.25,'flat',k,.95]);}
    if(n==='shrug')for(const m of arms)m.mix([-.32,.62,-1.5,1.3,'open',k]);
    if(n==='think'){R.mix([-.95,.05,-2.2,.1,'point',k,.3]);L.mix([-.2,.16,-1.5,-.3,'rest',k,.95]);hx+=.1*k;look+=.14*k;}
    if(n==='cheer')for(const m of arms)m.mix([-2.65,.42,-.24,0,'fist',k]);
    if(n==='draw'){L.mix([-1.5,.02,0,0,'fist',1]);R.mix([-1.45,.25,lerp(-.6,-2.1,f.pull||0),0,'fist',1]);}
    if(n==='reach')R.mix([-1.2,.1,-.45,.2,q<.45?'open':'hold',k]);
    if(n==='strike')for(const m of arms)m.mix([-1,.05,-.35,0,'fist',k]);
    if(n==='wipe'){for(const m of arms)m.mix([-1.15+u,.12,-2.05,.2,'flat',k,.5]);hx+=.15*k;}
    if(q>D){f.act=null;f.actT=0;}}
  arms.forEach((r,i)=>{const n=i?'R':'L',m=i?-1:1,c=clamp(Math.max(-r.a-1.1,Math.abs(r.z)-.9)*.3,0,.42);e('clav'+n,0,m*clamp(r.a*.15,-.3,.12),m*(c+br*.008),12);e('arm'+n,r.a,-m*r.y,m*r.z,quick);b['shoulder'+n].quaternion.copy(hung[i]).slerp(b['arm'+n].quaternion,.5);
    e('fore'+n,r.l,m*r.p*.25,0,quick);b['elbow'+n].rotation.x=b['fore'+n].rotation.x/2;e('wrist'+n,0,m*r.p*.75,0,quick);e('hand'+n,r.bend-.04+tk*g2*.12,0,-m*.05,10);
    const G=f.grip[i];hands[r.h].forEach((v,j)=>G[j]=damp(G[j],v*(1+.12*Math.sin(t*.7+j*1.9+i)),10,dt));b['fing'+n].rotation.z=-m*G[0];b['tip'+n].rotation.z=-m*G[1];b['index'+n].rotation.z=-m*G[2];b['indexTip'+n].rotation.z=-m*G[3];b['thumb'+n].rotation.set(G[4],0,-m*G[5]);b['thumbTip'+n].rotation.z=-m*G[6];});
  // The back bends and turns in three places, against the hips; the head stays level.
  const bank=clamp(-w.turn*s*.011,-.13,.13)+f.sway*.1,sy=-yaw+look*.05;e('spine',sx*.3-sit*.04-sl*.32,-yaw*.5+look*.04,bank*.4-roll*.5,11);e('rib',sx*.35+sit*.03,sy*.7,bank*.3-roll*.35,11);e('chest',sx*.35+br*.014-ride*.02,sy*.9+tk*g1*.05,bank*.3-roll*.2,11);
  const nod=tk*(Math.sin(t*2.9)*.035+Math.sin(t*5.3)*.018);e('neck',-sx*.3+hx*.35+f.lookUp*.4,look*.27,-bank*.4,8);e('head',-sx*.4+hx*.65+f.lookUp*.6+nod+(f.mood==='sad'?.17:0),look*.42,tk*g2*.05-bank*.45+shift*.02,8);
  if(d2<26){ // the face
    f.blink-=dt;if(f.blink<0)f.blink=(Math.random()<.18?.2:1.8+Math.random()*3.6);const bl=f.blink<.15?1-Math.abs(f.blink-.075)/.075:0,[up,tilt,cor,out,open]=moods[f.mood]||moods.calm;
    const z=f.gaze;z[2]-=dt;if(z[2]<0){z[2]=.5+Math.random()*2.2;const w=tk>.5?.5:1;z[0]=(Math.random()-.5)*.24*w;z[1]=(Math.random()-.5)*.12*w;}
    const gy=clamp(look*.4+z[0],-.42,.42),gx=clamp(z[1]+(f.mood==='sad'?.14:0),-.25,.25);for(const q of ['L','R']){const r=b['eye'+q].rotation;r.y=damp(r.y,gy,26,dt);r.x=damp(r.x,gx,26,dt);const l=b['lid'+q].rotation,shut=f.spec.blind?1:Math.max(bl,1-clamp(open,0,1)*.98);l.x=damp(l.x,lerp(-.33-(open-1)*.2*(open>1?1:0),.3,shut*(bl>0||f.spec.blind?1:.62))+gx*.6,45,dt);l.y=r.y*.25;
      const w=b['brow'+q],k=q==='L'?1:-1;w.position.y=damp(w.position.y,w.userData.rest.y+up+tk*.0026*g1+(f.mood==='sly'&&q==='L'?.0045:0),9,dt);w.rotation.z=damp(w.rotation.z,-tilt*k,9,dt);
      const m=b['lip'+q],one=f.mood==='sly'?(q==='L'?1.3:.1):1;m.position.y=damp(m.position.y,m.userData.rest.y+cor*one,10,dt);m.position.x=damp(m.position.x,m.userData.rest.x+out*one*k,10,dt);}
    // The jaw rests closed. With a voice it follows the voice, else it makes the shapes of talk.
    const word=f.mouth??(.5+.5*Math.sin(t*14+Math.sin(t*6.1)*2.2))*(.55+.45*Math.sin(t*3.3+1));b.jaw.rotation.x=damp(b.jaw.rotation.x,-.104+tk*clamp(word)*.19+(f.mood==='afraid'?.03:0)+(f.mood==='happy'&&tk<.3?.012:0),28,dt);}
  if(b.cape){const w=U.uWind.value;e('cape',.04+Math.min(1.15,f.speed*.14)+air*.4+Math.sin(t*3.1)*.05*w,0,Math.sin(t*2.2)*.08*w+f.sway*.3,7);e('tail',.05+Math.min(.5,f.speed*.05)+Math.sin(t*4.3+1)*(.06+.03*Math.min(6,f.speed))*w,0,Math.sin(t*2.7+1)*.1*w,6);}
  f.settle();
}
export const act=(f,n)=>{f.act=n;f.actT=0;};

// ---- animals: one skeleton for all, a sculpted body for each ----
const coats={camel:'#c99c66',donkey:'#8d8178',goat:'#e8e0d2',sheep:'#f1ebdd',cat:'#d8914a'};
export function beast(kind,o={}){const s={...herd[kind],color:coats[kind],...o},plan=herdBones(kind),R=new Rig(plan),B=s.big,k=s.size||1;
  const wear=(part,A,dark,pale)=>{const g=folk['beast-'+part][0],base=R.p.length/3,c=new T.Color(),[a,d,p]=[A,dark,pale||A].map(q=>new T.Color(q));
    for(let i=0;i<g.n;i++){c.copy(a).lerp(p,smooth(-.012,.012,g.cut[i*2+1]/32767)).lerp(d,smooth(-.008,.008,g.cut[i*2]/32767)).multiplyScalar((.62+.38*g.nor[i*4+3]/127)*(.95+.1*((i*7919%101)/101)));R.vert(g.pos[i*3]/16000*B,g.pos[i*3+1]/16000*B,g.pos[i*3+2]/16000*B,c,[0,1,2,3].map(j=>[herdNames[g.bi[i*4+j]],g.bw[i*4+j]/255]));}
    for(const i of g.idx)R.i.push(base+i);};
  wear(kind,s.color,s.dark,s.pale);const [ex,ey,ez,er]=s.eye,[nx,ny,nz,nr]=s.nose;for(const q of [1,-1]){R.ball(ex*q,ey,ez,er,er,er*1.15,kind==='cat'?'#c9c04a':'#1c1310','head',{seg:10,rows:8});if(kind==='cat')R.ball(ex*q*1.12,ey,ez+er*.75,er*.3,er*.75,er*.45,'#100c08','head',{seg:6,rows:5});R.ball((ex+er*.55)*q,ey+er*.45,ez+er*.6,er*.22,er*.22,er*.22,'#ffffff','head',{seg:5,rows:4});if(nr>.02)R.ball(nr*.55*q,ny+nr*.35,nz+nr*.5,nr*.14,nr*.12,nr*.2,'#1a1210','head',{seg:6,rows:5});}
  if(s.saddle){wear('saddle',s.saddle,'#e0b45a');wear('packs','#8a5a35','#3d6a70');R.ring(0,ny+.045,nz-.1,nr*1.16,.013,'#a33a2c','head',{a:Math.PI/2-.35});}
  if(s.bell){const [,x,y,z]=plan.neck2;R.ring(x,y-.02,z,.082,.011,'#a33a2c','neck2',{a:.6});R.ball(x,y-.115,z+.055,.026,.034,.026,'#e0b45a','neck2',{seg:8});}
  const {mesh,bones,settle}=R.mesh(),holder=new T.Group();holder.add(mesh);mesh.scale.setScalar(k);
  // Of every leg: how long its pieces are and which way they lean at rest.
  const legs=['bl','br','fl','fr'].map(n=>{const j=[1,2,3,4].map(i=>plan[n+i]),part=(a,b)=>[b[2]-a[2],b[3]-a[3]],q=[part(j[0],j[1]),part(j[1],j[2]),part(j[2],j[3])],both=n[0]==='b'?[q[0][0]+q[2][0],q[0][1]+q[2][1]]:q[1],last=n[0]==='b'?q[1]:q[2];return{n,at:[j[3][1],j[3][3]],foot:j[3][2],first:q[0],r0:Math.atan2(j[3][3]-j[0][3],j[0][2]-j[3][2]),l1:Math.hypot(...both),l2:Math.hypot(...last),r1:Math.atan2(both[1],-both[0]),r2:Math.atan2(last[1],-last[0])};});
  return{holder,mesh,bones,settle,spec:s,kind,legs,size:plan.bl1[2]/.9*k,t:Math.random()*9,wait:0,speed:0,tall:(plan.head[2]+.3)*k,k,look:0,graze:0,run:0,go:0,step:-1,kick:.8,seat:[s.seat*k,-.1*k],ear:[0,0,1,0]};}
// When in the round each leg begins, back left, back right, front left, front right: walking, trotting, galloping. A camel moves both legs of one side together.
const rounds={camel:[[0,.5,.17,.67],[0,.5,.06,.56],[0,.12,.45,.58]],other:[[0,.5,.25,.75],[0,.5,.5,1],[0,.12,.45,.58]]};
const e2=new T.Euler(),m1=new T.Matrix4(),down=(y,z,t)=>[y*Math.cos(t)-z*Math.sin(t),y*Math.sin(t)+z*Math.cos(t)];
function poseBeast(f,dt){const P=f.holder.position,d2=eye.distanceTo(P);f.wait+=dt;f.skip=(f.skip||0)+1;if(f.skip<(d2>45?3:d2>24?2:1))return;f.skip=0;dt=Math.max(f.wait,.001);f.wait=0;
  const b=f.bones,s=f.spec,t=f.t+=dt,w=follow(f,dt),A=f.holder.rotation.y,k=f.k,K=f.size,v=Math.hypot(w.vx,w.vz)/Math.sqrt(K),near=d2<26,go=f.go=damp(f.go,clamp(v/1.1),8,dt),run=f.run=damp(f.run,smooth(3.4,5.6,v),4,dt),trot=smooth(1.6,2.8,v),R=rounds[f.kind]||rounds.other,off=f.off||=[0,0,0,0];for(let i=0;i<4;i++)off[i]=lerp(lerp(R[0][i],R[1][i],trot),R[2][i],run);
  const sa=Math.sin(A),ca=Math.cos(A),at=(x,z)=>[P.x+(ca*x+sa*z)*k,P.z+(ca*z-sa*x)*k,A],F=tread(f,dt,near,false,{k:K,off,pace:.8,long:.8,rest:(q,i)=>at(...f.legs[i].at),line:(q,i)=>at(f.legs[i].at[0]*.8,f.legs[i].at[1])});
  // The back lies over the ground between the feet, and rocks with the step.
  const h=i=>near&&ground?ground(...at(0,f.legs[i].at[1]).slice(0,2),P.y+.1):P.y,back=clamp((h(0)-P.y)/k,-.6,.6),front=clamp((h(2)-P.y)/k,-.6,.6),long=f.legs[2].at[1]-f.legs[0].at[1],turn=f.ph=(f.step<0?0:f.step)*TAU,L=K/k,wave=Math.cos(turn*2-stands(v)*TAU),r=Math.sin(turn+.6)*run;
  f.rise=damp(f.rise||0,(back+front)/2,10,dt);f.tip=damp(f.tip||0,Math.atan2(back-front,long),8,dt);const drop=.02*L+.05*L*run+.02*L*go,bob=(wave*.016*go*(1-run)+Math.sin(turn-.7)*.05*run)*L,loin=b.loin,rest=loin.userData.rest;
  loin.position.set(rest.x+Math.cos(turn-stands(v)*Math.PI)*.012*L*go*(1-run),rest.y+f.rise-drop+bob,rest.z);const pitch=f.tip+r*.1;loin.rotation.set(pitch,0,Math.sin(turn)*.03*go*(1-run)-clamp(w.turn*v*.012,-.12,.12));b.hips.rotation.set(-r*.16,Math.sin(turn)*.05*go*(1-run),0);b.chest.rotation.set(r*.12,-Math.sin(turn)*.04*go*(1-run)+clamp(w.turn*.1,-.15,.15),0);
  loin.updateMatrix();for(const n of ['hips','chest'])b[n].updateMatrix();v1.set(0,s.seat,-.1).sub(rest).applyMatrix4(loin.matrix);f.seat=[v1.y*k,v1.z*k];
  f.legs.forEach((l,i)=>{const q=F[i],hind=i<2,up=b[hind?'hips':'chest'],n=l.n,X=(q.x-P.x)/k,Z=(q.z-P.z)/k,lift=(q.y-P.y)/k+l.foot*(1+Math.max(0,q.roll)*.8),lean=pitch+up.rotation.x;
    v1.set(ca*X-sa*Z,lift,sa*X+ca*Z).applyMatrix4(m1.multiplyMatrices(loin.matrix,up.matrix).invert()).sub(b[n+1].position);const o=clamp(Math.atan2(v1.x,-v1.y),-.45,.45);let y=-Math.hypot(v1.x,v1.y),z=v1.z,t0=0;
    if(!hind){t0=-.4*turnOf(Math.atan2(z,-y)-l.r0);const e=down(...l.first,t0);y-=e[0];z-=e[1];}
    const d=clamp(Math.hypot(y,z),Math.abs(l.l1-l.l2)+.03*L,l.l1+l.l2-.0005*L),to=Math.atan2(z,-y),a=Math.acos(clamp((l.l1**2+d*d-l.l2**2)/(2*l.l1*d),-1,1)),c=Math.acos(clamp((l.l2**2+d*d-l.l1**2)/(2*l.l2*d),-1,1)),T1=l.r1-to-a,T2=l.r2-to+c;
    // A hind leg keeps thigh and shank side by side; a front leg swings from the shoulder and folds at the knee.
    b[n+1].rotation.set(hind?T1:t0,0,o,'ZXY');b[n+2].rotation.x=hind?T2-T1:T1-t0;b[n+3].rotation.x=hind?T1-T2:T2-T1;b[n+4].rotation.x=q.roll*.7-q.tilt-lean-(hind?T1:T2);});
  // Neck, head, jaw, ears and tail have a mind of their own.
  const g=f.graze=damp(f.graze,f.grazing?1:0,2.5,dt),G=s.graze,nod=(Math.sin(turn*2+.5)*.05*(1-run)+r*.12)*go,look=clamp(f.look,-1,1)*(1-g*.6),sway=Math.sin(t*.37)*.1*(1-go),e=(n,x,y,z,k=6)=>{const r=b[n].rotation;r.x=damp(r.x,x,k,dt);r.y=damp(r.y,y,k,dt);r.z=damp(r.z,z,k,dt);};
  e('neck1',g*G[0]+nod*.6-pitch*.7,look*.2+sway*.5,0);e('neck2',g*G[1]+nod*.3-pitch*.2,look*.22+sway,0);e('neck3',g*G[2]-nod*.4,look*.24+sway,0);e('head',g*G[3]-nod*.5-run*.1+Math.sin(t*.9)*.04,look*.3,Math.sin(t*.53)*.04);
  const chew=g>.6||Math.sin(t*.21+f.k*7)>.35&&f.kind!=='cat'?1:0;b.jaw.rotation.set(damp(b.jaw.rotation.x,chew*(.05+.05*Math.sin(t*7)),12,dt),chew*Math.sin(t*3.5)*.06,0);
  const E=f.ear;if((E[2]-=dt)<0){E[2]=.4+Math.random()*3.5;E[Math.random()*2|0]=.7;}for(const i of [0,1]){E[i]=damp(E[i],0,9,dt);const r=b[i?'earr':'earl'].rotation;r.y=(i?1:-1)*(E[i]-run*.5);r.x=-run*.5+E[i]*.3;}
  const wag=f.kind==='cat'?.35:.2;for(const [i,n] of ['tail1','tail2','tail3'].entries()){const r=b[n].rotation;r.z=Math.sin(t*2.1-i*.9)*wag*(i?.8:.6);r.x=(f.kind==='cat'||f.kind==='goat'?0:run*.35)+Math.sin(t*1.3-i*.7)*.07;}
  f.settle();}
export const pose=(f,dt)=>f.kind==='man'?poseMan(f,dt):poseBeast(f,dt);
