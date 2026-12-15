import {escapeHTML as esc} from './state.js';

export const AUDIO_RATES=[.75,.8,1,1.2,1.25,1.5,1.75,2];
export function audioTime(seconds){
  const value=Math.max(0,Math.floor(Number(seconds)||0));
  return value>=3600?`${Math.floor(value/3600)}:${String(Math.floor(value/60)%60).padStart(2,'0')}:${String(value%60).padStart(2,'0')}`:`${Math.floor(value/60)}:${String(value%60).padStart(2,'0')}`;
}
export function audioTools(settings){
  return `<div class="audio-transport" role="group" aria-label="Recording navigation"><button id="audio-back" class="btn btn-outline">↶ 15 sec</button><button id="audio-forward" class="btn btn-outline">30 sec ↷</button></div><label for="book-audio-speed">Playback speed</label><select id="book-audio-speed">${AUDIO_RATES.map(rate=>`<option value="${rate}" ${rate===(settings.audioRate||1)?'selected':''}>${rate}×</option>`).join('')}</select><label class="audio-auto-next"><input id="audio-auto-next" type="checkbox" ${settings.audioAutoNext?'checked':''}> Play next recording automatically</label><label for="audio-sleep">Sleep timer</label><select id="audio-sleep"><option value="off">Off</option>${[5,10,15,30,60].map(n=>`<option value="${n}">${n} minutes</option>`).join('')}<option value="track">End of this recording</option></select><p id="audio-sleep-status" role="status">Timer off</p><details class="audio-bookmark-panel"><summary>Audio bookmarks</summary><label for="audio-bookmark-label">Bookmark label (optional)</label><input id="audio-bookmark-label" maxlength="240" placeholder="A point to revisit"><button id="audio-add-bookmark" class="btn btn-outline">Bookmark this moment</button><div id="audio-bookmarks"></div></details>`;
}

export function mountAudioTools({area,b,getState,update,notice,signal}){
  const $=id=>area.querySelector('#'+id),audio=$('book-audio');
  if(!audio)return()=>{};
  const options={signal},trackSelect=$('pdf-track');
  const on=(id,type,fn)=>$(id).addEventListener(type,fn,options);
  let currentTrack='',ready=false,lastSave=0,requestedTime=null,deadline=0,endOfTrack=false,ticker=null,disposed=false;
  const status=text=>{$('book-audio-status').textContent=text;};
  const save=()=>{
    if(disposed||!ready||!currentTrack||!Number.isFinite(audio.currentTime))return;
    update(s=>{s.audioProgress[currentTrack]={time:audio.ended?0:Math.min(audio.currentTime,86399),at:new Date().toISOString()};});
  };
  const clearTimer=()=>{deadline=0;endOfTrack=false;clearInterval(ticker);ticker=null;};
  const expire=()=>{audio.pause();save();clearTimer();$('audio-sleep').value='off';$('audio-sleep-status').textContent='Sleep timer finished. Recording paused; your place is saved.';};
  const tick=()=>{
    if(!deadline)return;
    if(Date.now()>=deadline){expire();return;}
    $('audio-sleep-status').textContent='Pauses in '+audioTime(Math.ceil((deadline-Date.now())/1000));
  };
  const drawMarks=()=>{
    const marks=b.tracks.flatMap(t=>(getState().audioBookmarks?.[t.id]||[]).map(m=>({...m,track:t})));
    $('audio-bookmarks').innerHTML=marks.length?marks.sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).map(m=>`<div class="audio-bookmark"><button data-audio-jump="${m.id}" data-track="${m.track.id}"><b>${esc(m.label||'Bookmarked moment')}</b><span>${esc(m.track.title)} · ${audioTime(m.time)}</span></button><button data-audio-remove="${m.id}" data-track="${m.track.id}" aria-label="Remove bookmark ${esc(m.label||audioTime(m.time))}">×</button></div>`).join(''):'<p>Save a moment to return to it later. Bookmarks are included in your study backup.</p>';
  };
  const loadTrack=(time=null)=>{
    ready=false;requestedTime=time;currentTrack=trackSelect.value;
    audio.src=b.tracks.find(t=>t.id===currentTrack).file;
    audio.playbackRate=Number($('book-audio-speed').value);
    status('Press play to listen. Playback position is remembered.');
  };
  trackSelect.value=b.tracks.slice().sort((a,z)=>(getState().audioProgress[z.id]?.at||'').localeCompare(getState().audioProgress[a.id]?.at||''))[0].id;
  on('pdf-track','change',()=>{save();audio.pause();loadTrack();});
  audio.addEventListener('loadedmetadata',()=>{
    const time=requestedTime??getState().audioProgress[currentTrack]?.time??0;
    if(Number.isFinite(audio.duration))audio.currentTime=Math.min(time,Math.max(0,audio.duration-.1));
    requestedTime=null;ready=true;
  },options);
  audio.addEventListener('timeupdate',()=>{tick();if(Date.now()-lastSave>5000){save();lastSave=Date.now();}},options);
  audio.addEventListener('pause',save,options);
  audio.addEventListener('play',tick,options);
  window.addEventListener('pagehide',save,options);
  document.addEventListener('visibilitychange',tick,options);
  audio.addEventListener('error',()=>status('Audio could not load. Reconnect, or save the recordings offline first.'),options);
  audio.addEventListener('ended',()=>{
    save();
    if(endOfTrack||(deadline&&Date.now()>=deadline)){expire();return;}
    const next=b.tracks[b.tracks.findIndex(t=>t.id===currentTrack)+1];
    if(next&&getState().settings.audioAutoNext){trackSelect.value=next.id;loadTrack(0);audio.play().catch(()=>{if(!disposed)status('Next recording ready. Press play to continue.');});}
    else status('Recording complete.'+(next?' Choose the next recording above.':''));
  },options);
  on('book-audio-speed','change',()=>{
    const rate=Number($('book-audio-speed').value);
    if(update(s=>{s.settings.audioRate=rate;}))audio.playbackRate=rate;
    else $('book-audio-speed').value=String(getState().settings.audioRate||1);
  });
  on('audio-auto-next','change',()=>{if(!update(s=>{s.settings.audioAutoNext=$('audio-auto-next').checked;}))$('audio-auto-next').checked=!!getState().settings.audioAutoNext;});
  for(const [id,offset] of [['audio-back',-15],['audio-forward',30]])on(id,'click',()=>{if(ready&&Number.isFinite(audio.duration)){audio.currentTime=Math.max(0,Math.min(audio.duration,audio.currentTime+offset));save();}});
  on('audio-sleep','change',()=>{
    clearTimer();const value=$('audio-sleep').value;
    if(value==='track'){endOfTrack=true;$('audio-sleep-status').textContent='Pauses at the end of this recording, before automatic next playback.';}
    else if(value==='off')$('audio-sleep-status').textContent='Timer off';
    else{deadline=Date.now()+Number(value)*60000;tick();ticker=setInterval(tick,1000);}
  });
  on('audio-add-bookmark','click',()=>{
    if(!ready){notice('Wait for the recording to load before bookmarking.');return;}
    const mark={id:crypto.randomUUID(),time:Math.min(audio.currentTime,86399),label:$('audio-bookmark-label').value.trim(),createdAt:new Date().toISOString()};
    if(update(s=>{const marks=s.audioBookmarks[currentTrack]||[];if(marks.length>=1000)throw Error('Remove an audio bookmark before adding more.');s.audioBookmarks[currentTrack]=[...marks,mark];})){$('audio-bookmark-label').value='';drawMarks();notice('Audio moment bookmarked at '+audioTime(mark.time)+'.');}
  });
  $('audio-bookmarks').addEventListener('click',event=>{
    const jump=event.target.closest('[data-audio-jump]'),remove=event.target.closest('[data-audio-remove]'),button=jump||remove;if(!button)return;
    const track=button.dataset.track;
    if(remove){if(update(s=>{s.audioBookmarks[track]=(s.audioBookmarks[track]||[]).filter(m=>m.id!==button.dataset.audioRemove);}))drawMarks();return;}
    const mark=getState().audioBookmarks[track]?.find(m=>m.id===button.dataset.audioJump);if(!mark)return;
    if(track!==currentTrack){save();audio.pause();trackSelect.value=track;loadTrack(mark.time);}
    else if(ready){audio.currentTime=Math.min(mark.time,Math.max(0,audio.duration-.1));save();}
    status('Bookmarked moment at '+audioTime(mark.time)+'. Press play to listen.');
  },options);
  drawMarks();loadTrack();
  return()=>{save();disposed=true;clearTimer();};
}
