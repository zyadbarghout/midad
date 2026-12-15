// Read the stored ZIP format produced by this website, one file at a time.
// PDFs remain bounded by the normal upload limit; no whole archive buffering.
import {accountScope} from './account-scope.js';
import {rawDocumentRequest} from './documents.js';
import {validateState} from './state.js';

async function archiveIndex(file){
  if(file.size>1200*1048576)throw Error('The library backup exceeds 1.2 GB.');
  const tail=new Uint8Array(await file.slice(Math.max(0,file.size-65557)).arrayBuffer()),view=new DataView(tail.buffer);let end=-1;
  for(let n=tail.length-22;n>=0;n--)if(view.getUint32(n,true)===0x06054b50){end=n;break;}
  if(end<0)throw Error('Choose a complete Midad website library ZIP backup.');
  const count=view.getUint16(end+10,true),size=view.getUint32(end+12,true),offset=view.getUint32(end+16,true);
  if(count>1000||size>1048576||offset+size>file.size)throw Error('Invalid library ZIP directory.');
  const bytes=await file.slice(offset,offset+size).arrayBuffer(),v=new DataView(bytes),names=new Map();let at=0;
  for(let i=0;i<count;i++){
    if(at+46>size||v.getUint32(at,true)!==0x02014b50)throw Error('Invalid ZIP entry.');
    const compression=v.getUint16(at+10,true),length=v.getUint32(at+24,true),packed=v.getUint32(at+20,true),nameLength=v.getUint16(at+28,true),extra=v.getUint16(at+30,true),comment=v.getUint16(at+32,true),start=v.getUint32(at+42,true),checksum=v.getUint32(at+16,true);
    const name=new TextDecoder().decode(new Uint8Array(bytes,at+46,nameLength));
    if(names.has(name)||name.startsWith('/')||name.split('/').some(p=>p==='..')||/[\\:]/.test(name)||compression!==0||length!==packed||length>30*1048576||start>=offset)throw Error('Unsupported or unsafe library ZIP. Use a backup downloaded from this website.');
    names.set(name,{start,length,checksum});at+=46+nameLength+extra+comment;
  }
  return async name=>{const item=names.get(name);if(!item)throw Error('Backup is missing '+name);const h=new DataView(await file.slice(item.start,item.start+30).arrayBuffer());if(h.getUint32(0,true)!==0x04034b50)throw Error('Damaged ZIP entry.');const start=item.start+30+h.getUint16(26,true)+h.getUint16(28,true);if(start+item.length>offset)throw Error('Damaged ZIP file bounds.');return {blob:file.slice(start,start+item.length),checksum:item.checksum};};
}
const table=Uint32Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
async function checked(entry){const bytes=new Uint8Array(await entry.blob.arrayBuffer());let crc=0xffffffff;for(const b of bytes)crc=table[(crc^b)&255]^(crc>>>8);if(((crc^0xffffffff)>>>0)!==entry.checksum)throw Error('Backup integrity check failed. No damaged file was uploaded.');return bytes;}
export async function restoreLibrary(file,{onProgress=()=>{}}={}){
  const owner=accountScope(),entry=await archiveIndex(file),manifest=JSON.parse(new TextDecoder().decode(await checked(await entry('library.json'))));
  if(manifest.format!=='midad-web-library'||manifest.version!==1||!Array.isArray(manifest.documents)||manifest.documents.length>100)throw Error('Unsupported Midad library backup.');
  const state=manifest.study?validateState(manifest.study):null,current=await rawDocumentRequest(''),wanted=new Map(manifest.documents.map(d=>[d.id,d]));
  if(current.documents.some(d=>!wanted.has(d.id)||wanted.get(d.id).sha256!==d.sha256))throw Error('Restore into an empty library, or resume the same backup. Existing books were retained.');
  for(const [index,doc] of manifest.documents.entries()){
    if(owner!==accountScope())throw Error('The active account changed. Reload before restoring.');
    if(!/^(doc-[a-f0-9]{32}|ajurrumiyya-1866|dimyati-waraqat-1315)$/.test(doc.id))throw Error('Invalid document identifier in backup.');
    onProgress(`Restoring book ${index+1} of ${manifest.documents.length}: ${doc.title}`);
    const original=await entry(`originals/${doc.id}.pdf`),bytes=await checked(original),form=new FormData();
    if(bytes.length>25*1048576)throw Error('This website restores PDFs up to 25 MB each.');
    form.set('file',new File([bytes],doc.filename||'Restored.pdf',{type:'application/pdf'}));form.set('pages',String(doc.pages));form.set('title',doc.title);form.set('language',doc.language||'ara+eng');form.set('outline',JSON.stringify(doc.outline||[]));
    form.set(doc.id.startsWith('doc-')?'requested_id':'bundled_id',doc.id);if(doc.source?.id)form.set('source_id',doc.source.id);
    const result=await rawDocumentRequest('',{method:'POST',body:form});if(result.document.id!==doc.id)throw Error('This PDF already exists under a different identifier. Existing work was retained.');
    const text=JSON.parse(new TextDecoder().decode(await checked(await entry(`text/${doc.id}.json`))));
    if(!Array.isArray(text.pages)||text.pages.length>doc.pages)throw Error('Invalid page list in backup.');
    for(const page of text.pages){
      if(owner!==accountScope())throw Error('The active account changed.');onProgress(`Restoring ${doc.title}: PDF page ${page.page} of ${doc.pages}`);
      const history=(text.history||[]).filter(r=>r.page===page.page);
      try{await rawDocumentRequest(`/${doc.id}/pages/${page.page}/restore`,{method:'POST',body:JSON.stringify({page,history})});}catch(error){if(error.status!==409)throw error;}
    }
  }
  return {state,documents:manifest.documents.length};
}
