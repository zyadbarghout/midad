import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import http from 'node:http';
import {createMidadServer,parseRange} from '../tools/serve.mjs';

test('media ranges support seeking, suffixes and invalid requests',()=>{
  assert.deepEqual(parseRange('bytes=2-5',10),{start:2,end:5});
  assert.deepEqual(parseRange('bytes=7-',10),{start:7,end:9});
  assert.deepEqual(parseRange('bytes=-3',10),{start:7,end:9});
  for(const range of ['bytes=-','bytes=-0','bytes=11-','bytes=8-2','bytes=0-1,3-4'])assert.equal(parseRange(range,10),false);
});

test('server delivers real assets with correct MIME, HEAD and byte ranges',async()=>{
  const server=createMidadServer();server.listen(0,'127.0.0.1');await once(server,'listening');
  try{
    const base=`http://127.0.0.1:${server.address().port}`;
    const page=await fetch(base);assert.equal(page.status,200);assert.match(await page.text(),/type="module"/);
    const js=await fetch(base+'/app.js');assert.match(js.headers.get('Content-Type'),/javascript/);
    const pdf='/assets/books/ajurrumiyya-1866.pdf';
    const head=await fetch(base+pdf,{method:'HEAD'});assert.equal(head.status,200);assert.equal((await head.arrayBuffer()).byteLength,0);assert.equal(head.headers.get('Content-Type'),'application/pdf');
    const first=await fetch(base+pdf,{headers:{Range:'bytes=0-4'}});assert.equal(first.status,206);assert.equal(await first.text(),'%PDF-');
    const suffix=await fetch(base+pdf,{headers:{Range:'bytes=-3'}});assert.equal(suffix.status,206);assert.equal((await suffix.arrayBuffer()).byteLength,3);
    assert.equal((await fetch(base+pdf,{headers:{Range:'bytes=-0'}})).status,416);
    assert.equal((await fetch(base+'/missing')).status,404);
    assert.equal((await fetch(base,{method:'POST'})).status,405);
  }finally{await new Promise(resolve=>server.close(resolve));}
});

test('offline cached audio ranges follow the same seeking contract',async()=>{
  const context=vm.createContext({self:{addEventListener(){}},importScripts(){},Response,Request});
  vm.runInContext(await readFile(new URL('../www/service-worker.js',import.meta.url),'utf8'),context);
  const response=()=>new Response('0123456789',{headers:{'Content-Type':'audio/mpeg'}});
  for(const [range,status,body] of [['bytes=2-5',206,'2345'],['bytes=-3',206,'789'],['bytes=-',416,''],['bytes=-0',416,'']]){
    const result=await context.rangeResponse(new Request('https://midad.test/track.mp3',{headers:{Range:range}}),response());
    assert.equal(result.status,status);assert.equal(await result.text(),body);
  }
});

test('a full offline cache cannot replace fresh page text with an older snapshot',async()=>{
  let handler,pending;
  const context=vm.createContext({
    self:{location:{origin:'https://midad.test'},addEventListener(type,fn){if(type==='fetch')handler=fn;}},
    importScripts(){},Response,Request,URL,
    caches:{open:async()=>({match:async()=>new Response('old text'),put:async()=>{throw Error('Quota exceeded');}})},
    fetch:async()=>new Response('corrected text'),
  });
  vm.runInContext(await readFile(new URL('../www/service-worker.js',import.meta.url),'utf8'),context);
  handler({request:new Request('https://midad.test/api/documents/book/pages/1'),respondWith(value){pending=value;}});
  assert.equal(await (await pending).text(),'corrected text');
});

test('invalid Host headers are rejected and the server keeps serving requests',async()=>{
  const server=createMidadServer();server.listen(0,'127.0.0.1');await once(server,'listening');
  try{
    const port=server.address().port;
    for(const host of ['[','localhost:70000','unrelated.example','user@localhost']){
      const status=await new Promise((resolve,reject)=>{
        const req=http.get({hostname:'127.0.0.1',port,headers:{Host:host}},res=>{res.resume();resolve(res.statusCode);});
        req.on('error',reject);
      });
      assert.equal(status,421);
    }
    assert.equal((await fetch(`http://127.0.0.1:${port}/`)).status,200);
  }finally{await new Promise(resolve=>server.close(resolve));}
});

test('speech proxy uses the selected service port and checks mutation origins',async()=>{
  const service=http.createServer((req,res)=>{
    const chunks=[];req.on('data',chunk=>chunks.push(chunk));req.on('end',()=>{
      res.writeHead(200,{'Content-Type':'application/json'});
      res.end(JSON.stringify({path:req.url,method:req.method,origin:req.headers.origin||null,host:req.headers.host,body:Buffer.concat(chunks).toString()}));
    });
  });
  service.listen(0,'127.0.0.1');await once(service,'listening');
  const server=createMidadServer({servicePort:service.address().port});server.listen(0,'127.0.0.1');await once(server,'listening');
  try{
    const base=`http://127.0.0.1:${server.address().port}`;
    const health=await (await fetch(base+'/api/speech/health')).json();assert.equal(health.path,'/health');
    assert.equal(health.host,`127.0.0.1:${service.address().port}`);
    const audio=await (await fetch(base+'/api/speech/v1/tts/synthesize',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:'{"text":"Reading"}'})).json();
    assert.equal(audio.method,'POST');assert.equal(audio.path,'/v1/tts/synthesize');assert.equal(audio.body,'{"text":"Reading"}');assert.equal(audio.origin,null);
    assert.equal((await fetch(base+'/api/speech/v1/tts/synthesize',{method:'POST',headers:{Origin:'https://unrelated.example'}})).status,403);
    assert.equal((await fetch(base+'/api/speech/api/documents')).status,404);
    assert.equal((await (await fetch(base+'/api/documents')).json()).path,'/api/documents');
  }finally{await new Promise(resolve=>server.close(resolve));await new Promise(resolve=>service.close(resolve));}
});

test('a stalled document service produces a bounded error and leaves the site usable',async()=>{
  const service=http.createServer(()=>{});service.listen(0,'127.0.0.1');await once(service,'listening');
  const server=createMidadServer({servicePort:service.address().port,serviceTimeout:50});server.listen(0,'127.0.0.1');await once(server,'listening');
  try{
    const base=`http://127.0.0.1:${server.address().port}`,response=await fetch(base+'/api/documents');
    assert.equal(response.status,503);assert.match((await response.json()).detail,/Start-Midad/);
    assert.equal((await fetch(base)).status,200);
  }finally{await new Promise(resolve=>server.close(resolve));service.closeAllConnections();await new Promise(resolve=>service.close(resolve));}
});
