// Plays one chapter of the game from start to end, with deliberate slips first: node tests/journey-play/chapter.mjs <0-6> [mission]
// It answers from journey.json, so it proves that every mission can be finished, is paid as promised, and shows its sources.
import {play} from './browser.mjs';
import {hands} from './player.mjs';
const part=Number(process.argv[2]),only=process.argv[3];
const mission=id=>`
  const m=J.game.missions.find(x=>x.id==='${id}');
  const fail=t=>{throw Error('${id} '+(J.current()?.p.step)+': '+t)};let coins=J.save.coins,tried=0;const first=coins;
  $('#open-book').click();
  const mates=J.game.missions.filter(x=>x.quire===m.quire),gate=mates.find(x=>x.gate),bind=mates.find(x=>x.bind);
  if(gate===m)for(const x of mates)if(x!==m&&$('[data-start="'+x.id+'"]'))fail('open before its gate: '+x.id);
  if(m!==bind&&$('[data-start="'+bind.id+'"]'))fail('binding open too early');
  $('[data-start="'+m.id+'"]').click();if(!$('#go'))fail('no way to accept');$('#go').click();
  while(J.current()?.m.id===m.id){
    const c=J.current(),n=c.p.step,s=c.s;let slips=0;
    $('#open-book').click();$('[data-visit]').click();await nap(90);J.save.loose=[];const indoors=['read','pair'].includes(s.type);await until(()=>!$('#act').hidden&&!$('#folio').open&&$('#act').textContent.startsWith('ادخل واقرأ')===indoors,'act button');
    $('#act').click();if(indoors){await until(()=>$('#folio').open,'the lectern');if(J.inside?.id!==s.at)fail('read outside its house');window.rooms=(window.rooms||0)+1;}else if(!$('#folio').open)fail('page did not open');
    if(s.type==='read'){
      if($('.ask'))fail('question shown before folding');$('#fold').click();
      const parts=()=>$$('.part');if(parts().some((e,i)=>s.parts.includes(e.textContent)))fail('folded part shows its words');
      if(n%2){$('#again').click();slips++;if($('.ask'))fail('question stays while reading');$('#fold').click();}
      else if(m.id.length%2){const k=(s.answer+1)%s.parts.length;parts()[k].click();slips++;if(c.p.step!==n||parts()[k].textContent!==s.parts[k])fail('wrong part');}
      parts()[s.answer].click();if(!$('.source a'))fail('no source shown');if(parts().some((e,i)=>e.textContent!==s.parts[i]))fail('page not open after answer');$('#go').click();
    }else if(s.type==='pair'){
      const heap=s.pages.flatMap(g=>g.parts).length;
      if(heap<=9&&!s.pages[0].whole)for(const [k,g] of s.pages.entries()){
        if(!$('.strips')||$$('.strips [data-i]').length!==heap-(k?s.pages[0].parts.length:0))fail('heap is wrong');
        $$('[data-i]').find(e=>+e.dataset.i||+e.dataset.k!==k).click();slips++;if($('#mended').textContent)fail('wrong strip was laid');
        for(let i=0;i<g.parts.length;i++){$('[data-k="'+k+'"][data-i="'+i+'"]').click();if(i<g.parts.length-1&&$('#mended').textContent.trim()!==g.parts.slice(0,i+1).join(' '))fail('mended out of order');}
        window.torn=(window.torn||0)+1;
      }
      for(let q=0;q<2;q++){
        const g=s.pages[(q+n)%2],off=g===s.pages[1]?s.pages[0].parts.length:0;if($('#ask').textContent!==g.ask)fail('wrong question');
        if(!q){$$('.part')[(off+g.answer+1)%heap].click();slips++;if(c.p.round)fail('wrong part accepted');}
        $$('.part')[off+g.answer].click();if(!$('.source a'))fail('no source shown');
        if(q&&n%2===0){$('#folio').close();await until(()=>$('#folio').open&&$('.recap'),'summary after Escape',2000);if($('#folio').textContent.includes('undefined'))fail('undefined in pair recap');}
        $('#go').click();
      }
    }else if(s.type==='gate'){
      for(let i=0;i<s.asks.length;i++){
        const right=[].concat(s.asks[i].card);
        if(i===1){$$('[data-card]').find(e=>!right.includes(e.dataset.card)).click();slips++;if((c.p.round||0)!==i)fail('wrong card opened a lock');}
        const el=$('[data-card="'+right[0]+'"]');if(!el)fail('card missing '+right[0]);
        el.click();if(!$('.source a'))fail('no source on card');$('#go').click();
      }
      if($('.recap'))$('#go').click();
    }else{
      $('#go').click();
      if(s.type==='gather'){
        for(let i=0;i<s.items.length;i++){await tap(...w.gatherSpots[i],()=>$('#folio').open&&$('#folio .kicker')?.textContent.includes(s.title),'leaf '+i);if(!$('#folio .source'))fail('leaf without source');$('#go').click();}
      }else if(s.type==='sort'){
        const row=w.spots(s),real=s.items.map((x,i)=>i).filter(i=>s.items[i].stand!==-1);
        const lay=async(k,list)=>{
          if(!($('#folio').open&&$('#folio h2')?.textContent.endsWith(s.stands[k]))){
            if($('#folio').open)$('#no').click();
            await tap(...row[k],()=>($('#folio').open&&$('#folio h2')?.textContent.endsWith(s.stands[k]))||Math.hypot(J.save.x-row[k][0],J.save.y-row[k][1])<26,'stand '+k);
            if(!$('#folio').open){await until(()=>!$('#act').hidden&&$('#act').textContent.includes(s.stands[k]),'stand label');$('#act').click();}
          }
          for(const i of list)if(c.p.put[i]!==k)$('[data-n="'+i+'"]').click();
          for(const i of list)if(c.p.put[i]!==k)fail('paper '+i+' went to '+c.p.put[i]+' not '+k);
        };
        const a=real[0],z=real.find(i=>s.items[i].stand!==s.items[a].stand),bad=i=>i===a?s.items[z].stand:i===z?s.items[a].stand:s.items[i].stand;
        for(let k=0;k<s.stands.length;k++)await lay(k,real.filter(i=>bad(i)===k));
        if($('#seal-here').hidden)fail('cannot seal from the stand');$('#no').click();await until(()=>!$('#seal').hidden,'seal button');
        const box=$('#seal').getBoundingClientRect(),top=document.elementFromPoint(box.x+5,box.y+5);if(top!==$('#seal'))fail('seal is covered by '+top?.id);
        const lamps=s.layout==='lamps';$('#seal').click();slips++;if(c.p.placed.length!==(lamps?real.length-2:0)||c.p.step!==n)fail('first seal is wrong '+c.p.placed.length);
        if(!lamps&&!$('#say').textContent.includes((2).toLocaleString('ar-EG')))fail('count of errors: '+$('#say').textContent);
        if(!lamps&&n%2){$('#seal').click();slips++;if(c.p.placed.length!==real.length-2)fail('second seal kept a wrong paper');await until(()=>$('#seal').hidden,'seal hides');}
        for(const i of [a,z])await lay(s.items[i].stand,[i]);
        $('#seal-here').click();
        if(!$('#folio').open||!$('.recap')||!$('.source'))fail('no recap');
        if($('#folio').textContent.includes('undefined'))fail('undefined in recap');
        $('#go').click();
      }else{
        await until(()=>!$('#desk').hidden,'desk');
        if(s.type==='sun'){
          for(const [i,k] of s.marks.entries()){
            const set=h=>{$('#hour').value=h;$('#hour').dispatchEvent(new Event('input'));$('#here').click();},[lo,hi]=w.signs[k.when];
            if(i%2){set(lo-.3);slips++;set(lo-.3);if((c.p.round||0)!==i)fail('wrong hour accepted');}
            set((lo+hi)/2);if(i<s.marks.length-1&&c.p.round!==i+1)fail('right hour refused '+k.when);await nap(80);
          }
        }else if(s.type==='pay'){
          const set=(i,k)=>{while(Number($('[data-w="'+i+'"]').dataset.side)!==k)$('[data-w="'+i+'"]').click();};
          for(const [i,r] of s.rounds.entries()){
            const many=s.weights.length;let pick=null;
            for(let q=0;q<3**many&&!pick;q++){const t=s.weights.map((_,j)=>Math.floor(q/3**j)%3);if(s.weights.reduce((k,x,j)=>k+[0,x,-x][t[j]],0)===r.due)pick=t;}
            if(!pick)fail('no way to weigh '+r.have);
            if(i<2){set(0,1);$('#here').click();slips++;if($('#next')&&r.due!==s.weights[0])fail('wrong weight accepted');}
            for(let j=0;j<many;j++)set(j,pick[j]);
            $('#here').click();if(!$('#next'))fail('right weight refused '+r.have);$('#next').click();
          }
        }else if(s.type==='beads'){
          for(const [i,r] of s.rounds.entries()){
            if($('[data-phrase]'))fail('phrases shown with the text');if(!$('#desk .arabic').textContent.includes(r.text))fail('text not shown');$('#fold').click();if($('#desk').textContent.includes(r.text))fail('text stays while threading');
            const lay=(p,k)=>{$('[data-phrase="'+p+'"]').click();$('[data-n="'+k+'"]').click();};
            if(!i){$('#here').click();for(const x of r.say)lay(x.phrase,x.n===s.counts[0]?s.counts[1]:s.counts[0]);$('#here').click();slips+=2;if(c.p.round)fail('wrong count accepted');$('#again').click();if($('[data-phrase]'))fail('phrases shown with the text');$('#fold').click();}
            for(const x of [...r.say].reverse())lay(x.phrase,x.n);await nap(120);$('#here').click();if(i<s.rounds.length-1&&c.p.round!==i+1)fail('right beads refused '+r.when);
          }
        }else if(s.type==='weigh'){
          for(const [i,r] of s.rounds.entries()){
            const go=(a,b)=>{$('[data-first="'+a+'"]').click();$('[data-rule="'+b+'"]').click();$('#here').click();};
            if(!i){$('#here').click();go(1-r.heavy,r.rule);go(r.heavy,(r.rule+1)%s.rules.length);slips+=2;if(c.p.round)fail('wrong verdict accepted');}
            go(r.heavy,r.rule);
          }
        }else{
          const turn=(i,k)=>{while(Number($('[data-w="'+i+'"]').dataset.side)!==k)$('[data-w="'+i+'"]').click();};
          $('#point').click();$('[data-w="2"]').click();slips++;if($('#folio').open)fail('lucky guess won');$('#point').click();
          const known=()=>w.oneOdd(c.p.find.left);
          while(!known()){
            if(c.p.find.log.length>=s.most)fail('out of weighings');
            // Of many fair weighings, take the one whose worst answer leaves the fewest cases.
            let best=null,score=1e9;for(let q=0;q<30000;q++){const k=1+q%4,mix=Array.from({length:s.count},(_,i)=>[Math.random(),i]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]),side=Array(s.count).fill(0);for(let j=0;j<k;j++){side[mix[j]]=1;side[mix[k+j]]=2;}const [,left]=w.weighOdd(c.p.find.left,side);if(left.length<score){score=left.length;best=side;}}
            for(let i=0;i<s.count;i++)turn(i,best[i]);$('#here').click();
          }
          const odd=c.p.find.left[0][0];$('#point').click();$('[data-w="'+odd+'"]').click();
        }
        await until(()=>$('#folio').open,'recap');
        if($('#folio').textContent.includes('undefined'))fail('undefined in recap');
        $('#go').click();
      }
    }
    if(c.p.step!==n+1)fail('step did not advance '+s.type);
    tried+=slips;const paid=J.save.coins-coins-(window.extra||0);window.extra=0;const due=w.wage(s)+(slips?0:10);if(paid!==due)fail('paid '+paid+' not '+due);coins=J.save.coins;
    if($('#walk')){if(m.gain&&!$('.card'))fail('no card shown');$('#walk').click();}
  }
  const kept=JSON.parse(localStorage.getItem('midad-journey-v1'));
  if(kept.progress[m.id].step!==m.steps.length||kept.coins!==J.save.coins)fail('not saved');
  return m.id+' '+m.steps.length+' steps, '+tried+' slips, +'+(coins-first);`;
await play('chapter-'+part,{speed:9,w:1100,h:700},async(b,ok)=>{
  await b.go();await b.run(hands(part));
  const ids=await b.run(`return J.game.missions.filter(m=>m.quire===J.game.quires[${part}].id).map(m=>m.id)`);
  for(const id of ids){
    if(only&&id!==only){await b.run(`J.save.progress['${id}']={step:J.game.missions.find(m=>m.id==='${id}').steps.length,placed:[]}`);continue;}
    ok(await b.run(mission(id)),true);
  }
  ok('papers read inside houses',true,await b.run('return window.rooms||0')+', torn pages mended '+await b.run('return window.torn||0'));
});
