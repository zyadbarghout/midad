// People and animals: one skin each over a small skeleton, shaped by code and moved by code. All of them are invented.
import {T,U,material,lerp,clamp,damp,smooth} from './gfx.js';
import {bones as plan,names,LEAN,ARM,UPPER,LOWER,EYE,EYE_R,HEAD_Y} from './bones.js';
const skinMat=material('folk',{side:T.DoubleSide});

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
    const m=new T.SkinnedMesh(g,skinMat);m.add(list[0]);m.updateMatrixWorld(true);m.bind(new T.Skeleton(list));m.castShadow=m.receiveShadow=true;m.frustumCulled=false;return{mesh:m,bones};
  }
}

// ---- people: put together from the parts that tools/gharib-folk.mjs sculpted ----
const humanMat=material('human');let folk=null;export const eye=new T.Vector3(); // where the camera is: far people are drawn with fewer triangles
export async function loadFolk(){const b=await (await fetch('folk.bin')).arrayBuffer(),n=new DataView(b).getUint32(0,true),h=JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,n)));folk={};
  for(const k in h)folk[k]=h[k].map(q=>{let p=q.at;const take=(A,c)=>{const v=new A(b,p,c);p+=c*A.BYTES_PER_ELEMENT;return v;};return{n:q.v,pos:take(Int16Array,q.v*3),nor:take(Int8Array,q.v*4),cut:take(Int16Array,q.v*2),bi:take(Uint8Array,q.v*4),bw:take(Uint8Array,q.v*4),idx:take(Uint16Array,q.i)};});}
const id=n=>names.indexOf(n),mirror=names.map(n=>/[a-z]L$/.test(n)&&names.includes(n.slice(0,-1)+'R')?id(n.slice(0,-1)+'R'):id(n)),onArm=names.map(n=>/^(arm|fore|hand|fing)/.test(n)?1:/^clav/.test(n)?.55:0);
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
  names.forEach((n,k)=>{const [up,x,y,z]=plan[n];if(up){const q=plan[up];list[k].position.set(x-q[1],y-q[2],z-q[3]);bones[up].add(list[k]);}else list[k].position.set(x,y,z);if(/^arm/.test(n)){const q=Math.sign(x);list[k].position.x+=q*(G*.05-(1-o.wide)*.16);list[k].rotation.z=q*LEAN;}list[k].userData.rest=list[k].position.clone();});
  const near=o.plain?null:build(o,face,false),low=build(o,face,true),mesh=new T.SkinnedMesh(near||low,humanMat),sk=new T.Skeleton(list);
  // The bones stay out of the scene and are worked out only when the pose changes, so a crowd costs little.
  let posed=true;list[0].updateMatrixWorld(true);sk.calculateInverses();mesh.bind(sk,new T.Matrix4());mesh.bindMode='detached';const work=sk.update.bind(sk);sk.update=()=>{if(posed){posed=false;work();}};const settle=()=>{list[0].updateMatrixWorld(true);posed=true;};mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false;
  const k=o.height*(o.child?.74:1),holder=new T.Group();holder.add(mesh);mesh.scale.setScalar(k);const big=o.head||(o.child?1.42:she?1.07:1.09);bones.head.position.y-=o.child?.03:.012;bones.neck.position.y-=o.child?.012:.004;bones.neck.scale.setScalar(o.child?1.12:1);bones.head.scale.setScalar(big/(o.child?1.12:1));
  return{holder,mesh,bones,settle,wait:0,spec:o,face,near,low,tall:1.9*k,ph:Math.random()*6,t:Math.random()*20,speed:0,vy:0,air:0,talk:0,talking:false,mouth:null,mood:'calm',blink:1+Math.random()*3,gaze:[0,0,0],act:null,actT:0,sit:0,ride:0,carry:0,slide:0,look:0,lookUp:0,turn:0,sway:0,squash:0,cloth:[0,0,0,0],go:0,run:0,k,kind:'man'};
}
export function dispose(f){for(const g of new Set([f.near,f.low,f.mesh.geometry]))g?.dispose();f.mesh.skeleton?.dispose();}

// raise of the brows, their slant, corners of the mouth up and out, how open the eyes are
const moods={calm:[0,0,.0004,0,1],happy:[.003,.06,.0046,.0036,.8],angry:[-.0042,-.34,-.0022,-.001,.86],sad:[.002,.3,-.0034,-.0012,.8],afraid:[.0062,.24,-.001,.0014,1.22],sly:[.0005,-.16,.0026,.0012,.7]};
// Moves a person's bones. f.act is one gesture that runs once.
export function poseMan(f,dt){
  const d2=eye.distanceTo(f.holder.position);if(f.near||d2<7){if(!f.near&&d2<6.5)f.near=build(f.spec,f.face,false);const want=f.near&&d2<(f.mesh.geometry===f.near?17:15)?f.near:f.low;if(f.mesh.geometry!==want)f.mesh.geometry=want;}
  f.wait+=dt;f.skip=(f.skip||0)+1;if(f.skip<(d2>34?4:d2>19?3:d2>12?2:1))return;f.skip=0;dt=f.wait;f.wait=0;
  const b=f.bones,t=f.t+=dt,s=f.speed;f.go=damp(f.go,clamp(s/1.25),9,dt);f.run=damp(f.run,smooth(2.8,6.2,s),7,dt);const go=f.go,run=f.run,TAU=Math.PI*2;f.ph+=dt*(s>.1?2.7+s*1.72:0);
  const A=go*lerp(.4,.86,run),ph=f.ph,sn=Math.sin(ph),cs=Math.cos(ph),air=f.air=damp(f.air,f.flying?1:0,13,dt),br=Math.sin(t*1.55),old=f.spec.old?1:0;
  const e=(n,x,y,z,k=16)=>{const r=b[n].rotation;r.x=damp(r.x,x,k,dt);r.y=damp(r.y,y,k,dt);r.z=damp(r.z,z,k,dt);};
  const sit=f.sit=damp(f.sit,f.sitting?1:0,7,dt),ride=f.ride=damp(f.ride,f.riding?1:0,12,dt),sl=f.slide=damp(f.slide,f.sliding?1:0,9,dt),ca=f.carry=damp(f.carry,f.carrying?1:0,8,dt);
  f.talk=damp(f.talk,f.talking?1:0,6,dt);const tk=f.talk,g1=Math.sin(t*2.1)*Math.sin(t*.83+1),g2=Math.sin(t*1.7+2)*Math.sin(t*1.21),still=(1-go)*(1-air)*(1-sit)*(1-ride)*(1-sl),shift=Math.sin(t*.43+f.k*40)*still;
  f.squash=damp(f.squash,0,10,dt);
  // legs: the knee folds while the foot is in the air, the foot stays flat while it carries
  const knee=q=>A*(1.55*Math.max(0,Math.cos(q+.45))**1.4+.16),lead=.05*go+.1*run;
  let lL=-sn*A-lead,lR=sn*A-lead,kL=knee(ph),kR=knee(ph+Math.PI),oL=.02+shift*.02,oR=-.02+shift*.02;
  lL=lerp(lL,-.85,air*.85);kL=lerp(kL,1.2,air*.85);lR=lerp(lR,.22,air*.85);kR=lerp(kR,.6,air*.85);
  lL=lerp(lL,-1.42,sit);lR=lerp(lR,-1.42,sit);kL=lerp(kL,2.2,sit);kR=lerp(kR,2.2,sit);oL=lerp(oL,.66,sit);oR=lerp(oR,-.66,sit);
  lL=lerp(lL,-1.12,ride);lR=lerp(lR,-1.12,ride);kL=lerp(kL,1.05,ride);kR=lerp(kR,1.05,ride);oL=lerp(oL,.42,ride);oR=lerp(oR,-.42,ride);
  lL=lerp(lL,-1.05,sl);kL=lerp(kL,.45,sl);lR=lerp(lR,-.5,sl);kR=lerp(kR,1.35,sl);
  const sq=f.squash*.75+sl*.25;lL-=sq;lR-=sq;kL+=sq*1.9;kR+=sq*1.9;
  e('legL',lL,0,oL,24);e('legR',lR,0,oR,24);e('shinL',kL,0,0,24);e('shinR',kR,0,0,24);
  const foot=(l,k,q)=>clamp(-(l+k)*lerp(.9,.35,clamp(Math.cos(q+.45)*go))+go*.32*Math.max(0,-Math.cos(q+1.3))*A,-.7,.75);e('footL',foot(lL,kL,ph)*(1-sit),0,0,20);e('footR',foot(lR,kR,ph+Math.PI)*(1-sit),0,0,20);
  const bob=(-.5+.5*Math.cos(ph*2))*(.018+.03*run)*go;b.hips.position.y=b.hips.userData.rest.y+(bob+run*go*.03*Math.abs(cs)+br*.0025)*(1-ride)-sit*.66-sl*.4-sq*.33;b.hips.position.x=(sn*.012*go+shift*.014)*(1-sit);
  e('hips',0,-sn*.13*A*(1-sl),cs*.035*go+shift*.025,16);
  // skirts: the front goes with the leading leg, the back with the other, and both come a little late
  const F=Math.min(lL,lR,0)*.86,K=Math.max(lL,lR,0)*.8,c=f.cloth;c[0]=damp(c[0],F,15,dt);c[1]=damp(c[1],K,13,dt);c[2]=damp(c[2],Math.max(kL*(lL<lR?1:0),kR*(lR<=lL?1:0)),12,dt);const late=clamp(s*.02)*(1-run*.4),wv=Math.sin(t*2.3+f.k*9)*.012*U.uWind.value;
  e('skF',c[0]*(1-sit*.08),0,0,40);e('skB',c[1]+late*.5+wv,0,0,40);e('skF2',Math.max(0,c[2]*.35)*(1-air*.4)+sit*1.75+ride*.75,0,0,18);e('skB2',Math.max(0,-c[1]*.2)+late*1.2+wv*2+sit*.3,0,0,9);
  const spread=.02+run*.05+air*.12;e('skL',(lL+(sit+ride)*.0)*.45,0,spread+oL*.75,20);e('skR',lR*.45,0,-spread+oR*.75,20);
  // arms
  const lean=run*.16+go*.035+old*.07,fat=Math.max(0,f.spec.girth-1)*.22,rest=.1+fat;let aL=sn*A*.85+.04*br*.4+.03,aR=-sn*A*.85+.03,zL=rest+run*.08,zR=-rest-run*.08,fL=-.24-A*lerp(.3,1.15,run)-Math.max(0,-sn)*A*.35,fR=-.24-A*lerp(.3,1.15,run)-Math.max(0,sn)*A*.35,tL=0,tR=0,cu=.28+run*.75;
  aL=lerp(aL,-.5,air*.7);aR=lerp(aR,-.35,air*.7);zL=lerp(zL,.95,air*.75);zR=lerp(zR,-.95,air*.75);
  // talking hands
  const calmer=old?.7:1;aL+=tk*(-.3+g1*.24)*calmer;aR+=tk*(-.42+g2*.3)*calmer;fL+=tk*(-1.05+g2*.34)*calmer;fR+=tk*(-1.18+g1*.4)*calmer;zL+=tk*(.1+g2*.06);zR-=tk*(.1+g1*.06);tL+=tk*.7;tR-=tk*.7;cu=lerp(cu,.12+.12*g1,tk);
  aL=lerp(aL,-.5,sit*(1-tk));aR=lerp(aR,-.5,sit*(1-tk));fL=lerp(fL,-.85,sit*(1-tk));fR=lerp(fR,-.85,sit*(1-tk));
  aL=lerp(aL,-.62,ride);aR=lerp(aR,-.62,ride);fL=lerp(fL,-.8,ride);fR=lerp(fR,-.8,ride);cu=lerp(cu,1.1,ride);
  aL=lerp(aL,.35,sl);aR=lerp(aR,-.6,sl);zL=lerp(zL,1.2,sl);zR=lerp(zR,-1.0,sl);
  aL=lerp(aL,-.88,ca);aR=lerp(aR,-.88,ca);fL=lerp(fL,-.82,ca);fR=lerp(fR,-.82,ca);zL=lerp(zL,-.02,ca);zR=lerp(zR,.02,ca);cu=lerp(cu,.35,ca);
  let hx=0,hy=clamp(f.look,-1.1,1.1),sx=lean,sy=sn*.1*go,quick=14,cR=null;
  if(f.act){f.actT+=dt;const q=f.actT,n=f.act,D={wave:1.8,point:1.6,no:1.3,yes:1.1,bow:1.6,shrug:1.3,slam:.9,think:2.2,cheer:1.6,draw:99,reach:.9,strike:1.1,wipe:1.2}[n]||1.4,w=smooth(0,.25,q)*smooth(D,D-.35,q);
    if(n==='wave'){aR=lerp(aR,-2.5,w);zR=lerp(zR,-.42+Math.sin(q*10)*.12,w);fR=lerp(fR,-.5+Math.sin(q*10)*.3,w);cR=.02;}
    if(n==='point'){aR=lerp(aR,-1.42,w);fR=lerp(fR,-.1,w);zR=lerp(zR,-.06,w);cR=.5;}
    if(n==='slam'){const k=q<.28?smooth(0,.28,q):1-smooth(.28,.42,q);aR=lerp(aR,-2.5,k);fR=lerp(fR,-.4,k);if(q>.28){aR=lerp(aR,-1.3,w);fR=lerp(fR,-.12,w);}sx+=w*.2;quick=30;cR=.1;}
    if(n==='no')hy+=Math.sin(q*8.5)*.4*w;if(n==='yes')hx+=(.1+Math.sin(q*8.5)*.2)*w;
    if(n==='bow'){sx+=.5*w;hx+=.2*w;aR=lerp(aR,-.95,w);fR=lerp(fR,-1.7,w);zR=lerp(zR,.28,w);cR=.05;}
    if(n==='shrug'){aL=lerp(aL,-.32,w);aR=lerp(aR,-.32,w);fL=lerp(fL,-1.5,w);fR=lerp(fR,-1.5,w);zL=lerp(zL,.62,w);zR=lerp(zR,-.62,w);tL=lerp(tL,1.2,w);tR=lerp(tR,-1.2,w);}
    if(n==='think'){aR=lerp(aR,-1.05,w);fR=lerp(fR,-2.1,w);zR=lerp(zR,.24,w);hx+=.1*w;hy+=.14*w;cR=.75;}
    if(n==='cheer'){aL=lerp(aL,-2.65,w);aR=lerp(aR,-2.65,w);zL=lerp(zL,.42,w);zR=lerp(zR,-.42,w);}
    if(n==='draw'){aL=lerp(aL,-1.5,1);fL=0;zL=.02;aR=lerp(aR,-1.45,1);fR=lerp(-.6,-2.1,f.pull||0);zR=-.25;sy=.0;cR=1.2;cu=1.2;}
    if(n==='reach'){aR=lerp(aR,-1.2,w);fR=lerp(fR,-.45,w);sx+=.24*w;}
    if(n==='strike'){aL=lerp(aL,-1.0,w);aR=lerp(aR,-1.0,w);fL=lerp(fL,-.35,w);fR=lerp(fR,-.35,w);sx+=.7*w;}
    if(n==='wipe'){const u=Math.sin(q*6)*.15;aL=lerp(aL,-1.35+u,w);aR=lerp(aR,-1.35+u,w);fL=lerp(fL,-1.75,w);fR=lerp(fR,-1.75,w);zL=lerp(zL,-.2,w);zR=lerp(zR,.2,w);hx+=.15*w;}
    if(q>D){f.act=null;f.actT=0;}}
  const lift=(a,z)=>clamp(Math.max(-a-1.1,Math.abs(z)-.9)*.3,0,.42);e('clavL',0,0,lift(aL,zL)+br*.008,12);e('clavR',0,0,-lift(aR,zR)-br*.008,12);
  e('armL',aL,0,zL,quick);e('armR',aR,0,zR,quick);e('foreL',fL,tL*.6,0,quick);e('foreR',fR,tR*.6,0,quick);e('handL',tk*g1*.25-.05,tL*.5,-.04,12);e('handR',tk*g2*.25-.05,tR*.5,.04,12);e('fingL',0,0,-cu,10);e('fingR',0,0,cR??cu,10);
  e('spine',sx*.5-sit*.04+sl*-.32,sy,f.sway*.1-shift*.02,10);e('chest',sx*.5+br*.014-ride*.02,-sy*1.7+sn*.06*A+tk*g1*.05,-shift*.012,10);
  const nod=tk*(Math.sin(t*2.9)*.035+Math.sin(t*5.3)*.018);e('neck',-lean*.35+hx*.35+f.lookUp*.4,hy*.32,0,8);e('head',-lean*.5+hx*.65+f.lookUp*.6+nod+(f.mood==='sad'?.17:0),hy*.46,tk*g2*.06+f.sway*-.07+shift*.02,8);
  if(d2<26){ // the face
    f.blink-=dt;if(f.blink<0)f.blink=(Math.random()<.18?.2:1.8+Math.random()*3.6);const bl=f.blink<.15?1-Math.abs(f.blink-.075)/.075:0,[up,tilt,cor,out,open]=moods[f.mood]||moods.calm;
    const z=f.gaze;z[2]-=dt;if(z[2]<0){z[2]=.5+Math.random()*2.2;const w=tk>.5?.5:1;z[0]=(Math.random()-.5)*.24*w;z[1]=(Math.random()-.5)*.12*w;}
    const gy=clamp(hy*.4+z[0],-.42,.42),gx=clamp(z[1]+(f.mood==='sad'?.14:0),-.25,.25);for(const q of ['L','R']){const r=b['eye'+q].rotation;r.y=damp(r.y,gy,26,dt);r.x=damp(r.x,gx,26,dt);const l=b['lid'+q].rotation,shut=f.spec.blind?1:Math.max(bl,1-clamp(open,0,1)*.98);l.x=damp(l.x,lerp(-.33-(open-1)*.2*(open>1?1:0),.3,shut*(bl>0||f.spec.blind?1:.62))+gx*.6,45,dt);l.y=r.y*.25;
      const w=b['brow'+q],k=q==='L'?1:-1;w.position.y=damp(w.position.y,w.userData.rest.y+up+tk*.0026*g1+(f.mood==='sly'&&q==='L'?.0045:0),9,dt);w.rotation.z=damp(w.rotation.z,-tilt*k,9,dt);
      const m=b['lip'+q],one=f.mood==='sly'?(q==='L'?1.3:.1):1;m.position.y=damp(m.position.y,m.userData.rest.y+cor*one,10,dt);m.position.x=damp(m.position.x,m.userData.rest.x+out*one*k,10,dt);}
    // The jaw rests closed. With a voice it follows the voice, else it makes the shapes of talk.
    const word=f.mouth??(.5+.5*Math.sin(t*14+Math.sin(t*6.1)*2.2))*(.55+.45*Math.sin(t*3.3+1));b.jaw.rotation.x=damp(b.jaw.rotation.x,-.104+tk*clamp(word)*.19+(f.mood==='afraid'?.03:0)+(f.mood==='happy'&&tk<.3?.012:0),28,dt);}
  if(b.cape){const w=U.uWind.value;e('cape',.04+Math.min(1.15,s*.14)+air*.4+Math.sin(t*3.1)*.05*w,0,Math.sin(t*2.2)*.08*w+f.sway*.3,7);e('tail',.05+Math.min(.5,s*.05)+Math.sin(t*4.3+1)*(.06+.03*s)*w,0,Math.sin(t*2.7+1)*.1*w,6);}
  f.settle();
}
export const act=(f,n)=>{f.act=n;f.actT=0;};

// Four-legged friends from one plan.
const beasts={
  camel:{h:1.55,len:1.5,wide:.36,deep:.44,neck:[[0,1.62,.78],[0,1.38,1.2],[0,1.62,1.55],[0,2.12,1.62]],nr:[.21,.15,.12,.115],head:[0,2.2,1.76],hs:[.12,.135,.24],leg:.095,color:'#c99c66',dark:'#a87c4c',hump:true,ear:.05,tail:.5,rate:.62},
  donkey:{h:.95,len:.95,wide:.26,deep:.28,neck:[[0,1.05,.46],[0,1.22,.66],[0,1.36,.78]],nr:[.15,.12,.105],head:[0,1.38,.95],hs:[.1,.115,.21],leg:.06,color:'#8d8178',dark:'#5d534d',ear:.2,tail:.35,rate:1},
  goat:{h:.55,len:.62,wide:.17,deep:.2,neck:[[0,.62,.28],[0,.74,.4],[0,.84,.46]],nr:[.1,.08,.07],head:[0,.86,.56],hs:[.065,.075,.13],leg:.035,color:'#e8e0d2',dark:'#6a4d38',ear:.09,tail:.08,horn:true,rate:1.7},
  sheep:{h:.52,len:.66,wide:.25,deep:.26,neck:[[0,.62,.32],[0,.7,.44]],nr:[.13,.1],head:[0,.74,.54],hs:[.075,.085,.13],leg:.038,color:'#f1ebdd',dark:'#4a3c34',ear:.08,tail:.1,wool:true,rate:1.7},
  cat:{h:.2,len:.3,wide:.075,deep:.075,neck:[[0,.24,.15],[0,.28,.2]],nr:[.055,.05],head:[0,.315,.24],hs:[.062,.055,.058],leg:.018,color:'#d8914a',dark:'#b06a2c',ear:.04,tail:.3,up:true,rate:3}};
export function beast(kind,o={}){
  const s={...beasts[kind],...o},{h,len}=s,L=len/2,front=L*.78,back=-L*.8,bones={root:[null,0,0,0],body:['root',0,h,0],neck:['body',...s.neck[0]],head:['neck',...s.neck[s.neck.length-1]],tail:['body',0,h+s.deep*.6,-L*1.05]};
  for(const [n,x,z] of [['fl',1,front],['fr',-1,front],['bl',1,back],['br',-1,back]]){bones[n]=['body',x*s.wide*.62,h,z];bones[n+'k']=[n,x*s.wide*.62,h*.5,z];}
  const R=new Rig(bones),c=s.color,d=s.dark;
  R.ball(0,h+s.deep*.45,0,s.wide,s.deep,L*1.16,c,'body',{seg:20,rows:14});R.ball(0,h+s.deep*.5,front*.85,s.wide*.92,s.deep*1.04,L*.5,c,'body');R.ball(0,h+s.deep*.5,back*.85,s.wide*.96,s.deep*1.02,L*.48,c,'body');
  if(s.hump){R.ball(0,h+s.deep*1.35,-.12,s.wide*.72,.42,.44,c,'body',{seg:16});R.ball(0,h+s.deep*1.85,-.14,.14,.2,.22,d,'body',{seg:10});}
  if(s.wool)for(let i=0;i<34;i++){const a=i*2.4,y=Math.cos(i*1.7),r=Math.sqrt(1-y*y);R.ball(Math.cos(a)*r*s.wide*.92,h+s.deep*.45+y*s.deep*.85,Math.sin(a)*r*L*1.05,.1,.1,.1,c,'body',{seg:7,rows:5});}
  const nk=s.neck;for(let i=0;i<nk.length-1;i++)for(let k=0;k<5;k++){const t=k/5,p=nk[i],q=nk[i+1],r=lerp(s.nr[i],s.nr[i+1],t);R.ball(0,lerp(p[1],q[1],t),lerp(p[2],q[2],t),r*.86,r*1.25,r*1.12,c,i===0&&k<2?'body':'neck',{seg:12,rows:8});}
  const [hx,hy,hz]=s.head,[a,b2,l]=s.hs;R.ball(0,hy,hz-l*.25,a,b2,l*.62,c,'head',{seg:14});R.ball(0,hy-b2*.25,hz+l*.45,a*.78,b2*.68,l*.55,kind==='donkey'?'#d9d0c5':c,'head',{seg:12});R.ball(0,hy-b2*.3,hz+l*.92,a*.55,b2*.4,l*.14,d,'head',{seg:9});
  for(const q of [1,-1]){R.ball(a*.86*q,hy+b2*.25,hz,a*.2,b2*.2,l*.1,'#1c1310','head',{seg:8,rows:6});R.ball(a*.95*q,hy+b2*.32,hz+l*.04,a*.06,b2*.06,l*.03,'#ffffff','head',{seg:5,rows:4});R.ball(a*.75*q,hy+b2*.8+s.ear*.6,hz-l*.42,s.ear*.32,s.ear,s.ear*.2,s.ear>.15?d:c,'head',{seg:8,rows:7,c:-.3*q});if(s.horn)for(let i=0;i<5;i++)R.ball(a*(.4+i*.08)*q,hy+b2+i*.035,hz-l*.3-i*i*.012,.016-.002*i,.028,.016-.002*i,'#5a4a3a','head',{seg:6,rows:5});}
  if(s.horn)R.ball(0,hy-b2*1.1,hz+l*.35,.014,.06,.016,d,'head',{seg:6,rows:5});
  for(const n of ['fl','fr','bl','br']){const x=bones[n][1],z=bones[n][3],r=s.leg,W=v=>{const t=smooth(h*.56,h*.44,v.y);return[[n,1-t],[n+'k',t]];};R.shell([[h*1.12,r*1.7,r*2.1],[h*.85,r*1.35,r*1.7],[h*.56,r*.85,r],[h*.5,r*.95,r*1.05],[h*.4,r*.72,r*.8],[h*.12,r*.66,r*.74],[h*.06,r*.9,r*1.05,0,0,d],[0,r*1.0,r*1.2,0,r*.2,d]],c,v=>W(v),{x,seg:10});
    const m=R.p.length/3;for(let i=m-8*11;i<m;i++)R.p[i*3+2]+=z;}
  for(let i=0;i<6;i++){const t=i/5;R.ball(0,h+s.deep*.6+(s.up?t*s.tail:-t*s.tail),-L*1.05-(s.up?Math.sin(t*2)*.05:.04),s.leg*.4*(i>4?1.6:1),s.tail*.12,s.leg*.4*(i>4?1.6:1),i>4?d:c,'tail',{seg:6,rows:5});}
  if(s.saddle){const y=h+s.deep*1.32;R.shell([[y+.32,.1,.16,0,-.12,'#e0b45a'],[y+.2,.3,.42,0,-.12],[y-.06,.42,.56,0,-.12],[y-.42,.47,.6,0,-.12],[y-.5,.475,.61,0,-.12,'#e0b45a'],[y-.56,.475,.61,0,-.12,s.saddle]],s.saddle,'body',{seg:22,cap:.02});R.ball(0,y+.36,.16,.06,.1,.05,'#7a4a2a','body');R.ball(0,y+.38,-.46,.09,.12,.05,'#7a4a2a','body');for(const q of [1,-1]){R.ball(.47*q,y-.42,-.35,.13,.22,.2,'#8a5a35','body');R.ball(.47*q,y-.42,.18,.1,.2,.16,'#3d6a70','body');}R.ring(0,hy,hz+l*.35,a*.85,.014,'#a33a2c','head',{a:Math.PI/2,sz:.9});}
  if(s.bell){const p=nk[1];R.ring(0,p[1]-.05,p[2]-.02,s.nr[1]*1.02,.014,'#a33a2c','neck',{a:.7});R.ball(0,p[1]-.2,p[2]+.12,.035,.045,.035,'#e0b45a','neck',{seg:8});}
  const {mesh,bones:B}=R.mesh(),holder=new T.Group();holder.add(mesh);const k=o.size||1;mesh.scale.setScalar(k);
  return{holder,mesh,bones:B,spec:s,kind,ph:Math.random()*6,t:Math.random()*9,speed:0,tall:(hy+.3)*k,k,look:0,sway:0,graze:0,sit:0,seat:(h+s.deep*(s.hump?1.35:.95))*k,moods:0};
}
export function poseBeast(f,dt){
  const b=f.bones,s=f.spec,t=f.t+=dt,v=f.speed,go=clamp(v/1.5),A=go*lerp(.35,.72,smooth(2,10,v)),h=s.h;f.ph+=dt*(v>.05?(2+v*.95)*s.rate+1.2:0);f.kneel=damp(f.kneel||0,f.kneeling?1:0,3,dt);const kn=f.kneel;
  // A camel moves both legs of one side together, the others cross over.
  const off=f.kind==='camel'?{fl:.5,bl:0,fr:.5+Math.PI,br:Math.PI}:v>5?{fl:0,fr:.6,bl:3.2,br:3.8}:{fl:0,br:.3,fr:Math.PI,bl:Math.PI+.3};
  for(const n of ['fl','fr','bl','br']){const p=f.ph+off[n],r=b[n].rotation,q=b[n+'k'].rotation,back=n[0]==='b';r.x=damp(r.x,lerp(-Math.sin(p)*A,back?-1.3:-1.35,kn),18,dt);q.x=damp(q.x,lerp((back?.9:1.25)*Math.max(0,Math.cos(p))*A+.03,back?2.5:2.45,kn),18,dt);}
  b.body.position.y=b.body.userData.rest.y+Math.abs(Math.sin(f.ph))*.035*h*go-kn*h*.68;b.body.rotation.x=damp(b.body.rotation.x,Math.sin(f.ph*2)*.03*go+(f.pitch||0),9,dt);b.body.rotation.z=Math.sin(f.ph)*.025*go;
  f.graze=damp(f.graze,f.grazing?1:0,2.5,dt);b.neck.rotation.x=damp(b.neck.rotation.x,f.graze*(f.kind==='camel'?1.5:1.25)+Math.sin(t*.8)*.04+Math.sin(f.ph*2)*.06*go,7,dt);b.neck.rotation.y=damp(b.neck.rotation.y,clamp(f.look,-.9,.9)*.7+Math.sin(t*.37)*.12*(1-go),4,dt);
  b.head.rotation.x=damp(b.head.rotation.x,-f.graze*.35+Math.sin(t*1.1)*.05,6,dt);b.head.rotation.y=damp(b.head.rotation.y,clamp(f.look,-.9,.9)*.4,4,dt);b.tail.rotation.z=Math.sin(t*2.4)*.25;b.tail.rotation.x=Math.sin(t*1.7)*.1+.12;
}
export const pose=(f,dt)=>f.kind==='man'?poseMan(f,dt):poseBeast(f,dt);
