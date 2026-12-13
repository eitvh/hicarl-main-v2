import {createIcons,Undo2,Moon,Sun,ShieldCheck,BookOpen,Database,UserRound,Globe,Mail,CalendarDays,KeyRound,ExternalLink} from 'lucide'
import {paint} from './landscape'
import {reduced} from './scene'

createIcons({icons:{Undo2,Moon,Sun,ShieldCheck,BookOpen,Database,UserRound,Globe,Mail,CalendarDays,KeyRound,ExternalLink}})

let returning
for(const link of document.querySelectorAll('.back-home,.return-home')){
  link.addEventListener('click',async event=>{
    if(reduced.matches||event.defaultPrevented||event.button!==0||
      event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return
    event.preventDefault()
    if(returning)return
    returning=link
    link.classList.add('returning')
    const press=link.getAnimations().find(animation=>animation.animationName==='workspace-press')
    if(press)await press.finished.catch(()=>{})
    location.assign(link.href)
  })
}
window.addEventListener('pageshow',()=>{
  returning?.classList.remove('returning')
  returning=null
})

const cover=document.querySelector('.cover-scene')
const sky=cover.querySelector('canvas')
const layers={0:document.createElement('canvas'),4:document.createElement('canvas')}
cover.append(layers[0],layers[4])
function drawCover(){
  paint(sky,document.documentElement.classList.contains('dark'),null,false,layers)
}
new ResizeObserver(drawCover).observe(cover)
new MutationObserver(drawCover).observe(document.documentElement,{attributeFilter:['class']})
new IntersectionObserver(([entry])=>{
  cover.classList.toggle('paused',!entry.isIntersecting)
}).observe(cover)

const links=[...document.querySelectorAll('.contents a')]
const sections=links.map(link=>document.querySelector(link.hash))
let current
function markSection(){
  if(!links.length)return
  const atEnd=scrollY+innerHeight>=document.documentElement.scrollHeight-2
  // Short sections can share the same final scroll position.
  const target=links.findIndex(link=>link.hash===location.hash)
  const index=atEnd?links.length-1:sections.findLastIndex(section=>section.getBoundingClientRect().top<=125)
  const nearEnd=atEnd&&target>=0&&sections[target].getBoundingClientRect().top>=75
  const next=links[nearEnd?target:Math.max(0,index)]
  if(current===next)return
  current?.removeAttribute('aria-current')
  next.setAttribute('aria-current','location')
  current=next
}
markSection()
window.addEventListener('scroll',markSection,{passive:true})
window.addEventListener('resize',markSection)
window.addEventListener('hashchange',markSection)
