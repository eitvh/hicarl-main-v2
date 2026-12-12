export function initTrail(reduced) {
  const canvas=document.createElement('canvas');
  canvas.id='silk';
  canvas.setAttribute('aria-hidden','true');
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  document.body.append(canvas);
  let points=[],x,y,frame=0,last=0,moved=0,bounds;
  function resize(){
    const ratio=Math.min(devicePixelRatio,1.5);
    canvas.width=innerWidth*ratio;
    canvas.height=innerHeight*ratio;
    ctx.setTransform(ratio,0,0,ratio,0,0);
    points=[];
  }
  // Allocate the full viewport only once a mouse is actually used.
  let sized=false;
  function reset(){
    clear();
    canvas.width=canvas.height=1;
    sized=false;
  }
  addEventListener('resize',reset);
  reduced.addEventListener('change',reset);
  function enabled(){return !reduced.matches&&!document.hidden&&!document.querySelector('dialog[open]')}
  function draw(time){
    if(bounds) ctx.clearRect(...bounds);
    frame=0;
    if(!points.length||!enabled()){clear();return}
    const idle=Math.max(0,time-moved);
    ctx.globalAlpha=Math.min(1,Math.max(0,(650-idle)/380));
    const follow=1-Math.pow(.46,Math.min(1.45,(time-last)/16.67));
    last=time;
    let length=0;
    const light=!document.documentElement.classList.contains('dark');
    // A single tapered silhouette needs one glow pass instead of one per segment.
    let left=x,right=x,top=y,bottom=y;
    const tail=[];
    ctx.beginPath();
    for(let i=0;i<points.length;i++){
      const p=points[i],prev=points[i-1]||{x,y};
      p.x+=(prev.x-p.x)*follow;
      p.y+=(prev.y-p.y)*follow;
      const dx=prev.x-p.x,dy=prev.y-p.y,d=Math.hypot(dx,dy);
      length+=d;
      if(d<.03) continue;
      left=Math.min(left,p.x);right=Math.max(right,p.x);
      top=Math.min(top,p.y);bottom=Math.max(bottom,p.y);
      const half=2.6*(1-i/points.length)/d;
      ctx.lineTo(prev.x+dy*half,prev.y-dx*half);
      tail.push(prev.y+dx*half,prev.x-dy*half);
    }
    bounds=[left-24,top-24,right-left+48,bottom-top+48];
    const end=points[points.length-1];
    ctx.lineTo(end.x,end.y);
    while(tail.length) ctx.lineTo(tail.pop(),tail.pop());
    const tint=ctx.createLinearGradient(x,y,end.x,end.y);
    tint.addColorStop(0,light?'#246443e8':'#c0eebddc');
    tint.addColorStop(1,light?'#cf87351c':'#ffc37424');
    ctx.fillStyle=tint;
    ctx.shadowBlur=8;
    ctx.shadowColor=light?'#729358':'#a2c87d';
    ctx.fill();
    if(length>.2 && idle<650) frame=requestAnimationFrame(draw);
    else {
      ctx.clearRect(0,0,innerWidth,innerHeight);
      bounds=null;
      for(const p of points){p.x=x;p.y=y}
    }
  }
  addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse'||!enabled()||e.target.closest?.('#account-trigger')){clear();return;}
    if(!sized){resize();sized=true;}
    moved=performance.now();
    x=e.clientX;y=e.clientY;
    if(!points.length) points=Array.from({length:40},()=>({x,y}));
    if(!frame) frame=requestAnimationFrame(draw);
  },{passive:true});
  function clear(){
    cancelAnimationFrame(frame);
    frame=0;
    points=[];
    if(bounds)ctx.clearRect(...bounds);
    bounds=null;
  }
  document.addEventListener('pointerleave',clear);
  document.addEventListener('visibilitychange',clear);
  window.addEventListener('blur',clear);
}
