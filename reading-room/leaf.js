// Reuse a single document and release its worker when switching books.
let book,observer,active,version=0;
export function closeLeaf(nextId){
  ++version;
  observer?.disconnect();
  active?.cancel();
  if(book&&book.id!==nextId){book.task.destroy().catch(()=>{});book=null;}
}

export async function renderLeaf(id,number,element,onError){
  closeLeaf(id);
  const request=version;
  try{
    const pdf=await import('./pdfjs/pdf.js');
    if(request!==version)return;
    pdf.GlobalWorkerOptions.workerSrc=new URL('./pdfjs/pdf.worker.js',import.meta.url).href;
    book??={id,task:pdf.getDocument({url:'./'+id+'.pdf',isEvalSupported:false})};
    const doc=await book.task.promise;
    if(request!==version)return;
    const page=await doc.getPage(number);
    if(request!==version)return;
    const content=await page.getTextContent();
    if(request!==version)return;
    let width=0;
    async function paint(){
      if(request!==version||!element.clientWidth||element.clientWidth===width)return;
      width=element.clientWidth;
      const scale=width/page.getViewport({scale:1}).width;
      const viewport=page.getViewport({scale});
      const ratio=Math.min(Math.max(window.devicePixelRatio,1.6),2.5,3400/width);
      const canvas=document.createElement('canvas'),layer=document.createElement('div');
      canvas.width=Math.floor(width*ratio);
      canvas.height=Math.floor(viewport.height*ratio);
      canvas.setAttribute('aria-hidden','true');
      layer.className='textLayer';
      layer.style.setProperty('--total-scale-factor',scale);
      layer.style.setProperty('--scale-factor',scale);
      active?.cancel();
      const task=active=page.render({canvasContext:canvas.getContext('2d'),viewport,transform:[ratio,0,0,ratio,0,0]});
      try{
        await task.promise;
        if(request!==version||active!==task)return;
        element.replaceChildren(canvas,layer);
        await new pdf.TextLayer({textContentSource:content,container:layer,viewport}).render();
      }catch(error){
        if(request===version&&active===task&&error.name!=='RenderingCancelledException')onError(error);
      }
    }
    observer=new ResizeObserver(()=>paint().catch(onError));
    observer.observe(element);
    await paint();
  }catch(error){if(request===version){closeLeaf();onError(error);}}
}