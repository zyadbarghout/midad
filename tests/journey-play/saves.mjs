// Older saves, the market, the hidden leaves, taking papers back, the lens, the review and the end of the game.
import {play,wait} from './browser.mjs';
import {hands} from './player.mjs';
await play('saves',{speed:9,w:1366,h:800},async(b,ok)=>{
  const {run}=b,keep=save=>run(`localStorage.setItem('midad-journey-v1',${JSON.stringify(JSON.stringify(save))})`);await b.go();
  // From the first version: no coins, no tools, three steps where there are two now, and a later chapter already begun.
  await keep({robe:1,x:1720,y:1310,active:null,progress:{niyya:{step:3,begun:false,placed:[],turn:0},talab:{step:1,begun:false,placed:[]},makka:{step:1,begun:true,placed:[0],turn:0}},leaves:[0,1],seen:[2650],visited:['workshop']});await b.go();
  const old=await run(`$('#go').click();const w=await import('./journey-world.js'),due=J.game.missions.reduce((n,m)=>n+m.steps.slice(0,J.save.progress[m.id]?.step||0).reduce((k,s)=>k+w.wage(s),0),0)+20;
    $('#open-book').click();const begun=Boolean($('[data-start="makka"]')),fresh=Boolean($('[data-start="habasha"]'));$('#no').click();$('#open-satchel').click();const cards=$$('.card').length;$('#no').click();
    return {v:J.save.v,paid:J.save.coins===due,done:J.save.progress.niyya.step===J.game.missions.find(m=>m.id==='niyya').steps.length,begun,fresh,cards,robe:J.save.look.robe,free:!J.blocked(J.save.x,J.save.y)}`);
  ok('an old save is moved over and paid for',old.v===3&&old.paid&&old.done&&old.begun&&!old.fresh&&old.cards===1&&old.robe===1&&old.free,JSON.stringify(old));
  await run(hands(0).replace("$('#go').click();",''));
  ok('the market sells everything once',await run(`
    const shop=async()=>{if(!J.inside)await J.enter('souq');const r=J.inside.room;[J.inside.x,J.inside.y]=r.openAt(...r.spots.desk);await nap(200);$('#act').click();};await shop();if(!$('[data-buy="library"]').disabled)throw Error('can buy without money');
    J.save.coins=1710;$('#no').click();await nap(60);await shop();for(const g of ['boots','oil','oil','oil','compass','sabil','grove','lights','library']){const x=$('[data-buy="'+g+'"]');if(!x||x.disabled)throw Error('cannot buy '+g+' with '+J.save.coins);x.click();}
    const left=J.save.coins,oil=J.save.own.oil;$('#no').click();J.leave();return left===0&&oil===3`));
  ok('all hidden leaves can be found and pay ten each',await run(`
    window.mapFrom=250;const before=J.save.coins,had=J.save.leaves.length;for(let i=0;i<w.leafSpots.length;i++){if(J.save.leaves.includes(i))continue;await tap(...w.leafSpots[i],()=>J.save.leaves.includes(i)||($('#folio').open&&$('#folio .kicker')?.textContent.includes('ورقة متفرقة')),'leaf '+i);if($('#folio').open){if(!$('#folio .source a'))throw Error('no source');$('#go').click();}await nap(40);}
    return J.save.leaves.length===w.leafSpots.length&&J.save.coins-before===10*(w.leafSpots.length-had)`));
  ok('a paper can be taken back, and Escape does not lose the summary',await run(`
    J.save.progress={sanad:{step:0,begun:true,placed:[]}};J.save.active='sanad';const c=J.current(),s=c.s,[x,y]=w.spots(s)[0];J.save.x=x;J.save.y=y+4;await nap(120);$('#act').click();
    const el=$('[data-n]'),i=el.dataset.n;el.click();const laid=c.p.put[i]===0;el.click();const back=c.p.put[i]===undefined;$('#no').click();
    for(const [i,x] of s.items.entries())if(x.stand>=0)c.p.put[i]=x.stand;await nap(80);$('#seal').click();$('#folio').close();await nap(60);const again=$('#folio').open&&Boolean($('.recap'));$('#go').click();return laid&&back&&again&&c.p.step===1`));
  ok('the lens is used up',await run(`J.save.own.lens=2;J.save.progress.sanad={step:0,begun:true,placed:[]};await nap(80);$('#hand-lens').click();return J.save.own.lens===1&&$('#say').textContent.includes('العدسة')`));
  // A kiosk lifts the land to its first level, so a right answer pays three. Each passage is paid three times and no more.
  ok('the review pays, and stops paying',await run(`
    J.save.active=null;J.save.reviewed={};J.save.land=[{k:'kiosk',x:0,y:0,r:0}];J.save.progress={niyya:{step:9,placed:[]},talab:{step:9,placed:[]}};for(const k in J.save.progress)J.save.progress[k].step=J.game.missions.find(m=>m.id===k).steps.length;
    const all=J.game.missions.filter(m=>J.save.progress[m.id]).flatMap(m=>m.steps).flatMap(s=>s.pages||(s.type==='read'?[s]:[])),before=J.save.coins;$('#open-satchel').click();$('#review').click();
    for(let i=0;i<all.length*10;i++){const more=$('#more');if(more){more.click();continue;}const q=all.find(q=>q.ask===$('#ask').textContent);$$('.part').find(x=>x.textContent===q.parts[q.answer]).click();$('#go').click();}
    $('#folio').close();const paid=J.save.coins-before;if(paid!==all.length*3*3)throw Error('paid '+paid+' for '+all.length+' passages');return true`));
  ok('the game ends',await run(`
    for(const m of J.game.missions)J.save.progress[m.id]={step:m.steps.length,placed:[]};const last=J.game.missions.at(-1);J.save.progress[last.id]={step:last.steps.length-1,begun:true,placed:[],put:Object.fromEntries(last.steps.at(-1).items.map((x,i)=>[i,x.stand]))};J.save.active=last.id;await nap(100);$('#seal').click();$('#go').click();return $('#folio h2').textContent==='اكتمل المخطوط'`));
});
