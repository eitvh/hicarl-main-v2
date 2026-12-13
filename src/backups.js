import {refreshing} from './admin-controls'

export function initBackups(client,claims,signedIn){
  const form=document.querySelector('#backup-form')
  const list=document.querySelector('#account-list')
  const reload=document.querySelector('#reload-accounts')
  const status=document.querySelector('#backup-status')
  const dialog=document.querySelector('#backup-confirm')
  const current=claims.email.toLowerCase()
  const primary=claims.workspace_owner===true
  let busy=false

  function ask(email,remove){
    dialog.querySelector('h2').textContent=remove?'Remove backup access?':'Allow workspace access?'
    dialog.querySelector('p').textContent=remove
      ?email+' will lose access to this HiCarl workspace.'
      :email+' will be able to sign in and manage Cloudbreakr invitations. Only add a Google account you control.'
    dialog.querySelector('[value=confirm]').textContent=remove?'Remove':'Allow access'
    dialog.returnValue='cancel'
    dialog.onclose=()=>{
      if(dialog.returnValue==='confirm')load(email,remove)
    }
    dialog.showModal()
  }

  function row(email,label,removable=false){
    const item=document.createElement('div')
    item.className='member'
    const name=document.createElement('strong')
    name.textContent=email
    const badge=document.createElement('span')
    badge.className='badge'
    badge.textContent=label
    item.append(name,badge)
    if(removable){
      const button=document.createElement('button')
      button.textContent='Remove'
      button.setAttribute('aria-label','Remove '+email)
      button.onclick=()=>ask(email,true)
      item.append(button)
    }
    return item
  }

  list.replaceChildren(row(current,primary?'Primary':'Backup'))
  if(!primary){
    reload.hidden=true
    return
  }

  async function load(email,remove,manual=false){
    if(!signedIn()||busy)return
    busy=true
    const finish=manual?refreshing(reload):null
    let success=false
    reload.disabled=true
    form.inert=list.inert=true
    status.textContent=email?'Saving…':'Checking access…'
    try{
      const table=()=>client.from('hicarl_backups')
      if(email){
        const result=await (remove?table().delete().eq('email',email):table().insert({email})).select('email')
        if(result.error)throw result.error
        if(!result.data.length)throw Error()
        form.reset()
      }
      const {data,error}=await table().select('email').order('created_at')
      if(error)throw error
      if(!signedIn())return
      list.replaceChildren(row(current,'Primary'),...data.map(({email})=>row(email,'Backup',true)))
      form.hidden=false
      success=true
      status.textContent=email?(remove?'Backup removed.':'Backup added. Sign in with this Google account to use the same workspace.'):''
    }catch(error){
      if(['PGRST205','42P01'].includes(error.code)){
        form.hidden=true
        status.textContent='Run supabase/hicarl-access.sql in the HiCarl v2 SQL Editor, then refresh this list.'
      }else{
        status.textContent=error.code==='23505'?'That email already has access.':'Could not verify backup access. Refresh the list and try again.'
      }
    }finally{
      finish?.(success)
      busy=false
      reload.disabled=false
      form.inert=list.inert=false
    }
  }
  form.onsubmit=event=>{
    event.preventDefault()
    const email=form.elements.email.value.trim().toLowerCase()
    if(email===current){
      status.textContent='This is already your primary account.'
      return
    }
    ask(email,false)
  }
  reload.onclick=()=>load(null,false,true)
  load()
}
