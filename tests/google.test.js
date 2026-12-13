import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {handleGoogle} from '../api/google.js'

const env={GOOGLE_CLIENT_ID:'web-client',GOOGLE_CLIENT_SECRET:'test-secret'}
const origin='https://www.hicarl.dev'
async function request(body,cookie='',source=origin){
  const req={method:'POST',body,headers:{cookie,origin:source,host:'www.hicarl.dev','content-type':'application/json'}}
  const res={
    headers:{},code:200,
    setHeader(name,value){this.headers[name]=value},
    status(code){this.code=code;return this},
    end(){},json(data){this.data=data}
  }
  await handleGoogle(req,res,env)
  return res
}

test('direct Google login binds the code exchange to the initiating browser and Supabase nonce',async t=>{
  const start=await request({action:'start'})
  const cookie=start.headers['Set-Cookie']
  assert.match(cookie,/HttpOnly; SameSite=Lax; Max-Age=600; Secure/)
  const target=new URL(start.data.url)
  assert.equal(target.origin,'https://accounts.google.com')
  assert.equal(target.searchParams.get('redirect_uri'),origin+'/')
  assert.equal(target.searchParams.get('client_id'),env.GOOGLE_CLIENT_ID)
  assert.ok(!target.href.includes(env.GOOGLE_CLIENT_SECRET))
  const finish={action:'finish',code:'example',state:target.searchParams.get('state')}
  const hash=(value,format)=>createHash('sha256').update(value).digest(format)
  let calls=0
  t.mock.method(globalThis,'fetch',async(url,{body})=>{
    calls++
    assert.equal(url,'https://oauth2.googleapis.com/token')
    assert.equal(body.get('redirect_uri'),origin+'/')
    assert.equal(hash(body.get('code_verifier'),'base64url'),target.searchParams.get('code_challenge'))
    return Response.json({id_token:'signed-token',access_token:'private'})
  })
  assert.equal((await request(finish)).code,403)
  assert.equal((await request({...finish,state:'different'},cookie)).code,403)
  assert.equal((await request(finish,cookie,'https://other.example')).code,403)
  assert.equal(calls,0)
  const result=await request(finish,cookie)
  assert.equal(calls,1)
  assert.equal(result.data.token,'signed-token')
  assert.equal(result.data.access_token,undefined)
  assert.equal(hash(result.data.nonce,'hex'),target.searchParams.get('nonce'))
  assert.match(result.headers['Set-Cookie'],/Max-Age=0/)
  assert.equal(result.headers['Cache-Control'],'no-store')
})
