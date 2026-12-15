let scope='guest';
try{const saved=JSON.parse(localStorage.getItem('midad-active-account')||'null');if(/^[a-f0-9]{32}$/.test(saved?.id))scope=saved.id;}catch{}
export const accountScope=()=>scope;
export const studyStorageKey=()=>scope==='guest'?'midad-prototype-v1':`midad-account-${scope}-study-v1`;
export const documentCatalogKey=()=>scope==='guest'?'midad-document-catalog':`midad-account-${scope}-catalog`;
export const mediaCacheName=()=>scope==='guest'?'midad-media-v1':`midad-media-account-${scope}`;
export const accountHeaders=()=>scope==='guest'?{}:{'X-Midad-Account':scope};
export function scopedURL(path){
  if(scope==='guest'||!String(path).startsWith('/api/'))return path;
  const url=new URL(path,location.origin);url.searchParams.set('account',scope);return url.pathname+url.search;
}
export async function tellWorkerScope(){
  if(typeof navigator==='undefined'||!navigator.serviceWorker?.controller)return;
  let accountsEnabled=false;
  try{accountsEnabled=localStorage.getItem('midad-accounts-enabled')==='true';}catch{}
  await new Promise(resolve=>{
    const channel=new MessageChannel(),timer=setTimeout(resolve,2000);
    channel.port1.onmessage=()=>{clearTimeout(timer);resolve();channel.port1.close();};
    navigator.serviceWorker.controller.postMessage({type:'MIDAD_ACCOUNT',scope,accountsEnabled},[channel.port2]);
  });
}
export async function setAccountScope(id){scope=/^[a-f0-9]{32}$/.test(id)?id:'guest';await tellWorkerScope();}
if(typeof navigator!=='undefined')navigator.serviceWorker?.addEventListener('controllerchange',tellWorkerScope);
