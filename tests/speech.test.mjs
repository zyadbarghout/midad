import test from 'node:test';
import assert from 'node:assert/strict';
import {synthesizeText} from '../www/speech.js';

test('VoiceTut sends exact selected text, voice and backend, then replays cached audio offline',async()=>{
  const originalFetch=globalThis.fetch,originalCaches=globalThis.caches;
  const saved=new Map();let requests=0;
  globalThis.caches={open:async()=>({match:async key=>saved.get(key)?.clone(),put:async(key,value)=>saved.set(key,value.clone())})};
  globalThis.fetch=async(url,options)=>{assert.equal(url,'/api/speech/v1/tts/synthesize');requests++;const body=JSON.parse(options.body);assert.equal(body.text,'الكلام ١٢٣');assert.equal(body.speaker,'Ahmed');assert.equal(body.backend,'local');return new Response(new Uint8Array(100),{headers:{'Content-Type':'audio/wav'}});};
  try{
    const settings={speechVoice:'Ahmed',speechBackend:'local'};
    const first=await synthesizeText('الكلام ١٢٣',settings);assert.equal(first.cached,false);assert.equal(first.saved,true);
    globalThis.fetch=async()=>{throw Error('offline');};
    const replay=await synthesizeText('الكلام ١٢٣',settings);assert.equal(replay.cached,true);assert.equal(requests,1);
    assert.equal((await synthesizeText('الكلام ١٢٣',{...settings,speechEndpoint:'http://127.0.0.1:8000'})).cached,true);
    await assert.rejects(()=>synthesizeText('different text',settings),/unreachable/);
    await assert.rejects(()=>synthesizeText('الكلام ١٢٣',{...settings,speechVoice:'Ali'}),/unreachable/);
  }finally{globalThis.fetch=originalFetch;globalThis.caches=originalCaches;}
});
test('VoiceTut errors remain explicit and failed cache writes never claim offline storage',async()=>{
  const originalFetch=globalThis.fetch,originalCaches=globalThis.caches;
  globalThis.caches={open:async()=>({match:async()=>null,put:async()=>{throw Error('full');}})};
  try{
    globalThis.fetch=async()=>new Response(JSON.stringify({detail:'GPU quota exhausted'}),{status:503,headers:{'Content-Type':'application/json'}});
    await assert.rejects(()=>synthesizeText('abc',{}),/GPU quota exhausted/);
    globalThis.fetch=async()=>new Response(new Uint8Array(100),{headers:{'Content-Type':'audio/wav'}});
    assert.equal((await synthesizeText('abc',{})).saved,false);
    await assert.rejects(()=>synthesizeText('x'.repeat(3001),{speechBackend:'space'}),/3,000/);
  }finally{globalThis.fetch=originalFetch;globalThis.caches=originalCaches;}
});
