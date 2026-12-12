import {
  WebGLRenderer, Scene, PerspectiveCamera, Mesh, InstancedMesh, Matrix4,
  MeshBasicMaterial, BufferGeometry, Float32BufferAttribute, DoubleSide, Color
} from 'three'
import {deviceTilt} from './tilt'

// The perspective camera looks down -Z. A unit at z=-1 spans one viewport
// height. Project each ridge back to the illustration's original silhouette.
export function createWorld(sky,reduced){
  const canvas=document.createElement('canvas')
  const context=canvas.getContext('webgl2',{alpha:true,antialias:true})
  if(!context)return
  const renderer=new WebGLRenderer({canvas,context,alpha:true,antialias:true})
  canvas.setAttribute('aria-hidden','true')
  sky.after(canvas)
  const scene=new Scene()
  const camera=new PerspectiveCamera(2*Math.atan(.5)*180/Math.PI,1,.1,10)
  const birds=[]
  const pointer={x:0,y:0}
  const tilt=deviceTilt(reduced)
  let w,h,elapsed=0,last=0,frame

  function geometry(points){
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(points,3))
    return g
  }
  function material(color){
    const mat=new MeshBasicMaterial({color,side:DoubleSide})
    mat.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <colorspace_fragment>',`
        #include <colorspace_fragment>
        float noise=fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711,.00584))));
        gl_FragColor.rgb+=(noise-.5)*.052;
      `)
    }
    return mat
  }

  // Reuse a tapered, tiered conifer mesh across the forest.
  const branches=[]
  for(let i=0;i<11;i++){
    const y=1-i*.086,r=.028+i*.013
    for(let side=0;side<6;side++){
      const a=side*Math.PI/3,b=(side+1)*Math.PI/3
      branches.push(0,y,0,r*Math.cos(a),y-.147,r*Math.sin(a),r*Math.cos(b),y-.147,r*Math.sin(b))
    }
  }
  const pine=geometry(branches)
  function begin(width,height,dark){
    w=width;h=height
    for(const item of scene.children){
      if(item.geometry!==pine)item.geometry.dispose()
      item.material.dispose()
      if(item.isInstancedMesh)item.dispose()
    }
    scene.clear()
    birds.length=0
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.75))
    renderer.setSize(w,h,false)
    camera.aspect=w/h
    camera.updateProjectionMatrix()
    for(const [x,y,size] of [[.23,.22,12],[.27,.16,9],[.3,.235,7],[.19,.19,6]]){
      const bird=new Mesh(geometry(new Float32Array(36)),new MeshBasicMaterial({color:dark?'#e2e5db':'#41523e',side:DoubleSide}))
      bird.scale.setScalar(size*Math.min(1,w/700+.25)*2/h)
      bird.frustumCulled=false
      birds.push({bird,x,y})
      scene.add(bird)
    }
  }
  function ridge(index,color,heights,trees){
    const depth=[5,3.8,2.8,2.1,1.55,1][index]
    const points=[],triangles=[],factor=depth/h
    // Extend both edges beyond the camera's travel.
    for(let x=-65;x<=w+65;x++){
      const y=heights[Math.min(w,Math.max(0,x))]
      const i=points.length/3
      points.push(x-w/2,h/2-y,0,x-w/2,-h*.68,h*.075)
      if(i)triangles.push(i-2,i-1,i,i,i-1,i+1)
    }
    const g=geometry(points)
    g.setIndex(triangles)
    const land=new Mesh(g,material(color))
    land.scale.setScalar(factor)
    land.position.z=-depth
    scene.add(land)
    if(!trees.length)return
    const instances=new InstancedMesh(pine,material(new Color(color).multiplyScalar(.93)),trees.length+28)
    const matrix=new Matrix4()
    function plant(i,x,y,size){
      matrix.makeScale(size,size,size)
      matrix.setPosition(x-w/2,h/2-y,size*.015)
      instances.setMatrixAt(i,matrix)
    }
    trees.forEach(([x,y,size],i)=>plant(i,x,y,size))
    for(let i=0;i<28;i++){
      const edge=i%2?w:0
      plant(trees.length+i,edge+(edge?1:-1)*(i+1)*1.8,heights[edge],trees[i%trees.length][2])
    }
    instances.scale.setScalar(factor)
    instances.position.z=-depth
    scene.add(instances)
  }
  function render(){
    birds.forEach(({bird,x,y},i)=>{
      const flap=Math.sin(elapsed*4.1+i*2)*.21
      bird.position.set(((x-.5)*w+Math.sin(elapsed*.21+i*.13)*w*.047)*2/h,
        (.5-y)*2+.035*Math.cos(elapsed*.65+i),-2)
      bird.rotation.z=.11*Math.sin(elapsed*.73+i)
      const pos=bird.geometry.attributes.position
      for(const sign of [-1,1]){
        const j=sign<0?0:6
        const tip=.42+flap+sign*.12
        pos.setXYZ(j,0,-.24,0)
        pos.setXYZ(j+1,sign*.36,.34,.1)
        pos.setXYZ(j+2,sign*.36,.105,.1)
        pos.setXYZ(j+3,sign*.36,.34,.1)
        pos.setXYZ(j+4,sign,tip,.22)
        pos.setXYZ(j+5,sign*.36,.105,.1)
      }
      pos.needsUpdate=true
    })
    renderer.render(scene,camera)
  }
  function animate(now){
    frame=requestAnimationFrame(animate)
    if(now-last<33)return
    elapsed+=Math.min(.06,(now-last)/1000)
    last=now
    const drift=Math.min(.042,w/h*.023)
    const x=tilt.active?tilt.x*Math.min(.064,w/h*.044):pointer.x*drift
    const y=tilt.active?tilt.y*.042:pointer.y*.019
    camera.position.x+=(x+Math.sin(elapsed*.32)*.47*drift-camera.position.x)*.06
    camera.position.y+=(y+.009*Math.sin(elapsed*.39)-camera.position.y)*.06
    render()
  }
  window.addEventListener('pointermove',e=>{
    pointer.x=e.clientX/innerWidth*2-1
    pointer.y=1-e.clientY/innerHeight*2
  })
  document.addEventListener('pointerleave',()=>{pointer.x=pointer.y=0})
  function sync(){
    cancelAnimationFrame(frame)
    if(!reduced.matches&&!document.hidden)frame=requestAnimationFrame(animate)
    else if(reduced.matches&&h){camera.position.set(0,0,0);elapsed=0;render()}
  }
  document.addEventListener('visibilitychange',sync)
  reduced.addEventListener('change',sync)
  sync()
  return {begin,ridge,render}
}

