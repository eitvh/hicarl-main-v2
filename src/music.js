// Forest Light — a slow 16-bar loop in D major. Each bar contains a
// bass note, a three-note voicing and a melody in eighth-note steps.
const score = [
  [38,[57,61,66], [76,0,74,0,69,0,0,0]],
  [45,[52,59,61], [0,0,69,71,73,0,0,0]],
  [35,[54,57,62], [74,0,0,0,78,0,76,0]],
  [43,[50,57,59], [71,0,0,0,0,0,69,0]],
  [40,[55,59,66], [67,0,71,0,74,0,0,0]],
  [42,[57,61,64], [73,0,0,69,0,0,66,0]],
  [43,[54,59,62], [67,0,0,0,69,0,71,0]],
  [45,[52,57,62], [69,0,0,0,0,0,0,0]],
  [38,[57,61,66], [78,0,76,0,74,0,0,69]],
  [45,[52,59,61], [0,0,73,0,76,0,0,0]],
  [35,[54,57,62], [78,0,0,0,81,0,78,0]],
  [43,[50,57,59], [76,0,0,74,0,0,71,0]],
  [40,[55,59,66], [74,0,71,0,67,0,0,0]],
  [45,[52,57,61], [69,0,0,71,73,0,0,0]],
  [38,[54,57,64], [74,0,0,0,69,0,66,0]],
  [43,[50,57,59], [67,0,0,0,0,0,0,0]]
]

function createPlayer(){
  const context=new AudioContext()
  const master=context.createGain()
  master.gain.value=0
  master.connect(context.destination)
  const bus=context.createGain()
  bus.connect(master)
  const step=60/68/2
  const delay=context.createDelay(2)
  const echo=context.createGain()
  delay.delayTime.value=step*1.5
  echo.gain.value=.18
  bus.connect(delay).connect(echo).connect(master)
  echo.connect(delay)

  // A soft fundamental with quicker-decaying piano overtones.
  function note(key,time,volume,pan,soft=false){
    const stereo=context.createStereoPanner()
    stereo.pan.value=pan
    stereo.connect(bus)
    for(const [ratio,level] of [[1,1],[2.002,.19],[3.008,.055]]){
      const voice=context.createOscillator()
      const gain=context.createGain()
      voice.frequency.value=440*2**((key-69)/12)*ratio
      const start=time+(soft?.35:.018)
      const end=start+(soft?5.4:3.8)/Math.sqrt(ratio)
      gain.gain.setValueAtTime(0,time)
      gain.gain.linearRampToValueAtTime(volume*level,start)
      gain.gain.exponentialRampToValueAtTime(.00001,end)
      voice.connect(gain).connect(stereo)
      voice.start(time)
      voice.stop(end)
    }
  }

  let next=0,index=0,timer,stopTimer
  function schedule(){
    next=Math.max(next,context.currentTime+.015)
    while(next<context.currentTime+.25){
      const [bass,chord,melody]=score[Math.floor(index/8)%score.length]
      const beat=index%8
      if(!beat){
        note(bass,next,.11,0,true)
        chord.forEach((key,i)=>note(key,next+i*.06,.038,(i-1)*.48,true))
      }
      if(beat===2||beat===5)note(chord[beat===2?1:2],next,.044,-.3)
      if(melody[beat])note(melody[beat],next,.105,.18)
      next+=step
      index++
    }
  }

  return {
    async play(){
      clearTimeout(stopTimer)
      await context.resume()
      if(context.state!=='running')return
      master.gain.setTargetAtTime(.55,context.currentTime,.16)
      if(!timer){
        schedule()
        timer=setInterval(schedule,100)
      }
    },
    pause(){
      clearInterval(timer)
      timer=null
      master.gain.setTargetAtTime(0,context.currentTime,.035)
      stopTimer=setTimeout(()=>context.suspend(),200)
    }
  }
}

export function initMusic(button){
  if(!window.AudioContext){button.hidden=true;return}
  let player,enabled=false
  async function sync(){
    button.setAttribute('aria-pressed',String(enabled))
    button.title=enabled?'Pause background music':'Play background music'
    if(!enabled||document.hidden){player?.pause();return}
    try{
      player??=createPlayer()
      await player.play()
      if(!enabled||document.hidden)player.pause()
    }catch{
      enabled=false
      button.setAttribute('aria-pressed','false')
      button.title='Music unavailable. Tap to retry.'
    }
  }
  button.onclick=()=>{enabled=!enabled;sync()}
  document.addEventListener('visibilitychange',sync)
}
