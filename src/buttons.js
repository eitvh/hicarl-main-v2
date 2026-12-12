import {
  AmbientLight, DirectionalLight, BufferGeometry, Float32BufferAttribute, Mesh, MeshPhongMaterial,
  OrthographicCamera, Scene, WebGLRenderer
} from 'three'

// Rings around a pill profile form the rolled top edge and darker sidewall.
function pill(width,height){
  const end=(width-height)/2
  const positions=[],colors=[],indices=[]
  const steps=32, count=2*(steps+1)
  const rings=[
    [0,-6,.36],[0,-1,.55],[.5,.5,.9],[1.2,1.3,1.36],
    [2,1.8,1.15],[3,2,1]
  ]
  for(const [inset,z,tone] of rings){
    const r=height/2-inset
    const first=positions.length/3
    for(let j=0;j<count;j++){
      const right=j<=steps
      const a=(right?-.5:.5)*Math.PI+(j%(steps+1))*Math.PI/steps
      const y=r*Math.sin(a)
      positions.push((right?end:-end)+r*Math.cos(a),y,z)
      const shade=tone*(1+.38*y/height)
      colors.push(shade,shade,shade)
      if(first){
        const i=first+j,k=first+(j+1)%count
        indices.push(i-count,k-count,i,k-count,k,i)
      }
    }
  }
  const center=positions.length/3
  positions.push(0,0,2)
  colors.push(1,1,1)
  for(let i=0;i<count;i++)indices.push(center,center-count+i,center-count+(i+1)%count)
  const geometry=new BufferGeometry()
  geometry.setIndex(indices)
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3))
  geometry.computeVertexNormals()
  return geometry
}
// Share a small renderer across all links. Keep the labels and logos in the
// document so they stay sharp and usable without WebGL.
export function initButtons(reduced){
  const surface=document.createElement('canvas')
  const context=surface.getContext('webgl2',{alpha:true,antialias:true})
  if(!context)return
  const renderer=new WebGLRenderer({canvas:surface,context,alpha:true,antialias:true})
  renderer.setSize(480,192,false)
  const camera=new OrthographicCamera(-1,1,1,-1,.1,300)
  camera.position.z=150
  const scene=new Scene()
  const light=new DirectionalLight(0xfff5df,2)
  const rim=new DirectionalLight(0xe4ffe9,1.2)
  rim.position.set(2,4,-1)
  scene.add(new AmbientLight(0xffffff,1.45),light,rim)

  document.querySelectorAll('.depth-link').forEach(link=>{
    const canvas=document.createElement('canvas')
    canvas.setAttribute('aria-hidden','true')
    const ctx=canvas.getContext('2d')
    const face=document.createElement('span')
    face.className='label'
    face.append(...link.childNodes)
    link.append(canvas,face)
    const material=new MeshPhongMaterial({
      color:getComputedStyle(link).getPropertyValue('--face').trim(),
      vertexColors:true,specular:0x161e18,shininess:24
    })
    const mesh=new Mesh(undefined,material)
    let w,h,frame,hover=false,press=false,focus=false
    let x=0,y=0,tilt=0,turn=0,lift=0

    function render(){
      frame=0
      const active=hover||focus
      const angle=reduced.matches?0:press?-.14:active?-.09+.18*y:0
      const yaw=reduced.matches||!hover?0:-.14*x
      const height=reduced.matches?0:press?2.6:active?-2.5:0
      tilt+=(angle-tilt)*.23
      turn+=(yaw-turn)*.23
      lift+=(height-lift)*.26
      if(reduced.matches)tilt=turn=lift=0
      mesh.rotation.set(-.32+tilt,turn,0)
      light.position.set(-.65+turn*4,1.15+tilt*2,1.3)
      camera.left=-w/2;camera.right=w/2
      camera.top=h/2;camera.bottom=-h/2
      camera.updateProjectionMatrix()
      scene.add(mesh)
      renderer.render(scene,camera)
      scene.remove(mesh)
      ctx.clearRect(0,0,canvas.width,canvas.height)
      ctx.drawImage(surface,0,0,canvas.width,canvas.height)
      link.style.setProperty('--lift',lift+'px')
      face.style.transform= Math.abs(tilt)+Math.abs(turn)<.002 ? 'none' : `perspective(440px) rotateX(${tilt}rad) rotateY(${turn}rad) translateZ(4px)`
      if(Math.abs(tilt-angle)+Math.abs(turn-yaw)+Math.abs(height-lift)>.003) schedule()
    }
    function schedule(){
      if(!frame&&w)frame=requestAnimationFrame(render)
    }
    new ResizeObserver(()=>{
      const width=link.offsetWidth,height=link.offsetHeight
      if(!width||!height)return
      w=width+20;h=height+20
      canvas.width=w*2;canvas.height=h*2
      mesh.geometry.dispose()
      mesh.geometry=pill(width,height)
      link.classList.add('ready')
      schedule()
    }).observe(link)
    function move(event){
      const rect=link.getBoundingClientRect()
      x=2*(event.clientX-rect.left)/rect.width-1
      y=2*(event.clientY-rect.top)/rect.height-1
      hover=true
      schedule()
    }
    function reset(){
      hover=press=false
      x=y=0
      schedule()
    }
    link.addEventListener('pointerenter',move)
    link.addEventListener('pointermove',move)
    link.addEventListener('pointerdown',()=>{press=true;schedule()})
    link.addEventListener('pointerup',()=>{press=false;schedule()})
    link.addEventListener('pointerleave',reset)
    link.addEventListener('pointercancel',reset)
    link.addEventListener('focus',()=>{focus=link.matches(':focus-visible');schedule()})
    link.addEventListener('blur',()=>{focus=false;reset()})
    reduced.addEventListener('change',schedule)
    surface.addEventListener('webglcontextlost',()=>link.classList.remove('ready'))
  })
}

