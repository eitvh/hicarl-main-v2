import {invitation} from '../emails/cloudbreakr.js'

// Only return known reasons. Provider responses can contain account details.
function rejection(status,body){
  const message=body?.message||''
  if(/domain.*not verified|verify your domain/i.test(message))return 'domain'
  if(/only send testing emails/i.test(message))return 'testing'
  if(/quota/.test(body?.name))return 'quota'
  if(status===429)return 'rate'
  if(status===401||/api_key|invalid_permission/.test(body?.name)||/api key/i.test(message))return 'key'
  if(status===403)return 'denied'
  if(status===422||status===400)return 'invalid'
  return 'unavailable'
}

export default async function handler(req,res){
  return handleInvite(req,res,process.env)
}

export async function handleInvite(req,res,env){
  res.setHeader('Cache-Control','no-store')
  if(req.method!=='POST')return res.status(405).end()
  const authorization=req.headers.authorization
  if(!authorization?.startsWith('Bearer '))return res.status(401).end()
  const email=req.body?.email
  if(typeof email!=='string'||email.length>254||!/^[-a-z0-9._%+]+@[a-z0-9.-]+\.[a-z]+$/i.test(email)){
    return res.status(400).end()
  }
  const {VITE_SUPABASE_URL:base,VITE_SUPABASE_PUBLISHABLE_KEY:apikey,RESEND_API_KEY,INVITE_FROM}=env
  const missing=['VITE_SUPABASE_URL','VITE_SUPABASE_PUBLISHABLE_KEY','RESEND_API_KEY','INVITE_FROM']
    .filter(name=>!env[name]?.trim())
  if(missing.length)return res.status(503).json({missing})
  let stage='membership'
  try{
    // The caller's Supabase session and membership policies authorize the send.
    const url=new URL('/rest/v1/cloudbreakr_directory',base.trim())
    url.search=new URLSearchParams({select:'email,role,status,access_duration,invite_expires_at,access_started_at,access_ends_at',email:'eq.'+email,status:'eq.invited'})
    const lookup=await fetch(url,{headers:{apikey:apikey.trim(),authorization},signal:AbortSignal.timeout(5000)})
    if(!lookup.ok)return res.status(lookup.status===401?401:403).json({stage,reason:'lookup'})
    const [member]=await lookup.json()
    if(member?.email!==email||member.status!=='invited'||!(Date.parse(member.invite_expires_at)>Date.now()))return res.status(403).json({stage,reason:'not_pending'})
    stage='resend'
    const sent=await fetch('https://api.resend.com/emails',{
      method:'POST',signal:AbortSignal.timeout(8000),
      headers:{Authorization:'Bearer '+RESEND_API_KEY.trim(),'Content-Type':'application/json','User-Agent':'hicarl-admin/1.0'},
      body:JSON.stringify({from:INVITE_FROM.trim(),to:[member.email],...invitation(member.email,member.role,member.access_duration,member.invite_expires_at,member.access_started_at,member.access_ends_at)})
    })
    const body=await sent.json().catch(()=>null)
    if(!sent.ok)return res.status(502).json({stage,reason:rejection(sent.status,body),providerStatus:sent.status})
    if(!body?.id)return res.status(502).json({stage,reason:'unknown'})
    return res.status(200).json({queued:true})
  }catch{
    return res.status(502).json({stage,reason:'unknown'})
  }
}
