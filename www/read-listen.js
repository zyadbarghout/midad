import {runtime} from './runtime.js';
import {escapeHTML as esc} from './state.js';
import {preparePageText} from './documents.js';
import {audioTime} from './audio-tools.js';

// Bound generation to a short passage. Text is preserved, never reconstructed.
export function narrationChunks(text,limit=300){
  const chunks=[];let rest=String(text).trim();
  while(rest){
    if(rest.length<=limit){chunks.push(rest);break;}
    const section=rest.slice(0,limit+1);let cut=-1;
    for(const match of section.matchAll(/[.!?؟؛\n]\s+/g))if(match.index>limit/3)cut=match.index+match[0].length;
    if(cut<0)cut=section.lastIndexOf(' ');
    if(cut<1)cut=limit;
    chunks.push(rest.slice(0,cut).trim());rest=rest.slice(cut).trim();
  }
  return chunks;
}

export function readerWorkspace(settings={}){
  return `<div class="reader-experience-bar"><div role="group" aria-label="Reader workspace">${[['read','Read'],['listen','Read & listen'],['study','Study & notes']].map(([mode,label])=>`<button class="btn btn-outline" data-workspace-mode="${mode}" aria-pressed="${mode==='study'}">${label}</button>`).join('')}</div><label class="reader-voice-choice">Voice<select id="reader-voice-mode" aria-label="Page narration voice">${[['device','Device voice · immediate'],['local','Neural VoiceTut'],['space','Hosted VoiceTut']].filter(([value])=>value!=='local'||runtime.processing!=='browser').map(([value,label])=>`<option value="${value}" ${value===(settings.speechBackend||'local')?'selected':''}>${label}</option>`).join('')}</select></label><button id="reader-narrate-page" class="btn btn-dark">▷ Listen to this page</button></div>`;
}
export function readalongPanel(){
  return `<section id="readalong-panel" class="readalong-panel" hidden aria-labelledby="readalong-title"><div class="section-head"><div><div class="eyebrow">FOLLOW THE TEXT</div><h2 id="readalong-title">Page narration</h2></div><button id="readalong-stop" class="btn btn-outline">Stop narration</button></div><p id="readalong-status" role="status"></p><label class="audio-auto-next"><input id="readalong-next" type="checkbox"> Continue to the next page</label><div id="readalong-text" dir="auto"></div><p class="reader-help">Synthetic page narration follows the highlighted passage. OCR can contain errors; compare it with the original scan. Highlighting advances by passage.</p></section>`;
}
export function listeningDock(b){
  return `<section id="listening-dock" class="listening-dock" aria-label="Read and listen player" hidden><div class="dock-book"><img src="${esc(b.cover)}" alt=""><div><b>${esc(b.title)}</b><span id="dock-context">Listen alongside the original</span></div></div><div class="dock-controls"><button id="dock-back" class="btn btn-outline" aria-label="Back 15 seconds">−15</button><button id="dock-play" class="btn btn-dark" aria-label="Play audio">Play</button><button id="dock-forward" class="btn btn-outline" aria-label="Forward 30 seconds">+30</button></div><div class="dock-timeline"><input id="dock-seek" type="range" min="0" max="1" value="0" step="0.1" aria-label="Audio playback position" disabled><output id="dock-time">0:00 / 0:00</output></div><label class="dock-source-label"><span class="sr-only">Audio source</span><select id="dock-source">${b.tracks.length?'<option value="recorded">Recorded audiobook</option>':''}<option value="page">Page narration</option></select></label></section>`;
}

export function mountReadListen({area,b,speech,getPage,onMode,prefs,go,notice,signal}){
  const $=id=>area.querySelector('#'+id),options={signal},recorded=$('book-audio'),generated=speech.playback||$('tts-player');
  // Keep the followed text beside the original scan on wide screens.
  $('reader-listen-panel').prepend($('readalong-panel'));
  if(recorded){
    const sources=document.createElement('div');sources.className='listen-source-tabs';sources.setAttribute('role','group');sources.setAttribute('aria-label','Choose listening source');
    sources.innerHTML='<button class="btn btn-outline" data-listen-source="recorded" aria-pressed="true">Human recording</button><button class="btn btn-outline" data-listen-source="page" aria-pressed="false">Page narration</button>';
    area.querySelector('.pdf-sidebar').prepend(sources);
  }
  let source=recorded?'recorded':'page',mode=prefs.mode||'study',sequence=null,token=0,pendingPage=null;
  const player=()=>source==='recorded'?recorded:generated;
  const on=(id,event,fn)=>$(id)?.addEventListener(event,fn,options);
  on('reader-voice-mode','change',()=>{$('tts-backend').value=$('reader-voice-mode').value;$('tts-backend').dispatchEvent(new Event('change'));});
  on('tts-backend','change',()=>{$('reader-voice-mode').value=$('tts-backend').value;});
  const sync=()=>{
    const audio=player(),duration=Number.isFinite(audio?.duration)?audio.duration:0,time=audio?.currentTime||0;
    $('dock-seek').disabled=!duration;$('dock-seek').max=String(duration||1);$('dock-seek').value=String(time);
    $('dock-time').textContent=audioTime(time)+' / '+audioTime(duration);
    $('dock-play').textContent=audio&&!audio.paused?'Pause':'Play';$('dock-play').setAttribute('aria-label',audio&&!audio.paused?'Pause audio':'Play audio');
    $('dock-source').value=source;
    area.querySelectorAll('[data-listen-source]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.listenSource===source)));
    area.classList.toggle('narrating-page',source==='page'&&!$('readalong-panel').hidden);
    $('listening-dock').hidden=mode!=='listen'&&(!audio||audio.paused);
    area.classList.toggle('has-listening-dock',!$('listening-dock').hidden);
    $('dock-context').textContent=source==='recorded'?b.tracks.find(t=>t.id===$('pdf-track')?.value)?.title+' · independent of scan pages':sequence?`Narrating page ${sequence.page} · reading page ${getPage()}`:'Page narration · generated from text';
  };
  const setMode=value=>{
    mode=value;prefs.mode=value;area.dataset.workspace=value;
    area.querySelectorAll('[data-workspace-mode]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.workspaceMode===value)));
    onMode(value);sync();
  };
  const stop=(cancel=true)=>{token++;sequence=null;pendingPage=null;if(cancel){speech.cancel?.();generated.pause();}$('readalong-stop').disabled=true;$('reader-narrate-page').disabled=false;};
  const narrate=async()=>{
    if(!sequence||signal.aborted)return;
    const current=sequence,version=token;
    $('readalong-status').textContent=`Preparing passage ${current.index+1} of ${current.chunks.length} · page ${current.page}${current.reviewed?' · reviewed text':' · unreviewed text'}`;
    area.querySelectorAll('[data-readalong-chunk]').forEach((span,index)=>{span.classList.toggle('is-speaking',index===current.index);if(index===current.index)span.setAttribute('aria-current','true');else span.removeAttribute('aria-current');});
    const followed=$('readalong-text'),active=followed.querySelector('.is-speaking');
    if(active){const top=active.getBoundingClientRect().top-followed.getBoundingClientRect().top;if(top<0||top>followed.clientHeight-60)followed.scrollTop+=top-20;}
    const ok=await speech.speak(current.chunks[current.index]);
    if(signal.aborted||version!==token)return;
    $('readalong-status').textContent=ok?`Passage ${current.index+1} of ${current.chunks.length} · page ${current.page}${current.reviewed?' · reviewed text':' · unreviewed text'}`:speech.lastError||'Narration could not start. Choose a voice in Listen and retry.';
    if(!ok)stop(false);sync();
  };
  const start=async()=>{
    if($('reader-narrate-page').disabled)return;
    stop();const version=token,page=getPage();source='page';setMode('listen');$('readalong-panel').hidden=false;$('readalong-stop').disabled=false;$('readalong-text').textContent='';$('readalong-status').textContent='Loading text from page '+page+'…';
    $('reader-narrate-page').disabled=true;
    try{
      const data=await preparePageText(b,page,{signal,onProgress:text=>{if(version===token)$('readalong-status').textContent=text;}});if(signal.aborted||version!==token)return;
      if(!data.text?.trim())throw Error('No readable text on this page yet. Use Extract book text below, or add a transcription in Correct text.');
      const chunks=narrationChunks(data.text);sequence={page,chunks,index:0,reviewed:data.reviewed};
      $('readalong-title').textContent='Read & listen · page '+page;
      $('readalong-text').innerHTML=chunks.map((text,index)=>`<span data-readalong-chunk="${index}">${esc(text)}</span>`).join(' ');
      if(innerWidth<1150)$('readalong-panel').scrollIntoView({behavior:'smooth',block:'start'});
      recorded?.pause();await narrate();
    }catch(error){if(!signal.aborted&&version===token){$('readalong-status').textContent=error.message;notice(error.message);stop(false);}}
    finally{if(!signal.aborted&&version===token)$('reader-narrate-page').disabled=false;}
  };
  area.addEventListener('click',event=>{const button=event.target.closest('[data-workspace-mode]');if(button)setMode(button.dataset.workspaceMode);},options);
  on('reader-narrate-page','click',start);
  on('readalong-stop','click',()=>{stop();$('readalong-status').textContent='Narration stopped. Your PDF page stays open.';sync();});
  const selectSource=value=>{player()?.pause();stop();source=value;sync();};
  on('dock-source','change',()=>selectSource($('dock-source').value));
  area.addEventListener('click',event=>{const button=event.target.closest('[data-listen-source]');if(button)selectSource(button.dataset.listenSource);},options);
  on('dock-play','click',async()=>{
    const audio=player();if(source==='page'&&!audio?.getAttribute('src')){await start();return;}
    if(!audio)return;
    if(audio.paused){try{await audio.play();}catch{notice('Audio is not ready. Open Listen to choose a recording or generate page narration.');}}
    else audio.pause();sync();
  });
  for(const [id,offset] of [['dock-back',-15],['dock-forward',30]])on(id,'click',()=>{const audio=player();if(Number.isFinite(audio?.duration)){audio.currentTime=Math.max(0,Math.min(audio.duration,audio.currentTime+offset));sync();}});
  on('dock-seek','input',()=>{const audio=player();if(Number.isFinite(audio?.duration))audio.currentTime=Number($('dock-seek').value);sync();});
  for(const audio of [recorded,generated].filter(Boolean)){
    for(const event of ['pause','timeupdate','durationchange','loadedmetadata','emptied','ended'])audio.addEventListener(event,sync,options);
    audio.addEventListener('play',()=>{source=audio===recorded?'recorded':'page';sync();},options);
  }
  generated.addEventListener('ended',async()=>{
    if(!sequence)return;
    if(sequence.index+1<sequence.chunks.length){sequence.index++;await narrate();}
    else if($('readalong-next').checked&&sequence.page===getPage()&&getPage()<b.pages){pendingPage=getPage()+1;$('readalong-status').textContent='Opening the next page…';go(`pdf/${b.id}/${pendingPage}`);}
    else{$('readalong-status').textContent='Page narration complete. Choose another page to continue.';stop(false);sync();}
  },options);
  generated.addEventListener('error',()=>{if(sequence){$('readalong-status').textContent=speech.lastError||'Audio playback failed. Choose another voice and retry.';stop(false);sync();}},options);
  on('tts-generate','click',()=>stop(false));on('tts-text','input',()=>stop(false));
  area.addEventListener('midad:pagechange',()=>{
    if(pendingPage===getPage()){pendingPage=null;start();}
    else if(sequence&&sequence.page!==getPage())$('readalong-next').checked=false;
    sync();
  },options);
  setMode(mode);
  return()=>{token++;sequence=null;speech.cancel?.();};
}
