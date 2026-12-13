export function initWordmark(reduced){
  const mark=document.querySelector('.wordmark')
  const letters=Array.from(mark.textContent,char=>{
    const letter=document.createElement('span')
    letter.textContent=char
    return letter
  })
  mark.replaceChildren(...letters)
  let frame,center=.5,target=.5,amount=0,active=false
  function update(){
    frame=null
    center+=(target-center)*.24
    amount+=((active?1:0)-amount)*.23
    if(reduced.matches)amount=0
    for(const [i,letter] of letters.entries()){
      const distance=(i+.5)/letters.length-center
      const lift=amount*Math.exp(-distance*distance*54)
      letter.style.transform=lift<.001?'':`translateY(${-8*lift}%) scale(${1+.15*lift})`
    }
    mark.style.setProperty('--shine',center*100+'%')
    mark.style.setProperty('--strength',amount)
    if(!reduced.matches&&(Math.abs(target-center)>.001||Math.abs(Number(active)-amount)>.001))schedule()
  }
  function schedule(){frame??=requestAnimationFrame(update)}
  function reset(){active=false;schedule()}
  mark.addEventListener('pointermove',event=>{
    const rect=mark.getBoundingClientRect()
    active=true
    target=(event.clientX-rect.left)/rect.width
    schedule()
  })
  mark.addEventListener('pointerleave',reset)
  reduced.addEventListener('change',reset)
}

export function initPreviews(){
  const card=document.querySelector('#preview')
  const action=card.querySelector('a')
  const links=document.querySelectorAll('a.depth-link,a[data-preview]')
  let current,timer
  function position(){
    if(!current)return
    const rect=current.getBoundingClientRect()
    const above=rect.top>innerHeight-rect.bottom
    const available=above?rect.top:innerHeight-rect.bottom
    card.style.maxHeight=Math.max(0,available-24)+'px'
    const x=rect.left+(rect.width-card.offsetWidth)/2
    card.style.left=Math.max(12,Math.min(innerWidth-card.offsetWidth-12,x))+'px'
    card.style.top=(above?rect.top-12-card.offsetHeight:rect.bottom+12)+'px'
    card.style.setProperty('--from',above?'6px':'-6px')
  }
  async function close(){
    clearTimeout(timer)
    if(!current)return
    current.setAttribute('aria-expanded','false')
    current=null
    card.inert=true
    const exit=card.getAnimations().find(animation=>animation.transitionProperty==='opacity')
    if(exit)await exit.finished.catch(()=>{})
    if(!current)card.hidden=true
  }
  function delay(){
    clearTimeout(timer)
    timer=setTimeout(close,200)
  }
  function show(link){
    clearTimeout(timer)
    if(current===link)return
    close()
    current=link
    const name=link.textContent.trim()
    const site=link.dataset.preview||name.toLowerCase()
    action.href=link.href
    for(const preview of card.querySelectorAll('[data-site]'))preview.hidden=preview.dataset.site!==site
    card.querySelector('.handle-text').textContent=link.dataset.preview?link.hostname:site==='portfolio'?'Hafiz Haiqal':'@'+link.pathname.split('/').filter(Boolean).pop()
      const tool=link.querySelector('strong')?.textContent
      card.querySelector('.preview-details strong').textContent=tool?'Open '+tool:link.dataset.preview?'Open workspace':'View '+name
    link.setAttribute('aria-expanded','true')
    card.hidden=false
    card.inert=false
    position()
  }
  for(const link of links){
    let firstTap=false
    link.setAttribute('aria-controls',card.id)
    link.setAttribute('aria-expanded','false')
      const trigger=link.closest('.tool-grid')?link.querySelector('strong'):link
      trigger.addEventListener('pointerenter',event=>{
      if(event.pointerType==='mouse')show(link)
    })
    link.addEventListener('pointerleave',event=>{
      if(current===link&&event.pointerType==='mouse')delay()
    })
    link.addEventListener('pointerdown',event=>{
      firstTap=event.pointerType!=='mouse'&&current!==link
    })
    link.addEventListener('click',event=>{
      if(firstTap&&event.detail){
        event.preventDefault()
        show(link)
      }else close()
      firstTap=false
    })
    link.addEventListener('focus',()=>{if(link.matches(':focus-visible'))show(link)})
    link.addEventListener('blur',()=>{if(current===link)delay()})
  }
  card.addEventListener('pointerenter',()=>clearTimeout(timer))
  card.addEventListener('pointerleave',event=>{if(event.pointerType==='mouse')delay()})
  action.addEventListener('focus',()=>clearTimeout(timer))
  action.addEventListener('blur',delay)
  action.addEventListener('click',close)
  document.addEventListener('pointerdown',event=>{
    if(!card.contains(event.target)&&!current?.contains(event.target))close()
  })
  document.addEventListener('keydown',event=>{
    if(event.key!=='Escape')return
    if(card.contains(document.activeElement))current?.focus({preventScroll:true})
    close()
  })
  window.addEventListener('hashchange',close)
  window.addEventListener('scroll',close,{passive:true})
  window.addEventListener('resize',position)
}
