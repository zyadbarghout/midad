// Capture the visible sheet before the hash router replaces the reading view.
// Forward in an Arabic book lifts the left edge towards the right binding.
export function captureTurn(book,number){
  const leaf=document.getElementById('leaf');
  if(!leaf||leaf.dataset.book!==book||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const delta=number-Number(leaf.dataset.number);
  const page=leaf.querySelector('#surface :is(canvas,img)');
  if(Math.abs(delta)!==1||!page||!page.clientWidth)return;

  const image=document.createElement('canvas'),ctx=image.getContext('2d');
  const w=image.width=Math.min(1450,Math.ceil(page.clientWidth*1.35));
  const h=image.height=Math.round(w*page.clientHeight/page.clientWidth);
  ctx.drawImage(page,0,0,w,h);
  ctx.globalAlpha=.5;ctx.globalCompositeOperation='multiply';
  for(const rect of leaf.querySelectorAll('.ink i')){
    ctx.fillStyle=getComputedStyle(rect).backgroundColor;
    ctx.fillRect(rect.offsetLeft*w/leaf.clientWidth,rect.offsetTop*h/leaf.clientHeight,
      rect.offsetWidth*w/leaf.clientWidth,rect.offsetHeight*h/leaf.clientHeight);
  }
  return {image,forward:delta>0};
}

export function prepareTurn(leaf,turn){
  if(!turn)return ()=>{};
  const {image,forward}=turn,w=image.width,h=image.height;
  const sheet=document.createElement('div'),frame=document.createElement('canvas');
  sheet.className='turning';sheet.setAttribute('aria-hidden','true');
  frame.width=w;frame.height=h;
  const ctx=frame.getContext('2d');
  ctx.drawImage(image,0,0);
  sheet.append(frame);leaf.append(sheet);
  // Don't cover a slow-load message indefinitely.
  const timeout=setTimeout(()=>sheet.remove(),1200);
  let started=false;
  return ()=>{
    if(started||!sheet.isConnected)return;
    started=true;clearTimeout(timeout);
    const start=performance.now();
    function draw(now){
      if(!sheet.isConnected)return;
      const t=Math.max(0,(now-start)/580);
      if(t>=1){sheet.remove();return;}
      const p=t*t*(3-2*t);
      const bend=Math.sin(Math.PI*p);
      const angle=(forward?1:-1)*.14*bend;
      const x=forward?w*p:w*(1-p),side=forward?1:-1;
      ctx.clearRect(0,0,w,h);
      ctx.save();
      ctx.translate(x,h/2);ctx.rotate(angle);ctx.scale(side,1);
      // The unturned portion and reflected verso share an inclined crease.
      function page(){
        ctx.save();ctx.scale(side,1);ctx.rotate(-angle);ctx.translate(-x,-h/2);
        ctx.drawImage(image,0,0,w,h);ctx.restore();
      }
      ctx.save();ctx.beginPath();ctx.rect(0,-h,2*w,2*h);ctx.clip();page();ctx.restore();
      const depth=w*bend*.23;
      if(depth>1){
        const shadow=ctx.createLinearGradient(-depth*.52,0,depth*1.8,0);
        shadow.addColorStop(0,'#1c1a1400');shadow.addColorStop(.28,'#30281651');
        shadow.addColorStop(.6,'#26201530');shadow.addColorStop(1,'#30281600');
        ctx.fillStyle=shadow;ctx.fillRect(-depth*.52,-h,depth*2.32,2*h);
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(0,-h);ctx.lineTo(depth*.66,-h);
        ctx.quadraticCurveTo(depth*1.08,0,depth*1.3,h);
        ctx.lineTo(0,h);ctx.closePath();ctx.clip();
        const paper=ctx.createLinearGradient(0,0,depth*1.24,0);
        paper.addColorStop(0,'#b4ac9d');paper.addColorStop(.11,'#eae6db');
        paper.addColorStop(.46,'#fffef9');paper.addColorStop(.84,'#f3f0e9');
        paper.addColorStop(1,'#ccc5b7');
        ctx.fillStyle=paper;ctx.fillRect(0,-h,depth*1.4,2*h);
        ctx.globalAlpha=.085;ctx.scale(-.78,1);page();ctx.restore();
      }
      ctx.restore();requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  };
}
