import {escapeHTML as esc} from './state.js';
import {scopedURL,accountHeaders} from './account-scope.js';

export function ocrComparePanel(){
  return `<details class="ocr-compare"><summary>Compare independent local OCR engines</summary>
    <p class="reader-help">Preview the full page or crop out borders and marginal notes. Copy useful text into the editor after checking the scan. Previews never replace your saved text.</p>
    <label><input id="ocr-crop" type="checkbox"> Select a region</label>
    <div id="ocr-region" hidden>
      <canvas aria-label="Selected page region" style="display:block;width:min(100%,360px);height:auto;touch-action:none;cursor:crosshair"></canvas>
      <p class="reader-help">Drag on the preview or adjust the edges as percentages of the page.</p>
      ${['Left','Top','Right','Bottom'].map((edge,i)=>`<label>${edge} <input type="number" min="0" max="100" step="0.1" style="width:5em" value="${[10,10,90,90][i]}">%</label>`).join(' ')}
    </div>
    <div class="document-actions"><button id="preview-absir" class="btn btn-dark">Preview Absir Mini · CUDA</button>
    <button id="compare-local-ocr" class="btn btn-outline">Compare this page locally</button></div>
    <p class="reader-help">Comparison uses Tesseract, Paddle and EasyOCR. Absir Mini is an optional Arabic model for a local NVIDIA GPU.</p>
    <p id="ocr-compare-status" role="status"></p><div id="ocr-comparison-results"></div></details>`;
}

export function mountOCRCompare({area,book,page,ensureDocument}){
  const find=id=>area.querySelector('#'+id);
  const compare=find('compare-local-ocr'),absir=find('preview-absir');
  if(!compare)return()=>{};
  const events=new AbortController(),signal=events.signal;
  const status=find('ocr-compare-status'),results=find('ocr-comparison-results');
  const box=find('ocr-region'),crop=find('ocr-crop'),canvas=box.querySelector('canvas');
  const inputs=[...box.querySelectorAll('input')];
  let origin;
  const region=()=>inputs.map(input=>input.valueAsNumber/100);
  function paint(){
    const source=document.getElementById('pdf-canvas');
    if(!source?.width||Number(source.dataset.page)!==Number(page)){
      status.textContent='Wait for the PDF to finish displaying and select the region again.';
      crop.checked=false;box.hidden=true;return;
    }
    const w=canvas.width=640,h=canvas.height=Math.min(2500,Math.round(640*source.height/source.width));
    const ctx=canvas.getContext('2d');
    ctx.drawImage(source,0,0,w,h);
    const [l,t,r,b]=region();
    ctx.fillStyle='rgba(20,25,48,.5)';
    ctx.beginPath();ctx.rect(0,0,w,h);ctx.rect(l*w,t*h,(r-l)*w,(b-t)*h);ctx.fill('evenodd');
    ctx.strokeStyle='#c13b16';ctx.lineWidth=3;ctx.strokeRect(l*w,t*h,(r-l)*w,(b-t)*h);
  }
  crop.onchange=()=>{box.hidden=!crop.checked;if(crop.checked)paint();};
  inputs.forEach(input=>input.oninput=paint);
  function point(e){
    const rect=canvas.getBoundingClientRect();
    return [(e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height].map(n=>Math.max(0,Math.min(1,n)));
  }
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);origin=point(e);};
  canvas.onpointermove=e=>{
    if(!origin||!canvas.hasPointerCapture(e.pointerId))return;
    const [x,y]=point(e),[a,b]=origin;
    [Math.min(x,a),Math.min(y,b),Math.max(x,a),Math.max(y,b)].forEach((v,i)=>inputs[i].value=(100*v).toFixed(1));
    paint();
  };
  canvas.onlostpointercapture=()=>{origin=null;};
  async function run(advanced){
    compare.disabled=absir.disabled=true;
    results.replaceChildren();
    try{
      const selected=crop.checked?region():null;
      if(selected&&(selected.some(x=>!Number.isFinite(x)||x<0||x>1)||selected[2]-selected[0]<.05||selected[3]-selected[1]<.05))
        throw Error('Select at least 5% of the page in each direction.');
      status.textContent=advanced?'Reading Arabic print with Absir Mini…':'Comparing local engines…';
      await ensureDocument();
      let engines=['absir'];
      if(!advanced){
        const capabilities=await fetch(scopedURL('/api/library/ocr-engines'),{headers:accountHeaders(),signal});
        if(!capabilities.ok)throw Error('OCR engine availability could not be checked.');
        const gpu=(await capabilities.json()).engines.some(e=>e.id==='easyocr-gpu'&&e.available);
        engines=['tesseract','paddle-cpu',gpu?'easyocr-gpu':'easyocr'];
      }
      const response=await fetch(scopedURL(`/api/documents/${book.id}/ocr-preview`),{
        method:'POST',headers:{'Content-Type':'application/json',...accountHeaders()},
        body:JSON.stringify({page,engines,region:selected}),signal});
      const data=await response.json();
      if(!response.ok)throw Error(typeof data.detail==='string'?data.detail:'Comparison could not finish.');
      if(signal.aborted)return;
      const names={absir:'Absir Mini · Arabic print',tesseract:'Tesseract best','paddle-cpu':'Paddle PP-OCRv5 Arabic',easyocr:'EasyOCR Arabic + English · CPU','easyocr-gpu':'EasyOCR Arabic + English · CUDA GPU'};
      results.innerHTML=data.results.map(r=>`<article><h4>${names[r.engine]||esc(r.engine)} · ${r.seconds}s</h4>${r.error?`<p role="status">${esc(r.error)}</p>`:`<small>${r.confidence==null?'No confidence estimate':'Engine confidence: '+r.confidence+'% (not measured accuracy)'}</small><textarea readonly rows="9" dir="auto" aria-label="${names[r.engine]} result">${esc(r.text)}</textarea>`}</article>`).join('');
      status.textContent='Preview complete. Compare each result with the scan. Your saved page text has not changed.';
    }catch(error){if(!signal.aborted)status.textContent=error.message;}
    finally{if(!signal.aborted)compare.disabled=absir.disabled=false;}
  }
  compare.addEventListener('click',()=>run(false),{signal});
  absir.addEventListener('click',()=>run(true),{signal});
  return()=>events.abort();
}
