import './legal'
import {initPreviews} from './header'
import {createIcons,createElement,Copy,Blocks,ChartColumn,RefreshCw,UserPlus,Users,ChevronDown,Search,Check,SlidersHorizontal,MailPlus,AtSign,UserRound,ShieldCheck,X} from 'lucide'
import {enhanceSelect,refreshing} from './admin-controls'
import {workspaceClient,hasWorkspaceAccess} from './auth'
import {reduced} from './scene'

createIcons({icons:{Blocks,ChartColumn,RefreshCw,UserPlus,Users,ChevronDown,Search,Check,SlidersHorizontal,MailPlus,AtSign,UserRound,ShieldCheck,X}})
const $=id=>document.getElementById(id)
const gate=$('gate'),manager=$('manager'),form=$('invite'),notice=$('notice')
const search=$('search'),filter=$('status-filter'),confirm=$('confirm')
const inviteDialog=$('invite-dialog'),feedback=$('invite-feedback')
$('open-invite').onclick=()=>{
  form.reset()
  feedback.textContent=''
  inviteDialog.showModal()
}
$('close-invite').onclick=()=>inviteDialog.close()
let client,rows=[],busy=false,selected,verified=false

const links=[...manager.querySelectorAll('.settings-nav a')]
const copyStatus=$('copy-status')
const loginMethods={
  github:'username',googlecloud:'Gmail',hostinger:'Gmail',
  resend:'GitHub',supabase:'GitHub',vercel:'Gmail'
}
function loginHint(method){
  const hint=document.createElement('span')
  hint.className='login-hint'
  hint.tabIndex=0
  hint.setAttribute('role','img')
  hint.setAttribute('aria-label','Sign in with '+method)
  if(method==='username')hint.append(createElement(UserRound))
  else{
    const logo=new Image(17,17)
    logo.src='/tools/'+method.toLowerCase()+'.svg'
    logo.alt=''
    hint.append(logo)
  }
  return hint
}
let copyTimer
for(const link of manager.querySelectorAll('.tool-grid a')){
  const card=document.createElement('div')
  card.className='tool-card'
  const button=document.createElement('button')
  button.type='button'
  button.className='copy-url'
  button.title='Copy '+link.querySelector('strong').textContent+' URL'
  button.setAttribute('aria-label',button.title)
  button.append(createElement(Copy),createElement(Check))
  link.replaceWith(card)
  card.append(link,button,loginHint(loginMethods[link.dataset.preview]))
  button.onclick=async()=>{
    try{
      await navigator.clipboard.writeText(link.href)
    }catch{
      window.prompt('Copy this dashboard URL',link.href)
      return
    }
    clearTimeout(copyTimer)
    manager.querySelector('.copy-url.copied')?.classList.remove('copied')
    button.classList.add('copied')
    copyStatus.textContent='URL copied'
    copyTimer=setTimeout(()=>{
      button.classList.remove('copied')
      copyStatus.textContent=''
    },1800)
  }
}
initPreviews()
function expand(button,open){
  button.setAttribute('aria-expanded',String(open))
  $(button.getAttribute('aria-controls')).inert=!open
}
for(const button of manager.querySelectorAll('.workspace-group button')){
  button.onclick=()=>expand(button,button.getAttribute('aria-expanded')!=='true')
}
function showSettings(){
  if(!verified)return
  const active=links.find(link=>link.hash===location.hash)
  if(active?.dataset.panel!=='access')inviteDialog.close()
  $('welcome').hidden=Boolean(active)
  for(const link of links){
    if(link===active)link.setAttribute('aria-current','page')
    else link.removeAttribute('aria-current')
    $(link.dataset.panel).hidden=link!==active
  }
  document.title=active?active.textContent+' | HiCarl admin':'Workspace admin | HiCarl'
  if(active?.dataset.panel==='access'&&!$('members').childElementCount)request()
}
window.addEventListener('hashchange',showSettings)

function lock(){
  verified=false
  manager.hidden=true
  rows=[]
  $('members').replaceChildren()
  confirm.close()
  inviteDialog.close()
  form.reset()
  search.value=''
  filter.value=''
  gate.hidden=false
  const link=document.createElement('a')
  link.href='/'
  link.textContent='Return to Hicarl to sign in'
  gate.replaceChildren('Workspace sign-in required. ',link)
}

function memberAction(row,action,label){
  const button=document.createElement('button')
  button.textContent=label
  button.setAttribute('aria-label',label+' '+row.email)
  button.onclick=()=>{
    selected={action,email:row.email,from:row.status}
    if(action==='restore'||action==='resend')return request(selected)
    confirm.returnValue='cancel'
    $('question').textContent=action==='pause'?'Pause access?':'Revoke access?'
    confirm.querySelector('p').textContent=row.email+(action==='pause'
      ?' will be inactive and unable to sign in until you resume access.'
      :' will lose access to Cloudbreakr until you invite them again.')
    confirm.querySelector('[value=confirm]').textContent=label
    confirm.showModal()
  }
  return button
}

function render(){
  const list=$('members')
  list.replaceChildren()
  const query=search.value.trim().toLowerCase()
  const results=rows.filter(row=>row.email.includes(query)&&(!filter.value||row.status===filter.value))
  $('count').textContent=results.length
  if(!results.length){
    const empty=list.insertRow().insertCell()
    empty.colSpan=4
    empty.className='empty'
    empty.textContent=rows.length?'No matching accounts. Try another email or status.':'No invitations yet. Invite someone with their Google email to get started.'
  }
  for(const row of results){
    const item=list.insertRow()
    item.className='member'
    const email=item.insertCell()
    email.className='account-email'
    email.textContent=row.email
    const role=item.insertCell()
    role.className='role'
    role.textContent=row.role
    const badge=document.createElement('span')
    badge.className='badge '+row.status
    badge.textContent=row.status
    const actions=document.createElement('div')
    actions.className='member-actions'
    if(row.status==='invited')actions.append(memberAction(row,'resend','Resend'))
    if(row.status==='active')actions.append(memberAction(row,'pause','Pause'))
    if(row.status==='inactive')actions.append(memberAction(row,'restore','Resume'))
    if(row.status==='revoked')actions.append(memberAction(row,'restore','Reinvite'))
    else actions.append(memberAction(row,'revoke','Revoke'))
    item.insertCell().append(badge)
    item.insertCell().append(actions)
  }
}
confirm.onclose=()=>{
  if(confirm.returnValue==='confirm')request(selected)
}
form.onsubmit=event=>{
  event.preventDefault()
  request({action:'invite',email:form.elements.email.value.trim().toLowerCase(),role:form.elements.role.value})
}
search.oninput=render
filter.onchange=render
$('refresh').onclick=()=>request()
const syncFilter=enhanceSelect(filter)

function membersQuery(change){
  const members=client.from('cloudbreakr_members')
  const fields='email,role,status'
  if(!change)return members.select(fields).order('created_at',{ascending:false})
  const {action,email,role}=change
  if(action==='invite')return members.insert({email,role}).select(fields)
  const status={revoke:'revoked',pause:'inactive',restore:'invited'}[action]
  return members.update({status}).eq('email',email).eq('status',change.from).select(fields)
}

const mailErrors={
  domain:'Resend hasn’t verified the sender domain.',
  testing:'Resend only allows test emails for this sender.',
  key:'Resend rejected the sending key.',
  denied:'Resend blocked this invitation (403).',
  invalid:'Resend rejected the email details.',
  rate:'Too many requests. Try again shortly.',
  quota:'Resend’s sending limit has been reached.',
  unavailable:'Resend couldn’t process the invitation.',
  unknown:'No confirmation from Resend.'
}

function mailError(message,logs=false){
  notice.dataset.state='error'
  notice.textContent=message
  if(logs){
    const link=document.createElement('a')
    link.href='https://resend.com/logs'
    link.target='_blank'
    link.rel='noopener noreferrer'
    link.textContent='View logs'
    notice.append(link)
  }
  return false
}

async function sendInvitation(email,token){
  notice.textContent='Sending invitation…'
  try{
    const result=await fetch('/api/invite',{
      method:'POST',signal:AbortSignal.timeout(16000),
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
      body:JSON.stringify({email})
    })
    const data=await result.json().catch(()=>null)
    if(result.ok&&data?.queued){
      notice.textContent='Invitation queued.'
      return true
    }
    if(data?.stage==='resend')return mailError(mailErrors[data.reason]||mailErrors.unknown,true)
    if(data?.missing?.length)return mailError('Missing in Vercel: '+data.missing.join(', ')+'.')
    if(result.status===401)return mailError('Session expired. Sign in again.')
    if(data?.reason==='not_pending')return mailError('No pending invitation found.')
    if(data?.stage==='membership')return mailError('Couldn’t verify the invitation in Supabase.')
    if(result.status===400)return mailError('Check the email address.')
    return mailError('Invitation service unavailable ('+result.status+').')
  }catch{
    return mailError('Connection interrupted. Check the send status.',true)
  }
}

async function request(change){
  if(busy||!verified)return
  busy=true
  const finish=refreshing($('refresh'))
  let success=false
  $('members').setAttribute('aria-busy','true')
  $('members').inert=true
  form.inert=true
  $('open-invite').disabled=true
  if(inviteDialog.open)feedback.textContent='Saving invitation…'
  $('refresh').disabled=true
  notice.textContent=''
  delete notice.dataset.state
  try{
    const {data:{session}}=await client.auth.getSession()
    if(!session)return lock()
    if(change?.action==='resend'){
      success=await sendInvitation(change.email,session.access_token)
      return
    }
    const {data,error,status}=await membersQuery(change)
    if(!verified)return
    if(change?.action==='pause'&&['23514','42501'].includes(error?.code)){
      notice.textContent='Check your permissions and run supabase/member-status.sql to enable inactive accounts.'
      return
    }
    if([401,403].includes(status))return lock()
    if(error?.code==='23505'||(!error&&change&&!data.length)){
      notice.textContent='This account already exists or changed. Refresh the member list.'
      return
    }
    if(['PGRST205','42P01'].includes(error?.code)){
      for(const field of form.elements)field.disabled=true
      rows=[]
      $('count').textContent=''
      $('members').replaceChildren()
      notice.textContent='Run supabase/cloudbreakr.sql in the Hicarl v2 SQL Editor, then refresh this list.'
      return
    }
    if(error)throw error
    rows=change?[...data,...rows.filter(row=>row.email!==change.email)]:data
    for(const field of form.elements)field.disabled=false
    if(change){
      search.value=''
      filter.value=''
      syncFilter()
      if(change.action==='invite')inviteDialog.close()
    }
    if(change)notice.textContent={
      invite:'Invitation saved.',
      revoke:'Access revoked.',pause:'Access paused. This account is now inactive.',
      restore:'Access restored. The account will become active at the next sign-in.'
    }[change.action]
    render()
    if(change?.action==='invite'||(change?.action==='restore'&&change.from==='revoked')){
      success=await sendInvitation(change.email,session.access_token)
    }else success=true
  }catch{
    notice.textContent='Could not confirm the member list. Refresh to try again.'
  }finally{
    finish(success)
    busy=false
    $('members').removeAttribute('aria-busy')
    $('members').inert=false
    form.inert=false
    $('open-invite').disabled=form.elements.email.disabled
    if(inviteDialog.open){
      feedback.textContent=notice.textContent
      notice.textContent=''
    }
    $('refresh').disabled=false
  }
}

async function checkSession(){
  client=await workspaceClient()
  const {auth}=client
  const {data}=await auth.getClaims()
  if(!await hasWorkspaceAccess(client,data?.claims))return null
  return data.claims
}

async function start(){
  const canvas=$('session-loader')
  let stopLoader,leaving=false,signedOut=false
  const loader=import('./session-loader').then(({sessionLoader})=>{
    if(!leaving)stopLoader=sessionLoader(canvas,reduced)
  }).catch(()=>{}) // Keep the CSS fallback if WebGL is unavailable.
  const claims=await checkSession().catch(()=>null)
  client?.auth.onAuthStateChange((event,session)=>{
    if(session)return
    signedOut=true
    if(verified)lock()
  })

  // Finish the entrance on fast responses without waiting on a slow WebGL download.
  if(!reduced.matches){
    await Promise.race([loader,new Promise(resolve=>setTimeout(resolve,300))])
  }
  leaving=true
  await Promise.allSettled([...gate.getAnimations(),...canvas.getAnimations()].map(a=>a.finished))
  gate.classList.replace('checking','leaving')
  await Promise.allSettled(gate.getAnimations().map(a=>a.finished))
  stopLoader?.()
  gate.hidden=true
  gate.classList.remove('leaving')
  if(!claims||signedOut)return lock()

  verified=true
  if(claims.workspace_backup){
    window.addEventListener('focus',async()=>{
      if(!verified)return
      try{
        if(!await hasWorkspaceAccess(client,claims))lock()
      }catch{lock()}
    })
  }
  manager.hidden=false
  import('./buttons').then(({initButtons})=>initButtons(reduced))
  showSettings()
}
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()})
start().catch(lock)
