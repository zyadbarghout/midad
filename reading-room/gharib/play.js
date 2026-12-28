// The player's body, the camera behind it, and everyone else who moves.
import {T,U,lerp,clamp,damp,dampAngle,smooth} from './gfx.js';
import {person,beast,pose,act,dispose} from './people.js';
import * as sound from './sound.js';

export const G={ // the running game: main.js fills it
  scene:null,camera:null,world:null,motes:null,hero:null,npcs:new Map(),crowd:[],beasts:[],acts:[],goals:[],shot:null,time:0,
  // Who holds the player still: each scene or card adds itself and takes itself away. A count went wrong when one of them was cut short.
  locks:new Set(),get locked(){return this.locks.size;},save:null,slow:1,shake:0,events:{}};

// ---- hands on the controls ----
export const keys={},stick={x:0,y:0,on:false};let lookX=0,lookY=0,lastLook=-9,edge=0;const pressed=new Set();
export const once=k=>pressed.has(k)&&(pressed.delete(k),true);export const press=k=>pressed.add(k);
const names={KeyW:'up',ArrowUp:'up',KeyS:'down',ArrowDown:'down',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',ShiftLeft:'run',ShiftRight:'run',Space:'jump',KeyC:'slide',ControlLeft:'slide',KeyE:'act',Enter:'act',KeyQ:'turnL',KeyR:'turnR',KeyX:'off'};
// free(): the player may walk. busy(): there is something on the screen to click. talking(): a click means go on.
export function controls(canvas,{free,busy,go,menu}){
  addEventListener('keydown',e=>{if(e.target.matches?.('input,select'))return;const n=names[e.code];if(!n)return;if(!free())return;if(['Space','ArrowUp','ArrowDown'].includes(e.code)||e.code==='ControlLeft')e.preventDefault();if(!e.repeat)pressed.add(n);keys[n]=true;});
  addEventListener('keyup',e=>{const n=names[e.code];if(n)keys[n]=false;});addEventListener('blur',()=>{for(const k in keys)keys[k]=false;});
  // Moving the mouse turns the view. The pointer is caught by itself, and let go whenever there is something to click.
  const caught=()=>document.pointerLockElement===canvas;let had=false,again=0;
  const hold=()=>{if(matchMedia('(pointer:coarse)').matches)return;if(caught()){if(busy())document.exitPointerLock();return;}const t=performance.now();if(!free()||t<again||!document.hasFocus())return;again=t+600;try{canvas.requestPointerLock()?.catch?.(()=>{});}catch{}};
  setInterval(hold,200);addEventListener('keydown',hold);
  // The browser keeps Esc to itself while it holds the pointer: losing the pointer without a reason means Esc.
  document.addEventListener('pointerlockchange',()=>{const now=caught();if(had&&!now&&!busy()&&document.hasFocus()){again=performance.now()+1400;menu();}had=now;edge=0;});
  canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')return;canvas.focus();if(e.button!==0)return;if(!free())return go();if(caught()){pressed.add('act');keys.act=true;}else hold();});
  addEventListener('pointerup',e=>{if(e.pointerType!=='touch')keys.act=false;});
  // Where the browser does not lend its pointer, the plain pointer turns the view, and goes on turning at the edge of the screen.
  addEventListener('pointermove',e=>{if(e.pointerType==='touch')return;edge=0;if(!free())return;turn(e.movementX,e.movementY);if(!caught()&&e.target===canvas){const x=e.clientX/innerWidth;edge=x<.04?-1:x>.96?1:0;}});document.addEventListener('pointerleave',()=>edge=0);
  // Touch: the left half walks, the right half looks.
  const pts=new Map();canvas.addEventListener('touchstart',e=>{for(const t of e.changedTouches)pts.set(t.identifier,{x:t.clientX,y:t.clientY,sx:t.clientX,sy:t.clientY,walk:t.clientX<innerWidth/2});e.preventDefault();},{passive:false});
  canvas.addEventListener('touchmove',e=>{for(const t of e.changedTouches){const p=pts.get(t.identifier);if(!p)continue;if(p.walk){const dx=t.clientX-p.sx,dy=t.clientY-p.sy,d=Math.hypot(dx,dy)||1,k=Math.min(1,d/58);stick.x=dx/d*k;stick.y=-dy/d*k;stick.on=true;stick.px=p.sx;stick.py=p.sy;}else{turn((t.clientX-p.x)*1.7,(t.clientY-p.y)*1.7);p.x=t.clientX;p.y=t.clientY;}}e.preventDefault();},{passive:false});
  const end=e=>{for(const t of e.changedTouches){if(pts.get(t.identifier)?.walk){stick.x=stick.y=0;stick.on=false;}pts.delete(t.identifier);}};canvas.addEventListener('touchend',end);canvas.addEventListener('touchcancel',end);
}
const turn=(x,y)=>{lookX+=x;lookY+=y;lastLook=G.time;};

// ---- the player ----
export function makeHero(spec){const f=person(spec);return{f,x:0,y:0,z:0,vx:0,vy:0,vz:0,a:0,on:true,coyote:0,wish:0,mode:'walk',mount:null,boat:null,step:0,safe:null,spill:0};}
export function place(h,x,z,a,y){const w=G.world;h.x=x;h.z=z;h.y=y??w.floor(x,z,w.land(x,z)+.6);h.vx=h.vy=h.vz=0;h.on=true;if(a!==undefined)h.a=a;h.safe=[x,h.y,z];if(h===G.hero){cam.yaw=h.a;cam.fresh=true;}}
const wishDir=()=>{let x=(keys.right?1:0)-(keys.left?1:0)+stick.x,y=(keys.up?1:0)-(keys.down?1:0)+stick.y;const d=Math.hypot(x,y);if(d>1){x/=d;y/=d;}const s=Math.sin(cam.yaw),c=Math.cos(cam.yaw);return{x:s*y-c*x,z:c*y+s*x,d:Math.min(1,d),side:x,ahead:y};};
const soil=(x,z)=>{const w=G.world,q=w.floor(x,z,G.hero.y+.3);if(q>w.land(x,z)+.05)return'stone';if(w.def.soil==='sand')return'sand';if(w.def.snow&&w.land(x,z)>28)return'snow';return'earth';};
const deep=(x,z)=>{const w=G.world;for(const q of w.pools)if(Math.abs(x-(q.x||0))<q.w/2&&Math.abs(z-(q.z||0))<q.d/2&&w.land(x,z)<q.level-.95)return q;return null;};
export const isDeep=deep;

export function moveHero(dt){
  const h=G.hero,w=G.world,f=h.f,free=!G.locked&&!G.still;if(once('turnL'))cam.spin=.8;if(once('turnR'))cam.spin=-.8;
  if(h.mode==='sail')return sail(h,dt,free);
  const m=free?wishDir():{x:0,z:0,d:0,side:0,ahead:0};if(h.forced){m.x=h.forced[0]-h.x;m.z=h.forced[1]-h.z;const d=Math.hypot(m.x,m.z);h.stall=Math.hypot(h.vx,h.vz)<.4?(h.stall||0)+dt:0;if(d>=.25&&h.stall>.7)place(h,h.forced[0],h.forced[1],h.a);if(d<.25||h.stall>.7){h.forced=null;h.stall=0;m.x=m.z=m.d=0;h.arrived?.();h.arrived=null;}else{m.x/=d;m.z/=d;m.d=h.forced[2]||.62;}}
  if(h.mode==='ride')return ride(h,m,dt,free);
  h.wish=m.d;const run=keys.run||m.d>.94&&stick.on;const max=(h.carry?run?5.6:3.6:run?8.2:4.9)*m.d;
  const [sx,sz]=w.slope(h.x,h.z),onLand=h.on&&h.y<w.land(h.x,h.z)+.25,steep=Math.hypot(sx,sz);
  // Sliding down sand and snow
  const slippery=w.def.soil==='sand'||w.def.snow&&w.land(h.x,h.z)>3;
  if(h.mode==='walk'&&onLand&&slippery&&free&&(h.glide||keys.slide&&steep>.12)&&!h.carry){h.mode='slide';h.sp=Math.max(4,Math.hypot(h.vx,h.vz));const d=Math.hypot(h.vx,h.vz);h.sa=d>1?Math.atan2(h.vx,h.vz):Math.atan2(-sx,-sz);}
  if(h.mode==='slide'){
    if(h.on){const dx=Math.sin(h.sa),dz=Math.cos(h.sa),down=-(sx*dx+sz*dz);h.sp+=(down*30-h.sp*(h.glide?.34:.42)-(down<.05?2.5:0))*dt;h.sp=clamp(h.sp,h.glide?7:0,h.glide?21:23);if(steep>.1){const fall=Math.atan2(-sx,-sz);h.sa=dampAngle(h.sa,fall,.55,dt);}}
    h.sa-=m.side*dt*(h.on?1.75:.7);h.vx=Math.sin(h.sa)*h.sp;h.vz=Math.cos(h.sa)*h.sp;f.sway=damp(f.sway,m.side*1.6,7,dt);h.a=dampAngle(h.a,h.sa,12,dt);
    if(h.on&&Math.random()<h.sp*dt*7){const snow=w.def.snow;G.motes.add(h.x+(Math.random()-.5)*.6,h.y+.1,h.z+(Math.random()-.5)*.6,{color:snow?'#f4f8ff':'#edbd84',size:.35,grow:1.1,life:.8,alpha:.5,vx:-h.vx*.12+(Math.random()-.5)*2,vz:-h.vz*.12+(Math.random()-.5)*2,vy:1.2});}
    if(!h.glide&&(h.on&&h.sp<2.2||!keys.slide&&h.on))h.mode='walk';}
  else{
    let tx=m.x*max,tz=m.z*max;if(onLand&&steep>.95){const k=(tx*sx+tz*sz)/(steep*steep);if(k>0){tx-=sx*k;tz-=sz*k;}tx-=sx*2.2;tz-=sz*2.2;}
    const k=h.on?(m.d>0?11:14):3.2;h.vx=damp(h.vx,tx,k,dt);h.vz=damp(h.vz,tz,k,dt);
    if(m.d>.05){const a=Math.atan2(h.vx,h.vz),was=h.a;h.a=dampAngle(h.a,a,h.on?13:5,dt);let d=(h.a-was)%(Math.PI*2);f.sway=damp(f.sway,clamp(d/dt*-.12,-1,1),6,dt);}else f.sway=damp(f.sway,0,6,dt);}
  // Jumping forgives a little: just after an edge, and just before landing.
  h.coyote=h.on?.13:h.coyote-dt;h.wants=once('jump')&&free?.14:(h.wants||0)-dt;if(h.wants>0&&h.coyote>0&&!h.carry){h.vy=h.leap||8.3;h.on=false;h.coyote=0;h.wants=0;sound.jump();G.events.jump?.();}
  if(!h.on){h.vy-=(h.vy>0&&!keys.jump&&!stick.on?34:21)*dt;}
  const n=Math.max(1,Math.ceil(Math.hypot(h.vx,h.vz)*dt/.22));
  for(let i=0;i<n;i++){const px=h.x,pz=h.z;h.x+=h.vx*dt/n;h.z+=h.vz*dt/n;const hit=w.push(h,.5,1.65,h.on?.5:.28);if(hit&&h.mode==='slide'){const sp=Math.hypot(h.x-px,h.z-pz)/(dt/n);if(sp<h.sp*.55){h.sp*=.45;G.shake=.35;sound.thud();G.events.bump?.();}}
    if(deep(h.x,h.z)&&h.y<(deep(h.x,h.z).level+.5)){h.x=px;h.z=pz;h.vx*=.2;h.vz*=.2;}}
  const L=w.size/2-9,r=Math.hypot(h.x,h.z);if(Math.abs(h.x)>L)h.x=Math.sign(h.x)*L;if(Math.abs(h.z)>L)h.z=Math.sign(h.z)*L;
  let g=w.floor(h.x,h.z,h.y,h.on?.55:.25);if(h.gate)h.gate(h);
  if(h.on){if(h.y-g>.62||(h.mode==='slide'&&h.y-g>.3)){h.on=false;h.vy=h.mode==='slide'?Math.min(5,h.sp*.12):0;}else h.y=Math.abs(h.y-g)<.02?g:damp(h.y,g,h.y<g?26:20,dt);}
  else{h.y+=h.vy*dt;if(h.y<=g&&h.vy<=0){const hard=-h.vy;h.y=g;h.on=true;h.vy=0;f.squash=clamp(hard/16,0,1);if(hard>4){sound.land(soil(h.x,h.z));dust(h,hard);}if(hard>17)G.shake=.4;}}
  if(h.on&&h.mode==='walk'&&!deep(h.x,h.z)){h.safeT=(h.safeT||0)+dt;if(h.safeT>.4){h.safeT=0;h.safe=[h.x,h.y,h.z];}}
  if(h.y<-6||h.y<w.land(h.x,h.z)-1.2){place(h,h.safe[0],h.safe[2],h.a,h.safe[1]+.1);}
  const v=Math.hypot(h.vx,h.vz);f.speed=h.mode==='slide'?0:v;f.flying=!h.on;f.sliding=h.mode==='slide';f.carrying=!!h.carry;
  if(h.on&&h.mode==='walk'&&v>.6){h.step+=v*dt;if(h.step>(v>6?1.75:.95)){h.step=0;const s=soil(h.x,h.z);sound.step(s,v);if(v>6||s==='snow')dust(h,2,.35);}}else if(h.mode==='slide')sound.slideLoop(h.on?h.sp:0);if(h.mode!=='slide')sound.slideLoop(0);
  f.holder.position.set(h.x,h.y,h.z);f.holder.rotation.y=h.a;const lookAt=!G.locked?dampLook(h):f.look;f.look=lookAt;
  U.uHero.value.set(h.x,h.y+.4,h.z);
}
const dampLook=h=>{let d=(cam.yaw-h.a)%(Math.PI*2);if(d>Math.PI)d-=Math.PI*2;if(d<-Math.PI)d+=Math.PI*2;return damp(h.f.look,h.f.speed<.5&&Math.abs(d)<1.6?d*.6:0,4,G.dt||.016);};
export function dust(h,n=4,s=.6){const k=soil(h.x,h.z),c=k==='snow'?'#ffffff':k==='sand'?'#edbd84':'#d8bd94';if(k==='stone'&&s<.5)return;G.motes.burst(h.x,h.y+.08,h.z,Math.min(12,n),{color:c,size:.28,grow:.9,life:.65,alpha:.42,speed:1.1*s*2,up:.6,spread:.18,drag:2});}

// ---- riding: the camel turns like a camel, not like a person ----
export function mount(b){const h=G.hero;h.mode='ride';h.mount=b;h.a=b.a;b.rider=true;cam.fresh=false;h.f.riding=true;h.f.speed=0;h.f.flying=false;}
export function dismount(){const h=G.hero,b=h.mount;if(!b)return;h.mode='walk';h.mount=null;b.rider=false;b.speed=0;b.f.speed=0;h.f.riding=false;place(h,b.x+Math.cos(b.a)*1.5,b.z-Math.sin(b.a)*1.5,b.a);}
function ride(h,m,dt,free){const b=h.mount,w=G.world,f=h.f,want=m.d*(keys.run||stick.on&&m.d>.95?15.5:9)*(b.quick||1);b.speed=damp(b.speed||0,want,want>b.speed?1.5:2.6,dt);if(m.d>.05){const a=Math.atan2(m.x,m.z);let d=(a-b.a)%(Math.PI*2);if(d>Math.PI)d-=Math.PI*2;if(d<-Math.PI)d+=Math.PI*2;b.a+=clamp(d*4,-1,1)*dt*lerp(2.7,1.65,smooth(3,14,b.speed));}
  const n=Math.max(1,Math.ceil(b.speed*dt/.3));for(let i=0;i<n;i++){const px=b.x,pz=b.z,p={x:b.x+Math.sin(b.a)*b.speed*dt/n,z:b.z+Math.cos(b.a)*b.speed*dt/n,y:b.y};if(w.push(p,.85,2.2,.55)&&Math.hypot(p.x-px,p.z-pz)<b.speed*dt/n*.5)b.speed*=.9;const [sx,sz]=w.slope(p.x,p.z);if(deep(p.x,p.z)){b.speed*=.8;break;}if((sx*(p.x-px)+sz*(p.z-pz))/Math.max(.001,Math.hypot(p.x-px,p.z-pz))>1.15)b.speed=Math.min(b.speed,4.5);b.x=p.x;b.z=p.z;}
  const L=w.size/2-10;b.x=clamp(b.x,-L,L);b.z=clamp(b.z,-L,L);b.y=damp(b.y,w.land(b.x,b.z),12,dt);const [sx,sz]=w.slope(b.x,b.z);b.f.pitch=clamp((sx*Math.sin(b.a)+sz*Math.cos(b.a))*-.55,-.4,.4);b.f.speed=b.speed;h.x=b.x;h.z=b.z;h.y=b.y;h.a=b.a;h.on=true;h.vx=Math.sin(b.a)*b.speed;h.vz=Math.cos(b.a)*b.speed;f.speed=0;f.flying=false;f.sliding=false;
  if(b.speed>2){h.step+=b.speed*dt;if(h.step>1.9){h.step=0;sound.step('sand',4);if(b.speed>8)G.motes.burst(b.x,b.y+.1,b.z,3,{color:'#edbd84',size:.45,grow:1.2,life:.8,alpha:.35,speed:1.4,up:.7,spread:.5,drag:1.5});}}
  const top=b.f.seat+Math.abs(Math.sin(b.f.ph))*.06*clamp(b.speed/3);f.holder.position.set(b.x-Math.sin(b.a)*.1,b.y+top-.82*f.k,b.z-Math.cos(b.a)*.1);f.holder.rotation.y=b.a;f.sway=Math.sin(b.f.ph)*.35*clamp(b.speed/4);U.uHero.value.set(h.x,h.y,h.z);
  if(free&&once('off'))dismount();once('jump');}

// ---- a small boat ----
function sail(h,dt,free){const b=h.boat,w=G.world,m=free?{side:(keys.right?1:0)-(keys.left?1:0)+stick.x,ahead:(keys.up?1:0)-(keys.down?1:0)+stick.y}:{side:0,ahead:0};const q=w.pools.find(q=>Math.abs(b.x-(q.x||0))<q.w/2&&Math.abs(b.z-(q.z||0))<q.d/2)||w.pools[0];
  b.v=damp(b.v,m.ahead>0?m.ahead*(keys.run||stick.on?11.5:8):m.ahead*2.4,.8,dt);b.turn=damp(b.turn||0,-m.side*lerp(.5,1.05,clamp(Math.abs(b.v)/6)),3,dt);b.a+=b.turn*dt;const x=b.x+Math.sin(b.a)*b.v*dt,z=b.z+Math.cos(b.a)*b.v*dt;const free2=(X,Z)=>w.land(X,Z)<q.level-.75&&Math.abs(X)<w.size/2-14&&Z<w.size/2-10&&!w.about(X,Z).some(c=>c!==b.solid&&c.y1>q.level+.2&&w.over(c,X,Z,1.0));
  const nose=[x+Math.sin(b.a)*2.2,z+Math.cos(b.a)*2.2];if(free2(x,z)&&free2(...nose)){b.x=x;b.z=z;}else{if(Math.abs(b.v)>3){G.shake=.3;sound.thud();}b.v*=-.35;}
  const t=G.time,wave=Math.sin(t*1.3+b.x*.35)*.1;b.y=q.level+wave;b.mesh.position.set(b.x,b.y,b.z);b.mesh.rotation.set(Math.sin(t*1.1)*.03-b.v*.006,b.a,Math.sin(t*.9)*.045+b.turn*b.v*.028,'YXZ');h.x=b.x;h.z=b.z;h.y=b.y;h.a=b.a;h.on=true;h.vx=Math.sin(b.a)*b.v;h.vz=Math.cos(b.a)*b.v;
  h.f.holder.position.set(b.x-Math.sin(b.a)*1.5,b.y+.35,b.z-Math.cos(b.a)*1.5);h.f.holder.rotation.y=b.a;h.f.sitting=true;h.f.speed=0;h.f.flying=false;
  if(Math.abs(b.v)>2&&Math.random()<dt*28)for(const s of [1,-1])G.motes.add(b.x+Math.sin(b.a)*1.6+Math.cos(b.a)*.6*s,b.y+.15,b.z+Math.cos(b.a)*1.6-Math.sin(b.a)*.6*s,{color:'#f4ffff',size:.28,grow:.8,life:.9,alpha:.6,vx:Math.cos(b.a)*s*1.4,vz:-Math.sin(b.a)*s*1.4,vy:.7,fall:1.6});
  U.uHero.value.set(1e4,0,0);}

// ---- the camera ----
export const cam={yaw:0,pitch:.22,dist:5.4,fov:56,at:new T.Vector3(),pos:new T.Vector3(),look:new T.Vector3(),blend:0,fresh:true,spin:0,sens:1};
// Looking along a line instead of from behind: the stars, the bow.
export const aim={on:false,yaw:0,pitch:0,low:-.4,high:1.35,quick:.7};
const want=new T.Vector3(),eye=new T.Vector3(),tmp=new T.Vector3(),tmp2=new T.Vector3();
export function moveCamera(dt){
  const h=G.hero,w=G.world,c=G.camera,ride=h.mode==='ride',boat=h.mode==='sail',slide=h.mode==='slide',v=Math.hypot(h.vx,h.vz);
  if(edge&&!G.locked)turn(edge*dt*620,0);
  if(aim.on){aim.yaw-=lookX*.0017*cam.sens+((keys.right?1:0)-(keys.left?1:0)+stick.x)*dt*aim.quick;aim.pitch=clamp(aim.pitch-lookY*.0017*cam.sens+((keys.up?1:0)-(keys.down?1:0)+stick.y)*dt*aim.quick,aim.low,aim.high);lookX=lookY=0;}
  cam.yaw-=lookX*.0026*cam.sens;cam.pitch=clamp(cam.pitch+lookY*.0021*cam.sens,-.5,1.15);lookX=lookY=0;if(Math.abs(cam.spin)>.01){const s=cam.spin*Math.min(1,dt*7);cam.yaw+=s;cam.spin-=s;}
  // The view follows the walker only when the hand has left the mouse for a while.
  const idle=G.time-lastLook-(document.pointerLockElement?boat||slide||ride?1.4:6:0);if(!G.locked&&idle>1.1&&v>1.2){let d=(h.a-cam.yaw)%(Math.PI*2);if(d>Math.PI)d-=Math.PI*2;if(d<-Math.PI)d+=Math.PI*2;if(Math.abs(d)<2.5)cam.yaw+=d*Math.min(1,dt*(boat||slide||ride?2.1:1.05)*smooth(1.1,2.2,idle));cam.pitch=damp(cam.pitch,slide?.3:boat?.3:ride?.2:.2,.8,dt);}
  const far=boat?10.5:ride?8.4:slide?7.2:h.carry?4.6:lerp(4.9,6.1,smooth(5,8,v)),up=boat?2.2:ride?2.9:slide?1.5:1.62;want.set(h.x,h.y+up,h.z);if(cam.fresh){cam.at.copy(want);cam.dist=far;cam.fresh=false;}
  cam.at.x=damp(cam.at.x,want.x,18,dt);cam.at.z=damp(cam.at.z,want.z,18,dt);cam.at.y=damp(cam.at.y,want.y,h.on?9:6,dt);
  const cp=Math.cos(cam.pitch),dir=tmp.set(-Math.sin(cam.yaw)*cp,Math.sin(cam.pitch),-Math.cos(cam.yaw)*cp);
  let d=0;for(;d<far;d+=.22)if(w.inside(cam.at.x+dir.x*(d+.25),cam.at.y+dir.y*(d+.25),cam.at.z+dir.z*(d+.25),.22))break;d=Math.max(.7,Math.min(far,d));cam.dist=damp(cam.dist,d,d<cam.dist?22:3.2,dt);
  eye.copy(cam.at).addScaledVector(dir,cam.dist);const g=w.land(eye.x,eye.z)+.3;if(eye.y<g)eye.y=g;for(const q of w.pools)if(eye.y<q.level+.35&&Math.abs(eye.x-(q.x||0))<q.w/2&&Math.abs(eye.z-(q.z||0))<q.d/2&&w.land(eye.x,eye.z)<q.level)eye.y=q.level+.35;
  let side=.42*smooth(1.4,4,cam.dist)*(boat||ride||slide?0:1);if(side&&w.inside(eye.x-Math.cos(cam.yaw)*side,eye.y,eye.z+Math.sin(cam.yaw)*side,.45))side=0;side=cam.side=damp(cam.side||0,side,9,dt);tmp2.copy(cam.at);tmp2.x-=Math.cos(cam.yaw)*side;tmp2.z+=Math.sin(cam.yaw)*side;eye.x-=Math.cos(cam.yaw)*side;eye.z+=Math.sin(cam.yaw)*side;
  let fov=lerp(56,66,smooth(8,20,v));const s=G.shot;cam.blend=s?.cut?1:damp(cam.blend,s?1:0,s?s.k||4:4.2,dt);if(s){if(s.move)s.move(s,dt);if(s.cut||cam.blend<.03||!cam.held){cam.pos.copy(s.pos);cam.look.copy(s.look);cam.held=true;}else{const k=s.glide||5;cam.pos.lerp(s.pos,1-Math.exp(-k*dt));cam.look.lerp(s.look,1-Math.exp(-k*dt));}cam.sfov=s.fov||42;}else if(cam.blend<.02)cam.held=false;
  const b=cam.blend<.002?0:cam.blend>.998?1:cam.blend*cam.blend*(3-2*cam.blend);c.position.copy(eye).lerp(cam.pos,b);tmp2.lerp(cam.look,b);fov=lerp(fov,cam.sfov||42,b);if(innerWidth<innerHeight)fov=Math.min(88,fov*1.32);
  if(G.shake>.005){G.shake=damp(G.shake,0,5,dt);const q=G.shake*.22;c.position.x+=(Math.random()-.5)*q;c.position.y+=(Math.random()-.5)*q;}
  cam.fov=damp(cam.fov,fov,s?.cut?60:5,dt);if(Math.abs(c.fov-cam.fov)>.02){c.fov=cam.fov;c.updateProjectionMatrix();}c.lookAt(tmp2);h.f.mesh.visible=cam.dist>.95||b>.4;
}
export const head=p=>{const f=p.f||p;return tmp3.set(p.x??f.holder.position.x,(p.f===G.hero?.f?f.holder.position.y:p.y)+f.tall*.87-(f.sitting?.62*f.k:0),p.z??f.holder.position.z).clone();};const tmp3=new T.Vector3();
// Puts the eye beside the listener, looking at the one who speaks.
export function frame(who,to,o={}){
  const a=head(who),b=to?head(to):a.clone().add(new T.Vector3(Math.sin(who.a||0)*2.4,0,Math.cos(who.a||0)*2.4)),d=b.clone().sub(a);d.y=0;const L=d.length()||1;d.divideScalar(L);const side=new T.Vector3(d.z,0,-d.x);const w=G.world;let best=null;
  for(const s of o.side?[o.side]:[G.flip?1:-1,G.flip?-1:1])for(const r of [o.far||2.1,1.65,1.2]){const p=a.clone().addScaledVector(d,r*.95).addScaledVector(side,s*r*.52);p.y=Math.max(a.y+.02+(o.up||0),w.floor(p.x,p.z,a.y)+.5);let ok=!w.inside(p.x,p.y,p.z,.2);for(let t=.2;t<1&&ok;t+=.2)if(w.inside(lerp(p.x,a.x,t),lerp(p.y,a.y,t),lerp(p.z,a.z,t),.05))ok=false;if(ok){best=p;break;}if(!best)best=null;if(best)break;}
  if(!best){best=a.clone().addScaledVector(d,1.5);best.y=a.y+.25;}
  G.shot={pos:best,look:a.clone().add(new T.Vector3(0,-.1,0)),fov:o.fov||40,k:6,glide:7,cut:o.cut};return G.shot;}

// ---- everyone else ----
export function addNpc(id,spec,name,x,z,a=0,o={}){const w=G.world,f=o.beast?beast(o.beast,spec):person(spec),n={id,name,f,x,z,a,home:[x,z,a],path:null,busy:false,...o,y:o.y??w.floor(x,z,(o.high??w.land(x,z))+.6)};f.sitting=!!o.sit;f.holder.position.set(n.x,n.y,n.z);f.holder.rotation.y=a;G.scene.add(f.holder);(o.beast?G.beasts.push(n):G.npcs.set(id,n));return n;}
// Whoever waits for a walk hears of its end, also when the walk is cut short.
export const stopWalk=n=>{n.path=null;const g=n.done;n.done=null;g?.();};
export function dropNpc(n){stopWalk(n);G.scene.remove(n.f.holder);dispose(n.f);G.npcs.delete(n.id);const i=G.beasts.indexOf(n);if(i>=0)G.beasts.splice(i,1);}
export const turnTo=(n,p)=>{n.face=[p.x,p.z];};
export const walkTo=(n,pts,speed=2,then)=>new Promise(ok=>{stopWalk(n);n.path=pts.map(p=>[p[0],p[1]]);n.pace=speed;n.done=()=>{ok();then?.();};n.face=null;});
export function moveNpc(n,dt){const w=G.world,f=n.f,h=G.hero,dx=h.x-n.x,dz=h.z-n.z,d=Math.hypot(dx,dz);let v=0;
  if(n.path?.length){const [px,pz]=n.path[0],ax=px-n.x,az=pz-n.z,q=Math.hypot(ax,az);if(q<.35){n.path.shift();if(!n.path.length)stopWalk(n);}else{v=n.pace;n.a=dampAngle(n.a,Math.atan2(ax,az),7,dt);n.x+=ax/q*v*dt;n.z+=az/q*v*dt;}}
  else if(n.follow&&!G.locked){ // a companion keeps near, not underfoot
    const L=h.mode==='ride'?5.5:2.6,far=Math.max(0,d-L);if(d>26||(d>9&&Math.abs(h.y-n.y)>5)){const b=h.a+Math.PI-.5;const X=h.x+Math.sin(b)*3,Z=h.z+Math.cos(b)*3;if(!w.inside(X,w.land(X,Z)+1,Z)&&!deep(X,Z)&&h.on){n.x=X;n.z=Z;n.y=w.floor(X,Z,h.y+.4);}}
    if(far>0){v=n.moving||far>1.2?clamp(far*2.2,1.6,h.mode==='ride'?15:9.2):0;n.moving=v>0;if(v){const a=Math.atan2(dx,dz);n.a=dampAngle(n.a,a,6,dt);const p={x:n.x+Math.sin(n.a)*v*dt,z:n.z+Math.cos(n.a)*v*dt,y:n.y};w.push(p,.36,1.6,.55);if(!deep(p.x,p.z)){n.x=p.x;n.z=p.z;}else v=0;}}else n.moving=false;if(!v&&d<6)n.a=dampAngle(n.a,Math.atan2(dx,dz),2.2,dt);}
  else if(n.face)n.a=dampAngle(n.a,Math.atan2(n.face[0]-n.x,n.face[1]-n.z),6,dt);
  else if(n.home&&!n.free)n.a=dampAngle(n.a,n.home[2],2.5,dt);
  if(!n.fixed){const g=w.floor(n.x,n.z,n.y,.6);n.y=damp(n.y,g,14,dt);}f.speed=v;f.holder.position.set(n.x,n.y,n.z);f.holder.rotation.y=n.a;
  if(f.kind==='man'||d<8){let q=(Math.atan2(dx,dz)-n.a)%(Math.PI*2);if(q>Math.PI)q-=Math.PI*2;if(q<-Math.PI)q+=Math.PI*2;const t=n.eyes!==undefined?n.eyes:d<6.5&&Math.abs(q)<1.7?q:Math.sin(f.t*.31+(n.home?.[0]||0))*.35;f.look=damp(f.look,t,4,dt);}
  const seen=d<95||n.always;f.holder.visible=seen;if(seen&&(d<42||(G.tick+(n.odd||0))%2===0))pose(f,d<42?dt:dt*2);n.tick?.(n,dt,d);}
// Two bodies do not share one place.
export function giveWay(){const h=G.hero;if(h.mode!=='walk'||G.locked)return;for(const n of [...G.npcs.values(),...G.beasts,...G.crowd]){if(n.soft||n.rider)continue;const r=(n.f.kind==='man'?.72:n.f.kind==='camel'?1.25:n.f.kind==='donkey'?.9:.6),dx=h.x-n.x,dz=h.z-n.z,d=Math.hypot(dx,dz);if(d<r&&d>.001&&Math.abs(h.y-n.y)<1.6){if(n.follow){n.x-=dx/d*(r-d);n.z-=dz/d*(r-d);}else{h.x+=dx/d*(r-d);h.z+=dz/d*(r-d);}}}}
export {act,pose};
