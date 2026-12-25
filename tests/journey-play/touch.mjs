// Solid things and the keyboard: a body is thrown about the busiest corners, jumps, lands on low things, and every key does what the list says.
import {play,wait} from './browser.mjs';
await play('touch',{},async(b,ok)=>{
  const {run,key}=b;await b.go();await run(`$('#go').click();J.save.hour=10`);await wait(400);
  const [worst,steps]=await run(`
    const w=await import('./journey-world.js'),r=w.random(7);let worst=99,n=0;
    for(const p of [...Object.values(w.places).map(p=>[p.x,p.y+40]),...w.leafSpots.slice(0,12)]){let [x,y]=w.openAt(...p);
      for(let k=0;k<40;k++){const a=r()*6.283;for(let i=0;i<45;i++){[x,y]=w.slide(x,y,Math.cos(a)*6,Math.sin(a)*6);worst=Math.min(worst,w.clearance(x,y));n++;}}}
    return [worst,n]`);
  ok('nothing is entered in '+steps+' pushes',worst>17,'nearest '+worst.toFixed(1)+' of 18');
  let top=0;await key('Space');for(let i=0;i<14;i++){await wait(40);top=Math.max(top,await run('return J.alt'));}ok('Space jumps',top>35,top.toFixed(0)+' high');
  // Jump toward low things all over the city, as a player would, and end standing on what is there.
  const low=await run(`const w=await import('./journey-world.js'),out=[];for(let y=200;y<4400;y+=8)for(let x=200;x<5600;x+=8)if(w.clearance(x,y)<-3&&w.clearance(x,y,60)>30&&w.liftAt(x,y)>9.5&&out.every(o=>Math.hypot(o[0]-x,o[1]-y)>500)){const o=w.openAt(x,y);if(o&&Math.hypot(o[0]-x,o[1]-y)<55)out.push([x,y,...o]);}return out.filter((_,i)=>i%Math.ceil(out.length/9)===0)`);
  let good=0;for(const [x,y,a,c] of low){
    await run(`J.save.x=${a};J.save.y=${c}`);await wait(350);
    good+=await run(`const w=await import('./journey-world.js');J.hop();for(let i=0;i<70;i++){const dx=${x}-J.save.x,dy=${y}-J.save.y,d=Math.hypot(dx,dy),k=Math.min(1,4/d);if(d>3&&J.alt>8)[J.save.x,J.save.y]=w.slide(J.save.x,J.save.y,dx*k,dy*k,w.clearance,J.alt);await new Promise(r=>requestAnimationFrame(r));}return Math.abs(J.alt-w.liftAt(J.save.x,J.save.y))<3?1:0`);
  }
  ok('lands on low things',good===low.length&&good>0,good+' of '+low.length);
  // The keys.
  await run(`const {places}=await import('./journey-world.js');J.save.x=places.workshop.x;J.save.y=places.workshop.y+60`);await wait(300);
  const from=await run('return [J.save.x,J.save.y,J.yaw]');await key('KeyD',900);const to=await run('return [J.save.x,J.save.y,J.yaw]');ok('D walks and the view follows',Math.hypot(to[0]-from[0],to[1]-from[1])>60&&to[2]!==from[2]);
  await key('KeyG');ok('G walks to the paper',await b.until(`$('#folio').open`,30000));
  await key('Enter');await wait(400);const keys=await run(`return $$('#folio [data-key]').length`);ok('choices carry numbers',keys>1,keys+' choices');
  for(let i=1;i<=keys;i++)await key('Digit'+i),await wait(200);ok('a digit picks one',await run(`return Boolean($('.source a'))`));
  await key('Escape');await wait(400);ok('Escape closes the page',!await run(`return $('#folio').open`));
  await run('J.inside&&J.leave()');await wait(300);
  for(const [code,what,seen] of [['KeyH','the list of keys',`$('#folio .keys')`],['KeyB','the notebook',`$('#folio .missions')`],['KeyC','the satchel',`$('#folio').open`],['KeyP','the wardrobe',`$('#folio').open`]]){
    await key(code);await wait(500);ok(code.at(-1)+' opens '+what,await run(`return Boolean(${seen})`));await key('Escape');await wait(300);
  }
  await run(`J.save.visited=['workshop','hadith','fiqh']`);await key('KeyM');await wait(300);ok('M opens the map',await run(`return $('#map').classList.contains('large')`));
  const here=await run('return [J.save.x,J.save.y]');await key('ArrowRight');await wait(200);await key('Enter');await wait(500);ok('and travels',await run(`return Math.hypot(J.save.x-${here[0]},J.save.y-${here[1]})>300`));
});
