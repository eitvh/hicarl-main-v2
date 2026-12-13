import {
  AmbientLight, ConeGeometry, CylinderGeometry, DirectionalLight, DodecahedronGeometry,
  Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, OrthographicCamera, Scene,
  SphereGeometry, TorusGeometry, WebGLRenderer
} from 'three'

// A small floating pine grove, lit from the same side as the landscape.
export function sessionLoader(canvas,reduced){
  const context=canvas.getContext('webgl2',{alpha:true,antialias:true})
  if(!context)return
  const renderer=new WebGLRenderer({canvas,context,alpha:true,antialias:true})
  renderer.setPixelRatio(Math.min(2,devicePixelRatio))
  renderer.setSize(240,164,false)
  const scene=new Scene()
  const camera=new OrthographicCamera(-3,3,2.05,-2.05,.1,30)
  camera.position.set(0,2.6,10)
  camera.lookAt(0,.12,0)
  const island=new Group()
  scene.add(island)
  const sunlight=new DirectionalLight(0xffedd2,2.4)
  sunlight.position.set(4,7,3)
  scene.add(sunlight,new AmbientLight(0xe3f6eb,1.6))
  function add(parent,geometry,color,x,y,z,glow=false){
    const material=glow?new MeshBasicMaterial({color}):new MeshStandardMaterial({color,flatShading:true})
    const mesh=new Mesh(geometry,material)
    mesh.position.set(x,y,z)
    parent.add(mesh)
    return mesh
  }
  add(island,new DodecahedronGeometry(1,0),0x34574b,0,-.54,0).scale.set(1.48,.75,1.38)
  add(island,new DodecahedronGeometry(1,1),0x93b785,0,-.28,0).scale.set(1.36,.37,1.24)
  for(const [x,z,size] of [[-.34,.06,1],[.41,-.24,.79],[.55,.52,.55],[-.88,.43,.45],[-.15,-.72,.6]]){
    const pine=new Group()
    pine.position.set(x,0,z)
    pine.scale.setScalar(size)
    island.add(pine)
    add(pine,new CylinderGeometry(.06,.09,.6,7),0x714e32,0,.2,0)
    for(const [i,color] of [0x235946,0x38745b,0x609573].entries()){
      add(pine,new ConeGeometry(.49-i*.083,.85,8),color,0,.65+i*.32,0)
    }
  }
  const sun=add(scene,new SphereGeometry(.32,32,16),0xffc775,1.04,.93,-1,true)
  const orbit=new Group()
  orbit.rotation.z=.21
  scene.add(orbit)
  const ring=add(orbit,new TorusGeometry(2.05,.014,8,120),0xb2cf9e,0,0,0,true)
  ring.rotation.x=Math.PI/2
  const sparks=[.085,.052,.033].map(radius=>add(orbit,new SphereGeometry(radius,16,10),0xffc775,0,0,0,true))
  function draw(time){
    const t=time/1000
    island.rotation.y=t*.58
    island.position.y=Math.sin(t*2)*.08
    sun.material.color.set(document.documentElement.classList.contains('dark')?0xfff3c8:0xf2a351)
    sparks.forEach((mesh,i)=>{
      const angle=t*2.45-i*.13
      mesh.position.set(2.05*Math.cos(angle),0,2.05*Math.sin(angle))
    })
    renderer.render(scene,camera)
  }
  function play(){
    draw(0)
    renderer.setAnimationLoop(reduced.matches?null:draw)
  }
  reduced.addEventListener('change',play)
  play()
  canvas.parentElement.classList.add('rendered')
  return ()=>{
    reduced.removeEventListener('change',play)
    renderer.setAnimationLoop(null)
    scene.traverse(object=>{
      object.geometry?.dispose()
      object.material?.dispose()
    })
    renderer.dispose()
  }
}
