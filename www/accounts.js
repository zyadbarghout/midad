import {runtime,configureRuntime} from './runtime.js';
import {accountScope,setAccountScope,accountHeaders,documentCatalogKey,studyStorageKey} from './account-scope.js';
import {saveState,validateState,escapeHTML as esc,blankState} from './state.js';
import {setDocuments} from './editions.js';

export const accountInfo={user:null,enabled:false,online:true,status:'',conflict:false};
let syncing=false,again=false,suppress=false,timer=null;
const marker=kind=>`midad-account-${accountScope()}-${kind}`;
const revision=()=>Number(localStorage.getItem(marker('revision'))||0);
const changed=()=>window.dispatchEvent(new Event('midad:account-status'));
const status=text=>{accountInfo.status=text;changed();};
async function request(path,options={}){
  const owner=accountScope();
  const response=await fetch('/api/account'+path,{...options,headers:{'Content-Type':'application/json',...accountHeaders(),...options.headers}});
  const body=await response.json().catch(()=>({}));
  if(owner!==accountScope())throw new DOMException('The active account changed. Reload Midad.','AbortError');
  if(!response.ok)throw Object.assign(Error(body.detail||'Your account service is unavailable.'),{status:response.status});
  return body;
}
function remember(user){
  accountInfo.user=user;
  if(user)localStorage.setItem('midad-active-account',JSON.stringify(user));else localStorage.removeItem('midad-active-account');
}
function loadCatalog(){
  if(accountInfo.enabled&&!accountInfo.user){setDocuments([],false);return;}
  try{setDocuments(JSON.parse(localStorage.getItem(documentCatalogKey())||'[]'),false);}catch{setDocuments([],false);}
}
function putLocal(snapshot){suppress=true;try{if(!saveState(validateState(snapshot)))throw Error('Browser storage could not save the account copy. Export a backup before continuing.');}finally{suppress=false;}}

export async function syncAccountStudy(force=false){
  if(!accountInfo.user||accountInfo.conflict&&!force)return;
  if(syncing){again=true;return;}
  if(localStorage.getItem(marker('dirty'))!=='true'&&!force)return;
  syncing=true;const scope=accountScope(),snapshot=localStorage.getItem(studyStorageKey());
  try{
    status('Saving study data to your account…');
    const result=await request('/study',{method:'PUT',body:JSON.stringify({revision:revision(),state:validateState(JSON.parse(snapshot||'null'))})});
    if(scope!==accountScope())return;
    localStorage.setItem(marker('revision'),String(result.revision));
    if(localStorage.getItem(studyStorageKey())===snapshot)localStorage.removeItem(marker('dirty'));else again=true;
    accountInfo.online=true;accountInfo.conflict=false;status('Library, notes and progress are linked to your account.');
  }catch(error){
    if(scope!==accountScope())return;
    if(error.status===409){accountInfo.conflict=true;status(error.message);}
    else{accountInfo.online=false;status(error.status===401?'Sign in again to save to the service. Your device copy is retained.':'Changes are saved on this device. Account saving will retry when the service is available.');}
  }finally{syncing=false;if(again){again=false;if(!accountInfo.conflict)setTimeout(()=>syncAccountStudy(),500);}}
}
async function loadServerStudy(){
  const remote=await request('/study'),dirty=localStorage.getItem(marker('dirty'))==='true';
  if(dirty&&remote.revision!==revision()){accountInfo.conflict=true;status('Both this device and the service have changes. Choose which study copy to keep below.');return;}
  if(!dirty&&remote.state){putLocal(remote.state);localStorage.setItem(marker('revision'),String(remote.revision));}
  else if(!remote.state){localStorage.setItem(marker('revision'),String(remote.revision));if(!localStorage.getItem(studyStorageKey()))putLocal(blankState());localStorage.setItem(marker('dirty'),'true');}
  await syncAccountStudy();if(!dirty&&remote.state)status('Study data loaded from your account.');
}

export async function initializeAccount(){
  let cached=null,sessionLoaded=false;try{cached=JSON.parse(localStorage.getItem('midad-active-account')||'null');accountInfo.enabled=localStorage.getItem('midad-accounts-enabled')==='true';}catch{}
  try{
    if(localStorage.getItem('midad-logout-pending')){const logout=await fetch('/api/account/logout',{method:'POST'});if(!logout.ok)throw Error('Sign-out is waiting for the service.');localStorage.removeItem('midad-logout-pending');cached=null;}
    const response=await fetch('/api/account/session',{signal:AbortSignal.timeout(5000)});if(!response.ok)throw Error('Account service unavailable.');
    const data=await response.json();configureRuntime(data);accountInfo.enabled=data.enabled;localStorage.setItem('midad-accounts-enabled',String(data.enabled));remember(data.user);
    await setAccountScope(data.user?.id);loadCatalog();
    sessionLoaded=true;
    if(data.user)await loadServerStudy();
  }catch(error){
    if(error.name==='AbortError')return;
    accountInfo.online=false;
    // Storage can be disabled or full before startup. Keep reading available;
    // loadState displays the existing recovery warning without overwriting data.
    if(!sessionLoaded){
      try{remember(cached);}catch{accountInfo.user=cached;}
      await setAccountScope(cached?.id);loadCatalog();
    }
    status(accountInfo.user?'Offline · using the last signed-in account on this device.':'The account service is unavailable. Start Midad to sign in.');
  }
}

window.addEventListener('midad:state-saved',()=>{
  if(suppress||!accountInfo.user)return;
  localStorage.setItem(marker('dirty'),'true');clearTimeout(timer);timer=setTimeout(()=>syncAccountStudy(),800);
});
window.addEventListener('online',async()=>{
  if(localStorage.getItem('midad-logout-pending')){try{const response=await fetch('/api/account/logout',{method:'POST'});if(response.ok)localStorage.removeItem('midad-logout-pending');}catch{}return;}
  syncAccountStudy();
});

export function accountPage(){
  if(runtime.auth==='chatgpt')return hostedAccountPage();
  if(accountInfo.user)return `<div class="page-heading"><div class="eyebrow">YOUR MIDAD ACCOUNT</div><h1>Welcome, ${esc(accountInfo.user.name)}.</h1><p>@${esc(accountInfo.user.username)} · Account on this Midad service</p></div><section class="wide-panel account-panel"><h2>Your library stays with your account.</h2><p>Books, extracted text and corrections are kept in your account's library. Notes, highlights, favorites and reading positions save to this device and the account service. Download PDFs for reading when the service is unavailable.</p><p id="account-status" role="status">${esc(accountInfo.status)}</p><div id="account-conflict" ${accountInfo.conflict?'':'hidden'}><p>Choose the study copy to keep. Export a backup in Settings before replacing a copy.</p><button id="account-keep-local" class="btn btn-outline">Keep this device's study data</button><button id="account-keep-server" class="btn btn-outline">Use the service's study data</button></div><div class="edition-actions"><a href="#discover" class="btn btn-dark">Find books</a><button id="account-sync" class="btn btn-outline">Save now</button><a href="#settings" class="btn btn-outline">Backups & settings</a><button id="account-logout" class="btn btn-outline">Sign out</button></div><p class="reader-help">${runtime.deployment==='server'?'This account is hosted by this Midad website. Sign in on another device to access your saved library and synced study data.':'This account is hosted by your local Midad service. It is not an internet cloud account.'} Keep your password and export backups; email password recovery is not available.</p></section>`;
  return `<div class="page-heading"><div class="eyebrow">YOUR OWN READING SPACE</div><h1>A library that belongs to you.</h1><p>Create an account to keep your books, notes and progress together.</p></div><div class="account-forms"><section class="wide-panel"><h2>Sign in</h2><form id="account-login"><label>Username<input name="username" autocomplete="username" required minlength="3" maxlength="40"></label><label>Password<input name="password" type="password" autocomplete="current-password" required minlength="10" maxlength="200"></label><button class="btn btn-dark">Sign in</button></form></section><section class="wide-panel"><h2>Create an account</h2><form id="account-register"><label>Your name<input name="name" autocomplete="name" required maxlength="80"></label><label>Username<input name="username" autocomplete="username" required minlength="3" maxlength="40" pattern="[a-zA-Z0-9][a-zA-Z0-9_.-]{2,39}" placeholder="Letters, numbers, dots or hyphens"></label><label>Password<input name="password" type="password" autocomplete="new-password" required minlength="10" maxlength="200"></label>${!accountInfo.enabled?'<label class="account-copy"><input name="include_existing" type="checkbox" checked> Copy the existing shared library and this browser’s study data into my account</label>':''}${runtime.registration==='invite'?'<label>Invitation code<input name="invite_code" type="password" autocomplete="off" required maxlength="256"></label>':''}<button class="btn btn-dark">Create account</button></form></section></div><p id="account-status" role="status">${esc(accountInfo.status)}</p><p class="reader-help">${runtime.deployment==='server'?'Accounts and libraries are stored privately on this Midad server. An invitation code is required.':"Accounts live on this computer's Midad service."} Passwords are stored as salted password hashes. Your account protects access to your private library.</p>`;
}

export function mountAccount({getState,onChange,notice}){
  const events=new AbortController(),signal=events.signal,$=id=>document.getElementById(id);
  const on=(id,type,fn)=>$(id)?.addEventListener(type,fn,{signal});
  const drawStatus=()=>{if($('account-status'))$('account-status').textContent=accountInfo.status;if($('account-conflict'))$('account-conflict').hidden=!accountInfo.conflict;};
  window.addEventListener('midad:account-status',drawStatus,{signal});
  for(const action of ['login','register'])on('account-'+action,'submit',async event=>{
    event.preventDefault();const form=event.target,button=form.querySelector('button');button.disabled=true;
    const data=Object.fromEntries(new FormData(form)),adopt=data.include_existing==='on',legacy=adopt?structuredClone(getState()):null;data.include_existing=adopt;
    try{
      const result=await fetch('/api/account/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}).then(async r=>{const body=await r.json();if(!r.ok)throw Error(body.detail||'Sign-in failed.');return body;});
      if(signal.aborted)return;
      clearTimeout(timer);localStorage.removeItem('midad-logout-pending');accountInfo.conflict=false;accountInfo.enabled=true;accountInfo.online=true;localStorage.setItem('midad-accounts-enabled','true');
      const old=localStorage.getItem('midad-prototype-v1');if(old&&!localStorage.getItem('midad-legacy-study-before-accounts'))localStorage.setItem('midad-legacy-study-before-accounts',old);
      localStorage.removeItem('midad-prototype-v1');localStorage.removeItem('midad-document-catalog');remember(result.user);await setAccountScope(result.user.id);setDocuments([],false);loadCatalog();
      if(legacy){putLocal(legacy);localStorage.setItem(marker('dirty'),'true');localStorage.setItem(marker('revision'),'0');}
      await loadServerStudy();await onChange();notice('Signed in to your Midad account.');
    }catch(error){status(error.message);if(!signal.aborted)button.disabled=false;}
  });
  on('account-sync','click',()=>syncAccountStudy());
  on('account-logout','click',async()=>{
    await syncAccountStudy();
    if(runtime.auth==='chatgpt'){
      clearTimeout(timer);remember(null);await setAccountScope('guest');setDocuments([],false);
      window.location.assign('/signout-with-chatgpt?return_to='+encodeURIComponent('/index.html#account'));return;
    }
    try{await request('/logout',{method:'POST'});}catch{localStorage.setItem('midad-logout-pending','true');}
    clearTimeout(timer);remember(null);await setAccountScope('guest');accountInfo.conflict=false;setDocuments([],false);status('Signed out. Account downloads remain on this device for your next sign-in.');await onChange();
  });
  on('account-keep-server','click',async()=>{try{const remote=await request('/study');putLocal(remote.state||blankState());localStorage.setItem(marker('revision'),String(remote.revision));localStorage.removeItem(marker('dirty'));accountInfo.conflict=false;status('Loaded the service copy.');await onChange();}catch(error){status(error.message);}});
  on('account-keep-local','click',async()=>{try{const remote=await request('/study');localStorage.setItem(marker('revision'),String(remote.revision));accountInfo.conflict=false;await syncAccountStudy(true);}catch(error){status(error.message);}});
  on('account-delete-data','click',async()=>{
    const confirm=$('account-delete-confirm')?.value;
    if(confirm!=='DELETE MY MIDAD DATA'){notice('Type DELETE MY MIDAD DATA to confirm.');return;}
    $('account-delete-data').disabled=true;
    try{
      const owner=accountScope();(await import('./browser-documents.js')).cancelBrowserJobs();
      clearTimeout(timer);await request('/data',{method:'DELETE',body:JSON.stringify({confirm})});
      await caches.delete(mediaCacheNameFor(owner));
      for(const key of Object.keys(localStorage))if(key.startsWith('midad-account-'+owner+'-'))localStorage.removeItem(key);
      location.reload();
    }catch(error){status(error.message);$('account-delete-data').disabled=false;}
  });
  on('account-restore-library','click',async()=>{
    const file=$('account-library-file')?.files[0];if(!file){notice('Choose a Midad website library ZIP backup.');return;}
    $('account-restore-library').disabled=true;
    try{
      const result=await (await import('./library-restore.js')).restoreLibrary(file,{onProgress:text=>{$('account-restore-status').textContent=text;}});
      if(result.state&&$('account-restore-study').checked){
        const remote=await request('/study'),saved=await request('/study',{method:'PUT',body:JSON.stringify({revision:remote.revision,state:result.state})});
        putLocal(result.state);localStorage.setItem(marker('revision'),String(saved.revision));localStorage.removeItem(marker('dirty'));accountInfo.conflict=false;
      }
      await onChange();notice('Library restored. Your original PDFs, text and saved study copy are available.');
    }catch(error){$('account-restore-status').textContent=error.message+' Saved files are retained; you can resume this backup.';$('account-restore-library').disabled=false;}
  });
  return()=>events.abort();
}

const mediaCacheNameFor=owner=>'midad-media-account-'+owner;
function hostedAccountPage(){
  if(!accountInfo.user)return `<div class="page-heading"><div class="eyebrow">YOUR PRIVATE STUDY SPACE</div><h1>Your books, on every device.</h1><p>Sign in with ChatGPT to save PDFs, highlights, notes and reading progress in your private Midad library.</p></div><section class="wide-panel"><h2>One sign-in for your library.</h2><p>Midad uses your ChatGPT sign-in. There is no separate Midad password to remember or recover.</p><a class="btn btn-dark" href="/signin-with-chatgpt?return_to=%2Findex.html%23account" target="_top">Sign in with ChatGPT</a><p id="account-status" role="status">${esc(accountInfo.status)}</p></section>`;
  return `<div class="page-heading"><div class="eyebrow">YOUR MIDAD ACCOUNT</div><h1>Welcome, ${esc(accountInfo.user.name)}.</h1><p>${esc(accountInfo.user.username)}</p></div><section class="wide-panel account-panel"><h2>Your library stays with you.</h2><p>PDFs, recognized text and corrections are stored privately in your account. Notes, highlights, bookmarks and reading positions save here and sync to your other devices.</p><p id="account-status" role="status">${esc(accountInfo.status)}</p><div id="account-conflict" ${accountInfo.conflict?'':'hidden'}><p>Two devices have changes. Export a study backup in Settings before choosing which copy to keep.</p><button id="account-keep-local" class="btn btn-outline">Keep this device's study data</button><button id="account-keep-server" class="btn btn-outline">Use the website's study data</button></div><div class="edition-actions"><a class="btn btn-dark" href="#library">Open my library</a><button id="account-sync" class="btn btn-outline">Save now</button><a class="btn btn-outline" href="#settings">Settings & study backup</a><a class="btn btn-outline" href="${scopedAccountBackup()}" download>Download complete library backup</a><button id="account-logout" class="btn btn-outline">Sign out</button></div></section><section class="wide-panel"><h2>Available on this website</h2><ul><li>Upload PDFs up to 25 MB / 1,000 pages each; up to 100 books and 1 GB in your private library.</li><li>Select PDF text, highlight scans after recognition, link notes, correct text and mark it reviewed.</li><li>Recognize Arabic and English pages on your device. Whole-book processing continues while this tab stays open; resume later from saved pages.</li><li>Listen with installed device voices, optional online system voices, hosted VoiceTut, or available recorded audio. Voice availability and hosted queues vary.</li><li>Search recognized text, create quotation quizzes and review checked flashcards with a spaced schedule.</li><li>Save books for offline use. Browser storage can be cleared, so keep a backup.</li></ul><p class="reader-help">Historical Arabic OCR and synthetic pronunciation need checking against the source. Highlights are saved in Midad; the original PDF is unchanged. This site does not run the desktop GPU models or local AI.</p></section>${libraryRestorePanel()}<details class="wide-panel"><summary>Delete my Midad data</summary><p>Download a complete library backup first. This permanently deletes your PDFs, recognized text, corrections, notes and progress from this website and clears this device's account copy. Other devices may retain offline copies. Your ChatGPT account is unaffected.</p><label>Type DELETE MY MIDAD DATA<input id="account-delete-confirm" autocomplete="off"></label><button id="account-delete-data" class="btn btn-outline">Permanently delete my Midad data</button></details>`;
}
function scopedAccountBackup(){return '/api/library/backup?account='+encodeURIComponent(accountScope());}
function libraryRestorePanel(){return `<details class="wide-panel"><summary>Restore a website library backup</summary><p>Choose a complete ZIP downloaded from this website. Restore into an empty library, or resume the same backup after an interruption. Existing saved page work is kept.</p><label>Library ZIP<input id="account-library-file" type="file" accept="application/zip,.zip"></label><label class="account-copy"><input id="account-restore-study" type="checkbox" checked> Restore the backup's notes, highlights and progress, replacing this account's study copy.</label><button id="account-restore-library" class="btn btn-outline">Restore library backup</button><p id="account-restore-status" role="status"></p><p class="reader-help">Website ZIP backups are supported here. The desktop SQLite backup is a different format. Keep this tab open during restoration; original PDFs must fit the website's 25 MB limit.</p></details>`;}
