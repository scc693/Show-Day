import test from 'node:test'
import assert from 'node:assert/strict'
import {sharedDesk} from '../server/db.js'
import {admin,id} from '../tools/fixture.js'
import {sizedDatabase} from './sizing.js'

const origin='https://test.example'
const judge={id:id(10),role:'judge'}
test('admin retains complete history while volunteers skip unrelated records',async t=>{
  const db=sizedDatabase(20)
  t.after(()=>db.d.close())
  for(const actor of [admin,judge,{role:"desk",id:id(2)}]){
    const stats=await db.measure(()=>sharedDesk(db,actor,origin))
    if(actor!==admin){
      assert.ok(!stats.queries.some(q=>q.tables.some(k=>['history','vendors','reservations'].includes(k))))
      const latest=stats.queries.find(q=>q.tables.includes('decisions'))
      if(actor===judge){
        assert.equal(latest.rows,4)
        assert.ok(!stats.queries.some(q=>q.tables.includes('exhibitors')))
        assert.match(latest.plan.join(),/decision_version/)
      }else assert.equal(latest,undefined)
      continue
    }
    assert.equal(stats.statements,14)
    const decisions=stats.queries.find(q=>q.tables.includes('decisions'))
    assert.equal(decisions.rows,80)
    assert.match(decisions.plan.join(),/SCAN decisions/)
  }
})

test('routine office requests skip audit and retain one current version per exhibit',async t=>{
  const db=sizedDatabase(500)
  t.after(()=>db.d.close())
  let view
  const stats=await db.measure(async()=>view=await sharedDesk(db,admin,origin,null,false,true))
  assert.ok(!stats.queries.some(q=>q.tables.includes('history')))
  assert.equal(view.decisions.length,500)
  assert.equal(view.partial,true)
  const op={action:'reopen',id:view.rows[0].id,version:4,reason:'Correction',confirm:true,
    protocol:5,scope:view.scope,generation:view.generation,operationId:crypto.randomUUID(),revision:view.revision}
  const saved=await sharedDesk(db,admin,origin,op,false,true)
  assert.equal(saved.decisions.length,500)
  const complete=await sharedDesk(db,admin,origin)
  assert.equal(complete.decisions.length,2001)
  assert.equal(complete.decisions.at(-1).version,5)
  assert.equal(complete.history.at(-1).action,'reopen')
})
