import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'vite'

test('Vite routes invitation requests through the server-side membership check',async t=>{
  const email='demo@example.com'
  const localFetch=globalThis.fetch
  const calls=[]
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    calls.push(new URL(url).hostname)
    if(calls.length===1){
      assert.equal(options.headers.authorization,'Bearer simulated')
      return Response.json([{email,role:'member',status:'invited',access_duration:'week',invite_expires_at:'2099-01-01T00:00:00Z'}])
    }
    assert.equal(options.headers.Authorization,'Bearer fake-key')
    assert.deepEqual(JSON.parse(options.body).to,[email])
    return Response.json({id:'simulated'})
  })
  Object.assign(process.env,{
    VITE_SUPABASE_URL:'https://db.example.com',VITE_SUPABASE_PUBLISHABLE_KEY:'public',
    RESEND_API_KEY:'fake-key',INVITE_FROM:'test@example.com'
  })
  const server=await createServer({server:{host:'127.0.0.1',port:0,open:false}})
  t.after(()=>server.close())
  await server.listen()
  const url='http://127.0.0.1:'+server.httpServer.address().port+'/api/invite'
  const request={method:'POST',body:JSON.stringify({email})}
  assert.equal((await localFetch(url,request)).status,401)
  assert.equal(calls.length,0)
  const result=await localFetch(url,{...request,headers:{Authorization:'Bearer simulated'}})
  assert.equal(result.status,200)
  assert.deepEqual(await result.json(),{queued:true})
  assert.deepEqual(calls,['db.example.com','api.resend.com'])
})
