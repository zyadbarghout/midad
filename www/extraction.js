import {escapeHTML as esc} from './state.js';
import {documentRequest} from './documents.js';
import {runtime} from './runtime.js';

export function extractionOverview(){return `<details class="ocr-overview"><summary>Whole-book recognition status</summary><div class="eyebrow">WHOLE-BOOK TEXT RECOGNITION</div><h3>Extract the entire book</h3><p class="reader-help">${runtime.processing==='browser'?'Recognize every page while this tab stays open. You can read elsewhere in Midad while it runs. Closing or sleeping the tab pauses recognition. Resume later from saved pages.':'One job covers every page and continues while you read or leave this screen.'} Existing corrections and reviewed text are protected. Restarted jobs can resume from saved pages.</p><div class="ocr-job-metrics" id="ocr-job-metrics"></div><div id="ocr-job-pages" class="ocr-pages" aria-label="Book extraction page status"></div><p id="ocr-job-detail" class="reader-help" role="status"></p><p class="reader-help">${runtime.processing==='browser'?'Arabic and English OCR runs on your device.':'Arabic scans use text regions to retain small print.'} Extraction is separate from checking the text: compare OCR with the original before using it for study or narration.</p></details>`;}

export function mountExtractionOverview({area,b,signal}){
  let timer;
  const field=id=>area.querySelector('#'+id);
  const refresh=async()=>{
    try{
      const data=await documentRequest('/'+b.id+'/extraction',{signal});if(signal.aborted)return;
      const {document:doc,counts}=data,job=doc.extraction_job||{};
      field('ocr-job-metrics').innerHTML=[`${counts.complete} / ${doc.pages} extracted`,`${counts.reviewed} reviewed`,`${counts.failed} need retry`,`${counts.pending} pending`].map(v=>`<span>${esc(v)}</span>`).join('');
      field('ocr-job-pages').innerHTML=data.pages.map(p=>`<a href="#pdf/${b.id}/${p.page}" data-status="${p.error?'error':p.reviewed?'reviewed':p.source!=='pending'?'done':'pending'}" title="Page ${p.page}: ${esc(p.error||p.source)}" aria-label="Page ${p.page}: ${p.error?'extraction failed':p.reviewed?'reviewed':p.source!=='pending'?'extracted':'pending'}">${p.page}</a>`).join('');
      const region=job.region?` · region ${job.region.current}/${job.region.total}`:'';
      const eta=data.remainingSeconds>0?` · estimated remaining ${Math.ceil(data.remainingSeconds/60)} min (varies by page)`:'';
      field('ocr-job-detail').textContent=doc.job_active?`Working through the whole book${doc.active_page?' · page '+doc.active_page:''}${region}${eta}. You can keep reading or leave this screen.`:doc.status==='paused'?'Extraction paused. Resume the entire book to continue from saved pages.':counts.failed?`${counts.failed} pages need a retry. Earlier text and corrections were retained. Resume to retry remaining or failed pages.`:counts.pending?'Ready to extract the entire book.':'Book extraction complete. Review the recognized text before relying on it.';
      if(doc.job_active)timer=setTimeout(refresh,2500);
    }catch{if(!signal.aborted)field('ocr-job-detail').textContent='Connect to Midad to check extraction status. Saved PDFs and text remain available offline.';}
  };
  area.addEventListener('midad:extraction-refresh',()=>{clearTimeout(timer);refresh();},{signal});
  refresh();return()=>clearTimeout(timer);
}
