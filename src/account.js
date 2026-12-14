import {paint} from './landscape'
import {workspaceClient,hasWorkspaceAccess} from './auth'

export async function initAccount(){
  const dialog=document.querySelector('#account')
  const trigger=document.querySelector('#account-trigger')
  const form=dialog.querySelector('#signin')
  const info=dialog.querySelector('#account-info')
  const login=form.querySelector('.account-action')
  const direct=(import.meta.env.DEV&&location.hostname==='localhost')||
    ['www.hicarl.dev','hicarl.dev'].includes(location.hostname)
  const error=form.querySelector('#login-error')
  const logout=info.querySelector('#signout')
  const accountName=info.querySelector('#account-name')
  const confirmation=document.querySelector('#confirm-signout')
  const logoutError=info.querySelector('#logout-error')
  let auth,client,owner=false,revision=0

  function update(claims,user){
    owner=Boolean(claims)
    const profile=claims?.user_metadata
    const name=owner?String(profile?.full_name||profile?.name||'Owner').trim():''
    const label=owner?(claims.workspace_backup?name.split(' ')[0]:'Hafiz Haiqal'):'Sign in'
    info.querySelector('.account-user small').textContent=claims?.workspace_backup?'Backup account':'Workspace owner'
    accountName.textContent=name
    trigger.querySelector('.account-label').textContent=label
    trigger.setAttribute('aria-label',label)
    trigger.classList.toggle('signed-in',owner)
    dialog.setAttribute('aria-labelledby',owner?'account-name':'account-heading')
    form.hidden=owner
    info.hidden=!owner
    trigger.querySelector('b').textContent=name[0]||''
    info.querySelector('.avatar').textContent=name[0]||''
    for(const avatar of document.querySelectorAll('.avatar')){
      avatar.querySelector('img')?.remove()
      const src=profile?.avatar_url||profile?.picture
      if(!/^https:\/\/lh[0-9]+\.googleusercontent\.com\//.test(src))continue
      const image=new Image()
      image.alt=''
      image.referrerPolicy='no-referrer'
      image.onerror=()=>image.remove()
      image.src=src
      avatar.append(image)
    }
    info.querySelector('time').textContent=owner?new Date(user.last_sign_in_at||claims.iat*1000)
      .toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):''
    if(!owner&&confirmation.open)confirmation.close('cancel')
  }
  update()
  const cover=dialog.querySelector('canvas')
  function drawCover(){
    if(dialog.open)paint(cover,document.documentElement.classList.contains('dark'),null,false)
  }
  new ResizeObserver(drawCover).observe(cover)
  trigger.onclick=()=>{
    trigger.setAttribute('aria-expanded','true')
    dialog.showModal()
    drawCover()
    dialog.scrollTop=0
    if(owner)accountName.focus({preventScroll:true})
    else login.focus()
  }
  async function dismiss(panel,value='cancel'){
    if(!panel.open||panel.classList.contains('closing'))return
    panel.classList.add('closing')
    const exit=panel.getAnimations().find(animation=>animation.animationName==='panel-out')
    if(exit)await exit.finished.catch(()=>{})
    panel.close(value)
    panel.classList.remove('closing')
  }
  dialog.querySelector('#account-close').onclick=()=>dismiss(dialog)
  dialog.onclose=()=>{
    trigger.setAttribute('aria-expanded','false')
    logoutError.textContent=''
  }
  for(const panel of [dialog,confirmation]){
    panel.oncancel=event=>{
      event.preventDefault()
      dismiss(panel)
    }
    panel.onclick=event=>{
      if(event.target!==panel)return
      const {left,right,top,bottom}=panel.getBoundingClientRect()
      if(event.clientX<left||event.clientX>right||event.clientY<top||event.clientY>bottom)dismiss(panel)
    }
  }
  logout.onclick=()=>{
    if(dialog.classList.contains('closing'))return
    confirmation.returnValue='cancel'
    confirmation.showModal()
  }
  confirmation.querySelector('form').onsubmit=event=>{
    event.preventDefault()
    dismiss(confirmation,event.submitter?.value)
  }
  confirmation.onclose=async()=>{
    if(confirmation.returnValue!=='signout')return

    logout.disabled=true
    logoutError.textContent=''
    try{
      const result=await auth.signOut({scope:'local'})
      if(result.error)throw result.error
      await dismiss(dialog)
    }catch{
      logoutError.textContent='Sign-out failed. Check your connection and try again.'
    }finally{logout.disabled=false}
  }

  async function googleRequest(body){
    const response=await fetch('/api/google',{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
    })
    // Only fall back before a flow starts. Never retry a rejected code exchange.
    if(body.action==='start'&&response.status===503)return null
    if(!response.ok)throw new Error('Google sign-in unavailable')
    return response.json()
  }
  const params=new URLSearchParams(location.search)
  const state=params.get('state')
  const code=params.get('code')
  const denied=params.has('error')||new URLSearchParams(location.hash.slice(1)).has('error')
  if(code||denied){
    history.replaceState(history.state,'',location.pathname)
    trigger.click()
  }
  const rejected='Sign-in was unsuccessful. Use the approved Google account and try again.'
  async function verify(session){
    const request=++revision
    if(!session){
      update()
      return
    }
    try{
      const {data,error:invalid}=await auth.getClaims(session.access_token)
      if(request!==revision)return
      if(invalid||!data)throw invalid
      const claims=data.claims
      const allowed=await hasWorkspaceAccess(client,claims)
      if(request!==revision)return
      if(!allowed){
        update()
        error.textContent='Workspace access was not granted. Check the owner and Supabase hooks.'
        await auth.signOut({scope:'local'})
        return
      }
      error.textContent=''
      update(claims,session.user)
      if(dialog.open)accountName.focus({preventScroll:true})
    }catch{
      if(request===revision){
        update()
        error.textContent='Could not verify your session. Please sign in again.'
      }
    }
  }

  try{
    client=await workspaceClient()
    auth=client.auth
    if(denied)error.textContent=rejected
    else if(code){
      try{
        let result
        if(state?.startsWith('hicarl_')){
          const {token,nonce}=await googleRequest({action:'finish',code,state})
          result=await auth.signInWithIdToken({provider:'google',token,nonce})
        }else{
          // Keep outstanding Supabase redirects valid during the rollout.
          result=await auth.exchangeCodeForSession(code)
        }
        if(result.error)error.textContent=rejected
      }catch{error.textContent=rejected}
    }
    auth.onAuthStateChange((event,session)=>{
      // Run verification outside the Supabase auth lock.
      setTimeout(()=>verify(session),0)
    })
    login.disabled=false
  }catch{
    error.textContent='Google sign-in is unavailable. Check the workspace configuration and browser storage.'
    return
  }
  login.onclick=async()=>{
    if(dialog.classList.contains('closing'))return
    login.disabled=true
    error.textContent=''
    try{
      const flow=direct?await googleRequest({action:'start'}):null
      if(flow){
        location.assign(flow.url)
        return
      }
      const result=await auth.signInWithOAuth({
        provider:'google',options:{redirectTo:location.origin+'/',queryParams:{prompt:'select_account'}}
      })
      if(result.error)throw result.error
    }catch{
      error.textContent='Could not start Google sign-in. Please try again.'
      login.disabled=false
    }
  }
  window.addEventListener('pageshow',()=>{login.disabled=false})
}
