import './legal'
import {initPreviews} from './header'
import {createIcons,ChartColumn,RefreshCw,UserPlus,Users,ChevronDown,Search,Check,SlidersHorizontal,MailPlus,AtSign,UserRound,ShieldCheck} from 'lucide'
import {enhanceSelect,refreshing} from './admin-controls'
import {workspaceClient,hasWorkspaceAccess} from './auth'
import {reduced} from './scene'
import {initBackups} from './backups'

createIcons({icons:{ChartColumn,RefreshCw,UserPlus,Users,ChevronDown,Search,Check,SlidersHorizontal,MailPlus,AtSign,UserRound,ShieldCheck}})
const $=id=>document.getElementById(id)
const gate=$('gate'),manager=$('manager'),form=$('invite'),notice=$('notice')
const search=$('search'),filter=$('status-filter'),confirm=$('confirm')
let client,rows=[],busy=false,selected,verified=false,setupAccounts

const links=[...manager.querySelectorAll('.settings-nav a')]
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
  $('welcome').hidden=Boolean(active)
  for(const link of links){
    if(link===active)link.setAttribute('aria-current','page')
    else link.removeAttribute('aria-current')
    $(link.dataset.panel).hidden=link!==active
  }
  document.title=active?active.textContent+' | HiCarl admin':'Workspace admin | HiCarl'
  if(active?.dataset.panel==='accounts'&&setupAccounts){
    setupAccounts()
    setupAccounts=null
  }
  if(active?.dataset.panel==='access'&&!$('members').childElementCount)request()
}
window.addEventListener('hashchange',showSettings)

function lock(){
  verified=false
  manager.hidden=true
  rows=[]
  $('members').replaceChildren()
  $('account-list').replaceChildren()
  $('backup-form').reset()
  $('backup-confirm').close()
  confirm.close()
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
    const empty=document.createElement('div')
    empty.className='empty'
    empty.textContent=rows.length?'No matching accounts. Try another email or status.':'No invitations yet. Invite someone with their Google email to get started.'
    list.append(empty)
  }
  for(const row of results){
    const item=document.createElement('div')
    item.className='member'
    const email=document.createElement('strong')
    email.textContent=row.email
    const role=document.createElement('span')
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
    item.append(email,role,badge,actions)
    list.append(item)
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

async function sendInvitation(email,token){
  notice.textContent='Sending invitation…'
  try{
    const result=await fetch('/api/invite',{
      method:'POST',signal:AbortSignal.timeout(16000),
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
      body:JSON.stringify({email})
    })
    if(result.ok&&(await result.json()).queued){
      notice.textContent='Invitation email queued for '+email+'.'
      return true
    }
    if(result.status===503){
      const config=await result.json().catch(()=>null)
      notice.textContent=config?.missing?.length
        ?'Invitation saved. Set '+config.missing.join(', ')+' in Vercel Production, redeploy, then choose Resend.'
        :'Invitation saved. Email service unavailable. Try Resend later.'
      return false
    }
  }catch{
    // Membership was saved even if the provider response was lost.
  }
  notice.textContent='Email unconfirmed. Refresh the list, then choose Resend or share cloudbreakr.hicarl.dev.'
  return false
}

async function request(change){
  if(busy||!verified)return
  busy=true
  const finish=refreshing($('refresh'))
  let success=false
  $('members').setAttribute('aria-busy','true')
  $('members').inert=true
  form.inert=true
  $('refresh').disabled=true
  notice.textContent=''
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
      if(change.action==='invite')form.reset()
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
  setupAccounts=()=>initBackups(client,claims,()=>verified)
  import('./buttons').then(({initButtons})=>initButtons(reduced))
  showSettings()
}
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()})
start().catch(lock)
