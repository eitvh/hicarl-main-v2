import {paint} from './landscape'

// Demo only. Replace this local UI state with server authentication before
// loading any private data. Only the sign-in timestamp is kept in the tab.
export function initAccount(){
  const dialog=document.querySelector('#account')
  const trigger=document.querySelector('#account-trigger')
  const form=dialog.querySelector('#signin')
  const info=dialog.querySelector('#account-info')
  const username=form.querySelector('#username')
  const password=form.querySelector('#password')
  const reveal=form.querySelector('#reveal-password')
  const error=form.querySelector('#login-error')
  const logout=info.querySelector('#signout')
  const key='hicarl-demo-signed-in-at'
  let signedInAt=0
  try{
    const saved=Number(sessionStorage.getItem(key))
    if(saved>0&&saved<=Date.now())signedInAt=saved
  }catch{}

  function resetForm(){
    form.reset()
    password.type='password'
    reveal.setAttribute('aria-pressed','false')
    error.textContent=''
  }
  function update(){
    const signedIn=Boolean(signedInAt)
    const label=signedIn?'Account':'Sign in'
    trigger.querySelector('.account-label').textContent=label
    trigger.setAttribute('aria-label',label)
    trigger.title=label
    trigger.classList.toggle('signed-in',signedIn)
    dialog.querySelector('h2').textContent=signedIn?'Your account':'Welcome back'
    form.hidden=signedIn
    info.hidden=!signedIn
    const time=info.querySelector('time')
    time.textContent=signedIn?new Date(signedInAt).toLocaleTimeString([],{
      hour:'numeric',minute:'2-digit'
    }):''
  }
  update()
  const cover=dialog.querySelector('canvas')
  function drawCover(){
    if(dialog.open)paint(cover,document.documentElement.classList.contains('dark'))
  }
  new ResizeObserver(drawCover).observe(cover)
  trigger.onclick=()=>{
    trigger.setAttribute('aria-expanded','true')
    dialog.showModal()
    drawCover()
    dialog.scrollTop=0
    if(!signedInAt)username.focus()
  }
  dialog.querySelector('#account-close').onclick=()=>dialog.close()
  dialog.onclose=()=>{
    trigger.setAttribute('aria-expanded','false')
    resetForm()
  }
  dialog.onclick=event=>{
    if(event.target!==dialog)return
    const {left,right,top,bottom}=dialog.getBoundingClientRect()
    if(event.clientX<left||event.clientX>right||event.clientY<top||event.clientY>bottom)dialog.close()
  }
  reveal.onclick=()=>{
    const show=password.type==='password'
    password.type=show?'text':'password'
    reveal.setAttribute('aria-pressed',String(show))
  }
  form.oninput=()=>{error.textContent=''}
  form.onsubmit=event=>{
    event.preventDefault()
    if(username.value.trim()!=='admin'||password.value!=='123456'){
      error.textContent='Incorrect username or password.'
      password.focus()
      password.select()
      return
    }
    signedInAt=Date.now()
    try{sessionStorage.setItem(key,String(signedInAt))}catch{}
    resetForm()
    update()
    logout.focus()
  }
  logout.onclick=()=>{
    signedInAt=0
    try{sessionStorage.removeItem(key)}catch{}
    update()
    dialog.close()
  }
}
