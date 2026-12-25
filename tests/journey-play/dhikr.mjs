// One whole walk of remembrance: four stands, each text put together from memory, coins gathered on the way, and the sources at the end.
import {play,wait} from './browser.mjs';
await play('dhikr',{speed:2.2},async(b,ok)=>{
  const {run,until}=b;await b.go();
  await run(`$('#go').click();const p=(await import('./journey-world.js')).places.dhikr;J.save.x=p.x;J.save.y=p.y+20;J.save.hour=10`);await wait(400);
  await run('J.startWalk();J.goToGoal()');
  for(let k=0;k<4;k++){
    if(!await until('J.desk',25000)){ok('stand '+(k+1)+' is reached',false);return;}
    await wait(600);const before=await run('return J.save.loose.length');
    await run(`const r=J.desk.c.s.rounds[0];$('#fold').click();for(const x of r.say){$('#desk [data-phrase="'+x.phrase+'"]').click();$('#desk [data-n="'+x.n+'"]').click();}$('#here').click()`);await wait(700);
    const [lying,shown]=await run(`return [J.save.loose.length,$('#folio').open]`);ok('stand '+(k+1)+' scatters coins',lying>before,lying+' lie about');
    if(k===3){ok('the texts and their sources are shown at the end',shown&&await run(`return $$('#folio .source a').length>0`));break;}
    for(let r=0;r<3;r++)for(const p of await run('return J.save.loose.slice(0,6)')){await run(`J.stroll([${p}])`);await wait(260);}
    await run('J.goToGoal()');
  }
  ok('coins were gathered',await run('return J.save.coins>10&&!J.save.walk'),await run('return J.save.coins')+' in the purse');
  // A walk outlives a reload, and can be left.
  await run(`$('#folio').close();J.startWalk();J.save.loose=[[J.save.x+400,J.save.y+10]];localStorage.setItem('midad-journey-v1',JSON.stringify(J.save))`);const held=await run('return JSON.stringify(J.save.walk)');
  await b.go();await run(`$('#go').click()`);ok('a walk is kept over a reload',await run('return JSON.stringify(J.save.walk)')===held&&await run('return J.save.loose.length')===1);
  await run(`$('#open-book').click()`);await wait(200);await run(`$('#walk-stop').click()`);ok('and can be left',await run('return !J.save.walk&&!J.save.loose.length'));
});
