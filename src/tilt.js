// Express the change from the initial grip in screen coordinates.
export function relativeTilt(gamma,beta,angle,zero){
  // Gamma can jump by 180° when the device crosses vertical.
  const roll=((gamma-zero.gamma+270)%180)-90
  const pitch=((beta-zero.beta+540)%360)-180
  const radians=angle*Math.PI/180
  const c=Math.cos(radians),s=Math.sin(radians)
  const range=Math.max(24,Math.hypot(roll,pitch))
  return {x:(roll*c+pitch*s)/range,y:(roll*s-pitch*c)/range}
}

export function deviceTilt(reduced){
  const tilt={x:0,y:0,active:false}
  const sensor=window.DeviceOrientationEvent
  const touch=navigator.maxTouchPoints||matchMedia('(any-pointer: coarse)').matches
  if(!sensor||!touch||!window.isSecureContext)return tilt

  const button=document.querySelector('#tilt')
  if(!button)return tilt
  const label=button.querySelector('span')
  const status=document.querySelector('#tilt-status')
  let enabled=true,authorized=typeof sensor.requestPermission!=='function'
  let pending=false,zero,timeout,error=''
  try{enabled=localStorage.getItem('hicarl-tilt')!=='off'}catch{}

  function display(){
    button.hidden=reduced.matches
    button.disabled=pending
    button.setAttribute('aria-pressed',String(tilt.active))
    label.textContent=tilt.active?'Tilt on':pending?'Allow tilt':'Enable tilt'
    button.title=tilt.active?'Turn off landscape tilt':'Tilt your device to move the landscape'
    status.textContent=reduced.matches?'':error
  }
  function orient({gamma,beta}){
    if(!Number.isFinite(gamma)||!Number.isFinite(beta))return
    const angle=screen.orientation?.angle??window.orientation??0
    if(!zero||zero.angle!==angle)zero={gamma,beta,angle}
    Object.assign(tilt,relativeTilt(gamma,beta,angle,zero))
    if(!tilt.active){
      clearTimeout(timeout)
      authorized=true
      tilt.active=true
      display()
    }
  }
  function sync(){
    clearTimeout(timeout)
    window.removeEventListener('deviceorientation',orient)
    zero=null
    Object.assign(tilt,{x:0,y:0,active:false})
    display()
    if(!enabled||reduced.matches||document.hidden||error||pending)return
    // Previously granted access can produce events without another prompt.
    window.addEventListener('deviceorientation',orient)
    if(authorized)timeout=setTimeout(()=>{
      error='No tilt data received. Tap Enable tilt to retry.'
      sync()
    },4500)
  }

  button.onclick=async()=>{
    error=''
    if(tilt.active){
      enabled=false
    }else{
      if(!authorized){
        pending=true
        sync()
        try{
          authorized=await sensor.requestPermission()==='granted'
          if(!authorized)error='Allow motion access in your browser to use tilt.'
        }catch{
          error='Motion access is unavailable in this browser.'
        }finally{
          pending=false
        }
        if(!authorized){sync();return}
      }
      enabled=true
    }
    try{localStorage.setItem('hicarl-tilt',enabled?'on':'off')}catch{}
    sync()
  }
  reduced.addEventListener('change',sync)
  document.addEventListener('visibilitychange',sync)
  screen.orientation?.addEventListener?.('change',sync)
  sync()
  return tilt
}
