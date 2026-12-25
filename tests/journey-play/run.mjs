// Runs the play checks of the learning game: node tests/journey-play/run.mjs [name ...]
// The chapters run a few at a time. Whatever measures time or pushes the traveller about runs alone, because a busy machine spoils it.
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const here=fileURLToPath(new URL('.',import.meta.url));
const groups=[['chapter 0','chapter 1','chapter 2'],['chapter 3','chapter 4'],['chapter 5','chapter 6'],['saves','yard','yard phone'],['doors'],['touch'],['dhikr'],['smooth']];
const asked=process.argv.slice(2),wanted=groups.map(g=>g.filter(n=>!asked.length||asked.some(a=>n.startsWith(a)))).filter(g=>g.length),failed=[];
if(!wanted.length){console.log('Checks: '+groups.flat().join(', '));process.exit(1);}
for(const group of wanted)await Promise.all(group.map(name=>new Promise(done=>{
  const [file,...more]=name.split(' ');let text='';const p=spawn(process.execPath,[here+file+'.mjs',...more],{cwd:here});
  const stop=setTimeout(()=>{text+='BAD  stopped after four minutes\n';p.kill();},240000);
  for(const s of [p.stdout,p.stderr])s.on('data',d=>text+=d);p.on('exit',code=>{clearTimeout(stop);console.log('== '+name+'\n'+text);if(code!==0)failed.push(name);done();});
})));
console.log(failed.length?'FAILED: '+failed.join(', '):'All play checks passed.');process.exitCode=failed.length?1:0;
