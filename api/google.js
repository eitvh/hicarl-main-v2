import {createHash,randomBytes} from 'node:crypto'

const random=()=>randomBytes(32).toString('base64url')
const hash=(value,encoding)=>createHash('sha256').update(value).digest(encoding)

export default function google(req,res){
  return handleGoogle(req,res,process.env)
}

// Google returns to the homepage. Only this server exchanges the code.
// Supabase validates the resulting ID token and issues its normal session.
export async function handleGoogle(req,res,env,local=false){
  res.setHeader('Cache-Control','no-store')
  if(req.method!=='POST')return res.status(405).end()
  const origin=req.headers.origin
  const allowed=local
    ? /^http:\/\/localhost:\d{1,5}$/.test(origin)
    : ['https://www.hicarl.dev','https://hicarl.dev'].includes(origin)
  if(!allowed||new URL(origin).host!==req.headers.host)return res.status(403).end()
  if(req.headers['content-type']?.split(';')[0]!=='application/json')return res.status(415).end()
  const client=env.GOOGLE_CLIENT_ID,secret=env.GOOGLE_CLIENT_SECRET
  if(!client||!secret)return res.status(503).end()
  const redirect=origin+'/'
  const name=local?'hicarl_google_flow':'__Host-hicarl_google_flow'
  const cookie=(value,age)=>res.setHeader('Set-Cookie',
    name+'='+value+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+age+(local?'':'; Secure'))
  if(req.body?.action==='start'){
    const state='hicarl_'+random(),verifier=random(),nonce=random()
    const params=new URLSearchParams({
      client_id:client,redirect_uri:redirect,response_type:'code',
      scope:'openid email profile',prompt:'select_account',state,
      code_challenge_method:'S256',code_challenge:hash(verifier,'base64url'),
      nonce:hash(nonce,'hex')
    })
    cookie([state,verifier,nonce].join('.'),600)
    return res.json({url:'https://accounts.google.com/o/oauth2/v2/auth?'+params})
  }
  const {action,code,state}=req.body??{}
  if(action!=='finish'||typeof code!=='string'||!code||code.length>2048)return res.status(400).end()
  const flow=req.headers.cookie?.split(/;\s*/).find(pair=>pair.startsWith(name+'='))?.slice(name.length+1)
  const [expected,verifier,nonce]=(flow||'').split('.')
  if(!nonce||!verifier||state!==expected)return res.status(403).end()
  cookie('',0)
  try{
    const response=await fetch('https://oauth2.googleapis.com/token',{
      method:'POST',signal:AbortSignal.timeout(10000),
      body:new URLSearchParams({client_id:client,client_secret:secret,redirect_uri:redirect,
        grant_type:'authorization_code',code,code_verifier:verifier})
    })
    if(!response.ok)return res.status(401).end()
    const {id_token}=await response.json()
    if(!id_token)return res.status(401).end()
    return res.json({token:id_token,nonce})
  }catch{
    return res.status(502).end()
  }
}
