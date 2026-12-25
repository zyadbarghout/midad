// The hands of a player: code that is put into the page before a check. It presses the world, waits, and walks to a spot.
// Everything before the chapter with this number is taken as done.
export const hands=part=>`
  const w=await import('./journey-world.js');window.w=w;
  const nap=window.nap=ms=>new Promise(r=>setTimeout(r,ms));
  window.until=async(f,what,ms=9000)=>{const t=performance.now();while(!f()){if(performance.now()-t>ms)throw Error('timeout: '+what+' at '+[J.save.x,J.save.y].map(Math.round)+' act '+$('#act').textContent+($('#act').hidden?' hidden':''));await nap(25);}};
  // Press the world where a point shows on the screen, or as far toward it as the screen goes.
  window.press=(x,z)=>{
    let q=J.scene.project(x,24+J.height(x,z),z);const ok=q&&q.x>20&&q.x<innerWidth-20&&q.y>20&&q.y<innerHeight-20;
    if(!ok){const d=Math.hypot(x-J.save.x,z-J.save.y),k=Math.min(1,230/d);q=J.scene.project(J.save.x+(x-J.save.x)*k,J.height(J.save.x,J.save.y),J.save.y+(z-J.save.y)*k+(k<1?95:0));}
    if(!q)return;
    const o={clientX:q.x,clientY:q.y,pointerId:7,bubbles:true},el=$('#world');
    el.dispatchEvent(new PointerEvent('pointerdown',o));el.dispatchEvent(new PointerEvent('pointerup',o));};
  window.tap=async(x,y,done,what)=>{
    const t=performance.now();
    while(!done()){
      // A building or a hidden leaf opened on the way is closed again, as a player would.
      if($('#folio').open){if($('#folio .kicker')?.textContent.includes('ورقة متفرقة'))window.extra=(window.extra||0)+10;($('#no')||$('#go')).click();await nap(60);}
      if(J.inside){J.leave();await nap(60);}
      if(performance.now()-t>14000)throw Error('no arrival: '+what+' at '+[J.save.x,J.save.y].map(Math.round));
      if(Math.hypot(x-J.save.x,y-J.save.y)>(window.mapFrom||700)){const m=$('#map');if(!m.classList.contains('large'))m.click();const r=m.getBoundingClientRect();m.dispatchEvent(new MouseEvent('click',{clientX:r.left+x/w.W*r.width,clientY:r.top+y/w.H*r.height,bubbles:true}));if(m.classList.contains('large'))throw Error('map stayed open');}
      else press(x,y);const before=[J.save.x,J.save.y];
      for(let i=0;i<50&&!done();i++){await nap(30);if(i>5&&J.save.x===before[0]&&J.save.y===before[1])break;before[0]=J.save.x;before[1]=J.save.y;}
    }};
  // Everything before this quire is taken as done.
  for(const m of J.game.missions){if(m.quire===J.game.quires[${part}].id)break;J.save.progress[m.id]={step:m.steps.length,placed:[]};}
  J.save.visited=[...Object.keys(w.places),...Object.keys(w.regions)];$('#go').click();J.save.active=null;if(${part}===0)delete J.save.progress.niyya;`;
