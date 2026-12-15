import test from 'node:test';
import assert from 'node:assert/strict';
import {createSpeechPlayback} from '../www/device-speech.js';

class Audio extends EventTarget{paused=true;duration=10;currentTime=0;getAttribute(){return 'audio.wav';}pause(){this.paused=true;this.dispatchEvent(new Event('pause'));}async play(){this.paused=false;this.dispatchEvent(new Event('play'));}}
class Engine extends EventTarget{voices=[{lang:'ar-SA',localService:true}];getVoices(){return this.voices;}speak(utterance){this.last=utterance;utterance.onstart();}pause(){this.didPause=true;}resume(){this.didResume=true;}cancel(){this.didCancel=true;}}

test('device narration pauses, resumes and advances only on the current utterance',async()=>{
  const engine=new Engine(),audio=new Audio(),player=createSpeechPlayback(audio,{engine,Utterance:class{constructor(text){this.text=text;}}});
  let ended=0;player.addEventListener('ended',()=>ended++);
  await player.speak('العلم',1);const old=engine.last;
  assert.equal(old.voice.lang,'ar-SA');assert.equal(player.paused,false);assert.ok(Number.isNaN(player.duration));
  player.pause();assert.equal(player.paused,true);await player.play();assert.equal(engine.didResume,true);
  await player.speak('القراءة');old.onend();assert.equal(ended,0);
  engine.last.onend();assert.equal(ended,1);assert.equal(player.paused,true);player.dispose();
});

test('missing Arabic voice gives an actionable error without sending text elsewhere',async()=>{
  const engine=new Engine();engine.voices=[{lang:'en-US'}];
  const player=createSpeechPlayback(new Audio(),{engine,Utterance:class{}});
  await assert.rejects(()=>player.speak('العلم'),/No Arabic device voice/);assert.equal(engine.last,undefined);player.dispose();
});

test('normal generated audio retains its playback events and seek position',async()=>{
  const audio=new Audio(),player=createSpeechPlayback(audio,{engine:new Engine(),Utterance:class{}});let plays=0;
  player.addEventListener('play',()=>plays++);await player.play();player.currentTime=4;
  assert.equal(plays,1);assert.equal(player.currentTime,4);assert.equal(player.duration,10);player.dispose();
});

test('online system voices require explicit consent and a chosen eligible voice is respected',async()=>{
  const engine=new Engine();engine.voices=[{name:'Online Arabic',lang:'ar-SA',localService:false}];
  const player=createSpeechPlayback(new Audio(),{engine,Utterance:class{}});
  await assert.rejects(()=>player.speak('العلم'),/No Arabic device voice/);
  await player.speak('العلم',1,{allowOnline:true,voiceName:'Online Arabic'});
  assert.equal(engine.last.voice.name,'Online Arabic');player.dispose();
});

test('cancelling while device voices load cannot start speech later',async()=>{
  const engine=new Engine();engine.voices=[];
  const player=createSpeechPlayback(new Audio(),{engine,Utterance:class{}}),pending=player.speak('العلم');
  player.cancel();engine.voices=[{lang:'ar-SA',localService:true}];engine.dispatchEvent(new Event('voiceschanged'));
  await assert.rejects(pending,{name:'AbortError'});assert.equal(engine.last,undefined);player.dispose();
});
