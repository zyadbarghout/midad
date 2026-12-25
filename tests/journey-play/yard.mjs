// Building on the player's land with the real controls: money, places, moving, turning, taking away and reloading. «phone» does it on a small touch screen.
import {play,wait} from './browser.mjs';
const phone=process.argv[2]==='phone';
await play(phone?'yard-phone':'yard',phone?{w:390,h:844,mobile:true}:{w:934,h:830},async(b,ok)=>{
  const {run}=b,press=id=>run(`$('${id}').click()`);
  await b.go();await press('#go');await run('J.save.coins=90;J.save.active=null');await wait(400);await press('#open-yard');await wait(1500);
  ok('the shelf shows what can be paid for',await run(`return $$('.shelf button').length>20&&$$('.shelf button:not(:disabled)').length>5`));
  await press('[data-k=home2]');await wait(400);await press('#set-down');await wait(400);ok('a house costs 45',await run('return J.save.coins===45&&J.save.land.length===1'));
  await press('[data-k=kiosk]');await wait(200);await press('#turn-it');await press('#set-down');await wait(400);ok('a kiosk costs 40',await run('return J.save.coins===5&&J.save.land.length===2'));
  await run('J.save.coins=900');await press('#out');await press('#open-yard');
  for(const [k,n] of [['paving',5],['bedding',3],['cypress',3],['fence',4],['roadLamp',2],['palm',2],['blossom',2],['home0',1],['well',1],['tent',1]])for(let i=0;i<n;i++){if(!i)await press(`[data-k=${k}]`);await press('#set-down');if(i===n-1&&await run(`return Boolean($('#back'))`))await press('#back');}
  ok('a village is built',await run('return J.save.land.length>=20'),await run('return J.save.land.length')+' things');
  const [x,y]=await run(`const l=await import('./journey-land.js'),[x,y]=l.middleOf(J.save.land[0]),q=J.scene.project(x,20,y);return [q.x,q.y]`);
  for(const type of ['mousePressed','mouseReleased'])await b.send('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});await wait(200);
  ok('a press picks a house',await run(`return $('#yard').textContent.includes('بيت صغير')`));
  const [coins,many]=await run('return [J.save.coins,J.save.land.length]');await press('#move-it');await press('#set-down');await press('#turn-it');await press('#take-away');
  ok('taking it away gives the whole price back',await run(`return J.save.coins===${coins+45}&&J.save.land.length===${many-1}`));
  await press('#out');await run('J.save.x=1950;J.save.y=1640');await wait(1200);ok('the gate of the land offers to build',await run(`return $('#act').textContent`)==='ابنِ في أرضك');
  const held=await run(`const l=JSON.stringify(J.save.land);localStorage.setItem('midad-journey-v1',JSON.stringify(J.save));return l`);await b.go();ok('everything is there after a reload',await run('return JSON.stringify(J.save.land)')===held);
});
