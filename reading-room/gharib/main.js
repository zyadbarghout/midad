// Starts the game, keeps the time, loads lands and remembers the player.
import {T,U,createLight,createSky,createPost,createMotes,lerp,clamp,damp,dampAngle,smooth} from './gfx.js';
import {World,readyMaterials} from './world.js';
import {lands} from './lands.js';
import {G,controls,keys,stick,once,press,makeHero,place,moveHero,moveCamera,cam,addNpc,dropNpc,moveNpc,giveWay,pose,act,head} from './play.js';
import {person,dispose,loadFolk,eye,standOn} from './people.js';
import * as voice from './voice.js';
import {cast,heroLook,inks,passer} from './cast.js';
import * as sound from './sound.js';
import * as ui from './ui.js';
import {el,$} from './ui.js';
import {Story,chapters} from './story.js';

const KEY='midad-gharib-v1';
export const fresh=()=>({v:1,name:'نور',girl:false,look:{skin:1,robe:1,scarf:0,hat:0,top:0},land:'oasis',at:null,hour:6.2,main:[0,0],side:{},cards:[],items:[],coins:0,built:[],leaves:[],flags:{},helped:[],opened:['oasis'],time:0,quiet:false,sens:1,low:false,voices:true});
const read=()=>{try{const s=JSON.parse(localStorage.getItem(KEY));if(!s||s.v!==1)return null;const f=fresh();return{...f,...s,look:{...f.look,...s.look}};}catch{return null;}};
export function store(){if(!G.save||!G.started)return;const h=G.hero;if(h.mode==='walk'&&h.on&&!G.locked)G.save.at=[+h.safe[0].toFixed(2),+h.safe[2].toFixed(2),+h.a.toFixed(2)];G.save.hour=G.light.hour;try{localStorage.setItem(KEY,JSON.stringify(G.save));}catch{ui.toast('لم يُحفظ التقدّم: المتصفح يمنع الحفظ.');}}

const canvas=$('#view'),renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance',stencil:false});
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.info.autoReset=false;
const scene=G.scene=new T.Scene(),camera=G.camera=new T.PerspectiveCamera(56,1,.12,900);readyMaterials();
const light=G.light=createLight(scene),post=G.post=createPost(renderer);createSky(scene);G.motes=createMotes(scene);G.renderer=renderer;
let scale=1,W=1,H=1;function resize(){W=innerWidth;H=innerHeight;const dpr=Math.min(devicePixelRatio||1,1.5)*scale;renderer.setPixelRatio(dpr);renderer.setSize(W,H,false);post.size(Math.round(W*dpr),Math.round(H*dpr));camera.aspect=W/H;camera.updateProjectionMatrix();G.motes.pts.material.uniforms.uPx.value=H*dpr*.9;}addEventListener('resize',resize);

// ---- lands ----
standOn((x,z,y)=>G.world.floor(x,z,y,.5,.03));
let crowdN=0;
export async function enter(id,at,o={}){
  const s=G.save;if(G.world){for(const n of [...G.npcs.values(),...G.beasts])dropNpc(n);for(const n of G.crowd){scene.remove(n.f.holder);dispose(n.f);}G.crowd.length=0;scene.remove(G.world.group);G.world.dispose();}
  G.acts.length=0;G.goals.length=0;G.hero.mount=null;G.hero.boat=null;G.hero.mode='walk';G.hero.f.riding=false;G.hero.f.sitting=false;G.hero.carry=null;G.hero.glide=false;
  const def=lands[id];def.wet=!!s.flags.flow;const w=G.world=new World(def);scene.add(w.group);s.land=id;if(!s.opened.includes(id))s.opened.push(id);light.tint=def.tint||null;light.air=def.air;U.uWind.value=def.wind;U.uSnow.value=def.snow?1:0;U.uRing.value.set(...(def.ring||[0,0,0]));
  const p=at||[def.start.x,def.start.z,def.start.a];place(G.hero,p[0],p[1],p[2]??0);setHour(o.hour??def.hour);cam.fresh=true;cam.pitch=.2;sound.bed(def.sound);
  people(id,w);G.story?.settle(id);mapPicture=null;renderer.shadowMap.needsUpdate=true;sun();renderer.compile(scene,camera);store();
}
const streets={oasis:[8,[[0,8],[14,-8],[-10,-12],[20,-20],[-22,2],[30,-6],[2,20],[-30,-22],[40,-12],[-20,16]]],desert:[0,[]],harbour:[15,[[0,-6],[12,4],[-12,2],[14,-22],[-8,-20],[24,12],[-26,14],[40,13],[-44,13],[6,-44],[4,-68],[-4,-34],[54,13],[10,30]]],mountain:[4,[[14,-60],[26,-68],[0,-64],[30,-78],[10,-76]]],city:[24,[[0,40],[0,60],[0,80],[14,30],[-16,30],[-14,0],[16,0],[-30,14],[-44,16],[-58,14],[-74,14],[30,14],[46,14],[60,14],[0,-14],[8,-20],[-9,-20],[0,95]]],valley:[9,[[14,24],[10,40],[14,60],[12,-4],[10,-34],[-12,70],[26,30],[25,-10],[27,60]]]};
function people(id,w){
  const [n,pts]=streets[id],ways=pts.filter(([x,z])=>!w.about(x,z).some(c=>w.over(c,x,z,.6)));crowdN=0;
  for(let i=0;i<n;i++){const a=ways[i%ways.length],f=person({...passer(i+id.length*3),plain:true});const c={f,x:a[0]+(i%3-1)*.9,z:a[1]+(i%2)*.9,y:0,a:i,i,wait:Math.random()*5,to:null,odd:i};c.y=w.floor(c.x,c.z,w.land(c.x,c.z)+.6);scene.add(f.holder);G.crowd.push(c);}
  G.ways=ways;
}
const clear=(w,x,z,X,Z)=>{const n=Math.ceil(Math.hypot(X-x,Z-z)/.7);for(let i=0;i<=n;i++){const px=lerp(x,X,i/n),pz=lerp(z,Z,i/n);for(const c of w.about(px,pz))if(c.y1>w.land(px,pz)+.5&&c.y0<w.land(px,pz)+1.7&&w.over(c,px,pz,.45))return false;}return true;};
function stroll(c,dt){const w=G.world,h=G.hero,f=c.f,d=Math.hypot(h.x-c.x,h.z-c.z);let v=0;if(!c.to){c.wait-=dt;if(c.wait<0){const q=G.ways[Math.random()*G.ways.length|0];if(q&&Math.hypot(q[0]-c.x,q[1]-c.z)>4&&clear(w,c.x,c.z,q[0],q[1]))c.to=[q[0]+Math.random()*2-1,q[1]+Math.random()*2-1];c.wait=1+Math.random()*5;}}
  if(c.to){const ax=c.to[0]-c.x,az=c.to[1]-c.z,q=Math.hypot(ax,az);if(q<.6){c.to=null;c.wait=2+Math.random()*7;}else{const near=d<1.5&&(ax*(h.x-c.x)+az*(h.z-c.z))>0;v=near?0:1.35+.25*(c.i%3);c.a=dampAngle(c.a,Math.atan2(ax,az),5,dt);if(v){const p={x:c.x+Math.sin(c.a)*v*dt,z:c.z+Math.cos(c.a)*v*dt,y:c.y};w.push(p,.32,1.6,.5);c.x=p.x;c.z=p.z;}}}
  c.y=damp(c.y,w.floor(c.x,c.z,c.y,.6),14,dt);f.speed=v;f.holder.position.set(c.x,c.y,c.z);f.holder.rotation.y=c.a;let q=(Math.atan2(h.x-c.x,h.z-c.z)-c.a)%(Math.PI*2);if(q>Math.PI)q-=Math.PI*2;if(q<-Math.PI)q+=Math.PI*2;f.look=damp(f.look,d<4&&Math.abs(q)<1.6?q:0,3,dt);f.holder.visible=d<70&&!(G.shot&&camera.position.distanceTo(f.holder.position)<11);f.mesh.castShadow=d<30;if(d<70&&(d<26||(G.tick+c.i)%3===0))pose(f,d<26?dt:dt*3);}

// ---- time of day ----
let hourTo=null;export function setHour(h){hourTo=null;light.set(h);}export function driftHour(h,speed=.8){hourTo=[h,speed];}
const sun=()=>{light.follow(G.hero,G.world.lamps);if(G.tick%10===0)for(const m of G.world.group.children)if(m.userData.fine){const s=m.geometry.boundingSphere||(m.geometry.computeBoundingSphere(),m.geometry.boundingSphere);m.visible=camera.position.distanceTo(s.center)<s.radius+52;}};

// ---- the map, drawn once from above ----
let mapPicture=null;
export function mapCanvas(){if(mapPicture)return mapPicture;const n=640,rt=new T.WebGLRenderTarget(n,n,{type:T.UnsignedByteType}),s=G.world.size,c=new T.OrthographicCamera(-s/2,s/2,s/2,-s/2,1,500);c.position.set(0,260,0);c.up.set(0,0,-1);c.lookAt(0,0,0);const was=[U.uAir.value.x,light.hour];U.uAir.value.x=0;light.set(9);U.uAir.value.x=0;const hide=[...G.npcs.values(),...G.beasts,...G.crowd,{f:G.hero.f}].map(q=>q.f.holder);const vis=hide.map(h=>h.visible);hide.forEach(h=>h.visible=false);G.motes.pts.visible=false;
  renderer.setRenderTarget(rt);renderer.clear();renderer.render(scene,c);const px=new Uint8Array(n*n*4);renderer.readRenderTargetPixels(rt,0,0,n,n,px);renderer.setRenderTarget(null);rt.dispose();hide.forEach((h,i)=>h.visible=vis[i]);G.motes.pts.visible=true;light.set(was[1]);
  const cv=document.createElement('canvas');cv.width=cv.height=n;const g=cv.getContext('2d'),im=g.createImageData(n,n);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const a=(x+(n-1-y)*n)*4,b=(x+y*n)*4;for(let k=0;k<3;k++)im.data[b+k]=Math.min(255,Math.pow(Math.min(1,px[a+k]/255*.5),1/2.2)*255);im.data[b+3]=255;}g.putImageData(im,0,0);return mapPicture=cv;}

// ---- objects to touch, goals to reach ----
let near=null;
function nearest(){const h=G.hero;let best=null,b=1e9;if(G.locked||G.still)return null;for(const a of G.acts){if(a.off?.())continue;const x=a.npc?a.npc.x:a.x,z=a.npc?a.npc.z:a.z,y=a.npc?a.npc.y:a.y,d=Math.hypot(x-h.x,z-h.z);if(d>(a.r||2.3)+(h.mode==='ride'?1.3:0)||y!==undefined&&Math.abs(y-h.y)>(a.high||2.2))continue;let q=(Math.atan2(x-h.x,z-h.z)-h.a)%(Math.PI*2);if(q>Math.PI)q-=Math.PI*2;if(q<-Math.PI)q+=Math.PI*2;const k=d+Math.abs(q)*.5-(a.prio||0);if(k<b){b=k;best=a;}}return best;}
const beam=new T.Mesh(new T.CylinderGeometry(.42,.42,30,14,1,true).translate(0,15,0),new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,uniforms:{uTime:U.uTime,k:{value:1}},vertexShader:'varying float y;varying vec2 q;void main(){y=position.y/30.;q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying float y;varying vec2 q;uniform float uTime,k;void main(){float a=pow(1.-y,2.6)*(.42+.12*sin(uTime*2.2+y*22.));gl_FragColor=vec4(vec3(1.,.62,.24)*a*k,1.);}'}));beam.visible=false;beam.renderOrder=6;beam.frustumCulled=false;scene.add(beam);
const gem=new T.Mesh(new T.OctahedronGeometry(.17,0).scale(1,1.35,1),new T.MeshBasicMaterial({color:new T.Color('#ffb35c').multiplyScalar(2)}));gem.visible=false;scene.add(gem);
const v=new T.Vector3();function signs(){const h=G.hero,g=G.goals.at(-1),p=$('#pointer');if(!g||G.locked||G.still||g.hidden){beam.visible=gem.visible=false;p.hidden=true;return;}const x=g.npc?g.npc.x:g.x,z=g.npc?g.npc.z:g.z,y=g.npc?g.npc.y:g.y??G.world.land(x,z),d=Math.hypot(x-h.x,z-h.z),tall=g.npc?g.npc.f.tall+.42:g.lift??1.7;beam.visible=d>7;beam.position.set(x,y,z);beam.scale.set(1+d*.012,1,1+d*.012);beam.material.uniforms.k.value=smooth(7,16,d);gem.visible=true;gem.position.set(x,y+tall+Math.sin(G.time*2.4)*.08,z);gem.rotation.y=G.time*1.7;
  v.set(x,y+tall,z).project(camera);const off=v.z>1||Math.abs(v.x)>.94||Math.abs(v.y)>.9;p.hidden=!off&&d<14;if(!p.hidden){let X=v.x,Y=v.y;if(v.z>1){X=-X;Y=-Y;}if(off){const k=Math.max(Math.abs(X)/.92,Math.abs(Y)/.8,.001);X/=k;Y/=k;if(v.z>1&&Math.abs(Y)<.3)Y=-.55;}p.style.transform=`translate(${(X*.5+.5)*W}px,${(-Y*.5+.5)*H-(off?0:26)}px)`;p.querySelector('span').textContent=ui.digits(Math.round(d))+' م';}}

// ---- frame by frame ----
let last=performance.now(),slow=0,fast=0,skip=0,smoothMs=16;export const clock={frames:0,ms:[]};
export function tick(dt){G.dt=dt;G.time+=dt;G.tick=(G.tick||0)+1;U.uTime.value+=dt;eye.copy(camera.position);voice.tick();const s=G.save;if(G.started)s.time+=dt;
  G.world.tick();moveHero(dt);pose(G.hero.f,dt);for(const n of [...G.npcs.values()])moveNpc(n,dt);for(const n of G.beasts)if(!n.rider)moveNpc(n,dt);else pose(n.f,dt),n.f.holder.position.set(n.x,n.y,n.z),n.f.holder.rotation.y=n.a;for(const c of G.crowd)stroll(c,dt);giveWay();G.story?.tick(dt);
  if(hourTo){let d=hourTo[0]-light.hour;if(d<-12)d+=24;const q=Math.sign(d)*Math.min(Math.abs(d),dt*hourTo[1]);light.set(light.hour+q);if(Math.abs(d)<.01)hourTo=null;}
  G.shotTick?.(dt);moveCamera(dt);floaters(dt);G.motes.tick(dt);sun();sound.air(G.time,dt,U.uNight.value,G.hero.mode==='slide'?G.hero.sp:Math.hypot(G.hero.vx,G.hero.vz)*.6);
  if(G.started){const a=nearest();if(a!==near){near=a;}ui.prompt(near&&!G.locked?(typeof near.label==='function'?near.label():near.label):null);if(once('act')&&near&&!G.locked&&!(G.time-G.freed<.45)){const f=near.fn;near=null;sound.tick();G.story.safely(f);}signs();}}
function floaters(dt){const w=G.world.def,h=G.hero,n=U.uNight.value,m=G.motes;const r=k=>(Math.random()-.5)*k;
  // Snow and sand drift outdoors only: not where a roof or a wall is.
  const drift=(x,y,z,o)=>{if(!G.world.about(x,z).some(c=>c.y1>y-2&&G.world.over(c,x,z)))m.add(x,y,z,o);};
  if(w.id==='mountain'&&G.world.land(h.x,h.z)>14&&Math.random()<dt*70)drift(camera.position.x+r(26),camera.position.y+5+r(6),camera.position.z+r(26),{color:'#ffffff',size:.07,life:5,vy:-1.1,vx:1.4,wob:.7,alpha:.85});
  if(w.id==='desert'&&Math.random()<dt*(20+90*(G.storm||0)))drift(camera.position.x+r(30),h.y+Math.random()*(1.2+6*(G.storm||0)),camera.position.z+r(30),{color:'#f0c48a',size:.1+.5*(G.storm||0),life:2.2,vx:5+16*(G.storm||0),vz:1.5,alpha:.32,wob:.6});
  if((w.id==='oasis'||w.id==='city')&&n>.5&&Math.random()<dt*9)m.add(h.x+r(26),h.y+.5+Math.random()*2.6,h.z+r(26),{color:'#ffd27a',shine:3.4,size:.085,life:4,wob:.8,vy:.1});
  if(w.id==='oasis'&&n<.5&&Math.random()<dt*10)m.add(camera.position.x+r(20),h.y+.4+Math.random()*4,camera.position.z+r(20),{color:'#ffe2ac',shine:1.5,size:.045,life:5,wob:.35,vy:.05,alpha:.75});
  for(const q of G.world.lamps)if(q.k>=2&&q.k<3&&Math.random()<dt*7&&Math.hypot(q.x-h.x,q.z-h.z)<40)m.add(q.x+r(.4),q.y-.3,q.z+r(.4),{color:'#ff9a3a',shine:3,size:.07,life:1.5,vy:1.5,wob:.7});}
export function draw(){renderer.info.reset();post.last.uniforms.dim.value=G.dim||0;post.draw(scene,camera,light.exposure);}
function loop(t){requestAnimationFrame(loop);const raw=t-last;last=t;if(!G.world||G.hold)return;const dt=Math.min(.05,raw/1000);if(!(G.paused||ui.sheetOpen()&&G.started&&!G.live))tick(dt*G.slow);draw();clock.frames++;if(clock.log)clock.ms.push(raw);
  // The picture gets a little coarser on a slow machine and finer again on a fast one.
  if(!document.hidden&&raw<200){smoothMs=lerp(smoothMs,raw,.05);if(smoothMs>21&&scale>.62){if(++slow>70){slow=0;scale=Math.max(.6,scale-.1);resize();}}else slow=0;if(smoothMs<13&&scale<1&&!G.save?.low){if(++fast>500){fast=0;scale=Math.min(1,scale+.1);resize();}}else fast=0;}}
export const quality=v=>{scale=v;resize();};

// ---- the first screen ----
function dressHero(){const s=G.save,old=G.hero?.f;const f=person(heroLook(s));if(!G.hero)G.hero=makeHero(heroLook(s)),G.hero.f=f;else{scene.remove(old.holder);dispose(old);G.hero.f=f;}scene.add(f.holder);f.holder.position.set(G.hero.x,G.hero.y,G.hero.z);f.holder.rotation.y=G.hero.a;}
export {dressHero};
const titleShot=()=>{const p=new T.Vector3(),q=new T.Vector3(0,3.6,0);let t=0;G.shot={cut:true,pos:p,look:q,fov:46,move:(s,dt)=>{t+=dt;const a=.62+Math.sin(t*.045)*.3;p.set(Math.sin(a)*15.5,5.1+Math.sin(t*.1)*.4,Math.cos(a)*15.5);const L=innerWidth>900?3.4:0;q.set(-Math.cos(a)*-L,3.7,Math.sin(a)*-L);}};};
function wardrobe(first,done){const s=G.save,h=G.hero;const spot=[h.x,h.z,h.a];const redraw=()=>{dressHero();paint();};
  G.shot={cut:first,pos:new T.Vector3(h.x+Math.sin(h.a+.35)*3.4,h.y+1.35,h.z+Math.cos(h.a+.35)*3.4),look:new T.Vector3(h.x,h.y+.98,h.z).add(new T.Vector3(Math.cos(h.a+.35)*(innerWidth>900?-.95:0),innerWidth>900?0:-.55,-Math.sin(h.a+.35)*(innerWidth>900?-.95:0))),fov:36};const lock={};G.locks.add(lock);G.live=true;
  const body=el('div');const swatch=(label,key,list)=>el('fieldset',{},el('span',{textContent:label}),el('div',{className:'inks'},...list.map((c,i)=>{const b=el('button',{title:label+' '+ui.digits(i+1),on:()=>{s.look[key]=i;redraw();}});b.style.background=c;b.setAttribute('aria-pressed',s.look[key]===i);return b;})));
  const pair=(label,opts,get,set)=>el('fieldset',{},el('span',{textContent:label}),el('div',{className:'pair'},...opts.map((o,i)=>el('button',{textContent:o,'aria-pressed':String(get()===i),on:()=>{set(i);redraw();}}))));
  const finish=()=>{const n=body.querySelector('input').value.trim();s.name=n||'نور';G.locks.delete(lock);G.live=false;ui.closeSheet();G.shot=null;store();done?.();};
  function paint(){const n=body.querySelector('input')?.value??s.name;body.replaceChildren(el('div',{className:'dress'},el('h2',{textContent:first?'من أنت؟':'خزانة الثياب'}),pair('المخاطبة',['فتى','فتاة'],()=>+s.girl,i=>s.girl=!!i),el('label',{},'الاسم',el('input',{type:'text',value:n,maxLength:14,autocomplete:'off'})),swatch('البشرة','skin',inks.skin),swatch('الثوب','robe',inks.robe),swatch('الوشاح','scarf',inks.scarf),s.girl?null:pair('الرأس',['شعر','قلنسوة','عمامة'],()=>s.look.top,i=>s.look.top=i),s.girl||s.look.top?swatch(s.girl?'الخمار':'لونها','hat',inks.hat):null,el('button',{className:'go',textContent:first?'ابدأ الحكاية':'تمّ',on:finish})));}
  paint();ui.openSheet([body],{close:false});$('#sheet').style.background='none';$('#sheet').style.backdropFilter='none';$('#sheet').style.webkitBackdropFilter='none';const o=new MutationObserver(()=>{if($('#sheet').hidden){$('#sheet').removeAttribute('style');o.disconnect();}});o.observe($('#sheet'),{attributes:true});}
G.wardrobe=wardrobe;
async function begin(isNew){sound.wake();sound.knock();$('#titleKeys').inert=true;await ui.veil('');$('#title').classList.add('gone');G.shot=null;
  if(isNew){const keep=G.save.quiet;G.save={...fresh(),quiet:keep};dressHero();await enter('oasis',[-33,-26,.7]);G.hero.f.holder.visible=true;await new Promise(r=>{wardrobe(true,r);ui.unveil();});}
  else{dressHero();await enter(G.save.land,G.save.at,{hour:G.save.hour});}
  G.started=true;$('#hud').hidden=false;const touch=matchMedia('(pointer:coarse)').matches;$('#pads').hidden=!touch;cam.sens=[.6,1,1.6][G.save.sens];ui.purse(G.save.coins);if(!isNew)await ui.unveil();if(isNew)await G.story.open();G.story.start();}
function title(){const s=read(),box=$('#titleKeys');box.replaceChildren(...(s?[el('button',{className:'go',textContent:'متابعة: '+(chapters[Math.min(s.main[0],chapters.length-1)].name),on:()=>begin(false)}),el('button',{className:'soft',textContent:'حكاية جديدة',on:()=>{ui.openSheet([el('h2',{textContent:'تبدأ من جديد؟'}),el('p',{textContent:'سيُمحى تقدّمك السابق في هذه الحكاية.'}),el('div',{className:'row'},el('button',{className:'go',textContent:'نعم، ابدأ',on:()=>{ui.closeSheet();begin(true);}}),el('button',{className:'soft',textContent:'رجوع',on:()=>ui.closeSheet()}))]);}})]:[el('button',{className:'go',textContent:'ابدأ الحكاية',on:()=>begin(true)})]),el('button',{className:'soft',textContent:'المفاتيح',on:()=>G.story.keysSheet()}));box.querySelector('button').focus();}

G.api={enter,store,setHour,driftHour,mapCanvas,dressHero,wardrobe,fresh,tick,draw,quality};
(async()=>{
  G.save=read()||fresh();sound.mute(!!G.save.quiet);if(G.save.low)scale=.7;resize();
  let texts,titles;try{[texts,titles]=await Promise.all([fetch('texts.json').then(r=>r.json()),fetch('../collection.json').then(r=>r.json()).then(l=>Object.fromEntries(l.map(b=>[b.id,b.title])))]);await Promise.all([document.fonts.load('20px Naskh'),loadFolk()]);}catch{$('#load p').textContent='تعذّر تحميل ملفات اللعبة. أعد تحميل الصفحة.';return;}
  voice.guard(texts);setTimeout(()=>$('#voiceNote').hidden=voice.kind()==='arabic',2500);G.story=new Story(texts,titles);const keep=G.save;G.save={...fresh(),...keep};dressHero();const was=[G.save.land,G.save.at,[...G.save.opened]];await enter('oasis',[-33,-26,.7],{hour:6.35});[G.save.land,G.save.at,G.save.opened]=was;G.hero.f.holder.visible=false;
  controls(canvas,{free:()=>G.started&&!ui.sheetOpen()&&$('#talk').hidden&&$('#duel').hidden&&!G.locked,busy:()=>!G.started||ui.sheetOpen()||ui.clickable(),go:ui.goOn,menu:()=>G.story.menu()});for(const b of document.querySelectorAll('#pads button')){const k=b.dataset.k;b.addEventListener('pointerdown',e=>{e.preventDefault();press(k);keys[k]=true;});for(const n of ['pointerup','pointerleave','pointercancel'])b.addEventListener(n,()=>keys[k]=false);}
  setInterval(()=>{const s=$('#stick');s.hidden=!stick.on;if(stick.on){s.style.left=stick.px+'px';s.style.top=stick.py+'px';s.firstElementChild.style.transform=`translate(${stick.x*32}px,${-stick.y*32}px)`;}},33);
  titleShot();title();setInterval(store,6000);addEventListener('pagehide',store);window.gharib={G,ui,clock,keys,press,cam,lands};last=performance.now();requestAnimationFrame(loop);requestAnimationFrame(()=>setTimeout(()=>$('#load').classList.add('gone'),120));
})();
