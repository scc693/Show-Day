import test from 'node:test'
import assert from 'node:assert/strict'
import {access} from './access.js'
import {database} from './database.js'
import {sizedDatabase} from './sizing.js'
import {id} from '../tools/fixture.js'
import {change} from '../server/db.js'
import {fingerprint} from '../public/operations.js'
import worker from '../server/worker.js'

const url='https://test.example/api/revision'
async function harness(t,DB=database()){
  t.after(()=>DB.d.close())
  const env={DB,ACCESS_AUD:'demo',ACCESS_ISSUER:'https://test.cloudflareaccess.com'}
  const role=value=>{env.ROLES_JSON=JSON.stringify({'judge@example.org':value})}
  role('desk')
  const {request}=await access(t,env)
  async function check(status=200,query='',claims={},method='GET'){
    const {headers}=await request(claims)
    const response=await worker.fetch(new Request(url+query,{headers,method}),env)
    assert.equal(response.status,status)
    assert.equal(response.headers.get('cache-control'),'private, no-store')
    const body=await response.text()
    assert.ok(Buffer.byteLength(body)<1024)
    return JSON.parse(body)
  }
  return {env,role,request,check}
}

test('revision is read-only, authenticated and tracks the committed desk head',async t=>{
  const {env,check,request,role}=await harness(t)
  assert.equal((await worker.fetch(new Request(url),env)).status,403)
  for(const claims of [{exp:1},{aud:'other'},{email:'unknown@example.org'}]){
    const rejected=await env.DB.measure(()=>check(403,'',claims))
    assert.equal(rejected.statements,0)
  }
  await check(405,'',{},'POST')
  const empty=await check()
  const {scope,generation}=await (await worker.fetch(await request(),env)).json()
  assert.deepEqual(empty,{scope,generation,revision:0,role:'desk'})
  assert.deepEqual(await check(),empty)
  role('admin')
  const admin=await check()
  assert.equal(admin.role,'admin')
  assert.notEqual(admin.scope,scope)
  await change(env.DB,{id:'1',role:'admin'},{action:'zone',zone:'UTC',revision:0})
  assert.deepEqual(await check(),{...admin,revision:1})
  role('judge')
  await check(403)
  role(undefined)
  await check(403)
})

test('replacement at equal revision invalidates old protocol 5 saves and receipt lookups',async t=>{
  const {env,check,request}=await harness(t)
  const empty=await check()
  const {generation,scope,revision}=empty
  const row={tag:'07002',person:'001',fullname:'Synthetic Exhibitor',address:'Practice Lane',
    division:'Adult',group:'Baking',section:'Class 1 - Bread/Yeast',lot:'4 · Rye Bread',
    entry:'Sample',description:'Fictional exhibit',award:''}
  const intent={action:'save',protocol:5,scope,generation,revision,operationId:crypto.randomUUID(),row}
  const receipt={action:'save',protocol:5,scope,generation,operationId:intent.operationId,fingerprint:await fingerprint(intent)}
  const submit=async(route,body)=>worker.fetch(new Request('https://test.example/api/'+route,await request({},body)),env)
  const saved=await submit('desk',intent)
  assert.equal(saved.status,200)
  const {ack}=await saved.json()
  const lookup=await submit('receipt',receipt)
  assert.equal(lookup.status,200)
  assert.deepEqual((await lookup.json()).ack,ack)
  const previous=await check()
  assert.deepEqual(previous,{...empty,revision:1})
  const replacement=database()
  t.after(()=>replacement.d.close())
  await change(replacement,{id:'1',role:'admin'},{action:'zone',zone:'UTC',revision:0})
  env.DB=replacement
  const current=await check()
  assert.notEqual(current.generation,generation)
  assert.equal(current.revision,previous.revision)
  assert.equal(current.scope,scope)
  for(const [route,body] of [['desk',{...intent,revision:current.revision}],['receipt',receipt]]){
    const response=await submit(route,body)
    assert.equal(response.status,409)
    assert.match((await response.json()).error,/Recovery target changed/)
  }
  assert.deepEqual(await check(),current)
  assert.equal(replacement.d.prepare('SELECT count(*) AS n FROM entries').get().n,0)
  assert.equal(replacement.d.prepare('SELECT count(*) AS n FROM receipts').get().n,0)
})

test('revision storage failures return a generic read error',async t=>{
  const {env,check}=await harness(t)
  env.DB.d.exec("UPDATE fair_generation SET generation='missing'")
  const unavailable={error:'Revision unavailable. Try again.'}
  assert.deepEqual(await check(503),unavailable)
  env.DB.d.exec('DELETE FROM fair_generation')
  assert.deepEqual(await check(503),unavailable)
  env.DB.batch=async()=>{throw new SyntaxError('Internal storage details')}
  assert.deepEqual(await check(503),unavailable)
})

test('suspension, expiry, training and unlinking take effect without an event',async t=>{
  const {env,check,role}=await harness(t,sizedDatabase(20))
  const sub=id(10)
  const update=env.DB.d.prepare("UPDATE staff SET data=json_patch(data,?) WHERE json_extract(data,'$.account')=?")
  const patch=fields=>update.run(JSON.stringify(fields),sub)
  role('judge')
  const initial=await check(200,'',{sub})
  patch({active:false})
  for(const name of ['admin','desk','judge']){
    role(name)
    await check(403,'',{sub})
    await check(403,'?session=!',{sub})
  }
  patch({active:true,expiry:'2001-01-01T00:00'})
  await check(403,'',{sub})
  patch({expiry:'2099-01-01T00:00',trained:false})
  await check(403,'',{sub})
  patch({trained:true})
  assert.deepEqual(await check(200,'',{sub}),initial)
  patch({account:''})
  await check(403,'',{sub})
})

test('a session check reveals only current accepted membership, including at equal revision',async t=>{
  const {env,check,role}=await harness(t,sizedDatabase(20))
  const db=env.DB,claims={sub:id(10)}
  const session=JSON.parse(db.d.prepare('SELECT data FROM sessions ORDER BY rowid LIMIT 1').get().data)
  const query='?session='+session.id
  await check(422,query,claims)
  role('judge')
  await check(422,'?session=!',claims)
  const head=await check(200,'',claims)
  assert.deepEqual(Object.keys(head).sort(),['generation','revision','role','scope'])
  const assigned=async expected=>assert.deepEqual(await check(200,query,claims),{...head,assigned:expected})
  await assigned(true)
  assert.deepEqual(await check(200,'?session=unknown',claims),{...head,assigned:false})
  assert.equal((await check(200,query,{sub:id(11)})).assigned,false)
  const seat=db.d.prepare('UPDATE seats SET data=json_patch(data,?) WHERE session=?')
  seat.run('{"accepted":false}',session.id)
  await assigned(false)
  seat.run('{"accepted":true}',session.id)
  await assigned(true)
  const admin={id:id(1),role:'admin'}
  await change(db,admin,{...session,action:'session',response:'Declined',revision:head.revision})
  assert.deepEqual(await check(200,query,claims),{...head,revision:head.revision+1,assigned:false})
  await change(db,admin,{...session,action:'session',revision:head.revision+1})
  assert.deepEqual(await check(200,query,claims),{...head,revision:head.revision+2,assigned:true})
  await change(db,admin,{...session,action:'session',cancelled:true,revision:head.revision+2})
  assert.deepEqual(await check(200,query,claims),{...head,revision:head.revision+3,assigned:false})
  assert.equal((await check(200,'',claims)).revision,head.revision+3)
})

test('signed revision responses stay bounded across all storage sizes',async t=>{
  const {env,role,request}=await harness(t)
  const lengths=new Map()
  for(const size of [20,500,2500,10000]){
    const db=env.DB=sizedDatabase(size)
    try{
      const count=sql=>db.d.prepare(sql).get().n
      assert.equal(count('SELECT count(*) n FROM decisions'),size===10000?100000:size*4)
      const before=count('SELECT total_changes() n')
      const latest=count('SELECT max(revision) n FROM events')
      const session=db.d.prepare('SELECT id FROM sessions ORDER BY rowid LIMIT 1').get().id
      for(const name of ['admin','desk','judge','assigned']){
        const scoped=name==='assigned'
        role(scoped?'judge':name)
        const {headers}=await request({sub:id(10)})
        const req=new Request(url+(scoped?'?session='+session:''),{headers})
        const stats=await db.measure(async()=>{
          const response=await worker.fetch(req,env)
          assert.equal(response.status,200)
          const body=await response.clone().json()
          assert.equal(body.revision,latest)
          if(scoped)assert.equal(body.assigned,true)
          return response
        })
        assert.equal(stats.statements,1)
        assert.equal(stats.rows,1)
        const [{tables,plan}]=stats.queries
        assert.deepEqual(tables.sort(),['events','fair_generation','settings','staff',...(scoped?['seats','sessions']:[])].sort())
        assert.doesNotMatch(plan.join(),/SCAN|TEMP B-TREE/)
        assert.match(plan.join(),/SEARCH events/)
        assert.match(plan.join(),/linked_account/)
        if(scoped)assert.match(plan.join(),/one_seat/)
        assert.ok(stats.bytes<1024)
        if(!lengths.has(name))lengths.set(name,stats.bytes)
        assert.ok(Math.abs(stats.bytes-lengths.get(name))<=3)
      }
      assert.equal(count('SELECT total_changes() n'),before)
    }finally{db.d.close()}
  }
})
