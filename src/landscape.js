// The same terrain and tree positions drive the 3D scene and its static fallback.
export function paint(canvas,dark,world,drawBirds=true,layers){
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  const scale=Math.min(devicePixelRatio,2)
  function prepare(target){
    target.width=w*scale
    target.height=h*scale
    const context=target.getContext('2d',{willReadFrequently:true})
    context.scale(scale,scale)
    return context
  }
  let ctx=prepare(canvas)
  let seed=581
  const random=()=> (seed=seed*16807%2147483647)/2147483647
  const sky=ctx.createLinearGradient(0,0,0,h*.7)
  sky.addColorStop(0,dark?'#17282b00':'#faf8f000')
  sky.addColorStop(1,dark?'#586877':'#ffedcb')
  ctx.fillStyle=sky
  ctx.fillRect(0,0,w,h)
  function disk(x,y,r,color){
    ctx.fillStyle=color
    ctx.beginPath()
    ctx.arc(x,y,r,0,Math.PI*2)
    ctx.fill()
  }
  disk(.754*w,h*.34,Math.min(w*.069,h*.146),dark?'#fff7d6':'#f0b475')
  
  if(!world&&drawBirds){
    ctx.strokeStyle=dark?'#cccfc6':'#41523e'
    ctx.lineWidth=1.4
    for(const [x,y,size] of [[.23,.22,12],[.27,.16,9],[.3,.235,7],[.19,.19,6]]){
      const s=size*Math.min(1,w/700+.25)
      ctx.beginPath()
      ctx.moveTo(x*w-s,y*h-.3*s)
      ctx.quadraticCurveTo(x*w-.3*s,y*h-.42*s,x*w,y*h+.2*s)
      ctx.quadraticCurveTo(x*w+.32*s,y*h-.56*s,x*w+s,y*h-.67*s)
      ctx.stroke()
  }

  }
  function pine(x,y,size){
    ctx.beginPath()
    ctx.moveTo(x,y-size)
    for(const sign of [-1,1]){
      for(let i=1;i<=22;i++){
        const t=i/22,extent=size*sign*t*(.105+random()*.09)
        ctx.lineTo(x+extent,y-size+t*size*.94)
        ctx.lineTo(x+extent*.38,y-size+t*size*.89)
      }
      ctx.lineTo(x,y)
      ctx.lineTo(x,y-size)
    }
    ctx.fill()
  }
  const colors=dark?
    ['#465767','#394c5b','#2a4149','#20343e','#142931','#0c1e23']:
    ['#e3dfc5','#c9ceb1','#9dae90','#738f73','#446b55','#203f34']
  const ridges=[
    [.26,.34,.41,.34,.42,.45,.38,.32,.35,.23,.31],
    [.28,.41,.45,.48,.53,.47,.42,.5,.43,.36,.31],
    [.46,.52,.52,.58,.6,.57,.51,.44,.46,.4,.36],
    [.33,.42,.49,.54,.61,.66,.68,.6,.54,.5,.46],
    [.52,.58,.66,.72,.75,.71,.66,.62,.59,.51,.42],
    [.56,.67,.75,.79,.81,.82,.79,.77,.73,.66,.58]
  ]
  world?.begin(w,h,dark)
  ridges.forEach((ridge,index)=>{
    // Split the cover at ridge boundaries so motion never redraws the terrain.
    if(layers?.[index])ctx=prepare(layers[index])
    const heights=[]
    let jitter=0
    for(let x=0;x<=w;x++){
      const u=x/w*10,i=Math.min(9,Math.floor(u)),f=u-i
      jitter=.94*jitter+(random()-.5)*1.9
      const wave=Math.sin(u*5+index)*.009+Math.sin(u*17+index)*.004
      heights.push(h*(ridge[i]*(1-f)+ridge[i+1]*f+wave)+jitter)
    }
    const trees=[]
    if(!world){
      ctx.fillStyle=colors[index]
      ctx.beginPath()
      ctx.moveTo(0,h)
      heights.forEach((y,x)=>ctx.lineTo(x,y))
      ctx.lineTo(w,h)
      ctx.fill()
    }
    if(index>=2) {
      for(let x=0;x<w;x+=1+random()*index){
        const side=Math.pow(Math.abs(x/w*2-1),3)
        const size=h*[0,0,.032,.071,.14,.34][index]*(.2+.95*side)*(.32+random())
        const y=heights[Math.floor(x)]+size*.08
        if(world) trees.push([x,y,size])
        else pine(x,y,size)
      }
    }
    world?.ridge(index,colors[index],heights,trees)
  })
  world?.render()
  // Subtle printed-paper texture across the hills.
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height)
  for(let i=0;i<pixels.data.length;i+=4){
    const grain=(random()-.5)*14
    for(let j=0;j<3;j++)pixels.data[i+j]+=grain
  }
  ctx.putImageData(pixels,0,0)
}



