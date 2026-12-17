// Reuse the outgoing bitmap. The moving clip and its inverse leave the
// printed text stationary as the curved edge sweeps across it.
export function captureTurn(book,number){
  const leaf=document.getElementById('leaf');
  if(!leaf||leaf.dataset.book!==book||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const delta=number-Number(leaf.dataset.number);
  const page=leaf.querySelector('#surface :is(canvas,img)');
  if(Math.abs(delta)!==1||!page||!page.clientWidth)return;
  return {page,ink:leaf.querySelector('.ink'),forward:delta>0};
}

export function prepareTurn(leaf,turn){
  if(!turn)return ()=>{};
  const {page,ink,forward}=turn;
  const sheet=document.createElement('div'),clip=document.createElement('div');
  const face=document.createElement('div'),curl=document.createElement('div');
  sheet.className='turning';sheet.setAttribute('aria-hidden','true');
  clip.className='turn-clip';face.className='turn-face';curl.className='turn-curl';
  if(!forward)sheet.classList.add('reverse');
  // The outgoing surface is detached by the hash router before this call.
  face.append(page);
  if(ink){ink.removeAttribute('id');face.append(ink);}
  clip.append(face);sheet.append(clip,curl);leaf.append(sheet);
  const timeout=setTimeout(()=>sheet.remove(),1200);
  let started=false;
  return ()=>{
    if(started||!sheet.isConnected)return;
    started=true;clearTimeout(timeout);
    if(!sheet.animate){sheet.remove();return;}
    const direction=forward?1:-1;
    const timing={duration:390,easing:'cubic-bezier(.27,.05,.22,1)',fill:'forwards'};
    const frames=[[0,0,0],[.28,27,-4],[.65,68,-2],[1,105,0]];
    const sweep=sign=>frames.map(([offset,x])=>({
      offset,transform:'translate3d('+sign*x+'%,0,0)'
    }));
    face.animate(sweep(-direction),timing);
    curl.animate(sweep(direction).map(({offset,transform},i)=>({
      offset,transform:transform+' skewX('+direction*frames[i][2]+'deg)',opacity:[0,1,.95,0][i]
    })),timing);
    const fold=clip.animate(sweep(direction),timing);
    return fold.finished.catch(()=>{}).finally(()=>sheet.remove());
  };
}
