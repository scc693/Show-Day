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
        assert.equal(latest.rows,20)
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
