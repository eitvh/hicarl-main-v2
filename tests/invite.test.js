import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import handler from '../api/invite.js'
import {browserInvitation,invitation} from '../emails/cloudbreakr.js'

const email='alex+team@example.com'
const member={email,status:'invited',access_duration:'week',invite_expires_at:'2099-01-01T00:00:00Z',role:'admin'}
const req={method:'POST',headers:{authorization:'Bearer test'},body:{email,role:'member'}}
test('branded invitations use labeled links and keep personal details out of the browser page',()=>{
  const page=browserInvitation()
  assert.doesNotMatch(page,/cid:/)
  assert.doesNotMatch(page,/Member access|Admin access|View in browser|@example.com/)
  assert.match(page,/href="https:\/\/cloudbreakr\.hicarl\.dev\/"/)
  for(const role of ['member','admin']){
    const {subject,html,text,attachments}=invitation(email,role)
    for(const message of [html,text]){
      assert.match(message,role==='admin'?/Full Cloudbreakr access, including managing and creating manual jobs/:/View monitoring and use your own Personal Library/)
    }
    assert.equal(subject,'You’re invited to hicarl. × cloudbreakr workspace')
    assert.equal(attachments,undefined)
    assert.doesNotMatch(html+page,/cid:|\.gif|data:image/i)
    for(const asset of ['invite-ribbons','invite-key','invite-google','cloudbreakr-symbol']){
      assert.ok(html.includes('src="https://www.hicarl.dev/'+asset+'.png?v=2"'))
      const bytes=readFileSync(new URL('../public/'+asset+'.png',import.meta.url))
      assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
      assert.ok(page.includes('src="/'+asset+'.png"'))
    }
    assert.ok(html.includes('>'+email+'</a>'))
    assert.match(html,/hicarl\. × cloudbreakr/)
    assert.match(html,/href="https:\/\/www\.hicarl\.dev\/invitation"[^>]*>View in browser/)
    assert.doesNotMatch(html.replace(/<[^>]*>/g,''),/https?:\/\//)
    assert.match(html,role==='admin'?/Admin access/:/Member access/)
  }
})
Object.assign(process.env,{
  VITE_SUPABASE_URL:'https://db.example.com',VITE_SUPABASE_PUBLISHABLE_KEY:'public',
  RESEND_API_KEY:'test-key',INVITE_FROM:'test@example.com'
})

async function run(t,request,rows,accepted=true){
  const calls=[]
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    calls.push({url:new URL(url),...options})
    if(calls.length===1)return rows instanceof Response?rows:Response.json(rows)
    if(accepted instanceof Response)return accepted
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
  assert.match(message.html,/1 week from sign-in/)
  assert.match(message.text,/2099.*MYT/)
  assert.match(message.text,/https:\/\/cloudbreakr\.hicarl\.dev\//)
})

for(const status of ['revoked','inactive','active','expired','inaccessible']){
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
  assert.equal(res.body.reason,'rate')
})

for(const [name,message,reason] of [
  ['validation_error','The example.com domain is not verified.','domain'],
  ['restricted_api_key','API key is not active','key'],
  ['validation_error','You can only send testing emails to your own email address','testing'],
  ['validation_error','Private account details','denied']
]){
  test('reports a safe reason for Resend 403 — '+reason,async t=>{
    const {res}=await run(t,req,[member],Response.json({name,message},{status:403}))
    assert.deepEqual(res.body,{stage:'resend',reason,providerStatus:403})
  })
}

test('distinguishes a failed membership check from a sending failure',async t=>{
  const {calls,res}=await run(t,req,new Response(null,{status:403}))
  assert.equal(calls.length,1)
  assert.deepEqual(res.body,{stage:'membership',reason:'lookup'})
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

test('rejects an overdue invitation even before a scheduled status update',async t=>{
  const {calls,res}=await run(t,req,[{...member,invite_expires_at:'2000-01-01T00:00:00Z'}])
  assert.equal(res.code,403)
  assert.equal(calls.length,1)
})

test('custom invitations show both inclusive dates in Malaysia time',()=>{
  const msg=invitation(email,'member','custom','2030-01-01T00:00:00Z','2030-01-03T16:00:00Z','2030-01-09T16:00:00Z')
  for(const body of [msg.html,msg.text]){
    assert.match(body,/4 Jan 2030 through 9 Jan 2030/)
    assert.doesNotMatch(body,/no scheduled end/)
  }
})
