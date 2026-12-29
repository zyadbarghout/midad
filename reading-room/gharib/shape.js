// Builds everything that stands still. One call draws a thing and, with solid, also makes it firm, so what you see is what you bump into.
import {T,dice,lerp,smooth} from './gfx.js';
const unit=new Map(),once=(key,make)=>unit.get(key)||(unit.set(key,make()),unit.get(key));

// A box with its edges cut, as wood and plaster have.
function cutBox(w,h,d,b){
  const p=[],n=[],ix=[],x=w/2,y=h/2,z=d/2;b=Math.min(b,x*.6,y*.6,z*.6);
  const quad=(a,c,e,f)=>{const u=new T.Vector3().subVectors(c,a),v=new T.Vector3().subVectors(e,a),m=u.cross(v).normalize(),k=p.length/3;if(m.dot(a)<0){[c,f]=[f,c];m.negate();}for(const q of [a,c,e,f]){p.push(q.x,q.y,q.z);n.push(m.x,m.y,m.z);}ix.push(k,k+1,k+2,k,k+2,k+3);};
  const v=(sx,sy,sz,ax)=>new T.Vector3(sx*(ax===0?x:x-b),sy*(ax===1?y:y-b),sz*(ax===2?z:z-b));
  for(let ax=0;ax<3;ax++)for(const s of [-1,1]){const q=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,c])=>{const g=[0,0,0];g[ax]=s;g[(ax+1)%3]=a;g[(ax+2)%3]=c;return v(...g,ax);});quad(...q);}
  for(let ax=0;ax<3;ax++){const a1=(ax+1)%3,a2=(ax+2)%3;for(const s of [-1,1])for(const t of [-1,1]){const g=e=>{const k=[0,0,0];k[ax]=e;k[a1]=s;k[a2]=t;return k;};quad(v(...g(-1),a1),v(...g(1),a1),v(...g(1),a2),v(...g(-1),a2));}}
  for(const sx of [-1,1])for(const sy of [-1,1])for(const sz of [-1,1]){const a=v(sx,sy,sz,0),c=v(sx,sy,sz,1),e=v(sx,sy,sz,2),m=new T.Vector3(sx,sy,sz).normalize(),k=p.length/3;for(const q of sx*sy*sz>0?[a,c,e]:[a,e,c]){p.push(q.x,q.y,q.z);n.push(m.x,m.y,m.z);}ix.push(k,k+1,k+2);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setIndex(ix);return g;
}
// A wall with an opening: 'point' for the pointed arch, 'round' for the horseshoe.
function archWall(w,h,d,ow,oh,kind){
  const s=new T.Shape([new T.Vector2(-w/2,0),new T.Vector2(-ow/2,0)]),r=ow/2,spring=oh-(kind==='point'?r*1.25:r);
  s.lineTo(-r,spring);
  if(kind==='point'){s.quadraticCurveTo(-r,spring+r*.85,0,oh);s.quadraticCurveTo(r,spring+r*.85,r,spring);}
  else for(let i=1;i<=14;i++){const a=Math.PI-(Math.PI*i/14);s.lineTo(Math.cos(a)*r,spring+Math.sin(a)*r);}
  s.lineTo(r,0);s.lineTo(w/2,0);s.lineTo(w/2,h);s.lineTo(-w/2,h);s.closePath();
  const g=new T.ExtrudeGeometry(s,{depth:d,bevelEnabled:false,curveSegments:7});g.translate(0,0,-d/2);return g;
}

const m4=new T.Matrix4(),q4=new T.Quaternion(),e3=new T.Euler(),v3=new T.Vector3(),s3=new T.Vector3(),n3=new T.Matrix3(),col=new T.Color();
export class Shape{
  constructor(seed=1){this.chunks=new Map();this.solid=[];this.lamps=[];this.r=dice(seed);this.o={x:0,y:0,z:0,a:0,s:1};this.stack=[];this.cell=70;}
  // Everything drawn inside fn is placed at this point, turned by a.
  at(x,y,z,a,fn,s=1){const o=this.o,c=Math.cos(o.a),n=Math.sin(o.a);this.stack.push(o);this.o={x:o.x+(x*c+z*n)*o.s,y:o.y+y*o.s,z:o.z+(-x*n+z*c)*o.s,a:o.a+a,s:o.s*s};fn(this);this.o=this.stack.pop();return this;}
  world(x,y,z){const o=this.o,c=Math.cos(o.a),n=Math.sin(o.a);return{x:o.x+(x*c+z*n)*o.s,y:o.y+y*o.s,z:o.z+(-x*n+z*c)*o.s};}
  chunk(kind,x,z){const q=kind==='fine'?34:this.cell,k=kind+Math.floor(x/q)+','+Math.floor(z/q);if(!this.chunks.has(k))this.chunks.set(k,{kind,p:[],n:[],c:[],f:[],u:[],i:[]});return this.chunks.get(k);}
  put(g,x,y,z,color,o={}){
    const w=this.world(x,y,z),out=this.chunk(o.kind||'solid',this.o.x,this.o.z),base=out.p.length/3,k=o.scale||[1,1,1],s=this.o.s;
    e3.set(o.rx||0,(o.ry||0)+this.o.a,o.rz||0,'YXZ');q4.setFromEuler(e3);m4.compose(v3.set(w.x,w.y,w.z),q4,s3.set(k[0]*s,k[1]*s,k[2]*s));n3.getNormalMatrix(m4);
    const P=g.attributes.position,N=g.attributes.normal,UV=g.attributes.uv,j=1+(this.r()-.5)*(o.vary??.07),fx=o.fx||[0,0],shade=o.shade??.24,two=o.to?new T.Color(o.to):null;col.set(color);
    let lo=1e9,hi=-1e9;if(two)for(let i=0;i<P.count;i++){lo=Math.min(lo,P.getY(i));hi=Math.max(hi,P.getY(i));}
    for(let i=0;i<P.count;i++){v3.fromBufferAttribute(P,i);const ly=v3.y;v3.applyMatrix4(m4);out.p.push(v3.x,v3.y,v3.z);const up=v3.y-this.o.y;s3.fromBufferAttribute(N,i).applyMatrix3(n3).normalize();out.n.push(s3.x,s3.y,s3.z);
      // The foot of a thing is a little darker, as if light reached it less.
      const a=j*(1-shade*(1-smooth(0,1.3*s,up)));if(o.paint)col.set(o.paint(P.getX(i),ly,P.getZ(i)));const t=two?(ly-lo)/(hi-lo||1):0,mixed=(p,q)=>(two?lerp(p,q,t):p)*a;out.c.push(mixed(col.r,two?.r),mixed(col.g,two?.g),mixed(col.b,two?.b));
      out.f.push(typeof fx[0]==='function'?fx[0](P.getX(i),ly,P.getZ(i)):fx[0],fx[1]);if(out.kind==='tile')out.u.push(UV.getX(i),UV.getY(i));}
    const ix=g.index;if(ix)for(let i=0;i<ix.count;i++)out.i.push(base+ix.getX(i));else for(let i=0;i<P.count;i++)out.i.push(base+i);
    return this;
  }
  firm(w,h,d,x,y,z,a=0){const c=this.world(x,y,z),s=this.o.s;this.solid.push({x:c.x,z:c.z,y0:c.y,y1:c.y+h*s,w:w*s/2,d:d*s/2,c:Math.cos(this.o.a+a),s:Math.sin(this.o.a+a)});return this;}
  firmRound(r,h,x,y,z){const c=this.world(x,y,z),s=this.o.s;this.solid.push({x:c.x,z:c.z,y0:c.y,y1:c.y+h*s,r:r*s});return this;}
  box(w,h,d,x,y,z,color,o={}){const b=o.bevel??Math.min(.06,h*.2,w*.2,d*.2);const g=once(`b${w},${h},${d},${b},${o.taper||0}`,()=>{const g=b<.025?new T.BoxGeometry(w,h,d):cutBox(w,h,d,b);if(o.taper){const p=g.attributes.position;for(let i=0;i<p.count;i++){const t=1-o.taper*(p.getY(i)/h+.5);p.setX(i,p.getX(i)*t);p.setZ(i,p.getZ(i)*t);}}g.translate(0,h/2,0);return g;});if(o.solid)this.firm(w,h,d,x,y,z,o.ry||0);return this.put(g,x,y,z,color,o);}
  cyl(r,h,x,y,z,color,o={}){const top=o.top??r,seg=o.seg||14;const g=once(`c${r},${h},${top},${seg},${!!o.open}`,()=>{const g=new T.CylinderGeometry(top,r,h,seg,1,!!o.open);g.translate(0,h/2,0);return g;});if(o.solid)this.firmRound(Math.max(r,top),h,x,y,z);return this.put(g,x,y,z,color,o);}
  ball(r,x,y,z,color,o={}){const g=once(`s${r},${o.seg||14},${!!o.half}`,()=>new T.SphereGeometry(r,o.seg||14,o.half?7:Math.max(4,Math.round((o.seg||14)*.65)),0,Math.PI*2,0,o.half?Math.PI/2:Math.PI));if(o.solid)this.firmRound(r*.9,r*2,x,y-(o.half?0:r),z);return this.put(g,x,y,z,color,o);}
  rock(r,x,y,z,color,o={}){const k=Math.floor(this.r()*5),g=once(`r${k}`,()=>{const g=new T.IcosahedronGeometry(1,1),p=g.attributes.position,d=dice(k+40),seen=new Map();for(let i=0;i<p.count;i++){const key=[p.getX(i),p.getY(i),p.getZ(i)].map(v=>v.toFixed(2)).join();if(!seen.has(key))seen.set(key,.74+d()*.42);const f=seen.get(key);p.setXYZ(i,p.getX(i)*f,p.getY(i)*f*.8,p.getZ(i)*f);}g.computeVertexNormals();return g;});if(o.solid!==false&&r>.45)this.firmRound(r*.82*(o.scale?.[0]||1),r*1.35*(o.scale?.[1]||1),x,y-r*.6,z);const s=o.scale||[1,1,1];return this.put(g,x,y,z,color,{shade:.35,...o,ry:this.r()*6,scale:s.map(v=>v*r)});}
  // Turned on a wheel: [[radius,height],...]
  lathe(pts,x,y,z,color,o={}){const g=once('l'+pts.join('|')+(o.seg||18)+(o.start||0)+(o.len||0),()=>new T.LatheGeometry(pts.map(p=>new T.Vector2(p[0],p[1])),o.seg||18,o.start||0,o.len||Math.PI*2));return this.put(g,x,y,z,color,{kind:o.two?'cloth':'solid',...o});}
  tube(pts,r,color,o={}){const c=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p))),g=new T.TubeGeometry(c,o.steps||pts.length*4,1,o.seg||7),p=g.attributes.position,n=g.attributes.normal,rad=typeof r==='function'?r:()=>r,k=(o.seg||7)+1;for(let i=0;i<p.count;i++){const t=Math.floor(i/k)/(p.count/k-1),q=rad(t)-1;p.setXYZ(i,p.getX(i)+n.getX(i)*q,p.getY(i)+n.getY(i)*q,p.getZ(i)+n.getZ(i)*q);}return this.put(g,0,0,0,color,o);}
  rope(a,b,sag,color='#7a6248',r=.025){const pts=[];for(let i=0;i<=6;i++){const t=i/6;pts.push([lerp(a[0],b[0],t),lerp(a[1],b[1],t)-sag*4*t*(1-t),lerp(a[2],b[2],t)]);}return this.tube(pts,r,color,{seg:5,steps:12});}
  arch(w,h,d,ow,oh,x,y,z,color,o={}){const g=once(`a${w},${h},${d},${ow},${oh},${o.style||'point'}`,()=>archWall(w,h,d,ow,oh,o.style||'point'));if(o.solid!==false){const side=(w-ow)/2,a=o.ry||0,c=Math.cos(a),s=Math.sin(a),m=(w+ow)/4;this.firm(side,h,d,x+m*c,y,z-m*s,a);this.firm(side,h,d,x-m*c,y,z+m*s,a);this.firm(ow,h-oh,d,x,y+oh,z,a);}return this.put(g,x,y,z,color,o);}
  // A sheet of cloth between poles, in stripes.
  cloth(w,d,x,y,z,colors,o={}){const n=o.stripes||colors.length*3,sag=o.sag??.25,m=6;for(let i=0;i<n;i++){const p=[],ix=[],x0=-w/2+w*i/n,x1=x0+w/n;for(let j=0;j<=m;j++){const t=j/m;for(const X of [x0,x1])p.push(X,-sag*4*t*(1-t)*(.75+.25*Math.cos(X/w*6.28)),-d/2+d*t);}for(let j=0;j<m;j++){const a=j*2;ix.push(a,a+2,a+1,a+1,a+2,a+3);}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();this.put(g,x,y,z,colors[i%colors.length],{kind:'cloth',shade:0,vary:.03,...o,fx:[(X,Y,Z)=>.12*(1-(2*Z/d)**2),0]});}return this;}
  // Patterned tiles or a carpet: each square shows one of the sixteen pictures of the pattern sheet.
  tiles(nx,ny,size,x,y,z,pic,o={}){const p=[],n=[],u=[],ix=[],px=pic%4/4,py=1-Math.floor(pic/4)/4-.25;for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const k=p.length/3,X=(i-nx/2)*size,Y=j*size;p.push(X,Y,0,X+size,Y,0,X+size,Y+size,0,X,Y+size,0);for(let q=0;q<4;q++)n.push(0,0,1);const e=.004;u.push(px+e,py+e,px+.25-e,py+e,px+.25-e,py+.25-e,px+e,py+.25-e);ix.push(k,k+1,k+2,k,k+2,k+3);}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.setIndex(ix);return this.put(g,x,y,z,o.color||'#ffffff',{shade:0,vary:0,...o,kind:'tile'});}
  // A thin bar seen from the front only.
  bar(w,h,x,y,z,color){return this.put(once(`p${w},${h}`,()=>new T.PlaneGeometry(w,h).translate(0,h/2,0)),x,y,z,color,{kind:'fine',shade:0,vary:0});}
  lamp(x,y,z,k=1){const w=this.world(x,y,z);this.lamps.push({...w,k});return this;}
  meshes(mats){const out=[];for(const c of this.chunks.values()){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(c.p,3));g.setAttribute('normal',new T.Float32BufferAttribute(c.n,3));g.setAttribute('color',new T.Float32BufferAttribute(c.c,3));g.setAttribute('fx',new T.Float32BufferAttribute(c.f,2));if(c.kind==='tile')g.setAttribute('uv',new T.Float32BufferAttribute(c.u,2));g.setIndex(c.i);const m=new T.Mesh(g,mats[c.kind]);m.castShadow=!/tile|fine|lid/.test(c.kind);if(c.kind==='lid')m.renderOrder=2;m.userData.fine=c.kind==='fine';m.receiveShadow=true;m.matrixAutoUpdate=false;out.push(m);}return out;}
  // One geometry for instancing or for things that move.
  single(kind='solid'){const g=new T.BufferGeometry(),p=[],n=[],c=[],f=[],ix=[];for(const k of this.chunks.values()){const b=p.length/3;for(const v of k.p)p.push(v);for(const v of k.n)n.push(v);for(const v of k.c)c.push(v);for(const v of k.f)f.push(v);for(const v of k.i)ix.push(v+b);}g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setAttribute('fx',new T.Float32BufferAttribute(f,2));g.setIndex(ix);return g;}
}

// Sixteen patterns drawn with a compass and a ruler: eight stars with crosses, eight carpets.
export function patternSheet(){
  const c=document.createElement('canvas');c.width=c.height=1024;const g=c.getContext('2d');
  const star=(x,y,r,k,rot=0,inner=.765)=>{g.beginPath();for(let i=0;i<k*2;i++){const a=rot+i*Math.PI/k,q=i%2?r*inner:r;g.lineTo(x+Math.cos(a)*q,y+Math.sin(a)*q);}g.closePath();};
  const sets=[['#f3ead6','#1d6f86','#e0a43a','#123c5a'],['#f6efe0','#23836f','#c9572f','#0f4b45'],['#fbf6ea','#2c5fa8','#7fb5d8','#17356e'],['#efe2c4','#8a3b2a','#d99a3e','#4b1f1c'],['#e8e0cf','#3a7f8c','#e8c05c','#204a58'],['#1b3a5c','#e9b04a','#f4e8cf','#0f2640'],['#f4ecd8','#5a4a8a','#d9a13f','#2f2756'],['#e6d7b5','#b4622f','#2f7a7a','#6b3015']];
  sets.forEach(([bg,a,b,d],i)=>{const x=i%4*256,y=Math.floor(i/4)*256;g.save();g.translate(x,y);g.beginPath();g.rect(0,0,256,256);g.clip();g.fillStyle=bg;g.fillRect(0,0,256,256);
    const n=i%2?8:8,R=i%3===0?92:104;g.lineWidth=7;g.strokeStyle=d;
    for(const [X,Y] of [[0,0],[256,0],[0,256],[256,256]]){star(X,Y,R*.86,n,Math.PI/8*(i%2));g.fillStyle=b;g.fill();g.stroke();star(X,Y,R*.42,n,Math.PI/8);g.fillStyle=d;g.fill();}
    star(128,128,R,n,Math.PI/8*(i%2));g.fillStyle=a;g.fill();g.stroke();star(128,128,R*.62,n,Math.PI/8*(1-i%2));g.fillStyle=bg;g.fill();g.lineWidth=5;g.stroke();star(128,128,R*.3,n,0);g.fillStyle=b;g.fill();g.stroke();g.restore();});
  const rugs=[['#8e2b2a','#e8c98d','#25424f'],['#23495c','#e6d3a3','#a8442e'],['#6a2f45','#e9bf77','#2d5b57'],['#3b5b3e','#ecd9a8','#94392b'],['#b0683a','#f0e0b8','#33343f'],['#2f2f55','#d9b36a','#8d3a3f'],['#7a3b23','#d8c9a0','#3a5a6a'],['#4a4a4e','#e8dcc4','#b4502f']];
  rugs.forEach(([a,b,d],i)=>{const x=i%4*256,y=512+Math.floor(i/4)*256;g.save();g.translate(x,y);g.beginPath();g.rect(0,0,256,256);g.clip();g.fillStyle=a;g.fillRect(0,0,256,256);
    const dia=(X,Y,w,h,f)=>{g.beginPath();g.moveTo(X,Y-h);g.lineTo(X+w,Y);g.lineTo(X,Y+h);g.lineTo(X-w,Y);g.closePath();g.fillStyle=f;g.fill();};
    for(let k=0;k<3;k++)dia(128,128,112-k*34,112-k*34,[d,b,a][k]);dia(128,128,14,14,b);for(const [X,Y] of [[0,0],[256,0],[0,256],[256,256]])for(let k=0;k<3;k++)dia(X,Y,62-k*20,62-k*20,[b,d,b][k]);
    g.fillStyle=b;for(let k=0;k<8;k++){g.fillRect(k*32+10,2,12,7);g.fillRect(k*32+10,247,12,7);g.fillRect(2,k*32+10,7,12);g.fillRect(247,k*32+10,7,12);}g.restore();});
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t;
}
