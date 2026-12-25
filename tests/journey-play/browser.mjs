// Opens the learning game in a throwaway headless browser, on a server of its own. The game being played and its save are never touched.
import {spawn} from 'node:child_process';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createMidadServer} from '../../tools/serve.mjs';

const pictures=fileURLToPath(new URL('../../artifacts/journey-play/',import.meta.url)); // git leaves this folder out
const programs=[process.env.BROWSER,'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'];
export const wait=ms=>new Promise(r=>setTimeout(r,ms));

// What a check can reach inside journey.js, as window.__j. The page itself has none of this.
const inner=`\n;window.__j={get save(){return save},get scene(){return scene},get desk(){return desk},get game(){return game},get inside(){return inside},get alt(){return alt},get path(){return path},get yaw(){return yaw},
  current,nearby,height,enter,leave,goToGoal,hop,startWalk,who,clearance,blocked,stroll(to){path=wayTo(to);arrive=false}};`;

export async function open({w=1280,h=800,mobile=false,speed=1}={}){
  const program=programs.find(p=>p&&existsSync(p));if(!program)throw Error('No Edge or Chrome was found. Set BROWSER to its full path.');
  const server=createMidadServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+server.address().port+'/reading-room/',dir=mkdtempSync(path.join(tmpdir(),'midad-play-'));
  const p=spawn(program,['--headless=new','--remote-debugging-port=0','--user-data-dir='+dir,'--no-first-run','--window-size='+w+','+h,'about:blank'],{stdio:'ignore'});
  let tab;for(let i=0;i<80&&!tab;i++){await wait(250);try{const port=readFileSync(path.join(dir,'DevToolsActivePort'),'utf8').split('\n')[0];tab=(await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t=>t.type==='page');}catch{}}
  if(!tab)throw Error('The browser did not start.');
  const ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
  let id=0;const waiting=new Map(),errors=[];
  const send=(method,params={})=>new Promise((ok,no)=>{waiting.set(++id,{ok,no});ws.send(JSON.stringify({id,method,params}));});
  ws.onmessage=async e=>{
    const m=JSON.parse(e.data);
    if(m.id){const q=waiting.get(m.id);waiting.delete(m.id);m.error?q.no(Error(m.error.message)):q.ok(m.result);return;}
    if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);
    if(m.method==='Fetch.requestPaused'){
      const src=await (await fetch(m.params.request.url)).text(),pace='290*dt';if(!src.includes(pace))errors.push('journey.js no longer walks at '+pace+', so browser.mjs cannot hurry it');
      send('Fetch.fulfillRequest',{requestId:m.params.requestId,responseCode:200,responseHeaders:[{name:'content-type',value:'text/javascript; charset=utf-8'}],body:Buffer.from(src.replace(pace,290*speed+'*dt')+inner).toString('base64')});
    }
  };
  await send('Page.enable');await send('Runtime.enable');await send('Fetch.enable',{patterns:[{urlPattern:'*/journey.js'}]});
  await send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:mobile?2:1,mobile});
  if(mobile)await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  // Runs code in the page and gives back what it returns.
  const run=async code=>{const r=await send('Runtime.evaluate',{expression:`(async()=>{const $=q=>document.querySelector(q),$$=q=>[...document.querySelectorAll(q)],J=window.__j;${code}})()`,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
  const until=async(code,ms=16000)=>{for(let t=0;t<ms;t+=250){if(await run('return Boolean('+code+')'))return true;await wait(250);}return false;};
  return {
    send,run,until,errors,url:name=>base+name,
    async go(page='journey.html'){await send('Page.navigate',{url:base+page});if(page==='journey.html'&&!await until('window.__j?.scene',40000))throw Error('The city was not built.');await wait(700);},
    async shot(name){mkdirSync(pictures,{recursive:true});writeFileSync(pictures+name+'.jpg',Buffer.from((await send('Page.captureScreenshot',{format:'jpeg',quality:80})).data,'base64'));},
    // One press of a key, held for a while.
    async key(code,ms=0){
      const numbers={ArrowLeft:37,ArrowUp:38,ArrowRight:39,ArrowDown:40,Enter:13,Space:32,Escape:27},k={code,key:code==='Space'?' ':code.replace(/^(Key|Digit)/,'').toLowerCase(),windowsVirtualKeyCode:numbers[code]||code.charCodeAt(code.length-1)};
      if(numbers[code]&&code!=='Space')k.key=code;await send('Input.dispatchKeyEvent',{type:'keyDown',...k,...(code==='Enter'?{text:'\r'}:{})});if(ms)await wait(ms);await send('Input.dispatchKeyEvent',{type:'keyUp',...k});
    },
    async close(){const gone=new Promise(r=>p.once('exit',r));send('Browser.close').catch(()=>{});await Promise.race([gone,wait(4000)]);ws.close();p.kill();server.close();server.closeAllConnections();try{rmSync(dir,{recursive:true,force:true,maxRetries:8,retryDelay:250});}catch{}}
  };
}

// One check from start to end: it opens the game, runs, and leaves the exit code 1 when anything went wrong.
export async function play(name,options,steps){
  const began=Date.now(),b=await open(options),bad=why=>{process.exitCode=1;console.log('BAD ',why);};
  const ok=(what,yes,more='')=>yes?console.log('ok  ',what,more):bad(what+' '+more);
  try{await steps(b,ok);}catch(e){bad(e.message);await b.shot(name+'-failed').catch(()=>{});}
  for(const e of b.errors)bad('page error: '+e);
  await b.close();console.log(name+': '+(process.exitCode?'FAILED':'passed')+' in '+Math.round((Date.now()-began)/1000)+' s');
}
