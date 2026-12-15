importScripts('./precache.js');
const SHELL_CACHE='midad-shell-'+self.MIDAD_VERSION;
const MEDIA_CACHE='midad-media-v1';
const accountScopes=new Map();
function scopeDatabase(){return new Promise((resolve,reject)=>{const request=indexedDB.open('midad-worker-accounts',1);request.onupgradeneeded=()=>request.result.createObjectStore('clients');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});}
async function clientScope(id){
  if(!id)return 'guest';if(accountScopes.has(id))return accountScopes.get(id);
  try{const db=await scopeDatabase();const value=await new Promise((resolve,reject)=>{const request=db.transaction('clients').objectStore('clients').get(id);request.onsuccess=()=>resolve(request.result||'guest');request.onerror=()=>reject(request.error);});db.close();accountScopes.set(id,value);return value;}catch{return 'guest';}
}
self.addEventListener('message',event=>{
  if(event.data?.type!=='MIDAD_ACCOUNT'||!event.source?.id)return;
  const scope=/^[a-f0-9]{32}$/.test(event.data.scope)?event.data.scope:'guest',id=event.source.id;
  event.waitUntil((async()=>{
    accountScopes.set(id,scope);
    try{
      const db=await scopeDatabase();await new Promise((resolve,reject)=>{const tx=db.transaction('clients','readwrite');tx.objectStore('clients').put(scope,id);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});db.close();
      if(event.data.accountsEnabled){
        // Pre-account shared API snapshots must not remain available after
        // sign-in protection is enabled. Public bundled media can remain.
        const legacy=await caches.open(MEDIA_CACHE);
        for(const request of await legacy.keys())if(/^\/api\/(documents|library)(\/|$)/.test(new URL(request.url).pathname))await legacy.delete(request);
      }
    }catch{}
    event.ports[0]?.postMessage({ok:true});
  })());
});
self.addEventListener('install',event=>event.waitUntil(caches.open(SHELL_CACHE).then(cache=>cache.addAll(self.MIDAD_SHELL.map(url=>new Request(url,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('midad-shell-')&&k!==SHELL_CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
async function rangeResponse(request,response){
  const range=request.headers.get('range');if(!range)return response;
  const match=/^bytes=(\d*)-(\d*)$/.exec(range);
  const blob=await response.blob(),size=blob.size;
  const invalid=()=>new Response(null,{status:416,headers:{'Content-Range':`bytes */${size}`}});
  if(!match||(!match[1]&&!match[2])||size===0)return invalid();
  const start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]));
  const end=match[1]&&match[2]?Math.min(size-1,Number(match[2])):size-1;
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>end||start>=size)return invalid();
  return new Response(blob.slice(start,end+1),{status:206,headers:{'Content-Type':response.headers.get('Content-Type')||'application/octet-stream','Content-Length':String(end-start+1),'Content-Range':`bytes ${start}-${end}/${size}`,'Accept-Ranges':'bytes'}});
}
self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==self.location.origin)return;
  event.respondWith((async()=>{
    if(url.pathname.startsWith('/api/account/'))return fetch(req);
    const scope=await clientScope(event.clientId),expected=url.searchParams.get('account')||req.headers.get('x-midad-account');
    if(expected&&expected!==scope)return new Response('{"detail":"Account changed. Reload Midad."}',{status:409,headers:{'Content-Type':'application/json'}});
    const media=await caches.open(scope==='guest'?MEDIA_CACHE:'midad-media-account-'+scope),saved=await media.match(req.url);
    if(url.pathname.startsWith('/api/')&&!/\/(file|thumbnail)$/.test(url.pathname)){
      try{const response=await fetch(req);if(response.ok){if(saved)await media.put(req.url,response.clone()).catch(()=>{});return response;}return response.status>=500&&saved?saved:response;}catch{return saved||Response.error();}
    }
    if(saved)return rangeResponse(req,saved);
    const shell=await caches.open(SHELL_CACHE);
    if(url.pathname.startsWith('/vendor/tesseract/')){
      const ocr=await caches.open('midad-ocr-v7'),cached=await ocr.match(req);
      if(cached)return cached;
      const response=await fetch(req);if(response.ok)await ocr.put(req,response.clone());return response;
    }
    if(req.mode==='navigate'){
      try{return await fetch(req);}catch{
        const fallback=await shell.match('./index.html');
        // Static hosts can canonicalize /index.html to /. A cached redirected
        // response cannot satisfy a navigation whose redirect mode is manual.
        return fallback?new Response(fallback.body,{status:200,headers:fallback.headers}):Response.error();
      }
    }
    return await shell.match(req)||fetch(req);
  })());
});
