import test from 'node:test'
import assert from 'node:assert/strict'
import handler from '../api/invite.js'

const email='alex+team@example.com'
const member={email,status:'invited',role:'admin'}
const req={method:'POST',headers:{authorization:'Bearer test'},body:{email,role:'member'}}
Object.assign(process.env,{
  VITE_SUPABASE_URL:'https://db.example.com',VITE_SUPABASE_PUBLISHABLE_KEY:'public',
  RESEND_API_KEY:'test-key',INVITE_FROM:'test@example.com'
})

async function run(t,request,rows,accepted=true){
  const calls=[]
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    calls.push({url:new URL(url),...options})
    if(calls.length===1)return Response.json(rows)
    return accepted?Response.json({id:'message'}):new Response(null,{status:429})
  })
  const res={setHeader(){},status(code){this.code=code;return this},end(){},json(body){this.body=body}}
  await handler(request,res)
  return {calls,res}
}

test('uses caller permissions, the stored role and only the invited address',async t=>{
  const {calls,res}=await run(t,req,[member])
  assert.equal(res.body.queued,true)
  assert.equal(calls[0].headers.authorization,'Bearer test')
  assert.equal(calls[0].url.searchParams.get('email'),'eq.'+email)
  assert.equal(calls[1].url.href,'https://api.resend.com/emails')
  const message=JSON.parse(calls[1].body)
  assert.deepEqual(message.to,[email])
  assert.match(message.html,/Admin access/)
  assert.match(message.text,/https:\/\/cloudbreakr\.hicarl\.dev\//)
})

for(const status of ['revoked','inactive','active','inaccessible']){
  test('does not email '+status+' members',async t=>{
    const {calls,res}=await run(t,req,status==='inaccessible'?[]:[{...member,status}])
    assert.equal(res.code,403)
    assert.equal(calls.length,1)
  })
}
test('rejects missing credentials',async t=>{
  const {calls,res}=await run(t,{...req,headers:{}},[])
  assert.equal(res.code,401)
  assert.equal(calls.length,0)
})
test('reports provider rejection',async t=>{
  const {res}=await run(t,req,[member],false)
  assert.equal(res.code,502)
})

test('missing sender reports only the variable name and never contacts Resend',async t=>{
  const sender=process.env.INVITE_FROM
  t.after(()=>{process.env.INVITE_FROM=sender})
  delete process.env.INVITE_FROM
  const {calls,res}=await run(t,req,[])
  assert.equal(res.code,503)
  assert.deepEqual(res.body,{missing:['INVITE_FROM']})
  assert.equal(calls.length,0)
})
