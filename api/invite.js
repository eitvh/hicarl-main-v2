import {invitation} from '../emails/cloudbreakr.js'

export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store')
  if(req.method!=='POST')return res.status(405).end()
  const authorization=req.headers.authorization
  if(!authorization?.startsWith('Bearer '))return res.status(401).end()
  const email=req.body?.email
  if(typeof email!=='string'||email.length>254||!/^[-a-z0-9._%+]+@[a-z0-9.-]+\.[a-z]+$/i.test(email)){
    return res.status(400).end()
  }
  const {VITE_SUPABASE_URL:base,VITE_SUPABASE_PUBLISHABLE_KEY:apikey,RESEND_API_KEY,INVITE_FROM}=process.env
  const missing=['VITE_SUPABASE_URL','VITE_SUPABASE_PUBLISHABLE_KEY','RESEND_API_KEY','INVITE_FROM']
    .filter(name=>!process.env[name]?.trim())
  if(missing.length)return res.status(503).json({missing})
  try{
    // The caller's Supabase session and membership policies authorize the send.
    const url=new URL('/rest/v1/cloudbreakr_members',base)
    url.search=new URLSearchParams({select:'email,role,status',email:'eq.'+email,status:'eq.invited'})
    const lookup=await fetch(url,{headers:{apikey,authorization},signal:AbortSignal.timeout(5000)})
    if(!lookup.ok)return res.status(403).end()
    const [member]=await lookup.json()
    if(member?.email!==email||member.status!=='invited')return res.status(403).end()
    const sent=await fetch('https://api.resend.com/emails',{
      method:'POST',signal:AbortSignal.timeout(8000),
      headers:{Authorization:'Bearer '+RESEND_API_KEY,'Content-Type':'application/json'},
      body:JSON.stringify({from:INVITE_FROM,to:[member.email],...invitation(member.email,member.role)})
    })
    if(!sent.ok||!(await sent.json()).id)return res.status(502).end()
    return res.status(200).json({queued:true})
  }catch{
    return res.status(502).end()
  }
}
