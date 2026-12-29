// Opens the story game in a throwaway headless browser, on a server of its own. The player's save is never touched.
import {spawn} from 'node:child_process';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createMidadServer} from '../tools/serve.mjs';
const pictures=fileURLToPath(new URL('../artifacts/gharib/',import.meta.url)); // git leaves this folder out
const programs=[process.env.BROWSER,'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Google/Chrome/Application/chrome.exe','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'];
export const wait=ms=>new Promise(r=>setTimeout(r,ms));
export async function open({w=1280,h=720,mobile=false,patience=90000}={}){
  const program=programs.find(p=>p&&existsSync(p));if(!program)throw Error('No Edge or Chrome was found. Set BROWSER to its full path.');
  const server=createMidadServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+server.address().port+'/reading-room/gharib/',dir=mkdtempSync(path.join(tmpdir(),'midad-gharib-'));
  const p=spawn(program,['--headless=new','--remote-debugging-port=0','--user-data-dir='+dir,'--no-first-run','--mute-audio','--window-size='+w+','+h,'about:blank'],{stdio:'ignore'});
  let tab;for(let i=0;i<80&&!tab;i++){await wait(250);try{const port=readFileSync(path.join(dir,'DevToolsActivePort'),'utf8').split('\n')[0];tab=(await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t=>t.type==='page');}catch{}}
  if(!tab)throw Error('The browser did not start.');
  const ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let id=0,stack='';const waiting=new Map(),errors=[];
  const raw=(method,params={})=>new Promise((ok,no)=>{waiting.set(++id,{ok,no});ws.send(JSON.stringify({id,method,params}));});
  // A page that stops answering is caught in the act: the error says which line it was on.
  const send=(method,params)=>{let late;return Promise.race([raw(method,params),new Promise((_,no)=>late=setTimeout(async()=>{raw('Debugger.enable').catch(()=>{});raw('Debugger.pause').catch(()=>{});await wait(1500);no(Error(stack?'The page is looping at '+stack:`The page did not answer ${method} ${JSON.stringify(params??{}).slice(0,160)}`));},patience))]).finally(()=>clearTimeout(late));};
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const q=waiting.get(m.id);waiting.delete(m.id);m.error?q.no(Error(m.error.message)):q.ok(m.result);return;}
    if(m.method==='Debugger.paused')stack=m.params.callFrames.map(f=>`${f.functionName||'(…)'} ${f.url.split('/').at(-1)}:${f.location.lineNumber+1}:${f.location.columnNumber}`).slice(0,8).join(' < ');
    if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);
    if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')errors.push(m.params.args.map(a=>a.description||a.value).join(' ').slice(0,1500));};
  await send('Page.enable');await send('Runtime.enable');await send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:mobile?2:1,mobile});if(mobile)await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  const run=async code=>{const r=await send('Runtime.evaluate',{expression:`(async()=>{const $=q=>document.querySelector(q),$$=q=>[...document.querySelectorAll(q)],J=window.gharib,G=J?.G;${code}})()`,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
  const until=async(code,ms=16000,stop)=>{for(let t=0;t<ms;t+=200){if(stop?.())return false;if(await run('return Boolean('+code+')'))return true;await wait(200);}return false;};
  return{send,run,until,errors,base,
    async go(save){await send('Page.navigate',{url:base+'index.html'});if(save!==undefined){await until('document.readyState==="complete"');await run(`localStorage.setItem('midad-gharib-v1',${JSON.stringify(JSON.stringify(save))})`);await send('Page.navigate',{url:'about:blank'});await send('Page.navigate',{url:base+'index.html'});}
      if(!await until('window.gharib&&document.querySelector("#load").classList.contains("gone")',45000,()=>errors.length))throw Error('The game did not open. '+errors.join(' | '));},
    async shot(name){mkdirSync(pictures,{recursive:true});writeFileSync(pictures+name+'.jpg',Buffer.from((await send('Page.captureScreenshot',{format:'jpeg',quality:82})).data,'base64'));},
    async key(code,ms=60){const numbers={ArrowLeft:37,ArrowUp:38,ArrowRight:39,ArrowDown:40,Enter:13,Space:32,Escape:27,ShiftLeft:16},k={code,key:code==='Space'?' ':numbers[code]?code.replace('Left',code==='ShiftLeft'?'':'Left'):code.replace(/^(Key|Digit)/,'').toLowerCase(),windowsVirtualKeyCode:numbers[code]||code.charCodeAt(code.length-1)};await send('Input.dispatchKeyEvent',{type:'keyDown',...k});await wait(ms);await send('Input.dispatchKeyEvent',{type:'keyUp',...k});},
    async close(){const gone=new Promise(r=>p.once('exit',r));send('Browser.close').catch(()=>{});await Promise.race([gone,wait(4000)]);ws.close();p.kill();server.close();server.closeAllConnections();try{rmSync(dir,{recursive:true,force:true,maxRetries:8,retryDelay:250});}catch{}}};
}
