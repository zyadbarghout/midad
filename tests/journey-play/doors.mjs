// Doors, rooms and what is kept: G walks in and out by itself, a reload inside a room loses nothing, and nobody is shut in a wall.
import {play,wait} from './browser.mjs';
await play('doors',{speed:2.5,w:1100,h:700},async(b,ok)=>{
  const {run,until}=b,start=async()=>{await b.go();await run(`$('#go').click();J.save.hour=10`);await wait(300);},shut=()=>run(`$('#folio').open&&$('#folio').close()`);
  await start();await run('J.goToGoal()');
  ok('G reaches the door',await until(`J.inside||!$('#act').hidden&&$('#act').textContent.includes('ادخل واقرأ')`));
  if(!await run('return Boolean(J.inside)'))await run(`$('#act').click()`);
  ok('the lectern opens the paper',await until(`$('#folio').open&&J.inside?.id==='hadith'`));
  await run(`$('#fold').click();$$('.part')[J.current().s.answer].click();$('#go').click()`);await shut();await wait(300);
  ok('still inside after reading',await run(`return J.inside?.id==='hadith'`));
  const had=await run('return [J.save.coins,J.current().p.step]');await start();
  const now=await run(`const {places}=await import('./journey-world.js'),p=places.hadith;return {kept:[J.save.coins,J.current().p.step],inside:Boolean(J.inside),far:Math.hypot(J.save.x-p.x,J.save.y-p.y),stuck:J.blocked(J.save.x,J.save.y)}`);
  ok('a reload inside stands before the same door',had.join()===now.kept.join()&&!now.inside&&now.far<90&&!now.stuck,JSON.stringify(now));
  await run(`await J.enter('hadith');J.goToGoal()`);
  ok('G walks out of the door by itself',await until('!J.inside&&J.path.length',9000));
  ok('and on to the next house',await until(`$('#folio').open||!$('#act').hidden&&!J.path.length`,20000));await shut();
  // Set down inside a wall, and with a house built on top of the traveller.
  await run(`const p=(await import('./journey-world.js')).places.quran;J.save.x=p.x;J.save.y=p.y-90`);await wait(700);
  ok('pushed out of a wall',await run('return !J.blocked(J.save.x,J.save.y)'));
  await run(`const l=await import('./journey-land.js');[J.save.x,J.save.y]=l.middleOf({k:'home2',x:5,y:5,r:0});J.save.coins=500`);await wait(200);
  await run(`$('#open-yard').click()`);await wait(300);await run(`$('[data-k=home2]').click()`);await wait(300);await run(`$('#set-down').click();$('#open-yard').click()`);await wait(500);
  ok('not shut in one\'s own house',await run(`const w=await import('./journey-world.js');return J.save.land.length===1&&!J.blocked(J.save.x,J.save.y)&&Boolean(w.route([J.save.x,J.save.y],w.landGate))`));
});
