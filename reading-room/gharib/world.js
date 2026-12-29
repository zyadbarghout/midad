// A land made ready to walk in: ground, water, plants, everything solid, and the questions the player's body asks of it.
import {T,U,material,createWater,dice,noise,fbm,lerp,clamp,smooth} from './gfx.js';
import {Shape,patternSheet} from './shape.js';

export const mats={};
// How high the sea stands above its level here and now: the same waves that the water's own shader draws.
export const swell=(x,z,wave=.12,t=U.uTime.value)=>wave*(Math.sin(t*1.3+x*.35+z*.2)+.6*Math.sin(t*1.9-x*.2+z*.5));
export function readyMaterials(){const map=patternSheet();Object.assign(mats,{solid:material('solid'),fine:material('solid'),cloth:material('cloth'),ground:material('ground'),sand:material('sand'),leaf:material('leaf'),flower:material('leaf'),tile:material('tile',{map}),lid:new T.MeshBasicMaterial({colorWrite:false,transparent:true,side:T.DoubleSide})});}

const near2=(px,pz,ax,az,bx,bz)=>{const dx=bx-ax,dz=bz-az,t=clamp(((px-ax)*dx+(pz-az)*dz)/(dx*dx+dz*dz||1));return[Math.hypot(px-ax-dx*t,pz-az-dz*t),t];};
export function pathDistance(x,z,pts){let d=1e9;for(let i=0;i<pts.length-1;i++)d=Math.min(d,near2(x,z,...pts[i],...pts[i+1])[0]);return d;}

export class World{
  constructor(def){
    this.def=def;this.pools=(def.water||[]).filter(q=>!q.wet||def.wet);this.group=new T.Group();this.size=def.size;const n=this.n=def.cells||200,s=def.size,step=this.step=s/n;
    this.h=new Float32Array((n+1)*(n+1));
    for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){const x=-s/2+i*step,z=-s/2+j*step;let h=def.ground(x,z);for(const p of def.pads||[]){const d=p.w?Math.max(Math.abs(x-p.x)-p.w/2,Math.abs(z-p.z)-p.d/2):Math.hypot(x-p.x,z-p.z)-p.r;h=lerp(h,p.h,1-smooth(0,p.e||8,d));}
      for(const r of def.ways||[]){if(r.flat===undefined)continue;let best=1e9,y=0;for(let k=0;k<r.pts.length-1;k++){const a=r.pts[k],b=r.pts[k+1],[d,t]=near2(x,z,a[0],a[1],b[0],b[1]);if(d<best){best=d;y=lerp(a[2],b[2],t);}}h=lerp(h,y,1-smooth(r.wide*.55,r.wide*.55+r.flat,best));}
      this.h[i+j*(n+1)]=h;}
    this.shape=new Shape(def.seed||3);this.solids=[];this.hash=new Map();this.flora=[];this.moving=[];this.spots={...(def.spots||{})};this.people=[];
    this.groundMesh();def.build?.(this.shape,this);
    for(const m of this.shape.meshes(mats))this.group.add(m);for(const c of this.shape.solid)this.firm(c);this.lamps=this.shape.lamps;
    for(const w of this.pools){const m=createWater((x,z)=>this.land(x,z),w);this.group.add(m);(this.water||=[]).push(m);}
    for(const k of this.flora)this.plantMesh(k);
  }
  // Something moored that rides the waves. Its solid parts stay where they are.
  float(make,x,y,z,a){const b=new Shape(5),g=new T.Group();make(b);for(const m of b.meshes(mats))g.add(m);g.position.set(x,y,z);g.rotation.set(0,a,0,'YXZ');g.userData.y=y;this.group.add(g);this.moving.push(g);const q=new Shape(5);q.at(x,y,z,a,make);for(const c of q.solid)this.firm(c);}
  tick(){const t=U.uTime.value;for(const g of this.moving){const p=g.position;p.y=g.userData.y+swell(p.x,p.z,this.pools[0].wave);g.rotation.x=Math.sin(t*1.1+p.x)*.025;g.rotation.z=Math.sin(t*.9+p.z)*.045;}}
  land(x,z){const s=this.size,n=this.n,fx=clamp((x+s/2)/this.step,0,n-1e-4),fz=clamp((z+s/2)/this.step,0,n-1e-4),i=fx|0,j=fz|0,u=fx-i,v=fz-j,h=this.h,a=h[i+j*(n+1)],b=h[i+1+j*(n+1)],c=h[i+(j+1)*(n+1)],d=h[i+1+(j+1)*(n+1)];
    return u+v<1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v);}
  slope(x,z){const e=.8;return[(this.land(x+e,z)-this.land(x-e,z))/(2*e),(this.land(x,z+e)-this.land(x,z-e))/(2*e)];}
  groundMesh(){
    const n=this.n,s=this.size,st=this.step,def=this.def,p=new Float32Array((n+1)*(n+1)*3),c=new Float32Array(p.length),f=new Float32Array((n+1)*(n+1)*2),pv=new Float32Array((n+1)*(n+1)),ix=new Uint32Array(n*n*6),q=new T.Color();let k=0;
    for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){const a=i+j*(n+1),x=-s/2+i*st,z=-s/2+j*st,h=this.h[a];p[a*3]=x;p[a*3+1]=h;p[a*3+2]=z;const hx=this.h[Math.min(n,i+1)+j*(n+1)]-this.h[Math.max(0,i-1)+j*(n+1)],hz=this.h[i+Math.min(n,j+1)*(n+1)]-this.h[i+Math.max(0,j-1)*(n+1)],slope=Math.hypot(hx,hz)/(2*st);
      def.paint(q,x,z,h,slope,this);pv[a]=(def.paved?.(x,z)||0)*smooth(1.05,.7,slope);for(const r of def.ways||[]){const d=pathDistance(x,z,r.pts),e=smooth(r.wide*.62,r.wide*.36,d+(noise(x*.5,z*.5)-.5)*1.2);if(e>0&&r.color)q.lerp(wayColor.set(r.color),e*(r.strong??.85));}c[a*3]=q.r;c[a*3+1]=q.g;c[a*3+2]=q.b;}
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){const a=i+j*(n+1),b=a+1,d=a+n+1,e=d+1;ix[k++]=a;ix[k++]=d;ix[k++]=b;ix[k++]=b;ix[k++]=d;ix[k++]=e;}
    // Drawn in sixteen parts, so what is behind the camera costs nothing.
    const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('color',new T.BufferAttribute(c,3));g.setAttribute('fx',new T.BufferAttribute(f,2));g.setAttribute('pave',new T.BufferAttribute(pv,1));g.setIndex(new T.BufferAttribute(ix,1));g.computeVertexNormals();
    const parts=4,w=n/parts;for(let J=0;J<parts;J++)for(let I=0;I<parts;I++){const idx=[];for(let j=J*w;j<(J+1)*w;j++)for(let i=I*w;i<(I+1)*w;i++){const o=(i+j*n)*6;for(let t=0;t<6;t++)idx.push(ix[o+t]);}const q=new T.BufferGeometry();for(const a in g.attributes)q.setAttribute(a,g.attributes[a]);q.setIndex(idx);const box=new T.Box3();for(const t of idx)box.expandByPoint(tmp.set(p[t*3],p[t*3+1],p[t*3+2]));q.boundingSphere=box.getBoundingSphere(new T.Sphere());const m=new T.Mesh(q,mats[def.soil||'ground']);m.receiveShadow=true;m.castShadow=!!def.steep;m.matrixAutoUpdate=false;this.group.add(m);}
  }
  // Many copies of one plant: spots are [x,z,scale,turn].
  plant(geo,spots,o={}){this.flora.push({geo,spots,o});for(const [x,z,s] of spots)if(o.r)this.shape.firmRound(o.r*s,(o.tall||4)*s,x,this.land(x,z)-.2,z);}
  // Nothing grows up through a house, out of a boulder or from sheer rock.
  room(x,z,g,tree){if(!tree){const [a,b]=this.slope(x,z);if(a*a+b*b>1.4)return false;}return !this.about(x,z).some(c=>(!tree||c.r===undefined)&&c.y0<g+.5&&c.y1>g+(tree?.8:.1)&&this.over(c,x,z,.05));}
  plantMesh({geo,spots,o}){spots=spots.filter(([x,z,,,y])=>this.room(x,z,y??this.land(x,z),o.r));
    const cells=new Map();for(const q of spots){const k=Math.floor(q[0]/80)+','+Math.floor(q[1]/80);(cells.get(k)||cells.set(k,[]).get(k)).push(q);}
    const d=new T.Object3D();for(const list of cells.values()){const m=new T.InstancedMesh(geo,mats[o.mat||'leaf'],list.length);list.forEach(([x,z,s=1,a=0,y],i)=>{d.position.set(x,(y??this.land(x,z))-(o.sink||0)*s,z);d.rotation.set(0,a,0);d.scale.setScalar(s);d.updateMatrix();m.setMatrixAt(i,d.matrix);});m.castShadow=o.shadow!==false;m.receiveShadow=true;m.computeBoundingSphere();this.group.add(m);}
  }
  // Random places that keep to a rule.
  spread(count,seed,ok,{x=0,z=0,w=this.size*.94,d=w,min=0,s0=.8,s1=1.25}={}){const r=dice(seed),out=[];for(let i=0;i<count*6&&out.length<count;i++){const X=x+(r()-.5)*w,Z=z+(r()-.5)*d,s=lerp(s0,s1,r()),a=r()*6.283;if(!ok(X,Z,this.land(X,Z)))continue;if(min&&out.some(q=>(q[0]-X)**2+(q[1]-Z)**2<min*min))continue;out.push([X,Z,s,a]);}return out;}
  key(x,z){return Math.floor(x/8)*4096+Math.floor(z/8);}
  firm(c){const R=(c.r??Math.hypot(c.w,c.d))+.8;for(let X=Math.floor((c.x-R)/8);X<=Math.floor((c.x+R)/8);X++)for(let Z=Math.floor((c.z-R)/8);Z<=Math.floor((c.z+R)/8);Z++){const k=X*4096+Z;(this.hash.get(k)||this.hash.set(k,[]).get(k)).push(c);}this.solids.push(c);return c;}
  loosen(c){for(const l of this.hash.values()){const i=l.indexOf(c);if(i>=0)l.splice(i,1);}const i=this.solids.indexOf(c);if(i>=0)this.solids.splice(i,1);}
  about(x,z){return this.hash.get(this.key(x,z))||none;}
  over(c,x,z,m=0){if(c.r!==undefined)return (x-c.x)**2+(z-c.z)**2<(c.r+m)**2;const dx=x-c.x,dz=z-c.z,u=dx*c.c-dz*c.s,v=dx*c.s+dz*c.c;return Math.abs(u)<c.w+m&&Math.abs(v)<c.d+m;}
  // What the feet stand on: the ground, or the highest thing not above a step.
  floor(x,z,y,step=.5,m=.12){let h=this.land(x,z);for(const c of this.about(x,z))if(c.y1<=y+step&&c.y1>h&&this.over(c,x,z,m))h=c.y1;return h;}
  // Pushes a body out of whatever it has entered.
  push(p,r,tall,step=.5){let hit=false;for(let k=0;k<3;k++){let moved=false;for(const c of this.about(p.x,p.z)){if(c.y1<=p.y+step||c.y0>=p.y+tall)continue;const dx=p.x-c.x,dz=p.z-c.z;
      if(c.r!==undefined){const d=Math.hypot(dx,dz),R=c.r+r;if(d<R){const q=d||.001;p.x=c.x+dx/q*R;p.z=c.z+dz/q*R;moved=true;}}
      else{const u=dx*c.c-dz*c.s,v=dx*c.s+dz*c.c,cu=clamp(u,-c.w,c.w),cv=clamp(v,-c.d,c.d);let nu=u-cu,nv=v-cv,d=Math.hypot(nu,nv);if(d<r){if(d<1e-5){const a=c.w-Math.abs(u),b=c.d-Math.abs(v);if(a<b){nu=Math.sign(u)||1;nv=0;d=-a;}else{nu=0;nv=Math.sign(v)||1;d=-b;}const U2=u+nu*(r-d),V2=v+nv*(r-d);p.x=c.x+U2*c.c+V2*c.s;p.z=c.z-U2*c.s+V2*c.c;}else{const U2=cu+nu/d*r,V2=cv+nv/d*r;p.x=c.x+U2*c.c+V2*c.s;p.z=c.z-U2*c.s+V2*c.c;}moved=true;}}}
      if(!moved)break;hit=true;}return hit;}
  inside(x,y,z,m=.15){if(y<this.land(x,z)+.12)return true;for(const c of this.about(x,z))if(y>c.y0-m&&y<c.y1+m&&this.over(c,x,z,m))return true;return false;}
  dispose(){this.group.traverse(o=>{if(o.isMesh||o.isInstancedMesh){o.geometry.dispose();o.dispose?.();}});}
}
const none=[],tmp=new T.Vector3(),wayColor=new T.Color();
