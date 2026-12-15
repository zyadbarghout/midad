// Hosted PDF processing happens in this browser; originals and results persist
// in the authenticated website. No local machine or inference server is needed.
import {accountScope,accountHeaders,scopedURL} from './account-scope.js';
import {getEdition} from './editions.js';
import {runtime} from './runtime.js';

let pdfLibrary,ocrWorker,ocrLanguage,ocrQueue=Promise.resolve(),progress=()=>{};
const openPDFs=new Map(),jobs=new Map(),preparing=new Map();
export function cancelBrowserJobs(){for(const job of jobs.values())job.controller.abort();}
const pdfjs=()=>pdfLibrary??=import('./vendor/pdfjs/build/pdf.mjs').then(pdf=>{pdf.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdfjs/build/pdf.worker.mjs',import.meta.url).href;return pdf;});
const active=owner=>{if(owner!==accountScope())throw new DOMException('The active account changed.','AbortError');};
const notify=()=>{document.getElementById('document-tools')?.dispatchEvent(new Event('midad:page-text-ready',{bubbles:true}));document.getElementById('document-tools')?.dispatchEvent(new Event('midad:extraction-refresh'));};
async function openPDF(book){
  const owner=accountScope(),key=owner+'|'+book.id;
  if(!openPDFs.has(key)){
    const pending=pdfjs().then(pdf=>pdf.getDocument({url:scopedURL(book.file),httpHeaders:accountHeaders(),withCredentials:true,cMapUrl:new URL('./vendor/pdfjs/cmaps/',import.meta.url).href,cMapPacked:true,standardFontDataUrl:new URL('./vendor/pdfjs/standard_fonts/',import.meta.url).href}).promise);
    openPDFs.set(key,pending);pending.catch(()=>openPDFs.delete(key));
    if(openPDFs.size>3){const oldest=openPDFs.keys().next().value;if(oldest!==key){openPDFs.get(oldest).then(pdf=>pdf.loadingTask.destroy()).catch(()=>{});openPDFs.delete(oldest);}}
  }return openPDFs.get(key);
}
export async function inspectPDF(file,{signal,onProgress=()=>{}}={}){
  const max=runtime.limits.file||25*1024*1024;if(file.size>max)throw Error('This website accepts PDFs up to '+Math.floor(max/1048576)+' MB. Choose a smaller edition.');
  signal?.throwIfAborted();onProgress('Checking PDF pages…');const pdf=await (await pdfjs()).getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;
  try{
    if(pdf.numPages>(runtime.limits.pages||1000))throw Error('This website accepts up to '+(runtime.limits.pages||1000)+' pages per PDF.');
    const page=await pdf.getPage(1),viewport=page.getViewport({scale:1}),canvas=document.createElement('canvas'),small=page.getViewport({scale:Math.min(1,320/viewport.width)});canvas.width=Math.ceil(small.width);canvas.height=Math.ceil(small.height);
    await page.render({canvasContext:canvas.getContext('2d'),viewport:small}).promise;const thumbnail=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.75));canvas.width=canvas.height=0;
    const outline=[];async function walk(items,level=0){for(const item of items||[]){if(outline.length>=200)break;try{const dest=typeof item.dest==='string'?await pdf.getDestination(item.dest):item.dest;const number=dest?.[0]!==undefined?(Number.isInteger(dest[0])?dest[0]+1:await pdf.getPageIndex(dest[0])+1):null;if(number)outline.push({title:item.title,page:number,level});}catch{}if(level<8)await walk(item.items,level+1);}}
    await walk(await pdf.getOutline());signal?.throwIfAborted();return {pages:pdf.numPages,outline,thumbnail};
  }finally{await pdf.loadingTask.destroy();}
}
async function upload(form,options,send){
  const file=form.get('file'),metadata=await inspectPDF(file,{signal:options.signal});
  form.set('pages',String(metadata.pages));form.set('outline',JSON.stringify(metadata.outline));if(metadata.thumbnail)form.set('thumbnail',metadata.thumbnail,'cover.jpg');
  const result=await send('',{...options,body:form});return result;
}
export async function importOnlinePDF(result,{signal,onProgress=()=>{}}={},send){
  const owner=accountScope();onProgress('Downloading the source PDF…');const response=await fetch(scopedURL(result.download_url),{headers:accountHeaders(),signal});
  if(!response.ok){const error=await response.json().catch(()=>({}));throw Error(error.detail||'The source PDF could not be downloaded.');}
  const reader=response.body.getReader(),chunks=[];let size=0;
  try{while(true){signal?.throwIfAborted();const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>(runtime.limits.file||25*1048576))throw Error('This source PDF exceeds the website’s 25 MB limit. Choose a smaller edition.');chunks.push(value);onProgress(`Downloading source PDF: ${(size/1048576).toFixed(1)} MB…`);}}finally{await reader.cancel().catch(()=>{});}
  active(owner);const file=new File(chunks,(result.book.title||result.book.id)+'.pdf',{type:'application/pdf'}),form=new FormData();form.set('file',file);form.set('language','ara+eng');form.set('source_id',result.book.id);form.set('title',result.book.title);onProgress('Checking and saving your private copy…');return upload(form,{signal,method:'POST'},send);
}
async function ensureBundled(id,options,send){
  const book=getEdition(id);if(!book||book.uploaded)throw Error('This edition is unavailable.');
  const response=await fetch(book.file,{signal:options.signal});if(!response.ok)throw Error('The sample PDF could not load.');
  const form=new FormData();form.set('file',new File([await response.blob()],id+'.pdf',{type:'application/pdf'}));form.set('title',book.title);form.set('language','ara+eng');form.set('bundled_id',id);
  return upload(form,{...options,method:'POST'},send);
}
function wordsFromOCR(data,width,height){
  const result=[];
  for(const block of data.blocks||[])for(const paragraph of block.paragraphs||[])for(const line of paragraph.lines||[])for(const word of line.words||[]){
    const b=word.bbox;if(!word.text?.trim()||!b)continue;const x=Math.max(0,b.x0)/width,y=Math.max(0,b.y0)/height,right=Math.min(width,b.x1)/width,bottom=Math.min(height,b.y1)/height;
    if(right>x&&bottom>y)result.push({text:word.text.slice(0,1000),direction:/[\u0600-\u06ff]/.test(word.text)?'rtl':'ltr',rect:{x,y,w:right-x,h:bottom-y}});
  }return result.slice(0,5000);
}
async function recognize(canvas,language,onProgress,signal){
  let release;const previous=ocrQueue;ocrQueue=new Promise(resolve=>release=resolve);await previous;
  let rejectJob,timer;const interrupted=new Promise((_,reject)=>rejectJob=reject);
  const cancel=()=>rejectJob(signal?.reason||new DOMException('Recognition cancelled.','AbortError'));
  signal?.addEventListener('abort',cancel,{once:true});
  try{
    signal?.throwIfAborted();progress=onProgress;
    timer=setTimeout(()=>rejectJob(Error('Recognition took more than two minutes. Try a smaller page, add a transcription, or retry on a faster device.')),120000);
    const lang=language==='eng'?'eng':language==='ara'?'ara':'ara+eng';
    if(ocrWorker&&ocrLanguage!==lang){await ocrWorker.terminate();ocrWorker=null;}
    if(!ocrWorker){const {default:{createWorker}}=await import('./vendor/tesseract/tesseract.esm.min.js');const base=new URL('./vendor/tesseract/',import.meta.url).href;onProgress('Loading Arabic / English recognition on this device…');const pending=createWorker(lang,1,{workerPath:base+'worker.min.js',corePath:base,langPath:base.slice(0,-1),workerBlobURL:false,errorHandler:error=>rejectJob(Error('Recognition could not load. Reconnect and retry: '+String(error))),logger:event=>progress(event.status==='recognizing text'?`Recognizing page: ${Math.round(event.progress*100)}%`:'Preparing recognition: '+event.status)});try{ocrWorker=await Promise.race([pending,interrupted]);}catch(error){pending.then(worker=>worker.terminate()).catch(()=>{});throw error;}ocrLanguage=lang;}
    signal?.throwIfAborted();await ocrWorker.setParameters({preserve_interword_spaces:'1'});
    const {data}=await Promise.race([ocrWorker.recognize(canvas,{}, {blocks:true,text:true}),interrupted]);signal?.throwIfAborted();return {text:data.text.trim(),confidence:data.confidence,layout:{version:1,engine:'browser-tesseract',spans:wordsFromOCR(data,canvas.width,canvas.height)}};
  }catch(error){const failed=ocrWorker;ocrWorker=null;ocrLanguage=null;failed?.terminate().catch(()=>{});throw error;}
  finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);progress=()=>{};release();}
}
export async function prepareBrowserPage(id,page,{signal,onProgress=()=>{},force=false,needLayout=false}={},send){
  const owner=accountScope(),key=owner+'|'+id+'|'+page;
  if(preparing.has(key))return preparing.get(key);
  const promise=(async()=>{
    const base='/'+id+'/pages/'+page;const [doc,current]=await Promise.all([send('/'+id,{signal}),send(base,{signal})]);
    if(!force&&current.source!=='pending'&&(!needLayout||current.layout?.spans?.length))return current;
    const book=getEdition(id)||{id,file:'/api/documents/'+id+'/file'},pdf=await openPDF(book),pdfPage=await pdf.getPage(page);signal?.throwIfAborted();active(owner);
    onProgress('Reading the PDF text layer…');const native=await pdfPage.getTextContent(),text=native.items.map(i=>(i.str||'')+(i.hasEOL?'\n':' ')).join('').trim();
    const usable=text.replace(/\s/g,'').length>=5&&!/[\ufffd\ue000-\uf8ff]/.test(text);let result;
    if(usable&&!force)result={text,layout:{spans:[]},source:'embedded',engine:'PDF.js embedded text',confidence:null};
    else{
      const start=performance.now(),normal=pdfPage.getViewport({scale:1}),scale=Math.min(3,2600/Math.max(normal.width,normal.height)),viewport=pdfPage.getViewport({scale}),canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
      try{await pdfPage.render({canvasContext:canvas.getContext('2d'),viewport}).promise;result={...await recognize(canvas,doc.language,onProgress,signal),source:'ocr',engine:'Tesseract.js 7 on device',processing_seconds:(performance.now()-start)/1000};}finally{canvas.width=canvas.height=0;pdfPage.cleanup();}
    }
    if(result.text.length>50000)throw Error('This page contains too much text. Split the PDF into smaller pages.');active(owner);signal?.throwIfAborted();onProgress('Saving page text and selectable words…');
    const saved=await send(base+'/recognized',{method:'PUT',signal,body:JSON.stringify({revision:current.revision,...result,force})});notify();return saved;
  })();preparing.set(key,promise);try{return await promise;}finally{preparing.delete(key);}
}
function decorate(doc){const job=jobs.get(accountScope()+'|'+doc.id);return job?{...doc,status:'processing',job_active:true,active_page:job.page,extraction_job:{scope:'book',engine:'browser'}}:doc;}
async function startBook(id,settings,send){
  const owner=accountScope(),key=owner+'|'+id;if(jobs.has(key))return decorate(await send('/'+id));
  const doc=await send('/'+id),controller=new AbortController(),job={controller,page:settings.page||1};jobs.set(key,job);
  const run=async()=>{let failure='';try{const start=settings.page||1,end=settings.page||doc.pages;for(let page=start;page<=end;page++){active(owner);controller.signal.throwIfAborted();job.page=page;notify();await prepareBrowserPage(id,page,{signal:controller.signal,force:!!settings.force_ocr,onProgress:text=>{const label=document.getElementById('ocr-job-detail');if(label)label.textContent=`Page ${page}/${doc.pages}: ${text}`;}},send);}}catch(error){if(error.name!=='AbortError'){failure=error.message;const label=document.getElementById('ocr-job-detail');if(label)label.textContent=error.message;}}finally{jobs.delete(key);if(owner===accountScope())await send('/'+id+'/pause',{method:'POST'}).catch(()=>{});notify();if(failure)window.dispatchEvent(new CustomEvent('midad:processing-error',{detail:failure}));}};
  run();return decorate(doc);
}
export async function browserDocumentRequest(path,options,send){
  const method=options.method||'GET';
  if(path===''&&method==='POST'&&options.body instanceof FormData)return upload(options.body,options,send);
  const bundled=path.match(/^\/bundled\/([\w-]+)$/);if(bundled&&method==='POST'){const result=await ensureBundled(bundled[1],options,send);if(options.body&&!JSON.parse(options.body).extract)return result;await startBook(result.document.id,{},send);return result;}
  const prepare=path.match(/^\/([\w-]+)\/pages\/(\d+)\/prepare$/);if(prepare&&method==='POST')return prepareBrowserPage(prepare[1],Number(prepare[2]),{signal:options.signal,needLayout:true,onProgress:text=>{const label=document.getElementById('pdf-word-status');if(label)label.textContent=text;}},send);
  const process=path.match(/^\/([\w-]+)\/process$/);if(process&&method==='POST')return startBook(process[1],JSON.parse(options.body||'{}'),send);
  const pause=path.match(/^\/([\w-]+)\/pause$/);if(pause&&method==='POST')jobs.get(accountScope()+'|'+pause[1])?.controller.abort();
  const result=await send(path,options);if(method==='GET'){if(path==='')result.documents=result.documents.map(decorate);else if(/^\/[\w-]+$/.test(path))return decorate(result);else if(result.document)result.document=decorate(result.document);}return result;
}
