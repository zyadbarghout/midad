import {normalizeSearch} from '../../www/search-text.js';
import {validateState} from '../../www/state.js';
import {zipStream} from './zip-stream.mjs';
import coreCollection from '../../www/core-library.json' with {type:'json'};
import assetManifest from '../../www/asset-manifest.json' with {type:'json'};

export const LIMITS={file:25*1024*1024,pages:1000,books:100,library:1024*1024*1024,study:12*1024*1024};
const encoder=new TextEncoder(),now=()=>new Date().toISOString();
const speechWindows=new Map();
export const json=(body,status=200,headers={})=>Response.json(body,{status,headers:{'Cache-Control':'no-store',...headers}});
const fail=(status,detail)=>{throw Object.assign(Error(detail),{status});};
const parse=(value,fallback)=>{try{return JSON.parse(value);}catch{return fallback;}};
const integer=(value,min,max,label)=>{if(typeof value!=='number'&&(typeof value!=='string'||!value.trim())||!Number.isInteger(Number(value))||Number(value)<min||Number(value)>max)fail(400,'Invalid '+label+'.');return Number(value);};
async function body(request,max=1600000){
  if(Number(request.headers.get('content-length'))>max)fail(413,'Request is too large.');
  const raw=await request.text();if(encoder.encode(raw).length>max)fail(413,'Request is too large.');
  let value;try{value=JSON.parse(raw);}catch{fail(400,'Send valid JSON.');}
  if(!value||typeof value!=='object'||Array.isArray(value))fail(400,'Send a JSON object.');
  return value;
}
const query=(db,sql,...args)=>db.prepare(sql).bind(...args);
async function all(db,sql,...args){return (await query(db,sql,...args).all()).results;}
async function hash(data){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),v=>v.toString(16).padStart(2,'0')).join('');}
export async function identity(request){
  const raw=request.headers.get('oai-authenticated-user-id'),email=request.headers.get('oai-authenticated-user-email');
  if(!raw||!email)return null;
  let name=request.headers.get('oai-authenticated-user-full-name');
  if(name&&request.headers.get('oai-authenticated-user-full-name-encoding')==='percent-encoded-utf-8')try{name=decodeURIComponent(name);}catch{name=null;}
  return {id:(await hash(encoder.encode(raw))).slice(0,32),username:email,name:name||email.split('@')[0]};
}
function pageData(row,doc,page){return row?{document_id:doc.id,page,text:row.text,original_text:row.original_text,source:row.source,confidence:row.confidence,reviewed:!!row.reviewed,revision:row.revision,layout:parse(row.layout,{}),engine:row.engine,error:row.error,processing_seconds:row.seconds,updated_at:row.updated}:{document_id:doc.id,page,text:'',original_text:'',source:'pending',confidence:null,reviewed:false,revision:0,layout:{},engine:'',error:'',processing_seconds:null};}
async function document(db,owner,id){const doc=await query(db,'SELECT * FROM midad_documents WHERE owner=? AND id=?',owner,id).first();if(!doc)fail(404,'Document not found.');return doc;}
async function documentJSON(db,owner,doc){
  const counts=await query(db,"SELECT COUNT(*) AS done,SUM(reviewed) AS reviewed,SUM(CASE WHEN error<>'' THEN 1 ELSE 0 END) AS failed FROM midad_pages WHERE owner=? AND document_id=? AND source<>'pending'",owner,doc.id).first();
  return {id:doc.id,title:doc.title,filename:doc.filename,pages:doc.pages,bytes:doc.bytes,sha256:doc.sha256,language:doc.language,created_at:doc.created,status:doc.status==='processing'?'paused':counts.done>=doc.pages?'ready':counts.done?'partial':'pending',done:counts.done||0,reviewed:counts.reviewed||0,failed:counts.failed||0,error:doc.error,outline:parse(doc.outline,[]),source:parse(doc.source,{}),job_active:false,active_page:null,ocr_engine:'browser',extraction_job:{scope:'book',engine:'browser'}};
}
function checkedLayout(layout){
  if(!layout||!Array.isArray(layout.spans))return {};
  if(layout.spans.length>5000)fail(400,'Too many recognized word boxes.');
  const spans=layout.spans.map(s=>{const r=s?.rect;if(typeof s?.text!=='string'||s.text.length>1000||!r||![r.x,r.y,r.w,r.h].every(Number.isFinite)||r.x<0||r.y<0||r.w<=0||r.h<=0||r.x+r.w>1.000001||r.y+r.h>1.000001)fail(400,'Invalid recognized word position.');return {text:s.text,rect:{x:r.x,y:r.y,w:r.w,h:r.h},direction:s.direction==='rtl'?'rtl':'ltr'};});
  return {version:1,engine:'browser-tesseract',spans};
}
const providerHosts=new Set(['sites.dlib.nyu.edu','mc.dlib.nyu.edu','d1.islamhouse.com','openlibrary.org']);
async function providerFetch(url,options={}){
  for(let i=0;i<5;i++){
    const u=new URL(url);if(u.protocol!=='https:'||!providerHosts.has(u.hostname)||u.username||u.password||u.port&&u.port!=='443')fail(502,'Unsupported source address.');
    const response=await fetch(u,{...options,redirect:'manual',signal:AbortSignal.timeout(30000),headers:{'User-Agent':'MidadStudy/1.0',...options.headers}});
    if([301,302,303,307,308].includes(response.status)){url=new URL(response.headers.get('location'),u).href;await response.body?.cancel();continue;}
    if(!response.ok)fail(response.status===404?404:503,'The book source is unavailable. Try another source or upload a downloaded PDF.');return response;
  }fail(502,'The source redirected too many times.');
}
const first=v=>Array.isArray(v)?v[0]||'':v||'';
function option(id,quality,value){
  const raw=typeof value==='string'?parse(value,{uri:value}):Array.isArray(value)?value[0]:value;
  const url=raw?.uri||raw?.url;if(!url)return null;
  const u=new URL(url.replace(/^http:/,'https:'),'https://sites.dlib.nyu.edu');if(!providerHosts.has(u.hostname)||u.protocol!=='https:')return null;
  const bytes=Number(raw.filesize||raw.bytes||0);return {quality,url:u.href,bytes,importable:!bytes||bytes<=LIMITS.file,label:quality==='hi'?'Higher resolution':'Smaller PDF'};
}
function acoRecord(r){
  const id=first(r.ss_identifier);if(!/^[a-z]+_aco\d{6,12}$/.test(id))return null;
  return {id,title:first(r.ss_title)||first(r.ss_ar_title)||id,arabic:first(r.ss_ar_title),author:[].concat(r.sm_author||r.sm_ar_author||[]).join(' · '),provider:[].concat(r.sm_provider_label||['NYU Arabic Collections Online']).join(' · '),category:'Arabic collections',year:first(r.ss_date),publisher:first(r.ss_publisher),pages:Number(r.n_pages||r.pages||r.im_number_of_pages||0),subjects:[].concat(r.sm_subject_label||r.sm_topic||[]),cover:`https://sites.dlib.nyu.edu/viewer/api/image/books/${id}/1/full/240,/0/default.jpg`,source:`https://sites.dlib.nyu.edu/viewer/books/${id}/1`,rightsType:'public-domain',pdfs:[option(id,'lo',r.zm_pdf_lo),option(id,'hi',r.zm_pdf_hi)].filter(Boolean)};
}
async function assetJSON(request,env,path){if(path==='/core-library.json')return structuredClone(coreCollection);if(path==='/asset-manifest.json')return assetManifest;fail(404,'Source metadata is unavailable.');}
async function catalogRecord(request,env,id){
  const core=await assetJSON(request,env,'/core-library.json');const known=core.works.flatMap(w=>w.items||[]).find(x=>x.id===id);
  if(known)return {...known,prepared:false,pdfs:known.pdfs.map(p=>({...p,importable:!p.bytes||p.bytes<=LIMITS.file})),subjects:known.subjects||[]};
  if(!/^[a-z]+_aco\d{6,12}$/.test(id))fail(400,'Choose a valid source edition.');
  const response=await providerFetch(`https://sites.dlib.nyu.edu/viewer/api/v1/books/${id}`);const raw=await response.json();
  if(raw.identifier!==id||raw.type!=='book')fail(502,'The source returned a different edition.');
  const value=(key,fallback)=>raw.metadata?.[key]?.value??fallback,rights=String(value('rights',''));
  if(!value('collection',[]).some(c=>c.code==='aco')||!rights.toLowerCase().includes('public domain'))fail(409,'This edition has no supported public-domain statement for import.');
  return {id,title:raw.title||id,arabic:'',author:value('author',[]).join(' · '),provider:value('partner',[]).map(p=>p.name).join(' · '),category:'Arabic collections',year:value('publication_date_text','')||String(value('publication_date','')).slice(0,4),publisher:value('publisher',[]).join(' · '),pages:Number(value('page_count',0)),subjects:value('subject',[]).map(s=>s.name).filter(Boolean),rights,rightsType:'public-domain',source:`https://sites.dlib.nyu.edu/viewer/books/${id}/1`,cover:`https://sites.dlib.nyu.edu/viewer/api/image/books/${id}/1/full/240,/0/default.jpg`,pdfs:['lo','hi'].map(quality=>option(id,quality,value('pdf_file',{})[quality])).filter(Boolean)};
}
async function catalogSearch(request,env,url){
  const q=(url.searchParams.get('q')||'').slice(0,160),page=integer(url.searchParams.get('page')||1,1,500,'search page'),source=url.searchParams.get('provider')||'all';
  const field=url.searchParams.get('field')||'all',match=url.searchParams.get('match')||'all';
  const words=q.replace(/[+\-!(){}[\]^"~*?:\\/]/g,' ').trim().split(/\s+/).filter(Boolean);
  let term=match==='phrase'?'"'+words.join(' ')+'"':words.join(match==='any'?' OR ':' AND ');if(!words.length)term='*:*';
  const jobs=[];
  if(source!=='openlibrary')jobs.push((async()=>{const fields={title:['ss_title','ss_ar_title'],author:['sm_author','sm_ar_author'],subject:['sm_subject_label','sm_topic']};let acoTerm=term;if(fields[field]&&words.length)acoTerm='('+fields[field].map(f=>f+':('+term+')').join(' OR ')+')';const params=new URLSearchParams({query:acoTerm,fq:'sm_collection_code:aco AND bundle:dlts_book AND ss_language:en',rows:'12',start:String((page-1)*12)});const raw=await(await providerFetch('https://sites.dlib.nyu.edu/viewer/api/v1/search?'+params)).json();return {items:(raw.docs||[]).map(acoRecord).filter(Boolean),total:raw.numFound||0,provider:'NYU Arabic Collections Online'};})());
  if(source!=='aco')jobs.push((async()=>{const params=new URLSearchParams({q:words.length?(field!=='all'?field+':('+term+')':term):'language:ara',page:String(page),limit:'12',fields:'key,title,author_name,first_publish_year,cover_i,ebook_access'});const raw=await(await providerFetch('https://openlibrary.org/search.json?'+params)).json();return {items:(raw.docs||[]).filter(r=>/^\/works\/OL\d+W$/.test(r.key)).map(r=>({id:'ol-'+r.key.split('/').at(-1),title:r.title,author:(r.author_name||[]).join(' · '),provider:'Open Library',category:'Online catalog',year:r.first_publish_year,source:'https://openlibrary.org'+r.key,cover:r.cover_i?`https://covers.openlibrary.org/b/id/${r.cover_i}-M.jpg`:'/icon.svg',pdfs:[],metadataOnly:true})),total:raw.numFound||raw.num_found||0,provider:'Open Library'};})());
  const settled=await Promise.allSettled(jobs),ok=settled.filter(r=>r.status==='fulfilled').map(r=>r.value);if(!ok.length)fail(503,'Online catalogs are unavailable. Use the selected collection or upload a PDF.');
  return json({items:ok.flatMap(r=>r.items),total:ok.reduce((n,r)=>n+r.total,0),provider:ok.map(r=>r.provider).join(' + '),page,pageSize:ok.length*12,hasMore:ok.some(r=>r.total>page*12),warnings:settled.filter(r=>r.status==='rejected').map(()=> 'One catalog is unavailable.')});
}

export async function handleAPI(request,env){
  const url=new URL(request.url),path=url.pathname,method=request.method,db=env.DB,bucket=env.BUCKET;
  try{
    if(method==='OPTIONS')return new Response(null,{status:204});
    if(!['GET','HEAD'].includes(method)&&request.headers.get('origin')&&request.headers.get('origin')!==url.origin)fail(403,'This change must come from Midad.');
    if(!db||!bucket)fail(503,'Website storage is being prepared. Please retry shortly.');
    const user=await identity(request),owner=user?.id,expected=request.headers.get('x-midad-account')||url.searchParams.get('account');
    if(expected&&expected!==owner&&!(expected==='guest'&&!owner))fail(409,'The active account changed. Reload Midad before saving.');
    if(path==='/api/account/session')return json({enabled:true,scope:'hosted-service',auth:'chatgpt',registration:'chatgpt',processing:'browser',default_speech_backend:'device',user,limits:LIMITS,features:{browserOCR:true,localNeural:false,cloudOCR:false,localAI:false,hostedNeural:true}});
    if(!user)fail(401,'Sign in with ChatGPT to open your private Midad library.');
    if(path==='/api/account/logout'&&method==='POST')return json({ok:true,logout_url:'/signout-with-chatgpt?return_to=%2F%23account'});
    if(path==='/api/account/study'){
      if(method==='GET'){const row=await query(db,'SELECT * FROM midad_study WHERE owner=?',owner).first();return json({state:row?parse(row.state,null):null,revision:row?.revision||0,updated_at:row?.updated});}
      if(method==='PUT'){
        const data=await body(request,LIMITS.study),revision=integer(data.revision,0,Number.MAX_SAFE_INTEGER,'study revision');
        if(!data.state||typeof data.state!=='object'||Array.isArray(data.state)||!Array.isArray(data.state.notes)||typeof data.state.settings!=='object')fail(400,'Invalid study backup.');
        try{data.state=validateState(data.state);}catch(error){fail(400,error.message);}
        const updated=now();await query(db,'INSERT OR IGNORE INTO midad_study(owner,state,revision,updated) VALUES(?,NULL,0,?)',owner,updated).run();
        const result=await query(db,'UPDATE midad_study SET state=?,revision=revision+1,updated=? WHERE owner=? AND revision=?',JSON.stringify(data.state),updated,owner,revision).run();
        if(!result.meta.changes)fail(409,'Both this device and the account have changes. Choose which copy to keep on the Account page.');return json({revision:revision+1,updated_at:updated});
      }
    }
    if(path==='/api/account/data'&&method==='DELETE'){
      const data=await body(request);if(data.confirm!=='DELETE MY MIDAD DATA')fail(400,'Type DELETE MY MIDAD DATA to confirm.');
      const docs=await all(db,'SELECT file_key FROM midad_documents WHERE owner=?',owner);
      for(const d of docs)await bucket.delete([d.file_key,d.file_key+'.jpg']);
      await db.batch(['midad_revisions','midad_pages','midad_documents','midad_study'].map(table=>query(db,'DELETE FROM '+table+' WHERE owner=?',owner)));return json({ok:true});
    }
    if(path==='/api/library/ai/status')return json({available:false,model:null,detail:'AI generation is not configured on this website. Search passages and quotation quizzes work without an AI service.'});
    if(path.startsWith('/api/library/ai/'))fail(503,'AI generation is not configured. Use quotation practice or search checked passages.');
    if(path==='/api/library/ocr-engines')return json({engines:[{id:'browser',available:true,name:'Arabic / English OCR on your device'}]});
    if(path==='/api/catalog/collection'){
      const core=await assetJSON(request,env,'/core-library.json'),docs=await all(db,'SELECT source FROM midad_documents WHERE owner=?',owner),ids=new Set(docs.map(d=>parse(d.source,{}).id));
      return json({...core,works:core.works.map(w=>({...w,items:w.items.map(i=>({...i,prepared:false,inLibrary:ids.has(i.id)}))}))});
    }
    if(path==='/api/catalog/search')return await catalogSearch(request,env,url);
    const catalog=path.match(/^\/api\/catalog\/(books|file)\/([\w-]+)$/);
    if(catalog){const book=await catalogRecord(request,env,catalog[2]);if(catalog[1]==='books')return json(book);const pdf=book.pdfs.find(p=>p.quality===(url.searchParams.get('quality')||'lo'))||book.pdfs[0];if(!pdf||!pdf.importable)fail(413,'This source PDF exceeds the website upload limit. Download a smaller edition.');const response=await providerFetch(pdf.url);if(Number(response.headers.get('content-length'))>LIMITS.file){await response.body?.cancel();fail(413,'The source PDF exceeds 25 MB. Choose a smaller edition.');}return new Response(response.body,{headers:{'Content-Type':'application/pdf','Cache-Control':'private, no-store'}});}
    if(path==='/api/catalog/import'&&method==='POST'){const data=await body(request),book=await catalogRecord(request,env,data.id);return json({requires_client_import:true,book,download_url:`/api/catalog/file/${book.id}?quality=${data.quality==='hi'?'hi':'lo'}`});}
    if(path==='/api/documents'&&method==='GET'){
      const docs=await all(db,"SELECT * FROM midad_documents WHERE owner=? AND status<>'receiving' ORDER BY created DESC",owner);return json({documents:await Promise.all(docs.map(d=>documentJSON(db,owner,d))),ocr_available:true,vision_ocr_available:false,processing:'browser',limits:LIMITS});
    }
    if(path==='/api/documents'&&method==='POST'){
      const length=Number(request.headers.get('content-length'));if(length>LIMITS.file+2000000)fail(413,'PDFs can be at most 25 MB.');
      const data=await request.formData(),file=data.get('file');if(!file||typeof file.arrayBuffer!=='function'||file.size>LIMITS.file||file.size<5)fail(413,'Choose a PDF up to 25 MB.');
      const bytes=await file.arrayBuffer();if(new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-')fail(400,'This file is not a PDF.');
      const pages=integer(data.get('pages'),1,LIMITS.pages,'PDF page count'),digest=await hash(bytes);
      const duplicate=await query(db,'SELECT * FROM midad_documents WHERE owner=? AND sha256=?',owner,digest).first();if(duplicate)return json({duplicate:true,document:await documentJSON(db,owner,duplicate)});
      let source={};if(data.get('source_id'))source=await catalogRecord(request,env,String(data.get('source_id')));
      const bundled=data.get('bundled_id');
      if(bundled){
        const paths={'ajurrumiyya-1866':'assets/books/ajurrumiyya-1866.pdf','dimyati-waraqat-1315':'assets/books/dimyati-waraqat-1315.pdf'},manifest=await assetJSON(request,env,'/asset-manifest.json');
        if(!paths[bundled]||!manifest.assets.some(a=>a.path===paths[bundled]&&a.sha256===digest))fail(400,'The sample PDF does not match the original.');
      }
      const requested=data.get('requested_id');if(requested&&!/^doc-[a-f0-9]{32}$/.test(requested))fail(400,'Invalid restored document identifier.');
      if(requested&&await query(db,'SELECT id FROM midad_documents WHERE owner=? AND id=?',owner,requested).first())fail(409,'A different PDF already uses this identifier. Existing data was retained.');
      const filename=String(file.name||'Document.pdf').replace(/[\r\n\\/]/g,'_').slice(0,240),title=String(data.get('title')||source.title||filename.replace(/\.pdf$/i,'')).slice(0,240),id=bundled||requested||'doc-'+crypto.randomUUID().replaceAll('-',''),fileKey=`libraries/${owner}/${id}.pdf`,created=now(),language=['ara','eng','ara+eng'].includes(data.get('language'))?data.get('language'):'ara+eng';
      let outline=parse(String(data.get('outline')||'[]'),null);
      if(!Array.isArray(outline)||outline.some(x=>!x||typeof x!=='object'))fail(400,'Send the PDF outline as a list of chapter entries.');
      outline=outline.filter(x=>Number.isInteger(x.page)&&x.page>0&&x.page<=pages&&typeof x.title==='string').slice(0,2000).map(x=>({page:x.page,title:x.title.slice(0,300),level:Math.max(0,Math.min(10,Number(x.level)||0))}));
      const result=await query(db,"INSERT INTO midad_documents(owner,id,sha256,title,filename,pages,bytes,language,created,status,outline,source,file_key) SELECT ?,?,?,?,?,?,?,?,?,'receiving',?,?,? WHERE (SELECT COUNT(*) FROM midad_documents WHERE owner=?)<? AND (SELECT COALESCE(SUM(bytes),0) FROM midad_documents WHERE owner=?)+?<=?",owner,id,digest,title,filename,pages,file.size,language,created,JSON.stringify(outline),JSON.stringify(source),fileKey,owner,LIMITS.books,owner,file.size,LIMITS.library).run();
      if(!result.meta.changes)fail(413,'Your library has reached its 100-book or 1 GB limit. Remove a book before uploading.');
      try{
        await bucket.put(fileKey,bytes,{httpMetadata:{contentType:'application/pdf'}});
        const thumbnail=data.get('thumbnail');if(thumbnail?.size>0&&thumbnail.size<150000&&thumbnail.type==='image/jpeg')await bucket.put(fileKey+'.jpg',await thumbnail.arrayBuffer(),{httpMetadata:{contentType:'image/jpeg'}});
        await query(db,"UPDATE midad_documents SET status='pending' WHERE owner=? AND id=?",owner,id).run();
      }catch(error){await bucket.delete([fileKey,fileKey+'.jpg']);await query(db,'DELETE FROM midad_documents WHERE owner=? AND id=?',owner,id).run();throw error;}
      return json({duplicate:false,document:await documentJSON(db,owner,await document(db,owner,id))});
    }
    if(path==='/api/library/backup'){
      const docs=await all(db,'SELECT * FROM midad_documents WHERE owner=?',owner),study=await query(db,'SELECT * FROM midad_study WHERE owner=?',owner).first();
      async function* entries(){
        yield {name:'library.json',data:encoder.encode(JSON.stringify({format:'midad-web-library',version:1,createdAt:now(),study:study?parse(study.state,null):null,documents:await Promise.all(docs.map(d=>documentJSON(db,owner,d)))},null,2))};
        for(const doc of docs){const pdf=await bucket.get(doc.file_key);if(!pdf)fail(503,'A library file is unavailable; retry the backup.');yield {name:`originals/${doc.id}.pdf`,stream:pdf.body};const pages=await all(db,'SELECT * FROM midad_pages WHERE owner=? AND document_id=? ORDER BY page',owner,doc.id);const history=await all(db,'SELECT document_id,page,revision,text,reviewed,at FROM midad_revisions WHERE owner=? AND document_id=? ORDER BY page,revision',owner,doc.id);yield {name:`text/${doc.id}.json`,data:encoder.encode(JSON.stringify({document:await documentJSON(db,owner,doc),pages:pages.map(p=>pageData(p,doc,p.page)),history}))};}
      }
      return new Response(zipStream(entries()),{headers:{'Content-Type':'application/zip','Content-Disposition':'attachment; filename="midad-library-backup.zip"','Cache-Control':'no-store'}});
    }
    if(path==='/api/library/search')return await searchLibrary(db,owner,url);
    if(path==='/api/speech/health')return json({ok:true,local_available:false,voicetut_available:true,default_backend:'device'});
    if(path==='/api/speech/v1/tts/voices')return json({voices:['Mohammed','Ahmed','Ali','Hassan','Karim','Mahmoud','Mostafa','Ramy','Shaker','Tareq','Yehia','Youssef','Hadeer','Hanan','Mariam','Rana','Sarah','Yasmin','Yara']});
    if(path==='/api/speech/v1/tts/synthesize'&&method==='POST'){
      const window=Math.floor(Date.now()/60000),saved=speechWindows.get(owner),count=saved?.window===window?saved.count:0;
      if(count>=6)fail(429,'Hosted narration is limited to six passages per minute. Wait a minute or choose Device voice.');
      speechWindows.set(owner,{window,count:count+1});if(speechWindows.size>2000)speechWindows.delete(speechWindows.keys().next().value);
      return await hostedSpeech(await body(request));
    }
    const match=path.match(/^\/api\/documents\/([\w-]+)(?:\/(.*))?$/);
    if(!match)fail(404,'This website feature is unavailable.');
    const id=match[1],suffix=match[2]||'',doc=await document(db,owner,id);
    if(!suffix){
      if(method==='GET')return json(await documentJSON(db,owner,doc));
      if(method==='PATCH'){const data=await body(request);if(typeof data.title!=='string'||!data.title.trim()||data.title.length>240)fail(400,'Enter a title of 1–240 characters.');await query(db,'UPDATE midad_documents SET title=? WHERE owner=? AND id=?',data.title.trim(),owner,id).run();return json(await documentJSON(db,owner,await document(db,owner,id)));}
      if(method==='DELETE'){await bucket.delete([doc.file_key,doc.file_key+'.jpg']);await db.batch([query(db,'DELETE FROM midad_revisions WHERE owner=? AND document_id=?',owner,id),query(db,'DELETE FROM midad_pages WHERE owner=? AND document_id=?',owner,id),query(db,'DELETE FROM midad_documents WHERE owner=? AND id=?',owner,id)]);return json({ok:true});}
    }
    if(suffix==='file'||suffix==='thumbnail'){
      if(!['GET','HEAD'].includes(method))fail(405,'Read-only resource.');const object=await bucket.get(doc.file_key+(suffix==='thumbnail'?'.jpg':''));
      if(!object&&suffix==='thumbnail')return new Response('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 160"><rect width="120" height="160" rx="8" fill="#535f89"/><path d="M25 35h65v90H25z" stroke="#fff" fill="none"/><path d="M38 55h40M38 70h40M38 85h30" stroke="#fff"/></svg>',{headers:{'Content-Type':'image/svg+xml','Cache-Control':'private, no-store'}});
      if(!object)fail(404,'The PDF file is unavailable.');const headers=new Headers({'Content-Type':suffix==='file'?'application/pdf':'image/jpeg','Cache-Control':'private, no-store','Content-Length':String(object.size),'Accept-Ranges':'bytes','ETag':object.httpEtag,'X-Content-Type-Options':'nosniff'});
      const range=request.headers.get('range');if(range){const r=range.match(/^bytes=(\d*)-(\d*)$/);if(!r){await object.body.cancel();return new Response(null,{status:416,headers:{'Content-Range':`bytes */${object.size}`}});}const start=r[1]?Number(r[1]):Math.max(0,object.size-Number(r[2])),end=r[1]?(r[2]?Math.min(Number(r[2]),object.size-1):object.size-1):object.size-1;if(start>end||start>=object.size){await object.body.cancel();return new Response(null,{status:416,headers:{'Content-Range':`bytes */${object.size}`}});}await object.body.cancel();const partial=await bucket.get(doc.file_key+(suffix==='thumbnail'?'.jpg':''),{range:{offset:start,length:end-start+1}});headers.set('Content-Range',`bytes ${start}-${end}/${object.size}`);headers.set('Content-Length',String(end-start+1));return new Response(method==='HEAD'?null:partial.body,{status:206,headers});}
      if(method==='HEAD'){await object.body.cancel();return new Response(null,{headers});}return new Response(object.body,{headers});
    }
    if(suffix==='extraction'){
      const saved=await all(db,'SELECT page,source,reviewed,error,seconds,engine FROM midad_pages WHERE owner=? AND document_id=? ORDER BY page',owner,id),map=new Map(saved.map(p=>[p.page,p]));const pages=Array.from({length:doc.pages},(_,i)=>map.get(i+1)||{page:i+1,source:'pending',reviewed:0,error:''});return json({document:await documentJSON(db,owner,doc),pages,counts:{complete:saved.filter(p=>p.source!=='pending').length,pending:pages.filter(p=>p.source==='pending').length,reviewed:saved.filter(p=>p.reviewed).length,failed:saved.filter(p=>p.error).length},remainingSeconds:null});
    }
    if(['process','pause'].includes(suffix)&&method==='POST'){await query(db,'UPDATE midad_documents SET status=? WHERE owner=? AND id=?',suffix==='pause'?'paused':'processing',owner,id).run();return json(await documentJSON(db,owner,await document(db,owner,id)));}
    if(suffix==='search')return await searchLibrary(db,owner,url,id);
    if(suffix==='study-passages'){const start=integer(url.searchParams.get('start')||1,1,doc.pages,'first page'),end=integer(url.searchParams.get('end')||doc.pages,start,Math.min(start+99,doc.pages),'last page');const rows=await all(db,"SELECT * FROM midad_pages WHERE owner=? AND document_id=? AND page BETWEEN ? AND ? AND text<>'' "+(url.searchParams.get('reviewed_only')==='true'?' AND reviewed=1':'')+' ORDER BY page',owner,id,start,end);return json({title:doc.title,passages:rows.map(p=>({page:p.page,text:p.text,reviewed:!!p.reviewed,verified:!!p.reviewed,source:p.source}))});}
    if(suffix==='export'){
      const pages=await all(db,'SELECT * FROM midad_pages WHERE owner=? AND document_id=? ORDER BY page',owner,id);if(url.searchParams.get('format')==='txt')return new Response(pages.map(p=>`--- PDF page ${p.page} ---\n${p.text}`).join('\n\n'),{headers:{'Content-Type':'text/plain; charset=utf-8','Content-Disposition':`attachment; filename="${id}.txt"`,'Cache-Control':'no-store'}});return json({document:await documentJSON(db,owner,doc),pages:pages.map(p=>pageData(p,doc,p.page))});
    }
    const pm=suffix.match(/^pages\/(\d+)(?:\/(history|recognized|prepare|restore))?$/);
    if(pm){
      const page=integer(pm[1],1,doc.pages,'page'),action=pm[2],row=await query(db,'SELECT * FROM midad_pages WHERE owner=? AND document_id=? AND page=?',owner,id,page).first();
      if(action==='history')return json({revisions:await all(db,'SELECT revision,text,reviewed,at FROM midad_revisions WHERE owner=? AND document_id=? AND page=? ORDER BY revision DESC',owner,id,page)});
      if(method==='GET')return json(pageData(row,doc,page));
      if(action==='restore'&&method==='POST'){
        if(row&&row.revision>0)fail(409,'This page already has saved work; it was retained.');
        const data=await body(request),saved=data.page,history=data.history||[];
        if(!saved||!['embedded','ocr','manual','pending'].includes(saved.source)||typeof saved.text!=='string'||saved.text.length>50000||typeof saved.original_text!=='string'||saved.original_text.length>50000||!Array.isArray(history)||history.length>100)fail(400,'Invalid page backup or more than 100 prior versions on one page.');
        const revision=integer(saved.revision,0,1000000000,'restored page revision'),layout=checkedLayout(saved.layout),updated=now();
        const statements=[query(db,'INSERT INTO midad_pages(owner,document_id,page,text,original_text,normalized,source,confidence,reviewed,revision,layout,engine,seconds,error,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(owner,document_id,page) DO UPDATE SET text=excluded.text,original_text=excluded.original_text,normalized=excluded.normalized,source=excluded.source,confidence=excluded.confidence,reviewed=excluded.reviewed,revision=excluded.revision,layout=excluded.layout,engine=excluded.engine,seconds=excluded.seconds,error=excluded.error,updated=excluded.updated WHERE midad_pages.revision=0',owner,id,page,saved.text,saved.original_text,normalizeSearch(saved.text),saved.source,Number.isFinite(saved.confidence)?saved.confidence:null,saved.reviewed?1:0,revision,JSON.stringify(layout),String(saved.engine||'').slice(0,120),Number.isFinite(saved.processing_seconds)?saved.processing_seconds:null,'',updated)];
        for(const item of history){if(typeof item.text!=='string'||item.text.length>50000)fail(400,'Invalid saved correction history.');statements.push(query(db,'INSERT OR IGNORE INTO midad_revisions(owner,document_id,page,revision,text,reviewed,at) SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM midad_pages WHERE owner=? AND document_id=? AND page=? AND updated=? AND text=?)',owner,id,page,integer(item.revision,0,revision,'history revision'),item.text,item.reviewed?1:0,String(item.at||updated).slice(0,100),owner,id,page,updated,saved.text));}
        const restored=await db.batch(statements);if(!restored[0].meta.changes)fail(409,'This page changed during restoration. Its saved work was kept.');return json({ok:true});
      }
      if(method==='PUT'&&(!action||action==='recognized')){
        const data=await body(request),revision=integer(data.revision,0,Number.MAX_SAFE_INTEGER,'page revision');if(revision!==(row?.revision||0))fail(409,'This page changed on another device. Reload it before saving.');
        if(typeof data.text!=='string'||data.text.length>50000)fail(400,'Page text must be at most 50,000 characters.');
        const recognized=action==='recognized',layout=recognized?checkedLayout(data.layout):parse(row?.layout||'{}',{}),protectedText=row&&(row.reviewed||row.source==='manual'||row.text!==row.original_text),replace=recognized&&!protectedText&&(row?.source==='pending'||!row||data.force===true),text=recognized&&!replace?(row?.text||''):data.text,source=recognized?(replace?(data.source==='embedded'?'embedded':'ocr'):row.source):'manual',updated=now(),next=revision+1;
        const original=recognized&&replace?data.text:row?.original_text||'',reviewed=recognized?row?.reviewed||0:data.reviewed===true?1:0,engine=recognized?String(data.engine||'Browser OCR').slice(0,120):row?.engine||'',confidence=recognized&&Number.isFinite(data.confidence)?Math.max(0,Math.min(100,data.confidence)):row?.confidence??null,seconds=recognized&&Number.isFinite(data.processing_seconds)?Math.max(0,Math.min(3600,data.processing_seconds)):row?.seconds??null;
        await query(db,'INSERT OR IGNORE INTO midad_pages(owner,document_id,page,updated) VALUES(?,?,?,?)',owner,id,page,updated).run();
        const results=await db.batch([
          query(db,'INSERT OR IGNORE INTO midad_revisions(owner,document_id,page,revision,text,reviewed,at) SELECT owner,document_id,page,revision,text,reviewed,updated FROM midad_pages WHERE owner=? AND document_id=? AND page=? AND revision=?',owner,id,page,revision),
          query(db,'UPDATE midad_pages SET text=?,original_text=?,normalized=?,source=?,confidence=?,reviewed=?,revision=?,layout=?,engine=?,seconds=?,error=?,updated=? WHERE owner=? AND document_id=? AND page=? AND revision=?',text,original,normalizeSearch(text),source,confidence,reviewed,next,JSON.stringify(layout),engine,seconds,'',updated,owner,id,page,revision),
        ]);if(!results[1].meta.changes)fail(409,'This page changed on another device. Reload it before saving.');
        return json(pageData(await query(db,'SELECT * FROM midad_pages WHERE owner=? AND document_id=? AND page=?',owner,id,page).first(),doc,page));
      }
      if(action==='prepare')return json({requires_client_ocr:true,...pageData(row,doc,page)});
    }
    fail(404,'This operation is unavailable on the website.');
  }catch(error){if(error.status)return json({detail:error.message},error.status);console.error('Midad API failed',{path,method,error:String(error?.message||error)});return json({detail:'The website could not complete this request. Your saved data is retained. Please retry.'},503);}
}

async function searchLibrary(db,owner,url,id){
  const text=(url.searchParams.get('q')||'').slice(0,200),words=normalizeSearch(text).split(' ').filter(Boolean).slice(0,12),mode=url.searchParams.get('mode')||'all';if(!words.length)return json({results:[],total:0,indexedPages:0});
  let filter="p.owner=? AND p.text<>''";const args=[owner];if(id){filter+=' AND p.document_id=?';args.push(id);}if(url.searchParams.get('reviewed_only')==='true')filter+=' AND p.reviewed=1';
  const token=w=>'% '+w.replace(/[\\%_]/g,'\\$&')+' %';
  filter+=' AND ('+(mode==='phrase'?"(' '||p.normalized||' ') LIKE ? ESCAPE '\\'":words.map(()=>"(' '||p.normalized||' ') LIKE ? ESCAPE '\\'").join(mode==='any'?' OR ':' AND '))+')';
  if(mode==='phrase')args.push(token(words.join(' ')));else args.push(...words.map(w=>mode==='prefix'?token(w).replace(' %','%'):token(w)));
  const limit=integer(url.searchParams.get('limit')||20,1,100,'result count'),offset=integer(url.searchParams.get('offset')||0,0,100000,'result offset');
  const total=(await query(db,'SELECT COUNT(*) AS n FROM midad_pages p WHERE '+filter,...args).first()).n;
  const indexed=(await query(db,"SELECT COUNT(*) AS n FROM midad_pages WHERE owner=? AND text<>''",owner).first()).n;
  const rows=await all(db,'SELECT p.page,p.document_id,p.text,p.source,p.reviewed,d.title FROM midad_pages p JOIN midad_documents d ON d.owner=p.owner AND d.id=p.document_id WHERE '+filter+' ORDER BY d.title,p.page LIMIT ? OFFSET ?',...args,limit,offset);
  return json({results:rows.map(p=>{const at=Math.max(0,normalizeSearch(p.text).indexOf(words[0])-100);return {documentId:p.document_id,title:p.title,page:p.page,excerpt:p.text.slice(at,at+650),reviewed:!!p.reviewed,source:p.source};}),total,indexedPages:indexed});
}

async function hostedSpeech(data){
  if(data.backend!=='space')fail(503,'Local neural narration is unavailable on the website. Choose Device voice or Hosted VoiceTut.');
  const voices=['Mohammed','Ahmed','Ali','Hassan','Karim','Mahmoud','Mostafa','Ramy','Shaker','Tareq','Yehia','Youssef','Hadeer','Hanan','Mariam','Rana','Sarah','Yasmin','Yara'];
  if(data.provider!=='voicetut'||typeof data.text!=='string'||!data.text.trim()||data.text.length>3000||!voices.includes(data.speaker)||!['ar','en','arz'].includes(data.language))fail(400,'Choose a supported voice and 1–3,000 characters.');
  const origin='https://mohammedaly22-voicetut-tts.hf.space';
  async function call(endpoint,values){const submitted=await fetch(origin+'/gradio_api/call/'+endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({data:values}),signal:AbortSignal.timeout(30000)});if(!submitted.ok)fail(503,'Hosted VoiceTut is unavailable. Try a device voice.');const {event_id}=await submitted.json();if(!/^[a-zA-Z0-9-]+$/.test(event_id||''))fail(503,'Hosted narration returned an invalid job.');const stream=await fetch(origin+'/gradio_api/call/'+endpoint+'/'+event_id,{signal:AbortSignal.timeout(180000)});const reader=stream.body.getReader(),decoder=new TextDecoder();let pending='',event='',output=null,bytes=0;
    try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>1000000)fail(503,'Hosted narration returned too much data.');pending+=decoder.decode(value,{stream:true});let end;while((end=pending.indexOf('\n'))>=0){const line=pending.slice(0,end).trim();pending=pending.slice(end+1);if(line.startsWith('event:'))event=line.slice(6).trim();if(line.startsWith('data:')&&event==='error')fail(503,'Hosted VoiceTut is busy or its GPU quota is exhausted. Choose a device voice.');if(line.startsWith('data:')&&event==='complete'){output=parse(line.slice(5).trim(),null);return output;}}}}finally{await reader.cancel().catch(()=>{});}fail(503,'Hosted narration ended without audio.');}
  const info=await call('info',[]);if(info?.[0]?.mock!==false)fail(503,'Hosted VoiceTut is not running real narration. Choose a device voice.');
  const result=await call('synthesize',[data.text,data.language==='en'?'en':'arz','builtin',data.speaker,null,'',32,2,1,false]);const url=new URL(result?.[0]?.url||'',origin);if(url.origin!==origin)fail(503,'Hosted narration returned an unexpected audio address.');
  const audio=await fetch(url,{signal:AbortSignal.timeout(60000),redirect:'manual'});if(!audio.ok)fail(503,'Generated narration could not be downloaded.');return new Response(audio.body,{headers:{'Content-Type':'audio/wav','Cache-Control':'no-store'}});
}
