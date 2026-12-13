import './legal'
import {createIcons,RefreshCw,UserPlus} from 'lucide'
import {workspaceClient} from './auth'
import {folders,provision} from './storage'

createIcons({icons:{RefreshCw,UserPlus}})
const $=id=>document.getElementById(id)
const gate=$('gate'),manager=$('manager'),form=$('invite'),notice=$('notice')
const search=$('search'),confirm=$('confirm')
let client,rows=[],busy=false,selected,verified=false

function lock(){
  verified=false
  manager.hidden=true
  rows=[]
  $('members').replaceChildren()
  confirm.close()
  form.reset()
  search.value=''
  gate.hidden=false
  const link=document.createElement('a')
  link.href='/'
  link.textContent='Return to Hicarl to sign in'
  gate.replaceChildren('Owner sign-in required. ',link)
}

function render(){
  const list=$('members')
  list.replaceChildren()
  const results=rows.filter(row=>row.email.includes(search.value.trim().toLowerCase()))
  $('count').textContent=results.length
  if(!results.length){
    const empty=document.createElement('div')
    empty.className='empty'
    empty.textContent=rows.length?'No matching accounts.':'No invitations yet. Add a Google account above to get started.'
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
    const action=document.createElement('button')
    const revoked=row.status==='revoked'
    action.textContent=revoked?'Reinvite':'Revoke'
    action.setAttribute('aria-label',action.textContent+' '+row.email)
    action.onclick=()=>{
      if(revoked)return request({action:'restore',email:row.email})
      selected=row.email
      confirm.returnValue='cancel'
      confirm.querySelector('p').textContent='Mark '+selected+' as revoked in Cloudbreakr?'
      confirm.showModal()
    }
    item.append(email,role,badge,action)
    list.append(item)
  }
}
confirm.onclose=()=>{
  if(confirm.returnValue==='revoke')request({action:'revoke',email:selected})
}
form.onsubmit=event=>{
  event.preventDefault()
  request({action:'invite',email:form.elements.email.value.trim().toLowerCase(),role:form.elements.role.value})
}
search.oninput=render
$('refresh').onclick=()=>request()
for(const [name,paths] of Object.entries(folders)){
  const bucket=document.createElement('dt')
  bucket.textContent=name
  const contents=document.createElement('dd')
  contents.textContent=paths.join(' · ')
  $('folders').append(bucket,contents)
}
$('provision').onclick=async()=>{
  if(!verified)return
  $('provision').disabled=true
  const status=$('storage-status')
  status.textContent='Checking private folders…'
  try{
    await provision(client.storage)
    status.textContent='All five private buckets and their folders are ready.'
  }catch{
    status.textContent='Setup incomplete. Check the bucket names and run supabase/storage.sql in Hicarl v2 before retrying.'
  }finally{
    $('provision').disabled=false
  }
}

function membersQuery(change){
  const members=client.from('cloudbreakr_members')
  const fields='email,role,status'
  if(!change)return members.select(fields).order('created_at',{ascending:false})
  const {action,email,role}=change
  if(action==='invite')return members.insert({email,role}).select(fields)
  const revoke=action==='revoke'
  const update=members.update({status:revoke?'revoked':'invited'}).eq('email',email)
  return (revoke?update.neq('status','revoked'):update.eq('status','revoked')).select(fields)
}

async function request(change){
  if(busy||!verified)return
  busy=true
  manager.inert=true
  notice.textContent=change?'Saving…':'Loading members…'
  try{
    const {data:{session}}=await client.auth.getSession()
    if(!session)return lock()
    const {data,error,status}=await membersQuery(change)
    if(!verified)return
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
      if(change.action==='invite')form.reset()
    }
    notice.textContent=change?(change.action==='revoke'?'Marked as revoked.':'Invitation saved. Share https://cloudbreakr.hicarl.dev with this member.'):''
    render()
  }catch{
    notice.textContent='Could not confirm the member list. Refresh to try again.'
  }finally{
    busy=false
    manager.inert=false
  }
}

async function start(){
  client=await workspaceClient()
  const {auth}=client
  const {data}=await auth.getClaims()
  if(data?.claims.workspace_owner!==true||data.claims.app_metadata?.provider!=='google')return lock()
  verified=true
  auth.onAuthStateChange((event,session)=>{if(!session)lock()})
  gate.hidden=true
  manager.hidden=false
  await request()
}
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()})
start().catch(lock)
