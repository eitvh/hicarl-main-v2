import {createIcons, MapPin, Moon, Sun, BookMarked, ChevronRight, UserRound, LogOut, ChevronDown, PanelsTopLeft, Clock3, ShieldCheck, X} from 'lucide'
import {initAccount} from './account'
import {initTrail} from './trail'
import {initMusic} from './music'
import {initPreviews,initWordmark} from './header'
import {paint} from './landscape'
import {paintFrames} from './theme'

createIcons({icons:{MapPin, Moon, Sun, BookMarked, ChevronRight, UserRound, LogOut, ChevronDown, PanelsTopLeft, Clock3, ShieldCheck, X}})
initAccount()
initMusic(document.querySelector('#music'))
const canvas = document.querySelector('#landscape')
const theme = document.querySelector('#theme')

const reduced=matchMedia('(prefers-reduced-motion: reduce)')
initWordmark(reduced)
initTrail(reduced)
const header=document.querySelector('header')
function syncHeader(){header.classList.toggle('scrolled',scrollY>60)}
syncHeader()
window.addEventListener('scroll',syncHeader,{passive:true})
initPreviews()
let world, dark=document.documentElement.classList.contains('dark')
function refresh(){paint(canvas,dark,world)}
function apply(){
  document.documentElement.classList.toggle('dark',dark)
  theme.setAttribute('aria-checked',String(!dark))
  theme.title=dark?'Switch to light mode':'Switch to dark mode'
  document.querySelector('meta[name="theme-color"]').content=dark?'#17282b':'#faf8f0'
  refresh()
}
apply()
// The canvas fallback is ready. Don't wait for WebGL or authentication.
Promise.race([document.fonts.ready,new Promise(resolve=>setTimeout(resolve,200))])
  .then(()=>document.documentElement.classList.remove('preparing'))
new ResizeObserver(refresh).observe(canvas)
import('./world').then(({createWorld})=>{
  world=createWorld(canvas,reduced)
  if(world) refresh()
}).catch(()=>{world=null;refresh()})

theme.onclick=()=>{
  dark=!dark
  try { localStorage.setItem('hicarl-landscape',dark?'dark':'light') } catch {}
  if(reduced.matches||!document.startViewTransition)return apply()
  const rect=theme.getBoundingClientRect()
  const frames=paintFrames(rect.left+rect.width/2,rect.top+rect.height/2)
  const transition=document.startViewTransition(apply)
  transition.ready.then(()=>{
    document.documentElement.animate(frames,{
      duration:1200,easing:'cubic-bezier(.32,.05,.34,1)',
      pseudoElement:'::view-transition-new(root)'
    })
  }).catch(()=>{}) // A second click can supersede a running transition.
}
import('./buttons').then(({initButtons})=>initButtons(reduced))
