// A common player for generated audio and installed device voices.
// Device speech sends no text to a server and has no audio file or seek position.
export function createSpeechPlayback(audio,{engine=globalThis.speechSynthesis,Utterance=globalThis.SpeechSynthesisUtterance}={}){
  const events=new EventTarget();let device=false,paused=true,version=0;
  const emit=name=>events.dispatchEvent(new Event(name));
  const handlers=new Map();
  for(const name of ['play','pause','ended','timeupdate','durationchange','loadedmetadata','emptied','error']){
    const handler=()=>{if(!device)emit(name);};handlers.set(name,handler);audio.addEventListener(name,handler);
  }
  const stopDevice=()=>{version++;if(device){engine?.cancel();paused=true;device=false;emit('emptied');}};
  const playback={
    addEventListener:(...args)=>events.addEventListener(...args),
    removeEventListener:(...args)=>events.removeEventListener(...args),
    get paused(){return device?paused:audio.paused;},
    get duration(){return device?NaN:audio.duration;},
    get currentTime(){return device?0:audio.currentTime;},
    set currentTime(value){if(!device)audio.currentTime=value;},
    getAttribute:name=>device&&name==='src'?'device-speech':audio.getAttribute(name),
    play:async()=>{if(device){engine.resume();paused=false;emit('play');}else await audio.play();},
    pause:()=>{if(device){engine.pause();paused=true;emit('pause');}else audio.pause();},
    cancel:()=>{stopDevice();audio.pause();},
    async speak(text,rate=1,{allowOnline=false,voiceName=''}={}){
      if(!engine||!Utterance)throw Error('Device speech is unavailable. Choose a neural voice in Listen.');
      stopDevice();audio.pause();const generation=++version;let voices=engine.getVoices();
      if(!voices.length)voices=await new Promise(resolve=>{
        const done=()=>{clearTimeout(timer);engine.removeEventListener('voiceschanged',done);resolve(engine.getVoices());};
        const timer=setTimeout(done,1500);engine.addEventListener('voiceschanged',done,{once:true});
      });
      if(generation!==version)throw new DOMException('Narration cancelled','AbortError');
      const language=/[\u0600-\u06ff]/.test(text)?'ar':'en',eligible=voices.filter(v=>(allowOnline||v.localService===true)&&v.lang.toLowerCase().startsWith(language));
      const voice=eligible.find(v=>v.name===voiceName)||eligible.find(v=>v.localService===true)||eligible[0];
      if(!voice)throw Error(`No ${language==='ar'?'Arabic':'English'} device voice is available. Install one in device settings, explicitly allow online system voices in Listen, or choose Hosted VoiceTut.`);
      const utterance=new Utterance(text);device=true;paused=false;
      utterance.voice=voice;utterance.lang=voice.lang;utterance.rate=rate;
      utterance.onstart=()=>{if(generation===version)emit('play');};
      utterance.onend=()=>{if(generation===version){paused=true;emit('ended');}};
      utterance.onerror=event=>{if(generation===version){paused=true;emit('pause');playback.onError?.('Device narration failed: '+event.error+'. Try another voice.');emit('error');}};
      engine.speak(utterance);emit('play');return true;
    },
    dispose(){stopDevice();for(const [name,handler] of handlers)audio.removeEventListener(name,handler);}
  };
  return playback;
}
