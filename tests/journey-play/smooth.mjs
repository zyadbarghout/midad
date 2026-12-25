// Looks for stutters: walks through new country for sixteen seconds and names the functions that ran in the longest breaks.
import {play,wait} from './browser.mjs';
await play('smooth',{w:1100,h:830},async(b,ok)=>{
  const {run,send}=b;await b.go();await wait(1000);await run(`$('#go').click();J.save.active=null;J.save.hour=10`);await wait(1500);
  await send('Profiler.enable');await send('Profiler.setSamplingInterval',{interval:500});await send('Profiler.start');
  const late=await run(`const all=[];let last=performance.now();const t0=last,f=()=>{const n=performance.now();all.push(n-last);last=n;if(n-t0<16000)requestAnimationFrame(f);};requestAnimationFrame(f);
    for(const p of [[4300,1950],[4900,2500],[4000,2100],[3000,1100]]){J.stroll(p);await new Promise(r=>setTimeout(r,4000));}return {frames:all.length,late:all.filter(x=>x>60).map(Math.round)}`);
  const {profile}=await send('Profiler.stop'),name=Object.fromEntries(profile.nodes.map(n=>[n.id,(n.callFrame.functionName||'anon')+':'+(n.callFrame.lineNumber+1)])),parent={},busy=[];let now=[];
  profile.nodes.forEach(n=>n.children?.forEach(c=>parent[c]=n.id));
  profile.samples.forEach((s,i)=>{if(!/^\((idle|program)\)/.test(name[s]))now.push([s,profile.timeDeltas[i]/1000]);else if(now.length){busy.push(now);now=[];}});
  for(const [ms,list] of busy.map(l=>[l.reduce((n,x)=>n+x[1],0),l]).sort((a,b)=>b[0]-a[0]).slice(0,4)){
    const by={};for(const [s,d] of list)for(let n=s,seen=new Set();n;n=parent[n])if(!seen.has(name[n])){seen.add(name[n]);by[name[n]]=(by[name[n]]||0)+d;}
    console.log('     '+ms.toFixed(0)+' ms: '+Object.entries(by).filter(x=>!x[0].startsWith('(root')).sort((a,b)=>b[1]-a[1]).slice(0,6).map(([k,v])=>k+' '+v.toFixed(0)).join(', '));
  }
  // shortcut: the limit suits a laptop with a graphics chip. A machine that draws on its processor will fail here without a fault in the game.
  ok('no long breaks',late.late.length<=1,late.frames+' frames, late: '+(late.late.join(' ')||'none')+' ms');
});
