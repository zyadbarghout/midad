import {runtime} from './runtime.js';
import {escapeHTML as esc} from './state.js';
import {mediaCacheName} from './account-scope.js';
import {createSpeechPlayback} from './device-speech.js';

export const VOICETUT_MODEL='mohammedaly22/VoiceTut-TTS';
export const VOICETUT_VOICES=['Mohammed','Ahmed','Ali','Hassan','Karim','Mahmoud','Mostafa','Ramy','Shaker','Tareq','Yehia','Youssef','Hadeer','Hanan','Mariam','Rana','Sarah','Yasmin','Yara'];
export function speechEndpoint(settings){
  const base=(settings.speechEndpoint||'').trim().replace(/\/$/,'');
  if(!base)return '/api/speech';
  const url=new URL(base);
  if(url.protocol!=='https:'&&!(url.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(url.hostname)))throw Error('Use HTTPS, or a local speech server on localhost.');
  return base;
}
export async function synthesizeText(text,settings,signal){
  text=text.trim();if(!text)throw Error('Select or enter some text to narrate.');
  const limit=(settings.speechBackend||'local')==='local'?4000:3000;
  if(text.length>limit)throw Error(`Please narrate up to ${limit.toLocaleString()} characters at a time.`);
  const speaker=settings.speechVoice||'Mohammed';
  const language=/[\u0600-\u06ff]/.test(text)?'ar':'en';
  const endpoint=speechEndpoint(settings);
  // Keep existing default-server recordings reachable after moving to the proxy.
  const cacheEndpoint=endpoint==='/api/speech'?'http://127.0.0.1:8000':endpoint;
  const fingerprint=JSON.stringify(['voicetut-0.4.0',VOICETUT_MODEL,cacheEndpoint,settings.speechBackend||'local',speaker,text,...(language==='en'?['en']:[])]);
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(fingerprint));
  const key=new URL('./generated-audio/'+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')+'.wav',import.meta.url).href;
  let cache;
  try{cache=await caches.open(mediaCacheName());const saved=await cache.match(key);if(saved)return {blob:await saved.blob(),cached:true};}catch{}
  let response;
  try{response=await fetch(endpoint+'/v1/tts/synthesize',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({provider:'voicetut',text,speaker,backend:settings.speechBackend||'local',language}),signal});}
  catch(e){if(e.name==='AbortError')throw e;throw Error('The speech service is unreachable. Try a device voice, or retry when the service is available.');}
  if(!response.ok){const body=await response.json().catch(()=>({}));throw Error(typeof body.detail==='string'?body.detail:'VoiceTut synthesis failed ('+response.status+').');}
  if(!(response.headers.get('Content-Type')||'').startsWith('audio/'))throw Error('The speech server returned no playable audio.');
  const blob=await response.blob();if(blob.size<44)throw Error('The generated audio is empty.');
  let saved=false;try{if(cache){await cache.put(key,new Response(blob,{headers:{'Content-Type':blob.type}}));saved=true;}}catch{}
  return {blob,cached:false,saved};
}
export function speechPanel(settings,text='',editable=false){
  return `<section class="side-panel speech-panel"><div class="eyebrow">VOICE TUT · TEXT TO AUDIO</div><h2>Listen to the text</h2><p class="reader-help">Synthetic narration with VoiceTut-TTS. Its Egyptian Arabic pronunciation may differ from classical Arabic.</p><label for="tts-backend">Generate with</label><select id="tts-backend"><option value="device" ${settings.speechBackend==='device'?'selected':''}>Device voice - immediate</option><option value="space" ${settings.speechBackend==='space'?'selected':''}>Hugging Face · hosted VoiceTut</option>${runtime.processing==='browser'?'':`<option value="local" ${settings.speechBackend==='local'?'selected':''}>Local VoiceTut model</option>`}</select><p id="tts-privacy" class="reader-help">${settings.speechBackend==='device'?'Uses an installed device voice. No text is uploaded; audio downloads and seeking are unavailable.':settings.speechBackend==='local'?'Local inference needs model installation. Text stays on the Midad service.':'The text you generate is sent to the model author’s Hugging Face Space. Requires internet and available GPU quota.'}</p><label id="tts-voice-label" for="tts-voice">Neural voice</label><select id="tts-voice">${VOICETUT_VOICES.map(v=>`<option ${v===settings.speechVoice?'selected':''}>${v}</option>`).join('')}</select><div id="tts-device-options" ${settings.speechBackend==='device'?'':'hidden'}><label>Device voice<select id="tts-system-voice"><option value="">Automatic for Arabic / English</option></select></label><label class="account-copy"><input id="tts-allow-online" type="checkbox" ${settings.allowOnlineSpeech?'checked':''}> Allow online system voices. Text may be sent to my operating-system voice provider.</label><p class="reader-help">Install an Arabic voice in your device's accessibility or speech settings for local Arabic narration.</p></div>${editable?'<p class="reader-help">Use extracted page text or paste your own transcription. Review OCR against the original before narration.</p>':''}<label for="tts-text">${editable?'Text to narrate':'Passage or selected text'}</label><textarea id="tts-text" dir="auto" rows="4" maxlength="4000">${esc(text)}</textarea><div class="speech-actions"><button id="tts-generate" class="btn btn-dark">Generate & play</button><button id="tts-cancel" class="btn btn-outline" hidden>Cancel</button></div><p id="tts-status" role="status" class="reader-help">Generated audio is saved for replay on this device.</p><audio id="tts-player" controls hidden aria-label="VoiceTut generated narration"></audio><a id="tts-download" class="text-link" hidden download="midad-voicetut.wav">Download generated audio ↓</a></section>`;
}
export function mountSpeech({area,getState,update,notice,draftId,draftCache=new Map()}){
  if(!area)return {dispose(){},speak(){}};
  const $=id=>area.querySelector('#'+id),events=new AbortController();
  let request=null,objectUrl=null,disposed=false,lastError='';
  const playback=createSpeechPlayback($('tts-player'));
  if(draftId)$('tts-text').value=draftCache.get(draftId)??getState().drafts[draftId]??$('tts-text').value;
  const on=(id,type,fn)=>$(id).addEventListener(type,fn,{signal:events.signal});
  const status=text=>{$('tts-status').textContent=text;};
  playback.onError=text=>{lastError=text;status(text);notice(text);};
  const cancel=()=>{request?.abort();request=null;playback.cancel();$('tts-cancel').hidden=true;$('tts-generate').disabled=false;};
  const speak=async(text=$('tts-text').value)=>{
    cancel();lastError='';$('tts-player').pause();$('tts-text').value=text;
    const controller=new AbortController();request=controller;
    $('tts-generate').disabled=true;$('tts-cancel').hidden=false;
    status(getState().settings.speechBackend==='local'?'Loading the local VoiceTut model and generating…':'Generating with hosted VoiceTut… This may wait in the Hugging Face GPU queue.');
    const timer=setTimeout(()=>controller.abort(),300000);
    try{
      if(getState().settings.speechBackend==='device'){
        $('tts-player').hidden=true;$('tts-download').hidden=true;
        await playback.speak(text,getState().settings.rate,{allowOnline:getState().settings.allowOnlineSpeech,voiceName:getState().settings.deviceVoice});
        status('Reading with your chosen device voice. Use the page player to pause or resume.');return true;
      }
      const result=await synthesizeText(text,getState().settings,controller.signal);
      if(disposed||request!==controller)return;
      if(objectUrl)URL.revokeObjectURL(objectUrl);
      objectUrl=URL.createObjectURL(result.blob);$('tts-player').src=objectUrl;$('tts-player').hidden=false;$('tts-player').playbackRate=getState().settings.rate;
      $('tts-download').href=objectUrl;$('tts-download').hidden=false;
      status(result.cached?'Playing saved VoiceTut audio.':result.saved?'VoiceTut audio ready. Saved for offline replay.':'VoiceTut audio ready. Browser storage could not save it; download a copy to keep it.');
      try{await $('tts-player').play();}catch{status('Audio ready. Press play to listen.');}
      return true;
    }catch(error){if(!disposed&&request===controller){lastError=controller.signal.aborted?'Generation cancelled or timed out.':error.message;status(lastError);if(!controller.signal.aborted)notice(error.message);}}
    finally{clearTimeout(timer);if(request===controller){request=null;$('tts-generate').disabled=false;$('tts-cancel').hidden=true;}}
  };
  on('tts-generate','click',()=>speak());
  on('tts-cancel','click',()=>{cancel();status('Generation cancelled.');});
  const voiceControls=()=>{
    const device=$('tts-backend').value==='device',allow=$('tts-allow-online').checked;
    $('tts-device-options').hidden=!device;$('tts-voice').hidden=device;$('tts-voice-label').hidden=device;
    const select=$('tts-system-voice'),selected=getState().settings.deviceVoice||'';
    select.innerHTML='<option value="">Automatic for Arabic / English</option>'+(globalThis.speechSynthesis?.getVoices()||[]).map(v=>`<option value="${esc(v.name)}" ${v.name===selected?'selected':''} ${!v.localService&&!allow?'disabled':''}>${esc(v.name)} (${esc(v.lang)})${v.localService?' - installed':' - online'}</option>`).join('');
    const backend=$('tts-backend').value;
    $('tts-privacy').textContent=backend==='device'?(allow?'Uses your device speech service. Online system voices may send text to the operating-system voice provider. No audio file or seeking.':'Uses an installed local device voice. No text is uploaded; audio downloads and seeking are unavailable.'):backend==='local'?'Local inference needs model installation. Text stays on the Midad service.':'The text you generate is sent to the model author’s Hugging Face Space. Requires internet and available GPU quota.';
  };
  globalThis.speechSynthesis?.addEventListener('voiceschanged',voiceControls,{signal:events.signal});voiceControls();
  on('tts-allow-online','change',()=>{cancel();update(s=>{s.settings.allowOnlineSpeech=$('tts-allow-online').checked;});voiceControls();});
  on('tts-system-voice','change',()=>{cancel();update(s=>{s.settings.deviceVoice=$('tts-system-voice').value;});});
  on('tts-backend','change',()=>{cancel();status('Voice mode updated. Press Listen or Generate & play to hear the text.');const backend=$('tts-backend').value;if(!update(s=>{s.settings.speechBackend=backend;}))notice('Voice preference could not be saved.');voiceControls();});
  on('tts-voice','change',()=>{cancel();$('tts-player').pause();status('Voice updated. Press Generate & play to hear it.');if(!update(s=>{s.settings.speechVoice=$('tts-voice').value;}))notice('Voice preference could not be saved.');});
  on('tts-text','input',()=>{if(request){cancel();status('Text changed. Press Generate & play when ready.');}if(draftId){const value=$('tts-text').value;draftCache.set(draftId,value);if(!update(s=>{s.drafts[draftId]=value;}))status('Text is kept in this tab but could not be saved.');}});
  return {speak,cancel,playback,get lastError(){return lastError;},dispose(){disposed=true;cancel();events.abort();playback.dispose();$('tts-player').pause();if(objectUrl)URL.revokeObjectURL(objectUrl);}};
}
