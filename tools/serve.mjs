import http from 'node:http';
import {stat} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../www');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.pdf':'application/pdf','.mp3':'audio/mpeg','.wav':'audio/wav','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.ttf':'font/ttf','.wasm':'application/wasm'};
export function parseRange(header,size){
  if(!header||!header.startsWith('bytes='))return null;
  const match=/^bytes=(\d*)-(\d*)$/.exec(header);
  if(!match||(!match[1]&&!match[2])||size===0)return false;
  const start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]));
  const end=match[1]&&match[2]?Math.min(Number(match[2]),size-1):size-1;
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>end||start>=size)return false;
  return {start,end};
}
export function createMidadServer({servicePort=Number(process.env.MIDAD_SERVICE_PORT||8000),serviceTimeout=310000}={}){return http.createServer(async(req,res)=>{
  let originURL;
  try{
    if(!/^(localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/.test(req.headers.host||''))throw Error('Invalid host');
    originURL=new URL('http://'+req.headers.host);
  }catch{res.writeHead(421);res.end('Use localhost to open this private prototype.');return;}
  if(req.url.startsWith('/api/')){
    const origin=req.headers.origin;
    if(!['GET','HEAD'].includes(req.method)&&origin&&origin!==originURL.origin){res.writeHead(403);res.end('Changes must come from Midad.');return;}
    // Speech uses the same origin as documents, including on custom app ports.
    const speech=req.url.startsWith('/api/speech/');
    const upstreamPath=speech?req.url.slice('/api/speech'.length):req.url;
    if(speech&&!/^\/(health|v1\/tts\/(voices|synthesize))(\?|$)/.test(upstreamPath)){res.writeHead(404);res.end('Not found');return;}
    const headers={...req.headers,host:`127.0.0.1:${servicePort}`};
    delete headers.origin; // Same-origin mutations were checked above; supports custom app ports.
    const unavailable=()=>{
      if(res.destroyed||res.writableEnded)return;
      if(res.headersSent){res.destroy();return;}
      res.writeHead(503,{'Content-Type':'application/json','Cache-Control':'no-store'});
      res.end(JSON.stringify({detail:'Document and speech service is unavailable. Run Start-Midad.cmd, then retry.'}));
    };
    const upstream=http.request({hostname:'127.0.0.1',port:servicePort,method:req.method,path:upstreamPath,headers},response=>{
      response.on('error',()=>res.destroy());
      res.writeHead(response.statusCode,response.headers);response.pipe(res);
    });
    upstream.setTimeout(serviceTimeout,()=>{unavailable();upstream.destroy();});
    upstream.on('error',unavailable);
    res.on('close',()=>upstream.destroy());req.pipe(upstream);return;
  }
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{Allow:'GET, HEAD'});res.end();return;}
  try {
    let name=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    name=name==='/'?'index.html':name.slice(1);
    const room=name.startsWith('reading-room/');
    const base=room?path.resolve(root,'../reading-room'):root;
    if(room)name=name.slice('reading-room/'.length)||'index.html';
    const full=path.resolve(base,name);
    if(!full.startsWith(base+path.sep)) throw new Error('Bad path');
    const info=await stat(full);if(!info.isFile()) throw new Error('Not a file');
    const headers={'Content-Type':types[path.extname(full)]||'application/octet-stream','Cache-Control':'no-cache','Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff'};
    const range=parseRange(req.headers.range,info.size);
    if(range===false){res.writeHead(416,{'Content-Range':`bytes */${info.size}`});res.end();return;}
    const {start,end}=range||{start:0,end:info.size-1};
    if(range)headers['Content-Range']=`bytes ${start}-${end}/${info.size}`;
    headers['Content-Length']=String(end-start+1);res.writeHead(range?206:200,headers);
    if(req.method==='HEAD'||info.size===0)res.end();else{
      const stream=createReadStream(full,{start,end});
      res.on('close',()=>stream.destroy());
      stream.on('error',()=>res.destroy()).pipe(res);
    }
  }catch{res.writeHead(404);res.end('Not found');}
});}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const server=createMidadServer();
  server.on('error',error=>{console.error(`Could not start Midad: ${error.message}`);process.exitCode=1;});
  server.listen(Number(process.env.PORT||4173),process.env.HOST||'127.0.0.1',()=>console.log(`Midad running at http://localhost:${server.address().port}`));
}
