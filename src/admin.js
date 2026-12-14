import './legal'
import './asset-downloads'
import {accessCalendar} from './access-calendar'
import {initPreviews} from './header'
import {createIcons,createElement,Ellipsis,UserMinus,UserCheck,ShieldOff,Copy,Blocks,Images,Download,ChartColumn,RefreshCw,UserPlus,Users,ChevronDown,Search,Check,SlidersHorizontal,MailPlus,AtSign,UserRound,ShieldCheck,X} from 'lucide'
import {actionMenu,enhanceSelect,refreshing} from './admin-controls'
import {workspaceClient,hasWorkspaceAccess} from './auth'
import {reduced} from './scene'

createIcons({icons:{Blocks,Images,Download,ChartColumn,RefreshCw,UserPlus,Users,ChevronDown,Search,Check,SlidersHorizontal,MailPlus,AtSign,UserRound,ShieldCheck,X}})
const $=id=>document.getElementById(id)
const gate=$('gate'),manager=$('manager'),form=$('invite'),notice=$('notice')
const search=$('search'),filter=$('status-filter'),confirm=$('confirm')
const inviteDialog=$('invite-dialog'),feedback=$('invite-feedback')
let editing=null
const duration=form.elements.duration,calendar=accessCalendar(form)
const formatDate=value=>new Intl.DateTimeFormat('en-GB',{
  dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kuala_Lumpur'
}).format(new Date(value))+' MYT'

function syncDuration(){
  const custom=duration.value==='custom'
  calendar.show(custom)
  const accepted=['active','scheduled'].includes(editing?.status)
  $('duration-hint').textContent=custom
    ?accepted?'Access includes both dates in Malaysia time.':'Accept within 7 days or by the end date, whichever comes first.'
    :accepted
      ?'Changing the duration starts a new term today. Changing only the role keeps the current end date.'
      :'Access starts at the next successful Google sign-in. Each invitation is valid for 7 days.'
}
duration.onchange=()=>{
  syncDuration()
  if(duration.value==='custom')calendar.open()
}
const syncPicker=enhanceSelect(duration,{calendar:true})
function openMember(row=null){
  editing=row
  duration.querySelector('[data-legacy]')?.remove()
  form.reset()
  calendar.reset(row)
  feedback.textContent=''
  $('invite-title').textContent=row?'Member details':'Invite a member'
  $('invite-subtitle').textContent=row?'Manage this member’s role and access duration.':'Invite someone to this workspace using their Google account.'
  $('member-submit-label').textContent=row?'Save changes':'Send invitation'
  form.elements.email.readOnly=!!row
  $('membership-info').hidden=!row
  if(row){
    form.elements.email.value=row.email
    form.elements.role.value=row.role
    // Preserve old relative terms on role-only edits.
    if(/^[0-9]+$/.test(row.access_duration)){
      const legacy=new Option('Keep existing term ('+row.access_duration+' days)',row.access_duration)
      legacy.dataset.legacy=''
      duration.add(legacy)
    }
    duration.value=row.access_duration
    $('member-state').textContent=row.status
    $('member-state').className='badge '+row.status
    const invited=['invited','expired'].includes(row.status)
    $('member-deadline').textContent=invited
      ? (row.status==='expired'?'Expired ':'Accept by ')+formatDate(row.invite_expires_at)
      : row.status==='scheduled'?'Starts '+formatDate(row.access_started_at)
      : row.status==='active'
        ? (row.access_duration==='custom'?'Through '+formatDate(Date.parse(row.access_ends_at)-1)
          :row.access_ends_at?'Ends '+formatDate(row.access_ends_at):'No end date')
        : row.status==='inactive'?'Resume to start a new term.':'Reinvite to start a new term.'
  }
  syncDuration()
  syncPicker()
  inviteDialog.showModal()
  inviteDialog.scrollTop=0
}
$('open-invite').onclick=()=>openMember()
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
  if(active?.dataset.panel!=='access'){inviteDialog.close();confirm.close()}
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
  actions.close()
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

const actions=actionMenu()
const actionLabels={
  details:['Member details',SlidersHorizontal],deactivate:['Set inactive',UserMinus],
  resume:['Resume',UserCheck],reinvite:['Reinvite',MailPlus],resend:['Resend invitation',MailPlus],
  revoke:['Revoke access',ShieldOff]
}
function memberAction(row,action){
  const [label,icon]=actionLabels[action]
  const button=document.createElement('button')
  button.type='button'
  button.role='menuitem'
  button.tabIndex=-1
  button.dataset.action=action
  button.append(createElement(icon),label)
  button.onclick=()=>{
    actions.close(true)
    if(action==='details')return openMember(row)
    selected={action,email:row.email,revision:row.revision}
    if(['resume','reinvite','resend'].includes(action))return request(selected)
    const revoke=action==='revoke'
    confirm.returnValue='cancel'
    confirm.dataset.action=action
    $('confirm-icon').replaceChildren(createElement(icon))
    $('question').textContent=revoke?'Revoke access?':'Make member inactive?'
    $('confirm-email').textContent=row.email
    $('confirm-role').textContent=row.role+' \u00b7 '+row.status
    $('confirm-copy').textContent=revoke
      ?'Access ends immediately. This member will need a new invitation to sign in again.'
      :'Access ends immediately. You can resume access later without sending a new invitation.'
    confirm.querySelector('[value=confirm]').textContent=revoke?'Revoke access':label
    confirm.showModal()
  }
  return button
}
function actionButton(row){
  const button=document.createElement('button')
  button.type='button'
  button.className='member-trigger'
  button.setAttribute('aria-label','Actions for '+row.email)
  button.setAttribute('aria-haspopup','menu')
  button.setAttribute('aria-controls','member-menu')
  button.setAttribute('aria-expanded','false')
  button.append(createElement(Ellipsis),createElement(ChevronDown))
  function open(last=false){
    const main={active:'deactivate',scheduled:'deactivate',inactive:'resume',revoked:'reinvite',invited:'resend',expired:'resend'}[row.status]
    const choices=['details',main]
    if(row.status!=='revoked')choices.push('revoke')
    actions.toggle(button,choices.map(action=>memberAction(row,action)),last)
  }
  button.onclick=()=>open()
  button.onkeydown=event=>{
    if(event.key==='ArrowDown'||event.key==='ArrowUp'){
      event.preventDefault()
      open(event.key==='ArrowUp')
    }
  }
  return button
}

function render(){
  actions.close()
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
    const controls=document.createElement('div')
    controls.className='member-actions'
    controls.append(actionButton(row))
    item.insertCell().append(badge)
    item.insertCell().append(controls)
  }
}
confirm.onclose=()=>{
  if(confirm.returnValue==='confirm')request(selected)
}
form.onsubmit=event=>{
  event.preventDefault()
  if(duration.value==='custom'&&!calendar.valid())return calendar.open()
  request({
    action:editing?'edit':'invite',revision:editing?.revision,
    email:form.elements.email.value.trim().toLowerCase(),role:form.elements.role.value,
    duration:duration.value,
    start_on:duration.value==='custom'?form.elements.start_on.value:null,
    end_on:duration.value==='custom'?form.elements.end_on.value:null
  })
}
search.oninput=render
filter.onchange=render
$('refresh').onclick=()=>request()
const syncFilter=enhanceSelect(filter)

function membersQuery(change){
  if(!change)return client.from('cloudbreakr_directory').select('*').order('created_at',{ascending:false})
  return client.rpc('manage_cloudbreakr_member',{
    operation:change.action,account_email:change.email,expected_revision:change.revision??null,
    new_role:change.role??null,duration:change.duration??null,
    start_on:change.start_on??null,end_on:change.end_on??null
  })
}

// Refresh the visible directory when a deadline passes, including after a sleeping tab wakes.
function checkDeadlines(){
  if(!verified||busy||document.hidden||$('access').hidden||inviteDialog.open||confirm.open)return
  const now=Date.now()
  if(rows.some(row=>{
    const deadline=row.status==='scheduled'?row.access_started_at:row.status==='invited'?row.invite_expires_at:row.status==='active'?row.access_ends_at:null
    return deadline&&Date.parse(deadline)<=now
  }))request()
}
setInterval(checkDeadlines,30000)
document.addEventListener('visibilitychange',checkDeadlines)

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
  actions.close()
  const finish=refreshing($('refresh'))
  let success=false
  $('members').setAttribute('aria-busy','true')
  $('members').inert=true
  form.inert=true
  $('open-invite').disabled=true
  if(inviteDialog.open)feedback.textContent=editing?'Saving changes...':'Saving invitation...'
  $('refresh').disabled=true
  notice.textContent=''
  delete notice.dataset.state
  try{
    const {data:{session}}=await client.auth.getSession()
    if(!session)return lock()
    const {data,error,status}=await membersQuery(change)
    if(!verified)return
    if(['PGRST205','PGRST202','42P01','42883'].includes(error?.code)){
      notice.dataset.state='error'
      notice.textContent='Member access needs an update. Run supabase/member-access.sql in the HiCarl v2 SQL Editor, then refresh.'
      return
    }
    if(error?.code==='22023'){
      notice.dataset.state='error'
      notice.textContent='Check the dates in Member details. The end date must be today or later and cannot precede the start date.'
      return
    }
    if(error?.code==='42501'){
      notice.dataset.state='error'
      notice.textContent='Permission denied. Ask the HiCarl owner to check your access.'
      return
    }
    if([401,403].includes(status))return lock()
    if(error?.code==='23505'||(!error&&change&&!data.length)){
      notice.dataset.state='error'
      notice.textContent='This account already exists or changed. Refresh the member list.'
      return
    }
    if(error)throw error
    rows=change?[...data,...rows.filter(row=>row.email!==change.email)]:data
    if(change){
      search.value=''
      filter.value=''
      syncFilter()
      if(inviteDialog.open)inviteDialog.close()
    }
    if(change)notice.textContent={
      invite:'Invitation saved.',resend:'Invitation renewed.',reinvite:'Invitation renewed.',edit:'Member details updated.',
      revoke:'Access revoked.',deactivate:'This member is now inactive.',
      resume:change.action==='resume'?'The member can sign in by '+formatDate(data[0].invite_expires_at)+' to resume access.':''
    }[change.action]
    render()
    if(['invite','resend','reinvite'].includes(change?.action)){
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
