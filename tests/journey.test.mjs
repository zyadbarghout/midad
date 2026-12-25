import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeSearch} from '../reading-room/search-text.js';
import {W,H,BODY,HOP,LAND,landGate,regions,setBuilt,setThings,useGround,clearance,liftAt,slide,openAt,random,roomWalk,homes,trees,isGuest,doorOf,beadsOff,places,spots,bench,leafSpots,gatherSpots,route,blocked,sunHeight,shadowOf,signs,wage,goods,priceOf,join,movedStep,oddCases,weighOdd,oneOdd} from '../reading-room/journey-world.js';
import {catalogue,levels,kindOf,sizeOf,worth,levelOf,fits,squareAt,middleOf,thingAt,freeNear,pointsOf,readLand} from '../reading-room/journey-land.js';
import {make,readRoom} from '../reading-room/journey-models.js';
import {wear,inks,readLook,figure} from '../reading-room/journey-look.js';
import {allRounds,halts,nextHalt,trail,scatter} from '../reading-room/journey-dhikr.js';

const json=name=>JSON.parse(readFileSync(new URL('../reading-room/'+name+'.json',import.meta.url)));
const game=json('journey'),collection=json('collection'),cache={};
const text=(book,page)=>{
  assert.ok(collection.some(b=>b.id===book),book);
  const found=(cache[book]??=json(book))[page-1]?.text;
  assert.ok(found,book+' '+page);return found;
};
const file=name=>{const b=readFileSync(new URL('../reading-room/'+name,import.meta.url));return b.buffer.slice(b.byteOffset,b.byteOffset+b.length);};
// The city as it is drawn. What is solid is measured from the shapes themselves.
const city=make(false,file('journey-props.bin'));useGround(city.walk);
const apart=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const steps=game.missions.flatMap(m=>m.steps.map(s=>({...s,mission:m.id})));
const items=[...game.leaves,...steps.flatMap(s=>(s.items||[]).filter(i=>!i.own).map(i=>({book:s.book,page:s.page,...i})))];

test('every quotation in the game is word for word on its cited page',()=>{
  for(const s of steps.filter(s=>s.type==='read')){
    const page=text(s.book,s.page);
    // Parts follow each other in the book. Only punctuation, numbering and page or line marks may fall between them.
    let at=page.indexOf(s.parts[0]),found=false;
    for(;at>=0&&!found;at=page.indexOf(s.parts[0],at+1)){
      let end=at+s.parts[0].length;
      found=s.parts.slice(1).every(part=>{
        const next=page.indexOf(part,end);
        if(next<0||!/^(?:\[ص: ?\d+ ?\]|[\s\d.,،؛:()«»*"|-])*$/.test(page.slice(end,next)))return false;
        end=next+part.length;return true;
      });
    }
    assert.ok(found,s.mission+': '+s.parts.join(' | '));
    assert.ok(s.parts[s.answer]&&s.ask.endsWith('؟')&&s.note,s.ask);
  }
  for(const i of items){
    assert.ok(text(i.book,i.page).includes(i.text),i.book+' '+i.page+': '+i.text);
    if(i.reveal)assert.ok(text(i.book,i.revealPage||i.page).includes(i.reveal),i.reveal);
  }
  for(const s of steps){
    for(const q of [...(s.marks||[]),...(s.rounds||[]).filter(r=>r.text)])assert.ok(text(q.book||s.book,q.page||s.page).includes(q.text),q.text);
    for(const rule of s.rules||[])assert.ok(text(s.book,s.page).includes(rule),rule);
    if(s.chain)assert.ok(text(s.book,s.items.find(i=>i.stand===0).page).includes(s.chain),s.chain);
  }
});

test('Quran text is never cut and hadith sources are backed by the books',()=>{
  const quotes=[...steps.filter(s=>s.type==='read').map(s=>({...s,text:s.parts.join(' ')})),...items,...steps.filter(s=>s.type==='sort'&&s.also).map(s=>({...s,text:s.items[0].text}))];
  for(const q of quotes){
    assert.doesNotMatch(q.text,/[{}﴿﴾]|@Q/,q.text);
    if(q.grade)assert.ok(text(q.book,q.page).indexOf(q.grade,text(q.book,q.page).indexOf(q.parts?.[0]??q.text))>=0,q.text+' '+q.grade);
    if(!q.also)continue;
    // The second book must carry the same words, then the same collector shortly after.
    const page=normalizeSearch(text(q.also.book,q.also.page)),words=normalizeSearch(q.text).split(' ');
    const grade=normalizeSearch(q.also.quote),span=Math.min(3,words.length);
    const backed=words.slice(0,words.length-span+1).some((_,i)=>{
      const at=page.indexOf(words.slice(i,i+span).join(' '));
      return at>=0&&page.slice(at,at+1600).includes(grade);
    });
    assert.ok(backed,q.also.book+' '+q.also.page+': '+q.text);
  }
});

test('missions can be solved and nothing claims a review it has not had',()=>{
  assert.equal(new Set(game.missions.map(m=>m.id)).size,game.missions.length);
  assert.deepEqual(Object.keys(game.places).sort(),Object.keys(places).sort());
  for(const m of game.missions)assert.ok(places[m.at]&&m.branches.length&&m.steps.length);
  for(const s of steps){
    assert.ok(places[s.at]&&['read','sort','gather','sun','pay','weigh','find','gate','beads'].includes(s.type),s.mission);
    if(s.type!=='sort')continue;
    assert.deepEqual([...new Set(s.items.map(i=>i.stand).filter(i=>i!==-1))].sort(),s.stands.map((_,i)=>i),s.title);
    assert.equal(new Set(s.items.map(i=>i.text)).size,s.items.length);
    if(!s.ordered)continue;
    // Ordered posts follow the book's own order.
    const place=i=>i.page*1e6+text(s.book,i.page).indexOf(i.text);
    const order=s.items.filter(i=>i.stand!==-1&&!i.own).sort((a,b)=>a.stand-b.stand).map(place);
    assert.deepEqual(order,[...order].sort((a,b)=>a-b),s.title);
  }
  assert.equal(game.status==='reviewed',Boolean(game.reviewer));
});

test('a binding mission only asks about texts its quire already showed',()=>{
  const ids=game.quires.map(q=>q.id);
  assert.deepEqual([...new Set(game.missions.map(m=>m.quire))],ids);
  for(const id of ids){
    const all=game.missions.filter(m=>m.quire===id),bind=all.at(-1);
    assert.deepEqual(all.filter(m=>m.bind),[bind],id);
    const met=all.slice(0,-1).flatMap(m=>m.steps).flatMap(s=>s.type==='read'?[{...s,text:s.parts.join(' ')}]:(s.items||[]).map(i=>({book:s.book,page:s.page,...i})));
    const shelves={};
    for(const i of bind.steps[0].items){
      assert.ok(met.some(q=>q.book===i.book&&q.page===i.page&&(q.text+' '+(q.reveal||'')).includes(i.text)),id+': '+i.text);
      (shelves[i.stand]??=new Set()).add(i.book);
    }
    // One author never answers for two stands. The seerah stands are events in one book.
    const books=Object.values(shelves).flatMap(s=>[...s]);
    if(id!=='seerah')assert.equal(new Set(books).size,books.length,id);
  }
});

test('every doorstep, stand, guest house and leaf can be reached on foot',()=>{
  const start=[places.workshop.x,places.workshop.y+40];
  const targets=[...Object.values(places).map(p=>[p.x,p.y]),...leafSpots,...gatherSpots,
    ...steps.filter(s=>s.type==='sort').flatMap(spots),...steps.filter(s=>['pay','weigh','find','beads'].includes(s.type)).map(s=>bench(s.at)),...Object.values(regions).map(r=>[r.x,r.y]),landGate,bench('dhikr'),...homes.filter((_,i)=>isGuest(i)).map(h=>doorOf(h)[0]?doorOf(h):h)];
  assert.equal(leafSpots.length,game.leaves.length);
  for(const s of steps.filter(s=>s.type==='gather'))assert.equal(s.items.length,gatherSpots.length);
  for(const t of targets){
    const path=route(start,t),end=path?.at(-1)||start;
    assert.ok(path&&apart(end,t)<40,'no way to '+t);
    // Nothing on the way is brushed against.
    let from=start;for(const p of path){const n=Math.ceil(apart(from,p)/8);for(let i=1;i<=n;i++)assert.ok(clearance(from[0]+(p[0]-from[0])*i/n,from[1]+(p[1]-from[1])*i/n)>BODY-4,'through something on the way to '+t);from=p;}
  }
});

test('the sundial agrees with the sky and with the words it is asked about',()=>{
  const within=(sign,h)=>assert.ok(h>signs[sign][0]&&h<signs[sign][1],sign+' '+h);
  const when=(from,to,f)=>{for(let h=from;h<to;h+=.001)if(f(h))return h;};
  // True dawn and the end of the white twilight lie at eighteen degrees, the end of the red at twelve.
  within('dawn',when(0,6,h=>sunHeight(h)>=-18));within('zenith',12);within('set',18);
  within('red',when(18,24,h=>sunHeight(h)<=-12));within('white',when(18,24,h=>sunHeight(h)<=-18));
  // The shadow is counted beyond the one that is left at noon.
  within('one',when(12.1,18,h=>shadowOf(h)>=1+shadowOf(12)));within('two',when(12.1,18,h=>shadowOf(h)>=2+shadowOf(12)));
  const [sun]=steps.filter(s=>s.type==='sun'),order=sun.marks.map(m=>signs[m.when]).sort((a,b)=>a[0]-b[0]);
  // No prayer time may be marked before it has come.
  assert.ok(signs.zenith[0]>11.98&&signs.set[0]>17.98);
  order.slice(1).forEach(([a],i)=>assert.ok(a>order[i][1],'signs overlap'));
});

test('the balances can be brought level and the sums follow the quoted rule',()=>{
  // A weight may sit on either pan, or stay off.
  const sums=w=>w.reduce((all,x)=>new Set([...all].flatMap(y=>[y,y+x,y-x])),new Set([0]));
  for(const s of steps.filter(s=>s.type==='pay'))for(const r of s.rounds)assert.ok(sums(s.weights).has(r.due),r.have);
  const digits=t=>Number(t.replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).match(/\d+/)[0]);
  const silver=steps.find(s=>s.type==='pay'&&s.book==='quduri').rounds.filter(r=>r.unit==='درهم');
  for(const r of silver){
    const n=digits(r.have),both=r.have.includes('محمد');
    assert.equal(r.due,n<200?0:both?n/40:5+Math.floor((n-200)/40),r.have);
  }
  for(const s of steps.filter(s=>s.type==='weigh'))for(const r of s.rounds)assert.ok(r.a&&r.b&&[0,1].includes(r.heavy)&&s.rules[r.rule]);
});

test('the odd weight can always be found in the weighings allowed',()=>{
  // Plays against the game's own balance. Coins still open in the same way are alike, so only their number on each pan matters.
  const solve=(cases,s,most)=>{
    if(oneOdd(cases))return true;if(!most||cases.length>2*3**most)return false;
    const kinds={};for(let i=0;i<s.count;i++)(kinds[cases.filter(c=>c[0]===i).map(c=>c[1])]??=[]).push(i);
    const groups=Object.values(kinds),side=Array(s.count).fill(0);
    const place=(n,right,left)=>{
      if(n===groups.length)return right===left&&right>0&&solve(weighOdd(cases,side)[1],s,most-1);
      const g=groups[n];
      for(let a=0;a<=g.length;a++)for(let b=0;a+b<=g.length;b++){
        g.forEach((i,k)=>side[i]=k<a?1:k<a+b?2:0);if(place(n+1,right+a,left+b))return true;
      }
      return false;
    };
    return place(0,0,0);
  };
  const finds=steps.filter(s=>s.type==='find');assert.ok(finds.length);
  for(const s of finds)assert.ok(solve(oddCases(s),s,s.most),s.count+' in '+s.most);
  assert.ok(!solve(oddCases({count:10}),{count:10},2),'ten cannot be settled in two');
});

test('joined readings keep both passages, and an old save lands on the step it had reached',()=>{
  const read=(text,with_)=>({type:'read',at:'hadith',note:text,parts:[text],...(with_&&{with:true})}),sort={type:'sort'};
  const joined=join([read('a'),read('b',true),sort]);
  assert.deepEqual(joined.map(s=>s.type),['pair','sort']);assert.deepEqual(joined[0].pages.map(p=>p.parts[0]),['a','b']);
  // Two old steps became one: nothing done, half done, just done, all done.
  assert.deepEqual([0,1,2,3].map(n=>movedStep(joined,n)),[0,0,1,2]);
});

test('each card is earned before a gate asks for it, and later gates reach further back',()=>{
  const ids=game.quires.map(q=>q.id),rank=id=>ids.indexOf(game.missions.find(m=>m.id===id).quire);
  for(const m of game.missions){
    if(m.bind||m.gate){assert.ok(!m.gain,m.id);continue;}
    assert.ok(text(m.gain.book,m.gain.page).includes(m.gain.text),m.id+': '+m.gain.text);
    assert.doesNotMatch(m.gain.text,/[{}﴿﴾]|@Q/);
  }
  // The quire of dhikr stands open from the start, beside the first one.
  const gates=game.missions.filter(m=>m.gate);
  assert.deepEqual(gates.map(m=>m.quire),ids.slice(1).filter(id=>id!=='dhikr'));
  gates.forEach((g,i)=>{
    const asked=g.steps[0].asks.flatMap(q=>q.card).map(rank);
    assert.ok(asked.every(r=>r<rank(g.id)),g.id);assert.ok(i<2||asked.some(r=>r<rank(g.id)-1),g.id+' only asks about the last quire');
    assert.equal(game.missions.find(m=>m.quire===g.quire),g);
  });
});

test('everything in the market can be paid for without a single perfect answer',()=>{
  const earned=steps.reduce((n,s)=>n+wage(s),0)+game.leaves.length*10;
  const cost=goods.filter(g=>!g.many).reduce((n,g)=>n+Array.from({length:g.max||1},(_,i)=>priceOf(g,i)).reduce((a,b)=>a+b),0);
  assert.ok(cost<=earned,cost+' of '+earned);
  // The land: one of each thing for a player who also reviews, at the lowest pay of two dirhams, three times for each passage read.
  const reviews=steps.filter(s=>s.type==='read').length*3*2,land=catalogue.reduce((n,k)=>n+k.price,0);
  assert.ok(land<=earned+reviews,land+' of '+(earned+reviews));
});

test('beads follow the text: every phrase and every number stands in the quotation',()=>{
  const words=['','','مرتين','ثلاث','أربع','خمس','ست','سبع','ثمان','تسع','عشر'],bare=t=>normalizeSearch(t);
  for(const s of steps.filter(s=>s.type==='beads')){
    assert.equal(s.at,'dhikr');assert.equal(new Set(s.phrases).size,s.phrases.length);
    for(const r of s.rounds){
      assert.ok(r.say.length,r.when);assert.equal(new Set(r.say.map(x=>x.phrase)).size,r.say.length);assert.equal(beadsOff(r.say,r.say),0);
      for(const {phrase,n} of r.say){
        assert.ok(s.phrases[phrase]&&s.counts.includes(n),r.when);
        if(n>1&&words[n])assert.ok(bare(r.text).includes(bare(words[n]).slice(0,3)),r.when+' '+n);
      }
    }
  }
  const say=[{phrase:0,n:33},{phrase:1,n:34}];
  assert.equal(beadsOff(say,[{phrase:1,n:34},{phrase:0,n:33}]),0,'the order is not asked for');
  assert.equal(beadsOff(say,[{phrase:0,n:33}]),1);assert.equal(beadsOff(say,[{phrase:0,n:33},{phrase:1,n:33}]),1);assert.equal(beadsOff(say,[...say,{phrase:2,n:1}]),1);
});

test('the land keeps what is built apart, inside its edge, and safe from a damaged save',()=>{
  const all=new Set();for(const k of catalogue){assert.ok(!all.has(k.id)&&k.price>0&&levels[k.level],k.id);all.add(k.id);assert.ok(k.w<=LAND.cols&&k.d<=LAND.rows);}
  // A thing never opens later than the land can reach with what is already open.
  levels.slice(1).forEach(([name],i)=>assert.ok(catalogue.some(k=>k.level<=i),name));
  let list=[];for(const k of [...catalogue,...catalogue]){const b=freeNear(list,{k:k.id,x:3,y:3,r:list.length%4});if(b){assert.ok(fits(list,b));list=[...list,b];}}
  assert.ok(list.length>catalogue.length);
  for(const b of list){const [w,d]=sizeOf(b);assert.ok(b.x>=0&&b.y>=0&&b.x+w<=LAND.cols&&b.y+d<=LAND.rows);assert.equal(list.filter(o=>o!==b).length,list.length-1);assert.ok(fits(list.filter(o=>o!==b),b),b.k);assert.equal(list[thingAt(list,...middleOf(b))],b);}
  assert.equal(worth(list),list.reduce((n,b)=>n+kindOf(b).price,0));assert.equal(levelOf([]),0);assert.equal(levelOf(list),levels.length-1);
  assert.deepEqual(squareAt(-9e3,9e9,{k:'home2',x:0,y:0,r:0}),{k:'home2',x:0,y:LAND.rows-2,r:0});
  assert.deepEqual(readLand(JSON.parse(JSON.stringify(list))),list);
  assert.deepEqual(readLand([{k:'home2',x:0,y:0,r:0},{k:'home2',x:1,y:1,r:0},{k:'nothing',x:5,y:5,r:0},null,{k:'well',x:'2',y:3,r:0},{k:'well',x:99,y:3,r:0}]),[{k:'home2',x:0,y:0,r:0}]);assert.deepEqual(readLand('x'),[]);
  // Walls hold, paths stay open, and the way in from the road is kept.
  setBuilt(pointsOf([{k:'home2',x:4,y:4,r:0},{k:'paving',x:8,y:4,r:0}],city.outlines));
  assert.ok(blocked(...middleOf({k:'home2',x:4,y:4,r:0})));assert.ok(!blocked(...middleOf({k:'paving',x:8,y:4,r:0})));assert.ok(route(landGate,middleOf({k:'paving',x:2,y:5,r:0}))?.length);setBuilt([]);
  // The first dirhams already build something.
  assert.ok(catalogue.filter(k=>k.level===0&&k.price<=90).length>=8);assert.ok(landGate[0]<W&&landGate[1]<H);
});

test('a body never sinks into anything, however it is pushed',()=>{
  const r=random(11);let worst=99;
  for(const from of [...Object.values(places).map(p=>[p.x,p.y+40]),...trees.filter((_,i)=>i%40===0).map(t=>[t.x,t.y+50])]){
    let [x,y]=openAt(...from);
    for(let k=0;k<24;k++){const a=r()*7;for(let i=0;i<30;i++){[x,y]=slide(x,y,Math.cos(a)*9,Math.sin(a)*9);worst=Math.min(worst,clearance(x,y));}}
  }
  assert.ok(worst>=BODY-.6,'came within '+worst);
  // A thing that is set down in the way holds as well, and goes again.
  const [x,y]=openAt(places.workshop.x,places.workshop.y+60);setThings([[x,y-60,20]]);
  let p=[x,y];for(let i=0;i<20;i++)p=slide(...p,0,-6);assert.ok(p[1]>=y-60+20+BODY-1);
  // On an open square the ways go round it, and straight on once it is gone.
  const m=[places.workshop.x,places.workshop.y+170],a=[m[0]-90,m[1]],b=[m[0]+90,m[1]],near=()=>{let d=99,l=a;for(const q of route(a,b)){for(let i=0;i<=20;i++)d=Math.min(d,apart(m,[l[0]+(q[0]-l[0])*i/20,l[1]+(q[1]-l[1])*i/20]));l=q;}return d;};
  assert.ok(near()<8);setThings([[...m,20]]);assert.ok(near()>20+BODY-4);setThings([]);assert.ok(near()<8);
});

test('a jump clears what is low and nothing that is tall',()=>{
  // Low things stop a walk but not a jump, and can be stood on. Houses stop both.
  const low=[],{w,h,cell,clear,tall,lift}=city.walk;
  for(let k=0;k<w*h;k++){assert.ok(tall[k]>=clear[k]-.01);if(clear[k]<0&&tall[k]>BODY){assert.ok(lift[k]<=HOP+1,'too high to land on: '+lift[k]);if(lift[k]>4)low.push([(k%w+.5)*cell,(Math.floor(k/w)+.5)*cell,lift[k]]);}}
  assert.ok(low.length>100,'nothing to jump on');
  // It stops a walk, is passed over at the height of a jump, and holds whoever lands on it.
  for(const [x,y,up] of low.filter((_,i)=>i%25===0)){assert.ok(blocked(x,y));assert.ok(!blocked(x,y,clearance,40));assert.ok(!blocked(x,y,clearance,up),'cannot stand at '+[x,y,up]);}
  // The garden and the open pavilion are the only two without walls.
  for(const [id,p] of Object.entries(places))if(!['akhlaq','dhikr'].includes(id))assert.ok(blocked(p.x+p.w/4,p.y-30-p.h/2,clearance,60),'a jump goes into '+id);
  assert.ok(liftAt(places.workshop.x,places.workshop.y+40)<HOP);assert.equal(w*cell,W);assert.equal(h*cell,H);
});

test('every house can be entered, and its lectern reached from the door',()=>{
  for(const id of [...Object.keys(places),'home']){
    const shape=readRoom(file('journey-rooms/'+id+'.bin')),room={...shape,...roomWalk(shape)},{door,desk}=room.spots;
    assert.ok(!blocked(...room.openAt(...door),room.clear),id);assert.ok(apart(room.openAt(...door),door)<30,id+' door');
    const path=room.route(door,desk),end=path?.at(-1);assert.ok(end&&apart(end,desk)<55,id+' lectern');
    // Walls hold on every side, and nothing with books on it is jumped upon.
    for(const [dx,dy] of [[1,0],[-1,0],[0,-1]]){let p=room.openAt(...door);for(let i=0;i<300;i++)p=slide(...p,dx*6,dy*6,room.clear);assert.ok(Math.abs(p[0])<room.w/2&&p[1]>-room.d/2,id);assert.ok(room.clear(...p)>=BODY-.6,id);}
    assert.ok(file('journey-rooms/'+id+'.webp').byteLength<9e5,id+' picture');
  }
  const {permission:q}=game;assert.ok(text(q.book,q.page).includes(q.text));assert.ok(text(q.book,q.page).includes(q.grade));
});

test('a look is always whole, whatever was saved',()=>{
  const plain=readLook(undefined,1);assert.equal(plain.robe,1);assert.deepEqual(Object.keys(plain),wear.map(w=>w.id));
  assert.deepEqual(readLook({robe:99,head:-1,cloak:-1,belt:'x',tall:1.5}),{...readLook(),cloak:-1});
  const meshes=new Set(Object.keys(city.meshes));
  for(const {id,of,none} of wear)for(let v=none?-1:0;v<(of||inks).length;v++){const look=readLook({[id]:v});assert.equal(look[id],v);for(const p of figure(look,.5,.5))assert.ok(meshes.has(p.mesh),p.mesh);}
});

test('a round of remembrance only uses the texts of the missions, on ground that can be walked',()=>{
  const all=allRounds(game.missions);assert.ok(all.length>=12);assert.equal(new Set(all.map(r=>r.id)).size,all.length);
  for(const {s,r} of all)assert.ok(r.say.every(x=>s.phrases[x.phrase]&&s.counts.includes(x.n)));
  const rnd=random(5),used=[];let at=[places.dhikr.x,places.dhikr.y+40];assert.ok(halts().length>=12);
  for(let k=0;k<8;k++){
    const next=nextHalt(at,used,rnd);assert.ok(next&&!used.includes(next));used.push(next);
    const coins=[...trail(at,next),...scatter(next,6)];assert.ok(coins.length>=6);
    for(const c of coins)assert.ok(clearance(...c)>-16,'a coin out of reach at '+c);
    const path=route(at,next);assert.ok(path&&apart(path.at(-1)||at,next)<30);at=next;
  }
});
