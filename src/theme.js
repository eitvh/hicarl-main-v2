// Clockwise subpaths unite the expanding pool and round-ended rivulets.
export function paintFrames(x,y){
  const radius=Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y))+10;
  const drops=Array.from({length:Math.ceil(innerWidth/54)},(_,i)=>({
    cx:26+i*54,w:11+7*Math.cos(i*7.51),speed:.33+.42*Math.sin(2.13*i)**2
  }));
  return Array.from({length:49},(_,i)=>{
    const t=i/48,r=.01+radius*t**1.45;
    let path='M '+(x-r)+' '+y+' a '+r+' '+r+' 0 1 1 '+2*r+' 0 a '+r+' '+r+' 0 1 1 '+(-2*r)+' 0 Z ';
    for(const {cx,w,speed} of drops){
      const d=Math.abs(cx-x);
      const a=Math.min(1,Math.max(0,(r-d)/100));
      const width=.01+w*a;
      const base=y+Math.sqrt(Math.max(0,r*r-d*d));
      const bottom=base+a*innerHeight*speed*Math.sin(t*Math.PI);
      const neck=Math.min(26*a,(bottom-base)*.4);
      const left=cx-width,right=cx+width;
      path+='M '+(left-neck)+' '+(base-neck)+' H '+(right+neck)+
        ' Q '+right+' '+base+' '+right+' '+(base+neck)+
        ' V '+bottom+' a '+width+' '+width+' 0 0 1 '+(-2*width)+' 0'+
        ' V '+(base+neck)+' Q '+left+' '+base+' '+(left-neck)+' '+(base-neck)+' Z ';
    }
    return {clipPath:'path("'+path+'")'};
  });
}


