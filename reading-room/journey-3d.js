// Draws the world with WebGL2: calm flat colours, soft shadows, water, sky and haze. The rooms come lit from Blender, see tools/journey-rooms.py.
// journey-models.js builds the shapes in a worker. East is right, and north is away from the viewer.
import {W,H,BANK,useGround,roomWalk,river,lakes,coast,roads,walls,ridges,sunHeight,line} from './journey-world.js';
import {paved,height,useLand,ROOF} from './journey-models.js';
export {part,height} from './journey-models.js';

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t),rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
const unit=v=>{const l=Math.hypot(v[0],v[1],v[2])||1;return [v[0]/l,v[1]/l,v[2]/l];};

/* Matrices, column by column */
const mul=(a,b)=>{const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o;};
const lookAt=(e,t)=>{
  const z=unit([e[0]-t[0],e[1]-t[1],e[2]-t[2]]),x=unit([z[2],0,-z[0]]),y=[z[1]*x[2]-z[2]*x[1],z[2]*x[0]-z[0]*x[2],z[0]*x[1]-z[1]*x[0]],d=a=>-(a[0]*e[0]+a[1]*e[1]+a[2]*e[2]);
  return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,d(x),d(y),d(z),1]);
};
// lift moves the picture up the screen, to leave room for controls below.
const perspective=(fov,aspect,n,f,lift=0)=>{const t=1/Math.tan(fov/2);return new Float32Array([t/aspect,0,0,0,0,t,0,0,0,-lift,(f+n)/(n-f),-1,0,0,2*f*n/(n-f),0]);};
const SAME=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
const invert=m=>{ // only for a camera matrix, so it always has an inverse
  const a=[...m],o=[...SAME];for(let i=0;i<4;i++){let p=i;for(let k=i+1;k<4;k++)if(Math.abs(a[i*4+k])>Math.abs(a[i*4+p]))p=k;
    for(let c=0;c<4;c++){[a[c*4+i],a[c*4+p]]=[a[c*4+p],a[c*4+i]];[o[c*4+i],o[c*4+p]]=[o[c*4+p],o[c*4+i]];}
    const d=a[i*4+i];for(let c=0;c<4;c++){a[c*4+i]/=d;o[c*4+i]/=d;}
    for(let k=0;k<4;k++)if(k!==i){const f=a[i*4+k];for(let c=0;c<4;c++){a[c*4+k]-=f*a[c*4+i];o[c*4+k]-=f*o[c*4+i];}}}
  return new Float32Array(o);
};
// The six sides of what a camera sees, and whether a box touches it.
const sides=m=>[0,1,2].flatMap(r=>[1,-1].map(s=>[0,1,2,3].map(c=>m[c*4+3]+s*m[c*4+r])));
const seen=(planes,{lo,hi})=>planes.every(([a,b,c,d])=>a*(a>0?hi[0]:lo[0])+b*(b>0?hi[1]:lo[1])+c*(c>0?hi[2]:lo[2])+d>0);

/* Light through the day */
const skies=[ // sun height, zenith, horizon, sunlight, skylight, earthlight. The last three are amounts of light, not screen colours.
  [-19,'#1f2c55','#41507e',[.24,.29,.44],[.22,.27,.44],[.13,.14,.21]],[-12,'#2f3f70','#736f98',[.18,.22,.36],[.26,.29,.44],[.15,.15,.21]],[-4,'#5f7bab','#edb392',[.30,.22,.22],[.44,.42,.52],[.27,.23,.23]],
  [3,'#86aecf','#fbd6ae',[.98,.64,.40],[.45,.44,.52],[.35,.29,.25]],[14,'#8cbcdc','#f8e8cf',[1.18,.94,.68],[.43,.46,.54],[.39,.33,.27]],[40,'#86bde0','#e9f0e8',[1.14,1.02,.84],[.43,.49,.60],[.41,.36,.29]],[75,'#80bbe0','#e7f0ea',[1.12,1.02,.86],[.45,.51,.61],[.42,.37,.30]]
].map(([h,a,b,...c])=>[h,rgb(a),rgb(b),...c]);
function light(hour){
  const h=sunHeight(hour);let i=skies.findIndex(s=>s[0]>h);i=i<0?skies.length-1:Math.max(1,i);
  const a=skies[i-1],b=skies[i],t=clamp((h-a[0])/(b[0]-a[0]),0,1),c=[1,2,3,4,5].map(k=>mix(a[k],b[k],t));
  // The sun crosses a little to the south, so shadows fall north, away from the viewer.
  const az=clamp((hour-12)/6,-1,1)*Math.PI/2,e=h*Math.PI/180,sun=[-Math.sin(az)*Math.cos(e),Math.sin(e),Math.cos(az)*Math.cos(e)];
  const moon=unit([.35,.8,.45]),up=h>-3?sun:moon,lamp=unit([up[0],Math.max(up[1],.13),up[2]]);
  return {h,sun,lamp,top:c[0],low:c[1],beam:c[2].map(x=>x*(h>-3?smooth(-3,6,h):smooth(-3,-9,h))),sky:c[3],earth:c[4],night:smooth(5,-8,h)};
}

// Inside, the daylight comes from the picture of the room. The traveller gets a soft light from the open front.
function indoors(hour){const {h,night}=light(hour),dim=k=>k.map(x=>x*(1-.62*night)),sun=unit([.42,1,.5]);return {h,night,sun,lamp:sun,top:[.55,.5,.45],low:mix([.80,.70,.56],[.10,.12,.22],night),beam:dim([.62,.55,.45]),sky:dim([.62,.60,.60]),earth:dim([.52,.45,.38])};}

const HEAD=`#version 300 es
precision highp float;precision highp int;precision highp sampler2DShadow;
`;
const SHAPE=HEAD+`
layout(location=0) in vec3 aPos;layout(location=1) in vec4 aNormal;layout(location=2) in vec4 aColor;layout(location=3) in vec4 aAt;layout(location=4) in vec4 aLook;layout(location=5) in float aAlong;
uniform mat4 uView,uPart;uniform float uTime,uSway;uniform vec4 uFeet;uniform vec3 uEye;
out vec3 vPos,vNormal,vLocal,vFlat;out vec4 vColor;out float vFar,vAlong,vFade;flat out int vMat;
void main(){
  float c=cos(aAt.w),s=sin(aAt.w),k=aLook.x;mat3 turn=mat3(c,0.,-s,0.,1.,0.,s,0.,c);
  vec3 p=(uPart*vec4(aPos,1.)).xyz,m=mat3(uPart)*(aNormal.xyz/127.);
  float gust=.6+.4*sin(uTime*.35+aAt.x*.002);
  p.xz+=uSway*gust*p.y*p.y*.0011*vec2(sin(uTime*1.5+aAt.x*.013+aAt.z*.007),cos(uTime*1.1+aAt.z*.011));
  vPos=turn*p*k+aAt.xyz;
  // A tree that stands between the viewer and the traveller turns thin, the whole of it at once.
  vFade=1.;if(uSway>.5&&uSway<2.){vec3 d=uFeet.xyz+vec3(0.,30.,0.)-uEye,q=aAt.xyz+vec3(0.,88.*k,0.)-uEye;float l=length(d),t=dot(q,d)/l;if(t<l-6.)vFade=mix(.2,1.,smoothstep(34.,74.,length(q-d/l*t)/k));}
  // Grass and flowers lean away from whoever walks through them.
  if(uSway>2.){vec2 d=aAt.xz-uFeet.xz;float l=length(d),near=(1.-smoothstep(12.,42.,l))*(1.-smoothstep(4.,26.,abs(aAt.y-uFeet.y)));vPos.xz+=d/max(l,1.)*near*aPos.y*k*.95;vPos.y-=near*aPos.y*k*.55;}
  vLocal=aPos;vAlong=aAlong/16.;vFlat=aNormal.xyz/127.;vNormal=turn*(uSway>2.?mix(m,vec3(0,1,0),.75):m);vMat=int(aNormal.w+.5);
  vColor=vec4(pow(aColor.rgb*aLook.yzw,vec3(2.2)),aColor.a);if(vMat==11||vMat==12)vColor.rgb=aColor.rgb;
  gl_Position=uView*vec4(vPos,1.);vFar=gl_Position.w;
}`;
// The air between the viewer and the sky. Land far away fades into the same colours.
const AIR=`
uniform vec3 uTop,uLow,uSunAt;uniform float uHigh,uNight;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
vec3 air(vec3 d){
  float up=max(d.y,0.),side=dot(normalize(d.xz+vec2(1e-4)),normalize(uSunAt.xz+vec2(1e-4)));
  vec3 c=mix(uLow,uTop,1.-exp(-up*3.4));
  // Redness after sunset and before sunrise, then the whiteness that outlasts it.
  float red=smoothstep(-12.,-6.,uHigh)*smoothstep(13.,-1.,uHigh),white=smoothstep(-18.2,-15.5,uHigh)*smoothstep(-2.,-9.,uHigh);
  c=mix(c,vec3(.97,.42,.19),red*exp(-up*6.)*pow(max(side,0.),1.6)*.9);
  c=mix(c,vec3(.86,.89,.95),white*exp(-up*11.)*smoothstep(-.1,.55,side)*.82);
  float s=max(dot(d,uSunAt),0.);
  return c+vec3(1.,.80,.50)*(pow(s,7.)*.16+pow(s,60.)*.22)*smoothstep(-6.,4.,uHigh);
}`;
const SHADE=`float shade(vec3 n){
  // The offsets follow the size of one shadow pixel, so the thin rod of the sundial keeps its shadow.
  float o=1./float(textureSize(uShadow,0).x),px=2.*o/length(vec3(uLight[0][0],uLight[1][0],uLight[2][0]));
  vec4 s=uLight*vec4(vPos+n*px*2.6,1.);vec3 p=s.xyz*.5+.5;if(p.x<.01||p.y<.01||p.x>.99||p.y>.99||p.z>1.)return 1.;
  p.z-=px*.0011;float t=0.;
  for(int i=-1;i<2;i++)for(int j=-1;j<2;j++)t+=texture(uShadow,vec3(p.xy+vec2(i,j)*o*1.35,p.z));
  return mix(t/9.,1.,smoothstep(.40,.49,max(abs(p.x-.5),abs(p.y-.5))));
}
`;
// A room already holds its light in its picture. Only the shadow of the traveller, the lamps and the night are added.
const ROOM=HEAD+'layout(location=0) in vec3 aPos;layout(location=1) in vec2 aUv;uniform mat4 uView;out vec3 vPos;out vec2 vUv;void main(){vPos=aPos/16.;vUv=aUv;gl_Position=uView*vec4(vPos,1.);}';
const LIT=HEAD+`in vec3 vPos;in vec2 vUv;out vec4 frag;uniform sampler2D uPlan;uniform sampler2DShadow uShadow;uniform mat4 uLight;uniform float uNight;uniform vec4 uLamp,uGlow[12];uniform int uGlows;
${SHADE}
void main(){
  vec3 c=texture(uPlan,vUv).rgb;c*=mix(vec3(.60,.56,.64),vec3(1.),shade(vec3(0.,1.,0.)));
  vec3 lamp=vec3(1.,.70,.38)*.75*pow(max(0.,1.-length(vPos-uLamp.xyz)/230.),2.);
  for(int i=0;i<uGlows;i++){float k=max(0.,1.-length(vPos-uGlow[i].xyz)/250.);lamp+=vec3(1.,.66,.33)*uGlow[i].w*k*k*1.15;}
  frag=vec4(mix(c,c*(vec3(.24,.28,.44)+lamp/(1.+.35*lamp)),uNight),1.);
}`;
const PAINT=HEAD+AIR+`
in vec3 vPos,vNormal,vLocal,vFlat;in vec4 vColor;in float vFar,vAlong,vFade;flat in int vMat;out vec4 frag;
uniform sampler2D uPlan;uniform sampler2DShadow uShadow;uniform mat4 uLight;
uniform vec3 uSun,uBeam,uSky,uEarth,uEye;uniform vec4 uLamp,uGlow[12];uniform int uGlows;uniform float uTime,uHaze;
${SHADE}// Courses of stone: x is nought on a joint, y differs from block to block.
vec2 course(vec2 p,vec2 size,float w){vec2 q=p/size;float row=floor(q.y);q.x+=.5*mod(row,2.);vec2 f=fract(q),d=min(f,1.-f)*size;return vec2(smoothstep(.1,.8+w,min(d.x,d.y)),hash(vec2(floor(q.x),row)));}
float star(vec2 p){p=abs(p);return min(max(p.x,p.y),(p.x+p.y)*.7071);}
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
void main(){
  vec3 n=normalize(vNormal),v=normalize(uEye-vPos),c=vColor.rgb,glow=vec3(0.);float ao=vColor.a,gloss=0.,wrap=.15;
  // Patterns fade out before they grow finer than a pixel, so nothing flickers while the view moves.
  vec2 uv=abs(vFlat.y)>.8&&vMat!=4?vLocal.xz:vec2(vAlong,vLocal.y);float w=max(fwidth(uv.x),fwidth(uv.y)),near=1.-smoothstep(.7,2.4,w);
  if(vMat==1){vec2 b=course(uv,vec2(30.,14.),w);c*=mix(1.,(.93+.07*b.x)*(.97+.06*b.y),near)*mix(.88,1.,smoothstep(-2.,40.,vLocal.y));}
  else if(vMat==2)c*=mix(.88,1.,smoothstep(-2.,40.,vLocal.y));
  else if(vMat==3){float e=w/13.+.02,s=star(abs(fract(uv/13.)-.5));c=mix(c,vec3(.86,.80,.66),mix(.12,.62*(1.-smoothstep(.24-e,.24+e,s)),near));}
  else if(vMat==4)gloss=.35;
  else if(vMat==5)gloss=.5;
  else if(vMat==6)c*=.95+.09*noise(vec2(uv.x*.25,uv.y*.04));
  else if(vMat==7)wrap=.55;
  else if(vMat==8)wrap=.3;
  else if(vMat==9){
    // A wooden screen, with a lamp behind it at night.
    float e=w/9.+.03,hole=1.-smoothstep(.28-e,.28+e,star(abs(fract(uv/9.)-.5)));c*=mix(.86,1.18-.5*hole,near);
    float home=step(.28,hash(floor(vPos.xz/90.)+floor(vPos.y/60.)));glow=vec3(1.1,.62,.24)*uNight*home*mix(.6,.35+.7*hole,near);
  }
  else if(vMat==10){glow=c*.8;c*=.2;}
  else if(vMat==11){
    vec3 plan=texture(uPlan,vPos.xz/vec2(${W}.,${H}.)).rgb;float a=noise(vPos.xz*.0034),b=noise(vPos.xz*.013+7.),lush=vColor.r;
    vec3 grass=mix(lin(vec3(.62,.73,.47)),lin(vec3(.75,.81,.54)),smoothstep(.15,.85,a*.65+b*.35)),sand=mix(lin(vec3(.91,.80,.62)),lin(vec3(.96,.88,.72)),a*.6+b*.4);
    c=mix(sand,grass,smoothstep(.26,.62,lush+(b-.5)*.2));
    c=mix(c,lin(vec3(.80,.70,.57)),smoothstep(.93,.74,n.y)*.55);
    // Paths of light earth, and paved forecourts with a coloured edge.
    float p=plan.r+(b-.5)*.04;c=mix(c,c*.86,smoothstep(.12,.24,p));c=mix(c,lin(vec3(.95,.87,.71)),smoothstep(.24,.34,p));
    float court=smoothstep(.72,.80,plan.r);vec2 g=vPos.xz/64.,f=min(fract(g),1.-fract(g))*64.;
    vec3 slab=lin(vec3(.95,.89,.78))*(.97+.05*hash(floor(g)));slab*=mix(.96,.84+.16*smoothstep(.4,1.1+w,min(f.x,f.y)),near);
    c=mix(c,lin(vec3(.80,.61,.48)),smoothstep(.46,.54,plan.r)*(1.-court));c=mix(c,slab,court);
    c=mix(c,lin(vec3(.84,.76,.60)),smoothstep(3.,-8.,vPos.y)*.8);ao*=1.-.42*plan.b;
  }
  float shadow=shade(n);
  // Clouds drift by and leave a light shade on the land.
  vec3 beam=uBeam*mix(.84,1.,smoothstep(.30,.62,noise(vPos.xz*.0012+uTime*vec2(.010,.006))));
  if(vMat==12){
    float pool=vColor.r,deep=pool>.5?.5:texture(uPlan,vPos.xz/vec2(${W}.,${H}.)).g,t=uTime;vec2 p=vPos.xz;
    float a=noise(p*.018+vec2(t*.10,-t*.13)),b=noise(p*.045+vec2(-t*.2,t*.16));
    n=normalize(vec3((a-.5)*.10+(b-.5)*.07,1.,(noise(p*.018+vec2(9.+t*.1,t*.12))-.5)*.10));
    vec3 body=mix(lin(vec3(.67,.87,.82)),lin(vec3(.33,.64,.70)),smoothstep(.05,.95,deep+(a-.5)*.16));
    c=body*(beam*(.42+.5*shadow)+uSky*1.05);
    float f=pow(1.-max(dot(n,v),0.),4.);vec3 r=reflect(-v,n);r.y=abs(r.y);c=mix(c,lin(air(r)),.05+.45*f);
    c+=beam*shadow*pow(max(dot(r,uSun),0.),90.)*.35;
    // Slow pale lines that run in to the shore.
    if(pool<.5){float line=smoothstep(.20,.03,deep)*(.45+.55*smoothstep(.1,.9,sin(deep*46.-t*.8+b*3.)));c=mix(c,(beam*(.45+.5*shadow)+uSky)*.86,line*.75);}
  }else{
    float d=dot(n,uSun),lit=max((d+wrap)/(1.+wrap),0.)*shadow;
    vec3 around=mix(uEarth,uSky,n.y*.5+.5)*mix(.55,1.,ao);
    vec3 lamp=vec3(1.,.62,.26)*uLamp.w*pow(max(0.,1.-length(vPos-uLamp.xyz)/300.),2.)*(.5+.5*max(dot(n,normalize(uLamp.xyz-vPos)),0.));
    for(int i=0;i<uGlows;i++){float k=max(0.,1.-length(vPos-uGlow[i].xyz)/230.);lamp+=vec3(1.,.55,.20)*uNight*.55*uGlow[i].w*k*k;}lamp=lamp/(1.+.35*lamp);
    c=c*(beam*lit*mix(.75,1.,ao)+around+lamp)+glow;
    if(gloss>0.){vec3 h=normalize(uSun+v);c+=beam*shadow*pow(max(dot(n,h),0.),28.)*gloss*.35+lin(uLow)*pow(1.-max(dot(n,v),0.),3.)*gloss*.22;}
  }
  // A soft curve to the screen, then haze in the colour of the sky behind.
  c=pow(1.-exp(-c*1.6),vec3(1./2.2));c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.08);
  float far=1.-exp(-pow(max(vFar-uHaze,0.)*.00042,1.4));
  c=mix(c,air(vec3(-v.x,max(-v.y,0.)*.6+.015,-v.z)),min(far,.94));
  frag=vec4(c,vFade);
}`;
// The part of the traveller that is behind something shows as one flat shape, so nothing in the city has to vanish.
const BEHIND=HEAD+'uniform vec3 uInk;out vec4 frag;void main(){frag=vec4(uInk,.5);}';
const SKY=HEAD+AIR+`
in vec2 vAt;out vec4 frag;uniform mat4 uBack;uniform vec3 uEye,uBeam;uniform float uTime,uCloud;
void main(){
  vec4 q=uBack*vec4(vAt,1.,1.);vec3 d=normalize(q.xyz/q.w-uEye);float up=max(d.y,0.);vec3 c=air(vec3(d.x,max(d.y,.015),d.z));
  // The false dawn stands upright like a column and fades again before the true one spreads.
  float early=smoothstep(-26.,-24.,uHigh)*smoothstep(-18.6,-20.6,uHigh)*step(0.,uSunAt.x);
  c=mix(c,vec3(.72,.78,.92),early*smoothstep(.11,.0,abs(atan(d.z,d.x)-atan(uSunAt.z,uSunAt.x)))*exp(-up*2.4)*.7);
  vec2 g=vec2(atan(d.z,d.x)*34.,d.y*46.),i=floor(g);float h=hash(i+.5);
  if(h>.90)c+=vec3(1.,.95,.8)*uNight*(h-.86)*9.*smoothstep(.13,.0,length(fract(g)-.5-.3*vec2(hash(i+3.)-.5,hash(i+9.)-.5)))*(.65+.35*sin(uTime*2.+h*90.))*smoothstep(.02,.2,up);
  vec3 moon=normalize(vec3(.35,.42,-.62));float m=dot(d,moon),k=smoothstep(.9990,.9993,m)*(1.-smoothstep(.9990,.9993,dot(d,normalize(moon+vec3(.016,.012,0.)))));c+=(vec3(1.,.96,.84)*k+vec3(.5,.6,.9)*pow(max(m,0.),300.)*.22)*uNight;
  float s=dot(d,uSunAt);c=mix(c,vec3(1.,.95,.82),smoothstep(.99905,.99945,s)*step(-2.,uHigh));
  if(uCloud>0.&&up>.01){
    vec2 p=d.xz/(up+.16)*1.25+vec2(uTime*.006,0.);float a=noise(p)*.5+noise(p*2.1+3.)*.27+noise(p*4.3+9.)*.15+noise(p*8.9+1.)*.08,b=noise(p+uSunAt.xz*.18)*.5+noise(p*2.1+3.+uSunAt.xz*.3)*.27;
    float body=smoothstep(.50,.78,a)*smoothstep(.01,.16,up)*uCloud,thick=smoothstep(.36,.62,b);
    vec3 lit=mix(vec3(1.,.985,.95),uLow*1.08+.05,smoothstep(16.,0.,uHigh)),dim=mix(uLow,uTop,.45)*.93+.04;
    c=mix(c,mix(lit,dim,thick*.75)*mix(1.,.30,uNight)+pow(max(s,0.),12.)*.18*(1.-uNight),body*.88);
  }
  frag=vec4(c+(hash(gl_FragCoord.xy)-.5)/255.,1.);
}`;
// A soft halo round every lamp and paper.
const HALO=HEAD+`uniform mat4 uView;uniform vec4 uGlow[12];uniform vec2 uSize;out vec2 vAt;out float vStrong;
void main(){vec4 g=uGlow[gl_InstanceID];vAt=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vec4 p=uView*vec4(g.xyz,1.);p.xy+=vAt*uSize*(26.+30.*min(g.w,1.6));p.z-=.02*p.w;vStrong=min(g.w,1.6);gl_Position=p;}`;
const SHINE=HEAD+`in vec2 vAt;in float vStrong;out vec4 frag;uniform float uNight;void main(){float d=max(0.,1.-length(vAt));frag=vec4(vec3(1.,.66,.28)*(d*d*.45+pow(d,6.)*.6)*vStrong*(.05+.62*uNight),0.);}`;

// What lies on the ground, drawn once: red for streets and forecourts, green for how deep the water is, blue for the dark at the foot of a wall.
function planOf(k){
  const c=document.createElement('canvas');c.width=W*k;c.height=H*k;const g=c.getContext('2d',{alpha:false});g.fillStyle='#000';g.fillRect(0,0,c.width,c.height);g.scale(k,k);g.lineCap=g.lineJoin='round';g.globalCompositeOperation='lighten';
  for(let i=0;i<6;i++)for(const l of roads)line(g,l,`rgb(${34+i*22},0,0)`,58-i*6);
  for(const [x,y,w,h] of paved)for(let i=0;i<5;i++){g.fillStyle=`rgb(${[60,110,160,255,255][i]},0,0)`;g.beginPath();g.roundRect(x-14+i*4,y-14+i*4,w+28-i*8,h+28-i*8,20-i*3);g.fill();}
  for(let i=0;i<16;i++)line(g,river,`rgb(0,${15+i*11},0)`,(BANK+4)*2*(1-i/16.5));
  for(let i=0;i<30;i++){g.fillStyle=`rgb(0,${12+i*8},0)`;g.beginPath();g.moveTo(W+60,-60);for(let y=-60;y<=H+60;y+=40)g.lineTo(coast(y)-6+i*i*.7+i*5,y);g.lineTo(W+60,H+60);g.fill();for(const [x,y,r] of lakes){const q=(r+16)*(1-i/31);g.beginPath();g.ellipse(x,y,q,q/1.25,0,0,7);g.fill();}}
  // The blur falls outside the shape, and the shape itself is drawn out of sight.
  g.shadowColor='rgb(0,0,255)';g.shadowOffsetX=9000*k;for(const blur of [10,30]){g.shadowBlur=blur*k*2;g.fillStyle='#00f';for(const [x,y,w,h] of walls.filter(b=>!ridges.includes(b)))g.fillRect(x-9000-2,y-2,w+4,h+4);}
  return c;
}

export async function createView(canvas,phone){
  const gl=canvas.getContext('webgl2',{antialias:true,alpha:false,stencil:true,powerPreference:'high-performance'});
  if(!gl)throw Error('WebGL2 is not available');
  // The city is built elsewhere while the shaders compile, so nothing here holds up the page.
  // One worker builds the city, then each room when it is asked for.
  const worker=new Worker(new URL('./journey-models.js',import.meta.url),{type:'module'}),asked=new Map(),ask=message=>new Promise((ok,no)=>{asked.set(message.room,{ok,no});worker.postMessage(message);});
  worker.onmessage=({data:{room,all,error}})=>{const q=asked.get(room);asked.delete(room);error?q.no(Error(error)):q.ok(all);};worker.onerror=e=>{for(const q of asked.values())q.no(Error(e.message||'worker'));asked.clear();};
  const built=ask({phone});
  const shader=(t,src)=>{const s=gl.createShader(t);gl.shaderSource(s,src);gl.compileShader(s);return s;};
  const begin=(v,f)=>{const p=gl.createProgram(),all=[shader(gl.VERTEX_SHADER,v),shader(gl.FRAGMENT_SHADER,f)];for(const s of all)gl.attachShader(p,s);gl.linkProgram(p);return {p,all};};
  const parts=[[SHAPE,PAINT],[SHAPE,BEHIND],[SHAPE,HEAD+'void main(){}'],[HEAD+'out vec2 vAt;void main(){vAt=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(vAt,1.,1.);}',SKY],[HALO,SHINE],[ROOM,LIT]].map(p=>begin(...p));
  const all=await built,ready=gl.getExtension('KHR_parallel_shader_compile');
  while(ready&&parts.some(({p})=>!gl.getProgramParameter(p,ready.COMPLETION_STATUS_KHR)))await new Promise(r=>setTimeout(r,20));
  const [paint,behind,dark,sky,halo,indoor]=parts.map(({p,all})=>{
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(all.map(s=>gl.getShaderInfoLog(s)).join('\n')+gl.getProgramInfoLog(p));
    const u={};for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){const n=gl.getActiveUniform(p,i).name.replace('[0]','');u[n]=gl.getUniformLocation(p,n);}return {p,u};
  });
  useLand(all.land);useGround(all.walk);
  const buffer=data=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);return b;};
  const shape=b=>{const vao=gl.createVertexArray();gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,b);[[3,gl.FLOAT,false,0],[4,gl.BYTE,false,12],[4,gl.UNSIGNED_BYTE,true,16],[1,gl.SHORT,false,20,5]].forEach(([n,t,k,o,at],i)=>{gl.enableVertexAttribArray(at??i);gl.vertexAttribPointer(at??i,n,t,k,24,o);});return vao;};
  const upload=({data,count,chunks})=>{const b=buffer(data);return {vao:shape(b),b,count,chunks};};
  const breathe=()=>new Promise(r=>setTimeout(r)),meshes={};
  const town=upload(all.town);await breathe();const land=upload(all.ground),beyond=upload(all.beyond),water=upload(all.water);
  for(const k in all.meshes)meshes[k]=upload(all.meshes[k]);await breathe();
  // One set of buffers for each square of plants.
  const crowds=Object.entries(all.plants).map(([kind,{data,chunks}])=>{const b=buffer(data);return {kind,tree:['cypress','round','blossom','palm','olive'].includes(kind),count:meshes[kind].count,chunks:chunks.map(c=>{const vao=shape(meshes[kind].b);gl.bindBuffer(gl.ARRAY_BUFFER,b);for(const i of [3,4]){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,c.start*32+(i-3)*16);gl.vertexAttribDivisor(i,1);}return {...c,vao};})};});
  gl.bindVertexArray(null);await breathe();
  const plan=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,plan);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,planOf((phone?2048:3072)/W));gl.generateMipmap(gl.TEXTURE_2D);
  for(const [k,v] of [[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,v);
  const sharp=gl.getExtension('EXT_texture_filter_anisotropic');if(sharp)gl.texParameterf(gl.TEXTURE_2D,sharp.TEXTURE_MAX_ANISOTROPY_EXT,4);
  const size=phone?1024:2048,shadow=gl.createTexture(),deep=gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D,shadow);gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,size,size);
  for(const [k,v] of [[gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE],[gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
  gl.bindFramebuffer(gl.FRAMEBUFFER,deep);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,shadow,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
  // A room is fetched when its door is near, and then kept.
  const rooms=new Map(),fetchRoom=async id=>{
    const [shape,picture]=await Promise.all([ask({room:id}),fetch(new URL(`./journey-rooms/${id}.webp`,import.meta.url)).then(async r=>{if(!r.ok)throw Error(id);return createImageBitmap(await r.blob());})]);
    const room={...shape,...roomWalk(shape)},vao=gl.createVertexArray(),index=gl.createBuffer(),tex=gl.createTexture();
    gl.bindVertexArray(vao);buffer(room.corners);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.SHORT,false,10,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,2,gl.UNSIGNED_SHORT,true,10,6);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,index);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,room.index,gl.STATIC_DRAW);gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,picture);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,2);if(sharp)gl.texParameterf(gl.TEXTURE_2D,sharp.TEXTURE_MAX_ANISOTROPY_EXT,8);picture.close();
    return {...room,vao,tex};
  };
  let view=SAME,back=SAME,eye=[0,0,0],cw=1,ch=1,quality=1,slow=0,since=0,count=0,before=0,settled=false;

  return {
    outlines:all.outlines,tops:all.tops,
    room(id){if(!rooms.has(id))rooms.set(id,fetchRoom(id).catch(e=>{rooms.delete(id);throw e;}));return rooms.get(id);},
    // How high the city stands about a point.
    roof(x,z){const n=Math.ceil(W/ROOF),i=Math.floor(x/ROOF),j=Math.floor(z/ROOF);let top=0;for(let b=-2;b<3;b++)for(let a=-2;a<3;a++)if(i+a>=0&&i+a<n)top=Math.max(top,all.roof[(j+b)*n+i+a]||0);return top;},
    // Fewer pixels when a device cannot keep up for three seconds on end. A pause, as when the page was hidden, does not count.
    // On battery a browser may hold every page to fewer pictures. Then fewer pixels change nothing, and the sharp ones come back.
    pace(dt){
      if(dt>.1||settled){slow=since=count=0;return;}since+=dt;count++;slow+=dt>.028?dt:0;if(since<3)return;
      const mean=since/count;if(before){if(mean>before*.88){quality+=.2;settled=true;this.resize();}before=0;}else if(slow>since*.7&&quality>.6){before=mean;quality-=.2;this.resize();}
      slow=since=count=0;
    },
    resize(){const d=Math.min(phone?1.5:1.6,devicePixelRatio||1)*quality;cw=innerWidth;ch=innerHeight;canvas.width=Math.round(cw*d);canvas.height=Math.round(ch*d);},
    project(x,y,z){const q=[0,1,3].map(r=>view[r]*x+view[4+r]*y+view[8+r]*z+view[12+r]);return q[2]>20?{x:(q[0]/q[2]*.5+.5)*cw,y:(.5-q[1]/q[2]*.5)*ch,far:q[2]}:null;},
    // Where a press on the screen meets the ground.
    pick(sx,sy,indoors){
      const v=[sx/cw*2-1,1-sy/ch*2,1,1],q=[0,1,2,3].map(r=>back[r]*v[0]+back[4+r]*v[1]+back[8+r]*v[2]+back[12+r]*v[3]),d=unit([0,1,2].map(i=>q[i]/q[3]-eye[i])),at=t=>[0,1,2].map(i=>eye[i]+d[i]*t);
      if(indoors){const [x,,z]=at(-eye[1]/d[1]);return d[1]<0?[x,z]:null;}
      for(let t=20;t<6500;t+=14){const [x,y,z]=at(t);if(y>height(x,z))continue;let a=t-14,b=t;for(let i=0;i<8;i++){const m=(a+b)/2,[x,y,z]=at(m);y>height(x,z)?a=m:b=m;}const p=at(b);return [clamp(p[0],0,W),clamp(p[2],0,H)];}
      return null;
    },
    // items: {mesh,x,y,z,r,s,tint,part}. cam: {eye,focus,fov}.
    draw({items,cam,hour,time,lamp,glows,clear,room,feet=[0,-900,0]}){
      const l=room?indoors(hour):light(hour);eye=cam.eye;
      view=mul(perspective(cam.fov,cw/ch,cam.near?10:32,12000,cam.lift),lookAt(eye,cam.focus));back=invert(view);
      // The shadows are drawn in steps of whole pixels and quarter degrees, so their edges hold still while the traveller walks.
      const R=cam.near||[700,1000,1400,2000].find(r=>r>cam.dist*.72)||2000,ahead=cam.near?0:R*.3,gaze=unit([cam.focus[0]-eye[0],0,cam.focus[2]-eye[2]]),c=cam.focus.map((x,i)=>x+gaze[i]*ahead),step=cam.near?0:.0044;
      const dir=step?unit(l.lamp.map(x=>Math.round(x/step)*step)):l.lamp,V=lookAt(dir.map(x=>x*1400),[0,0,0]),at=r=>V[r]*c[0]+V[4+r]*c[1]+V[8+r]*c[2],px=2*R/size;
      const from=mul(new Float32Array([1/R,0,0,0,0,1/R,0,0,0,0,-1/2400,0,-Math.round(at(0)/px)*px/R,-Math.round(at(1)/px)*px/R,at(2)/2400,1]),V);
      const byDistance=town.chunks.map(c=>[Math.hypot((c.lo[0]+c.hi[0])/2-eye[0],(c.lo[2]+c.hi[2])/2-eye[2]),c]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
      const one=(u,i)=>{const m=meshes[i.mesh];gl.uniform1f(u.uSway,i.sway||0);gl.uniformMatrix4fv(u.uPart,false,i.part||SAME);gl.vertexAttrib4f(3,i.x,i.y||0,i.z,i.r||0);gl.vertexAttrib4f(4,i.s||1,...(i.tint||[1,1,1]));gl.bindVertexArray(m.vao);gl.drawArrays(gl.TRIANGLES,0,m.count);};
      const bare=u=>{gl.uniformMatrix4fv(u.uPart,false,SAME);gl.uniform1f(u.uSway,0);gl.vertexAttrib4f(3,0,0,0,0);gl.vertexAttrib4f(4,1,1,1,1);};
      const scene=(u,planes,solid)=>{
        gl.uniform4f(u.uFeet,...feet,1);gl.uniform3fv(u.uEye,eye);
        for(const i of items)if(!(solid&&i.ghost)&&!(i.me&&!solid)&&seen(planes,{lo:[i.x-190,(i.y||0)-90,i.z-190],hi:[i.x+190,(i.y||0)+480,i.z+190]}))one(u,i);
        if(room)return;bare(u);gl.bindVertexArray(town.vao);for(const c of byDistance)if(seen(planes,c))gl.drawArrays(gl.TRIANGLES,c.start,c.count);
        for(const k of crowds){
          if(solid&&!k.tree&&k.kind!=='shrub')continue;
          gl.uniform1f(u.uSway,k.tree?.8:k.kind==='stone'||k.kind==='shrub'?0:3);
          for(const c of k.chunks)if(seen(planes,c)){gl.bindVertexArray(c.vao);gl.drawArraysInstanced(gl.TRIANGLES,0,k.count,c.count);}
        }
      };
      const floor=(u,planes,list)=>{if(room)return;bare(u);for(const m of list){gl.bindVertexArray(m.vao);for(const c of m.chunks)if(seen(planes,c))gl.drawArrays(gl.TRIANGLES,c.start,c.count);}};
      gl.enable(gl.CULL_FACE);gl.cullFace(gl.BACK);
      gl.bindFramebuffer(gl.FRAMEBUFFER,deep);gl.viewport(0,0,size,size);gl.clear(gl.DEPTH_BUFFER_BIT);gl.useProgram(dark.p);gl.uniformMatrix4fv(dark.u.uView,false,from);gl.uniform1f(dark.u.uTime,time);scene(dark.u,sides(from),true);floor(dark.u,sides(from),[land]);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,canvas.width,canvas.height);if(room)gl.clearColor(...l.low,1);gl.clear((room?gl.COLOR_BUFFER_BIT:0)|gl.DEPTH_BUFFER_BIT|gl.STENCIL_BUFFER_BIT);
      const day=q=>{gl.uniform3fv(q.uTop,l.top);gl.uniform3fv(q.uLow,l.low);gl.uniform3fv(q.uSunAt,l.sun);gl.uniform1f(q.uHigh,l.h);gl.uniform1f(q.uNight,l.night);gl.uniform1f(q.uTime,time);gl.uniform3fv(q.uEye,eye);gl.uniform3fv(q.uBeam,l.beam);};
      const lit=glows.slice(0,12),spots=Float32Array.from({length:48},(_,i)=>lit[i>>2]?.[i&3]??0);
      gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,shadow);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,plan);
      const planes=sides(view),{p,u}=paint;
      gl.useProgram(p);gl.uniform1i(u.uShadow,1);gl.uniform1i(u.uPlan,0);day(u);gl.uniformMatrix4fv(u.uView,false,view);gl.uniformMatrix4fv(u.uLight,false,from);
      for(const [k,v] of [['uSun',dir],['uSky',l.sky],['uEarth',l.earth]])gl.uniform3fv(u[k],v);
      gl.uniform4fv(u.uLamp,[...lamp,.10+.9*l.night]);gl.uniform4fv(u.uGlow,spots);gl.uniform1i(u.uGlows,l.night>.02?lit.length:0);gl.uniform1f(u.uHaze,cam.dist*1.25+250);
      gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);scene(u,planes,false);gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);floor(u,planes,[land,beyond,water]);
      if(room){const {p,u}=indoor;gl.useProgram(p);gl.uniform1i(u.uShadow,1);gl.uniform1i(u.uPlan,0);gl.bindTexture(gl.TEXTURE_2D,room.tex);gl.uniformMatrix4fv(u.uView,false,view);gl.uniformMatrix4fv(u.uLight,false,from);gl.uniform1f(u.uNight,l.night);gl.uniform4fv(u.uLamp,[...lamp,1]);gl.uniform4fv(u.uGlow,spots);gl.uniform1i(u.uGlows,lit.length);gl.bindVertexArray(room.vao);gl.drawElements(gl.TRIANGLES,room.count,gl.UNSIGNED_INT,0);}
      const me=items.filter(i=>i.me);
      if(clear){gl.useProgram(behind.p);gl.uniformMatrix4fv(behind.u.uView,false,view);gl.uniform1f(behind.u.uTime,time);gl.uniform3fv(behind.u.uInk,cam.ink);gl.depthFunc(gl.GREATER);gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.enable(gl.STENCIL_TEST);gl.stencilFunc(gl.EQUAL,0,255);gl.stencilOp(gl.KEEP,gl.KEEP,gl.INCR);for(const i of me)one(behind.u,i);gl.disable(gl.STENCIL_TEST);gl.disable(gl.BLEND);gl.depthMask(true);gl.depthFunc(gl.LEQUAL);}
      gl.useProgram(p);for(const i of me)one(u,i);
      gl.disable(gl.CULL_FACE);if(!room){gl.useProgram(sky.p);day(sky.u);gl.uniformMatrix4fv(sky.u.uBack,false,back);gl.uniform1f(sky.u.uCloud,clear?.8:0);gl.bindVertexArray(meshes.page.vao);gl.drawArrays(gl.TRIANGLES,0,3);}
      if(lit.length){gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.depthMask(false);gl.useProgram(halo.p);gl.uniformMatrix4fv(halo.u.uView,false,view);gl.uniform4fv(halo.u.uGlow,spots);const t=1/Math.tan(cam.fov/2);gl.uniform2f(halo.u.uSize,t*ch/cw,t);gl.uniform1f(halo.u.uNight,l.night);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,lit.length);gl.depthMask(true);gl.disable(gl.BLEND);}
      gl.bindVertexArray(null);
    }
  };
}
