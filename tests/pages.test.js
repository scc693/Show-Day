import test from 'node:test'
import assert from 'node:assert/strict'
import {access} from './access.js'
import {sizedDatabase} from './sizing.js'
import {id} from '../tools/fixture.js'
import {sharedDesk} from '../server/db.js'
import worker from '../server/worker.js'

async function harness(t){
  const DB=sizedDatabase(500)
  t.after(()=>DB.d.close())
  const origin='https://test.example'
  const env={DB,ACCESS_AUD:'demo',ACCESS_ISSUER:'https://test.cloudflareaccess.com'}
  const {request}=await access(t,env)
  const {headers}=await request({sub:id(10)})
  const session=DB.d.prepare('SELECT id FROM sessions ORDER BY rowid LIMIT 1').get().id
  async function get(role,path,status=200){
    env.ROLES_JSON=JSON.stringify({'judge@example.org':role})
    const response=await worker.fetch(new Request(origin+'/api/'+path,{headers}),env)
    assert.equal(response.status,status)
    assert.equal(response.headers.get('cache-control'),'private, no-store')
    return response.json()
  }
  return {DB,get,session,origin}
}

test('office and assigned pages agree with desk visibility and use indexed seeks',async t=>{
  const {DB,get,session,origin}=await harness(t)
  for(const role of ['judge','desk','admin']){
    const queue=role==='judge'
    const path=queue?'queue?session='+session:'entries?'
    const desk=await sharedDesk(DB,{id:id(10),role},origin)
    const rows=[],decisions=[]
    let next=null
    do{
      let page
      const stats=await DB.measure(async()=>page=await get(role,path+(next?'&after='+next:'')))
      assert.equal(stats.statements,2)
      assert.ok(stats.rows<=52)
      assert.doesNotMatch(stats.queries.flatMap(q=>q.plan).join(),/SCAN|TEMP B-TREE/)
      if(queue){
        assert.ok(!stats.queries[1].tables.includes('exhibitors'))
        assert.match(stats.queries[1].plan.join(),/decision_version/)
        decisions.push(...page.decisions)
      }
      for(const key of ['scope','role','generation','revision'])assert.equal(page[key],desk[key])
      assert.ok(page.rows.length<=50)
      rows.push(...page.rows)
      next=page.next
      if(next)assert.ok(next===rows.at(-1).tag && rows.length<desk.rows.length)
    }while(next)
    assert.deepEqual(rows,desk.rows)
    if(queue)assert.deepEqual(decisions,JSON.parse(JSON.stringify(desk.decisions)))
  }
})

test('page continuation checks assignment, role, input and current eligibility',async t=>{
  const {DB,get,session}=await harness(t)
  const path='queue?session='+session
  await get('judge','entries',403)
  await get('admin',path,403)
  await get('judge','queue',422)
  await get('judge',path+'&session='+session,422)
  await get('judge','queue?session=unknown',403)
  await get('desk','entries?after=00000&after=11111',422)
  await get('desk','entries?after=1',422)
  const more=path+'&after='+(await get('judge',path)).next
  DB.d.exec("UPDATE seats SET data=json_set(data,'$.accepted',json('false'))")
  await get('judge',more,403)
  DB.d.exec("UPDATE seats SET data=json_set(data,'$.accepted',json('true')); UPDATE sessions SET data=json_set(data,'$.cancelled',json('true'))")
  await get('judge',more,403)
  DB.d.exec("UPDATE staff SET data=json_set(data,'$.active',json('false'))")
  await get('desk','entries?after=10050',403)
})

test('two recorder stations race for one decision and retain immutable versions',async t=>{
  const {DB,origin,session}=await harness(t)
  const actor={role:'judge',id:id(10)}
  const row=id(10006)
  DB.d.prepare('DELETE FROM decisions WHERE exhibit=?').run(row)
  DB.d.prepare("UPDATE entries SET award='',origin='' WHERE id=?").run(row)
  const {revision,generation,scope}=await sharedDesk(DB,actor,origin)
  const request={action:'draft',session,id:row,version:0,choice:'First',decisionOnly:true,
    revision,scope,generation,protocol:5}
  const send=op=>sharedDesk(DB,actor,origin,{...op,operationId:crypto.randomUUID()})
  const race=await Promise.allSettled([send(request),send({...request,choice:'Second'})])
  const wins=race.filter(r=>r.status==='fulfilled')
  assert.equal(wins.length,1,race[0].reason?.message)
  assert.match(race.find(r=>r.status==='rejected').reason.message,/changed|Another desk/)
  const {decision}=wins[0].value
  assert.equal(decision.version,1)
  const stats=await DB.measure(async()=>{
    const result=await send({...request,revision:revision+1,action:'submit',version:1,
      tag:'10006',choice:decision.choice,readBack:true})
    assert.equal(result.decision.state,'Submitted')
    assert.equal(result.decision.version,2)
    assert.equal(result.rows,undefined)
    return result
  })
  assert.ok(stats.bytes<1024)
  for(const table of ['entries','decisions']){
    const read=stats.queries.find(q=>q.tables.includes(table) && q.rows)
    assert.equal(read.rows,1)
    assert.doesNotMatch(read.plan.join(),/SCAN/)
  }
  assert.equal(DB.d.prepare('SELECT count(*) n FROM decisions WHERE exhibit=?').get(row).n,2)
})

test('only active administrators can reconstruct immutable logs across bounded pages',async t=>{
  const {DB,get,origin}=await harness(t)
  const full=await sharedDesk(DB,{id:id(10),role:'admin'},origin)
  for(const table of ['history','decisions']){
    const path='log?table='+table
    for(const role of ['desk','judge'])await get(role,path,403)
    const records=[]
    let next=0
    do{
      const page=await get('admin',path+'&after='+next)
      if(!next)assert.equal(page.total,full[table].length)
      assert.equal(page.revision,full.revision)
      assert.ok(page.records.length<=250)
      records.push(...page.records)
      next=page.next
    }while(next)
    assert.deepEqual(records,full[table])
  }
  const exhibit=id(10000)
  const path='log?table=decisions&exhibit='+exhibit
  assert.deepEqual((await get('admin',path)).records,full.decisions.filter(d=>d.exhibit===exhibit))
  await get('admin','log?table=staff',422)
  await get('admin',path+'&after=-1',422)
  DB.d.exec("UPDATE staff SET data=json_set(data,'$.active',json('false'))")
  await get('admin',path,403)
})
