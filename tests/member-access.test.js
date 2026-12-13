import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PGlite} from '@electric-sql/pglite'

const sql=name=>readFileSync(new URL('../supabase/'+name+'.sql',import.meta.url),'utf8')

test('Cloudbreakr invitation and access lifecycle in isolated PostgreSQL',async t=>{
  const db=new PGlite()
  t.after(()=>db.close())
  const query=async(text,args)=>(await db.query(text,args)).rows
  await db.exec(`
    create role authenticated;
    create role anon;
    create schema auth;
    create function auth.jwt() returns jsonb language sql as $$select current_setting('mock.jwt')::jsonb$$;
    create function public.workspace_owner(jsonb) returns boolean language sql as $$select false$$;
    set mock.jwt='{"workspace_owner":true,"app_metadata":{"provider":"google"}}';
  `)
  await db.exec(sql('cloudbreakr'))
  const loginSetup=await db.exec(sql('cloudbreakr-login'))
  const key=loginSetup.find(result=>result.rows.length).rows[0].cloudbreakr_access_key
  await db.exec(sql('member-status'))
  await db.exec(`
    insert into cloudbreakr.members(email,role,status,created_at) values
      ('test@example.com','member','invited',now()-interval '8 days'),
      ('existing@example.com','admin','active',now());
  `)
  await db.exec(sql('member-access'))
  await db.exec(sql('member-access'))

  const row=async()=> (await query("select * from public.cloudbreakr_directory where email='test@example.com'"))[0]
  const login=async(id=null)=>(await query(
    "select public.cloudbreakr_access($1,'test@example.com','subject',$2) as auth",[key,id]
  ))[0].auth
  const manage=async(op,role=null,duration=null,revision=null)=>(await query(
    "select * from public.manage_cloudbreakr_member($1,'test@example.com',$2,$3,$4)",
    [op,revision??(await row())?.revision,role,duration]
  ))[0]

  await db.exec('set role authenticated')
  assert.equal((await row()).status,'expired')
  assert.equal((await query("select access_duration from public.cloudbreakr_directory where email='existing@example.com'"))[0].access_duration,'forever')
  await db.exec('reset role')
  assert.equal(await login(),null)
  await db.exec('set role authenticated')
  const pending=await manage('resend')
  assert.equal(pending.status,'invited')
  assert.equal((await query("select round(extract(epoch from (invite_expires_at-now()))/3600) as hours from public.cloudbreakr_directory where email='test@example.com'"))[0].hours, '168')
  await manage('edit','member','month')
  assert.deepEqual((await row()).invite_expires_at,pending.invite_expires_at)
  await db.exec('reset role')
  const session=await login()
  assert.equal(session.role,'member')
  const end=(await row()).access_ends_at
  assert.ok(end)
  await manage('edit','admin','month')
  assert.deepEqual((await row()).access_ends_at,end)
  assert.equal((await login(session.id)).role,'admin')
  await manage('deactivate')
  assert.equal(await login(session.id),null)
  await manage('resume')
  assert.equal(await login(session.id),null)
  assert.ok(await login())
  await manage('revoke')
  assert.equal(await login(),null)
  await manage('reinvite')
  const renewed=await login()

  const start='2028-01-31T00:00:00Z'
  for(const [duration,expected] of Object.entries({
    week:'2028-02-07',month:'2028-02-29',quarter:'2028-04-30',year:'2029-01-31','2':'2028-02-02',forever:null
  })){
    const [period]=await query('select cloudbreakr_private.duration_end($1,$2) as ends',[start,duration])
    assert.deepEqual(period.ends,expected?new Date(expected):null)
  }
  await manage('edit','member','12')
  await db.exec("update cloudbreakr.members set access_ends_at=now()-interval '1 minute' where email='test@example.com'")
  assert.equal((await row()).status,'inactive')
  assert.equal(await login(renewed.id),null)
  assert.equal(await login(),null)
  await manage('resume')
  await db.exec("update cloudbreakr.members set invite_expires_at=now()-interval '1 minute' where email='test@example.com'")
  assert.equal(await login(),null)
  assert.equal((await row()).status,'expired')
  await assert.rejects(manage('edit','member','0'),{code:'22023'})
  assert.equal(await manage('edit','member','year',-1),undefined)
  const day=n=>new Date(Date.now()+(8+24*n)*3600000).toISOString().slice(0,10)
  const dates=async(from,to)=>query(
    "select * from public.manage_cloudbreakr_member('edit','test@example.com',$1,'member','custom',$2,$3)",
    [(await row()).revision,from,to]
  )
  for(const range of [[null,day(1)],[day(1),null],[day(2),day(1)],[day(-2),day(-1)]]){
    await assert.rejects(dates(...range),{code:'22023'})
  }
  await dates(day(10),day(12))
  await manage('resend')
  assert.deepEqual(await login(),{scheduled_for:day(10)})
  assert.equal((await row()).status,'scheduled')
  assert.deepEqual((await row()).access_ends_at,new Date(day(13)+'T00:00:00+08:00'))
  await dates(day(0),day(0))
  const today=await login()
  assert.equal(today.role,'member')
  assert.deepEqual((await row()).access_ends_at,new Date(day(1)+'T00:00:00+08:00'))
  await dates(day(2),day(3))
  assert.equal(await login(today.id),null)
  await manage('edit','member','forever')
  await db.exec('select cloudbreakr_private.expire_members()')
  assert.equal((await row()).access_ends_at,null)
  assert.equal((await login()).role,'member')
  await db.exec(`set role authenticated;set mock.jwt='{"app_metadata":{"provider":"google"}}'`)
  await assert.rejects(manage('resend'),{code:'42501'})
  assert.equal(await row(),undefined)
})
