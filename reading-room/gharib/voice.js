// Everyone speaks with a voice of their own. Where the browser has Arabic voices (Microsoft Edge has sixteen men and sixteen women)
// each character is given one, at the pitch and pace of their age. Elsewhere a voice without words is made here from the letters.
// Verses, hadith and dhikr are never read by the machine, and the player's name is never sent to it.
import {G} from './play.js';
import {parts} from './sound.js';
const say4=t=>t.replace(/\{([^{}|]*)\|([^{}|]*)\}/g,(_,m,f)=>G.save?.girl?f:m);

// id: [M or F, country of the voice, pitch, pace, pitch in hertz of the voice made here]
const cast={tale:['M','SA',.92,.92,112],hero:['M','JO',1.2,1.03,186],heroine:['F','SY',1.2,1.03,232],saadun:['M','LB',1.3,1.07,172],sinan:['M','SY',.7,.82,104],nadir:['M','EG',.9,.95,118],qufl:['M','LY',.6,.88,82],miftah:['M','TN',1.32,1.13,168],elder:['F','YE',.78,.84,168],sabir:['M','MA',.74,.84,108],jarA:['M','KW',.95,.98,116],jarB:['M','BH',1.05,1,130],
  najma:['F','IQ',.82,.87,164],tarif:['M','AE',1.28,1.1,170],herder:['M','OM',.84,.92,108],rayyan:['M','IQ',1.02,1.05,128],mansur:['M','YE',.84,.9,100],zaatar:['M','DZ',1.12,1.12,150],fayruz:['M','BH',.7,.9,88],fisher:['M','QA',.92,.95,114],rich:['M','KW',.78,.88,98],town1:['F','EG',1.05,1.02,206],town2:['M','LY',.95,1,112],town3:['M','MA',.8,.86,110],town4:['F','DZ',.98,.97,196],town5:['M','QA',1.1,1.05,140],
  sailor:['M','DZ',.88,.98,116],sailor2:['F','MA',1.08,1.04,212],archer:['F','JO',1,1.04,204],badra:['F','SA',.86,.9,176],ajib:['M','TN',.94,1.12,134],nawwar:['F','LB',1.12,1.02,222],copyist:['M','OM',1.2,1.08,158],shepherd:['M','LY',.78,.9,94],lostBoy:['F','QA',1.55,1.05,292],pupil1:['F','KW',1.14,1.03,226],pupil2:['M','AE',1.05,1,138],pupil3:['M','QA',.98,1,128],
  judge:['M','AE',.7,.83,92],clerk:['M','BH',1.12,1.05,142],innkeeper:['F','OM',.94,1,190],lampkeeper:['F','KW',1.5,1.07,284],waqfman:['M','KW',.9,.93,112],traveller:['M','MA',.95,.95,118],wasil:['M','OM',.7,.85,96],
  ruba:['F','EG',.84,.9,170],rashid:['M','TN',.62,.86,86],sawsan:['F','TN',1.48,1.08,276],shahin:['M','SA',1.04,1,132]};
export const voices=cast;
const old=new Set(['sinan','elder','sabir','najma','fayruz','badra','judge','town3','ruba']),kids=new Set(['lostBoy','lampkeeper','sawsan']);

// ---- what may be spoken ----
const bare=t=>t.replace(/[\u064b-\u0652\u0670\u0640]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/[^\u0621-\u064a ]+/g,' ').split(/\s+/).filter(Boolean);
let holy=[],runs=new Set();
export function guard(texts){holy=Object.values(texts).map(t=>' '+bare(t.text).join(' ')+' ');runs=new Set();for(const t of Object.values(texts)){const w=bare(t.text);for(let i=0;i+4<=w.length;i++)runs.add(w.slice(i,i+4).join(' '));}}
// Cuts a line into what the machine reads and what stays on the page only: [[spoken?, words], …]
export function script(text){
  const t=say4(text).replace(/(?:يا )?\{name\}[،!]? ?/g,'').replace(/<[^>]+>/g,' ').replace(/ﷺ/g,'صلى الله عليه وسلم'),out=[],add=(on,s)=>{s=s.trim();if(!/[\u0621-\u064a]/.test(s))return;const l=out.at(-1);if(l&&l[0]===on)l[1]+=' '+s;else out.push([on,s]);};
  for(const s of t.split(/(«[^»]*»|﴿[^﴾]*﴾)/)){if(!s)continue;const w=bare(s);if(s[0]==='﴿'||s[0]==='«'&&w.length>1&&holy.some(h=>h.includes(' '+w.join(' ')+' ')||w.length>=4&&w.some((_,i)=>runs.has(w.slice(i,i+4).join(' '))))){add(false,s);continue;}
    // Words of a text that a person says without quotation marks are left out too.
    const q=s.split(/\s+/),off=q.map(()=>false),idx=[],b=[];q.forEach((x,i)=>{for(const y of bare(x)){b.push(y);idx.push(i);}});for(let i=0;i+4<=b.length;i++)if(runs.has(b.slice(i,i+4).join(' ')))for(let k=0;k<4;k++)off[idx[i+k]]=true;
    let i=0;while(i<q.length){let j=i;while(j<q.length&&off[j]===off[i])j++;add(!off[i],q.slice(i,j).join(' '));i=j;}}
  return out;}

// ---- the voices of the browser ----
const women=/فاطمة|ليلى|أمينة|سلمى|رنا|سناء|نورا|إيمان|منى|عائشة|أمل|زارية|أماني|ريم|مريم|Fatima|La[iy]la|Amina|Salma|Rana|Sana|Noura|Iman|Mouna|Aysha|Amal|Zariyah|Amany|Reem|Maryam|Hoda|female/i;
const synth=globalThis.speechSynthesis;let found=[],faults=0;const look=()=>{found=synth?.getVoices().filter(v=>/^ar\b/i.test(v.lang))||[];};look();synth?.addEventListener?.('voiceschanged',look);
export const kind=()=>found.length&&faults<2?'arabic':'made';
const chosen=c=>{const f=found.filter(v=>women.test(v.name)===(c[0]==='F')),l=f.length?f:found;return l.find(v=>v.lang.toUpperCase().endsWith(c[1]))||l[(c[1].charCodeAt(0)+c[1].charCodeAt(1))%l.length];};

let turn=0,now=null;// {id, f, level(), stop()}
export function hush(){turn++;if(now){now.stop();if(now.f){now.f.talking=false;now.f.mouth=null;}now=null;parts()?.duck(false);}}
export const speaking=()=>now?.id||null;
export function tick(){if(now?.f)now.f.mouth=now.level();}
// Says a line as somebody. f is the figure whose mouth moves.
export function speak(id,text,f=null){hush();const me=turn;if(id==='hero'&&G.save?.girl)id='heroine';const c=cast[id]||cast[(f?.spec?.hat==='hijab'?['town1','town4','sailor2']:['town2','jarA','fisher'])[[...id].reduce((a,q)=>a+q.charCodeAt(0),0)%3]];
  const list=script(text);if(!list.length||G.save?.quiet)return;const end=()=>{if(me===turn)hush();};if(f)f.talking=true;
  if(G.save?.voices===false){const t=setTimeout(end,250+text.split(' ').length*230);now={id,f,level:()=>undefined,stop:()=>clearTimeout(t)};return;}
  if(kind()==='arabic')spoken(id,c,list,f,me,end,text);else made(id,c,list,f,end);}

function spoken(id,c,list,f,me,end,text){
  const v=chosen(c);let mark=0,loud=false,timer=0,begun=false;const bits=list.flatMap(([on,s])=>{if(!on)return[[false,s]];const l=[];for(const q of s.match(/[^.؟!…]+[.؟!…»]*/g)||[])l.length&&(l.at(-1)[1]+q).length<170?l.at(-1)[1]+=q:l.push([true,q]);return l;});
  now={id,f,level:()=>{const t=(performance.now()-mark)/1000;return loud?Math.max(.05,Math.exp(-t*2.2)*.5+.5*Math.abs(Math.sin(t*10.5+1.2))):0;},stop:()=>{clearTimeout(timer);synth.cancel();}};parts()?.duck(true);
  const fail=()=>{if(me!==turn)return;faults++;hush();made(id,c,list,f,()=>{if(now)hush();});};
  const go=i=>{if(me!==turn)return;if(i>=bits.length)return end();const [on,s]=bits[i];if(!on){loud=false;timer=setTimeout(()=>go(i+1),Math.min(4200,300+s.split(' ').length*260));return;}
    const u=new SpeechSynthesisUtterance(s);u.voice=v;u.lang=v.lang;u.pitch=Math.min(2,c[2]);u.rate=c[3];u.volume=1;
    u.onstart=()=>{begun=true;faults=0;clearTimeout(timer);loud=true;mark=performance.now();};u.onboundary=()=>mark=performance.now();u.onend=()=>{loud=false;if(me===turn){clearTimeout(timer);go(i+1);}};u.onerror=e=>{if(me===turn&&!/cancel|interrupt/.test(e.error)){clearTimeout(timer);fail();}};
    // The first word can be late when the voice comes over the network. After four seconds the other kind takes over.
    timer=setTimeout(()=>{if(!begun)fail();},4000);synth.speak(u);};
  synth.cancel();go(0);}

// ---- the voice made here: breath and pitch through three resonances, shaped by the letters ----
const V={a:[730,1240,2500],i:[300,2200,2950],u:[340,860,2300]},stop={ت:3900,ط:2700,ك:1900,ق:1250,ء:0,ئ:0,ؤ:0},hard={ب:700,د:3300,ض:2300,ج:2500},hiss={س:6400,ش:3300,ص:5000,ث:5800,ف:4600,خ:1500,ح:1250,ه:1000},buzz={ز:5600,ذ:4600,ظ:3900,غ:1250},hum={م:[270,1050,2200],ن:[280,1500,2550],ل:[370,1280,2600],ر:[430,1320,1750],ع:[690,1150,2450]};
// [length in ms, kind, resonances or hiss] for every sound of a line
export function sounds(text){const w=[],put=(ms,k,x)=>w.push([ms,k,x]);
  for(const word of text.replace(/[\u064b-\u0652\u0670\u0640»«]/g,'').split(/\s+/)){const q=[...word.replace(/^ال(?=.{2})/,'ال')];let open=false;
    q.forEach((ch,i)=>{const n=q[i+1],last=!n||!/[\u0621-\u064a]/.test(n);
      if('اآأإىة'.includes(ch)){put(ch==='ة'?80:open||i===0?95:135,'v',V[ch==='إ'?'i':'a']);open=true;return;}if('وي'.includes(ch)&&i&&!'اآ'.includes(n||'')){put(135,'v',V[ch==='و'?'u':'i']);open=true;return;}
      if('،؛:'.includes(ch)){put(190,'p');return;}if('.؟!…'.includes(ch)){put(330,ch==='؟'?'q':'p');return;}
      if(ch in hum)put(68,'n',hum[ch]);else if(ch==='و'||ch==='ي')put(60,'n',V[ch==='و'?'u':'i']);else if(ch in stop)put(72,'s',stop[ch]);else if(ch in hard)put(66,'d',hard[ch]);else if(ch in hiss)put(84,'h',hiss[ch]);else if(ch in buzz)put(74,'z',buzz[ch]);else return;
      const k=(ch.charCodeAt(0)*7+i*13+q.length*5)%10;if(!last&&!'اآىةوي'.includes(n)&&(!open||k<6||i===0)){put(74,'v',V[k<5?'a':k<8?'i':'u']);open=true;}else open=false;});put(26,'g');}
  return w;}
function made(id,c,list,f,end){const s=parts();if(!s){const t=setTimeout(end,900);now={id,f,level:()=>undefined,stop:()=>clearTimeout(t)};return;}
  const {ctx,noise}=s,out=ctx.createGain(),env=render(ctx,noise,out,c,id,list),t=setTimeout(end,(env.at(-1)[0]-ctx.currentTime)*1000+60);out.connect(s.out);s.duck(true);
  let k=0;now={id,f,level:()=>{while(k<env.length-1&&env[k+1][0]<=ctx.currentTime)k++;return env[k][0]>ctx.currentTime?0:env[k][1];},stop:()=>{clearTimeout(t);out.gain.cancelScheduledValues(0);out.gain.setTargetAtTime(0,ctx.currentTime,.02);setTimeout(()=>{out.off();out.disconnect();},140);}};}
// Lays the whole line out on the clock of the sound card. Gives back when the mouth is how far open.
export function render(ctx,noiseBuf,out,c,id,list){
  const kid=kids.has(id),aged=old.has(id),size=(c[0]==='F'?1.15:1)*(kid?1.16:1)*(1+(c[2]-1)*.22),t0=ctx.currentTime+.03,f0=c[4];
  const osc=ctx.createOscillator(),wob=ctx.createOscillator(),wobG=ctx.createGain(),air=ctx.createBufferSource(),tilt=ctx.createBiquadFilter(),gv=ctx.createGain(),ga=ctx.createGain(),mix=ctx.createGain(),gh=ctx.createGain(),hf=ctx.createBiquadFilter();
  osc.type='sawtooth';osc.frequency.value=f0;wob.frequency.value=aged?6.1:4.6;wobG.gain.value=f0*(aged?.03:.012);wob.connect(wobG);wobG.connect(osc.frequency);air.buffer=noiseBuf;air.loop=true;tilt.type='lowpass';tilt.frequency.value=kid?2400:1500;tilt.Q.value=.3;gv.gain.value=ga.gain.value=gh.gain.value=0;
  osc.connect(tilt);tilt.connect(gv);gv.connect(mix);air.connect(ga);ga.connect(mix);const F=[90,120,190].map((bw,i)=>{const b=ctx.createBiquadFilter(),g=ctx.createGain();b.type='bandpass';b.frequency.value=V.a[i]*size;b.Q.value=V.a[i]/bw;g.gain.value=[1,.62,.34][i];mix.connect(b);b.connect(g);g.connect(out);return b;});
  hf.type='bandpass';hf.Q.value=1.6;air.connect(hf);hf.connect(gh);gh.connect(out);out.gain.value=2;
  const env=[],breath=aged?.05:c[0]==='F'?.035:.02;let t=t0;const pace=1/c[3];
  for(const [on,text] of list){if(!on){env.push([t,0]);t+=Math.min(3.6,.3+text.split(' ').length*.24);continue;}
    const w=sounds(text),total=w.length;w.forEach(([ms,k,x],i)=>{const d=ms/1000*pace,rest='pqg'.includes(k),v=k==='v',ends=w.slice(i,i+14).findIndex(q=>'pq'.includes(q[1])),ask=ends>=0&&w[i+ends][1]==='q';
      const hz=f0*(1.1-.2*i/total+.045*Math.sin(i*.9+f0)+(v?.05:0)+(ask?.24*(1-ends/14):ends>=0&&ends<5?-.07:0));osc.frequency.setTargetAtTime(hz,t,.03);
      const r=v||k==='n'?x:null;if(r)r.forEach((h,q)=>F[q].frequency.setTargetAtTime(h*size,t,.016));
      gv.gain.setTargetAtTime(v?.5:k==='n'?.27:k==='d'?.12:k==='z'?.16:0,t,.012);ga.gain.setTargetAtTime(v?breath:0,t,.012);
      if(k==='h'||k==='z'){hf.frequency.setValueAtTime(x,t);gh.gain.setTargetAtTime((x<1700?.05:.085)*(k==='z'?.5:1),t,.014);gh.gain.setTargetAtTime(0,t+d*.8,.012);}
      if((k==='s'||k==='d')&&x){hf.frequency.setValueAtTime(x,t);gh.gain.setTargetAtTime(k==='s'?.13:.05,t+d*.6,.003);gh.gain.setTargetAtTime(0,t+d*.6+.012,.008);}
      env.push([t,rest?0:v?(x===V.a?.95:.5):k==='n'&&x!==hum.م?.32:.12]);t+=d;});gv.gain.setTargetAtTime(0,t,.02);}
  env.push([t,0]);osc.start(t0);wob.start(t0);air.start(t0,Math.random());osc.stop(t+.2);wob.stop(t+.2);air.stop(t+.2);out.off=()=>{for(const n of [osc,wob,air])try{n.stop();}catch{}};return env;}
