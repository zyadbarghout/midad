import {accountScope,mediaCacheName,scopedURL,accountHeaders} from './account-scope.js';
const checkScope=owner=>{if(owner!==accountScope())throw Error('The active account changed. Reload Midad before downloading.');};
export async function offlineStatus(b){
  const c=await caches.open(mediaCacheName());
  const has=async url=>!!(await c.match(url));
  return {book:await has(b.file),audio:b.tracks.length>0&&(await Promise.all(b.tracks.map(t=>has(t.file)))).every(Boolean)};
}
export async function saveOffline(files,{signal,onProgress=()=>{}}={}){
  const owner=accountScope();
  const cache=await caches.open(mediaCacheName());
  for(let i=0;i<files.length;i++){
    checkScope(owner);signal?.throwIfAborted();onProgress(i+1,files.length);
    // A complete 200 response is needed for offline byte-range playback.
    const url=scopedURL(files[i]),response=await fetch(url,{signal,cache:'no-cache',headers:accountHeaders()});
    checkScope(owner);signal?.throwIfAborted();
    if(response.status!==200)throw Error('Download incomplete. Reconnect and retry.');
    await cache.put(url,response);
  }
  navigator.storage?.persist?.().catch(()=>{});
}
export async function removeOffline(b,kind='book'){
  const owner=accountScope();
  const cache=await caches.open(mediaCacheName());
  // Include text snapshots even when the document service is currently offline.
  const files=kind==='audio'?b.tracks.map(t=>t.file):[b.file,b.cover,`/api/documents/${b.id}`,...Array.from({length:b.pages},(_,i)=>`/api/documents/${b.id}/pages/${i+1}`)];
  for(const file of files){checkScope(owner);await cache.delete(scopedURL(file));}
}

export async function saveBookOffline(b,{signal,onProgress=()=>{}}={}){
  const owner=accountScope();
  // One text export replaces thousands of empty per-page network requests.
  await saveOffline([b.file,b.cover],{signal,onProgress});
  checkScope(owner);
  if(b.document){
    const cache=await caches.open(mediaCacheName());
    for(const path of [`/api/documents/${b.id}`,`/api/documents/${b.id}/export?format=json`]){
      checkScope(owner);signal?.throwIfAborted();onProgress(3,3);
      const response=await fetch(scopedURL(path),{signal,headers:accountHeaders()});
      if(!response.ok)throw Error('The PDF was saved, but its text snapshot could not be saved. Retry while connected.');
      const data=await response.clone().json();
      checkScope(owner);signal?.throwIfAborted();
      if(path.includes('/export')){
        for(const page of data.pages){checkScope(owner);await cache.put(scopedURL(`/api/documents/${b.id}/pages/${page.page}`),new Response(JSON.stringify(page),{headers:{'Content-Type':'application/json'}}));}
      }else await cache.put(scopedURL(path),response);
    }
  }
}
