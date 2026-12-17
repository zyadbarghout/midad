// One document per reader. Changing books releases the worker and any download.
let book,observer,active,version=0;
export function closeLeaf(nextId){
  ++version;
  observer?.disconnect();
  clearTimeout(book?.warmTimer);
  book?.background?.cancel();
  active?.cancel();
  if(book&&book.id!==nextId){
    book.controller.abort();
    book.task?.destroy().catch(()=>{});
    book=null;
  }
}

async function sourceBytes(source,signal,progress){
  // Cache only publisher files that match the independently indexed edition.
  const key=new Request(source.url,{credentials:'omit',referrerPolicy:'no-referrer'});
  let store;
  try{store=await caches.open('midad-scan-v1');}catch{}
  const saved=await store?.match(key).catch(()=>null);
  if(saved&&saved.headers.get('x-midad-sha')===source.sha256)return new Uint8Array(await saved.arrayBuffer());
  const response=await fetch(key,{signal});
  if(!response.ok)throw Error('HTTP '+response.status);
  const bytes=new Uint8Array(source.bytes),reader=response.body.getReader();
  let length=0;
  while(true){
    const {value,done}=await reader.read();
    if(done)break;
    bytes.set(value,length);length+=value.length;
    progress(Math.round(length*100/bytes.length));
  }
  if(length!==bytes.length)throw Error('Incomplete file');
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  if(Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')!==source.sha256)throw Error('Edition changed');
  if(store)store.put(key,new Response(bytes,{headers:{'Content-Type':'application/pdf','x-midad-sha':source.sha256}})).catch(()=>{});
  return bytes;
}

function acquire(pdf,id,source,progress){
  const item={id,neighbors:new Map(),controller:new AbortController(),progress};
  item.ready=(async()=>{
    const options=source?{data:await sourceBytes(source,item.controller.signal,n=>item.progress(n))}:{url:'./'+id+'.pdf'};
    if(item.controller.signal.aborted)throw new Error('Cancelled');
    item.task=pdf.getDocument({...options,isEvalSupported:false,wasmUrl:new URL('./pdfjs/wasm/',import.meta.url).href});
    return item.task.promise;
  })();
  return item;
}

function raster(page,width){
  const viewport=page.getViewport({scale:width/page.getViewport({scale:1}).width});
  const ratio=Math.min(Math.max(window.devicePixelRatio,1.8),2.5,3400/width,4800/viewport.height);
  const canvas=document.createElement('canvas');
  canvas.width=Math.floor(width*ratio);
  canvas.height=Math.floor(viewport.height*ratio);
  canvas.setAttribute('aria-hidden','true');
  const task=page.render({canvasContext:canvas.getContext('2d'),viewport,transform:[ratio,0,0,ratio,0,0]});
  return {canvas,task,width};
}

// Only rasterize neighbors from the already downloaded book. Keep this
// bounded on large scans and give navigation and zoom priority.
function warmNeighbors(item,doc,n,width,request){
  clearTimeout(item.warmTimer);
  item.background?.cancel();
  const neighbors=[n+1,n-1].filter(p=>p>=1&&p<=doc.numPages);
  for(const [key,value] of item.neighbors){
    if(!neighbors.includes(key)||value.width!==width)item.neighbors.delete(key);
  }
  if(width>1400)return;
  item.warmTimer=setTimeout(async()=>{
    for(const key of neighbors){
      if(request!==version)return;
      if(item.neighbors.has(key))continue;
      try{
        const page=await doc.getPage(key);
        if(request!==version)return;
        const {canvas,task}=raster(page,width);
        item.background=task;
        await task.promise;
        if(request!==version||item.background!==task)return;
        item.neighbors.set(key,{width,canvas});
        item.background=null;
      }catch{return;} // The foreground render retries normally.
    }
  },450);
}

function positionedText(layer,rows){
  const spans=[],width=layer.clientWidth,height=layer.clientHeight;
  for(const [text,x,y,w,h] of rows){
    if(w<=0||h<=0)continue;
    const span=document.createElement('span'),size=h*height/10000;
    span.textContent=text;span.dir='rtl';
    spans.push([span,width*w/10000]);
    span.style.cssText=`left:${x/100}%;top:${y/100}%;font:${size}px/1 sans-serif;transform:none`;
    layer.append(span,document.createTextNode(' '));
  }
  // Measure the actual fallback Arabic font, which can differ from canvas.
  const scales=spans.map(([span,target])=>target/Math.max(1,span.getBoundingClientRect().width));
  spans.forEach(([span],i)=>{span.style.transform='scaleX('+scales[i]+')';});
}

export function previewText(leaf,rows){
  if(!rows?.length||!leaf.querySelector('img'))return;
  const layer=document.createElement('div');layer.className='textLayer';
  leaf.querySelector('.textLayer')?.remove();leaf.append(layer);positionedText(layer,rows);
}

// Some Archive OCR PDFs store logical RTL glyphs, then PDF.js applies a
// second bidi pass. Detect direction across the page, preserving Latin runs.
export function reversedOCR(samples){
  const words=samples.join(' ').normalize('NFKD').replace(/\p{M}/gu,'').match(/[ء-ي]+/g)||[];
  const common=new Set('من في على الى عن كان الله قال رضي عنه صلى وسلم كتاب هذا النبي رسول حدثنا ابن هو انها الذي عليه بن مع'.split(' '));
  const score=s=>Number(common.has(s));
  return words.reduce((n,w)=>n+score([...w].reverse().join(''))-score(w),0)>1;
}
function repairText(layer){
  const spans=Array.from(layer.querySelectorAll('span[role="presentation"]'));
  if(!reversedOCR(spans.map(s=>s.textContent)))return;
  for(const span of spans){
    if(span.dir==='rtl')span.textContent=[...span.textContent].reverse().join('');
    span.after(document.createTextNode(' '));
  }
}

export async function renderLeaf(id,number,element,onError,{source,progress=()=>{},ready=()=>{},visible=()=>{},positions}={}){
  closeLeaf(id);
  const request=version;
  try{
    const pdf=await import('./pdfjs/pdf.js');
    if(request!==version)return;
    pdf.GlobalWorkerOptions.workerSrc=new URL('./pdfjs/pdf.worker.js',import.meta.url).href;
    book??=acquire(pdf,id,source,progress);
    book.progress=progress;
    const doc=await book.ready;
    if(request!==version)return;
    const page=await doc.getPage(number);
    if(request!==version)return;
    const rows=positions?await positions:null;
    const content=rows?.length?null:page.getTextContent();
    content?.catch(()=>{});
    if(request!==version)return;
    let width=0;
    async function paint(){
      if(request!==version||!element.clientWidth||element.clientWidth===width)return;
      width=element.clientWidth;
      const scale=width/page.getViewport({scale:1}).width;
      const viewport=page.getViewport({scale});
      const layer=document.createElement('div');
      layer.className='textLayer';
      layer.style.setProperty('--total-scale-factor',scale);
      layer.style.setProperty('--scale-factor',scale);
      active?.cancel();
      const cached=book.neighbors.get(number);
      const {canvas,task}=cached?.width===width?cached:raster(page,width);
      active=task;
      try{
        await task?.promise;
        if(request!==version||active!==task)return;
        element.style.aspectRatio=viewport.width+' / '+viewport.height;
        element.replaceChildren(canvas,layer);
        // Keep OCR span construction and font measurement off the turn.
        const turning=visible();
        if(source)warmNeighbors(book,doc,number,width,request);
        if(turning)await turning;
        if(request!==version||active!==task)return;
        if(rows?.length)positionedText(layer,rows);
        else{
          await new pdf.TextLayer({textContentSource:await content,container:layer,viewport}).render();
          if(source)repairText(layer);
        }
        if(request===version&&active===task)ready(layer);
      }catch(error){
        if(request===version&&active===task&&error.name!=='RenderingCancelledException')onError(error);
      }
    }
    observer=new ResizeObserver(()=>paint().catch(onError));
    observer.observe(element);
    await paint();
  }catch(error){if(request===version){closeLeaf();onError(error);}}
}
