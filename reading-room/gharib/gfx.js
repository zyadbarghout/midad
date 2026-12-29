// Light, air, sky, water and the final picture. Everything in the world shares the uniforms in U.
import * as T from './three.module.min.js';
export {T};
const V3=T.Vector3,C=T.Color;
export const lerp=(a,b,t)=>a+(b-a)*t,clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t);};
export const damp=(a,b,k,dt)=>lerp(a,b,1-Math.exp(-k*dt));
export function dampAngle(a,b,k,dt){let d=(b-a)%(Math.PI*2);if(d>Math.PI)d-=Math.PI*2;if(d<-Math.PI)d+=Math.PI*2;return a+d*(1-Math.exp(-k*dt));}
// A small repeatable random source, so every visit finds the same trees and stones.
export function dice(seed){let s=seed>>>0||1;return()=>{s=Math.imul(s^s>>>15,s|1);s^=s+Math.imul(s^s>>>7,s|61);return((s^s>>>14)>>>0)/4294967296;};}

const grid=(()=>{const r=dice(77),a=new Float32Array(65536);for(let i=0;i<65536;i++)a[i]=r();return a;})();
export function noise(x,y){const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),v=g*g*(3-2*g),q=(a,b)=>grid[(a&255)+((b&255)<<8)];return lerp(lerp(q(i,j),q(i+1,j),u),lerp(q(i,j+1),q(i+1,j+1),u),v);}
export function fbm(x,y,n=4){let s=0,a=.5,t=0;for(let k=0;k<n;k++){s+=a*noise(x,y);t+=a;x=x*2.03+17.1;y=y*2.03+9.7;a*=.5;}return s/t;}

function noiseTexture(){
  const n=256,d=new Uint8Array(n*n*4),wrap=(x,y,p)=>{const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),v=g*g*(3-2*g),q=(a,b)=>grid[((a%p+p)%p)+(((b%p+p)%p)<<8)];return lerp(lerp(q(i,j),q(i+1,j),u),lerp(q(i,j+1),q(i+1,j+1),u),v);};
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){let a=0,w=.5,p=8;for(let k=0;k<4;k++){a+=w*wrap(x/n*p,y/n*p,p);w*=.5;p*=2;}const k=(x+y*n)*4;d[k]=a/.9375*255;d[k+1]=wrap(x/n*64,y/n*64,64)*255;d[k+2]=wrap(x/n*16+3,y/n*16+5,16)*255;d[k+3]=255;}
  const t=new T.DataTexture(d,n,n);t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;return t;
}

export const U={uTime:{value:0},uNight:{value:0},uFog:{value:new C()},uFogSun:{value:new C()},uAir:{value:new T.Vector4(.006,.05,0,1)},uSun:{value:new V3(0,1,0)},uSunC:{value:new C()},uWind:{value:1},uNoise:{value:noiseTexture()},
  uTop:{value:new C()},uLow:{value:new C()},uStars:{value:0},uClouds:{value:.5},uRim:{value:new C()},uHero:{value:new V3()},uSnow:{value:0},uRing:{value:new V3()}};

const airCode=`
uniform vec3 uFog,uFogSun,uSun;uniform vec4 uAir;
vec3 inAir(vec3 c,vec3 at){vec3 v=at-cameraPosition;float d=length(v);vec3 r=v/d;
  float lo=max(0.,cameraPosition.y-uAir.z),hi=max(0.,at.y-uAir.z),k=uAir.y,dh=(hi-lo)*k;
  float body=abs(dh)<.001?exp(-lo*k):(exp(-lo*k)-exp(-hi*k))/dh;
  float f=1.-exp(-pow(d*uAir.x*body,1.35));
  float s=pow(max(dot(r,uSun),0.),6.);return mix(c,mix(uFog,uFogSun,s),clamp(f,0.,1.));}`;

// One material family. fx.x is how much a point sways, fx.y how much it shines (above 1: always, else only after dark).
export function material(kind='solid',more={}){
  const m=new T.MeshLambertMaterial({vertexColors:true,side:kind==='leaf'||kind==='cloth'?T.DoubleSide:T.FrontSide,...more});
  m.onBeforeCompile=s=>{
    Object.assign(s.uniforms,U);
    s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
      #ifdef HUMAN
        attribute vec3 tint;attribute vec4 look;varying vec3 vTint,vRest;varying vec4 vLook;
      #endif
      #ifdef GROUND
        attribute float pave;varying float vPave;
      #endif
      attribute vec2 fx;varying vec3 vAt;varying float vShine;uniform float uTime,uWind;uniform vec3 uHero;`)
    .replace('#include <begin_vertex>',`#include <begin_vertex>
      vShine=fx.y;
      #ifdef GROUND
        vPave=pave;
      #endif
      #ifdef HUMAN
        vTint=tint;vLook=look;vRest=position;
      #endif
      #ifdef USE_INSTANCING
        vec3 root=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
      #else
        vec3 root=position*.35;
      #endif
      if(fx.x>0.){float g=sin(uTime*1.1+root.x*.13+root.z*.09)*.6+.4;
        transformed.x+=fx.x*uWind*(sin(uTime*2.1+root.x*.7+root.z*.5+position.y)*.35+g*.4);
        transformed.z+=fx.x*uWind*(cos(uTime*1.7+root.z*.6+position.x)*.3);}`)
    .replace('#include <project_vertex>',`
      #if defined(USE_INSTANCING)&&defined(TRAMPLE)
        {if(position.y<1.4)transformed*=smoothstep(1.5,3.,distance(root,cameraPosition));vec3 w=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz,q=w-uHero;float k=smoothstep(1.3,.2,length(q))*fx.x*1.6;transformed.xz+=normalize(q.xz+.001)*k*.5;transformed.y-=k*.25;}
      #endif
      #include <project_vertex>
      #ifdef USE_INSTANCING
        vAt=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
      #else
        vAt=(modelMatrix*vec4(transformed,1.)).xyz;
      #endif`);
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
      #ifdef HUMAN
        varying vec3 vTint,vRest;varying vec4 vLook;
      #endif
      #ifdef GROUND
        varying float vPave;uniform vec3 uRing;
      #endif
      varying vec3 vAt;varying float vShine;uniform sampler2D uNoise;uniform float uNight,uTime,uSnow;uniform vec3 uRim;${airCode}`)
      .replace('#include <color_fragment>',`#include <color_fragment>
      #if defined(HUMAN)
        // look: how far inside the trim, how far inside the dark part, open air, what it is (0 cloth, 1 skin, 2 eye, 3 hair, 4 leather, 5 striped cloth)
        float hk=vLook.w,close=smoothstep(3.2,1.1,distance(vAt,cameraPosition));{vec3 b=diffuseColor.rgb;float a1=fwidth(vLook.x)*.7+1e-5,a2=fwidth(vLook.y)*.7+1e-5;
          if(hk>4.5){float s=sin(atan(vRest.x,vRest.z)*22.)*.5+.5;b=mix(b,vTint,smoothstep(.72,.8,s)*.8);}
          if(hk>.2&&hk<.3||hk>4.5){float s=.0065-length(vec2(vRest.x,max(0.,1.3-vRest.y)));s=max(vRest.z>0.&&vRest.y>1.2?s:-1.,.011-abs(vRest.y-1.484));float w=fwidth(vRest.x)+fwidth(vRest.y);b=mix(b,vTint,smoothstep(-w,w,s));}
          b=mix(b,vTint,smoothstep(-a1,a1,vLook.x));b*=mix(1.,hk>1.5&&hk<2.5?.1:hk>.5&&hk<1.5?.25:.36,smoothstep(-a2,a2,vLook.y));
          if(hk<.5||hk>4.5){b*=.93+.14*texture2D(uNoise,vec2(vRest.x+vRest.z*.7,vRest.y)*1.3).r;b*=1.+close*.055*sin(vRest.y*1150.)*sin((vRest.x*1.+vRest.z)*1150.);}
          if(hk>2.5&&hk<3.5)b*=.86+.3*texture2D(uNoise,vec2(atan(vRest.x,vRest.z)*2.2,vRest.y*.9)).g;
          b*=hk>.5&&hk<1.5?mix(vec3(.72,.5,.43),vec3(1.14),vLook.z):vec3(mix(.42,1.,vLook.z));diffuseColor.rgb=b;}
      #endif
      #if defined(TRAMPLE)
        if(distance(vAt,cameraPosition)<1.6)discard;
      #endif
      #if defined(GROUND)
        float n1=texture2D(uNoise,vAt.xz*.018).r,n2=texture2D(uNoise,vAt.xz*.13).r,n3=texture2D(uNoise,vAt.xz*.6).g;
        diffuseColor.rgb*=.74+.26*n1+.22*n2+.08*n3;
        if(vPave>.01){ // laid stone, in rings round uRing (x, z, radius) and in rows elsewhere
          vec2 c=vAt.xz-uRing.xy;float r=length(c),near=smoothstep(55.,14.,distance(vAt,cameraPosition));bool ring=r<uRing.z;
          vec2 q;if(ring){float row=floor(r/.85),n=floor(6.2832*(row*.85+.43)/1.25)+1.;q=vec2((atan(c.x,c.y)/6.2832+.5)*n+mod(row,2.)*.5,r/.85);if(row==floor(uRing.z/.85)-1.)q.x*=.5;}else{q=vAt.xz/vec2(1.3,.8);q.x+=mod(floor(q.y),2.)*.5;}
          vec2 id=floor(q),f=fract(q),e=min(f,1.-f)*(ring?vec2(1.25,.85):vec2(1.3,.8));float joint=smoothstep(.012,.05,min(e.x,e.y)),k=fract(sin(dot(id,vec2(12.98,78.23)))*43758.5);
          vec3 st=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.4,.4,.2)))*vec3(1.12,1.,.86),.35)*(1.04+.2*(k-.5)+(ring?.13*(mod(id.y,4.)<1.?-1.:.3):0.))*(1.+.1*(n3-.5));
          diffuseColor.rgb=mix(diffuseColor.rgb,mix(st,st*mix(.55,1.,joint),near),smoothstep(.35,.6,vPave+(n2-.5)*.25));}
        #ifdef SAND
          float rp=sin(vAt.x*5.+vAt.z*2.4+n1*16.+n2*5.)*.5+.5;float near=smoothstep(60.,8.,distance(vAt,cameraPosition));
          diffuseColor.rgb*=1.-.09*rp*near;
        #endif
      #elif !defined(FOLK)
        float n4=texture2D(uNoise,vec2(vAt.x+vAt.z*.7,vAt.y+vAt.z*.4)*.17).r,n5=texture2D(uNoise,vec2(vAt.x+vAt.z,vAt.y)*.9).g;
        diffuseColor.rgb*=.84+.24*n4+.07*n5;
      #endif`)
    .replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>
      #if defined(TRAMPLE)
        normal=normalize(vNormal);nonPerturbedNormal=normal; // both sides of a leaf take the light alike
      #endif
      #ifdef SNOWY
        {vec3 wn=inverseTransformDirection(normal,viewMatrix);
        #ifdef GROUND
          float cliff=smoothstep(.82,.6,wn.y),band=texture2D(uNoise,vec2((vAt.x+vAt.z)*.006,vAt.y*.09)).r,crack=texture2D(uNoise,vec2((vAt.x-vAt.z)*.07,vAt.y*.03)).g;diffuseColor.rgb*=1.+cliff*((band-.5)*.75-.16*smoothstep(.62,.8,crack));
        #endif
        vec2 sp=vec2(vAt.x+vAt.z*.8,vAt.y*1.5+vAt.z*.35);float s=smoothstep(.58,.7,wn.y+(texture2D(uNoise,sp*.02).r-.5)*.4+(texture2D(uNoise,sp*.13).r-.5)*.24)*uSnow;
        #ifdef GROUND
          s*=1.-.93*smoothstep(.4,.6,vPave+(texture2D(uNoise,vAt.xz*.12).r-.5)*.7);
        #endif
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.93,.95,1.),s);}
      #endif`)
    .replace('#include <emissivemap_fragment>',`
      if(vShine>0.){float on=vShine>1.?1.:uNight;totalEmissiveRadiance+=diffuseColor.rgb*on*(vShine>1.?vShine*1.4:vShine*2.6)*(.94+.06*sin(uTime*7.+vAt.x*3.+vAt.z*5.));}`)
    .replace('#include <opaque_fragment>',`
      #if defined(FOLK)
        float rm=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.6);outgoingLight+=uRim*rm*(.14+.4*diffuseColor.rgb);
      #endif
      #if defined(HUMAN)
        {vec3 sv=normalize((viewMatrix*vec4(uSun,0.)).xyz),vv=normalize(vViewPosition),hh=normalize(vv+normalize(vec3(-.35,.75,.55))),hs=normalize(vv+sv);float nl=dot(normal,sv),day=1.-.75*uNight,s1=max(dot(normal,hh),0.),s2=max(dot(normal,hs),0.);
          if(hk>.5&&hk<1.5){outgoingLight+=diffuseColor.rgb*vec3(.5,.13,.06)*smoothstep(-.45,.05,nl)*smoothstep(.5,.0,nl)*.42*day;outgoingLight+=(pow(s2,22.)*.09*day+pow(s1,14.)*.03)*vec3(1.,.93,.86);}
          else if(hk>1.5&&hk<2.5)outgoingLight+=vec3(smoothstep(.985,.992,s1)*.95+pow(s2,60.)*.25*day);
          else if(hk>2.5&&hk<3.5)outgoingLight+=(diffuseColor.rgb*.6+.03)*pow(s1,9.)*.5;
          else if(hk>3.5&&hk<4.5)outgoingLight+=vec3(1.,.9,.75)*pow(s2,18.)*.14*day;
          else outgoingLight+=diffuseColor.rgb*pow(1.-max(dot(normal,vv),0.),3.)*.22*day;}
      #endif
      outgoingLight=inAir(outgoingLight,vAt);
      #include <opaque_fragment>`);
  };
  m.defines={...(kind==='ground'?{GROUND:1}:{}),...(kind==='sand'?{GROUND:1,SAND:1}:{}),...(kind==='folk'?{FOLK:1}:{}),...(kind==='human'?{FOLK:1,HUMAN:1}:{}),...(more.defines||{}),...(kind==='leaf'?{TRAMPLE:1}:{}),...(kind==='solid'||kind==='ground'?{SNOWY:1}:{})};
  m.customProgramCacheKey=()=>kind;
  return m;
}

// Hours of the day. Between two entries everything is blended.
const hours=[
  {h:0,  top:'#0a1236',low:'#26356b',fog:'#1c2a57',sun:'#6f8ed8',light:'#7f9be8',li:1.05,sky:'#33498f',ground:'#1b1d3a',hi:1.15,night:1,stars:1,clouds:.25,exp:1.18,rim:'#4d6bc0'},
  {h:4.6,top:'#141d4e',low:'#6a5a92',fog:'#4a4a80',sun:'#e08a7a',light:'#8d9ce0',li:.9,sky:'#4a5aa0',ground:'#2a2645',hi:1.15,night:1,stars:.8,clouds:.4,exp:1.15,rim:'#7f78c8'},
  {h:6,  top:'#3d6fb4',low:'#ffc496',fog:'#e8b9a4',sun:'#ffb066',light:'#ffb878',li:2.5,sky:'#8fb2e6',ground:'#8a6a58',hi:1.35,night:.25,stars:0,clouds:.6,exp:1.05,rim:'#ffb27a'},
  {h:8.5,top:'#2f7fcf',low:'#cfe4ee',fog:'#c4d9e4',sun:'#fff0cf',light:'#ffe6bd',li:3.1,sky:'#a5cdf2',ground:'#8c7a5c',hi:1.35,night:0,stars:0,clouds:.6,exp:1,rim:'#dff0ff'},
  {h:13, top:'#1f74cc',low:'#c3e2f0',fog:'#c0dcea',sun:'#fff6e0',light:'#fff1d6',li:3.4,sky:'#a9d2f5',ground:'#93805f',hi:1.3,night:0,stars:0,clouds:.55,exp:.97,rim:'#e8f4ff'},
  {h:16.5,top:'#3a78c0',low:'#ffd9a0',fog:'#efc99a',sun:'#ffc875',light:'#ffcb82',li:3.1,sky:'#9fbde4',ground:'#94704e',hi:1.2,night:0,stars:0,clouds:.6,exp:1.02,rim:'#ffd9a0'},
  {h:18.2,top:'#3b4f9c',low:'#ff9a62',fog:'#dd8a72',sun:'#ff7b3e',light:'#ff9a5c',li:2.6,sky:'#8a86c8',ground:'#7a4a48',hi:1.2,night:.45,stars:.1,clouds:.7,exp:1.06,rim:'#ff9d6a'},
  {h:19.4,top:'#1b2766',low:'#8a5b94',fog:'#4f4683',sun:'#d2708a',light:'#8f97e6',li:1,sky:'#4c5cab',ground:'#2d2748',hi:1.2,night:1,stars:.7,clouds:.45,exp:1.14,rim:'#8a7fd8'},
  {h:24, top:'#0a1236',low:'#26356b',fog:'#1c2a57',sun:'#6f8ed8',light:'#7f9be8',li:1.05,sky:'#33498f',ground:'#1b1d3a',hi:1.15,night:1,stars:1,clouds:.25,exp:1.18,rim:'#4d6bc0'}];
const ca=new C(),cb=new C();const blend=(out,a,b,t)=>out.copy(ca.set(a)).lerp(cb.set(b),t);

export function createLight(scene){
  const sun=new T.DirectionalLight('#fff',3),sky=new T.HemisphereLight('#fff','#333',1.2),fill=[];
  sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);const k=sun.shadow.camera;k.left=k.bottom=-46;k.right=k.top=46;k.near=1;k.far=260;sun.shadow.bias=-.00018;sun.shadow.normalBias=.035;sun.shadow.radius=3;
  scene.add(sun,sun.target,sky);
  for(let i=0;i<4;i++){const p=new T.PointLight('#ffa24d',0,15,1.7);scene.add(p);fill.push(p);}
  const L={sun,sky,fill,exposure:1,hour:8,air:{density:.0045,fall:.03,base:0},tint:null,
    set(hour){
      L.hour=hour=((hour%24)+24)%24;let i=0;while(hours[i+1].h<hour)i++;const a=hours[i],b=hours[i+1],t=(hour-a.h)/(b.h-a.h);
      blend(U.uTop.value,a.top,b.top,t);blend(U.uLow.value,a.low,b.low,t);blend(U.uFog.value,a.fog,b.fog,t);blend(U.uFogSun.value,a.sun,b.sun,t);blend(U.uSunC.value,a.light,b.light,t);blend(U.uRim.value,a.rim,b.rim,t);
      if(L.tint){const q=cb.set(L.tint.color);U.uFog.value.lerp(q,L.tint.k);U.uLow.value.lerp(q,L.tint.k*.7);}
      sun.color.copy(U.uSunC.value);sun.intensity=lerp(a.li,b.li,t);blend(sky.color,a.sky,b.sky,t);blend(sky.groundColor,a.ground,b.ground,t);sky.intensity=lerp(a.hi,b.hi,t)*1.45;
      U.uNight.value=lerp(a.night,b.night,t);U.uStars.value=lerp(a.stars,b.stars,t);U.uClouds.value=lerp(a.clouds,b.clouds,t);L.exposure=lerp(a.exp,b.exp,t);
      // The sun by day, the moon by night. It never stands so low that shadows cover the whole land.
      const day=hour>5&&hour<19,w=day?(hour-5)/14:((hour+5)%24)/10,up=Math.sin(Math.PI*w),east=Math.cos(Math.PI*w);
      U.uSun.value.set(east*.9,Math.max(.2,up*.95),-.42).normalize();
      U.uAir.value.set(L.air.density,L.air.fall,L.air.base,1);
    },
    follow(p,lamps){
      const s=92/2048,x=Math.round(p.x/s)*s,z=Math.round(p.z/s)*s;sun.target.position.set(x,p.y,z);sun.position.copy(U.uSun.value).multiplyScalar(120).add(sun.target.position);sun.target.updateMatrixWorld();
      const n=U.uNight.value;const near=n>.05&&lamps?lamps.map(q=>[q,(q.x-p.x)**2+(q.z-p.z)**2]).sort((a,b)=>a[1]-b[1]):[];
      fill.forEach((f,i)=>{const q=near[i]?.[0];if(q){f.position.set(q.x,q.y,q.z);f.intensity=26*n*(q.k||1)*(.93+.07*Math.sin(U.uTime.value*8+i*2));}else f.intensity=0;});
    }};
  return L;
}

export function createSky(scene){
  const m=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{...U,uStarTurn:{value:0}},vertexShader:`varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}`,
  fragmentShader:`varying vec3 d;uniform vec3 uTop,uLow,uFog,uFogSun,uSun,uSunC;uniform float uTime,uStars,uClouds,uNight,uStarTurn;uniform sampler2D uNoise;
    float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
    void main(){vec3 r=normalize(d);float y=r.y;
      vec3 c=mix(uLow,uTop,pow(smoothstep(-.02,.75,y),.62));c=mix(c,uFog,smoothstep(.12,-.03,y));
      float s=max(dot(r,uSun),0.);
      c+=uFogSun*(pow(s,5.)*.22+pow(s,40.)*.35)*(1.-uNight*.75);
      float disc=smoothstep(.9991,.9995,s);
      // By night the disc is a crescent.
      float bite=smoothstep(.9991,.9995,dot(r,normalize(uSun+vec3(.016,.012,.0))));
      c+=mix(uSunC*7.,vec3(1.25,1.22,1.05)*(1.-bite)*2.2,step(.6,uNight))*disc;
      if(uStars>0.&&y>0.){float q=uStarTurn;vec3 p=vec3(r.x*cos(q)-r.z*sin(q),y,r.x*sin(q)+r.z*cos(q));
        for(int k=0;k<2;k++){float g=k==0?90.:170.;vec3 i=floor(p*g),f=fract(p*g)-.5;float a=h3(i+float(k)*7.);
          if(a>.955){float b=(a-.955)/.045;vec3 o=(vec3(h3(i+3.),h3(i+5.),h3(i+9.))-.5)*.5;float z=length(f-o);
            c+=mix(vec3(.75,.85,1.4),vec3(1.4,1.1,.8),h3(i+1.))*smoothstep(.17,.0,z)*(.35+1.6*b*b*b)*(.75+.25*sin(uTime*(1.+3.*b)+a*90.))*uStars*smoothstep(0.,.25,y);}}
        float band=exp(-pow(dot(p,normalize(vec3(.55,.35,.75)))*3.4,2.));float n=texture2D(uNoise,p.xz*.7+p.y*.3).r*texture2D(uNoise,p.xz*2.1).r;
        c+=vec3(.32,.36,.72)*band*n*1.25*uStars*smoothstep(.02,.4,y);}
      if(y>.015){vec2 q=r.xz/(y+.16);float a=texture2D(uNoise,q*.055+uTime*.0011).r,b=texture2D(uNoise,q*.17-uTime*.0017).r;
        float k=smoothstep(1.02-uClouds*.62,1.35-uClouds*.5,a+b*.42)*smoothstep(.015,.2,y);
        vec3 lit=mix(uLow*1.08+uSunC*.1,uTop*1.5,.25+uNight*.45);c=mix(c,lit+uFogSun*pow(s,8.)*.5,k*.72);}
      gl_FragColor=vec4(c,1.);}`});
  const s=new T.Mesh(new T.SphereGeometry(1,32,24),m);s.frustumCulled=false;s.renderOrder=-10;scene.add(s);return s;
}

// The depth under each point of the sheet is known beforehand, so shallows, foam and shores need no second drawing.
export function createWater(height,{level=0,x=0,z=0,w=200,d=200,cell=2.5,shallow='#5fd3c4',deep='#0d5f86',wave=.12,flow=0,inside=null}){
  const nx=Math.ceil(w/cell),nz=Math.ceil(d/cell),p=[],k=[],ix=[],id=new Map();
  const at=(i,j)=>{const key=i+j*(nx+1);if(id.has(key))return id.get(key);const X=x-w/2+i*w/nx,Z=z-d/2+j*d/nz;p.push(X,level,Z);k.push(level-height(X,Z));id.set(key,k.length-1);return k.length-1;};
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const X=x-w/2+(i+.5)*w/nx,Z=z-d/2+(j+.5)*d/nz;if(inside&&!inside(X,Z))continue;const r=cell*.8;if([[0,0],[-r,-r],[r,-r],[-r,r],[r,r]].every(([a,b])=>height(X+a,Z+b)>level+.35))continue;const a=at(i,j),b=at(i+1,j),c=at(i+1,j+1),e=at(i,j+1);ix.push(a,e,b,b,e,c);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('deep',new T.Float32BufferAttribute(k,1));g.setIndex(ix);
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{...U,uA:{value:new C(shallow)},uB:{value:new C(deep)},uWave:{value:wave},uFlow:{value:flow}},
    vertexShader:`attribute float deep;varying float vD;varying vec3 vAt;uniform float uTime,uWave;void main(){vD=deep;vec3 p=position;float k=clamp(deep*.5,0.,1.);
      p.y+=k*uWave*(sin(uTime*1.3+p.x*.35+p.z*.2)+.6*sin(uTime*1.9-p.x*.2+p.z*.5));vAt=(modelMatrix*vec4(p,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vAt,1.);}`,
    fragmentShader:`varying float vD;varying vec3 vAt;uniform float uTime,uNight,uFlow;uniform vec3 uA,uB,uTop,uLow,uSunC;uniform sampler2D uNoise;${airCode}
      void main(){vec2 f=vec2(uFlow*uTime*.25,0.);vec2 a=texture2D(uNoise,(vAt.xz+f)*.045+uTime*.012).rg,b=texture2D(uNoise,(vAt.xz*vec2(1.,1.7)+f)*.19-uTime*.02).rb,e=texture2D(uNoise,(vAt.zx*vec2(1.6,1.)-f)*.5+uTime*.03).rb;
        float calm=.34/(1.+distance(vAt,cameraPosition)*.022);vec3 n=normalize(vec3((a.x*.3+b.x+e.x*.8-1.05)*calm,1.,(a.y*.15+b.y+e.y*.8-.98)*calm)),v=normalize(cameraPosition-vAt);
        float fr=.03+.97*pow(1.-max(dot(n,v),0.),4.5);vec3 lit=(uTop*.55+uLow*.35+uSunC*.4)*(1.-uNight*.35);
        vec3 c=mix(uA,uB,1.-exp(-max(vD,0.)*.55))*lit;vec3 r=reflect(-v,n);
        c=mix(c,mix(uLow,uTop,smoothstep(0.,.7,r.y)),fr*.6);
        c+=uSunC*pow(max(dot(r,uSun),0.),220.)*3.*(1.-uNight*.6);
        float edge=vD-(a.x-.5)*.5-sin(uTime*1.1+a.y*9.)*.07;float foam=smoothstep(.34,.1,edge)*step(.0,vD+.4);
        c=mix(c,vec3(1.)*lit*1.25+.05,clamp(foam,0.,.85));
        float al=mix(.62,.97,1.-exp(-max(vD,0.)*1.4));al=max(al,foam);al=max(al,fr);
        gl_FragColor=vec4(inAir(c,vAt),al*smoothstep(-.12,.05,vD));}`});
  const s=new T.Mesh(g,m);s.renderOrder=3;s.level=level;return s;
}

const screen='varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
export function createPost(renderer){
  const half={type:T.HalfFloatType,minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:false},main=new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,samples:4}),down=[],up=[];
  for(let i=0;i<5;i++){down.push(new T.WebGLRenderTarget(4,4,half));if(i<4)up.push(new T.WebGLRenderTarget(4,4,half));}
  const cam=new T.OrthographicCamera(-1,1,1,-1,0,1),quad=new T.Mesh(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3)).setAttribute('uv',new T.Float32BufferAttribute([0,0,2,0,0,2],2)));quad.frustumCulled=false;const sc=new T.Scene();sc.add(quad);
  const sh=(uniforms,f)=>new T.ShaderMaterial({uniforms,vertexShader:screen,fragmentShader:'varying vec2 v;'+f,depthTest:false,depthWrite:false});
  const shrink=sh({t:{value:null},px:{value:new T.Vector2()},cut:{value:0}},`uniform sampler2D t;uniform vec2 px;uniform float cut;void main(){vec3 c=texture2D(t,v).rgb*4.;c+=texture2D(t,v+px).rgb+texture2D(t,v-px).rgb+texture2D(t,v+vec2(px.x,-px.y)).rgb+texture2D(t,v+vec2(-px.x,px.y)).rgb;c/=8.;
      if(cut>0.){c=min(c,vec3(12.));float l=max(c.r,max(c.g,c.b));c*=smoothstep(cut,cut+.9,l);}gl_FragColor=vec4(c,1.);}`);
  const grow=sh({t:{value:null},o:{value:null},px:{value:new T.Vector2()}},`uniform sampler2D t,o;uniform vec2 px;void main(){vec3 c=vec3(0.);c+=texture2D(t,v+vec2(px.x*2.,0.)).rgb+texture2D(t,v-vec2(px.x*2.,0.)).rgb+texture2D(t,v+vec2(0.,px.y*2.)).rgb+texture2D(t,v-vec2(0.,px.y*2.)).rgb;
      c+=2.*(texture2D(t,v+px).rgb+texture2D(t,v-px).rgb+texture2D(t,v+vec2(px.x,-px.y)).rgb+texture2D(t,v+vec2(-px.x,px.y)).rgb);gl_FragColor=vec4(c/12.*.95+texture2D(o,v).rgb,1.);}`);
  const last=sh({t:{value:null},b:{value:null},ray:{value:new T.Vector3()},exp:{value:1},uTime:U.uTime,uNight:U.uNight,dim:{value:0},uSunC:U.uSunC,flash:{value:0}},`uniform sampler2D t,b;uniform vec3 ray,uSunC;uniform float exp,uTime,uNight,dim,flash;
    vec3 film(vec3 x){vec3 a=x*.62;a=clamp((a*(2.51*a+.03))/(a*(2.43*a+.59)+.14),0.,1.);vec3 b=x*(1.+x/14.)/(1.+x);return mix(a,b,.62)*1.12;}
    void main(){vec3 c=texture2D(t,v).rgb,g=texture2D(b,v).rgb;c+=g*.075;
      if(ray.z>0.){vec2 s=(ray.xy-v)/14.,p=v;vec3 a=vec3(0.);float w=1.;for(int i=0;i<14;i++){p+=s*.9;a+=texture2D(b,p).rgb*w;w*=.9;}c+=a*.0065*ray.z*uSunC;}
      c*=exp;c=film(c);
      // Shadows lean blue, light leans amber.
      float l=dot(c,vec3(.3,.6,.1));c=mix(vec3(l),c,1.12);c+=vec3(-.012,-.002,.022)*(1.-l)*(1.-l)+vec3(.018,.006,-.018)*l;
      vec2 q=v-.5;c*=1.-dot(q,q)*.62;c*=1.-dim;c=mix(c,vec3(1.,.96,.88),flash);
      c=pow(clamp(c,0.,1.),vec3(1./2.2));c+=(fract(sin(dot(v+fract(uTime),vec2(12.9898,78.233)))*43758.5453)-.5)*.016;gl_FragColor=vec4(c,1.);}`);
  const pass=(m,to)=>{quad.material=m;renderer.setRenderTarget(to);renderer.render(sc,cam);};const sp=new V3();
  return{main,last,size(w,h){main.setSize(w,h);let a=w,b=h;for(let i=0;i<5;i++){a=Math.max(2,a>>1);b=Math.max(2,b>>1);down[i].setSize(a,b);if(i<4)up[i].setSize(a,b);}},
    draw(scene,camera,exposure){
      renderer.setRenderTarget(main);renderer.clear();renderer.render(scene,camera);
      let from=main;for(let i=0;i<5;i++){shrink.uniforms.t.value=from.texture;shrink.uniforms.px.value.set(1/from.width,1/from.height);shrink.uniforms.cut.value=i===0?1.05:0;pass(shrink,down[i]);from=down[i];}
      for(let i=3;i>=0;i--){grow.uniforms.t.value=from.texture;grow.uniforms.o.value=down[i].texture;grow.uniforms.px.value.set(.5/from.width,.5/from.height);pass(grow,up[i]);from=up[i];}
      const u=last.uniforms;u.t.value=main.texture;u.b.value=up[0].texture;u.exp.value=exposure;
      sp.copy(U.uSun.value).multiplyScalar(500).add(camera.position).project(camera);const seen=sp.z<1&&Math.abs(sp.x)<1.5&&Math.abs(sp.y)<1.5;
      u.ray.value.set(sp.x*.5+.5,sp.y*.5+.5,seen?(1-U.uNight.value*.8)*smooth(1.5,.7,Math.max(Math.abs(sp.x),Math.abs(sp.y))):0);
      pass(last,null);
    }};
}

// Small floating things: dust, snow, sparks, petals, sand in the wind.
export function createMotes(scene,max=900){
  const g=new T.BufferGeometry(),pos=new Float32Array(max*3),col=new Float32Array(max*4),size=new Float32Array(max),list=[];let next=0;
  for(let i=0;i<max;i++)list.push({life:0});
  g.setAttribute('position',new T.BufferAttribute(pos,3).setUsage(T.DynamicDrawUsage));g.setAttribute('tone',new T.BufferAttribute(col,4).setUsage(T.DynamicDrawUsage));g.setAttribute('size',new T.BufferAttribute(size,1).setUsage(T.DynamicDrawUsage));
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{...U,uPx:{value:900}},vertexShader:`attribute vec4 tone;attribute float size;varying vec4 c;varying vec3 vAt;uniform float uPx;void main(){c=tone;vAt=position;vec4 p=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(90.,size*uPx/-p.z);}`,
    fragmentShader:`varying vec4 c;varying vec3 vAt;${airCode}void main(){float r=length(gl_PointCoord-.5);float a=smoothstep(.5,.08,r)*c.a;if(a<.01)discard;gl_FragColor=vec4(inAir(c.rgb,vAt),a);}`});
  const pts=new T.Points(g,m);pts.frustumCulled=false;pts.renderOrder=5;scene.add(pts);
  const q=new C();
  return{pts,add(x,y,z,o={}){const p=list[next];next=(next+1)%max;q.set(o.color||'#fff');const k=o.shine||1;Object.assign(p,{x,y,z,vx:o.vx||0,vy:o.vy||0,vz:o.vz||0,life:o.life||1,full:o.life||1,size:o.size||.1,grow:o.grow||0,fall:o.fall||0,drag:o.drag||0,r:q.r*k,g:q.g*k,b:q.b*k,a:o.alpha??1,wob:o.wob||0});},
    burst(x,y,z,n,o={}){for(let i=0;i<n;i++){const a=Math.random()*6.28,s=(o.speed||1)*(.4+Math.random()*.8);this.add(x+Math.cos(a)*(o.spread||.1),y,z+Math.sin(a)*(o.spread||.1),{...o,vx:Math.cos(a)*s,vz:Math.sin(a)*s,vy:(o.up||.6)*(.4+Math.random()),life:(o.life||.7)*(.6+Math.random()*.7),size:(o.size||.2)*(.6+Math.random()*.8)});}},
    tick(dt){for(let i=0;i<max;i++){const p=list[i];if(p.life<=0){size[i]=0;continue;}p.life-=dt;const d=Math.exp(-p.drag*dt);p.vx*=d;p.vz*=d;p.vy=p.vy*d-p.fall*dt;p.x+=(p.vx+(p.wob?Math.sin(U.uTime.value*1.3+i)*p.wob:0))*dt;p.y+=p.vy*dt;p.z+=(p.vz+(p.wob?Math.cos(U.uTime.value*1.1+i*2)*p.wob:0))*dt;p.size+=p.grow*dt;const t=p.life/p.full;
      pos[i*3]=p.x;pos[i*3+1]=p.y;pos[i*3+2]=p.z;col[i*4]=p.r;col[i*4+1]=p.g;col[i*4+2]=p.b;col[i*4+3]=p.a*Math.min(1,t*3)*Math.min(1,(1-t)*8+.15);size[i]=Math.max(0,p.size);}
      g.attributes.position.needsUpdate=g.attributes.tone.needsUpdate=g.attributes.size.needsUpdate=true;}};
}
