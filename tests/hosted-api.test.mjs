import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {handleAPI,identity,LIMITS} from '../deploy/hosted-api/api.mjs';
import {blankState} from '../www/state.js';

function fixture(){
  const sqlite=new DatabaseSync(':memory:');sqlite.exec(readFileSync(new URL('../deploy/hosted-api/0000_natural_bullseye.sql',import.meta.url),'utf8'));
  const wrap=(sql,args=[])=>({bind:(...values)=>wrap(sql,values),async first(){return sqlite.prepare(sql).get(...args)||null;},async all(){return {results:sqlite.prepare(sql).all(...args)};},async run(){const r=sqlite.prepare(sql).run(...args);return {success:true,meta:{changes:Number(r.changes)}};}});
  const files=new Map(),env={DB:{prepare:sql=>wrap(sql),async batch(statements){sqlite.exec('BEGIN');try{const out=[];for(const s of statements)out.push(await s.run());sqlite.exec('COMMIT');return out;}catch(error){sqlite.exec('ROLLBACK');throw error;}}},BUCKET:{async put(key,data){files.set(key,new Uint8Array(data));},async delete(keys){for(const key of [].concat(keys))files.delete(key);},async get(key,options){const bytes=files.get(key);if(!bytes)return null;const part=options?.range?bytes.slice(options.range.offset,options.range.offset+options.range.length):bytes;return {body:new Blob([part]).stream(),size:bytes.length,httpEtag:'"test"'};}}};
  async function request(path,{user='alice',method='GET',body,headers={}}={}){return handleAPI(new Request('https://midad.test'+path,{method,headers:{...(user?{'oai-authenticated-user-id':user,'oai-authenticated-user-email':user+'@test.invalid'}:{}),...(body!==undefined&&!(body instanceof FormData)?{'Content-Type':'application/json'}:{}),...headers},...(body!==undefined?{body:body instanceof FormData?body:JSON.stringify(body)}:{})}),env);}
  async function upload({user='alice',bytes='%PDF-1.7\n a fixture',pages=1,outline=[]}={}){const form=new FormData();form.set('file',new File([bytes],'Book.pdf',{type:'application/pdf'}));form.set('pages',String(pages));form.set('language','eng');form.set('outline',JSON.stringify(outline));return request('/api/documents',{user,method:'POST',body:form});}
  return {request,upload,files,close:()=>sqlite.close()};
}
test('hosted website requires identity, checks origins and rejects stale account editors',async()=>{
  const f=fixture();try{
    assert.equal((await f.request('/api/documents',{user:null})).status,401);
    const session=await(await f.request('/api/account/session')).json();assert.equal(session.auth,'chatgpt');assert.equal(session.processing,'browser');assert.match(session.user.id,/^[a-f0-9]{32}$/);
    assert.equal((await f.request('/api/account/study',{method:'PUT',headers:{Origin:'https://evil.test'},body:{}})).status,403);
    assert.equal((await f.request('/api/documents',{headers:{'X-Midad-Account':'a'.repeat(32)}})).status,409);
  }finally{f.close();}
});
test('private uploads deduplicate only within an account and enforce file/page limits',async()=>{
  const f=fixture();try{
    const first=await f.upload();assert.equal(first.status,200);const doc=(await first.json()).document;
    assert.equal((await(await f.upload()).json()).duplicate,true);
    const bob=(await(await f.upload({user:'bob'})).json()).document;assert.notEqual(doc.id,bob.id);
    assert.equal((await f.request(`/api/documents/${doc.id}/file`,{user:'bob'})).status,404);
    assert.equal((await f.upload({pages:1001,bytes:'%PDF-distinct'})).status,400);
    assert.equal((await f.upload({bytes:'not a PDF file'})).status,400);
    const list=await(await f.request('/api/documents')).json();assert.equal(list.documents.length,1);assert.equal(list.limits.file,25*1048576);
  }finally{f.close();}
});
test('recognized word geometry and reviewed corrections survive retries and reject stale writes',async()=>{
  const f=fixture();try{
    const id=(await(await f.upload()).json()).document.id,base=`/api/documents/${id}/pages/1`;
    const layout={spans:[{text:'knowledge',rect:{x:.1,y:.2,w:.3,h:.05}}]};
    let response=await f.request(base+'/recognized',{method:'PUT',body:{revision:0,text:'Original knowledge from a source.',layout,source:'ocr'}});assert.equal(response.status,200);const recognized=await response.json();assert.equal(recognized.layout.spans.length,1);
    response=await f.request(base,{method:'PUT',body:{revision:1,text:'Reviewed knowledge from the source.',reviewed:true}});assert.equal(response.status,200);
    assert.equal((await f.request(base,{method:'PUT',body:{revision:1,text:'stale'}})).status,409);
    const retried=await(await f.request(base+'/recognized',{method:'PUT',body:{revision:2,text:'Replacement OCR',layout,force:true}})).json();assert.equal(retried.text,'Reviewed knowledge from the source.');assert.equal(retried.reviewed,true);
    const search=await(await f.request('/api/library/search?q=knowledge&reviewed_only=true')).json();assert.equal(search.total,1);
    const history=await(await f.request(base+'/history')).json();assert.ok(history.revisions.some(r=>r.text==='Original knowledge from a source.'));
    assert.equal((await f.request(base+'/recognized',{method:'PUT',body:{revision:3,text:'x',layout:{spans:[{text:'x',rect:{x:-1,y:0,w:1,h:1}}]}}})).status,400);
    const other=await(await f.request('/api/library/search?q=knowledge',{user:'bob'})).json();assert.equal(other.total,0);
  }finally{f.close();}
});
test('study sync uses revisions and server-side backup validation',async()=>{
  const f=fixture();try{
    const state=blankState();state.drafts.private='Only Alice';
    assert.equal((await f.request('/api/account/study',{method:'PUT',body:{revision:0,state}})).status,200);
    assert.equal((await(await f.request('/api/account/study')).json()).state.drafts.private,'Only Alice');
    assert.equal((await(await f.request('/api/account/study',{user:'bob'})).json()).state,null);
    assert.equal((await f.request('/api/account/study',{method:'PUT',body:{revision:0,state}})).status,409);
    assert.equal((await f.request('/api/account/study',{method:'PUT',body:{revision:1,state:{...state,notes:[{unsafe:true}]}}})).status,400);
  }finally{f.close();}
});

test('malformed JSON, revisions and word boxes are rejected before saved work changes',async()=>{
  const f=fixture();try{
    for(const body of [null,[],true,'invalid'])assert.equal((await f.request('/api/account/study',{method:'PUT',body})).status,400);
    for(const revision of [null,false,''])assert.equal((await f.request('/api/account/study',{method:'PUT',body:{revision,state:blankState()}})).status,400);
    for(const outline of [{},[null]])assert.equal((await f.upload({outline})).status,400);
    const id=(await(await f.upload()).json()).document.id,base=`/api/documents/${id}/pages/1`;
    assert.equal((await f.request(base+'/recognized',{method:'PUT',body:{revision:0,text:'Text',layout:{spans:[null]}}})).status,400);
    assert.equal((await(await f.request(base)).json()).revision,0);
    assert.equal((await(await f.request('/api/account/study')).json()).revision,0);
  }finally{f.close();}
});
test('PDF byte ranges and complete-data deletion remain account scoped',async()=>{
  const f=fixture();try{
    const id=(await(await f.upload()).json()).document.id,other=(await(await f.upload({user:'bob'})).json()).document.id;
    const partial=await f.request(`/api/documents/${id}/file`,{headers:{Range:'bytes=0-4'}});assert.equal(partial.status,206);assert.equal(await partial.text(),'%PDF-');
    assert.equal((await f.request(`/api/documents/${id}/file`,{headers:{Range:'bytes=999-1000'}})).status,416);
    const backup=await f.request('/api/library/backup'),bytes=new Uint8Array(await backup.arrayBuffer());assert.equal(new DataView(bytes.buffer).getUint32(0,true),0x04034b50);assert.ok(bytes.length>200);
    assert.equal((await f.request('/api/account/data',{method:'DELETE',body:{confirm:'wrong'}})).status,400);
    assert.equal((await f.request('/api/account/data',{method:'DELETE',body:{confirm:'DELETE MY MIDAD DATA'}})).status,200);
    assert.equal((await f.request(`/api/documents/${id}/file`)).status,404);
    assert.equal((await f.request(`/api/documents/${other}/file`,{user:'bob'})).status,200);
  }finally{f.close();}
});
test('unavailable or invalid neural choices return useful JSON errors',async()=>{
  const f=fixture();try{
    const response=await f.request('/api/speech/v1/tts/synthesize',{user:'voice-test',method:'POST',body:{provider:'voicetut',backend:'local',text:'Public test',speaker:'Mohammed',language:'en'}});
    assert.equal(response.status,503);assert.match((await response.json()).detail,/Device voice/);
    const invalid=await f.request('/api/speech/v1/tts/synthesize',{user:'voice-test',method:'POST',body:{provider:'voicetut',backend:'space',text:'x',speaker:'unknown',language:'en'}});assert.equal(invalid.status,400);
  }finally{f.close();}
});
