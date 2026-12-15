import {normalizedRect} from './annotations.js';

// PDF.js already gives accurate text positions for digital PDFs. Preserve them
// rather than treating the rendered page as a single bitmap.
export async function renderWordLayer({page,canvas,layer,pdfjs,signal}){
  cancelWordLayer(layer);const version=layer._textVersion,width=parseFloat(canvas.style.width),natural=page.getViewport({scale:1});
  const viewport=page.getViewport({scale:width/natural.width});
  const content=await page.getTextContent();if(signal?.aborted||layer._textVersion!==version)return;
  layer.style.setProperty('--scale-factor',String(viewport.scale));
  layer.style.setProperty('--total-scale-factor',String(viewport.scale));
  layer.style.width=viewport.width+'px';layer.style.height=viewport.height+'px';
  if(!content.items.some(item=>item.str?.trim()))return false;
  layer.classList.remove('ocr-word-layer');layer.dataset.source='embedded';
  const textLayer=new pdfjs.TextLayer({textContentSource:content,container:layer,viewport});
  layer._textTask=textLayer;const cancel=()=>textLayer.cancel();
  signal?.addEventListener('abort',cancel,{once:true});
  try{await textLayer.render();}finally{signal?.removeEventListener('abort',cancel);}
  return true;
}

export function renderOCRLayer({layout,canvas,layer}){
  cancelWordLayer(layer);layer.classList.add('ocr-word-layer');layer.dataset.source='ocr';
  const width=parseFloat(canvas.style.width),height=parseFloat(canvas.style.height);
  layer.style.width=width+'px';layer.style.height=height+'px';
  const context=document.createElement('canvas').getContext('2d');
  for(const item of layout?.spans||[]){
    const r=item.rect;
    if(!r||![r.x,r.y,r.w,r.h].every(Number.isFinite)||r.w<=0||r.h<=0||r.x<0||r.y<0||r.x+r.w>1.000001||r.y+r.h>1.000001||typeof item.text!=='string')continue;
    const word=document.createElement('span'),size=Math.max(2,r.h*height*.9),font=`${size}px sans-serif`;
    context.font=font;const measured=context.measureText(item.text).width||1;
    word.textContent=item.text;word.dir=item.direction==='rtl'?'rtl':'ltr';word.dataset.ocrText='';
    word.style.cssText=`left:${r.x*100}%;top:${r.y*100}%;font:${font};height:${r.h*height}px;transform:scaleX(${r.w*width/measured});`;
    layer.append(word,document.createTextNode(' '));
  }
  return layer.querySelectorAll('span').length;
}

export function cancelWordLayer(layer){layer._textVersion=Symbol();layer._textTask?.cancel();layer._textTask=null;layer.replaceChildren();delete layer.dataset.source;layer.classList.remove('ocr-word-layer');}

export function scanSelection(layer,selection=window.getSelection()){
  if(!selection?.rangeCount||selection.isCollapsed)return null;
  const range=selection.getRangeAt(0);
  if(!layer.contains(range.startContainer)||!layer.contains(range.endContainer))return null;
  const bounds=layer.getBoundingClientRect();
  const rects=Array.from(range.getClientRects()).filter(r=>r.width>1&&r.height>1).map(r=>normalizedRect({x:(r.left-bounds.left)/bounds.width,y:(r.top-bounds.top)/bounds.height},{x:(r.right-bounds.left)/bounds.width,y:(r.bottom-bounds.top)/bounds.height})).filter(r=>r.w>0&&r.h>0).slice(0,500);
  if(!rects.length)return null;
  const x=Math.min(...rects.map(r=>r.x)),y=Math.min(...rects.map(r=>r.y));
  return {quote:range.toString(),rects,rect:{x,y,w:Math.max(...rects.map(r=>r.x+r.w))-x,h:Math.max(...rects.map(r=>r.y+r.h))-y},anchor:range.getBoundingClientRect()};
}
