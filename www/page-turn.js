// A textured sheet, bent into vertical strips and projected around the spine.
// The front and reverse are actual PDF pages. No external animation dependency.
export function visiblePages(page,count,spread){
  if(!spread||page===1)return [page];
  const first=page%2===0?page:page-1;
  return first<count?[first,first+1]:[first];
}
export function turnTarget(page,count,spread,direction){
  const pages=visiblePages(page,count,spread);
  if(direction>0&&pages.at(-1)>=count)return page;
  return Math.max(1,Math.min(count,direction>0?pages.at(-1)+1:pages[0]-(spread&&pages[0]>2?2:1)));
}
export function copyCanvas(source){
  const copy=document.createElement('canvas');copy.width=source.width;copy.height=source.height;
  copy.getContext('2d').drawImage(source,0,0);return copy;
}

function triangle(context,image,source,target){
  const [a,b,c]=source,[p,q,r]=target;
  const denominator=a.x*(b.y-c.y)+b.x*(c.y-a.y)+c.x*(a.y-b.y);
  if(Math.abs(denominator)<.001)return;
  const coefficient=axis=>[
    (p[axis]*(b.y-c.y)+q[axis]*(c.y-a.y)+r[axis]*(a.y-b.y))/denominator,
    (p[axis]*(c.x-b.x)+q[axis]*(a.x-c.x)+r[axis]*(b.x-a.x))/denominator,
    (p[axis]*(b.x*c.y-c.x*b.y)+q[axis]*(c.x*a.y-a.x*c.y)+r[axis]*(a.x*b.y-b.x*a.y))/denominator
  ];
  const x=coefficient('x'),y=coefficient('y');
  // Expand the clip by a subpixel to prevent antialiased seams between strips.
  const center={x:(p.x+q.x+r.x)/3,y:(p.y+q.y+r.y)/3};
  const expand=v=>{const length=Math.hypot(v.x-center.x,v.y-center.y)||1;return {x:v.x+(v.x-center.x)*.8/length,y:v.y+(v.y-center.y)*.8/length};};
  const clip=[p,q,r].map(expand);
  context.save();context.beginPath();context.moveTo(clip[0].x,clip[0].y);context.lineTo(clip[1].x,clip[1].y);context.lineTo(clip[2].x,clip[2].y);context.closePath();context.clip();
  context.transform(x[0],y[0],x[1],y[1],x[2],y[2]);context.drawImage(image,0,0);context.restore();
}

export function curlPage({container,front,back,rect,hinge,side,duration=700,signal}){
  if(signal?.aborted||matchMedia('(prefers-reduced-motion: reduce)').matches)return Promise.resolve();
  const canvas=document.createElement('canvas'),width=container.clientWidth,height=container.clientHeight;
  const ratio=Math.min(devicePixelRatio||1,1.5);
  canvas.className='page-curl';canvas.setAttribute('aria-hidden','true');
  canvas.width=Math.ceil(width*ratio);canvas.height=Math.ceil(height*ratio);
  canvas.style.width=width+'px';canvas.style.height=height+'px';
  const ctx=canvas.getContext('2d'),segments=28;
  container.append(canvas);
  return new Promise(resolve=>{
    let frame,start;
    const finish=()=>{cancelAnimationFrame(frame);canvas.remove();signal?.removeEventListener('abort',finish);resolve();};
    signal?.addEventListener('abort',finish,{once:true});
    const draw=time=>{
      start??=time;const progress=Math.min(1,(time-start)/duration),t=(1-Math.cos(Math.PI*progress))/2;
      const angle=Math.PI*t,bend=Math.sin(Math.PI*t)*.78,step=rect.width/segments;
      const points=[{x:hinge,z:0}],distance=rect.width*3.5;
      for(let i=1;i<=segments;i++){
        const local=angle+bend*(i/segments-.5),previous=points[i-1];
        points.push({x:previous.x+side*Math.cos(local)*step,z:previous.z+Math.sin(local)*step});
      }
      const project=(point,y)=>{const perspective=distance/(distance-point.z);return {x:hinge+(point.x-hinge)*perspective,y:rect.top+rect.height/2+(y-rect.height/2)*perspective};};
      ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,width,height);
      // A soft moving shadow lands on the still-open pages beneath the sheet.
      const corners=[project(points[0],0),project(points.at(-1),0),project(points.at(-1),rect.height),project(points[0],rect.height)];
      ctx.save();ctx.shadowColor=`rgba(36,25,19,${Math.sin(Math.PI*t)*.28})`;ctx.shadowBlur=22;ctx.shadowOffsetX=-side*16*Math.sin(Math.PI*t);ctx.shadowOffsetY=10*Math.sin(Math.PI*t);
      ctx.beginPath();corners.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.fillStyle=`rgba(35,25,18,${Math.sin(Math.PI*t)*.12})`;ctx.fill();ctx.restore();
      for(let i=0;i<segments;i++){
        const local=angle+bend*((i+.5)/segments-.5),isFront=Math.cos(local)>=0,image=isFront?front:back;
        const leftToRight=isFront?side>0:side<0;
        const sourceX=j=>(leftToRight?j/segments:1-j/segments)*image.width;
        const a=project(points[i],0),b=project(points[i+1],0),c=project(points[i+1],rect.height),d=project(points[i],rect.height);
        triangle(ctx,image,[{x:sourceX(i),y:0},{x:sourceX(i+1),y:0},{x:sourceX(i+1),y:image.height}],[a,b,c]);
        triangle(ctx,image,[{x:sourceX(i),y:0},{x:sourceX(i+1),y:image.height},{x:sourceX(i),y:image.height}],[a,c,d]);
        ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(c.x,c.y);ctx.lineTo(d.x,d.y);ctx.closePath();
        const shade=Math.sin(local)*.20+(isFront?0:.055);
        ctx.fillStyle=`rgba(73,54,33,${Math.max(0,shade)})`;ctx.fill();
      }
      const tip=points.at(-1);ctx.beginPath();const top=project(tip,0),bottom=project(tip,rect.height);ctx.moveTo(top.x,top.y);ctx.lineTo(bottom.x,bottom.y);ctx.strokeStyle='rgba(255,248,228,.8)';ctx.lineWidth=1;ctx.stroke();
      if(progress<1)frame=requestAnimationFrame(draw);else finish();
    };
    frame=requestAnimationFrame(draw);
  });
}
